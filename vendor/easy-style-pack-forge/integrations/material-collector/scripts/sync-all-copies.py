#!/usr/bin/env python3
"""Sync every material-collector derived copy from the canonical Skill source.

Canonical source: ArstraOBY-Studio-Skills/skills/material-collector
Derived copies:
  1. <workspace>/素材收集能力/                 (references mirror via sync-docs.mjs)
  2. <framework>/integrations/material-collector/ (embedded Skill via sync-material-skill.mjs)
  3. <framework> vendor snapshot in easy-style plugin (via sync-vendor.mjs)
  4. DSH node_modules/@local/material-collector  (Junction -> canonical source, automatic)

Usage:
  sync-all-copies.py            # sync all copies and verify
  sync-all-copies.py --check    # verify only, no writes
  sync-all-copies.py --no-backup
  sync-all-copies.py --install-hook    # install pre-commit gate in canonical repo

Paths can be overridden with environment variables:
  MATERIAL_COLLECTOR_SOURCE, EASY_STYLE_FRAMEWORK, EASY_STYLE_PLUGIN_VENDOR,
  MATERIAL_COLLECTOR_BACKUP_DIR, MATERIAL_COLLECTOR_DOCS_DIR, NODE_BIN
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
except Exception:
    pass

HERE = Path(__file__).resolve().parent
SKILL_ROOT = HERE.parent
REPO_ROOT = SKILL_ROOT.parent.parent
DEFAULT_SOURCE = Path(os.environ.get('MATERIAL_COLLECTOR_SOURCE', SKILL_ROOT))
WORKSPACE = REPO_ROOT.parent
DEFAULT_FRAMEWORK = Path(os.environ.get(
    'EASY_STYLE_FRAMEWORK', WORKSPACE.parent / 'DSH_Arstra' / 'easy-style-pack-forge'))
DEFAULT_PLUGIN_VENDOR = Path(os.environ.get(
    'EASY_STYLE_PLUGIN_VENDOR', WORKSPACE.parent / 'Plugin' / 'dsh-easy-style' / 'vendor' / 'easy-style-pack-forge'))
DEFAULT_BACKUP_ROOT = Path(os.environ.get('MATERIAL_COLLECTOR_BACKUP_DIR', WORKSPACE / '_素材库整理备份'))


def find_node() -> str:
    candidates = [
        os.environ.get('NODE_BIN', ''),
        os.environ.get('DSH_NODE_EXECUTABLE', ''),
        str(Path.home() / '.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node.exe'),
        shutil.which('node') or '',
    ]
    for c in candidates:
        if c and Path(c).is_file():
            return c
    raise SystemExit('ERROR: no usable node executable found (set NODE_BIN)')


def run(cmd: list[str], cwd: Path | None = None) -> tuple[int, str]:
    proc = subprocess.run(cmd, cwd=str(cwd) if cwd else None,
                          capture_output=True, text=True, encoding='utf-8', errors='replace')
    output = (proc.stdout or '').strip()
    if proc.stderr and proc.stderr.strip():
        output += '\n' + proc.stderr.strip()
    return proc.returncode, output


OVERRIDES = {'SKILL.md', 'references/编排协议.md', 'references/视频收集SOP.md'}
MODE = re.compile(r'\n> \*\*框架调用模式（easy-style-pack-forge，强制覆盖）\*\*\n(?:>[^\n]*\n)+\n')


def verify_copies(source: Path, embedded: Path, snapshot: Path) -> tuple[int, str]:
    # Version equality alone cannot detect same-version edits. Only the documented
    # framework banner may differ in the three injected Markdown files.
    issues = []
    for root in (embedded, snapshot):
        if not root.is_dir():
            return 1, f'Missing derived copy: {root}'
    ignored = {'.git', '__pycache__', 'node_modules', '.DS_Store'}
    for label, root in (('framework', embedded), ('plugin', snapshot)):
        for path in root.rglob('*'):
            rel = path.relative_to(root)
            if (not ignored.intersection(rel.parts) and path.is_file()
                    and rel.as_posix() not in ('FRAMEWORK_MODE.md', 'VENDOR.json')
                    and not (source / rel).is_file()):
                issues.append(f'{label} extra: {rel}')
    for original in source.rglob('*'):
        rel = original.relative_to(source)
        if ignored.intersection(rel.parts) or not original.is_file():
            continue
        try:
            live = (embedded / rel).read_bytes()
            if live != (snapshot / rel).read_bytes():
                issues.append(f'plugin: {rel}')
            if rel.as_posix() in OVERRIDES:
                plain, n = MODE.subn('', live.decode('utf-8').replace('\r\n', '\n'), count=1)
                if not n or plain != original.read_text(encoding='utf-8'):
                    issues.append(f'framework override/source: {rel}')
            elif live != original.read_bytes():
                issues.append(f'framework: {rel}')
        except (OSError, UnicodeError) as exc:
            issues.append(str(exc))
    for extra in ('FRAMEWORK_MODE.md', 'VENDOR.json'):
        try:
            if (embedded / extra).read_bytes() != (snapshot / extra).read_bytes():
                issues.append(f'plugin: {extra}')
        except OSError as exc:
            issues.append(str(exc))
    return int(bool(issues)), '\n'.join(issues) or 'Source and derived Skill files match'


def main() -> int:
    parser = argparse.ArgumentParser(description='Sync all material-collector derived copies')
    parser.add_argument('--check', action='store_true', help='verify only, no writes')
    parser.add_argument('--no-backup', action='store_true', help='skip pre-sync backup')
    parser.add_argument('--install-hook', action='store_true', help='install pre-commit gate in canonical repo')
    args = parser.parse_args()

    if args.check and args.install_hook:
        parser.error('--check cannot modify Git hooks')
    source = DEFAULT_SOURCE.resolve()
    if args.install_hook:
        hook = REPO_ROOT / '.git' / 'hooks' / 'pre-commit'
        if not hook.parent.is_dir():
            raise SystemExit(f'ERROR: not a git repo: {REPO_ROOT}')
        script = Path(__file__).resolve()
        content = (
            '#!/bin/sh\n'
            '# material-collector pre-commit gate: block commit if derived copies drift.\n'
            f'exec "{sys.executable}" "{script.as_posix()}" --check\n'
        )
        if hook.is_file() and hook.read_text(encoding='utf-8', errors='replace') != content:
            backup = hook.with_name('pre-commit.bak')
            backup.write_text(hook.read_text(encoding='utf-8', errors='replace'), encoding='utf-8')
            print(f'[HOOK] existing hook backed up -> {backup}')
        hook.write_text(content, encoding='utf-8')
        try:
            hook.chmod(0o755)
        except Exception:
            pass
        print(f'[HOOK] installed -> {hook}')
        return 0
    if not (source / 'package.json').is_file():
        raise SystemExit(f'ERROR: canonical source not found: {source}')
    version = json.loads((source / 'package.json').read_text(encoding='utf-8')).get('version', '0.0.0')
    node = find_node()
    framework = DEFAULT_FRAMEWORK.resolve()
    vendor = DEFAULT_PLUGIN_VENDOR.resolve()
    checks: list[tuple[str, int, str]] = []

    def record(name: str, rc: int, out: str) -> None:
        checks.append((name, rc, out))
        status = 'OK' if rc == 0 else 'FAIL'
        print(f'[{status}] {name}')
        if out:
            for line in out.splitlines():
                print('  ' + line)

    embedded = framework / 'integrations' / 'material-collector'
    snapshot = vendor / 'integrations' / 'material-collector'
    if not args.check:
        roots = [source, embedded.resolve(), snapshot.resolve(), DEFAULT_BACKUP_ROOT.resolve()]
        for i, first in enumerate(roots):
            for second in roots[i + 1:]:
                if first == second or first in second.parents or second in first.parents:
                    raise SystemExit('ERROR: source, backup and derived copies must not overlap')
        if not framework.is_dir() or not vendor.is_dir():
            raise SystemExit('ERROR: configure the framework and vendor paths before sync')
    if not args.check and not args.no_backup:
        backup = DEFAULT_BACKUP_ROOT / datetime.now().strftime('%Y-%m-%d/%H%M%S-%f') / 'copies_before_sync'
        for label, path in (('framework_embedded', framework / 'integrations' / 'material-collector'),
                            ('plugin_vendor', vendor / 'integrations' / 'material-collector')):
            if path.is_dir():
                dst = backup / label
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copytree(path, dst)
                print(f'[BACKUP] {label} -> {dst}')

    # 1. Workspace references mirror
    script = source / 'scripts' / 'sync-docs.mjs'
    if script.is_file():
        cmd = [node, str(script), '--check' if args.check else '--write']
        record('sync-docs', *run(cmd, cwd=source))
        if not args.check and checks[-1][1] == 0:
            record('verify docs', *run([node, str(script), '--check'], cwd=source))
    else:
        record('sync-docs', 1, 'script absent')

    if not args.check and any(rc for _, rc, _ in checks):
        return 1

    # 2. Framework embedded Skill
    fw_sync = framework / 'tools' / 'sync-material-skill.mjs'
    if fw_sync.is_file():
        cmd = [node, str(fw_sync), '--source', str(source)] + (['--check'] if args.check else [])
        record('sync-material-skill', *run(cmd, cwd=framework))
        if args.check:
            emb = framework / 'integrations' / 'material-collector' / 'package.json'
            if emb.is_file():
                ev = json.loads(emb.read_text(encoding='utf-8')).get('version')
                record('embedded version', 0 if ev == version else 1, f'embedded {ev} / source {version}')
    else:
        record('sync-material-skill', 1, f'not found: {fw_sync}')

    if not args.check and any(rc for _, rc, _ in checks):
        return 1

    # 3. Plugin vendor snapshot
    fw_vendor = framework / 'tools' / 'sync-vendor.mjs'
    if fw_vendor.is_file():
        cmd = [node, str(fw_vendor), '--dest', str(vendor)] + (['--check'] if args.check else [])
        record('sync-vendor', *run(cmd, cwd=framework))
    else:
        record('sync-vendor', 1, f'not found: {fw_vendor}')

    record('copy contents', *verify_copies(source, embedded, snapshot))

    # 4. Framework selfcheck
    selfcheck = framework / 'tools' / 'selfcheck.mjs'
    if selfcheck.is_file():
        rc, out = run([node, str(selfcheck)], cwd=framework)
        last = out.splitlines()[-3:] if out else []
        record('framework selfcheck', rc, '\n'.join(last))
    else:
        record('framework selfcheck', 1, f'not found: {selfcheck}')

    # 5. Canonical Skill selftest
    selftest = source / 'scripts' / 'selftest.mjs'
    if selftest.is_file():
        rc, out = run([node, str(selftest)], cwd=source)
        record('skill selftest', rc, out)
    else:
        record('skill selftest', 1, f'not found: {selftest}')

    failures = [name for name, rc, _ in checks if rc != 0]
    print(json.dumps({'version': version, 'check': args.check,
                      'checks': len(checks), 'failures': failures}, ensure_ascii=False))
    return 1 if failures else 0


if __name__ == '__main__':
    raise SystemExit(main())
