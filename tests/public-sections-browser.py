"""Exercise the generated catalogs without sending requests to live services."""
import functools
import os
import http.server
import runpy
import threading
import ssl
import subprocess
import tempfile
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
        if path not in PAGES and path not in BUILD['READING_PAGES']:
            return super().do_GET()
        source = (ROOT / path).read_text(encoding='utf-8')
        source = BUILD['add_public_sections'](source, path)
        source = BUILD['add_reading_motion'](source, path)
        source = BUILD['harden_html'](BUILD['add_global_tooltip'](source))
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(source.encode())


def wait_until(page, predicate):
    # Poll from the runner, retaining the production restrictions on dynamic code.
    for _ in range(32):
        if page.evaluate(predicate):
            return
        page.wait_for_timeout(50)
    raise AssertionError(predicate)


def effects(page, mobile, path, prefix):
    bar = page.locator('.as-section-bar')
    trace = page.locator('.as-trace')
    assert page.evaluate("""() => {
        const grain = getComputedStyle(document.body, '::before');
        return grain.backgroundImage.includes('feTurbulence') && grain.pointerEvents === 'none';
    }"""), 'grain'
    if path == 'meu-arquivo.html':
        assert trace.is_hidden()
        return
    # Give sparse offline catalogs enough height to exercise scroll in both directions.
    page.evaluate("""() => {
        const filler = document.createElement('div');
        filler.id = 'qa-height';
        filler.style.height = '240vh';
        document.body.append(filler);
        document.documentElement.style.scrollBehavior = 'auto';
        window.scrollTo(0, 930);
    }""")
    wait_until(page, "scrollY >= 920 && !document.querySelector('.as-trace').hidden")
    wait_until(page, "parseFloat(document.querySelector('.as-trace').style.getPropertyValue('--trace')) > 0")
    page.evaluate("window.scrollTo(0, 610)")
    page.locator('.as-section-bar.is-floating').wait_for()
    wait_until(page, """() => {
        const progress = scrollY / (document.documentElement.scrollHeight - innerHeight);
        return Math.abs(parseFloat(document.querySelector('.as-trace').style.getPropertyValue('--trace')) - progress) < 0.002;
    }""")
    assert trace.evaluate("e=>getComputedStyle(e).pointerEvents === 'none'")
    assert bar.locator('.as-scroll-percent').evaluate("e=>getComputedStyle(e,'::before').backgroundImage.includes('conic-gradient')")
    capsule = bar.locator('div')
    if mobile:
        assert capsule.evaluate("e=>getComputedStyle(e).animationName === 'none'")
    assert capsule.evaluate("e=>e.scrollWidth <= e.clientWidth+1")
    if path in ('index.html','edicoes/index.html','pericia.html','atlas.html'):
        page.wait_for_timeout(250)
        page.screenshot(path=OUT / (prefix+'-floating.png'))
    assert bar.locator('a[href="/pesquisa.html"]').is_visible()
    assert 'Compartilhar arquivo' not in bar.locator('span').inner_text()
    if path == 'index.html':
        page.evaluate('''() => {
          const topic = document.createElement('section');
          topic.id='qa-topic';
          topic.style.cssText='display:block;height:1500px';
          topic.innerHTML='<dialog><h2>Compartilhar arquivo</h2></dialog><h2>Em análise</h2>';
          document.querySelector('main').append(topic);
          scrollBy(0,topic.getBoundingClientRect().top+510);
        }''')
        wait_until(page, "document.querySelector('#qa-topic').getBoundingClientRect().top < -450")
        page.wait_for_timeout(150)
        page.evaluate("scrollBy(0,-250)")
        wait_until(page, "document.querySelector('.is-floating span')?.textContent === 'Em análise'")
        top = bar.locator('a[href="#top"]')
        top.tap() if mobile else top.click()
        wait_until(page, 'scrollY === 0')
        page.evaluate("document.querySelector('#qa-topic').remove();document.activeElement.blur()")
    if path == 'pericia.html' and not mobile:
        page.locator('.as-section-bar.is-floating').wait_for(state='detached', timeout=5000)
        page.evaluate("window.scrollTo(0, 520)")
        page.locator('.as-section-bar.is-floating').wait_for()
    button = bar.locator('button')
    if mobile:
        button.tap()
    else:
        button.click()
    page.locator('#as-sections').wait_for()
    page.keyboard.press('Escape')
    page.locator('#as-sections').wait_for(state='hidden')
    page.evaluate("""() => {
        document.activeElement.blur();
        window.scrollTo(0, 980);
    }""")
    wait_until(page, "document.querySelector('.as-section-bar').classList.contains('is-floating')" if mobile else
                       "!document.querySelector('.as-section-bar').classList.contains('is-floating')")
    page.evaluate("window.scrollTo(0, 0); document.querySelector('#qa-height').remove()")
    wait_until(page, 'scrollY === 0')
    wait_until(page, '''() => {
        const slot = document.querySelector('.as-section-bar');
        const capsule = slot.querySelector(':scope > div');
        const box = capsule.getBoundingClientRect();
        return !slot.classList.contains('is-floating') && !capsule.style.top &&
               box.top >= slot.getBoundingClientRect().top - 1 && box.bottom <= slot.getBoundingClientRect().bottom + 1;
    }''')


