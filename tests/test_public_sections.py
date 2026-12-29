from pathlib import Path
import runpy
import unittest

ROOT = Path(__file__).resolve().parents[1]
build = runpy.run_path(str(ROOT / 'scripts/harden-static-html.py'))
inject = build['add_public_sections']


class PublicSections(unittest.TestCase):
    def test_real_catalogs(self):
        for path in build['PUBLIC_SECTIONS']:
            with self.subTest(path=path):
                source = (ROOT / path).read_text(encoding='utf-8')
                output = inject(source, path)
                self.assertEqual(inject(output, path), output)
                output = build['harden_html'](build['add_global_tooltip'](output))
                for asset in ('responsive-foundation.css', 'responsive-cards-vitrines.css', 'public-type.js', 'public-type.css', 'public-access.css', 'public-access.js', 'public-cinema.css', 'public-cinema.js', 'public-feedback.css', 'public-feedback.js', 'public-navigation.css', 'public-cards.css', 'public-cards.js', 'public-glass.css', 'public-buttons.js', 'public-buttons.css', 'public-sections.js', 'public-sections.css', 'global-tooltip.js'):
                    self.assertEqual(output.count(asset), 1)
                    self.assertLess(output.index('Content-Security-Policy'), output.index(asset))
                self.assertEqual(output.count('data-as-catalog='), 1)
                self.assertEqual(output.count('as-skip-link'),1)
                self.assertEqual(output.count('data-as-display='),2)
                self.assertIn('aria-controls="as-sections" aria-expanded="false"', output)
                self.assertNotIn('autofocus', output.split('<dialog id="as-sections"', 1)[1].split('</dialog>', 1)[0])
                picker = output.split('<dialog id="as-sections"', 1)[1].split('</dialog>', 1)[0]
                self.assertEqual(picker.count('aria-current="page"'), 1)
                for target in build['PUBLIC_SECTIONS']:
                    href = '/' + target.removesuffix('index.html')
                    self.assertIn(f'href="{href}"', picker)

    def test_responsive_foundation_scope_and_order(self):
        source = '<html><head><link rel="stylesheet" href="editorial.css"></head><body><main></main></body></html>'
        for path in build['PUBLIC_SECTIONS']:
            result = inject(source, path)
            self.assertEqual(result.count('data-as-responsive-foundation'), 1)
            self.assertEqual(result.count('data-as-responsive-cards'), 1)
            self.assertLess(result.index('editorial.css'), result.index('responsive-foundation.css'))
            self.assertLess(result.index('public-type.css'), result.index('responsive-foundation.css'))
            self.assertLess(result.index('responsive-foundation.css'), result.index('responsive-cards-vitrines.css'))
            self.assertEqual(inject(result, path), result)
        for path in ('admin-v2/index.html', 'caso.html', 'novel.html', 'edicoes/checkout.html', 'edicoes/leitor.html'):
            self.assertNotIn('responsive-foundation.css', inject(source, path))
        css = (ROOT / 'css/responsive-foundation.css').read_text()
        self.assertIn('--as-layout-gutter', css)
        self.assertIn('max-width: 767px', css)
        self.assertNotIn('!important; overflow-x: hidden', css)

    def test_only_local_assets_use_content_versions(self):
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as directory:
            root = Path(directory)
            asset = root/'bundle.js'
            asset.write_text('v1')
            page = root/'index.html'
            source = ('<script src="bundle.js?v=one"></script>'
                      '<link href="/bundle.js">'
                      '<script src="https://example.org/bundle.js"></script>'
                      '<a href="/bundle.js">link</a>')
            stamp = build['version_public_assets']
            first = stamp(source,page,root,{})
            self.assertEqual(first.count('asv='),2)
            self.assertIn('bundle.js?v=one&amp;asv=',first)
            self.assertIn('https://example.org/bundle.js"',first)
            self.assertEqual(first,stamp(first,page,root,{}))
            asset.write_text('v2')
            self.assertNotEqual(first,stamp(source,page,root,{}))

    def test_reading_motion_scope(self):
        source = '<html><head></head><body></body></html>'
        add = build['add_reading_motion']
        for path in set(build['PUBLIC_SECTIONS']) | build['READING_PAGES']:
            result = add(source,path)
            self.assertEqual(add(result,path),result)
            self.assertEqual(result.count('reading-motion.css'),1)
            self.assertEqual(result.count('reading-motion.js'),int(path in build['READING_PAGES']))
        for path in ['admin/index.html','edicoes/checkout.html','edicoes/leitor.html','lite/index.html']:
            self.assertEqual(add(source,path), source)

    def test_no_nested_or_reader_pages(self):
        source = '<html><head></head><body><main></main></body></html>'
        for path in ('admin/index.html', 'novel.html', 'edicoes/checkout.html',
                     'lite/index.html', 'edicoes/leitor.html', 'caso/index.html'):
            self.assertEqual(inject(source, path), source)


if __name__ == '__main__':
    unittest.main()
