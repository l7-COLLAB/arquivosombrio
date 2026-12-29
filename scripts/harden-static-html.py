"""Add browser protections supported by GitHub Pages without changing hosting.

Run last, after every HTML generator. Inline scripts are authorized by their exact
SHA-256 digest; arbitrary inline scripts are not allowed. HTTP-only directives
(HSTS, frame-ancestors, nosniff) require a future host/proxy configuration.
"""
from pathlib import Path
from html.parser import HTMLParser
from html import escape, unescape
import base64
import hashlib
import re
import sys

def digest(text):
    return "'sha256-"+base64.b64encode(hashlib.sha256(text.encode()).digest()).decode()+"'"

# Existing image fallbacks and reload buttons are fixed event handlers. Authorize
# their exact bodies rather than enabling arbitrary inline event attributes.
EVENT_HASHES={digest('location.reload()'),digest('window.location.reload()')}
for script in [p for directory in ('js','admin-v2') for p in (Path(__file__).resolve().parent.parent/directory).rglob('*.js')]:
    for handler in re.findall(r'\bon(?:error|click|load)="([^"]+)"',script.read_text()):
        EVENT_HASHES.add(digest(unescape(handler.replace("\\'", "'").replace('\\"','"'))))

class InlineScripts(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.inline=False
        self.body=[]
        self.hashes=set()
    def handle_starttag(self,tag,attrs):
        for name,value in attrs:
            if name.startswith('on') and value:self.hashes.add(digest(value))
        if tag=='script':
            attrs=dict(attrs)
            self.inline=not attrs.get('src') and attrs.get('type','').lower() not in ('application/ld+json','application/json')
            self.body=[]
    def handle_data(self,text):
        if self.inline:self.body.append(text)
    def handle_endtag(self,tag):
        if tag=='script' and self.inline:
            text=''.join(self.body)
            if text.strip():self.hashes.add(digest(text))
            self.inline=False

def harden_html(text):
    text=re.sub(r'<meta\b[^>]*\bdata-archive-security="[^"]*"[^>]*>\s*','',text,flags=re.I)
    parser=InlineScripts();parser.feed(text)
    policy="; ".join([
        "default-src 'self'",
        "script-src 'self' 'unsafe-hashes' https://cdn.jsdelivr.net https://challenges.cloudflare.com "+' '.join(sorted(parser.hashes|EVENT_HASHES)),
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net",
        "font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net",
        "img-src 'self' data: blob: https:",
        "media-src 'self' blob: https:",
        "connect-src 'self' https: wss:",
        "frame-src 'self' https://challenges.cloudflare.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://docs.google.com https://drive.google.com",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "upgrade-insecure-requests",
    ])
    metas='<meta data-archive-security="csp" http-equiv="Content-Security-Policy" content="'+escape(policy,quote=True)+'">\n<meta data-archive-security="referrer" name="referrer" content="strict-origin-when-cross-origin">\n'
    # Keep UTF-8 declaration first; apply CSP before all executable content.
    charset=re.search(r'<meta\s+charset=[^>]+>',text,re.I)
    if charset:
        return text[:charset.end()]+'\n'+metas+text[charset.end():]
    return re.sub(r'(<head\b[^>]*>)',lambda m:m[1]+'\n'+metas,text,count=1,flags=re.I)

def add_global_tooltip(text):
    """Load shared UI only on actual HTML pages, including generated pages."""
    if not re.search(r'<head\b[^>]*>', text, re.I):
        return text
    text = re.sub(r'(public-narration[.](?:css|js))[?]v=[a-zA-Z0-9_-]+', r'\1?v=wave-1', text)
    tags = (
        '<link data-as-global-tooltip="css" rel="stylesheet" href="/css/global-tooltip.css?v=1">\n'
        '<script data-as-global-tooltip="js" src="/js/global-tooltip.js?v=1" defer></script>\n'
    )
    text = re.sub(r'<link\b[^>]*data-as-global-tooltip="css"[^>]*>\s*', '', text, flags=re.I)
    text = re.sub(r'<script\b[^>]*data-as-global-tooltip="js"[^>]*>\s*</script>\s*', '', text, flags=re.I)
    return re.sub(r'</head\s*>', lambda m: tags + m[0], text, count=1, flags=re.I)

# Only catalog entry points. Never match a reader or admin by basename.
PUBLIC_SECTIONS = {
    'index.html': 'Início',
    'dossies.html': 'Dossiês',
    'garimpo.html': 'Garimpo Sombrio',
    'pericia.html': 'Perícia Forense',
    'atualizacoes.html': 'Atualizações de casos',
    'atlas.html': 'Atlas Criminal',
    'indices.html': 'Índices do acervo',
    'especiais/index.html': 'Especiais',
    'lendas.html': 'Lendas',
    'creepypastas.html': 'Creepypastas',
    'novels.html': 'Biblioteca de Novels',
    'edicoes/index.html': 'Editora MIANI',
    'forum.html': 'Fórum',
    'sugerir.html': 'Sugerir um caso',
    'pesquisa.html': 'Pesquisar no acervo',
    'meu-arquivo.html': 'Meu Arquivo',
}


ACCESS_ASSETS = ('<link rel="stylesheet" href="/css/public-access.css?v=1">\n'
                 '<script src="/js/public-access.js?v=1" defer></script>\n')


def add_skip_link(text):
    tag = re.search(r'<main\b[^>]*>', text, re.I)
    if not tag:
        return text
    main = tag[0]
    existing = re.search(r'\sid=["\']([^"\']+)', main, re.I)
    target = existing[1] if existing else 'as-main'
    attrs = '' if existing else ' id="as-main"'
    if not re.search(r'\stabindex=', main, re.I):
        attrs += ' tabindex="-1"'
    text = text[:tag.start()] + main[:-1] + attrs + '>' + text[tag.end():]
    if 'class="as-skip-link"' in text:
        return text
    if 'class="skip" href="#conteudo"' in text:
        return text.replace('class="skip" href="#conteudo"', 'class="skip as-skip-link" href="#conteudo"', 1)
    link = f'<a class="as-skip-link" href="#{escape(target)}">Ir para o conteúdo principal</a>'
    return re.sub(r'<body\b[^>]*>', lambda m: m[0] + link, text, count=1, flags=re.I)


def add_public_sections(text, path):
    if path not in PUBLIC_SECTIONS or 'data-as-catalog=' in text:
        return text
    if not all(re.search(pattern, text, re.I) for pattern in (r'</head>', r'<main\b', r'</body>')):
        return text
    text = add_skip_link(text)
    assets = ACCESS_ASSETS + ('<link rel="stylesheet" href="/css/public-sections.css?v=3">\n'
              '<script src="/js/public-sections.js?v=8" defer></script>\n'
              '<link rel="stylesheet" href="/css/public-buttons.css?v=1">\n'
              '<link rel="stylesheet" href="/css/public-glass.css?v=1">\n'
              '<link rel="stylesheet" href="/css/public-cards.css?v=1">\n'
              '<script src="/js/public-cards.js?v=2" defer></script>\n'
              '<link rel="stylesheet" href="/css/public-navigation.css?v=3">\n'
              '<link rel="stylesheet" href="/css/public-feedback.css?v=1">\n'
              '<script src="/js/public-feedback.js?v=2" defer></script>\n'
              '<link rel="stylesheet" href="/css/public-cinema.css?v=1">\n'
              '<script src="/js/public-cinema.js?v=2" defer></script>\n'
              '<link rel="stylesheet" href="/css/public-type.css?v=1">\n'
              '<script src="/js/public-type.js?v=1" defer></script>\n'
              '<script src="/js/public-buttons.js?v=2" defer></script>\n'
              '<link data-as-responsive-foundation rel="stylesheet" href="/css/responsive-foundation.css?v=1">\n'
              '<link data-as-responsive-cards rel="stylesheet" href="/css/responsive-cards-vitrines.css?v=1">\n')
    links = []
    for filename, label in PUBLIC_SECTIONS.items():
        href = '/' + filename.removesuffix('index.html')
        current = ' aria-current="page"' if path == filename else ''
        links.append(f'<a href="{href}"{current}>{escape(label)}</a>')
    # Deep links from the former headers are separate from catalog entry points.
    for href, label in (('/#livros', 'Biblioteca Sombria'),
                        ('/edicoes/leitura-online.html#meus-livros', 'Meus livros da MIANI'),
                        ('/meu-arquivo.html#observacao', 'Casos em observação')):
        links.append(f'<a href="{href}">{label}</a>')
    bar = f'''<div class="as-section-bar" role="navigation" aria-label="Navegação principal" data-as-catalog="{path}">
    <svg class="as-glass-defs" aria-hidden="true" focusable="false" width="0" height="0" xmlns="http://www.w3.org/2000/svg">
      <defs><filter id="as-refraction" x="-8%" y="-20%" width="116%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency=".015 .045" numOctaves="1" seed="7" result="texture"/>
        <feDisplacementMap in="SourceGraphic" in2="texture" scale="11" xChannelSelector="R" yChannelSelector="G"/>
      </filter></defs>
    </svg>
    <div><a class="as-wordmark" href="/" aria-label="Arquivo Sombrio — página inicial">ARQUIVO<strong>SOMBRIO</strong></a>
    <span>{escape(PUBLIC_SECTIONS[path])}</span>
    <button type="button" hidden aria-label="Seções do Arquivo Sombrio" aria-haspopup="dialog" aria-controls="as-sections" aria-expanded="false">Seções <kbd aria-hidden="true">Ctrl K</kbd></button></div>
</div>
'''
    picker = f'''<dialog id="as-sections" aria-labelledby="as-sections-title">
    <form method="dialog"><strong id="as-sections-title">Explorar o arquivo</strong>
    <button type="submit" aria-label="Fechar seções">×</button></form>
    <div class="as-display" role="group" aria-label="Acessibilidade" data-tooltip="off">
      <button type="button" data-as-display="lite" aria-pressed="false">Reduzir efeitos</button>
      <button type="button" data-as-display="contrast" aria-pressed="false">Mais contraste</button>
    </div>
    <input type="search" aria-label="Filtrar seções" placeholder="Filtrar seções" autocomplete="off">
    <div class="as-section-links">{''.join(links)}</div>
    <p role="status" hidden>Nenhuma seção encontrada.</p>
</dialog>
'''
    text = re.sub(r'</head>', lambda m: assets + m[0], text, count=1, flags=re.I)
    text = re.sub(r'<main\b', lambda m: bar + m[0], text, count=1, flags=re.I)
    return re.sub(r'</body>', lambda m: picker + m[0], text, count=1, flags=re.I)


READING_PAGES = {'caso.html', 'novel.html', 'garimpo.html', 'pericia.html',
                 'lendas.html', 'creepypastas.html', 'dossies/lizzie-borden.html'}


def add_reading_motion(text, path):
    reader = path in READING_PAGES
    if not reader and path not in PUBLIC_SECTIONS:
        return text
    if 'data-as-reading-motion' in text:
        return text
    tags = '<link data-as-reading-motion rel="stylesheet" href="/css/reading-motion.css?v=1">\n'
    if reader and '/js/public-access.js?' not in text:
        tags = ACCESS_ASSETS + tags
    if reader:
        tags += '<script src="/js/reading-motion.js?v=2" defer></script>\n'
    return re.sub(r'</head>', lambda m: tags + m[0], text, count=1, flags=re.I)


def version_public_assets(source, page, root, versions):
    """Let browsers reuse identical styles and scripts across public pages."""
    def stamp(match):
        url = match['url']
        path = url.partition('?')[0]
        asset = (root if path.startswith('/') else page.parent) / path.lstrip('/')
        if not asset.is_file() or not asset.resolve().is_relative_to(root.resolve()):
            return match[0]
        if asset not in versions:
            versions[asset] = hashlib.sha256(asset.read_bytes()).hexdigest()[:16]
        separator = '&amp;' if '?' in url else '?'
        return match['prefix'] + url + separator + 'asv=' + versions[asset] + match['quote']
    return re.sub(
        r"""(?P<prefix><(?:script|link)\b[^>]*?\s(?:src|href)=(?P<quote>["']))(?P<url>/?(?:[\w.-]+/)*[\w.-]+\.(?:css|js)(?:\?v=[\w.-]+)?)(?P=quote)""",
        stamp,source,flags=re.I)


def harden_tree(root):
    versions={}
    files=list(Path(root).rglob('*.html'))
    for path in files:
        source = path.read_text(encoding='utf-8')
        source = add_public_sections(source, path.relative_to(root).as_posix())
        source = add_reading_motion(source, path.relative_to(root).as_posix())
        if path.relative_to(root).as_posix() in PUBLIC_SECTIONS.keys() | READING_PAGES:
            source = version_public_assets(source, path, Path(root), versions)
        path.write_text(harden_html(add_global_tooltip(source)), encoding='utf-8')
    print(f'Browser security policy applied to {len(files)} HTML pages')

if __name__=='__main__':harden_tree(sys.argv[1])