def check_buttons(page, mobile, path, prefix):
    if path not in ('index.html', 'dossies.html', 'edicoes/index.html', 'atlas.html'):
        return
    page.emulate_media(reduced_motion='no-preference')
    if path == 'dossies.html':
        chip = page.locator('button[data-filtro="solucionado"]')
        chip.scroll_into_view_if_needed()
        chip.evaluate("e=>e.scrollIntoView({block:'center', behavior:'instant'})")
        if mobile:
            chip.tap()
        else:
            chip.click()
        wave = chip.locator('.as-ripple-clip')
        assert wave.count() == 1, 'missing ripple'
        assert wave.evaluate("e=>getComputedStyle(e,'::before').animationName === 'as-ripple' && getComputedStyle(e).pointerEvents === 'none'")
        page.screenshot(path=OUT / (prefix + '-ripple.png'))
        wave.wait_for(state='detached')
        assert chip.evaluate("e=>e.classList.contains('active')"), 'filter not selected'
        all_cases = page.locator('button[data-filtro="todos"]')
        all_cases.press('Enter')
        assert all_cases.locator('.as-ripple-clip').count() == 1
        assert all_cases.evaluate("e=>e.classList.contains('active')")
        page.emulate_media(reduced_motion='reduce')
        chip.press('Enter')
        assert not wave.count()
        return
    selector = {'index.html':'.gabinete-action-primary','edicoes/index.html':'.miani-collage .buy-link',
                'atlas.html':'#atlas-main .primary-action'}[path]
    cta = page.locator(selector)
    cta.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
    assert cta.evaluate("e=>getComputedStyle(e).position !== 'static'"), 'beam needs local positioning'
    assert cta.evaluate("e=>getComputedStyle(e,'::before').animationName.startsWith('as-beam')"), 'beam'
    rect = cta.bounding_box()
    page.mouse.move(rect['x'] + rect['width'] * .78, rect['y'] + rect['height'] / 2)
    page.wait_for_timeout(200)
    if mobile:
        assert not cta.evaluate("e=>e.style.getPropertyValue('--as-mx')"), 'magnetic on touch'
    else:
        assert cta.evaluate("e=>parseFloat(e.style.getPropertyValue('--as-mx')) > 0"), 'no attraction'
        assert abs(cta.bounding_box()['x'] - rect['x']) <= 4.1, 'too much attraction'
    page.screenshot(path=OUT / (prefix + '-beam.png'))
    page.mouse.move(1, 1)
    assert not cta.evaluate("e=>e.style.getPropertyValue('--as-mx')"), 'magnetic reset'
    if path == 'index.html':
        secondary = page.locator('.gabinete-action-secondary')
        page.keyboard.press('Tab')
        secondary.focus()
        if not mobile:
            secondary.hover()
        assert secondary.evaluate("e=>getComputedStyle(e,'::before').animationName === 'as-shine'"), 'shine'
        page.wait_for_timeout(160)
        page.screenshot(path=OUT / (prefix + '-shine.png'))
        page.emulate_media(reduced_motion='reduce')
        assert secondary.evaluate("e=>getComputedStyle(e,'::before').animationName === 'none'")
        assert cta.evaluate("e=>getComputedStyle(e,'::before').animationName === 'none'")
        page.emulate_media(reduced_motion='no-preference')
        if mobile:
            cta.tap()
        else:
            cta.click()
        page.wait_for_url(origin + 'dossies.html*', wait_until='domcontentloaded')


def feedback(page, mobile, prefix):
    page.emulate_media(reduced_motion='reduce' if mobile else 'no-preference')
    page.evaluate("""() => {
        const fixture = document.createElement('section');
        fixture.id='qa-states';
        fixture.style.cssText='width:90%;max-width:660px;margin:60px auto;display:block';
        fixture.innerHTML='<div class="loading-state">Abrindo arquivos...</div><output class="as-discovery-count">27 registros</output>';
        document.querySelector('main').prepend(fixture);
    }""")
    loading = page.locator('#qa-states [data-as-state=loading]')
    loading.wait_for()
    assert loading.evaluate("e=>getComputedStyle(e,'::before').backgroundImage.includes('linear-gradient')")
    assert loading.evaluate("e=>getComputedStyle(e,'::before').animationName") == ('none' if mobile else 'as-lookup')
    counter = page.locator('#qa-states output')
    counter.evaluate("e=>e.textContent='50 registros'")
    if not mobile:
        page.locator('#qa-states [data-as-value]').wait_for(state='attached')
    page.locator('#qa-states [data-as-value]').wait_for(state='detached')
    assert counter.text_content() == '50 registros'
    page.locator('#qa-states').screenshot(path=OUT / (prefix+'-loading.png'))
    loading.evaluate("e=>{e.className='empty-state';e.textContent='Nenhum arquivo encontrado'}")
    page.locator('#qa-states [data-as-state=empty]').wait_for()
    page.locator('#qa-states').evaluate('e=>e.remove()')
    page.locator('#busca-casos').fill('qa-nao-existe-991002')
    page.locator('#grid-casos [data-as-state=empty]').wait_for()
    page.locator('#abrir-filtros-avancados').press('Enter')
    reset = page.locator('#resetar-filtros')
    reset.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
    reset.tap() if mobile else reset.click()
    page.locator('.as-feedback-toast svg').wait_for()
    assert page.locator('#busca-casos').input_value() == ''
    page.wait_for_timeout(400)
    assert page.locator('.as-feedback-toast').evaluate('''e=>{
      const r=e.getBoundingClientRect(), h=document.querySelector('.main-header');
      return r.top>=Math.max(0,h?.getBoundingClientRect().bottom||0) && r.bottom<innerHeight && r.left>=0;
    }'''), 'toast placement'
    page.screenshot(path=OUT / (prefix+'-confirmation.png'))


def playback(page, width):
    # Isolated player, local media events, no live account or network calls.
    page.route('**/caso.html?id=808', lambda route: route.fulfill(
        content_type='text/html',body="""<link rel="stylesheet" href="/css/public-narration.css">
        <div class="case-reader-toolbar"></div><script>
        window.obterClienteSupabase=async()=>({auth:{getSession:async()=>({data:{session:{user:{},access_token:'offline'}}})}});
        window.fetch=async()=>({ok:true,json:async()=>({available:true,total_chunks:1,url:'offline'})});
        window.Audio=class extends EventTarget {
          constructor(){super();window.track=this;this.currentTime=1;this.duration=30;this.paused=true}
          async play(){this.paused=false;this.dispatchEvent(new Event('playing'))}
          pause(){this.paused=true;this.dispatchEvent(new Event('pause'))}
        };
        </script><script defer src="/js/public-narration.js"></script>"""))
    page.goto(origin + 'caso.html?id=808')
    button = page.locator('.public-narration-main')
    button.click()
    wave = page.locator('.as-wave')
    wave.wait_for()
    assert wave.locator('b').first.evaluate("e=>getComputedStyle(e).animationName") == ('none' if width<600 else 'as-playback')
    page.evaluate("track.dispatchEvent(new Event('waiting'))")
    wave.wait_for(state='hidden')
    page.evaluate("track.dispatchEvent(new Event('playing'))")
    wave.wait_for()
    button.click()
    wave.wait_for(state='hidden')
    print('Playback OK',width)


def check_reading_motion(page,width):
    meter = page.locator('#as-reading-progress')
    meter.wait_for()
    page.evaluate("""() => {
        const text=document.querySelector('#caso-historia');
        scrollBy({top:text.getBoundingClientRect().top + text.offsetHeight*.35,behavior:'instant'});
    }""")
    wait_until(page, """() => {
        const value=+document.querySelector('#as-reading-progress').getAttribute('aria-valuenow');
        return value>10 && value<90;
    }""")
    page.screenshot(path=OUT / f'{width}-reading-scroll.png')
    page.evaluate("scrollTo({top:0,behavior:'instant'})")
    fmt = page.locator('[data-reader-format-button]')
    if not fmt.is_visible():
        page.locator('.as-mobile-more').click()
    fmt.click()
    option = page.locator('[data-format-option="pages"]')
    option.wait_for()
    assert option.evaluate("e=>getComputedStyle(e.closest('.reader-popover')).animationName") == ('none' if width<600 else 'as-open-tools')
    option.click()
    page.locator('body.case-paginated').wait_for(state='attached')
    wait_until(page, "Number(document.querySelector('[data-page-count]').textContent.split('/')[1])>2")
    page.evaluate("""() => {
        window.turns = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function(frames,options) {
            if (this.matches('.reader-page-window')) window.turns.push(frames[0].translate);
            return animate.call(this,frames,options);
        };
    }""")
    def move(direction, expected):
        button = page.locator('[data-page-'+direction+']')
        button.tap() if width<600 else button.click()
        wait_until(page, """() => {
            const [n,total]=document.querySelector('[data-page-count]').textContent.split('/').map(Number);
            return n===%d && +document.querySelector('#as-reading-progress').getAttribute('aria-valuenow')===Math.round(n*100/total);
        }""" % expected)
    move('next',2)
    page.wait_for_timeout(220)
    page.screenshot(path=OUT / f'{width}-reading-book.png')
    move('prev',1)
    assert page.evaluate('window.turns') == ([] if width<600 else ['9px 0','-9px 0'])
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    print('Reading motion OK',width)


