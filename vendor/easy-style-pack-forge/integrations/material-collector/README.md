# material-collector（素材收集）Skill

A DSH skill bundle for collecting and curating high-quality game/animation reference material.

## What it provides

A DSH Skill named `material-collector` (display title: 素材收集). When loaded, it gives the agent:

- Rule classes: **general** (multi-product) and **specified** (single product; takes precedence when conflicting, unspecified parts fall back to general).
  - Current specified rule: **鸣潮 official videos** — search Bilibili official account「鸣潮」space by target name and download strongly related official videos; official 4K download is allowed (overrides the general 1080p-only rule); fan/二创 remain under general rules.
- Official-first source priority:
  - Images: Bilibili same-name official account dynamics → game official website → official community → other mainstream platforms' same-name official accounts (Weibo, Xiaohongshu, TapTap, Xiaoheihe) → other channels
  - Videos: Bilibili same-name official account published videos and dynamics → game official website → official community → other channels
- Document layout: `<target>_资料卡.md` directly in the target root, with source links appended as an appendix; no `<target>_文案` folder
- Asset quotas and caps: official images ≥15, fan images ≥8, total images ≤30; official videos ≥5, fan videos ≥5 (≤7), total videos ≥8. Emoji packs are no longer collected (existing emoji folders are kept and ignored by audit). Video collection is asked before starting when the request does not mention it.
- Human review memory: after each round the lead runs `scripts/collection_state.py finalize`, reminds the user to review, and next time runs `reconcile` so user-deleted images/videos are recorded in `<target>\_采集记录.json` and skipped. Only reconcile adds exclusions. Finalize records the end-of-round inventory, so archiving a file during collection does not mark it as user-deleted.
- Image/video validation rules: min short side 1080, dHash dedupe, 1080p ffprobe checks
- Unified naming (`YYYY.MM.DD_官方|同人|二创_platform_location_name_sequence.ext`), provenance lists, author backfill, address lists
- Browser hygiene: use background Chrome targets created by `owned_page`. Never close a tab by URL or title. See `references/编排协议.md` for the baseline and cleanup steps.
- Cleanup SOP: inventory → classify (safe / cautious / dangerous / permanent-keep); clean safe and cautious directly; **always ask the user via multi-select dialog before deleting any dangerous archive**; never delete source docs, skill package or final asset library
- Root-directory requirement: each install/machine must configure a material collection root before the skill can be used.

## First-use root-directory setup (required)

Every installation must ask the user to choose a root directory for all collected material. The skill stays unusable for collection until this is set.

