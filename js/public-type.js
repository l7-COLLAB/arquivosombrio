// One short opening per catalog. Never select article bodies or rotating headlines.
(() => {
  'use strict';
  const page = document.querySelector('[data-as-catalog]')?.dataset.asCatalog;
  const openings = {
    'index.html':['#inicio .hero-eyebrow','type'],
    'dossies.html':['#casos .archive-list-heading h2','redact','#casos .section-number'],
    'pericia.html':['#forense .forensic-editorial-header h2','decode'],
    'garimpo.html':['#daily-archive-list .garimpo-edition-title h1','type'],
    'atualizacoes.html':['.garimpo-edition-title h1','type'],
    'atlas.html':['#atlas-title','light'],
    'lendas.html':['.archive-literary-title','light'],
    'creepypastas.html':['.archive-literary-title','decode'],
    'indices.html':['main.wrap h1','decode'],
    'forum.html':['#forum .section-header h2','light','#forum .section-number'],
    'sugerir.html':['#sugestoes .suggestion-copy h2','type','#sugestoes .section-number'],
    'novels.html':['.novel-section-head h2','light'],
    'edicoes/index.html':['.collage-kicker','light'],
    'pesquisa.html':['#as-search-title','decode'],
    'meu-arquivo.html':['.arquivo-hero h1','redact'],
    'especiais/index.html':['#season-catalog h1','light']
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  const quiet = () => reduce.matches || document.documentElement.matches('[data-as-lite],[data-as-contrast]');
  if (!openings[page] || quiet() || !window.IntersectionObserver) return;
  const [selector, effect, number] = openings[page];
  const title = document.querySelector(selector);
  if (!title) return;
  // Share controls can wrap the heading after load, independently of its kicker.
  const labels = {
    'dossies.html':'#casos .archive-list-heading .section-eyebrow',
    'pericia.html':'#forense .forensic-editorial-header .section-eyebrow',
    'garimpo.html':'.garimpo-edition-title .section-eyebrow',
    'atualizacoes.html':'.garimpo-edition-title .section-eyebrow',
    'lendas.html':'#literary-list-section .archive-literary-eyebrow',
    'creepypastas.html':'#literary-list-section .archive-literary-eyebrow',
    'indices.html':'main.wrap .kicker',
    'forum.html':'#forum .section-header .section-eyebrow',
    'sugerir.html':'#sugestoes .suggestion-copy .section-eyebrow',
    'novels.html':'.novel-section-head div > span',
    'pesquisa.html':'.as-search-hero .as-search-kicker',
    'meu-arquivo.html':'.arquivo-hero .arquivo-eyebrow'
  };
  const tags = [];
  let timer;
  function finish() {
    observer.disconnect();
    clearTimeout(timer);
    document.removeEventListener('as:display', finish);
    reduce.removeEventListener('change', finish);
    window.removeEventListener('pagehide', finish);
    for (const tag of tags) tag.replaceWith(tag.textContent);
    tags.length = 0;
  }
  // Inline wrappers preserve the original characters, spaces, line breaks and accent spans.
  function words(node, mode) {
    if (!node || !node.getClientRects().length) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      const text = walker.currentNode;
      if (text.data.trim() && !text.parentElement.closest('button,a,svg,[aria-hidden=true]')) nodes.push(text);
    }
    let i = 0;
    for (const text of nodes) {
      const fragment = document.createDocumentFragment();
      for (const part of text.data.split(/(\s+)/)) {
        if (!part.trim()) { fragment.append(part); continue; }
        const tag = document.createElement('as-word');
        tag.textContent = part;
        tag.dataset.fx = mode === 'number' ? (/^\d+$/.test(part) ? 'flap' : 'split') : mode;
        tag.style.setProperty('--cue', Math.min(6,i++) * (mode === 'type' ? 122 : 85) + 'ms');
        tag.style.setProperty('--steps', part.length);
        if (mode === 'decode' || tag.dataset.fx === 'flap') {
          const cover = document.createElement('as-code');
          cover.setAttribute('aria-hidden','true');
          const alphabet = 'K7X03R8SV29';
          for (let frame=0;frame<3;frame++) {
            cover.dataset['frame'+frame] = mode === 'number' ? part : Array.from(part,(_,j)=>alphabet[(frame*3+j*5+i)%alphabet.length]).join('');
          }
          tag.append(cover);
        }
        tags.push(tag);
        fragment.append(tag);
      }
      text.replaceWith(fragment);
    }
  }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry=>entry.isIntersecting)) return;
    observer.disconnect();
    if (quiet()) return finish();
    const label = labels[page] && document.querySelector(labels[page]);
    words(title, title.matches('h1,h2') ? 'split' : effect);
    words(label, effect);
    if (number) words(document.querySelector(number),'number');
    timer = setTimeout(finish, 1250);
  });
  document.addEventListener('as:display', finish);
  reduce.addEventListener('change', finish);
  window.addEventListener('pagehide', finish);
  observer.observe(title);
})();
