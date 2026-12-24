// Verify every switch by its RENDERED effect, one at a time.
//
// Why this exists: the capability matrix matches CSS text in the chunk, and
// `probe-mount` only proves the pack loads. Neither says a switch does anything
// in the browser — a selector can stop matching, a guard class can be wrong, or a
// property can be overridden by the host, and every static check still passes.
//
// Method: load the preview page, and for each switch measure the computed value
// of the properties that switch actually changes — once with it on, once with
// `easy-off-<key>` applied. A switch that changes nothing is INERT.
//
// The probe table below is derived from what the generated CSS gates, not from
// what each slot sounds like. The first version guessed (`plate` was measured by
// `background-image`, but that switch only CLEARS the background), and produced
// 19 false INERT reports.
//
//   node tools/verify-switches.mjs out/preview-remielle.html

import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import { resolve } from "node:path";

const pageFile = resolve(process.argv[2] || "out/preview-remielle.html");
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9375;

// selector / properties / pseudo — taken from `_list_gates.mjs` output.
const PROBES = {
	fonts: [{ sel: "h1, h2", props: ["fontFamily"] }],
	darkLock: [{ sel: "html", props: ["colorScheme"] }],
	scrollbar: [{ sel: "[class*='_frame'] ::-webkit-scrollbar", props: ["width"], pseudoEl: true }],
	plate: [{ sel: "#root", props: ["background"] }],
	focusRing: [{ sel: "textarea:focus-visible, textarea", props: ["boxShadow"], forceFocus: true }],
	topEdge: [{ sel: "#root", props: ["content", "height", "backgroundImage"], pseudo: "::before" }],
	headingGlow: [{ sel: "h1", props: ["textShadow"] }],
	logo: [{ sel: "[class*='logoRow']", props: ["animationName", "color", "letterSpacing"] }],
	sessionTint: [{ sel: "[class*='_sessionRow']", props: ["content", "background", "boxShadow"], pseudo: "::before" }],
	selectedRow: [{ sel: "[class*='_sessionRow'][aria-selected='true']", props: ["background", "boxShadow"] }],
	rowHover: [{ sel: "[class*='_sessionRow']:not([aria-selected='true'])", props: ["content", "backgroundImage"], pseudo: "::after", forceHover: true }],
	sidebarChrome: [{ sel: "[class*='_sidebarCol']", props: ["boxShadow"] }],
	composer: [{ sel: "[data-composer-seat] [class*='_card']", props: ["borderColor", "boxShadow"], forceFocusWithin: true }],
	primaryButton: [{ sel: "[class*='_primary']", props: ["backgroundImage", "color"] }],
	workingHud: [{ sel: "[data-state='ongoing'][class*='spinner']", props: ["color", "animationName", "filter"] }],
	progressBar: [{ sel: "[data-composer-seat]", props: ["content", "height", "backgroundImage"], pseudo: "::before" }],
	emptyLine: [{ sel: "[class*='_composerHero']", props: ["content", "fontFamily", "letterSpacing"], pseudo: "::after" }],
	codeBlock: [{ sel: "pre", props: ["borderLeft", "backgroundImage", "fontFamily"] }],
	missionDock: [{ sel: "[class*='_dock']", props: ["borderLeft", "backgroundImage"] }],
	sendHint: [{ sel: "[class*='_row']:has(button[class*='_primary'])", props: ["content", "opacity"], pseudo: "::after" }],
	notices: [{ sel: "[class*='_notice']", props: ["borderLeft", "position"] }],
	errorAlert: [{ sel: "[class*='_noticeError']", props: ["borderLeft", "borderColor"] }],
	tabTitle: [{ sel: "html", props: ["title"] }]
};