def check_reader_font(page, width):
    # Use a local dossier fixture without a network, authentication or production writes.
    page.route('**/js/case-tracking.js*', lambda route: route.fulfill(
        content_type='application/javascript', body=''))
    page.route('**/data/caso.js*', lambda route: route.fulfill(
        content_type='application/javascript',
        body="""const casosArquivo=[{id:103,titulo:'Teste de leitura',historia:'<p>Texto para leitura e teste da passagem de páginas.</p>'.repeat(85)}];"""))
    key = 'arquivo_sombrio_preferencias_leitura_v2'
    page.goto(origin + 'caso.html?id=103', wait_until='domcontentloaded')
    paragraph = page.locator('#caso-historia p').first

    def family():
        page.locator('body.case-reading').wait_for(state='attached')
        return paragraph.evaluate("e=>getComputedStyle(e).fontFamily.split(',')[0].trim()")

    assert family() == 'Georgia', family()
    assert page.locator('.as-cinema').count()==0
    page.screenshot(path=OUT / f'{width}-leitura.png')
    check_reading_motion(page,width)
    page.evaluate("""key=>localStorage.setItem(key,JSON.stringify({
        fonte:'verdana',tema:'papel',tamanho:21,espaco:1.8
    }))""", key)
    page.reload(wait_until='domcontentloaded')
    assert family() == 'Verdana'
    assert paragraph.evaluate("e=>getComputedStyle(e).fontSize") == '21px'
    page.evaluate("key=>localStorage.setItem(key,JSON.stringify({fonte:'invalid'}))", key)
    page.reload(wait_until='domcontentloaded')
    assert family() == 'Georgia'
    page.evaluate("key=>localStorage.removeItem(key)", key)
    print('Reader fonts OK', width)


def check_cards(page, mobile, path, prefix):
    page.emulate_media(reduced_motion='no-preference')
    if path == 'edicoes/index.html':
        books = page.locator('[data-flip-card]')
        assert books.count() == 2
        for i, slug in enumerate(['os-dias-de-outubro', 'fora-da-planta']):
            book = books.nth(i)
            if mobile:
                book.locator('[data-flip-open]').tap()
            else:
                book.locator('[data-flip-open]').press('Enter')
            book.locator('[data-flip-back][aria-hidden="false"]').wait_for()
            assert book.locator('.flip-livro-buy').get_attribute('href') == './leitura-online.html?comprar=' + slug
            assert book.locator('.flip-livro-preview').get_attribute('href') == './ler-' + slug + '.html'
            page.wait_for_timeout(750)
            for selector in ['.flip-livro-preview', '.flip-livro-buy']:
                target = book.locator(selector)
                if mobile:
                    target.tap(trial=True)
                else:
                    target.click(trial=True)
            if mobile:
                book.locator('[data-flip-close]').tap()
            else:
                page.keyboard.press('Escape')
            book.locator('[data-flip-front][aria-hidden="false"]').wait_for()
        return
    # Exercise delayed catalog rendering using the actual site card builders.
    is_case = path in ('dossies.html','pericia.html')
    page.evaluate("""path => {
        const entry = {id: 991002, titulo: 'Ficha de teste', resumo:'Resumo de leitura. '.repeat(15),
            imagem: '/imagem-compartilhamento.jpg', imagem_capa:'/imagem-compartilhamento.jpg', ano:'2026',local:'Brasil'};
        const section = document.createElement('section');
        section.id='qa-catalog';
        section.style.cssText='width:88%;max-width:890px;margin:100px auto 110vh';
        const main = document.querySelector('main');
        main.prepend(section);
        if (path === 'dossies.html') section.innerHTML=criarCardCaso(entry);
        else if (path === 'pericia.html') section.innerHTML=criarCardPericia(entry);
        else section.innerHTML=card(entry);
    }""",path)
    item = page.locator('#qa-catalog > :first-child')
    item.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
    image = item.locator('img').first
    assert image.evaluate("async e=>{await e.decode();return e.naturalWidth>0}")
    if not mobile:
        # Move across the cover after layout and the previous page's hover have settled.
        page.mouse.move(1,1)
        item.hover(position={'x':55,'y':80})
        rect = item.bounding_box()
        page.mouse.move(rect['x']+105,rect['y']+100,steps=8)
        page.locator('#qa-catalog .as-tilting').wait_for()
        assert item.evaluate("e=>getComputedStyle(e).transform!=='none' && getComputedStyle(e,'::after').pointerEvents==='none'")
        assert image.evaluate("e=>getComputedStyle(e).translate!=='none'")
        if not is_case:
            assert item.locator('.as-cipher').is_visible()
        page.wait_for_timeout(320)
        page.screenshot(path=OUT / (prefix+'-tilt.png'))
        page.emulate_media(reduced_motion='reduce')
        page.locator('#qa-catalog .as-tilting').wait_for(state='detached')
    else:
        assert not page.locator('#qa-catalog .as-tilting').count()
    if is_case:
        link = item.locator('.case-card-link')
        url = link.evaluate('e=>e.href')
        expand = item.locator('.as-expand')
        if mobile:
            expand.tap()
        else:
            expand.press('Enter')
        dialog = page.locator('#as-card-preview')
        dialog.wait_for()
        assert dialog.locator('h2').inner_text() == 'Ficha de teste'
        assert dialog.locator('a').evaluate('e=>e.href') == url
        assert dialog.evaluate('e=>e.scrollWidth <= e.clientWidth+1')
        dialog.evaluate("async e=>{await Promise.all(e.getAnimations().map(a=>a.finished));await e.querySelector('img').decode()}")
        assert dialog.evaluate("e=>getComputedStyle(e).opacity === '1'")
        page.screenshot(path=OUT / (prefix+'-expanded.png'))
        if mobile:
            dialog.locator('button').tap()
        else:
            page.keyboard.press('Escape')
        dialog.wait_for(state='hidden')
        assert item.locator('.content-favorite-button').count()==1
    else:
        link = item
    destination = link.evaluate('e=>e.href')
    assert '991002' in destination
    if mobile:
        link.tap()
    else:
        link.click()
    page.wait_for_url(destination, wait_until='domcontentloaded')