**Recommended default to offer first**: create a `素材收集` folder inside the current session workspace and propose `<current workspace>\素材收集\` as the rootDir candidate (build it from the actual workspace absolute path). It is a recommendation, not a default — the user may confirm it or give another absolute path; do not write config or collect until they answer.

Config file (per profile, not shipped with the package):

Resolution order: `DSH_MATERIAL_COLLECTOR_CONFIG` → `$DSH_HOME/material-collector/config.json` → `~/.dsh/material-collector/config.json` (Windows: `%USERPROFILE%\.dsh\material-collector\config.json`).

```json
{ "rootDir": "D:\\MaterialLibrary\\" }
```

- `rootDir` must be an absolute path to an existing writable directory.
- When the config is missing, invalid, or `rootDir` is empty/relative/nonexistent/not a directory/not writable, loading the skill returns only a setup prompt: ask the user for a valid root directory, write it to `config.json`, reload the skill, then collect.
- Example: `D:\MaterialLibrary\` (use the absolute path for your own machine).

## Contents

- `SKILL.md` — skill instructions (portable Agent Skill frontmatter at top) and trigger guide
- `config.example.json` — empty root-directory config template
- `references/编排协议.md` — orchestration protocol
- `references/图片收集SOP.md` — image SOP (official/fan quotas, no emoji collection)
- `references/视频收集SOP.md` — video SOP
- `references/文案整理SOP.md` — docs/lore SOP
- `references/规则分类.md` — general/specified rule catalog
- `references/清理与缓存管理SOP.md` — cleanup SOP and 2026-12-20 record
- `index.js` / `cordis.patch.yml` / `package.json` — DSH Host bundle adapter (root gate + skill provider)
- `scripts/selftest.mjs` — config/provider/package self-test
- `scripts/check-root.mjs` — portable root-directory gate; exit 0 + rootDir on success, exit 1 with guidance otherwise
- `scripts/sync-docs.mjs` — canonical `references/` → workspace `素材收集能力/` sync/check
- `scripts/audit_library.py` — optional read-only library audit
- `scripts/collection_state.py` — collection manifest, human-review reminder, reconcile and user-removed candidate exclusion
- `locale/*.json`, `icon.svg` — DSH plugin manager display metadata

## Install

### Codex / Claude Code (portable Agent Skill)

This directory is already a valid Agent Skill folder: `SKILL.md` sits at the root and starts with YAML `name` / `description`, with `references/` and optional `scripts/` beside it. Copy or symlink this whole `material-collector/` directory to:

- **Codex**：`~/.codex/skills/material-collector/`（个人）或项目内 `.codex/skills/material-collector/`；用 `$material-collector` 或 `/skills` 调用。
- **Claude Code**：`~/.claude/skills/material-collector/` 或 `.claude/skills/material-collector/`；用 `/material-collector` 或自然语言触发。

Before collecting, configure `rootDir` in the per-machine config file above (or let the agent ask you for an absolute path and write it there). Then run:

```bash
node scripts/check-root.mjs
```

Exit code 0 prints the usable rootDir; exit code 1 prints the reason and setup instructions — the agent must not collect until this check passes.

### DSH (bundle adapter)

Use DSH `plugin_manager` action `install_bundle` with target set to this skill directory, or in the desktop UI open **Plugins → Add plugin** and select this directory. `package.json`, `index.js`, and `cordis.patch.yml` are DSH-only adapter files.

After installation, the skill appears in the skill catalog as `material-collector`; **first ask the user to specify the material collection root directory and write it to the config file above**, then load the skill with the `skill` tool or invoke it from a session.

## Self-test and maintenance scripts

```bash
node scripts/selftest.mjs
node scripts/check-root.mjs
node scripts/sync-docs.mjs --check
node scripts/sync-docs.mjs --write
node scripts/sync-docs.mjs --write --prune
python scripts/audit_library.py [--root <dir>] [--videos auto|skip|required] [--allow-fan-shortfall] [--strict] [--json <report.json>]
```

- `selftest.mjs`: checks config states (missing/invalid/empty/relative/nonexistent/not-directory/valid), actual `SKILL.md` YAML frontmatter and DSH metadata parity, provider lifecycle (`apply`/`ctx.effect`), `engines.dsh`, package files, and SOP/reference hash parity when the workspace `素材收集能力` directory is present (fails if a reference is missing).
- `sync-docs.mjs`: canonical docs live in `references/`; `--check` reports mismatches and extra `.md` files, `--write` updates the workspace `素材收集能力` directory (or `--target <dir>` / `MATERIAL_COLLECTOR_DOCS_DIR`), and `--write --prune` removes extra target `.md` files. When the default target is absent, `--write` requires an explicit target.
- `audit_library.py`: read-only check of images (short side + dHash with bucket index), videos (concurrent ffprobe short side), card/source appendix, `视频地址.txt`, legacy `_文案` folders, quotas and filename conventions. Needs Pillow and ffprobe; `--strict` makes warnings fail.

### Audit and maintenance

Use `--videos required` for a video request, `skip` for a non-video request and `auto` for a mixed library. Auto checks targets that actually contain video files. With documented scarcity `--allow-fan-shortfall` waives only the fan minimum. Official count, total and fan cap remain active. Audit uses a 256-bit dHash plus pixel confirmation. The v1 exclusion list keeps its original 64-bit dHash.

In the canonical maintenance checkout only, run `python scripts/sync-all-copies.py --check` for read-only validation. A full sync writes external copies, so reserve it for an authorized maintenance run. The optional `--install-hook` installs the local pre-commit check. Do not install this hook in an isolated test checkout without the framework and docs mirrors.

- `MATERIAL_COLLECTOR_SOURCE` selects the Skill directory. `MATERIAL_COLLECTOR_DOCS_DIR` selects its reference mirror.
- `EASY_STYLE_FRAMEWORK` and `EASY_STYLE_PLUGIN_VENDOR` select the framework and its plugin snapshot directory. Both destinations must exist. `MATERIAL_COLLECTOR_BACKUP_DIR` changes the backup root. `NODE_BIN` selects Node.
- Verification compares source files against both copies, allowing the documented framework banners. A matching version number alone does not pass.
- The state CLI returns 2 on invalid state. Restore a verified backup before retrying. For `is-excluded`, 1 indicates a match and 0 indicates no match.

## External dependencies for actual collection

This bundle contains instructions only; it does not bundle download scripts or binaries. For end-to-end collection the host needs Python with Pillow and yt-dlp, curl, ffmpeg/ffprobe, and Chrome for logged-in browsing.

## Notes

- The skill is read-only guidance; it does not alter game files, accounts, or third-party services.
- Source materials remain the property of their respective rights holders; use for personal study and fan creation only.
