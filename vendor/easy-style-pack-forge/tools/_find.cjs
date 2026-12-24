// Find windows around needles in a minified bundle.
const fs = require('node:fs');
const file = process.argv[2];
const needles = process.argv.slice(3);
const text = fs.readFileSync(file, 'utf8');
for (const n of needles) {
	let i = 0, count = 0;
	while ((i = text.indexOf(n, i)) !== -1 && count < 3) {
		console.log('=== %s #%d @%d', n, count + 1, i);
		console.log(text.slice(Math.max(0, i - 260), i + 340).replace(/\n/g, '⏎'));
		console.log('');
		i += n.length;
		count++;
	}
	if (count === 0) console.log('=== %s : not found', n);
}