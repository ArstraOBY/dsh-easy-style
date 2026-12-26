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
import os
import tempfile
from urllib.parse import urlsplit, urlunsplit
import re
import sys
from datetime import datetime
from pathlib import Path

for stream in (sys.stdout, sys.stderr):
    if hasattr(stream, 'reconfigure'):
        stream.reconfigure(encoding='utf-8', errors='replace')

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
    """Keep the v1 64-bit user-exclusion fingerprint. Library audit uses 256 bits."""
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
    try:
        data = json.loads(path.read_text(encoding='utf-8-sig'))
    except FileNotFoundError:
        return {'version': 1, 'target': target.name, 'items': {}, 'removed': []}
    if (not isinstance(data, dict) or data.get('version', 1) != 1
            or not isinstance(data.get('items'), dict)
            or not isinstance(data.get('removed'), list)
            or not all(isinstance(x, dict) for x in data['items'].values())
            or not all(isinstance(x, dict) for x in data['removed'])):
        raise ValueError(f'Invalid or unsupported state: {path}. Original preserved.')
    data.setdefault('version', 1)
    return data


def save_state(target: Path, state: dict) -> None:
    state['target'] = target.name
    state['updated_at'] = now_iso()
    path = target / STATE_NAME
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', dir=target, prefix='.collection-',
                                         encoding='utf-8', delete=False) as fh:
            tmp = Path(fh.name)
            json.dump(state, fh, ensure_ascii=False, indent=2)
            fh.write('\n')
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp, path)
    finally:
        if tmp is not None:
            tmp.unlink(missing_ok=True)


def load_sources(target: Path, media_names: set[str]) -> dict:
    """Use the card appendix, falling back to legacy per-image source lists."""
    sources: dict[str, dict] = {}
    name = target.name

    video_txt = target / f'{name}_视频' / '视频地址.txt'
    if video_txt.is_file():
        text = video_txt.read_text(encoding='utf-8', errors='replace')
        cur_bv = ''
        cur_url = ''
        for line in text.splitlines():
            s = line.strip()
            if not s:
                cur_bv = cur_url = ''
                continue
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
                        cur_bv = cur_url = ''
                        break

    image_dir = target / f'{name}_图片'
    card = target / f'{name}_资料卡.md'
    inputs = ([card] if card.is_file() else []) + sorted(image_dir.rglob('*.txt'))
    for src in inputs:
        text = src.read_text(encoding='utf-8-sig', errors='replace')
        if src == card:
            text = text.partition('## 附录：来源链接')[2]
        lines = text.splitlines()
        for i, line in enumerate(lines):
            hits = [n for n in media_names if n in line and Path(n).suffix.lower() in IMAGE_EXTS]
            if len(hits) != 1:
                continue
            entry = line
            if not URL_RE.search(entry) and i + 1 < len(lines):
                if not any(n in lines[i + 1] for n in media_names):
                    entry += ' ' + lines[i + 1]
            urls = URL_RE.findall(entry)
            if len(urls) == 1:
                sources.setdefault(hits[0], {'url': urls[0].rstrip('，。；;|]')})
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


def sync_state(target: Path, *, reconcile: bool = True) -> dict:
    state = load_state(target)
    old_items = state['items']
    current, _ = scan_current(target, state)
    # Reserve unchanged names first, then match remaining content one-to-one.
    # A swap or a rename onto a previously occupied name is still a move.
    unchanged = {rel for rel, cur in current.items()
                 if cur.get('sha256') and old_items.get(rel, {}).get('sha256') == cur['sha256']}
    by_sha = {}
    for rel, item in old_items.items():
        if rel not in unchanged and item.get('sha256'):
            by_sha.setdefault((item.get('kind'), item['sha256']), []).append(rel)
    used = set(unchanged)
    added_count = moved_count = removed_count = 0
    for rel, cur in current.items():
        if rel in unchanged:
            continue
        candidates = by_sha.get((cur['kind'], cur['sha256']), [])
        if candidates:
            old_rel = candidates.pop()
            used.add(old_rel)
            current[rel] = {**old_items[old_rel], **cur}
            moved_count += 1
        else:
            added_count += 1
    # Only the pre-collection reconciliation measures human review. Files moved
    # to an archive by the collector during a round are not user exclusions.
    if reconcile:
        for rel, old in old_items.items():
            if rel not in used and add_removed(state, old):
                removed_count += 1
    state['items'] = current
    save_state(target, state)
    return {'target': target.name, 'current': len(current), 'added': added_count,
            'moved': moved_count, 'removed': removed_count, 'removed_total': len(state['removed']),
            'state': str(target / STATE_NAME)}


def norm_url(value: str) -> str:
    value = (value or '').strip().strip('<>').rstrip('/')
    parts = urlsplit(value)
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path,
                       parts.query, parts.fragment))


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
        summary = sync_state(target, reconcile=args.command == 'reconcile')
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
    try:
        sys.exit(main())
    except (OSError, ValueError, TypeError) as exc:
        print(f'ERROR: {exc}. Check {STATE_NAME} before retrying.', file=sys.stderr)
        sys.exit(2)
