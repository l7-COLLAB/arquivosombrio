"""Teste de interface do Atlas em Chromium, com o globo real e dados de exemplo.

Executar na raiz: python3 -m unittest tests/test_atlas_browser.py -v
No GitHub Actions as capturas ficam em artifacts/atlas-browser.
"""
import functools
import http.server
import json
import os
from pathlib import Path
import threading
import unittest

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
CAPTURES = ROOT / "artifacts" / "atlas-browser"
API_PATTERN = "https://iuhotznurbyujzbyhizf.supabase.co/rest/v1/case_atlas_public**"

FIXTURE = [
    dict(source_type="dossie", source_id=4, title="Lizzie Borden",
         summary="Fall River, 1892.", country="Estados Unidos",
         state_region="Massachusetts", city="Fall River", neighborhood=None,
         latitude=41.7, longitude=-71.15, event_year=1892, location_precision="city"),
    dict(source_type="garimpo", source_id=39, title="Família em Setagaya",
         summary="Tóquio, 2000.", country="Japão",
         state_region="Tóquio", city="Tóquio", neighborhood="Setagaya",
         latitude=35.676, longitude=139.65, event_year=2000, location_precision="city",
         wikidata_id="Q12345"),
    dict(source_type="garimpo", source_id=66, title="Luis Andrés Colmenares",
         summary="Bogotá, 2010.", country="Colômbia", state_region="Bogotá D.C.",
         city="Bogotá", neighborhood=None, latitude=4.71, longitude=-74.07,
         event_year=2010, location_precision="city"),
    dict(source_type="garimpo", source_id=29, title="Sherri Papini",
         summary="Redding, 2016.", country="Estados Unidos",
         state_region="Califórnia", city="Redding", neighborhood=None,
         latitude=40.58, longitude=-122.39, event_year=2016, location_precision="city"),
    dict(source_type="garimpo", source_id=99, title="Outro registro histórico",
         summary="Redding, 2017.", country="Estados Unidos",
         state_region="Califórnia", city="Redding", neighborhood=None,
         latitude=40.58, longitude=-122.39, event_year=2017, location_precision="city"),
]

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class AtlasBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        handler = functools.partial(QuietHandler, directory=str(ROOT))
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"
        cls.p = sync_playwright().start()
        cls.browser = cls.p.chromium.launch(headless=True, args=["--no-sandbox"])
        CAPTURES.mkdir(parents=True, exist_ok=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.p.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def page(self, width=1440, map_mock=True, api_error=False, rows=None):
        rows = FIXTURE if rows is None else rows
        context = self.browser.new_context(
            viewport={"width": width, "height": 900 if width >= 768 else 760},
            device_scale_factor=1,
            is_mobile=width <= 600,
            has_touch=width <= 600,
            reduced_motion="reduce",
        )
        page = context.new_page()
        page.on("pageerror", lambda error: self.fail(f"JavaScript falhou: {error}"))
        page.route("https://cdn.jsdelivr.net/**", lambda route: route.abort())
        page.route("https://tile.openstreetmap.org/**", lambda route: route.abort())
        page.route("https://fonts.googleapis.com/**", lambda route: route.abort())
        if not map_mock:
            page.route("**/js/atlas-globe-land.js*", lambda route: route.abort())
        def answer_api(route):
            if api_error:
                route.fulfill(status=403, body='{"message":"denied"}',
                              headers={"Access-Control-Allow-Origin":"*", "Content-Type":"application/json"})
            else:
                route.fulfill(status=200, body=json.dumps(rows, ensure_ascii=False),
                              headers={"Access-Control-Allow-Origin":"*", "Content-Type":"application/json"})
        page.route(API_PATTERN, answer_api)
        page.goto(self.base + "/atlas.html", wait_until="domcontentloaded")
        expected = "Consulta indisponível" if api_error else f"{len({(r['source_type'], r['source_id']) for r in rows})} casos"
        expect(page.locator("#atlas-count")).to_have_text(expected, timeout=15000)
        return context, page

    def test_layout_mobile_tablet_desktop_without_horizontal_overflow(self):
        for width in (320, 390, 768, 1024, 1440):
            with self.subTest(width=width):
                context, page = self.page(width)
                actual = page.evaluate("""() => ({
                    doc: document.documentElement.scrollWidth,
                    body: document.body.scrollWidth,
                    viewport: window.innerWidth
                })""")
                self.assertLessEqual(actual["doc"], width + 2, actual)
                self.assertLessEqual(actual["body"], width + 2, actual)
                expect(page.locator(".case")).to_have_count(len(FIXTURE))
                page.screenshot(path=str(CAPTURES / f"atlas-{width}.png"),
                                full_page=True, animations="disabled")
                context.close()

    def test_search_accent_city_and_chronological_order(self):
        context, page = self.page(390)
        self.assertEqual(page.locator(".year").all_text_contents(),
                         ["1892", "2000", "2010", "2016", "2017"])
        page.locator("#atlas-search").fill("bogota")
        expect(page.locator("#atlas-count")).to_have_text("1 caso")
        expect(page.locator(".case-body h3")).to_have_text("Luis Andrés Colmenares")
        center=float(page.locator("#atlas-map").get_attribute("data-center-lat"))
        self.assertAlmostEqual(center,4.71,delta=.1)
        context.close()

    def test_country_filter_and_clear(self):
        context, page = self.page()
        page.locator("#atlas-country").select_option("Estados Unidos")
        expect(page.locator("#atlas-count")).to_have_text("3 casos")
        page.locator(".advanced summary").click()
        page.locator("#atlas-city").select_option("Redding")
        expect(page.locator("#atlas-count")).to_have_text("2 casos")
        page.locator("#atlas-clear").click()
        expect(page.locator("#atlas-count")).to_have_text("5 casos")
        self.assertEqual(page.locator("#atlas-country").input_value(), "")
        context.close()

    def test_country_and_region_precision_not_listed_as_cities(self):
        rows = [
            dict(FIXTURE[0]),
            dict(FIXTURE[0], source_id=101, title="Registro regional", city="Massachusetts", location_precision="region"),
            dict(FIXTURE[0], source_id=102, title="Registro nacional", city="Estados Unidos", state_region=None, location_precision="country"),
            dict(FIXTURE[0], source_id=102, title="Registro nacional", city="Canadá", country="Canadá", state_region=None, location_precision="country"),
        ]
        for width in (390, 1440):
            with self.subTest(width=width):
                context, page = self.page(width, rows=rows)
                expect(page.locator("#atlas-total")).to_have_text("3")
                page.locator("#atlas-country").select_option("Estados Unidos")
                expect(page.locator("#atlas-count")).to_have_text("3 casos")
                page.locator(".advanced summary").click()
                self.assertEqual(page.locator("#atlas-city option").all_text_contents(), ["Todas as cidades", "Fall River"])
                page.locator("#atlas-city").select_option("Fall River")
                expect(page.locator("#atlas-count")).to_have_text("1 caso")
                page.locator("#atlas-clear").click()
                expect(page.locator("#atlas-count")).to_have_text("3 casos")
                context.close()

    def test_globe_country_regions_and_case_links(self):
        context, page = self.page()
        expect(page.locator("#atlas-map.globe-ready canvas")).to_have_count(1)
        marker = page.get_by_role("button", name="Estados Unidos — 3 casos")
        expect(marker).to_be_visible()
        marker.click()
        expect(page.locator("#atlas-count")).to_have_text("3 casos")
        self.assertEqual(page.locator("#atlas-country").input_value(), "Estados Unidos")
        page.locator(".advanced summary").click()
        page.locator("#atlas-region").select_option("Califórnia")
        expect(page.locator("#atlas-count")).to_have_text("2 casos")
        self.assertEqual(page.locator(".case-body a").count(), 2)
        for link in page.locator(".case-body a").all():
            self.assertRegex(link.get_attribute("href"), r"^/arquivo/(caso|garimpo)-\d+\.html$")
        context.close()

    def test_rotation_keyboard_viewport_and_category(self):
        context,page=self.page()
        globe=page.locator("#atlas-map")
        first=float(globe.get_attribute("data-center-lon"))
        globe.focus()
        globe.press("ArrowRight")
        self.assertAlmostEqual(float(globe.get_attribute("data-center-lon")),first+20,delta=.1)
        page.get_by_role("button",name="Girar para oeste").click()
        self.assertAlmostEqual(float(globe.get_attribute("data-center-lon")),first-8,delta=.1)
        page.locator("#atlas-type").select_option("dossie")
        expect(page.locator("#atlas-count")).to_have_text("1 caso")
        expect(page.locator(".case-kind")).to_have_text("Dossiê")
        page.locator("#atlas-clear").click()
        expect(page.locator("#atlas-count")).to_have_text("5 casos")
        page.locator("#atlas-period").select_option("2010–2019")
        expect(page.locator("#atlas-count")).to_have_text("3 casos")
        page.locator("#atlas-clear").click()
        page.locator("#atlas-viewport").check()
        self.assertLess(int(page.locator("#atlas-count").inner_text().split()[0]),5)
        page.locator("#atlas-rotate").click()
        expect(page.locator("#atlas-viewport")).not_to_be_checked()
        expect(page.locator("#atlas-count")).to_have_text("5 casos")
        context.close()

    def test_cluster_popup_and_pagination(self):
        rows=[]
        for i in range(60):
            country,region,city,lat,lon = ("Áustria","Viena","Viena",48.2,16.4) if i < 30 else ("Bélgica","Valônia","Charleroi",50.4,4.4)
            rows.append(dict(source_type="garimpo",source_id=i+200,title=f"Registro de teste {i}",summary="",country=country,state_region=region,city=city,neighborhood=None,latitude=lat,longitude=lon,event_year=2000+i%20,location_precision="metro"))
        context,page=self.page(rows=rows)
        expect(page.locator("#atlas-total")).to_have_text("60")
        expect(page.locator(".case")).to_have_count(12)
        page.locator("#atlas-more").click()
        expect(page.locator(".case")).to_have_count(24)
        marker=page.locator('.globe-marker[data-group-count="2"]')
        expect(marker).to_have_count(1)
        marker.click()
        expect(page.locator(".globe-popup")).to_be_visible()
        page.get_by_role("button",name="Áustria · 30").click()
        expect(page.locator("#atlas-count")).to_have_text("30 casos")
        expect(page.locator(".case")).to_have_count(12)
        context.close()

    def test_drag_changes_globe_orientation(self):
        context,page=self.page()
        globe=page.locator("#atlas-map")
        center=float(globe.get_attribute("data-center-lon"))
        rect=globe.bounding_box()
        page.mouse.move(rect["x"]+rect["width"]*.45,rect["y"]+rect["height"]*.53)
        page.mouse.down()
        page.mouse.move(rect["x"]+rect["width"]*.60,rect["y"]+rect["height"]*.59,steps=6)
        page.mouse.up()
        self.assertNotEqual(float(globe.get_attribute("data-center-lon")),center)
        context.close()

    def test_map_missing_keeps_filters_and_timeline(self):
        context, page = self.page(390, map_mock=False)
        expect(page.locator("#atlas-map")).to_contain_text("O globo não carregou")
        self.assertTrue(page.locator("#atlas-viewport").is_disabled())
        self.assertEqual(page.locator(".case").count(), 5)
        page.locator("#atlas-search").fill("Redding")
        expect(page.locator("#atlas-count")).to_have_text("2 casos")
        context.close()

    def search_wiki(self, page, place, pages_pt, pages_en=(), status=200):
        for lang, entries in [("pt", pages_pt), ("en", pages_en)]:
            page.route(f"https://{lang}.wikipedia.org/w/api.php**", lambda route, _request, entries=entries:
                       route.fulfill(status=status, json={"query": {"pages": entries}},
                                     headers={"Access-Control-Allow-Origin": "*"}))
        page.locator(".discovery-details > summary").click()
        page.locator("#atlas-place").fill(place)
        page.get_by_role("button", name="Buscar casos no local").click()
        expect(page.locator("#atlas-discovery-results")).to_be_visible()

    def test_external_place_without_curated_markers_and_geographic_filter(self):
        context, page = self.page(390)
        pimentel = {"pageid": 41, "title": "Caso Eloá Pimentel",
                    "extract": "O sequestro ocorreu em Santo André, São Paulo.",
                    "pageprops": {"wikibase_item": "Q41"}}
        wrong_city = {"pageid": 43, "title": "Assassinato de outra pessoa",
                      "extract": "O assassinato ocorreu em Santo André, na Bahia."}
        biography = {"pageid": 42, "title": "Assassinato de pessoa nascida em Santo André",
                     "extract": "A vítima nasceu em Santo André, São Paulo. O crime ocorreu em Recife."}
        duplicate = dict(pimentel, pageid=52, title="Kidnapping in Santo André")
        self.search_wiki(page, "Santo André, SP", [pimentel, wrong_city, biography], [duplicate])
        expect(page.locator("#atlas-discovery-status")).to_contain_text("sugestões de pesquisa")
        expect(page.locator("#atlas-discovery-list li")).to_have_count(1)
        expect(page.locator("#atlas-discovery-list a")).to_have_attribute(
            "href", "https://pt.wikipedia.org/?curid=41")
        expect(page.locator("#atlas-count")).to_have_text("0 casos")
        expect(page.locator(".globe-marker")).to_have_count(0)
        context.close()

    def test_published_case_replaces_its_external_link_only(self):
        context, page = self.page()
        same = {"pageid": 12, "title": "Assassinato da família Miyazawa",
                "pageprops": {"wikibase_item": "Q12345"}}
        other = {"pageid": 13, "title": "Sequestro em Tóquio",
                 "extract": "O sequestro ocorreu em Tóquio."}
        self.search_wiki(page, "Tóquio", [same, other])
        expect(page.locator("#atlas-discovery-list li")).to_have_count(1)
        expect(page.locator("#atlas-discovery-list a")).to_have_attribute(
            "href", "https://pt.wikipedia.org/?curid=13")
        expect(page.locator("#atlas-list a")).to_have_attribute("href", "/arquivo/garimpo-39.html")
        page.locator("#atlas-clear").click()
        expect(page.locator("#atlas-discovery-results")).to_be_hidden()
        expect(page.locator("#atlas-count")).to_have_text("5 casos")
        context.close()

    def test_external_failure_keeps_the_catalogue_available(self):
        context, page = self.page(390)
        self.search_wiki(page, "Bogotá", [], status=503)
        expect(page.locator("#atlas-discovery-status")).to_contain_text("temporariamente indisponível")
        expect(page.locator("#atlas-list a")).to_have_attribute("href", "/arquivo/garimpo-66.html")
        context.close()

    def test_api_error_does_not_leave_loading_forever(self):
        context, page = self.page(390, api_error=True)
        expect(page.locator("#atlas-feedback")).to_contain_text("Não foi possível consultar")
        expect(page.locator("#atlas-map")).to_contain_text("temporariamente indisponível")
        self.assertEqual(page.locator(".case").count(), 0)
        context.close()


if __name__ == "__main__":
    unittest.main()
