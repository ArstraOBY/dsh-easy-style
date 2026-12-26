"""Offline source discovery and read-only image selection for easy-style."""
from __future__ import annotations

import argparse
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from PIL import Image, ImageChops, ImageStat

import audit_library as audit
import collection_state as history

MINIMUM = {'官方': 15, '同人': 8}
LIMIT = 30


def web_url(raw, base=''):
    if not isinstance(raw, str) or not raw.strip() or raw.strip().startswith('#'):
        return ''
    try:
        url = urljoin(base, raw.strip()).split('#', 1)[0]
        parts = urlsplit(url)
        if (parts.scheme in ('http', 'https') and parts.hostname and not parts.username
                and '@' not in parts.netloc and not re.search(r'[\s\\\x00-\x1f]', url)
                and parts.port != 0):
            return url
    except ValueError:
        pass
    return ''


class Sources(HTMLParser):
    """Treat page content as evidence only. Never execute or fetch it."""

    def __init__(self, page, terms):
        super().__init__()
        self.page = self.base = page
        self.terms = [s.casefold() for s in terms if s.strip()]
        self.images = {}
        self.notes = []
        self.ld = None

    def add(self, raw, via, label='', width=0):
        url = web_url(raw, self.base)
        if not url or len(url) > 8192 or len(self.images) >= 5000:
            return
        parts = urlsplit(url)
        if (via != 'original' and re.fullmatch(r'i[0-9]+\.hdslb\.com', parts.hostname or '')
                and re.search(r'\.(?:jpe?g|png|webp)@\d+[wh]', parts.path, re.I) and not parts.query):
            self.add(url.rsplit('@', 1)[0], 'original', label)
        label = ' '.join(label.split())[:200]
        hit = any(t in (label + ' ' + urlsplit(url).path).casefold() for t in self.terms)
        rank = (hit, via in ('original', 'link', 'contentUrl'), width)
        if url not in self.images or rank > self.images[url][0]:
            self.images[url] = rank, dict(url=url, via=via, hint=label, match=hit, width_hint=width)

    def handle_starttag(self, tag, attrs):
        a = {k: v or '' for k, v in attrs}
        label = a.get('alt') or a.get('title') or a.get('aria-label', '')
        if tag == 'base':
            self.base = web_url(a.get('href'), self.page) or self.base
        if tag == 'script' and a.get('type', '').lower() == 'application/ld+json':
            self.ld = []
        if tag == 'meta':
            key = (a.get('property') or a.get('name', '')).lower()
            if key in ('og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src'):
                self.add(a.get('content'), key)
            if key in ('og:title', 'og:description', 'description', 'twitter:description'):
                self.note(a.get('content'))
        if tag == 'a' and re.search(r'\.(?:png|jpe?g|webp|avif|gif)(?:[?#]|$)', a.get('href', ''), re.I):
            self.add(a['href'], 'link', label)
        if tag == 'img' or (tag == 'source' and not a.get('type', '').startswith(('audio/', 'video/'))):
            for key in ('data-original', 'data-full', 'data-zoom-image', 'data-src', 'data-lazy-src', 'src'):
                if tag == 'img' or key != 'src':
                    self.add(a.get(key), 'original' if key in ('data-original', 'data-full', 'data-zoom-image') else key, label)
            for key in ('srcset', 'data-srcset'):
                for item in re.finditer(r'(?:^|,)\s*([^,\s]+)(?:\s+([\d.]+[wx]))?\s*(?=,|$)', re.sub(r'data:[^\s]+', '', a.get(key, ''))):
                    url, desc = item.groups()
                    width = int(desc[:-1]) if re.fullmatch(r'\d{1,6}w', desc or '') else 0
                    self.add(url, key, label, width)
        for url in re.findall(r"""url\(\s*['"]?([^'")]+)['"]?\s*\)""", a.get('style', ''), re.I):
            self.add(url, 'inline-style', label)

    def note(self, value):
        if isinstance(value, str):
            text = ' '.join(value.split())[:300]
            if text and text not in self.notes and len(self.notes) < 12:
                self.notes.append(text)

    def handle_data(self, data):
        if self.ld is not None:
            self.ld.append(data)

    def handle_endtag(self, tag):
        if tag != 'script' or self.ld is None:
            return
        raw, self.ld = ''.join(self.ld), None
        try:
            stack = [(json.loads(raw), False)]
        except (ValueError, RecursionError):
            return
        while stack:
            node, image = stack.pop()
            if isinstance(node, list):
                stack.extend((obj, image) for obj in node)
            elif isinstance(node, dict):
                image = image or node.get('@type') == 'ImageObject'
                label = node.get('caption') or node.get('name')
                for key, value in node.items():
                    if image and key in ('url', 'contentUrl') and isinstance(value, str):
                        self.add(value, key, label if isinstance(label, str) else '')
                    if key in ('headline', 'description'):
                        self.note(value)
                    if isinstance(value, (dict, list)) or key == 'image':
                        stack.append((value, key == 'image'))
            elif image and isinstance(node, str):
                self.add(node, 'image')