def audit_display(page, width):
    page.goto(origin + 'lendas.html', wait_until='load')
    page.keyboard.press('Tab')
    wait_until(page, "!!document.querySelector('a.as-skip-link:focus')")
    page.keyboard.press('Enter')
    wait_until(page, "document.activeElement.tagName === 'MAIN'")
    page.keyboard.press('Control+k')
    dialog = page.locator('#as-sections')
    dialog.wait_for()
    page.route('**/qa-axe.js', lambda route: route.fulfill(
        content_type='application/javascript', path=Path(os.environ['RUNNER_TEMP'])/'as-audit/node_modules/axe-core/axe.min.js'))
    page.add_script_tag(url=origin+'qa-axe.js')
    def audit():
        findings = page.evaluate("""async () => {
          const report = await axe.run('#as-sections', {
            runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}
          });
          return {passed:report.passes.length,manual:report.incomplete.map(v=>v.id),
            violations:report.violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary])};
        }""")
        print('Axe menu',width,findings)
        return findings['violations']
    failures = audit()
    before = page.locator('.as-cinema *').count()
    assert before>100
    lite = dialog.locator('[data-as-display=lite]')
    contrast = dialog.locator('[data-as-display=contrast]')
    if width<600:
        dialog.locator('.as-menu-options summary').tap()
    assert lite.bounding_box()['height']>=44 and contrast.bounding_box()['height']>=44
    if width<600:
        lite.tap()
        contrast.tap()
    else:
        page.keyboard.press('Shift+Tab')
        assert contrast.evaluate('e=>e===document.activeElement')
        page.keyboard.press('Space')
        page.keyboard.press('Shift+Tab')
        assert lite.evaluate('e=>e===document.activeElement')
        page.keyboard.press('Space')
    assert dialog.locator('[aria-pressed=true]').count() == 2
    assert page.locator('.as-cinema').is_hidden()
    assert dialog.evaluate("e=>getComputedStyle(e).backdropFilter==='none'")
    page.screenshot(path=OUT / f'{width}-display.png')
    failures.extend(audit())
    page.reload(wait_until='load')
    assert page.locator('.as-cinema').count()==0
    print('Scenery nodes skipped',width,before)
    page.goto(origin+'dossies.html', wait_until='load')
    assert page.locator('html[data-as-lite][data-as-contrast]').count()==1
    assert page.locator('.as-cinema').count()==0
    assert not page.locator('as-word').count()
    page.keyboard.press('Control+k')
    dialog.wait_for()
    if width<600:
        dialog.locator('.as-menu-options summary').tap()
    lite.click()
    contrast.click()
    page.locator('.as-cinema').wait_for()
    assert dialog.locator('[aria-pressed=true]').count()==0
    page.keyboard.press('Escape')
    dialog.wait_for(state='hidden')
    assert not failures, failures


def audit_type(page,width):
    page.emulate_media(reduced_motion='no-preference')
    for path,fx in [('dossies','redact'),('pericia','decode'),('lendas','light'),('garimpo','type')]:
        page.goto(origin+path+'.html',wait_until='domcontentloaded')
        words = page.locator('as-word')
        words.first.wait_for(state='attached')
        modes, names, original = page.evaluate("""() => {
          const w = [...document.querySelectorAll('as-word')];
          const animations = document.getAnimations().filter(a=>a.effect.target.closest('as-word'));
          for(const a of animations){a.pause();a.currentTime=205}
          return [w.map(el=>el.dataset.fx),animations.map(a=>a.animationName),document.querySelector('main').textContent.trim().slice(0,90)]
        }""")
        print('TYPE',width,path,modes,names)
        assert fx in modes and 'split' in modes and 'as-typeset' in names
        if path=='dossies':
            assert 'as-mechanical' in names and 'as-unseal' in names
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        page.screenshot(path=OUT / f'{width}-{path}-type.png')
        words.first.wait_for(state='detached')
        assert page.evaluate("document.querySelector('main').textContent.trim().slice(0,90)")==original
        assert page.locator('as-code').count()==0
    page.emulate_media(reduced_motion='reduce')
    page.goto(origin+'dossies.html')
    assert not page.locator('as-word').count()


def check_cinema(page, mobile, path, prefix):
    layer = page.locator('.as-cinema')
    layer.wait_for(state='attached')
    assert layer.count()==1
    assert layer.evaluate("e=>e.inert && e.getAttribute('aria-hidden')==='true' && getComputedStyle(e).pointerEvents==='none'")
    if path=='meu-arquivo.html':
        assert layer.is_hidden()
        return
    assert layer.is_visible(), path
    assert layer.evaluate("e=>!/(?:radial|conic)-gradient/.test(getComputedStyle(e).backgroundImage)"), path
    if path=='index.html':
        assert page.locator('.hero-background-decoration').is_hidden()
    if path=='lendas.html':
        assert layer.locator('#as-moon').count()==0
    assert layer.evaluate('e=>e.offsetHeight<=465 && e.offsetWidth<=innerWidth+2')
    if path in ('lendas.html','creepypastas.html','pericia.html','dossies.html'):
        iris=layer.locator('.as-iris')
        assert iris.evaluate("e=>getComputedStyle(e).animationName") == ('none' if mobile else 'as-negative')
        if mobile:
            assert layer.locator('canvas').count()==0
        else:
            page.wait_for_timeout(1300)
        if path in ('lendas.html','creepypastas.html'):
            print('Scene', prefix, 'WebGL' if layer.locator('canvas').count() else 'SVG')
            assert layer.locator('svg').is_visible()
        elif not mobile:
            box=layer.bounding_box()
            page.mouse.move(box['x']+box['width']*.7,box['y']+box['height']*.25)
            wait_until(page,"document.querySelector('.as-cinema').style.getPropertyValue('--cx')!==''")
        page.screenshot(path=OUT / (prefix+'-cinema.png'))
        page.emulate_media(contrast='more')
        layer.wait_for(state='hidden')
        page.emulate_media(contrast='no-preference')
    if path in ('lendas.html','creepypastas.html'):
        assert not layer.locator('canvas').count()


