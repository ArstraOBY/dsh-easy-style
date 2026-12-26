"""Offline regression tests. Run with python -B scripts/test_image_scout.py."""
import json
import tempfile
import unittest
from pathlib import Path
from PIL import Image, ImageDraw
import image_scout as s


class TestScout(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.manifest = self.root/'batch.json'
        self.rows = []

    def add(self, name, kind='官方', size=1080, color='black', x=20):
        im = Image.new('RGB', (size, size), 'white')
        ImageDraw.Draw(im).rectangle((x, 0, x+400, 900), fill=color)
        im.save(self.root/name)
        self.rows.append(dict(file=name, url='https://example.org/'+name, author='a', kind=kind))

    def plan(self, **state):
        self.manifest.write_text(json.dumps(self.rows), encoding='utf-8')
        return s.plan(self.root, self.manifest, state)

    def test_sources(self):
        html = """<base href="/art/"><img alt="角色" src="thumb.png" data-original="full.png"
          srcset="sm.png 900w, big.png 3000w"><img data-src="full.png#crop">
          <meta property="og:image" content="//cdn.example.org/a.jpg?x=1&amp;y=2">
          <div style="background-image:url('bg.webp')"></div>
          <script type="application/ld+json">{"image":[{"url":"ld.png"}],"description":"简介"}</script>
          <a href="file:///local.png"></a><img src="javascript:bad"><img src="data:image/png;base64,A">
          <source src="v.mp4"><a href="https://a:b@example.org/x.jpg"></a>"""
        result = s.discover(html, 'https://example.org/post', ['角色'], {})
        self.assertEqual(result['images'][0]['url'], 'https://example.org/art/full.png')
        self.assertEqual(result['images'][1]['width_hint'], 3000)
        self.assertEqual(len(result['images']), 7)
        self.assertEqual(result['text_hints'], ['简介'])
        self.assertIn('https://cdn.example.org/a.jpg?x=1&y=2', [v['url'] for v in result['images']])

    def test_history(self):
        url = 'https://i0.hdslb.com/bfs/a.jpg'
        result = s.discover(f'<img src="{url}@200w.webp">', 'https://example.org/', [],
                            {'removed':[{'source_url':url}]})
        self.assertEqual(result['excluded'], 1)
        self.assertEqual(len(result['images']), 1)

    def test_quality(self):
        self.add('one.png')
        self.add('two.png', '同人')
        self.add('tiny.png', size=900)
        self.add('flat.png', color='white')
        self.add('bad.png')
        (self.root/'bad.png').write_bytes(b'<html>')
        result = self.plan()
        self.assertEqual(result['missing'], {'官方':14,'同人':8})
        self.assertEqual({x['reason'] for x in result['rejected']},
                         {'duplicate','unreadable','blank','resolution'})

    def test_existing(self):
        self.add('one.png')
        folder = self.root/(self.root.name+'_图片')/'同人'
        folder.mkdir(parents=True)
        (folder/'two.png').write_bytes((self.root/'one.png').read_bytes())
        result = self.plan()
        self.assertFalse(result['selected'])
        self.assertEqual(result['projected']['同人'], 1)
        self.assertEqual(result['rejected'][0]['duplicate_of'], 'two.png')

    def test_removed(self):
        self.add('one.png')
        sha = s.history.sha256_file(self.root/'one.png')
        self.assertFalse(self.plan(removed=[dict(kind='image', sha256=sha)])['selected'])

    def test_quota(self):
        for i in range(33):
            self.add(f'{i}.png', '官方' if i < 24 else '同人', x=10+19*i)
        self.assertEqual(self.plan()['projected'], {'官方':22,'同人':8})
        self.rows = self.rows[:24]
        self.assertEqual(self.plan()['remaining'], 8)

    def test_path(self):
        self.add('one.png')
        self.rows[0]['file'] = '../one.png'
        with self.assertRaises(ValueError):
            self.plan()

    def test_stage(self):
        from types import SimpleNamespace
        self.add('one.png')
        data = (self.root/'one.png').read_bytes()
        url = self.rows[0]['url']
        target = self.root/'target'
        target.mkdir()
        scout = s.PageScout(None, target)
        response = SimpleNamespace(status=200, request=SimpleNamespace(resource_type='image'),
                                   headers={'content-type':'image/png'}, url=url, body=lambda: data)
        scout.observe(response)
        with self.assertRaises(ValueError):
            scout.stage(url, self.root, '官方', 'test')
        response.headers['content-length'] = str(len(data))
        row = scout.stage(url, self.root, '官方', 'test')
        with self.assertRaises(FileExistsError):
            scout.stage(url, self.root, '官方', 'test')
        self.assertEqual((self.root/row['file']).read_bytes(), data)

    def test_bad_source(self):
        self.assertFalse(s.web_url('https://example.org:99999/image.png'))
        self.assertFalse(s.web_url('https://user:pass@example.org/image.png'))
        self.assertEqual(s.web_url('/a.png?token=Case#x', 'https://example.org'),
                         'https://example.org/a.png?token=Case')

    def test_alpha(self):
        self.add('one.png')
        with Image.open(self.root/'one.png') as src:
            im = src.convert('RGBA')
        im.putalpha(0)
        im.save(self.root/'one.png')
        self.assertEqual(self.plan()['rejected'][0]['reason'], 'blank')

    def test_source_identity(self):
        self.add('one.png')
        self.add('other.png', color='red')
        self.rows[1]['url'] = self.rows[0]['url']
        self.assertEqual(self.plan()['rejected'][0]['reason'], 'repeated-url')


if __name__ == '__main__':
    unittest.main()
