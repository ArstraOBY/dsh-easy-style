// Measure where each style card lands, at panel widths the settings page can
// actually have.
//
// Why this exists: the user asked for 霜冕 to sit "on a new row, under 默认".
// That is decided entirely by the grid — `repeat(auto-fill, minmax(150px, 1fr))`
// with an 8px gap — and by the panel's width, not by roster order. At a width
// that fits three columns the first row holds 默认/清宵/赛博朋克 and the fourth
// card wraps to column 1 of row 2, i.e. directly under 默认. At a width that fits
// four columns all four sit in one row.
//
// The plugin also forces one column below 768px (`@media (max-width: 768px)`), so
// narrow windows stack everything — that is existing responsive behaviour, not
// something this change introduced.
//
//   node tools/measure-grid.mjs <cards-preview.html>

import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { createConnection } from "node:net";

const pageFile = resolve(process.argv[2] || "out/cards-preview.html");
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9334;

const child = spawn(EDGE, [
	"--headless=new", "--disable-gpu", "--no-first-run",
	"--remote-debugging-port=" + PORT,
	"--user-data-dir=" + resolve("out/.cdp-profile"),
	"about:blank"
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connect(wsUrl) {
	return new Promise((resolvePromise, reject) => {
		const url = new URL(wsUrl);
		const socket = createConnection({ host: url.hostname, port: Number(url.port) }, () => {
			socket.write(
				"GET " + url.pathname + (url.search || "") + " HTTP/1.1\r\n"
				+ "Host: " + url.host + "\r\n"
				+ "Upgrade: websocket\r\nConnection: Upgrade\r\n"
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
			const mask = Buffer.from([9, 8, 7, 6]);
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
		try {
			version = await (await fetch("http://127.0.0.1:" + PORT + "/json/version")).json();
			break;
		} catch (e) { await sleep(150); }
	}
	if (version === null) throw new Error("headless Edge never opened its debugging port");

	const targets = await (await fetch("http://127.0.0.1:" + PORT + "/json")).json();
	const pageTarget = targets.find((t) => t.type === "page");
	const cdp = await connect(pageTarget.webSocketDebuggerUrl);
	await cdp.send("Page.enable");
	await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
	await cdp.send("Runtime.enable");

	// 700 is below the plugin's own 768px single-column breakpoint; 820–1100 is the
	// range a real settings panel sits in.
	const widths = [700, 820, 860, 900, 960, 1024, 1100, 1200];
	for (const w of widths) {
		await cdp.send("Emulation.setDeviceMetricsOverride", {
			width: w, height: 400, deviceScaleFactor: 1, mobile: false
		});
		await cdp.send("Page.navigate", { url: "file:///" + pageFile.replace(/\\/g, "/") });
		await sleep(300);
		const result = await cdp.send("Runtime.evaluate", {
			expression: `(() => {
				const grid = document.querySelector('.easy-packs-grid');
				const cards = [...document.querySelectorAll('.easy-packcard')];
				const seen = new Map();
				const out = cards.map((el) => {
					const r = el.getBoundingClientRect();
					const key = Math.round(r.top);
					if (!seen.has(key)) seen.set(key, seen.size);
					return { id: el.id.replace('c-', ''), row: seen.get(key), left: Math.round(r.left) };
				});
				const gs = getComputedStyle(grid);
				return JSON.stringify({
					cols: gs.gridTemplateColumns.split(' ').filter(Boolean).length,
					panel: Math.round(grid.getBoundingClientRect().width),
					cards: out
				});
			})()`,
			returnByValue: true
		});
		const data = JSON.parse(result.result.value);
		const firstRow = data.cards.filter((c) => c.row === 0).map((c) => c.id);
		const secondRow = data.cards.filter((c) => c.row === 1).map((c) => c.id);
		console.log(String(w).padStart(5) + "px  panel=" + String(data.panel).padStart(4)
			+ "  cols=" + data.cols
			+ "  row0=[" + firstRow.join(",") + "]"
			+ "  row1=[" + secondRow.join(",") + "]");
	}
	cdp.close();
} finally {
	child.kill();
}