def check(page, mobile, path, prefix):
    page.goto(origin + path, wait_until='domcontentloaded')
    button = page.locator('.as-section-bar button')
    if path == 'meu-arquivo.html':
        page.locator('#arquivo-auth-wall').wait_for(state='visible')
        page.locator('#arquivo-auth-wall .as-section-bar').wait_for(state='visible')
        assert page.locator('#arquivo-auth-wall a[href="index.html?login=1"]').is_visible()
    button.wait_for(state='visible')
    assert page.locator('.as-section-bar:visible').count()==1
    assert not page.locator('.nav-menu:visible,#menu-toggle:visible,#sidebar-menu:visible,header.topbar nav:visible,header.novel-top nav:visible,header.as-search-header nav:visible,header.masthead nav:visible,header .head nav:visible').count()
    assert page.locator('.as-wordmark[href="/"]').is_visible()
    assert page.locator('.as-section-bar a[href="/pesquisa.html"]').is_visible()
    if path=='index.html':
        assert page.locator('#forum-btn-login').count() == 1
        assert page.locator('#forum-btn-signup').count() == 1
        assert page.locator('#forum-btn-login').is_visible() == (not mobile)
        if mobile:
            bar_account = page.locator('.as-section-bar a[href="/meu-arquivo.html"]')
            assert bar_account.is_visible()
            bar_account.tap()
            page.locator('#as-sections').wait_for()
            assert page.locator('#as-sections .as-menu-options').evaluate('e=>e.open')
            assert page.locator('#as-sections #forum-btn-login').is_visible()
            assert page.locator('#as-sections #forum-btn-signup').is_visible()
            page.keyboard.press('Escape')
            page.locator('#as-sections').wait_for(state='hidden')
    check_cinema(page,mobile,path,prefix)
    if path!='meu-arquivo.html':
        assert page.locator('.as-skip-link').evaluate('''e=>{
          const dest=document.getElementById(e.hash.slice(1));
          return getComputedStyle(e).visibility==='visible' && e.tabIndex===0 && dest?.tagName==='MAIN' && dest.tabIndex===-1;
        }'''), 'skip link'
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'overflow before opening'
    assert page.locator('.as-section-bar').evaluate("e => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)'")
    page.screenshot(path=OUT / (prefix + '.png'))
    shell = page.locator('.as-section-bar > div')
    assert page.locator('filter#as-refraction feDisplacementMap').count() == 1
    assert shell.evaluate("e => getComputedStyle(e).backdropFilter.includes('blur') && getComputedStyle(e, '::before').pointerEvents === 'none'")
    if path == 'index.html':
        if not mobile:
            shell.hover(position={'x':90,'y':20})
            wait_until(page, "document.querySelector('.as-section-bar > div').style.getPropertyValue('--glass-light') !== ''")
            page.emulate_media(reduced_motion='reduce')
            wait_until(page, "document.querySelector('.as-section-bar > div').style.getPropertyValue('--glass-light') === ''")
            page.emulate_media(reduced_motion='no-preference')
            page.mouse.move(0,0)
        page.emulate_media(contrast='more')
        assert shell.evaluate("e => getComputedStyle(e).backdropFilter === 'none' && getComputedStyle(e).backgroundImage === 'none'")
        page.emulate_media(contrast='no-preference')
    if mobile:
        assert button.bounding_box()['height'] >= 44
        button.tap()
    else:
        page.keyboard.press('Control+k')
    dialog = page.locator('#as-sections')
    dialog.wait_for(state='visible')
    assert dialog.evaluate('e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().bottom <= innerHeight+1')
    assert dialog.evaluate("e => getComputedStyle(e).backgroundImage.includes('feTurbulence')")
    assert dialog.locator('form').evaluate("e => getComputedStyle(e,'::after').backgroundImage.includes('repeating-linear-gradient')")
    assert dialog.locator('#as-sections-title:focus' if mobile else 'input:focus').count() == 1
    assert dialog.locator('a:visible').count() == len(PAGES)+3
    for href in ('/#livros','/edicoes/leitura-online.html#meus-livros','/meu-arquivo.html#observacao'):
        assert dialog.locator(f'a[href="{href}"]').count()==1
    assert dialog.locator('form button').bounding_box()['x'] > page.viewport_size['width'] / 2, 'close button alignment'
    if path == 'index.html':
        tabs = dialog.get_by_role('tab')
        assert tabs.count() == 4
        if mobile:
            tabs.nth(1).tap()
            dialog.locator('.as-info:visible').first.tap()
        else:
            tabs.first.focus()
            page.keyboard.press('ArrowRight')
            dialog.locator('a:visible').first.hover()
        assert dialog.locator('a:visible').count() == 5
        assert dialog.locator('.as-section-preview b').inner_text() == 'Dossiês'
        assert tabs.nth(1).get_attribute('aria-selected') == 'true'
        page.wait_for_timeout(260)
        page.screenshot(path=OUT / (prefix + '-dialog.png'))
        if mobile:
            tabs.nth(2).tap()
        else:
            tabs.nth(1).focus()
            page.keyboard.press('ArrowRight')
            dialog.locator('a[href="/lendas.html"]').focus()
            assert dialog.locator('.as-section-preview b').inner_text() == 'Lendas'
        assert tabs.nth(2).get_attribute('aria-selected') == 'true'
    dialog.locator('input').fill('pericia')
    assert dialog.locator('a:visible').count() == 1
    assert dialog.locator('a:visible').get_attribute('href') == '/pericia.html'
    if mobile:
        dialog.locator('form button').tap()
    else:
        page.keyboard.press('ArrowDown')
        assert dialog.locator('a:focus').count() == 1
        page.keyboard.press('Escape')
    dialog.wait_for(state='hidden')
    effects(page, mobile, path, prefix)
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


