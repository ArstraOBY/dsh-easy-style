// Mutation-test the motif contract assertions.
//
// A green check proves nothing until you have watched it go red. Each mutation below
// breaks one property the contract protects; selfcheck must name it.
import { readFileSync, writeFileSync, copyFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const MOTIFS = 'lib/motifs.js';
const BACKUP = '.tmp.motifs.mutation.js';

const MUTATIONS = [
	{
		label: 'fixed layer loses its explicit size',
		from: 'const box = (body, w, h) =>\n\t`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"`',
		to: 'const box = (body, w, h) =>\n\t`<svg xmlns="http://www.w3.org/2000/svg"`'
	},
	{
		label: 'fixed layer re-adds preserveAspectRatio=none',
		from: '\t+ ` viewBox="0 0 ${w} ${h}">${body}</svg>`;',
		to: '\t+ ` viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${body}</svg>`;'
	},
	{
		label: 'the paired layer falls back to stretching',
		from: '\t\t"  background-size: auto 100%, auto 100%;",',
		to: '\t\t"  background-size: 100% 100%, auto 100%;",'
	}
];

copyFileSync(MOTIFS, BACKUP);
const original = readFileSync(MOTIFS, 'utf8');

let caught = 0;
try {
	for (const m of MUTATIONS) {
		if (original.includes(m.from) !== true) {
			console.log('SKIP  ' + m.label + ' — anchor not found');
			continue;
		}
		writeFileSync(MOTIFS, original.replace(m.from, m.to), 'utf8');
		let out = '';
		try {
			out = execFileSync('node', ['tools/selfcheck.mjs'], { encoding: 'utf8' });
		} catch (e) {
			out = (e.stdout || '') + (e.stderr || '');
		}
		const failed = /FAILED/.test(out);
		if (failed) caught += 1;
		console.log((failed ? 'CAUGHT ' : 'MISSED ') + m.label);
		writeFileSync(MOTIFS, original, 'utf8');
	}
} finally {
	writeFileSync(MOTIFS, original, 'utf8');
	try { unlinkSync(BACKUP); } catch (e) { /* ignore */ }
}

console.log('');
console.log(caught + ' / ' + MUTATIONS.length + ' mutations caught');
process.exit(caught === MUTATIONS.length ? 0 : 1);