const child = spawn(EDGE, [
	"--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars",
	"--remote-debugging-port=" + PORT,
	"--user-data-dir=" + resolve("out/.cdp-switch2"),
	"about:blank"
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connect(wsUrl) {
	return new Promise((res, rej) => {
		const url = new URL(wsUrl);
		const s = createConnection({ host: url.hostname, port: Number(url.port) }, () => {
			s.write("GET " + url.pathname + " HTTP/1.1\r\nHost: " + url.host
				+ "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: "
				+ Buffer.from("switchprobe2").toString("base64")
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
			else { h.push(0x80 | 126, l >> 8, l & 0xff); }
			const mk = Buffer.from([5, 7, 11, 13]);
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

function evalJs(cdp, expression) {
	return cdp.send("Runtime.evaluate", { expression, returnByValue: true })
		.then((r) => r.result.value);
}

try {
	let ready = false;
	for (let i = 0; i < 40; i += 1) {
		try { await (await fetch("http://127.0.0.1:" + PORT + "/json/version")).json(); ready = true; break; }
		catch (e) { await sleep(150); }
	}
	if (!ready) throw new Error("no debugger port");

	const targets = await (await fetch("http://127.0.0.1:" + PORT + "/json")).json();
	const cdp = await connect(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
	await cdp.send("Page.enable");
	await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
	await cdp.send("Runtime.enable");
	await cdp.send("Page.navigate", { url: "file:///" + pageFile.replace(/\\/g, "/") });
	await sleep(900);

	const packId = await evalJs(cdp, "document.body.getAttribute('data-easy-pack')");
	if (packId === null) throw new Error("page has no data-easy-pack");

	const rows = [];
	for (const [key, probes] of Object.entries(PROBES)) {
		const raw = await evalJs(cdp, `(() => {
			const body = document.body;
			const probes = ${JSON.stringify(probes)};
			const snap = () => probes.map((p) => {
				const el = document.querySelector(p.sel);
				if (el === null) return null;
				if (p.forceFocus === true && typeof el.focus === 'function') el.focus();
				const cs = p.pseudo === undefined ? getComputedStyle(el) : getComputedStyle(el, p.pseudo);
				const out = {};
				for (const prop of p.props) out[prop] = String(cs[prop] === undefined ? '' : cs[prop]).slice(0, 90);
				return out;
			});
			const on = snap();
			body.classList.add('easy-off-${key}');
			const off = snap();
			body.classList.remove('easy-off-${key}');
			return JSON.stringify({ on, off });
		})()`);

		if (raw === undefined || raw === null) { rows.push({ key, state: "ERROR" }); continue; }
		const parsed = JSON.parse(raw);
		const allNull = parsed.on.every((x) => x === null);
		const differs = JSON.stringify(parsed.on) !== JSON.stringify(parsed.off);
		rows.push({ key, state: allNull ? "NO-ELEMENT" : differs ? "ACTIVE" : "INERT", on: parsed.on, off: parsed.off });
	}

	console.log("switch verification — " + packId + " (on vs easy-off-<key>)");
	console.log("");
	let active = 0, inert = 0, noEl = 0;
	for (const row of rows) {
		const mark = row.state === "ACTIVE" ? "✓" : row.state === "INERT" ? "✗" : "·";
		console.log("  " + mark + " " + row.key.padEnd(15) + row.state);
		if (row.state === "ACTIVE") active += 1;
		else if (row.state === "INERT") inert += 1;
		else noEl += 1;
	}
	console.log("");
	console.log("生效 " + active + " / 惰性 " + inert + " / 未找到元素 " + noEl + " / 共 " + rows.length);

	if (inert > 0) {
		console.log("");
		console.log("惰性开关的两种快照:");
		for (const row of rows.filter((r) => r.state === "INERT")) {
			console.log("  " + row.key);
			console.log("    on : " + JSON.stringify(row.on));
			console.log("    off: " + JSON.stringify(row.off));
		}
	}
	cdp.close();
	process.exit(inert === 0 ? 0 : 1);
} finally {
	child.kill();
}
