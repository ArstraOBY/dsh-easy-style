#!/usr/bin/env python3
"""Read-only audit of a material-collector library."""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
except Exception:
    pass

try:
    from PIL import Image, ImageChops, ImageStat
except ImportError:
    print('ERROR: Pillow is required (pip install pillow).', file=sys.stderr)
    sys.exit(2)

IMAGE_EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'}
VIDEO_EXTS = {'.mp4', '.mov', '.mkv', '.webm'}
NEW_NAME_RE = re.compile(r'^\d{4}\.\d{2}\.\d{2}_(官方|同人|二创)_.*_\d{3}\.[A-Za-z0-9]+$')


def resolve_config_file() -> Path:
    explicit = os.environ.get('DSH_MATERIAL_COLLECTOR_CONFIG', '').strip()
    if explicit:
        return Path(explicit)
    dsh_home = os.environ.get('DSH_HOME', '').strip()
    base = Path(dsh_home) if dsh_home else Path.home() / '.dsh'
    return base / 'material-collector' / 'config.json'


def root_from_config() -> Path:
    cfg = resolve_config_file()
    try:
        data = json.loads(cfg.read_text(encoding='utf-8'))
    except FileNotFoundError:
        raise SystemExit(f'ERROR: config not found: {cfg}')
    except Exception as exc:
        raise SystemExit(f'ERROR: invalid config {cfg}: {exc}')
    value = data.get('rootDir') if isinstance(data, dict) else None
    if not isinstance(value, str) or not value.strip():
        raise SystemExit(f'ERROR: rootDir is empty in {cfg}')
    root = Path(value.strip())
    if not root.is_absolute():
        raise SystemExit(f'ERROR: rootDir is not absolute in {cfg}: {root}')
    if not root.is_dir():
        raise SystemExit(f'ERROR: rootDir does not exist or is not a directory: {root}')
    return root


def find_tool(name: str) -> str | None:
    env = os.environ.get(name.upper())
    if env and Path(env).is_file():
        return env
    found = shutil.which(name)
    if found:
        return found
    if os.name == 'nt' and os.environ.get('LOCALAPPDATA'):
        candidate = Path(os.environ['LOCALAPPDATA']) / 'Programs' / 'ffmpeg' / 'bin' / f'{name}.exe'
        if candidate.is_file():
            return str(candidate)
    return None


def dhash(im: Image.Image) -> int:
    im = im.convert('L').resize((17, 16), Image.Resampling.LANCZOS)
    px = im.tobytes()
    bits = 0
    for y in range(16):
        for x in range(16):
            bits = (bits << 1) | (1 if px[y * 17 + x] > px[y * 17 + x + 1] else 0)
    return bits


def hamming(a: int, b: int) -> int:
    return (a ^ b).bit_count()


class HashIndex:
    """Pigeonhole-bucketed dHash index for fast Hamming<=5 lookups."""

    # Six disjoint sections cover 256 bits; at most five differences leave one intact.
    CHUNKS = tuple((i * 43, min(43, 256 - i * 43)) for i in range(6))

    def __init__(self):
        self.items: list[tuple[int, str, Path]] = []
        self.buckets: list[dict[int, list[int]]] = [{} for _ in self.CHUNKS]

    @staticmethod
    def _key(value: int, shift: int, bits: int) -> int:
        return (value >> shift) & ((1 << bits) - 1)

    def find(self, digest: int):
        seen = set()
        found = []
        for i, (shift, bits) in enumerate(self.CHUNKS):
            for idx in self.buckets[i].get(self._key(digest, shift, bits), ()):
                if idx in seen:
                    continue
                seen.add(idx)
                old_digest, old_name, old_path = self.items[idx]
                if hamming(digest, old_digest) <= 5:
                    found.append((old_name, old_path))
        return found

    def add(self, digest: int, name: str, path: Path) -> None:
        idx = len(self.items)
        self.items.append((digest, name, path))
        for i, (shift, bits) in enumerate(self.CHUNKS):
            key = self._key(digest, shift, bits)
            self.buckets[i].setdefault(key, []).append(idx)


def pixel_signature(path: Path) -> Image.Image:
    with Image.open(path) as im:
        rgba = im.convert('RGBA')
        bg = Image.new('RGBA', rgba.size, (255, 255, 255, 255))
        bg.alpha_composite(rgba)
        return bg.convert('RGB').resize((64, 64), Image.Resampling.LANCZOS)


