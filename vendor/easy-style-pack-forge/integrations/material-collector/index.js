import { randomBytes } from 'node:crypto'
import { open, readFile, stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const SKILL_FILE = path.join(ROOT, 'SKILL.md')

const FALLBACK_DESCRIPTION = '收集、补齐、整理、验收游戏/动画/角色/载具/作品素材（官方图、同人图、表情包、官方/二创视频、资料卡、来源链接）：官方来源优先、配额、dHash/ffprobe 校验、日期_类型_平台_位置_名称_序号命名、清理流程与交付。首次使用必须先指定素材收集根目录。'

export function resolveConfigFile(env = process.env) {
  const explicit = typeof env.DSH_MATERIAL_COLLECTOR_CONFIG === 'string' ? env.DSH_MATERIAL_COLLECTOR_CONFIG.trim() : ''
  if (explicit) return path.resolve(explicit)
  const dshHome = typeof env.DSH_HOME === 'string' && env.DSH_HOME.trim()
    ? env.DSH_HOME.trim()
    : path.join(homedir(), '.dsh')
  return path.join(dshHome, 'material-collector', 'config.json')
}

const REASONS = {
  missing: '配置文件不存在。',
  read_error: '配置文件读取失败。',
  invalid_json: '配置文件不是合法 JSON。',
  empty: '配置项 rootDir 为空。',
  not_absolute: 'rootDir 不是绝对路径。',
  root_missing: '素材收集根目录不存在。',
  not_directory: '素材收集根目录不是目录。',
  root_inaccessible: '素材收集根目录不可访问。',
  not_writable: '素材收集根目录不可写。',
}

export function rootErrorText(reason) {
  return REASONS[reason] || '根目录配置不可用。'
}

function displayPath(value) {
  return value.replace(/`/g, '\u2035').replace(/[\r\n]+/g, ' ')
}

function parseFrontmatter(value) {
  if (!value.startsWith('---\n') && !value.startsWith('---\r\n')) return {}
  const match = value.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!match) return {}
  const result = {}
  for (const line of match[1].split(/\r?\n/)) {
    const item = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!item) continue
    let val = item[2].trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      try {
        val = val.startsWith('"') ? JSON.parse(val) : val.slice(1, -1)
      } catch {
        // Keep the unquoted text as a best-effort fallback.
      }
    }
    result[item[1]] = val
  }
  return result
}

function stripFrontmatter(value) {
  if (!value.startsWith('---\n') && !value.startsWith('---\r\n')) return value
  const match = value.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/)
  return match ? value.slice(match[0].length) : value
}

function unconfiguredContent(configFile, reason) {
  return [
    '# 素材收集 Skill 尚未指定有效的素材收集根目录',
    '',
    `原因：${rootErrorText(reason)}`,
    '',
    '首次使用前必须由用户指定一个根目录（绝对路径），用于存放后续收集的所有素材文件。',
    '',
    '请先询问用户指定根目录，并把“当前会话工作区\\素材收集”作为优先推荐的候选路径（用会话工作区绝对路径拼出，明确这是推荐项，用户可改）。',
    '推荐话术：“建议在当前工作区下新建『素材收集』文件夹，路径为 <当前工作区>\\素材收集；确认用这个，还是指定其他绝对路径？”',
    '',
    '在用户指定并写入有效配置之前：不创建目录、不下载、不采集，也不使用本 Skill 的任何素材收集能力。',
    '',
    '用户回复后，将下面的 JSON 写入本机配置文件：',
    configFile,
    '{"rootDir":"<用户指定的绝对路径>"}',
    '',
    '若目录不存在，请先创建目录或重新选择；保存后重新加载本 Skill 即可开始使用。',
  ].join('\n')
}

function loadErrorContent(skillFile, error) {
  return [
    '# 素材收集 Skill 加载失败',
    '',
    `SKILL.md 读取失败：${skillFile}`,
    `错误：${error && error.message ? error.message : String(error)}`,
    '',
    '请确认 Skill 包文件完整后重试；在修复前不要开始素材收集。',
  ].join('\n')
}

async function isWritableDirectory(dir) {
  const probe = path.join(
    dir,
    `.material-collector-write-test-${process.pid}-${Date.now()}-${randomBytes(4).toString('hex')}`,
  )
  let handle
  try {
    handle = await open(probe, 'wx')
    await handle.close()
    handle = undefined
    await unlink(probe)
    return true
  } catch {
    if (handle) await handle.close().catch(() => {})
    await unlink(probe).catch(() => {})
    return false
  }
}

export async function validateRootConfig(configFile = resolveConfigFile()) {
  let raw
  try {
    raw = await readFile(configFile, 'utf8')
  } catch (error) {
    return { rootDir: '', reason: error && error.code === 'ENOENT' ? 'missing' : 'read_error' }
  }
  let config
  try {
    config = JSON.parse(raw)
  } catch {
    return { rootDir: '', reason: 'invalid_json' }
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return { rootDir: '', reason: 'invalid_json' }
  }
  const rootDir = typeof config.rootDir === 'string' ? config.rootDir.trim() : ''
  if (!rootDir) return { rootDir: '', reason: 'empty' }
  if (!path.isAbsolute(rootDir)) return { rootDir: '', reason: 'not_absolute' }
  let info
  try {
    info = await stat(rootDir)
  } catch (error) {
    return { rootDir: '', reason: error && error.code === 'ENOENT' ? 'root_missing' : 'root_inaccessible' }
  }
  if (!info.isDirectory()) return { rootDir: '', reason: 'not_directory' }
  if (!(await isWritableDirectory(rootDir))) return { rootDir: '', reason: 'not_writable' }
  return { rootDir, reason: 'ok' }
}

function makeCandidate(skillFile, description) {
  return {
    name: 'material-collector',
    description: description || FALLBACK_DESCRIPTION,
    invocation: { modelInvocable: true, userInvocable: true },
    provider: 'material-collector',
    source: 'bundled',
    resourceBase: { kind: 'directory', path: path.dirname(skillFile) },
    rank: 600,
    locator: skillFile,
  }
}

export function createProvider({ configFile = null, skillFile = SKILL_FILE } = {}) {
  const currentConfigFile = () => configFile || resolveConfigFile()

  async function readDescription() {
    try {
      return parseFrontmatter(await readFile(skillFile, 'utf8')).description || FALLBACK_DESCRIPTION
    } catch {
      return FALLBACK_DESCRIPTION
    }
  }

  return {
    name: 'material-collector',
    async list() {
      return [makeCandidate(skillFile, await readDescription())]
    },
    async get(_candidate) {
      const cfg = currentConfigFile()
      const { rootDir, reason } = await validateRootConfig(cfg)
      let content
      let rawSkill = ''
      if (!rootDir) {
        content = unconfiguredContent(cfg, reason)
      } else {
        try {
          rawSkill = await readFile(skillFile, 'utf8')
          content = `> 本机素材收集根目录（配置文件 rootDir）：\`${displayPath(rootDir)}\`\n\n${stripFrontmatter(rawSkill)}`
        } catch (error) {
          content = loadErrorContent(skillFile, error)
        }
      }
      const description = parseFrontmatter(rawSkill).description || await readDescription()
      return { ...makeCandidate(skillFile, description), content }
    },
  }
}

const provider = createProvider()

export const name = 'material-collector-skill'
export const inject = ['skills']

export function apply(ctx) {
  ctx.effect(() => ctx.skills.registerProvider(() => provider), 'material-collector: skill provider')
}