def check_responsive_foundation(browser, origin):
    """Validate the real generated HTML and its stylesheet at common widths.
    External services are blocked; no writes to production or test accounts."""
    widths = [(320, 568), (360, 800), (375, 667), (390, 844),
              (414, 896), (430, 932), (540, 960), (768, 1024),
              (820, 1180), (1024, 768), (1440, 900)]
    pages = ('index.html', 'dossies.html', 'pericia.html', 'garimpo.html',
             'lendas.html', 'creepypastas.html', 'pesquisa.html', 'novels.html', 'atlas.html')
    for width, height in widths:
        mobile = width < 768
        context = browser.new_context(viewport=dict(width=width, height=height),
                                      is_mobile=mobile, has_touch=mobile,
                                      reduced_motion='reduce', service_workers='block')
        context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
        # All core entry points at boundary widths; homepage at every dimension.
        targets = pages if width in (320, 390, 768, 1440) else ('index.html',)
        for path in targets:
            page = context.new_page()
            try:
                page.goto(origin + path, wait_until='domcontentloaded', timeout=20000)
                page.locator('.as-section-bar button').wait_for(state='visible', timeout=5000)
                consent = page.get_by_role('button', name='Recusar', exact=True)
                if consent.count() and consent.first.is_visible():
                    consent.first.click()
                assert page.locator('link[data-as-responsive-foundation]').count() == 1
                assert page.evaluate("""() => {
                    const link = document.querySelector('link[data-as-responsive-foundation]');
                    return !!link.sheet && link.sheet.cssRules.length >= 4;
                }"""), (width, path, 'stylesheet')
                assert page.locator('link[data-as-responsive-cards]').count() == 1
                assert page.evaluate("""() => {
                    const link = document.querySelector('link[data-as-responsive-cards]');
                    return !!link.sheet && link.sheet.cssRules.length >= 4;
                }"""), (width, path, 'card stylesheet')
                dimensions = page.evaluate("""() => ({
                    viewport: document.documentElement.clientWidth,
                    scroll: document.documentElement.scrollWidth,
                    inner: innerWidth
                })""")
                assert dimensions['viewport'] == width, (width, path, dimensions)
                assert dimensions['scroll'] <= width + 1, (width, path, dimensions)
                if width <= 480 and path in ('dossies.html', 'pericia.html'):
                    grid_selector = '#grid-casos' if path == 'dossies.html' else '#grid-forense'
                    card = page.locator(grid_selector + ' .case-card-link').first
                    if card.count():
                        card_geometry = card.evaluate("""e => {
                            const columns = getComputedStyle(e).gridTemplateColumns.trim().split(/\\s+/);
                            const image = e.querySelector('.card-image').getBoundingClientRect();
                            return {columns: columns.length, ratio: image.width / image.height};
                        }""")
                        assert card_geometry['columns'] == 1, (width, path, card_geometry)
                        assert 1.65 <= card_geometry['ratio'] <= 1.9, (width, path, card_geometry)
                if width <= 480 and path in ('lendas.html', 'creepypastas.html'):
                    card = page.locator('#literary-list-section .archive-literary-card').first
                    if card.count():
                        card_geometry = card.evaluate("""e => {
                            const columns = getComputedStyle(e).gridTemplateColumns.trim().split(/\\s+/);
                            const image = e.querySelector('.archive-literary-card-media').getBoundingClientRect();
                            return {columns: columns.length, ratio: image.width / image.height};
                        }""")
                        assert card_geometry['columns'] == 1, (width, path, card_geometry)
                        assert 1.65 <= card_geometry['ratio'] <= 1.9, (width, path, card_geometry)
                if width >= 1180 and path in ('dossies.html', 'pericia.html'):
                    grid_selector = '#grid-casos' if path == 'dossies.html' else '#grid-forense'
                    track_count = page.locator(grid_selector).evaluate("e => getComputedStyle(e).gridTemplateColumns.trim().split(/\\s+/).length")
                    assert track_count == 2, (width, path, 'expected two readable desktop columns', track_count)
                if path == 'index.html':
                    title = page.locator('#hero-rotating-title')
                    assert title.is_visible()
                    assert title.evaluate("e => e.scrollWidth <= e.clientWidth+1"), (width, 'hero text')
                    if width <= 767:
                        assert title.evaluate("e => +getComputedStyle(e).fontSize.replace('px','') >= 26"), width
                        assert page.locator('.gabinete-action').first.bounding_box()['height'] >= 44
                    if width <= 480:
                        rail = page.locator('.hero-editorial-rail').evaluate('''e => {
                            const style=getComputedStyle(e), rects=[...e.children]
                              .map(child=>child.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0);
                            const oneTrack=/^(?:[0-9.]+px|minmax\\(0px, 1fr\\))$/.test(style.gridTemplateColumns);
                            const stacked=rects.length < 2 || (Math.abs(rects[0].x-rects[1].x)<2 && rects[1].top>=rects[0].bottom-1);
                            return {display:style.display,track:style.gridTemplateColumns,oneTrack,stacked}
                        }''')
                        assert rail['display']=='grid' and rail['oneTrack'] and rail['stacked'], (width, 'single track',rail)
                    if width >= 1024:
                        rects = """() => ['.hero-layout','#hero-rotating-title','.home-featured > .container'].map(s=>{
                          const e=document.querySelector(s),r=e.getBoundingClientRect(), c=getComputedStyle(e);
                          return [r.x,r.y,r.width,r.height,c.fontSize,c.fontFamily]
                        })"""
                        after = page.evaluate(rects)
                        page.evaluate("document.querySelector('link[data-as-responsive-foundation]').disabled=true")
                        before = page.evaluate(rects)
                        assert before == after, (width, 'desktop geometry changed', before, after)
                        page.evaluate("document.querySelector('link[data-as-responsive-foundation]').disabled=false")
                    page.screenshot(path=OUT / f'foundation-{width}-home.png')
                    if page.locator('#home-main-feature').is_visible():
                        page.locator('#home-main-feature').screenshot(path=OUT / f'foundation-{width}-featured.png')
                elif width in (320,390,768,1440):
                    page.screenshot(path=OUT / f'foundation-{width}-{path}.png')
                print('FOUNDATION OK', width, height, path, dimensions, flush=True)
            except Exception:
                page.screenshot(path=OUT / f'foundation-{width}-{path}-failure.png')
                raise
            finally:
                page.close()
        context.close()



