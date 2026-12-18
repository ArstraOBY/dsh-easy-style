import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, copyFileSync, unlinkSync } from "node:fs";

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHECK = join(ROOT, "scripts", "check.mjs");
const HUB = "lib/client.js";
const BAK = HUB + ".mutbak";
const M = [
  { n: "the gate reads the wallpaper record again",
    from: "const personal = readPersonal();\n\t\t\t\tif (personal.motion === true) body.setAttribute(\"data-easy-ignore-motion\", \"on\");",
    to: "const base = readJson(WALL_KEY) || {};\n\t\t\t\tif (base.ignoreReducedMotion === true) body.setAttribute(\"data-easy-ignore-motion\", \"on\");" },
  { n: "a stored motion=false is honoured again instead of forced on",
    from: "\t\t\tconst out = JSON.parse(JSON.stringify(PERSONAL_DEFAULTS));\n\t\t\tif (stored === null || typeof stored !== \"object\") return out;",
    to: "\t\t\tconst out = JSON.parse(JSON.stringify(PERSONAL_DEFAULTS));\n\t\t\tif (stored !== null && typeof stored === \"object\" && typeof stored.motion === \"boolean\") out.motion = stored.motion;\n\t\t\tif (stored === null || typeof stored !== \"object\") return out;" },
  { n: "the motion key is dropped from the defaults",
    from: "\t\t\tmotion: true,\n", to: "" },
  { n: "applyPersonal stops publishing the gate",
    from: "if (p.motion === true) host.setAttribute(\"data-easy-ignore-motion\", \"on\");\n\t\t\telse host.removeAttribute(\"data-easy-ignore-motion\");",
    to: "void p;" },
  { n: "the motion feature stops running",
    from: "if (p.motion === true) host.setAttribute(\"data-easy-ignore-motion\", \"on\");",
    to: "if (false) host.setAttribute(\"data-easy-ignore-motion\", \"on\");" }
];

function run() {
  try {
    execFileSync(process.execPath, [CHECK], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 120000 });
    return false;
  } catch (e) {
    const t = String(e.stdout || "") + String(e.stderr || "");
    return (t.match(/^FAIL /gm) || []).length > 0 || /harness failed|SyntaxError|ReferenceError/.test(t);
  }
}

copyFileSync(HUB, BAK);
const dead = [];
try {
  for (const m of M) {
    const src = readFileSync(HUB, "utf8");
    if (!src.includes(m.from)) { dead.push(m.n + "  [ANCHOR MISSING]"); continue; }
    writeFileSync(HUB, src.replace(m.from, m.to), "utf8");
    let caught = false;
    try { caught = run(); } finally { writeFileSync(HUB, src, "utf8"); }
    console.log((caught ? "CAUGHT  " : "DEAD    ") + m.n);
    if (!caught) dead.push(m.n);
  }
} finally {
  copyFileSync(BAK, HUB);
  try { unlinkSync(BAK); } catch (e) {}
}
console.log("");
if (dead.length === 0) { console.log("all " + M.length + " mutations caught"); process.exit(0); }
console.log(dead.length + " NOT caught:"); for (const d of dead) console.log("  - " + d);
process.exit(1);
