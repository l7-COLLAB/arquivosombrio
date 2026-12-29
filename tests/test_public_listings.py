import importlib.util
import json
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from unittest import TestCase, main

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('listings', ROOT/'scripts/build-public-listings.py')
listing = importlib.util.module_from_spec(spec)
spec.loader.exec_module(listing)

class Parsed(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links, self.images = [], []
        self.feed(html)
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'a': self.links.append(attrs.get('href'))
        if tag == 'img': self.images.append(attrs)

def row(ident, **extra):
    return dict(id=ident, titulo=f'Caso {ident}', resumo='Resumo público', categoria='MISTÉRIO', status_publicacao='publicado', created_at='2026-10-01T00:00:00Z', **extra)

class PublicListings(TestCase):
    def setUp(self):
        self.data = {table: [row(i) for i in range(1, 13)] for table in listing.ROUTES}
    def test_real_templates_have_complete_readable_grids_and_matching_counts(self):
        edits = listing.prepare(ROOT, self.data)
        self.assertEqual(len(edits), 7)
        for filename, ident in [('index.html','grid-casos'), ('dossies.html','grid-casos'), ('pericia.html','grid-forense'), ('garimpo.html','daily-archive-grid'), ('lendas.html','literary-grid'), ('creepypastas.html','literary-grid')]:
            html = edits[filename]
            start, end = listing.ElementSpan(html, ident).spans[0]
            doc = Parsed(html[start:end])
            self.assertEqual(len(doc.links), 12)
            self.assertTrue(all(link.startswith('/arquivo/') for link in doc.links))
            self.assertTrue(all('alt' in img and 'width' in img and 'height' in img for img in doc.images))
            self.assertNotIn('Consultando', html[start:end])
            self.assertNotIn('Abrindo arquivos', html[start:end])
            if ident == 'grid-casos':
                a,b=listing.ElementSpan(html,'contador-casos').spans[0]
                self.assertEqual(html[a:b], '12')
        for filename in ('index.html',):
            html = edits[filename]
            for ident, count in (('home-daily-feed', 6), ('grid-forense', 12)):
                a, b = listing.ElementSpan(html, ident).spans[0]
                parsed = Parsed(html[a:b])
                self.assertEqual(len(parsed.links), count, (filename, ident))
                self.assertTrue(all(link.startswith('/arquivo/') for link in parsed.links))
                self.assertTrue(all('alt' in img and 'width' in img and 'height' in img for img in parsed.images))
            self.assertEqual(json.loads(html[listing.ElementSpan(html, 'as-public-listings').spans[0][0]:listing.ElementSpan(html, 'as-public-listings').spans[0][1]])['pericias'][0]['__static_url'], '/arquivo/pericia-12.html')
    def test_reviewed_card_titles_keep_original_title_and_route(self):
        hook = json.loads((ROOT/'data/ganchos-vitrine.json').read_text())['Casos']['9']
        row9 = row(9)
        row9['titulo'] = hook['original']
        self.data['Casos'] = [row9]
        html = listing.prepare(ROOT, self.data)['dossies.html']
        a, b = listing.ElementSpan(html, 'grid-casos').spans[0]
        self.assertIn(hook['gancho'], html[a:b])
        self.assertIn('/arquivo/caso-9.html', html[a:b])
        a, b = listing.ElementSpan(html, 'as-public-listings').spans[0]
        item = json.loads(html[a:b])['Casos'][0]
        self.assertEqual(item['titulo'], hook['original'])
        self.assertEqual(item['__card_title'], hook['gancho'])
        row9['titulo'] = 'Título editorial atualizado'
        html = listing.prepare(ROOT, self.data)['dossies.html']
        self.assertNotIn(hook['gancho'], html)
        self.assertIn('Título editorial atualizado', html)

    def test_hidden_collections_are_not_downloaded(self):
        edits = listing.prepare(ROOT, self.data)
        for page, tables in [('dossies.html', {'Casos'}), ('pericia.html', {'pericias'}), ('forum.html', set())]:
            html = edits[page]
            a,b = listing.ElementSpan(html, 'as-public-listings').spans[0]
            self.assertEqual(set(json.loads(html[a:b])), tables)
            for table, ident in [('Casos','grid-casos'), ('pericias','grid-forense'), ('casos_diarios','home-daily-feed')]:
                if table not in tables:
                    a,b = listing.ElementSpan(html, ident).spans[0]
                    self.assertEqual(Parsed(html[a:b]).images, [])
    def test_thumbnails_only_substitute_the_exact_source_in_cards(self):
        from tempfile import TemporaryDirectory
        from shutil import copyfile
        with TemporaryDirectory() as directory:
            site = Path(directory)
            for name in listing.prepare(ROOT, self.data):
                copyfile(ROOT/name, site/name)
            (site/'assets/thumbs').mkdir(parents=True)
            src = "https://example.org/photo.jpg"
            name = listing.hashlib.sha256(src.encode()).hexdigest()[:16]
            (site/f'assets/thumbs/{name}.webp').touch()
            self.data['Casos'] = [row(1, imagem=src), row(2, imagem=src+'?v=2')]
            page = listing.prepare(site,self.data)['dossies.html']
            a,b = listing.ElementSpan(page,'grid-casos').spans[0]
            self.assertEqual({i['src'] for i in Parsed(page[a:b]).images}, {src+'?v=2',f'/assets/thumbs/{name}.webp'})
            self.assertEqual(self.data['Casos'][0]['imagem'],src)
    def test_excludes_other_editorias_without_deleting_their_articles(self):
        rows=[row(1),row(2),row(3)]
        rows[1]['categoria']='PERÍCIA FORENSE';rows[2]['categoria']='ESPECIAL HALLOWEEN'
        self.assertEqual([r['id'] for r in listing.collection_rows('casos_diarios',rows)],[1])
        self.assertEqual(len(rows),3)
    def test_publication_cutoff_handles_brasilia_and_drafts(self):
        now=datetime(2026,10,31,23,0,tzinfo=timezone.utc)
        self.assertTrue(listing.published(row(1,publicado_em='2026-10-31T20:00:00-03:00'),now))
        self.assertFalse(listing.published(row(1,published_at='2026-10-31T20:01:00-03:00'),now))
        draft=row(1);draft['status_publicacao']='agendado'
        self.assertFalse(listing.published(draft,now))
        with self.assertRaises(ValueError):listing.published(row(1,publicado_em='invalid'),now)
    def test_snapshot_excludes_bodies_and_cannot_close_script(self):
        self.data['Casos'][0].update(titulo='</script><script>alert(1)</script>', historia='BODY SECRET', imagem='javascript:alert(1)')
        html=listing.prepare(ROOT,self.data)['index.html']
        a,b=listing.ElementSpan(html,'as-public-listings').spans[0]
        payload=html[a:b]
        self.assertNotIn('<',payload)
        self.assertNotIn('historia',json.loads(payload)['Casos'][0])
        self.assertNotIn('BODY SECRET',html)
        self.assertNotIn('src="javascript:',html)
        self.assertNotIn('<script>alert(1)</script>',html)
    def test_missing_or_duplicate_container_aborts(self):
        for html in ['<main></main>','<div id="x"></div><div id="x"></div>']:
            with self.assertRaises(ValueError):listing.replace_contents(html,'x','content')
    def test_empty_collection_has_honest_empty_state(self):
        self.data['Casos']=[]
        html=listing.prepare(ROOT,self.data)['dossies.html']
        self.assertIn('Nenhum arquivo publicado nesta coleção.',html)
        a,b=listing.ElementSpan(html,'contador-casos').spans[0]
        self.assertEqual(html[a:b],'0')

if __name__ == '__main__': main()
