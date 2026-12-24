// Screenshot through CDP, so the captured frame shares the coordinate system
// that `getBoundingClientRect` reported.
//
// This exists because the earlier attempts kept disagreeing: CDP said the bar was
// at y=880 while the `--screenshot` capture showed only background there. A
// `--window-size` capture and an `Emulation.setDeviceMetricsOverride` viewport are
// not the same layout, so measuring in one and sampling in the other is comparing
// two different pages. Capturing through the same session removes the mismatch.
//
//   node tools/shot-cdp.mjs <page.html> <out.png> [width] [height]

import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createConnection } from "node:net";

const pageFile = resolve(process.argv[2] || "out/preview-frostcrown.html");
const outFile = resolve(process.argv[3] || "out/shot.png");
const width = Number(process.argv[4] || 1440);
const height = Number(process.argv[5] || 1100);
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9341;

const child = spawn(EDGE, [
	"--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars",
	"--remote-debugging-port=" + PORT,
	"--user-data-dir=" + resolve("out/.cdp-shot"),
	"about:blank"
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connect(wsUrl) {
	return new Promise((resolvePromise, reject) => {
		const url = new URL(wsUrl);
		const socket = createConnection({ host: url.hostname, port: Number(url.port) }, () => {
			socket.write(
				"GET " + url.pathname + (url.search || "") + " HTTP/1.1\r\n"
				+ "Host: " + url.host + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
				+ "Sec-WebSocket-Key: " + Buffer.from(String(Date.now())).toString("base64") + "\r\n"
				+ "Sec-WebSocket-Version: 13\r\n\r\n"
			);
		});
		let buffer = Buffer.alloc(0);
		let upgraded = false;
		let seq = 0;
		const pending = new Map();

		const send = (method, params) => new Promise((res, rej) => {
			const id = ++seq;
			pending.set(id, { res, rej });
			const payload = Buffer.from(JSON.stringify({ id, method, params: params || {} }));
			const header = [0x81];
			const len = payload.length;
			if (len < 126) header.push(0x80 | len);
			else if (len < 65536) header.push(0x80 | 126, len >> 8, len & 0xff);
			else header.push(0x80 | 127, 0, 0, 0, 0, (len >>> 24) & 0xff, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff);
			const mask = Buffer.from([11, 13, 17, 19]);
			const masked = Buffer.alloc(payload.length);
			for (let i = 0; i < payload.length; i += 1) masked[i] = payload[i] ^ mask[i % 4];
			socket.write(Buffer.concat([Buffer.from(header), mask, masked]));
		});

		socket.on("data", (chunk) => {
			buffer = Buffer.concat([buffer, chunk]);
			if (!upgraded) {
				const idx = buffer.indexOf("\r\n\r\n");
				if (idx < 0) return;
				buffer = buffer.slice(idx + 4);
				upgraded = true;
				resolvePromise({ send, close: () => socket.destroy() });
			}
			while (buffer.length >= 2) {
				const op = buffer[0] & 0x0f;
				let len = buffer[1] & 0x7f;
				let off = 2;
				if (len === 126) { len = buffer.readUInt16BE(2); off = 4; }
				else if (len === 127) { len = Number(buffer.readBigUInt64BE(2)); off = 10; }
				if (buffer.length < off + len) return;
				const data = buffer.slice(off, off + len);
				buffer = buffer.slice(off + len);
				if (op !== 1) continue;
				try {
					const msg = JSON.parse(data.toString("utf8"));
					if (msg.id !== undefined && pending.has(msg.id)) {
						const { res, rej } = pending.get(msg.id);
						pending.delete(msg.id);
						if (msg.error !== undefined) rej(new Error(JSON.stringify(msg.error)));
						else res(msg.result);
					}
				} catch (error) { /* not a reply */ }
			}
		});
		socket.on("error", reject);
	});
}

try {
	let version = null;
	for (let i = 0; i < 40; i += 1) {
		try { version = await (await fetch("http://127.0.0.1:" + PORT + "/json/version")).json(); break; }
		catch (e) { await sleep(150); }
	}
	if (version === null) throw new Error("no debugger port");

	const targets = await (await fetch("http://127.0.0.1:" + PORT + "/json")).json();
	const cdp = await connect(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
	await cdp.send("Page.enable");
	await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
	await cdp.send("Runtime.enable");
	await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
	await cdp.send("Page.navigate", { url: "file:///" + pageFile.replace(/\\/g, "/") });
	await sleep(700);

	// Report the bar's box in the SAME viewport that is about to be captured.
	const probe = await cdp.send("Runtime.evaluate", {
		expression: `(() => {
			const seat = document.querySelector('[data-composer-seat]');
			if (seat === null) return JSON.stringify(null);
			const cs = getComputedStyle(seat, '::before');
			const el = document.createElement('div');
			el.style.cssText = 'position:absolute;top:'+cs.top+';left:'+cs.left+';width:'+cs.width+';height:'+cs.height+';transform:'+cs.transform+';transform-origin:'+cs.transformOrigin;
			seat.appendChild(el);
			const r = el.getBoundingClientRect();
			el.remove();
			return JSON.stringify({ top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) });
		})()`,
		returnByValue: true
	});
	const bar = JSON.parse(probe.result.value);
	console.log("bar box in this viewport: " + JSON.stringify(bar));

	const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
	writeFileSync(outFile, Buffer.from(shot.data, "base64"));
	console.log("wrote " + outFile);
	cdp.close();
} finally {
	child.kill();
}