def discover(html, page, terms, state):
    page = web_url(page)
    if not page:
        raise ValueError('Invalid source page')
    source = Sources(page, terms)
    source.feed(html)
    source.close()
    images = []
    excluded = 0
    for _, row in sorted(source.images.values(), key=lambda pair: pair[0], reverse=True):
        if history.match_removed(state, None, row['url'], None)[0] is not None:
            excluded += 1
        else:
            images.append(row)
    return dict(page=page, text_hints=source.notes, excluded=excluded, images=images)


def inspect(path):
    with Image.open(path) as im:
        w, h = im.size
        if min(w, h) < 1080 or w*h > 64_000_000:
            raise ValueError('resolution')
        if im.format not in ('JPEG', 'PNG', 'WEBP', 'GIF', 'BMP'):
            raise ValueError('format')
        if getattr(im, 'is_animated', False):
            raise ValueError('animated')
        digest = audit.dhash(im)
        sample = im.convert('RGBA').resize((64, 64), Image.Resampling.LANCZOS)
        bg = Image.new('RGB', sample.size, 'white')
        bg.paste(sample, mask=sample.getchannel('A'))
        if all(lo == hi for lo, hi in bg.getextrema()):
            raise ValueError('blank')
    return w, h, digest, bg


def plan(target, manifest, state):
    root = manifest.resolve(strict=True).parent
    if manifest.stat().st_size > 4*1024*1024:
        raise ValueError('Manifest exceeds 4 MiB')
    rows = json.loads(manifest.read_text(encoding='utf-8-sig'))
    if not isinstance(rows, list) or len(rows) > 500:
        raise ValueError('Expected a JSON array with at most 500 entries')
    counts = dict.fromkeys(MINIMUM, 0)
    seen, rejected, candidates = [], [], []
    for kind, path in history.media_files(target):
        if kind != 'image':
            continue
        counts[path.parent.name] += 1
        try:
            _, _, digest, sample = inspect(path)
        except (ValueError, OSError, Image.DecompressionBombError) as exc:
            raise ValueError(f'Check existing image before selection: {path.name} ({exc})') from exc
        seen.append((digest, sample, path.name))
    filenames = set()
    for i, row in enumerate(rows):
        if not isinstance(row, dict) or any(not isinstance(row.get(k), str) or not row[k].strip()
                                            for k in ('file', 'url', 'author', 'kind')):
            raise ValueError(f'Invalid entry {i}')
        url = web_url(row['url'])
        name = row['file']
        if (not url or row['kind'] not in MINIMUM or Path(name).name != name
                or ':' in name or '\\' in name or '/' in name or Path(name).suffix.lower() not in audit.IMAGE_EXTS):
            raise ValueError(f'Invalid source or file at entry {i}')
        if name.casefold() in filenames:
            raise ValueError(f'Repeated staged file at entry {i}')
        filenames.add(name.casefold())
        path = root / name
        if path.is_symlink() or path.resolve().parent != root:
            raise ValueError(f'Unsafe path at entry {i}')
        reason = history.match_removed(state, None, url, None)[1]
        if reason:
            rejected.append(dict(index=i, reason='removed-'+reason))
            continue
        try:
            w, h, digest, sample = inspect(path)
        except (ValueError, OSError, Image.DecompressionBombError) as exc:
            rejected.append(dict(index=i, reason=str(exc) if isinstance(exc, ValueError) else 'unreadable'))
            continue
        reason = history.match_removed(state, path, None, None)[1]
        if reason:
            rejected.append(dict(index=i, reason='removed-'+reason))
            continue
        info = dict(index=i, file=name, kind=row['kind'], url=url, author=row['author'],
                    width=w, height=h, orientation='横' if w > h else '竖' if h > w else '方')
        candidates.append((info, digest, sample))

    # Quality within each verified class. Reserve missing official and fan-art slots first.
    selected, reserve = [], []
    urls = {history.norm_url(item['source_url']) for item in state.get('items', {}).values()
            if item.get('kind') == 'image' and item.get('source_url')}
    candidates.sort(key=lambda c: (c[0]['kind'] != '官方', -min(c[0]['width'], c[0]['height']),
                                   -c[0]['width']*c[0]['height']))
    for info, digest, sample in candidates:
        identity = history.norm_url(info['url'])
        if identity in urls:
            rejected.append(dict(index=info['index'], reason='repeated-url'))
            continue
        for old, pixels, name in seen:
            if audit.hamming(digest, old) <= 5 and sum(ImageStat.Stat(ImageChops.difference(sample, pixels)).mean) <= 3:
                rejected.append(dict(index=info['index'], reason='duplicate', duplicate_of=name))
                break
        else:
            urls.add(identity)
            category = info['kind']
            if counts[category] >= MINIMUM[category]:
                reserve.append(info)
            elif sum(counts.values()) < LIMIT:
                selected.append(info)
                counts[category] += 1
            else:
                reserve.append(info)
            seen.append((digest, sample, info['file']))
    # Do not fill with fan art until the operator confirms official sources are exhausted.
    pending = []
    for info in reserve:
        if info['kind'] == '官方' and sum(counts.values()) < LIMIT - max(0, 8-counts['同人']):
            selected.append(info)
            counts['官方'] += 1
        else:
            pending.append(info)
    gaps = {k: max(0, n-counts[k]) for k, n in MINIMUM.items()}
    return dict(selected=selected, reserve=pending, rejected=rejected, projected=counts, missing=gaps,
                remaining=max(0, LIMIT-sum(counts.values())), over_limit=max(0, sum(counts.values())-LIMIT))


