// Read the actual rendered values of the pack's signature properties.
//
// Not a gate comparison — a direct reading. If these values carry the pack's own
// colours, fonts and animations, the pack is rendering. If they are the host's
// defaults, nothing applied and no amount of CSS-text matching would have caught
// it.

import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import { resolve } from "node:path";

const pageFile = resolve(process.argv[2] || "out/preview-remielle.html");
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9377;

const child = spawn(EDGE, [
	"--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars",
	"--remote-debugging-port=" + PORT,
	"--user-data-dir=" + resolve("out/.cdp-read"),
	"about:blank"
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connect(wsUrl) {
	return new Promise((res, rej) => {
		const url = new URL(wsUrl);
		const s = createConnection({ host: url.hostname, port: Number(url.port) }, () => {
			s.write("GET " + url.pathname + " HTTP/1.1\r\nHost: " + url.host
				+ "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: "
				+ Buffer.from("readprobe").toString("base64")
				+ "\r\nSec-WebSocket-Version: 13\r\n\r\n");
		});
		let buf = Buffer.alloc(0);
		let up = false;
		let seq = 0;
		const pend = new Map();
		const send = (m, p) => new Promise((rs, rj) => {
			const id = ++seq;
			pend.set(id, { rs, rj });
			const pl = Buffer.from(JSON.stringify({ id, method: m, params: p || {} }));
			const h = [0x81];
			const l = pl.length;
			if (l < 126) h.push(0x80 | l);
			else h.push(0x80 | 126, l >> 8, l & 0xff);
			const mk = Buffer.from([3, 9, 17, 21]);
			const ms = Buffer.alloc(pl.length);
			for (let i = 0; i < pl.length; i += 1) ms[i] = pl[i] ^ mk[i % 4];
			s.write(Buffer.concat([Buffer.from(h), mk, ms]));
		});
		s.on("data", (c) => {
			buf = Buffer.concat([buf, c]);
			if (!up) {
				const i = buf.indexOf("\r\n\r\n");
				if (i < 0) return;
				buf = buf.slice(i + 4);
				up = true;
				res({ send, close: () => s.destroy() });
			}
			while (buf.length >= 2) {
				const op = buf[0] & 0x0f;
				let len = buf[1] & 0x7f;
				let off = 2;
				if (len === 126) { len = buf.readUInt16BE(2); off = 4; }
				if (buf.length < off + len) return;
				const d = buf.slice(off, off + len);
				buf = buf.slice(off + len);
				if (op !== 1) continue;
				try {
					const m = JSON.parse(d.toString());
					if (m.id && pend.has(m.id)) {
						const { rs, rj } = pend.get(m.id);
						pend.delete(m.id);
						if (m.error) rj(new Error(JSON.stringify(m.error)));
						else rs(m.result);
					}
				} catch (e) { /* partial */ }
			}
		});
		s.on("error", rej);
	});
}

try {
	for (let i = 0; i < 40; i += 1) {
		try { await (await fetch("http://127.0.0.1:" + PORT + "/json/version")).json(); break; }
		catch (e) { await sleep(150); }
	}
	const targets = await (await fetch("http://127.0.0.1:" + PORT + "/json")).json();
	const cdp = await connect(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
	await cdp.send("Page.enable");
	await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
	await cdp.send("Runtime.enable");
	await cdp.send("Page.navigate", { url: "file:///" + pageFile.replace(/\\/g, "/") });
	await sleep(900);

	const out = await cdp.send("Runtime.evaluate", {
		expression: `(() => {
			const g = (sel, prop, pseudo) => {
				const el = document.querySelector(sel);
				if (el === null) return 'NO-ELEMENT';
				const cs = pseudo === undefined ? getComputedStyle(el) : getComputedStyle(el, pseudo);
				const v = cs[prop];
				return v === undefined ? 'undefined' : String(v).slice(0, 70);
			};
			return JSON.stringify({
				'pack id (body)': document.body.getAttribute('data-easy-pack'),
				'--easy-primary': getComputedStyle(document.body).getPropertyValue('--easy-primary').trim() || 'EMPTY',
				'--easy-ink': getComputedStyle(document.body).getPropertyValue('--easy-ink').trim() || 'EMPTY',
				'--easy-display': getComputedStyle(document.body).getPropertyValue('--easy-display').trim().slice(0,40) || 'EMPTY',
				'--easy-mono': getComputedStyle(document.body).getPropertyValue('--easy-mono').trim().slice(0,40) || 'EMPTY',
				'--easy-surface-base': getComputedStyle(document.body).getPropertyValue('--easy-surface-base').trim() || 'EMPTY',
				'--easy-surface-plate': getComputedStyle(document.body).getPropertyValue('--easy-surface-plate').trim().slice(0,60) || 'EMPTY',
				'--easy-surface-menu-plate': getComputedStyle(document.body).getPropertyValue('--easy-surface-menu-plate').trim().slice(0,60) || 'EMPTY',
				'h1 font': g('h1', 'fontFamily'),
				'h1 text-shadow': g('h1', 'textShadow'),
				'#root::before content': g('#root', 'content', '::before'),
				'#root::before height': g('#root', 'height', '::before'),
				'#root::before anim': g('#root', 'animationName', '::before'),
				'primary bg': g("[class*='_primary']", 'backgroundImage'),
				'sessionRow::before bg': g("[class*='_sessionRow']", 'backgroundColor', '::before'),
				'pre border-left': g('pre', 'borderLeft'),
				'pre bg': g('pre', 'backgroundImage'),
				'sidebar shadow': g("[class*='_sidebarCol']", 'boxShadow'),
				'html color-scheme': g('html', 'colorScheme'),
				'document.title': document.title.slice(0, 60)
			}, null, 1);
		})()`,
		returnByValue: true
	});
	console.log(out.result.value);
	cdp.close();
} finally {
	child.kill();
}
