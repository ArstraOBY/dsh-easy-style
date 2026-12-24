// Audit slot naming across every pack: key, visible label, and the description.
//
// The rule being checked: the KEY must be the neutral slot name (so storage and
// cross-pack mapping stay stable), while the LABEL may be personalised — but when
// it is, the description has to say what the slot actually does, or the user reads
// 「时隙流明」 and cannot tell it controls the top edge.
//
// Prints one row per slot per pack: key / label / whether the description names
// the slot's function.

import { readFileSync, existsSync, readdirSync } from 'node:fs';

const PLUGIN_LIB = 'D:/My AI/Plugin/dsh-easy-style/lib';
const OUT = 'out';

// The neutral key each slot must use, and the words a description should carry
// to count as "explains the function".
const SLOTS = [
	['fonts', '标题字体', ['字体']],
	['darkLock', '锁定墨色', ['深色', '墨色', '锁定']],
	['scrollbar', '滚动条与选区', ['滚动', '选区']],
	['plate', '底板', ['底', '板']],
	['focusRing', '焦点环', ['焦点', '键盘']],
	['topEdge', '顶部光带', ['顶', '边', '光带']],
	['headingGlow', '标题辉光', ['标题', '辉光', '光']],
	['logo', 'Logo 动效', ['Logo', '标志', '动效']],
	['sessionTint', '会话行配色', ['会话', '行']],
	['selectedRow', '选中会话', ['选中', '会话']],
	['rowHover', '悬停效果', ['悬停', '鼠标']],
	['sidebarChrome', '侧栏细节', ['侧栏', '细节']],
	['composer', '输入框', ['输入']],
	['primaryButton', '主按钮', ['按钮']],
	['workingHud', '生成态 HUD', ['生成', '状态']],
	['progressBar', '进度光条', ['进度', '光条', '流光', '生成时']],
	['emptyLine', '空状态文案', ['空', '文案', '状态']],
	['codeBlock', '代码块', ['代码']],
	['missionDock', '目标栏', ['目标', '栏']],
	['sendHint', '发送提示', ['发送', '提示']],
	['notices', '通知', ['通知', '提示']],
	['errorAlert', '错误告警', ['错误', '告警']],
	['tabTitle', '标签页标题', ['标签', '标题', '页']]
];

function loadPacks() {
	const packs = [];
	for (const name of readdirSync(PLUGIN_LIB)) {
		const m = /^client\.([a-z0-9-]+)\.js$/.exec(name);
		if (m === null || m[1] === 'wallpaper') continue;
		packs.push({ id: m[1], where: 'installed', path: PLUGIN_LIB + '/' + name });
	}
	for (const name of readdirSync(OUT)) {
		const m = /^client\.([a-z0-9-]+)\.js$/.exec(name);
		if (m === null) continue;
		if (packs.some((p) => p.id === m[1])) continue;
		packs.push({ id: m[1], where: 'generated', path: OUT + '/' + name });
	}
	return packs;
}

// Parse the TOGGLES array: key / group / label / en / def / desc.
function toggles(src) {
	const out = [];
	const re = /\{ key: "(\w+)", group: "(\w+)", label: "([^"]+)", en: "([^"]+)", def: (?:true|false),\s*\n?\s*desc: "((?:[^"\\]|\\.)*)"/g;
	let m;
	while ((m = re.exec(src)) !== null) {
		out.push({ key: m[1], group: m[2], label: m[3], en: m[4], desc: m[5].replace(/\\"/g, '"') });
	}
	return out;
}

const packs = loadPacks();
const report = [];

for (const pack of packs) {
	const src = readFileSync(pack.path, 'utf8');
	const list = toggles(src);
	report.push({ pack, list });
}

console.log('=== 槽位键名审计 ===');
console.log('');

let problems = 0;

for (const { pack, list } of report) {
	const byKey = new Map(list.map((t) => [t.key, t]));
	const rows = [];
	for (const [slot, neutralLabel, fnWords] of SLOTS) {
		const t = byKey.get(slot);
		if (t === undefined) {
			rows.push({ slot, state: 'MISSING', detail: '没有使用中性键名' });
			problems += 1;
			continue;
		}
		const personalised = t.label !== neutralLabel;
		const explains = fnWords.some((w) => t.desc.includes(w));
		rows.push({
			slot,
			state: personalised ? (explains ? 'OK-个性化' : 'NO-DESC') : 'OK-中性',
			label: t.label,
			desc: t.desc
		});
		if (personalised && !explains) problems += 1;
	}

	const bad = rows.filter((r) => r.state === 'MISSING' || r.state === 'NO-DESC');
	console.log(pack.id + ' (' + pack.where + ') — ' + list.length + ' 开关, 异常 ' + bad.length);
	for (const r of rows) {
		if (r.state === 'MISSING') {
			console.log('  ✗ ' + r.slot.padEnd(15) + ' 键名缺失');
		} else if (r.state === 'NO-DESC') {
			console.log('  ✗ ' + r.slot.padEnd(15) + ' 「' + r.label + '」说明未点明功能: ' + r.desc.slice(0, 50));
		}
	}
	const personalisedRows = rows.filter((r) => r.state === 'OK-个性化');
	if (personalisedRows.length > 0) {
		console.log('  个性化显示名 ' + personalisedRows.length + ' 项: ' + personalisedRows.map((r) => r.slot + '→' + r.label).join(', '));
	}
	console.log('');
}

console.log('总计异常: ' + problems);
