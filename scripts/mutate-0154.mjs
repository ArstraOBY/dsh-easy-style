import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, copyFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHECK = join(ROOT, "scripts", "check.mjs");
const HUB = "lib/client.js";
const BAK = HUB + ".mutbak";
const M = [
  { n: "the 200-character clip comes back",
    from: "\t\t\t\t.filter((line) => line !== \"\");",
    to: "\t\t\t\t.filter((line) => line !== \"\")\n\t\t\t\t.map((line) => line.slice(0, 200));" },
  { n: "the footnote promises a truncation again",
    from: "原样保存；", to: "超长的行会截到 200 字；" }
];
function run() {
  try { execFileSync(process.execPath, [CHECK], { encoding: "utf8", stdio: ["ignore","pipe","pipe"] }); return false; }
  catch (e) { const t = String(e.stdout||"")+String(e.stderr||"");
    return (t.match(/^FAIL /gm)||[]).length > 0 || /harness failed|SyntaxError/.test(t); }
}
copyFileSync(HUB, BAK);
const dead = [];
try {
  for (const m of M) {
    const src = readFileSync(HUB, "utf8");
    if (!src.includes(m.from)) { dead.push(m.n + " [ANCHOR MISSING]"); continue; }
    writeFileSync(HUB, src.replace(m.from, m.to), "utf8");
    let c = false; try { c = run(); } finally { writeFileSync(HUB, src, "utf8"); }
    console.log((c ? "CAUGHT  " : "DEAD    ") + m.n);
    if (!c) dead.push(m.n);
  }
} finally { copyFileSync(BAK, HUB); try { unlinkSync(BAK); } catch(e){} }
console.log("");
if (dead.length === 0) { console.log("all " + M.length + " caught"); process.exit(0); }
console.log("NOT caught: " + dead.join(", ")); process.exit(1);
