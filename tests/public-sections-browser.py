"""Exercise the generated catalogs without sending requests to live services."""
import functools
import http.server
import runpy
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BUILD = runpy.run_path(str(ROOT / 'scripts/harden-static-html.py'))
PAGES = BUILD['PUBLIC_SECTIONS']
OUT = ROOT / 'qa-public'
OUT.mkdir(exist_ok=True)


class Server(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = self.path.split('?')[0].lstrip('/')
        if path.endswith('/') or not path:
            path += 'index.html'
        if path not in PAGES:
            return super().do_GET()
        source = (ROOT / path).read_text(encoding='utf-8')
        source = BUILD['add_public_sections'](source, path)
        source = BUILD['harden_html'](BUILD['add_global_tooltip'](source))
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(source.encode())


def check(page, mobile, path, prefix):
    page.goto(origin + path, wait_until='domcontentloaded')
    button = page.locator('.as-section-bar button')
    if path == 'meu-arquivo.html':
        page.locator('#arquivo-auth-wall').wait_for(state='visible')
        page.locator('#arquivo-auth-wall .as-section-bar').wait_for(state='visible')
        assert page.locator('#arquivo-auth-wall a[href="index.html?login=1"]').is_visible()
    button.wait_for(state='visible')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'overflow before opening'
    assert page.locator('.as-section-bar').evaluate("e => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)'")
    page.screenshot(path=OUT / (prefix + '.png'))
    if mobile:
        assert button.bounding_box()['height'] >= 44
        button.tap()
    else:
        page.keyboard.press('Control+k')
    dialog = page.locator('#as-sections')
    dialog.wait_for(state='visible')
    assert dialog.evaluate('e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().bottom <= innerHeight+1')
    assert dialog.locator('input:focus').count() == 1
    assert dialog.locator('a:visible').count() == len(PAGES)
    assert dialog.locator('button').bounding_box()['x'] > page.viewport_size['width'] / 2, 'close button alignment'
    if path == 'index.html':
        page.screenshot(path=OUT / (prefix + '-dialog.png'))
    dialog.locator('input').fill('pericia')
    assert dialog.locator('a:visible').count() == 1
    assert dialog.locator('a:visible').get_attribute('href') == '/pericia.html'
    if mobile:
        dialog.locator('button').tap()
    else:
        page.keyboard.press('ArrowDown')
        assert dialog.locator('a:focus').count() == 1
        page.keyboard.press('Escape')
    dialog.wait_for(state='hidden')
    if path == 'index.html':
        if mobile:
            button.tap()
        else:
            button.click()
        dialog.locator('input').fill('pericia')
        if mobile:
            dialog.locator('a:visible').tap()
        else:
            page.keyboard.press('Enter')
        page.wait_for_url(origin + 'pericia.html', wait_until='domcontentloaded')
        page.locator('[data-as-catalog="pericia.html"]').wait_for()
    if path == 'dossies.html':
        page.evaluate("""() => {
          const card = document.createElement('a');
          card.className = 'case-card';
          card.style.cssText = 'display:block;position:fixed;top:45%;left:10%;width:180px;height:100px;z-index:99999';
          card.textContent = 'QA';
          document.querySelector('main').append(card);
          card.id = 'qa-card';
        }""")
        card = page.locator('#qa-card')
        card.hover()
        page.wait_for_timeout(100)
        assert bool(card.evaluate("e => e.style.getPropertyValue('--spot-x')")) == (not mobile)


with http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Server, directory=str(ROOT))) as server:
    origin = f'http://127.0.0.1:{server.server_port}/'
    threading.Thread(target=server.serve_forever, daemon=True).start()
    failures = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for width, height in [(1440, 900), (390, 844), (360, 800)]:
            mobile = width < 600
            context = browser.new_context(viewport=dict(width=width, height=height), is_mobile=mobile,
                                          has_touch=mobile, reduced_motion='reduce' if mobile else 'no-preference',
                                          service_workers='block')
            context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
            for path in PAGES:
                tab = context.new_page()
                tab.set_default_timeout(4000)
                name = str(width) + '-' + path.replace('/', '-')
                try:
                    check(tab, mobile, path, name)
                    print('OK', name)
                except Exception as exc:
                    failures.append(name)
                    print('FAIL', name, str(exc)[:1400], tab.evaluate("""() => [innerWidth,document.documentElement.scrollWidth,
                      [...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1)
                      .slice(0,6).map(e=>[e.tagName,e.className,e.getBoundingClientRect().right])]"""))
                    tab.screenshot(path=OUT / (name + '-failure.png'))
                finally:
                    tab.close()
            context.close()
        browser.close()
    server.shutdown()
    assert not failures, failures
