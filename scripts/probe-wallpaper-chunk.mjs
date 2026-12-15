// Simulate the REAL client-module loader, including the name gate.
//
// This file exists because the first fix for "wallpaper never plays" was
// incomplete in a way the probe of the day could not see. The runtime had been
// converted to a `__ModuleLoader__` chunk and a probe confirmed it parsed as a
// classic script — but the file was still named `wallpaper-client.js`, and the
// loader gates on the NAME before it ever fetches bytes:
//
//     const CLIENT_CHUNK = /^client\.[A-Za-z0-9][A-Za-z0-9._-]*\.js$/;
//     require.async = async spec => {
//       if (!spec.startsWith("./")) return await this.import(spec);
//       const fileName = spec.slice(2);
//       if (!CLIENT_CHUNK.test(fileName))
//         throw new Error("invalid relative chunk request");
//       return await this.importChunk(ownerId, fileName);
//     };
//
// (copied from @deepseek-ai/dsh-client-modules/lib/client.js)
//
// So both gates are exercised here: the name, and the format. The last check
// proves the name gate is actually live by feeding it the old name and
// requiring a rejection — otherwise this probe could pass by never testing it.

import { readFileSync } from "node:fs";
import vm from "node:vm";

const LIB = new URL("../lib/", import.meta.url);
const CLIENT_CHUNK = /^client\.[A-Za-z0-9][A-Za-z0-9._-]*\.js$/;

let pass = 0;
let fail = 0;
const check = (name, cond, detail) => {
	if (cond) { pass += 1; console.log("PASS " + name + (detail ? "  [" + detail + "]" : "")); }
	else { fail += 1; console.log("FAIL " + name + (detail ? "  [" + detail + "]" : "")); }
};

const read = (file) => readFileSync(new URL(file, LIB), "utf8");

// ── the registry, behaving as the real one does ──
const factories = new Map();
const register = (registration) => {
	if (registration.chunk !== undefined && !CLIENT_CHUNK.test(registration.chunk)) {
		throw new Error("client-modules: invalid package-local chunk " + JSON.stringify(registration.chunk));
	}
	const id = registration.chunk === undefined
		? registration.id
		: registration.id + "/" + registration.chunk;
	factories.set(id, registration.factory);
};

const evaluate = (file) => {
	const sandbox = {
		window: { __ModuleLoader__: { load: register } },
		console,
		setTimeout: () => 0,
		clearTimeout: () => {},
		Math, Date, JSON, Array, Object, String, Number, Boolean, Error
	};
	vm.createContext(sandbox);
	new vm.Script(read(file), { filename: file }).runInContext(sandbox);
};

// ── gate 1: registration ──
for (const file of ["client.js", "client.qingxiao.js", "client.cyberpunk.js", "client.wallpaper.js"]) {
	let ok = true;
	let why = "";
	try { evaluate(file); } catch (error) { ok = false; why = error.message; }
	check(file + " registers without throwing", ok, why || "ok");
}

// ── gate 2: require.async's name check, then the factory ──
const importChunk = (ownerId, fileName) => {
	const factory = factories.get(ownerId + "/" + fileName);
	if (factory === undefined) throw new Error("bundle " + fileName + " did not register");
	return factory(() => ({}));
};

const requireAsync = (ownerId, spec) => {
	if (!spec.startsWith("./")) throw new Error("only relative specs are simulated");
	const fileName = spec.slice(2);
	if (!CLIENT_CHUNK.test(fileName)) {
		throw new Error("client-modules: invalid relative chunk request " + JSON.stringify(spec));
	}
	return importChunk(ownerId, fileName);
};

// The request string comes from the hub's source, not from this file, so a
// rename on one side without the other fails here.
const hub = read("client.js");
const request = /require\.async\("(\.\/[\w.-]+\.js)"\)/.exec(hub);
check("the hub has a relative require.async call", request !== null, request && request[1]);

if (request !== null) {
	let mod = null;
	let err = "";
	try { mod = requireAsync("dsh-easy-style", request[1]); } catch (error) { err = error.message; }
	check("require.async(" + request[1] + ") resolves", mod !== null, err || "ok");
	check("the resolved module exports createWallpaper",
		mod !== null && typeof mod.createWallpaper === "function");

	// A factory that exports the right name can still be broken on construction;
	// build one runtime against a minimal DOM to prove the whole path works.
	if (mod !== null && typeof mod.createWallpaper === "function") {
		const el = () => ({
			style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => "" },
			setAttribute() {}, appendChild() {}, insertBefore() {}, removeChild() {},
			children: [], id: "", className: "", parentNode: null, isConnected: true,
			remove() {}, play: () => Promise.resolve(), pause() {}, load() {}
		});
		const doc = {
			documentElement: el(), body: el(), head: el(), hidden: false,
			createElement: el, getElementById: () => null,
			addEventListener() {}, removeEventListener() {}
		};
		let built = null;
		try {
			built = mod.createWallpaper({ doc, win: { matchMedia: () => ({ matches: false }) }, endpoint: "easy/wallpaper" });
		} catch (error) { built = null; }
		check("the runtime can be constructed through the loader path",
			built !== null && typeof built.configure === "function" && typeof built.destroy === "function");
	}
}

// ── gate 3: prove the name gate is live ──
let rejected = false;
try { requireAsync("dsh-easy-style", "./wallpaper-client.js"); } catch (error) {
	rejected = error.message.includes("invalid relative chunk request");
}
check("the loader still rejects a name without the client. prefix", rejected);

console.log("");
console.log(pass + " checks, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
