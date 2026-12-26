#!/usr/bin/env python3
"""Chrome snapshots and cleanup for ok-use. Only close targets we created.

snapshot --out FILE, list, cleanup --baseline FILE [--execute]
Use a fresh baseline path for each round. Legacy snapshots are read-only.
"""
from __future__ import annotations

import argparse
from contextlib import contextmanager, suppress
import json
from pathlib import Path
import re
import sys
import time

try:
    from ok_use.browser import session
except ImportError:
    session = None

for stream in (sys.stdout, sys.stderr):
    if hasattr(stream, 'reconfigure'):
        stream.reconfigure(encoding='utf-8', errors='replace')


def target_id(page):
    """URL and title are display data only. An unidentifiable page is never closed."""
    try:
        cdp = page.context.new_cdp_session(page)
        try:
            return cdp.send('Target.getTargetInfo')['targetInfo']['targetId']
        finally:
            cdp.detach()
    except Exception:
        return None


def pages(browser):
    return [p for ctx in browser.contexts for p in ctx.pages]


def describe(page):
    try:
        return {'url': page.url, 'title': page.title(), 'target_id': target_id(page)}
    except Exception:
        return {'url': '', 'title': '', 'target_id': None}


def snapshot(path, tabs):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    # One directory per run. Separate files avoid concurrent workers losing registrations.
    markers = path.with_name(path.name + '.owned')
    if markers.is_symlink() or (markers.exists() and any(markers.iterdir())):
        raise ValueError('Pending owned tabs. Use a new snapshot path.')
    path.write_text(json.dumps(tabs, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    markers.mkdir(exist_ok=True)


def ownership(path):
    path = Path(path)
    baseline = json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(baseline, list) or not all(isinstance(tab, dict) for tab in baseline):
        raise ValueError('Invalid baseline')
    protected = {tab.get('target_id') for tab in baseline}
    markers = path.with_name(path.name + '.owned')
    if markers.is_symlink():
        raise ValueError('Untrusted registration directory')
    return baseline, protected, markers


def register(directory, tid):
    marker = directory / (tid + '.tab')
    with marker.open('x', encoding='ascii') as fp:
        fp.write('material-collector:' + tid)
    return marker


def registrations(directory):
    result = {}
    for path in directory.glob('*.tab'):
        if (not path.is_symlink() and path.is_file() and path.stat().st_size < 256
                and re.fullmatch(r'[A-Za-z0-9_-]+', path.stem)
                and path.read_bytes() == ('material-collector:' + path.stem).encode('ascii')):
            result[path.stem] = path
    return result


@contextmanager
def owned_page(s, baseline, timeout=10):
    """Create a background target and register only the ID returned for that creation."""
    _, protected, directory = ownership(baseline)
    if not directory.is_dir():
        raise ValueError('Take a new snapshot before collecting')
    cdp = s.browser.new_browser_cdp_session()
    owned = None
    try:
        created = cdp.send('Target.createTarget', {'url': 'about:blank', 'background': True})
        identifier = created['targetId']
        if not re.fullmatch(r'[A-Za-z0-9_-]+', identifier) or identifier in protected:
            raise RuntimeError('Unverified tab identity')
        owned = identifier
        register(directory, identifier)
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            for page in pages(s.browser):
                if target_id(page) == owned:
                    yield page
                    return
            # A protocol round-trip dispatches Playwright page events without focusing a tab.
            cdp.send('Target.getTargetInfo', {'targetId': owned})
            time.sleep(0.05)
        raise TimeoutError('New tab not available')
    finally:
        if owned:
            with suppress(Exception):
                # Leave the marker until cleanup verifies that the target has gone.
                cdp.send('Target.closeTarget', {'targetId': owned})
        with suppress(Exception):
            cdp.detach()


def cleanup(browser, baseline_path, execute=False):
    baseline, protected, directory = ownership(baseline_path)
    markers = registrations(directory)
    registered = set(markers)
    before = pages(browser)
    targets = []
    closed = 0
    for page in before:
        tab = describe(page)
        tid = tab['target_id']
        if not tid or tid in protected or tid not in registered:
            continue
        targets.append(tab)
        if execute and target_id(page) == tid:
            try:
                page.close()
            except Exception:
                pass  # recheck below, keep the marker on failure
    after = [describe(page) for page in pages(browser)] if execute else []
    left = registered - protected
    if execute and all(item['target_id'] for item in after):
        left &= {item['target_id'] for item in after}
        for tid in registered - left:
            markers[tid].unlink(missing_ok=True)
    if execute:
        closed = sum(t['target_id'] not in left for t in targets)
    return {'before': len(before), 'baseline': len(baseline), 'added': len(targets),
            'execute': execute, 'targets': targets, 'closed': closed,
            'after': len(after) if execute else None, 'unresolved': len(left)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    sub.add_parser('snapshot').add_argument('--out', required=True, type=Path)
    sub.add_parser('list')
    clean = sub.add_parser('cleanup')
    clean.add_argument('--baseline', required=True, type=Path)
    clean.add_argument('--execute', action='store_true')
    args = parser.parse_args()
    if session is None:
        print(json.dumps({'ok_use': False, 'skipped': True, 'command': args.command,
                          'reason': 'ok_use unavailable; no browser access attempted'}))
        return 0
    try:
        if args.command == 'cleanup':
            ownership(args.baseline)
        with session(channel='chrome', new_page=False, enable=False, approve=False) as s:
            if args.command == 'cleanup':
                result = cleanup(s.browser, args.baseline, args.execute)
                print(json.dumps(result, ensure_ascii=False))
                return int(args.execute and result['unresolved'] > 0)
            tabs = [describe(p) for p in pages(s.browser)]
            if args.command == 'snapshot':
                snapshot(args.out, tabs)
                print(json.dumps({'snapshot': str(args.out), 'tabs': len(tabs)}, ensure_ascii=False))
            else:
                print(json.dumps({'tabs': len(tabs), 'items': tabs}, ensure_ascii=False))
    except Exception as exc:
        print(f'ERROR: {exc}', file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
