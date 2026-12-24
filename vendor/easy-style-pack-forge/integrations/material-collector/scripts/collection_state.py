#!/usr/bin/env python3
"""Track collected media and remember user-deleted items.

Usage:
  collection_state.py finalize --target <target dir>
  collection_state.py reconcile --target <target dir>
  collection_state.py is-excluded --target <target dir> [--path FILE] [--url URL] [--bvid BV]
  collection_state.py list-removed --target <target dir>

`finalize` scans images/videos, updates <target>/_采集记录.json, and prints the
human-review reminder. `reconcile` detects files the user deleted and records
them in the `removed` list. `is-excluded` exits 1 when a candidate matches a
removed item, otherwise 0. State file is permanent user data; do not delete it.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from datetime import datetime
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    print('ERROR: Pillow is required (pip install pillow).', file=sys.stderr)
    sys.exit(2)

IMAGE_EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'}
VIDEO_EXTS = {'.mp4', '.mov', '.mkv', '.webm'}
STATE_NAME = '_采集记录.json'
EXCLUDE_DHASH_DISTANCE = 2
BV_RE = re.compile(r'BV[0-9A-Za-z]{10}')
URL_RE = re.compile(r'https?://[^\s<>()]+')


def now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec='seconds')


def sha256_file(path: Path, chunk: int = 1024 * 1024) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        while True:
            block = f.read(chunk)
            if not block:
                break
            h.update(block)
    return h.hexdigest()


def image_dhash(path: Path) -> tuple[str, int, int]:
    with Image.open(path) as im:
        im.load()
        w, h = im.size
        gray = im.convert('L').resize((9, 8), Image.Resampling.LANCZOS)
        px = gray.tobytes()
        bits = 0
        for y in range(8):
            for x in range(8):
                bits = (bits << 1) | (1 if px[y * 9 + x] > px[y * 9 + x + 1] else 0)
    return f'{bits:016x}', w, h


def media_files(target: Path):
    name = target.name
    image_dir = target / f'{name}_图片'
    video_dir = target / f'{name}_视频'
    for folder, kind in (
        (image_dir / '官方', 'image'),
        (image_dir / '同人', 'image'),
        (video_dir, 'video'),
    ):
        if not folder.is_dir():
            continue
        exts = IMAGE_EXTS if kind == 'image' else VIDEO_EXTS
        for f in sorted(folder.iterdir()):
            if f.is_file() and f.suffix.lower() in exts:
                yield kind, f


def load_state(target: Path) -> dict:
    path = target / STATE_NAME
    if path.is_file():
        try:
            data = json.loads(path.read_text(encoding='utf-8'))
            if isinstance(data, dict):
                data.setdefault('items', {})
                data.setdefault('removed', [])
                data.setdefault('version', 1)
                data['target'] = target.name
                return data
        except Exception as exc:
            print(f'WARN: cannot read {path}: {exc}', file=sys.stderr)
    return {'version': 1, 'target': target.name, 'items': {}, 'removed': []}


def save_state(target: Path, state: dict) -> None:
    state['target'] = target.name
    state['updated_at'] = now_iso()
    path = target / STATE_NAME
    path.write_text(json.dumps(state, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def load_sources(target: Path, media_names: set[str]) -> dict:
    """Best-effort source map from video address list and image source txt files."""
    sources: dict[str, dict] = {}
    name = target.name

    video_txt = target / f'{name}_视频' / '视频地址.txt'
    if video_txt.is_file():
        text = video_txt.read_text(encoding='utf-8', errors='replace')
        cur_bv = ''
        cur_url = ''
        for line in text.splitlines():
            s = line.strip()
            bv = BV_RE.search(s)
            if bv:
                cur_bv = bv.group(0)
            url = URL_RE.search(s)
            if url:
                cur_url = url.group(0).rstrip('，。；;)')
            if '本地文件' in s:
                for media_name in media_names:
                    if media_name in s:
                        sources[media_name] = {'bvid': cur_bv, 'url': cur_url}
                        break

    image_dir = target / f'{name}_图片'
    if image_dir.is_dir():
        for txt in sorted(image_dir.rglob('*.txt')):
            try:
                lines = txt.read_text(encoding='utf-8', errors='replace').splitlines()
            except Exception:
                continue
            for i, line in enumerate(lines):
                for media_name in media_names:
                    if media_name not in line:
                        continue
                    url = URL_RE.search(line)
                    if not url and i + 1 < len(lines):
                        url = URL_RE.search(lines[i + 1])
                    if url:
                        sources.setdefault(media_name, {'url': url.group(0).rstrip('，。；;)')})
                    bv = BV_RE.search(line)
                    if bv:
                        sources.setdefault(media_name, {})['bvid'] = bv.group(0)
    return sources


def fingerprint(path: Path, kind: str) -> dict:
    st = path.stat()
    item = {
        'kind': kind,
        'size': st.st_size,
        'mtime_ns': st.st_mtime_ns,
        'sha256': sha256_file(path),
    }
    if kind == 'image':
        try:
            digest, w, h = image_dhash(path)
            item.update({'dhash': digest, 'width': w, 'height': h})
        except Exception as exc:
            print(f'WARN: image hash failed for {path}: {exc}', file=sys.stderr)
    return item


def scan_current(target: Path, state: dict) -> tuple[dict, dict]:
    """Return current items keyed by target-relative path and a source map."""
    old_items = state.get('items', {})
    names = {f.name for _, f in media_files(target)}
    sources = load_sources(target, names)
    current: dict[str, dict] = {}
    for kind, path in media_files(target):
        rel = path.relative_to(target).as_posix()
        old = old_items.get(rel)
        st = path.stat()
        if old and old.get('kind') == kind and old.get('size') == st.st_size and old.get('mtime_ns') == st.st_mtime_ns:
            item = dict(old)
        else:
            item = fingerprint(path, kind)
            item['path'] = rel
            if old:
                for key in ('source_url', 'bvid', 'title'):
                    if old.get(key):
                        item[key] = old[key]
        item['path'] = rel
        item['kind'] = kind
        src = sources.get(path.name, {})
        if src.get('url'):
            item['source_url'] = src['url']
        if src.get('bvid'):
            item['bvid'] = src['bvid']
        current[rel] = item
    return current, sources


def removed_identity(item: dict) -> tuple:
    return (
        item.get('kind'),
        item.get('sha256') or '',
        item.get('dhash') or '',
        (item.get('bvid') or '').upper(),
        item.get('source_url') or '',
    )


def add_removed(state: dict, item: dict) -> bool:
    ident = removed_identity(item)
    for existing in state.get('removed', []):
        if removed_identity(existing) == ident:
            return False
    record = dict(item)
    record['removed_at'] = now_iso()
    state.setdefault('removed', []).append(record)
    return True


def sync_state(target: Path) -> dict:
    state = load_state(target)
    old_items = dict(state.get('items', {}))
    current, _ = scan_current(target, state)

    # Build lookups for detecting renamed/moved files.
    by_sha: dict[str, list[str]] = {}
    for rel, item in current.items():
        if item.get('sha256'):
            by_sha.setdefault(item['sha256'], []).append(rel)

    removed_count = 0
    moved_count = 0
    old_to_new: dict[str, str] = {}
    old_removed_paths: set[str] = set()

    for rel, old in old_items.items():
        cur = current.get(rel)
        if cur is not None:
            if old.get('sha256') and cur.get('sha256') and old['sha256'] != cur['sha256']:
                if add_removed(state, old):
                    removed_count += 1
                old_removed_paths.add(rel)
            continue
        # Missing path: try same content at another path (renamed/moved).
        match = None
        if old.get('sha256'):
            for candidate in by_sha.get(old['sha256'], []):
                if candidate not in old_items:
                    match = candidate
                    break
        if match:
            old_to_new[rel] = match
            moved_count += 1
        else:
            if add_removed(state, old):
                removed_count += 1
            old_removed_paths.add(rel)

    new_items: dict[str, dict] = {}
    added_count = 0
    for rel, cur in current.items():
        base = None
        if rel in old_items and rel not in old_removed_paths:
            base = old_items[rel]
        else:
            for old_rel, new_rel in old_to_new.items():
                if new_rel == rel:
                    base = old_items[old_rel]
                    break
        if base:
            merged = dict(base)
            merged.update({k: v for k, v in cur.items() if k in ('kind', 'path', 'size', 'mtime_ns', 'sha256', 'dhash', 'width', 'height', 'source_url', 'bvid', 'title')})
            new_items[rel] = merged
        else:
            new_items[rel] = cur
            added_count += 1

    state['items'] = new_items
    save_state(target, state)
    return {
        'target': target.name,
        'current': len(current),
        'added': added_count,
        'moved': moved_count,
        'removed': removed_count,
        'removed_total': len(state.get('removed', [])),
        'state': str(target / STATE_NAME),
    }


def norm_url(value: str) -> str:
    value = (value or '').strip().strip('<>').rstrip('/')
    return value.lower()


def hamming_hex(a: str, b: str) -> int:
    try:
        return (int(a, 16) ^ int(b, 16)).bit_count()
    except Exception:
        return 999


def match_removed(state: dict, path: Path | None, url: str | None, bvid: str | None) -> tuple[dict | None, str]:
    removed = state.get('removed', [])
    if bvid:
        bvid_u = bvid.upper()
        for r in removed:
            if r.get('kind') == 'video' and (r.get('bvid') or '').upper() == bvid_u:
                return r, 'bvid'
    if url:
        u = norm_url(url)
        for r in removed:
            if r.get('source_url') and norm_url(r['source_url']) == u:
                return r, 'url'
    if path and path.is_file():
        suffix = path.suffix.lower()
        if suffix in IMAGE_EXTS:
            try:
                d, _, _ = image_dhash(path)
            except Exception:
                d = ''
            sha = sha256_file(path)
            degenerate = {'', '0000000000000000', 'ffffffffffffffff'}
            for r in removed:
                if r.get('kind') != 'image':
                    continue
                if r.get('sha256') and r['sha256'] == sha:
                    return r, 'sha256'
                if d and r.get('dhash') and d not in degenerate and r['dhash'] not in degenerate and hamming_hex(d, r['dhash']) <= EXCLUDE_DHASH_DISTANCE:
                    return r, 'dhash'
        elif suffix in VIDEO_EXTS:
            sha = sha256_file(path)
            for r in removed:
                if r.get('kind') == 'video' and r.get('sha256') and r['sha256'] == sha:
                    return r, 'sha256'
    return None, ''


def main() -> int:
    parser = argparse.ArgumentParser(description='Track material collection state and user-deleted items')
    sub = parser.add_subparsers(dest='command', required=True)
    for cmd in ('finalize', 'reconcile'):
        p = sub.add_parser(cmd)
        p.add_argument('--target', required=True)
    p = sub.add_parser('is-excluded')
    p.add_argument('--target', required=True)
    p.add_argument('--path')
    p.add_argument('--url')
    p.add_argument('--bvid')
    p = sub.add_parser('list-removed')
    p.add_argument('--target', required=True)
    args = parser.parse_args()

    target = Path(args.target).expanduser().resolve()
    if not target.is_dir():
        print(f'ERROR: target is not a directory: {target}', file=sys.stderr)
        return 2

    if args.command in ('finalize', 'reconcile'):
        summary = sync_state(target)
        print(json.dumps(summary, ensure_ascii=False))
        if args.command == 'finalize':
            print(f'⚠️ 人工筛查提醒：本轮已记录 {summary["current"]} 个媒体文件到 {summary["state"]}。')
            print('请检查各目录并删除不想要的图片/视频；下次补充/更新前运行 reconcile，会自动把删除项记入 removed 并跳过，不再重复收集。')
        return 0

    state = load_state(target)
    if args.command == 'list-removed':
        print(json.dumps(state.get('removed', []), ensure_ascii=False, indent=2))
        return 0

    path = Path(args.path).expanduser().resolve() if args.path else None
    if path and not path.is_file():
        print(f'ERROR: path not found: {path}', file=sys.stderr)
        return 2
    hit, how = match_removed(state, path, args.url, args.bvid)
    result = {'excluded': bool(hit), 'match': how}
    if hit:
        result['removed_item'] = hit
    print(json.dumps(result, ensure_ascii=False))
    return 1 if hit else 0


if __name__ == '__main__':
    raise SystemExit(main())
