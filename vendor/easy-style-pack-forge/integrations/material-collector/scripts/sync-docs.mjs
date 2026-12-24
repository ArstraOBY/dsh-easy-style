import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, unlink } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE_DIR = path.join(PACKAGE_ROOT, 'references')
const DEFAULT_TARGET = path.resolve(PACKAGE_ROOT, '..', '..', '..', '素材收集能力')
const args = process.argv.slice(2)
const write = args.includes('--write')
const prune = args.includes('--prune')
if (prune && !write) {
  console.error('sync-docs: --prune requires --write')
  process.exit(1)
}
const targetArg = args.indexOf('--target')
const explicitTarget = targetArg >= 0 && args[targetArg + 1]
  ? path.resolve(args[targetArg + 1])
  : process.env.MATERIAL_COLLECTOR_DOCS_DIR
    ? path.resolve(process.env.MATERIAL_COLLECTOR_DOCS_DIR)
    : ''
const TARGET_DIR = explicitTarget || DEFAULT_TARGET

const files = (await readdir(SOURCE_DIR)).filter((f) => f.endsWith('.md')).sort()

async function sha256(file) {
  return createHash('sha256').update(await readFile(file)).digest('hex')
}

async function extraTargetDocs() {
  try {
    return (await readdir(TARGET_DIR))
      .filter((f) => f.endsWith('.md') && !files.includes(f))
      .sort()
  } catch {
    return []
  }
}

if (write) {
  if (!explicitTarget && !existsSync(DEFAULT_TARGET)) {
    console.error(`sync-docs: default target not found (${DEFAULT_TARGET}); pass --target <dir> or set MATERIAL_COLLECTOR_DOCS_DIR`)
    process.exit(1)
  }
  await mkdir(TARGET_DIR, { recursive: true })
  let changed = 0
  for (const f of files) {
    const src = path.join(SOURCE_DIR, f)
    const dst = path.join(TARGET_DIR, f)
    let same = false
    try { same = (await sha256(src)) === (await sha256(dst)) } catch {}
    if (!same) {
      await copyFile(src, dst)
      changed++
      console.log(`updated ${f}`)
    }
  }
  const extras = await extraTargetDocs()
  if (extras.length) {
    if (prune) {
      for (const f of extras) {
        await unlink(path.join(TARGET_DIR, f))
        console.log(`pruned ${f}`)
      }
    } else {
      console.log(`note: extra target docs left untouched: ${extras.join(', ')}`)
    }
  }
  console.log(`sync-docs: ${changed} file(s) updated -> ${TARGET_DIR}`)
} else {
  let bad = 0
  for (const f of files) {
    const src = path.join(SOURCE_DIR, f)
    const dst = path.join(TARGET_DIR, f)
    let ok = false
    try { ok = (await sha256(src)) === (await sha256(dst)) } catch {}
    if (!ok) {
      bad++
      console.error(`MISMATCH ${f}`)
    }
  }
  const extras = await extraTargetDocs()
  for (const f of extras) {
    bad++
    console.error(`EXTRA ${f}`)
  }
  if (bad) {
    console.error(`sync-docs: ${bad} file(s) out of sync or extra (source: ${SOURCE_DIR}, target: ${TARGET_DIR})`)
    process.exitCode = 1
  } else {
    console.log(`sync-docs: PASS (${files.length} files identical, no extra docs)`)
  }
}