def check_responsive_navigation(browser, origin):
    """Test tap geometry, modal scoping, persistent mobile dock and keyboard operation."""
    sizes = [(320,568),(360,800),(375,667),(390,844),(414,896),(430,932),
             (540,960),(667,375),(740,360),(768,1024),(820,1180),(1024,768),(1440,900)]
    core = ('index.html','dossies.html','pericia.html','garimpo.html','lendas.html',
            'creepypastas.html','pesquisa.html','novels.html','atlas.html','forum.html','edicoes/index.html')
    for width,height in sizes:
        compact = width <= 767
        context = browser.new_context(viewport=dict(width=width,height=height),
           is_mobile=compact,has_touch=compact,reduced_motion='reduce',service_workers='block',ignore_https_errors=origin.startswith('https:'))
        context.route('**/*',lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
        targets = core if width in (320,390,768,1440) else ('index.html',)
        for path in targets:
            page = context.new_page()
            page.set_default_timeout(6500)
            try:
                page.goto(origin+path,wait_until='domcontentloaded')
                bar = page.locator('.as-section-bar')
                trigger = bar.locator('button')
                trigger.wait_for()
                consent = page.get_by_role('button',name='Recusar',exact=True)
                if consent.count() and consent.first.is_visible():
                    consent.first.click()
                def assert_geometry():
                    result = bar.evaluate("""e=>{
                      const shell=e.querySelector(':scope > div'), r=shell.getBoundingClientRect();
                      const items=[...shell.querySelectorAll(':scope > a,:scope > button')]
                        .filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden')
                        .map(e=>({name:e.getAttribute('aria-label'),...e.getBoundingClientRect().toJSON()}));
                      return {items,shell:r.toJSON(),scroll:shell.scrollWidth,client:shell.clientWidth,width:innerWidth,
                        overlap:items.some((a,i)=>items.slice(i+1).some(b=>a.right>b.left+1&&a.left<b.right-1&&a.bottom>b.top+1&&a.top<b.bottom-1))};
                    }""")
                    assert result['scroll']<=result['client']+1 and not result['overlap'], (width,path,result)
                    assert result['shell']['left']>=-1 and result['shell']['right']<=width+1,(width,path,result)
                    for item in result['items']:
                        assert item['height']>=43 and item['width']>=43,(width,path,item)
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), (width,path)
                assert_geometry()
                account = bar.locator('a[href="/meu-arquivo.html"]')
                assert account.is_visible() == compact
                assert bar.locator('a[href="/pesquisa.html"]').is_visible()
                if compact and path in ('index.html','dossies.html','pericia.html','forum.html'):
                    assert page.locator('.community-access.as-account-relocated').is_hidden()
                    assert page.locator('#as-sections #forum-auth-area').count()==1
                    account.tap()
                    dialog=page.locator('#as-sections')
                    dialog.wait_for()
                    assert dialog.locator('#forum-btn-login').is_visible()
                    assert dialog.locator('#forum-btn-signup').is_visible()
                    assert dialog.locator('.as-menu-options').evaluate('e=>e.open')
                    if path=='index.html':
                        page.screenshot(path=OUT/f'nav-{width}-account.png')
                    page.keyboard.press('Escape')
                    dialog.wait_for(state='hidden')
                    wait_until(page,"document.activeElement.getAttribute('href')==='/meu-arquivo.html'")
                trigger.tap() if compact else trigger.click()
                dialog=page.locator('#as-sections')
                dialog.wait_for()
                assert trigger.get_attribute('aria-expanded')=='true'
                assert dialog.evaluate("""e=>{const r=e.getBoundingClientRect();return e.scrollWidth<=e.clientWidth+1&&r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1}"""),(width,path)
                assert dialog.locator('#as-sections-title:focus' if compact else 'input:focus').count()==1
                assert dialog.locator('.as-section-links a:visible').count()==len(PAGES)+3
                if compact:
                    assert not dialog.locator('.as-section-preview').is_visible()
                    dialog.locator('.as-tabs button').nth(1).tap()
                    assert dialog.locator('.as-section-links a:visible').count()==5
                    dialog.locator('.as-info:visible').first.tap()
                    assert dialog.locator('.as-section-links .as-section-preview b').inner_text()=='Dossiês'
                    dialog.locator('.as-info:visible').first.tap()
                    assert not dialog.locator('.as-section-preview').is_visible()
                dialog.locator('input').fill('pericia')
                assert dialog.locator('.as-section-links a:visible').count()==1
                assert dialog.locator('.as-section-links a:visible').get_attribute('href')=='/pericia.html'
                dialog.locator('input').fill('nao-existe-qa')
                assert dialog.get_by_role('status').is_visible()
                dialog.locator('input').fill('')
                if path=='index.html':
                    page.screenshot(path=OUT/f'nav-{width}-menu.png')
                dialog.locator('form button').click()
                dialog.wait_for(state='hidden')
                wait_until(page,"document.querySelector('.as-section-bar button').getAttribute('aria-expanded')==='false'")
                wait_until(page,"document.activeElement.matches('.as-section-bar button')")
                if compact:
                    page.evaluate("""() => {
                      document.activeElement.blur();
                      const filler=document.createElement('div');filler.id='nav-qa-height';filler.style.height='200vh';document.body.append(filler);
                      document.documentElement.style.scrollBehavior='auto';scrollTo(0,900)
                    }""")
                    wait_until(page,"document.querySelector('.as-section-bar').classList.contains('is-floating')")
                    page.wait_for_timeout(3200 if path=='index.html' and width==320 else 100)
                    assert bar.locator('a[href="/pesquisa.html"]').is_visible()
                    assert account.is_visible()
                    assert bar.locator('a[href="#top"]').is_visible()
                    assert_geometry()
                    if path=='index.html':
                        page.screenshot(path=OUT/f'nav-{width}-floating.png')
                    bar.locator('a[href="#top"]').tap()
                    wait_until(page,'scrollY===0')
                    wait_until(page,"!document.querySelector('.as-section-bar').classList.contains('is-floating')")
                if path=='index.html':
                    page.screenshot(path=OUT/f'nav-{width}-home.png')
                    if width==390:
                        # Same auth nodes survive orientation/desktop resizing.
                        page.set_viewport_size(dict(width=1024,height=768))
                        wait_until(page,"!!document.querySelector('.community-access #forum-btn-login')")
                        assert page.locator('#forum-btn-login').is_visible()
                        page.set_viewport_size(dict(width=390,height=844))
                        wait_until(page,"!!document.querySelector('#as-sections #forum-btn-login')")
                        assert page.locator('#forum-btn-login').count()==1
                print('NAVIGATION OK',width,height,path,flush=True)
            except Exception:
                page.screenshot(path=OUT/f'nav-{width}-{path.replace("/","-")}-failure.png')
                raise
            finally:
                page.close()
        context.close()




