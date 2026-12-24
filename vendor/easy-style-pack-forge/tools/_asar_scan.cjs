// Minimal asar reader: parse the header, list files, and grep one string.
// asar layout: [8-byte pickle header][4-byte size of the JSON header][JSON header]
const fs = require('node:fs');

const ASAR = 'D:\\My AI\\DeepSeek Harness\\resources\\app.asar';
const fd = fs.openSync(ASAR, 'r');
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
// Chromium pickle: uint32 size (4), then the payload size (4) at offset 4, then size again at 8? 
// The reliable field is the JSON length at offset 12.
const jsonSize = head.readUInt32LE(12);
const jsonBuf = Buffer.alloc(jsonSize);
fs.readSync(fd, jsonBuf, 0, jsonSize, 16);
const header = JSON.parse(jsonBuf.toString('utf8'));

const baseOffset = 16 + jsonSize;
const files = [];
(function walk(node, prefix) {
	for (const [name, entry] of Object.entries(node.files || {})) {
		const path = prefix + '/' + name;
		if (entry.files) walk(entry, path);
		else files.push({ path, size: entry.size || 0, offset: entry.offset === undefined ? null : Number(entry.offset) });
	}
})(header, '');

console.log('files:', files.length);

const needles = ['性能与用量', '缓存命中', 'cached'];
const targets = files.filter((f) => /\.(js|mjs|css|html|json)$/i.test(f.path) && f.size > 2000);
console.log('candidate text files:', targets.length);

for (const f of targets) {
	if (f.offset === null) continue;
	const buf = Buffer.alloc(f.size);
	fs.readSync(fd, buf, 0, f.size, baseOffset + f.offset);
	const text = buf.toString('utf8');
	for (const n of needles) {
		const at = text.indexOf(n);
		if (at !== -1) {
			console.log('HIT %s  needle=%s  at=%d', f.path, n, at);
			console.log('   ...', JSON.stringify(text.slice(Math.max(0, at - 120), at + 160)));
			break;
		}
	}
}
fs.closeSync(fd);