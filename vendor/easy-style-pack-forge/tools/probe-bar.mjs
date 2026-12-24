// Read the computed style of the progress bar, mid-animation.
//
// A screenshot is a lottery: the bar is 2px tall, lives on a pseudo-element, and
// its keyframes fade it out. Measuring the computed value answers the actual
// question — "is the middle stop white?" — without depending on which frame the
// capture happened to land on.
//
//   node tools/probe-bar.mjs out/preview-frostcrown.html

import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { createConnection } from "node:net";

const pageFile = resolve(process.argv[2] || "out/preview-frostcrown.html");
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9339;

const child = spawn(EDGE, [
	"--headless=new", "--disable-gpu", "--no-first-run",
	"--remote-debugging-port=" + PORT,
	"--user-data-dir=" + resolve("out/.cdp-bar"),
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
			const mask = Buffer.from([3, 5, 7, 9]);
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
	await cdp.send("Page.navigate", { url: "file:///" + pageFile.replace(/\\/g, "/") });
	await sleep(600);

	const result = await cdp.send("Runtime.evaluate", {
		expression: `(() => {
			const seat = document.querySelector('[data-composer-seat]');
			if (seat === null) return JSON.stringify({ error: 'no composer seat' });
			const cs = getComputedStyle(seat, '::before');
			return JSON.stringify({
				content: cs.content,
				background: cs.backgroundImage,
				animationName: cs.animationName,
				animationDuration: cs.animationDuration,
				display: cs.display,
				width: cs.width,
				height: cs.height,
				transform: cs.transform
			});
		})()`,
		returnByValue: true
	});
	const data = JSON.parse(result.result.value);
	console.log("composer-seat::before");
	for (const [k, v] of Object.entries(data)) console.log("  " + k.padEnd(18) + " " + v);
	console.log("");
	const bg = String(data.background || "");
	console.log(bg.includes("rgb(255, 255, 255)") || bg.includes("#ffffff")
		? "MIDDLE STOP IS WHITE ✓"
		: "middle stop is NOT white ✗");
	cdp.close();
} finally {
	child.kill();
}
