// Extract one file from app.asar by path.
const fs = require('node:fs');

const ASAR = 'D:\\My AI\\DeepSeek Harness\\resources\\app.asar';
const target = process.argv[2];
const out = process.argv[3];
if (!target || !out) { console.error('usage: node _asar_get.cjs <asarPath> <outFile>'); process.exit(1); }

const fd = fs.openSync(ASAR, 'r');
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
const jsonSize = head.readUInt32LE(12);
const jsonBuf = Buffer.alloc(jsonSize);
fs.readSync(fd, jsonBuf, 0, jsonSize, 16);
const header = JSON.parse(jsonBuf.toString('utf8'));
const baseOffset = 16 + jsonSize;

function find(node, prefix) {
	for (const [name, entry] of Object.entries(node.files || {})) {
		const path = prefix + '/' + name;
		if (entry.files) {
			const hit = find(entry, path);
			if (hit) return hit;
		} else if (path === target) {
			return entry;
		}
	}
	return null;
}
const entry = find(header, '');
if (!entry) { console.error('not found:', target); process.exit(2); }
const buf = Buffer.alloc(entry.size);
fs.readSync(fd, buf, 0, entry.size, baseOffset + Number(entry.offset));
fs.writeFileSync(out, buf);
console.log('wrote', out, entry.size, 'bytes from', target);