class PageScout:
    """Observe one owned Playwright page. No new requests or extra tabs."""

    def __init__(self, page, target):
        if not Path(target).is_dir():
            raise ValueError('Missing target directory')
        self.page = page
        self.target = Path(target).resolve()
        self.state = history.load_state(self.target)
        self.responses = {}
        self.listener = self.observe

    def __enter__(self):
        self.page.on('response', self.listener)
        return self

    def __exit__(self, *exc):
        self.page.remove_listener('response', self.listener)
        self.responses.clear()

    def observe(self, response):
        if response.status != 200 or response.request.resource_type != 'image':
            return
        url = web_url(response.url)
        if url and len(self.responses) < 500:
            self.responses[url] = response

    def scan(self, *terms):
        result = discover(self.page.content(), self.page.url, terms, self.state)
        known = {row['url']: row for row in result['images']}
        for url in self.responses:
            if history.match_removed(self.state, None, url, None)[0] is not None:
                continue
            if url not in known:
                result['images'].append(dict(url=url, via='browser', hint='', width_hint=0,
                    match=any(t.casefold() in urlsplit(url).path.casefold() for t in terms), loaded=True))
        for row in result['images']:
            row['loaded'] = row['url'] in self.responses
        return result

    def stage(self, url, folder, kind, author):
        """Save one operator-reviewed response, using an exclusive, content-based name."""
        import hashlib
        from io import BytesIO

        if Path(folder).resolve().is_relative_to(self.target):
            raise ValueError('Stage outside the target library')
        if kind not in MINIMUM or not author.strip():
            raise ValueError('Verify category and author first')
        self.state = history.load_state(self.target)
        if history.match_removed(self.state, None, url, None)[0] is not None:
            raise ValueError('Excluded URL')
        response = self.responses[url]
        headers = response.headers
        limit = 32 * 1024 * 1024
        size = headers.get('content-length', '')
        if (not size.isdecimal() or not 0 < int(size) <= limit
                or headers.get('content-encoding', 'identity') != 'identity'
                or not headers.get('content-type', '').lower().startswith('image/')):
            raise ValueError('Unbounded or unsupported response')
        data = response.body()
        if len(data) != int(size):
            raise ValueError('Incomplete response')
        with Image.open(BytesIO(data)) as im:
            ext = {'PNG': '.png', 'JPEG': '.jpg', 'WEBP': '.webp', 'BMP': '.bmp', 'GIF': '.gif'}.get(im.format)
        if not ext:
            raise ValueError('Unsupported image format')
        dest = Path(folder) / (hashlib.sha256(data).hexdigest() + ext)
        with dest.open('xb') as stream:
            try:
                stream.write(data)
                stream.flush()
                inspect(dest)
                if history.match_removed(self.state, dest, None, None)[0] is not None:
                    raise ValueError('Excluded content')
            except Exception:
                stream.close()
                dest.unlink(missing_ok=True)
                raise
        return dict(file=dest.name, url=url, author=author.strip(), kind=kind)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--target', type=Path, required=True)
    sub = ap.add_subparsers(dest='command', required=True)
    scan = sub.add_parser('discover')
    scan.add_argument('html', type=Path)
    scan.add_argument('--page', required=True)
    scan.add_argument('--term', action='append', default=[])
    sub.add_parser('plan').add_argument('manifest', type=Path)
    a = ap.parse_args()
    try:
        if not a.target.is_dir():
            raise ValueError('Missing target directory')
        state = history.load_state(a.target)
        if a.command == 'discover':
            if a.html.stat().st_size > 16*1024*1024:
                raise ValueError('HTML exceeds 16 MiB')
            result = discover(a.html.read_text(encoding='utf-8-sig'), a.page, a.term or [a.target.name], state)
        else:
            result = plan(a.target, a.manifest, state)
        print(json.dumps(result, ensure_ascii=False, indent=2))
    except (OSError, ValueError, TypeError, RecursionError, AttributeError) as exc:
        print(f'ERROR: {exc}', file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
