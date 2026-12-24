// The easy-style-pack-forge Skill, bundled inside the easy-style plugin itself.
//
// It used to live only in the separate @local/easy-style-pack-forge bundle, so
// anyone who installed the easy-style plugin from the market still had to
// install a second plugin before they could make style packs. The plugin now
// carries both the Skill documents (`skills/easy-style-pack-forge/`) and the
// vendored framework (`vendor/easy-style-pack-forge/`), and registers one
// skills provider that points at both paths.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SKILL_DIR = path.join(ROOT, "skills", "easy-style-pack-forge");
const SKILL_FILE = path.join(SKILL_DIR, "SKILL.md");
const FRAMEWORK_DIR = path.join(ROOT, "vendor", "easy-style-pack-forge");

const candidate = {
	name: "easy-style-pack-forge",
	description:
		"easy-style 风格包通用创作框架（风格包创作框架）：从一张图或一段文字产出符合插件全部架构契约的真风格包。含正交设计轴、快速制作模式、强制确认门禁、卡片设计逻辑与多层验收工具；框架随 easy-style 插件自带。",
	whenToUse:
		"用户想为 easy-style 插件新建风格包、给一个角色/立绘/配色做主题、把某个包改得更有差异感、或排查风格包不生效/卡片不显示时。框架与插件均已内置，加载即可使用。",
	invocation: { modelInvocable: true, userInvocable: true },
	provider: "dsh-easy-style-pack-forge",
	source: "bundled",
	resourceBase: { kind: "directory", path: SKILL_DIR },
	rank: 620,
	locator: SKILL_FILE,
	metadata: {
		repository: "https://github.com/ArstraOBY/dsh-easy-style",
		skillPath: "skills/easy-style-pack-forge",
		frameworkPath: "vendor/easy-style-pack-forge"
	}
};

const provider = {
	name: "dsh-easy-style-pack-forge",
	list: () => Promise.resolve([candidate]),
	async get(_candidate) {
		let content;
		try {
			const skill = await readFile(SKILL_FILE, "utf8");
			content = [
				"> 本机路径：",
				"> - 框架目录 `" + FRAMEWORK_DIR + "`（easy-style 插件内置 vendor）",
				"> - 插件目录 `" + ROOT + "`（easy-style 插件；写入新包时改这里的 lib/）",
				"> 下文命令中的 `<FRAMEWORK>` 与 `<PLUGIN>` 分别指这两个目录。",
				"> 本 Skill 由 dsh-easy-style 插件内置提供，源码仓库：https://github.com/ArstraOBY/dsh-easy-style（skills/easy-style-pack-forge + vendor/easy-style-pack-forge）。",
				"> 单独更新本 Skill 时直接修改插件仓库内对应文件并随插件仓库提交/推送即可。",
				"",
				skill
			].join("\n");
		} catch (error) {
			content = [
				"# 风格包创作框架：Skill 文件缺失",
				"",
				"无法读取 " + SKILL_FILE + "：" + (error && error.message ? error.message : String(error)),
				"请重新安装 dsh-easy-style 插件。"
			].join("\n");
		}
		return {
			name: candidate.name,
			description: candidate.description,
			whenToUse: candidate.whenToUse,
			invocation: candidate.invocation,
			provider: candidate.provider,
			source: candidate.source,
			resourceBase: candidate.resourceBase,
			metadata: candidate.metadata,
			content
		};
	}
};

export { provider as stylePackSkillProvider };
export { candidate as stylePackSkillCandidate, SKILL_DIR, SKILL_FILE, FRAMEWORK_DIR };