def near_identical(a: Path, b: Path) -> bool:
    """dHash candidates need a pixel-level confirmation to avoid text/overlay false positives."""
    pa = pixel_signature(a)
    pb = pixel_signature(b)
    diff = ImageChops.difference(pa, pb)
    mean = sum(ImageStat.Stat(diff).mean) / 3
    return mean <= 1.0


def classify_name(name: str) -> str:
    if name.startswith('官方_'):
        return '官方'
    if name.startswith('同人_'):
        return '同人'
    if name.startswith('二创_'):
        return '二创'
    parts = name.split('_')
    if len(parts) >= 2 and parts[1] in {'官方', '同人', '二创'}:
        return parts[1]
    return '未知'


def inspect_images(folder: Path, errors: list, warnings: list, hash_index: HashIndex):
    count = 0
    if not folder.is_dir():
        return count
    for f in sorted(folder.iterdir()):
        if not f.is_file() or f.suffix.lower() not in IMAGE_EXTS:
            continue
        count += 1
        try:
            with Image.open(f) as im:
                im.load()
                w, h = im.size
                if min(w, h) < 1080:
                    errors.append(f'image short side <1080: {f.name} ({w}x{h})')
                if all(lo == hi for lo, hi in im.convert('RGB').getextrema()):
                    errors.append(f'solid-color placeholder: {f.name}')
                    continue
                digest = dhash(im)
            for old_name, old_path in hash_index.find(digest):
                if near_identical(f, old_path):
                    errors.append(f'duplicate image: {f.name} ~ {old_name}')
                    break
            hash_index.add(digest, f.name, f)
        except Exception as exc:
            errors.append(f'image read failed: {f.name}: {exc}')
    return count


