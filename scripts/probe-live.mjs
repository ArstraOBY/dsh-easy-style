// End-to-end: does the sweep resolve to exactly one element in the LIVE GUI?
//
//   node scripts/probe-live.mjs [url]
//
// The offline probes model the shell; this one reads the running application.
// It is the only check that can catch "the selector is right but the class
// names changed", and it verifies the two facts the fix depends on:
//   · `[class*='_frame']` matches more than one element in the real tree;
//   · adding `:has(> [class*='_sidebarCol'])` reduces that to exactly one.
//
// Connects over the DevTools protocol. Exits 0 with SKIP when the app is not
// running with a debugging port (the normal case for a plain `dsh web`).

import { existsSync } from "node:fs";

const target = process.argv[2] || "http://127.0.0.1:9222/json";
const GUI = "http://127.0.0.1:2456";

async function fetchJson(url) {
	const res = await fetch(url);
	if (!res.ok) throw new Error(url + " → " + res.status);
	return res.json();
}

async function main() {
	let tabs;
	try {
		tabs = await fetchJson(target);
	} catch (error) {
		console.log("SKIP: no DevTools endpoint at " + target);
		console.log("      start the GUI with a debugging port to run this probe.");
		return 0;
	}
	const page = tabs.find((t) => t.type === "page" && t.webSocketDebuggerUrl !== undefined);
	if (page === undefined) {
		console.log("SKIP: no page target on the DevTools endpoint");
		return 0;
	}

	const WebSocket = globalThis.WebSocket;
	if (WebSocket === undefined) {
		console.log("SKIP: this Node build has no global WebSocket");
		return 0;
	}

	const ws = new WebSocket(page.webSocketDebuggerUrl);
	let seq = 0;
	const pending = new Map();
	ws.addEventListener("message", (event) => {
		const msg = JSON.parse(event.data);
		if (msg.id !== undefined && pending.has(msg.id)) {
			pending.get(msg.id)(msg);
			pending.delete(msg.id);
		}
	});
	await new Promise((resolve, reject) => {
		ws.addEventListener("open", resolve);
		ws.addEventListener("error", reject);
	});
	const send = (method, params) => new Promise((resolve) => {
		seq += 1;
		pending.set(seq, resolve);
		ws.send(JSON.stringify({ id: seq, method, params: params || {} }));
	});

	const evaluate = async (expression) => {
		const reply = await send("Runtime.evaluate", {
			expression, returnByValue: true, awaitPromise: true
		});
		if (reply.error !== undefined) throw new Error(JSON.stringify(reply.error));
		const result = reply.result;
		if (result.exceptionDetails !== undefined) {
			throw new Error(result.exceptionDetails.text + " " + JSON.stringify(result.exceptionDetails.exception));
		}
		return result.result.value;
	};

	await send("Runtime.enable");

	const data = await evaluate(`(() => {
		const all = [...document.querySelectorAll("[class*='_frame']")];
		const shell = [...document.querySelectorAll("[class*='_frame']:has(> [class*='_sidebarCol'])")];
		return {
			url: location.href,
			allCount: all.length,
			allClasses: all.map((el) => el.className).slice(0, 12),
			shellCount: shell.length,
			shellClass: shell.length === 1 ? shell[0].className : null,
			hasRoot: document.getElementById("root") !== null,
			packAttr: document.body.getAttribute("data-easy-pack")
		};
	})()`);

	ws.close();

	const failures = [];
	const need = (cond, msg) => { if (!cond) failures.push(msg); };

	console.log("live page:", data.url);
	console.log("  data-easy-pack :", data.packAttr);
	console.log("  _frame matches :", data.allCount, JSON.stringify(data.allClasses));
	console.log("  shell matches  :", data.shellCount, JSON.stringify(data.shellClass));
	console.log("  #root present  :", data.hasRoot);

	need(data.allCount > 1, "the substring selector did not match more than one element — the hazard this fix addresses is not present in this build");
	need(data.shellCount === 1, "the shell selector resolved to " + data.shellCount + " elements, not 1");
	need(data.hasRoot, "#root is missing, so the sweep would not paint");

	if (failures.length > 0) {
		console.log("\nLIVE PROBE FAILED:");
		for (const f of failures) console.log("  - " + f);
		return 1;
	}
	console.log("\nLIVE PROBE OK: the shell selector pins one frame out of " + data.allCount + ".");
	return 0;
}

process.exit(await main());