def check_loaded_home_shelves(browser, origin):
    """Exercise populated rails, including six cards at the reported iPhone width.

    Page overflow alone is insufficient: a grid can silently shrink six tracks
    into the viewport. Use the actual Garimpo, Dossiê and Perícia builders.
    """
    for width, height in [(320,568),(360,800),(390,844),(414,896),(430,932),
                          (540,960),(667,375),(768,1024),(1024,768),(1440,900)]:
        mobile = width < 768
        context = browser.new_context(viewport=dict(width=width,height=height),
                                      is_mobile=mobile,has_touch=mobile,
                                      reduced_motion='reduce',service_workers='block',
                                      ignore_https_errors=origin.startswith('https:'))
        context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
        page = context.new_page()
        try:
            page.goto(origin+'index.html',wait_until='load',timeout=25000)
            wait_until(page, """() => typeof criarPreviaCasoDiario === 'function' &&
                typeof criarCardCaso === 'function' && typeof criarCardPericia === 'function'""")
            consent = page.get_by_role('button', name='Recusar', exact=True)
            if consent.count() and consent.first.is_visible():
                consent.first.click()
            page.wait_for_timeout(350)
            selectors = page.evaluate("""() => {
              const rows = Array.from({length:6}, (_, i) => ({
                id:'qa-shelf-'+i, titulo:'Registro '+(i+1)+' — Uma investigação que permaneceu em aberto durante décadas',
                resumo:'Texto editorial de teste para verificar leitura e distribuição de espaço. A investigação é apresentada com contexto, clareza e distinção entre relatos e informações confirmadas. '.repeat(3),
                categoria:'ARQUIVO', imagem:'/imagem-compartilhamento.jpg',
                imagem_capa:'/imagem-compartilhamento.jpg', __static_url:'/garimpo.html'
              }));
              const rails = [['#home-daily-feed', criarPreviaCasoDiario],
                             ['#grid-casos', criarCardCaso],
                             ['#grid-forense', criarCardPericia]];
              for (const el of document.querySelectorAll('[data-home-literary]')) {
                rails.push(['[data-home-literary="'+el.dataset.homeLiterary+'"]', (x) =>
                  '<a class="home-daily-card" href="/lendas.html">'+
                  (x.id.endsWith('0')?'<span class="home-literary-placeholder"></span>':
                    '<img src="/imagem-compartilhamento.jpg" alt="">')+
                  '<div><small>LENDA</small><h3>'+x.titulo+'</h3><p>'+x.resumo+'</p></div></a>']);
              }
              for (const [selector,builder] of rails) {
                const rail = document.querySelector(selector);
                if (!rail) throw Error('Missing home rail '+selector);
                rail.innerHTML = rows.map(builder).join('');
              }
              return rails.map(x=>x[0]);
            }""")
            for selector in selectors:
                rail = page.locator(selector)
                rail.scroll_into_view_if_needed()
                metrics = rail.evaluate("""e => {
                  const cards = [...e.children].filter(x=>x.matches('.home-daily-card,.case-card'));
                  const boxes = cards.map(c=>{
                    const r=c.getBoundingClientRect();
                    const image=c.querySelector('img,.home-literary-placeholder').getBoundingClientRect();
                    const title=c.querySelector('strong,h3').getBoundingClientRect();
                    return {w:r.width,h:r.height,imageW:image.width,titleW:title.width,
                            imageInside:image.left>=r.left-1 && image.right<=r.right+1,
                            titleInside:title.left>=r.left-1 && title.right<=r.right+1};
                  });
                  return {display:getComputedStyle(e).display,width:e.clientWidth,
                          scroll:e.scrollWidth,boxes,overflow:document.documentElement.scrollWidth};
                }""")
                assert metrics['display']=='flex' and len(metrics['boxes'])==6, (width,selector,metrics)
                assert metrics['scroll']>metrics['width']+20, (width,selector,metrics)
                assert metrics['overflow']<=width+1, (width,selector,metrics)
                for box in metrics['boxes']:
                    minimum = min(360,metrics['width']*.84)-2 if mobile else min(245,metrics['width'])-2
                    assert box['w']>=minimum and box['w']<=metrics['width']+1, (width,selector,box,minimum)
                    assert box['imageInside'] and box['titleInside'] and box['titleW']>100, (width,selector,box)
                    assert box['h']<560, (width,selector,box)
                    if mobile:
                        assert box['imageW']>=box['w']-4 and box['titleW']>=box['w']-45, (width,selector,box)
                rail.evaluate("""e=>{e.scrollLeft=e.children[1].offsetLeft-e.children[0].offsetLeft;}""")
                page.wait_for_timeout(120)
                assert rail.evaluate("e=>e.scrollLeft>50"), (width,selector,'horizontal scroll')
                rail.evaluate("e=>{e.scrollLeft=0}")
                if selector=='#home-daily-feed' and width in (320,390,414,667,1440):
                    page.wait_for_timeout(150)
                    rail.screenshot(path=OUT/f'loaded-home-garimpo-{width}.png')
                print('LOADED SHELF OK',width,height,selector,metrics['width'],
                      [round(x['w']) for x in metrics['boxes']],flush=True)
        except Exception:
            page.screenshot(path=OUT/f'loaded-home-{width}-failure.png')
            raise
        finally:
            context.close()


with http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Server, directory=str(ROOT))) as server:
    # WebKit honors upgrade-insecure-requests for loopback subresources.
    # Serve the real hardened page over HTTPS instead of weakening its CSP.
    mode = os.environ.get('AS_QA_MODE','all')
    tls_tmp = None
    scheme = 'http'
    if mode == 'shelves-webkit':
        tls_tmp = tempfile.TemporaryDirectory()
        cert, key = (str(Path(tls_tmp.name)/name) for name in ('cert.pem','key.pem'))
        subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes',
                        '-keyout',key,'-out',cert,'-days','1','-subj','/CN=127.0.0.1',
                        '-addext','subjectAltName=IP:127.0.0.1'],
                       check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(cert,key)
        server.socket = tls.wrap_socket(server.socket,server_side=True)
        scheme = 'https'
    origin = f'{scheme}://127.0.0.1:{server.server_port}/'
    threading.Thread(target=server.serve_forever, daemon=True).start()
    failures = []
    with sync_playwright() as playwright:
        # Independent viewport jobs run concurrently in CI; the default still
        # runs every test locally for maintainers.
        mode = os.environ.get('AS_QA_MODE','all')
        assert mode in ('all','responsive','desktop','mobile390','mobile360','shelves-webkit','shelves-chromium'), mode
        browser = playwright.webkit.launch() if mode=='shelves-webkit' else playwright.chromium.launch()
        if mode in ('all','responsive','shelves-webkit','shelves-chromium'):
            check_loaded_home_shelves(browser, origin)
        if mode in ('all','responsive'):
            check_responsive_navigation(browser, origin)
            check_responsive_foundation(browser, origin)
        viewports = {'desktop':[(1440,900)],'mobile390':[(390,844)],'mobile360':[(360,800)],
                     'responsive':[],'shelves-webkit':[],'shelves-chromium':[],'all':[(1440,900),(390,844),(360,800)]}
        for width, height in viewports[mode]:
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
                    if path in ('index.html','dossies.html','edicoes/index.html','atlas.html'):
                        tab.goto(origin + path, wait_until='domcontentloaded')
                        check_buttons(tab, mobile, path, name)
                    if path in ('dossies.html','pericia.html','lendas.html','creepypastas.html','edicoes/index.html'):
                        # Initialize pointer listeners with the intended preference before any deferred scripts.
                        tab.emulate_media(reduced_motion='no-preference')
                        tab.goto(origin + path, wait_until='load')
                        check_cards(tab, mobile, path, name)
                    if path == 'dossies.html':
                        tab.goto(origin + path, wait_until='domcontentloaded')
                        feedback(tab, mobile, name)
                    print('OK', name)
                except Exception as exc:
                    failures.append(name)
                    import traceback
                    traceback.print_exc()
                    print('FAIL', name, str(exc)[:1400], tab.evaluate("""() => [innerWidth,document.documentElement.scrollWidth,
                      [...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1)
                      .slice(0,6).map(e=>[e.tagName,e.className,e.getBoundingClientRect().right])]"""))
                    tab.screenshot(path=OUT / (name + '-failure.png'))
                finally:
                    tab.close()
            reader = context.new_page()
            reader.set_default_timeout(5500)
            check_reader_font(reader, width)
            playback(reader,width)
            audit_page = context.new_page()
            audit_page.set_default_timeout(6000)
            audit_display(audit_page,width)
            audit_type(context.new_page(),width)
            context.close()
        browser.close()
    server.shutdown()
    if tls_tmp is not None:
        tls_tmp.cleanup()
    assert not failures, failures
