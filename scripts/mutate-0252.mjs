// Mutation test for the release-pipeline contract in check.mjs.
//
// The workflow now publishes only through npm Trusted Publishing (OIDC), runs
// the full offline check suite before publishing, pins its actions/npm version,
// and serializes releases behind the `release` environment. Each mutation
// below reverts one piece of that contract and must be caught by check.mjs.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const RELEASE = ".github/workflows/release.yml";
const GUIDE = "PUBLISHING.md";

const MUTATIONS = [
	{
		name: "the workflow stops asking for an OIDC token",
		file: RELEASE,
		from: "  id-token: write\n",
		to: ""
	},
	{
		name: "the trusted-publisher publish step is deleted",
		file: RELEASE,
		from: "      - name: Publish to npm (trusted publisher)\n        if: ${{ steps.npmcheck.outputs.exists != 'true' }}\n        run: npm publish --access public --provenance\n",
		to: ""
	},
	{
		name: "publishing loses provenance",
		file: RELEASE,
		from: "run: npm publish --access public --provenance\n      - name: Package release tarball",
		to: "run: npm publish --access public\n      - name: Package release tarball"
	},
	{
		name: "the workflow starts asking for a one-time code",
		file: RELEASE,
		from: "run: npm publish --access public --provenance\n      - name: Package release tarball",
		to: "run: npm publish --access public --provenance --otp=123456\n      - name: Package release tarball"
	},
	{
		name: "the workflow regains a token publish path",
		file: RELEASE,
		from: "      - name: Publish to npm (trusted publisher)\n",
		to: "      - name: Publish to npm (token)\n        env:\n          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}\n"
	},
	{
		name: "the release stops running the full check suite",
		file: RELEASE,
		from: "      - name: Offline checks\n        run: npm run check\n",
		to: "      - name: Offline checks\n        run: node scripts/check.mjs\n"
	},
	{
		name: "an action is unpinned back to a moving major tag",
		file: RELEASE,
		from: "actions/checkout@11d5960a326750d5838078e36cf38b85af677262",
		to: "actions/checkout@v4"
	},
	{
		name: "npm is unpinned back to latest",
		file: RELEASE,
		from: "npm install -g npm@11.5.1",
		to: "npm install -g npm@latest"
	},
	{
		name: "release loses its serialization or environment gate",
		file: RELEASE,
		from: "    environment:\n      name: release\n",
		to: "    environment:\n      name: other\n"
	},
	{
		name: "the tag/version agreement stops being enforced",
		file: RELEASE,
		from: "Tag $tag does not match package.json",
		to: "Version mismatch"
	},
	{
		name: "the already-published guard stops marking its result",
		file: RELEASE,
		from: "\"exists=true\" >> $env:GITHUB_OUTPUT",
		to: "\"exists=maybe\" >> $env:GITHUB_OUTPUT"
	},
	{
		name: "release notes regress to generated compare link",
		file: RELEASE,
		from: "gh release create $tag \"$env:TARBALL\" --title \"dsh-easy-style $tag\" --notes-file $notes",
		to: "gh release create $tag \"$env:TARBALL\" --title \"dsh-easy-style $tag\" --generate-notes"
	},
	{
		name: "the guide points the trust command at the wrong package",
		file: GUIDE,
		from: "npm trust github dsh-easy-style",
		to: "npm trust github some-other-package"
	},
	{
		name: "the guide drops the reason a bypass-2FA token cannot configure trust",
		file: GUIDE,
		from: "403 Granular access tokens that bypass two-factor authentication may not perform this action",
		to: "403 the registry returned an error"
	}
];

const repaired = sweep();
if (repaired.length > 0) console.log("repaired leftovers: " + repaired.join(", "));

const files = Array.from(new Set(MUTATIONS.map((m) => m.file)));
for (const file of files) {
	if (!beginMutation(file)) {
		console.error("a .mutbak already exists for " + file + "; refusing to start");
		process.exit(2);
	}
}

function run() {
	try {
		execFileSync(process.execPath, [join(ROOT, "scripts", "check.mjs")], {
			encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 180000
		});
		return false;
	} catch (error) {
		if (error.signal === "SIGTERM" || error.code === "ETIMEDOUT" || error.killed === true) return true;
		const text = String(error.stdout || "") + String(error.stderr || "");
		return (text.match(/^FAIL /gm) || []).length > 0
			|| /harness failed|SyntaxError|ReferenceError/.test(text);
	}
}

const dead = [];
try {
	for (const m of MUTATIONS) {
		const src = read(m.file);
		const hits = src.split(m.from).length - 1;
		if (hits === 0) {
			dead.push(m.name + "  [ANCHOR MISSING]");
			console.log("DEAD    " + m.name + "  [ANCHOR MISSING]");
			continue;
		}
		if (hits > 1) {
			dead.push(m.name + "  [ANCHOR AMBIGUOUS x" + hits + "]");
			console.log("DEAD    " + m.name + "  [ANCHOR AMBIGUOUS x" + hits + "]");
			continue;
		}
		write(m.file, src.replace(m.from, m.to));
		let caught = false;
		try { caught = run(); } finally { write(m.file, src); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	for (const file of files) restore(file);
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
