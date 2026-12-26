import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply, createProvider, resolveConfigFile } from '../index.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SKILL_ROOT = ROOT
const REF_FILES = [
  '图片收集SOP.md',
  '视频收集SOP.md',
  '文案整理SOP.md',
  '编排协议.md',
  '规则分类.md',
  '清理与缓存管理SOP.md',
]

const tmp = await mkdtemp(path.join(os.tmpdir(), 'material-collector-selftest-'))
try {
  const skillFile = path.join(tmp, 'SKILL.md')
  await writeFile(skillFile, '---\nname: test-skill\ndescription: "首次使用必须先指定素材收集根目录 test"\n---\n\n# TEST SKILL\n\nROOT-RULES')
  const configFile = path.join(tmp, 'config.json')
  const provider = createProvider({ configFile, skillFile })
  const listed = await provider.list()
  assert.equal(listed.length, 1)
  assert.equal(listed[0].name, 'material-collector')
  assert.match(listed[0].description, /首次使用必须先指定素材收集根目录/)

  let result = await provider.get(listed[0])
  assert.match(result.content, /尚未指定有效的素材收集根目录/)
  assert.match(result.content, /配置文件不存在/)
  assert.match(result.content, /素材收集/)
  assert.match(result.content, /推荐/)
  assert.doesNotMatch(result.content, /TEST SKILL/)

  assert.equal(
    resolveConfigFile({ DSH_HOME: path.join(tmp, 'dsh-home') }),
    path.join(tmp, 'dsh-home', 'material-collector', 'config.json'),
  )
  const explicitConfig = path.join(tmp, 'custom.json')
  assert.equal(resolveConfigFile({ DSH_MATERIAL_COLLECTOR_CONFIG: explicitConfig }), path.resolve(explicitConfig))

  await writeFile(configFile, '{bad json')
  result = await provider.get(listed[0])
  assert.match(result.content, /不是合法 JSON/)

  await writeFile(configFile, '{"rootDir":"   "}')
  result = await provider.get(listed[0])
  assert.match(result.content, /rootDir 为空/)

  await writeFile(configFile, '{"rootDir":"relative/path"}')
  result = await provider.get(listed[0])
  assert.match(result.content, /不是绝对路径/)

  await writeFile(configFile, JSON.stringify({ rootDir: path.join(tmp, 'not-exists') }))
  result = await provider.get(listed[0])
  assert.match(result.content, /目录不存在/)

  const notDirectory = path.join(tmp, 'a-file')
  await writeFile(notDirectory, 'x')
  await writeFile(configFile, JSON.stringify({ rootDir: notDirectory }))
  result = await provider.get(listed[0])
  assert.match(result.content, /不是目录/)

  const rootDir = path.join(tmp, '素材根目录')
  await mkdir(rootDir)
  await writeFile(configFile, JSON.stringify({ rootDir }))
  result = await provider.get(listed[0])
  assert.match(result.content, /本机素材收集根目录/)
  assert.ok(result.content.includes(`\`${rootDir}\``))
  assert.match(result.content, /TEST SKILL/)
  assert.ok(!result.content.startsWith('---\nname: test-skill'))

  const broken = createProvider({ configFile, skillFile: path.join(tmp, 'missing.md') })
  result = await broken.get(listed[0])
  assert.match(result.content, /Skill 加载失败/)
  assert.match(result.content, /SKILL.md 读取失败/)

  const pkg = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'))
  assert.ok(pkg.version)
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  for (const rel of ['locale/zh.json', 'locale/en.json']) {
    JSON.parse(await readFile(path.join(ROOT, rel), 'utf8'))
  }
  for (const rel of ['SKILL.md', 'config.example.json', 'scripts/check-root.mjs', 'scripts/collection_state.py', 'scripts/browser_tabs.py', 'scripts/sync-all-copies.py', 'references/编排协议.md', ...REF_FILES.map((f) => `references/${f}`)]) {
    assert.ok((await stat(path.join(SKILL_ROOT, rel))).isFile(), `missing ${rel}`)
  }
  assert.equal(typeof pkg.engines?.dsh, 'string')
  assert.match(pkg.engines.dsh, /^(\^|>=)\d+\.\d+\.\d+/)

  const skill = await readFile(path.join(SKILL_ROOT, 'SKILL.md'), 'utf8')
  assert.match(skill, /^---\r?\n/, 'SKILL.md must start with YAML frontmatter')
  const frontmatterEnd = skill.search(/\r?\n---\r?\n/)
  assert.ok(frontmatterEnd > 4, 'SKILL.md frontmatter must be closed')
  const frontmatter = skill.slice(4, frontmatterEnd)
  assert.match(frontmatter, /^name: material-collector$/m)
  assert.match(frontmatter, /^description: .+$/m)
  const actualDescription = frontmatter.match(/^description:\s*"(.*)"$/m)?.[1]
  assert.ok(actualDescription, 'SKILL.md description must be a quoted YAML string')
  assert.match(actualDescription, /首次使用必须先指定素材收集根目录/)
  assert.equal((await createProvider().list())[0].description, actualDescription)
  assert.match(skill, /素材收集根目录（首次使用必须先配置）/)
  assert.ok(skill.includes('不再生成 `<目标名>_文案\\` 文件夹'))
  assert.match(skill, /危险项必须先弹窗询问/)
  assert.match(skill, /专属名词\/个性化内容/)
  assert.match(skill, /角色名言\/描述/)
  assert.match(skill, /主视觉图/)
  assert.match(skill, /不再收集表情包/)
  assert.match(skill, /官方图默认最少 \*\*15 张\*\*/)
  assert.match(skill, /同人图默认最少 \*\*8 张\*\*/)
  assert.match(skill, /两类总数 \*\*不超过 30 张\*\*/)
  assert.match(skill, /未明确要求收集视频/)
  assert.match(skill, /ask_user_question/)
  assert.match(skill, /collection_state\.py/)
  assert.match(skill, /_采集记录\.json/)
  assert.match(skill, /人工筛查/)
  assert.match(skill, /browser_tabs\.py/)
  assert.match(skill, /标签页技术门禁/)
  assert.match(skill, /owned_page/)
  assert.match(skill, /--videos/)
  const protocol = await readFile(path.join(ROOT, 'references', '编排协议.md'), 'utf8')
  assert.match(protocol, /with owned_page\(s, baseline_path\)/)
  assert.match(skill, /子代理规则同源/)
  assert.match(skill, /skill\(name="material-collector"\)/)
  assert.match(skill, /没有 ok-use 时，优先调用 DSH 自带 computer-use/)
  assert.match(skill, /后台影响最小的统一组合/)
  assert.match(skill, /"ok_use": false, "skipped": true/)
  assert.match(skill, /更新后自动同步所有副本/)
  assert.match(skill, /sync-all-copies\.py/)

  const mainDocsDir = process.env.MATERIAL_COLLECTOR_DOCS_DIR
    ? path.resolve(process.env.MATERIAL_COLLECTOR_DOCS_DIR)
    : path.resolve(ROOT, '..', '..', '..', '素材收集能力')
  if (existsSync(mainDocsDir)) {
    for (const f of REF_FILES) {
      const ref = path.join(SKILL_ROOT, 'references', f)
      const main = path.join(mainDocsDir, f)
      assert.ok(existsSync(main), `missing main doc: ${f}`)
      const [a, b] = await Promise.all([readFile(ref), readFile(main)])
      const ha = createHash('sha256').update(a).digest('hex')
      const hb = createHash('sha256').update(b).digest('hex')
      assert.equal(ha, hb, `SOP mismatch: ${f}`)
    }
  }

  let providerFactory
  let cleanup
  let disposed = false
  apply({
    skills: {
      registerProvider(fn) {
        providerFactory = fn
        return () => { disposed = true }
      },
    },
    effect(fn) { cleanup = fn() },
  })
  assert.equal(typeof providerFactory, 'function')
  assert.equal(providerFactory().name, 'material-collector')
  assert.equal(typeof cleanup, 'function')
  cleanup()
  assert.equal(disposed, true)

  console.log('selftest: PASS (config states, metadata, provider lifecycle, package files, docs sync)')
} finally {
  await rm(tmp, { recursive: true, force: true })
}