def probe_video(ffprobe: str, path: Path):
    try:
        proc = subprocess.run(
            [ffprobe, '-v', 'error', '-select_streams', 'v:0', '-show_entries',
             'stream=width,height', '-of', 'csv=p=0', str(path)],
            capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=30,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if proc.returncode != 0:
        return None
    try:
        w, h = (int(x) for x in proc.stdout.strip().split(',')[:2])
        return w, h
    except Exception:
        return None


def inspect_videos(folder: Path, ffprobe: str | None, errors: list):
    official = fan = unknown = 0
    if not folder.is_dir():
        return official, fan, unknown
    files = [f for f in sorted(folder.iterdir()) if f.is_file() and f.suffix.lower() in VIDEO_EXTS]
    if not files:
        return official, fan, unknown
    for f in files:
        kind = classify_name(f.name)
        if kind == '官方':
            official += 1
        elif kind == '二创':
            fan += 1
        else:
            unknown += 1
    if not ffprobe:
        errors.append('ffprobe not found; cannot verify videos')
        return official, fan, unknown
    workers = min(8, len(files))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        dims_list = list(pool.map(lambda path: probe_video(ffprobe, path), files))
    for f, dims in zip(files, dims_list):
        if dims is None:
            errors.append(f'video probe failed: {f.name}')
        elif min(dims) < 1080:
            errors.append(f'video short side <1080: {f.name} ({dims[0]}x{dims[1]})')
    return official, fan, unknown


def audit_target(target: Path, ffprobe: str | None, videos: str = 'auto',
                 allow_fan_shortfall: bool = False) -> dict:
    name = target.name
    errors: list[str] = []
    warnings: list[str] = []
    image_dir = target / f'{name}_图片'
    video_dir = target / f'{name}_视频'
    card = target / f'{name}_资料卡.md'
    address = video_dir / '视频地址.txt'

    hash_index = HashIndex()
    counts = {
        '官方图': inspect_images(image_dir / '官方', errors, warnings, hash_index),
        '同人图': inspect_images(image_dir / '同人', errors, warnings, hash_index),
    }
    counts['总图'] = counts['官方图'] + counts['同人图']
    official_v, fan_v, unknown_v = ((0, 0, 0) if videos == 'skip'
                                   else inspect_videos(video_dir, ffprobe, errors))
    check_videos = videos == 'required' or (videos == 'auto' and bool(official_v + fan_v + unknown_v))
    counts.update({'官方视频': official_v, '二创视频': fan_v, '未知类型视频': unknown_v})
    if unknown_v:
        warnings.append(f'unknown video types: {unknown_v}')

    if counts['官方图'] < 15:
        warnings.append(f'official images <15 ({counts["官方图"]})')
    if counts['同人图'] < 8:
        warnings.append(f'fan images <8 ({counts["同人图"]})')
    if counts['总图'] > 30:
        warnings.append(f'total images >30 ({counts["总图"]})')
    if check_videos:
        if official_v < 5:
            warnings.append(f'official videos <5 ({official_v})')
        if fan_v < 5 and not allow_fan_shortfall:
            warnings.append(f'fan videos <5 ({fan_v})')
        if fan_v > 7:
            warnings.append(f'fan videos >7 ({fan_v})')
        if official_v + fan_v < 8:
            warnings.append(f'total videos <8 ({official_v + fan_v})')

    if not card.is_file():
        errors.append(f'missing {card.name}')
    else:
        try:
            text = card.read_text(encoding='utf-8')
            if '## 附录：来源链接' not in text:
                errors.append('card missing "## 附录：来源链接"')
            elif not re.search(r'https?://\S+', text.partition('## 附录：来源链接')[2]):
                warnings.append('empty source appendix')
        except Exception as exc:
            errors.append(f'card unreadable: {exc}')

    if check_videos and not address.is_file():
        errors.append(f'missing {address.name}')
    elif check_videos and not address.stat().st_size:
        warnings.append('empty video address file')
    if (target / f'{name}_文案').exists():
        errors.append(f'legacy folder exists: {name}_文案')

    legacy_names = 0
    folders = [image_dir / '官方', image_dir / '同人']
    if check_videos:
        folders.append(video_dir)
    for sub in folders:
        if sub.is_dir():
            for f in sub.iterdir():
                if f.is_file() and f.suffix.lower() in (IMAGE_EXTS | VIDEO_EXTS):
                    if not NEW_NAME_RE.match(f.name):
                        legacy_names += 1
    if legacy_names:
        warnings.append(f'legacy/nonstandard filenames: {legacy_names}')

    return {
        'target': str(target),
        'counts': counts,
        'errors': errors,
        'warnings': warnings,
        'status': 'FAIL' if errors else ('WARN' if warnings else 'PASS'),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description='Read-only audit for material-collector library')
    parser.add_argument('--root', help='material root (defaults to configured rootDir)')
    parser.add_argument('--videos', choices=('auto', 'required', 'skip'), default='auto',
                        help='auto checks targets with media, required checks even empty targets')
    parser.add_argument('--allow-fan-shortfall', action='store_true',
                        help='waive only the fan minimum when sources are exhausted')
    parser.add_argument('--strict', action='store_true', help='treat warnings as failure')
    parser.add_argument('--json', help='write JSON report to this path')
    args = parser.parse_args()

    root = Path(args.root).expanduser() if args.root else root_from_config()
    if not root.is_dir():
        print(f'ERROR: root is not a directory: {root}', file=sys.stderr)
        return 2

    ffprobe = find_tool('ffprobe')
    targets = []
    for game in sorted([p for p in root.iterdir() if p.is_dir()]):
        for target in sorted([p for p in game.iterdir() if p.is_dir()]):
            if any((target / f'{target.name}{suffix}').exists() for suffix in ('_图片', '_视频', '_资料卡.md')):
                targets.append(target)

    results = [audit_target(t, ffprobe, args.videos, args.allow_fan_shortfall) for t in targets]
    total_errors = sum(len(r['errors']) for r in results)
    total_warnings = sum(len(r['warnings']) for r in results)

    print(f'root: {root}')
    print(f'targets: {len(results)} | errors: {total_errors} | warnings: {total_warnings}')
    for r in results:
        c = r['counts']
        print(f"[{r['status']}] {Path(r['target']).parent.name}/{Path(r['target']).name} | "
              f"图 官方{c['官方图']} 同人{c['同人图']} 总{c['总图']} | "
              f"视频 官方{c['官方视频']} 二创{c['二创视频']} 总数{c['官方视频'] + c['二创视频']}")
        for e in r['errors']:
            print(f'  ERROR: {e}')
        for w in r['warnings']:
            print(f'  WARN:  {w}')

    if args.json:
        Path(args.json).write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding='utf-8')
        print(f'json: {args.json}')

    if total_errors or (args.strict and total_warnings):
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
