(() => {
  'use strict';
  const bar = document.querySelector('[data-as-catalog]');
  const dialog = document.querySelector('#as-sections');
  if (!bar || !dialog || typeof dialog.showModal !== 'function') return;
  const trigger = bar.querySelector('button');
  const input = dialog.querySelector('input');
  const links = [...dialog.querySelectorAll('a')];
  const empty = dialog.querySelector('[role=status]');
  // A width breakpoint is independent of input type (including narrow desktop windows).
  const compact = matchMedia('(max-width:767px)');
  const titleHeading = dialog.querySelector('#as-sections-title');
  titleHeading.tabIndex = -1;
  const displayOptions = dialog.querySelector('.as-display');
  const originalOptionsPosition = document.createComment('Preferências do acervo');
  displayOptions.before(originalOptionsPosition);
  const options = document.createElement('details');
  options.className = 'as-menu-options';
  options.hidden = true;
  const summary = document.createElement('summary');
  summary.textContent = 'Conta e preferências';
  options.append(summary);
  const accountArea = document.getElementById('forum-auth-area');
  const accountShell = accountArea?.closest('.community-access');
  const originalAccountPosition = document.createComment('Identificação da comunidade');
  accountArea?.before(originalAccountPosition);
  input.after(options);
  // Retain the original nodes, IDs, session state and authentication listeners.
  function syncCompact() {
    if (compact.matches) {
      options.hidden = false;
      options.append(displayOptions);
      if (accountArea && accountShell) {
        options.insertBefore(accountArea, displayOptions);
        accountShell.classList.add('as-account-relocated');
      }
    } else {
      originalOptionsPosition.after(displayOptions);
      if (accountArea && accountShell) {
        originalAccountPosition.after(accountArea);
        accountShell.classList.remove('as-account-relocated');
      }
      options.open = false;
      options.hidden = true;
    }
  }
  // Native login/signup dialogs must be above the picker, not behind its top layer.
  let restoreFocus = true;
  accountArea?.addEventListener('click', e => {
    if (dialog.open && e.target.closest('#forum-btn-login,#forum-btn-signup,#forum-btn-logout,#forum-btn-delete-account')) {
      restoreFocus = false;
      dialog.close();
    }
  }, true);
  const normalize = s => s.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const catalog = {
    '/#livros': [2, 'Consulte as leituras selecionadas sobre investigação, ciência e folclore.'],
    '/edicoes/leitura-online.html#meus-livros': [2, 'Acesse os livros digitais da sua conta na editora.'],
    '/meu-arquivo.html#observacao': [3, 'Confira os casos que você acompanha.'],
    '/': [3, 'Veja os destaques da redação e as últimas publicações.'],
    '/dossies.html': [1, 'Acompanhe a cronologia, as provas e a investigação de cada caso.'],
    '/garimpo.html': [1, 'Conheça casos reais em leituras mais curtas.'],
    '/pericia.html': [1, 'Entenda como os vestígios são analisados e quais são os limites das técnicas.'],
    '/atualizacoes.html': [1, 'Confira novos desdobramentos de casos já publicados.'],
    '/atlas.html': [1, 'Explore a distribuição geográfica dos casos no mapa.'],
    '/indices.html': [3, 'Localize arquivos por nome, país ou período.'],
    '/especiais/': [2, 'Explore seleções temáticas do acervo.'],
    '/lendas.html': [2, 'Descubra as origens e as versões de histórias populares.'],
    '/creepypastas.html': [2, 'Leia contos de terror e ficção da internet.'],
    '/novels.html': [2, 'Encontre histórias em série e escolha um capítulo para ler.'],
    '/edicoes/': [2, 'Conheça os livros da editora e abra uma prévia gratuita.'],
    '/forum.html': [3, 'Acompanhe as discussões da comunidade.'],
    '/sugerir.html': [3, 'Envie uma pauta para avaliação da redação.'],
    '/pesquisa.html': [3, 'Busque um tema ou nome em várias categorias.'],
    '/meu-arquivo.html': [3, 'Entre na sua conta para consultar suas leituras e favoritos.']
  };
  const list = dialog.querySelector('.as-section-links');
  const strip = document.createElement('div');
  strip.dataset.tooltip = 'off';
  strip.className = 'as-tabs';
  strip.setAttribute('role','tablist');
  strip.setAttribute('aria-label','Grupos de seções');
  const preview = document.createElement('aside');
  preview.className = 'as-section-preview';
  preview.id = 'as-section-info';
  preview.setAttribute('aria-live','polite');
  list.before(strip, preview);
  list.id = 'as-destinations';
  list.setAttribute('role','tabpanel');
  let displayedPreview;
  function showPreview(link, explicit = false) {
    if (compact.matches && !explicit) return;
    if (displayedPreview === link && !(compact.matches && explicit)) return;
    if (compact.matches && explicit && displayedPreview === link) link = undefined;
    displayedPreview = link;
    for (const candidate of links) {
      candidate.parentElement.querySelector('.as-info')?.setAttribute('aria-expanded',String(candidate === link));
    }
    if (!link) {
      preview.replaceChildren();
      // Move back outside the scrolling list when there is no preview.
      list.before(preview);
      return;
    }
    const title = document.createElement('b');
    title.textContent = link.textContent;
    preview.replaceChildren(title, catalog[link.pathname + link.hash]?.[1] || '');
    if (compact.matches) link.parentElement.append(preview);
    else list.before(preview);
  }
  for (const link of links) {
    if (link.hash && link.pathname === location.pathname) {
      link.addEventListener('click', event => {
        if (!event.ctrlKey && !event.metaKey && !event.shiftKey) dialog.close();
      });
    }
    const row = document.createElement('div');
    const info = document.createElement('button');
    info.type = 'button';
    info.className = 'as-info';
    info.textContent = 'ⓘ';
    info.setAttribute('aria-label','Prévia de ' + link.textContent);
    info.setAttribute('aria-controls',preview.id);
    info.setAttribute('aria-expanded','false');
    link.before(row);
    row.append(link, info);
    // A tab switch can move a link under a stationary mouse. Keep keyboard focus authoritative.
    link.addEventListener('pointermove', e => {
      if (e.pointerType !== 'touch') showPreview(link);
    });
    link.addEventListener('focus', () => showPreview(link));
    info.addEventListener('click', () => showPreview(link, true));
  }
  const tabs = ['Tudo','Casos','Leituras','Mais'].map((label, i) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = 'as-group-' + i;
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',list.id);
    tab.textContent = label;
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', e => {
      const n = tabs.length;
      const next = {Home:0, End:n-1, ArrowLeft:(i+n-1)%n, ArrowRight:(i+1)%n}[e.key];
      if (!Number.isInteger(next)) return;
      e.preventDefault();
      select(next);
      tabs[next].focus();
    });
    strip.append(tab);
    return tab;
  });
  function select(group) {
    input.value = '';
    filter(group);
  }
  function filter(group = 0) {
    const query = normalize(input.value);
    strip.style.setProperty('--group',group);
    list.setAttribute('aria-labelledby',tabs[group].id);
    tabs.forEach((tab,i) => {
      tab.setAttribute('aria-selected',String(group === i));
      tab.tabIndex = group === i ? 0 : -1;
    });
    for (const link of links) {
      link.parentElement.hidden = link.hidden =
        (group !== 0 && (catalog[link.pathname + link.hash]?.[0] ?? 3) !== group) ||
        !normalize(link.textContent).includes(query);
    }
    const first = links.find(link => !link.hidden);
    empty.hidden = !!first;
    if (compact.matches) showPreview(undefined, true);
    else showPreview(links.find(a => !a.hidden && a.hasAttribute('aria-current')) || first);
    list.scrollTop = 0;
  }
  let opener = trigger;
  function openSections(account = false, source = trigger) {
    if (dialog.open) return;
    opener = source;
    restoreFocus = true;
    input.value = '';
    options.open = compact.matches && account;
    filter();
    dialog.showModal();
    trigger.setAttribute('aria-expanded','true');
    // On touch-sized screens do not summon the virtual keyboard until requested.
    if (compact.matches) (account ? summary : titleHeading).focus({preventScroll:true});
    else input.focus();
    dialog.scrollTop = 0;
  }
  dialog.addEventListener('close', () => {
    trigger.setAttribute('aria-expanded','false');
    // Desktop keeps the native modal's original focus target (including Ctrl+K
    // from the reading area). Only touch-sized navigation needs explicit return
    // to the tapped opener, since touch browsers need not focus a tapped link.
    if (compact.matches && restoreFocus && opener?.isConnected && opener.getClientRects().length) opener.focus({preventScroll:true});
  });
  compact.addEventListener('change', () => {
    syncCompact();
    displayedPreview = undefined;
    preview.replaceChildren();
    list.before(preview);
    if (dialog.open) {
      filter();
      (compact.matches ? titleHeading : input).focus({preventScroll:true});
    }
  });
  // Keep navigation in the visible login panel while the personal area is locked.
  const wall = document.getElementById('arquivo-auth-wall');
  const panel = wall?.querySelector('.arquivo-auth-document');
  if (panel) {
    const anchor = document.createComment('Navegação do acervo');
    bar.before(anchor);
    function placeNavigation() {
      if (wall.hidden) anchor.after(bar);
      else panel.prepend(bar);
    }
    new MutationObserver(placeNavigation).observe(wall, { attributes: true, attributeFilter: ['hidden'] });
    placeNavigation();
  }
  trigger.hidden = false;
  if (/Mac|iPhone|iPad/.test(navigator.platform)) trigger.querySelector('kbd').textContent = '⌘ K';
  trigger.addEventListener('click', () => openSections());
  input.addEventListener('input', () => filter());
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    const first = links.find(link => !link.hidden);
    if (event.key === 'Enter' && first) first.click();
    if (event.key === 'ArrowDown' && first) {
      event.preventDefault();
      first.focus();
    }
  });
  function modalActive() {
    return [...document.querySelectorAll('dialog[open], [aria-modal="true"]:not([hidden]):not([aria-hidden="true"])')]
      .some(element => element.getClientRects().length);
  }
  document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' ||
        event.altKey || event.shiftKey || event.defaultPrevented || event.repeat ||
        event.target.isContentEditable || event.target.closest('textarea,input,select') ||
        modalActive() ||
        !trigger.getClientRects().length) return;
    event.preventDefault();
    openSections();
  });

  // Reuse the picker: keep it available on compact screens; desktop reveals it on upward scroll.
  const island = bar.querySelector(':scope > div');
  const label = island.querySelector('span');
  const original = label.textContent;
  for (const [href, name, path] of [
    ['/', 'Início', 'M3 10L12 3L21 10V21H15V14H9V21H3Z'],
    ['/pesquisa.html','Pesquisar','M18 10A8 8 0 1 1 2 10A8 8 0 1 1 18 10M16 16L22 22'],
    ['/meu-arquivo.html','Minha conta','M20 21v-3a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v3M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8'],
    ['#top','Voltar ao topo','M12 21V4M4 12L12 4L20 12']
  ]) {
    const action = document.createElement('a');
    action.className = 'as-dock-link';
    action.href = href;
    action.setAttribute('aria-label',name);
    action.dataset.tooltip = name;
    action.innerHTML = '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="' + path + '"/></svg>';
    if (href === '/meu-arquivo.html' && accountArea && accountShell) {
      const guest = accountArea.querySelector('#forum-guest-area');
      function syncAccountAction() {
        if (guest && !guest.hidden) action.setAttribute('aria-haspopup','dialog');
        else action.removeAttribute('aria-haspopup');
      }
      syncAccountAction();
      if (guest) new MutationObserver(syncAccountAction).observe(guest, {attributes:true,attributeFilter:['hidden']});
      action.addEventListener('click', e => {
        if (!compact.matches || !guest || guest.hidden || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        openSections(true, action);
      });
    }
    if (href === '#top') action.addEventListener('click', e => {
      e.preventDefault();
      trigger.focus({preventScroll:true});
      window.scrollTo({top:0,behavior:'instant'});
    });
    island.append(action);
  }
  // Keep legacy navigation usable if the picker cannot initialize.
  document.body.classList.add('as-single-nav');
  syncCompact();
  // Track editorial blocks, ignoring invisible or empty sections.
  let topics = [];
  const main = document.querySelector('main');
  function collectTopics() {
    const anchors = new Map([...main.querySelectorAll('.anchors a')].map(a => [a.hash,a]));
    topics = [...main.querySelectorAll(':scope > section,section.index')].map(section => ({
      section, heading:[...section.querySelectorAll('h2')].find(h =>
        h.closest('section') === section && !h.closest('dialog,[role=dialog],[aria-modal=true],.case-card,article')),
      anchor:section.id && anchors.get('#' + section.id)
    })).filter(t => t.heading);
    schedulePosition();
  }
  function trackTopic(limit) {
    let current;
    for (const item of topics) {
      const bounds = item.section.getBoundingClientRect();
      if (bounds.height && bounds.top <= limit && bounds.bottom > limit &&
          item.heading.getClientRects().length && getComputedStyle(item.heading).visibility === 'visible') {
        current = item;
      }
    }
    const title = current?.heading.textContent.trim().replace(/\s+/g,' ') || original;
    const value = floating ? title : original;
    if (label.textContent !== value) label.textContent = value;
    for (const item of topics) {
      if (!item.anchor) continue;
      if (item === current) {
        if (!item.anchor.hasAttribute('aria-current')) item.anchor.setAttribute('aria-current','location');
      } else if (item.anchor.hasAttribute('aria-current')) item.anchor.removeAttribute('aria-current');
    }
  }
  const percent = document.createElement('small');
  percent.className = 'as-scroll-percent';
  percent.setAttribute('aria-hidden', 'true');
  island.insertBefore(percent, trigger);
  const beam = document.createElement('div');
  beam.className = 'as-trace';
  beam.setAttribute('aria-hidden', 'true');
  document.body.append(beam);
  const header = document.querySelector('.main-header,.topbar,.as-search-header,.novel-top,.masthead');
  let lastY = scrollY;
  let floating = false;
  let scheduled = false;
  let lastProgress = -1;
  let collapseTimer;
  const hoverCapable = matchMedia('(hover:hover) and (pointer:fine)');
  function queueCollapse() {
    clearTimeout(collapseTimer);
    if (!floating || compact.matches) return;
    collapseTimer = setTimeout(() => {
      if (island.querySelector(':focus-visible') || (hoverCapable.matches && island.matches(':hover'))) return;
      floating = false;
      island.style.removeProperty('top');
      bar.classList.remove('is-floating');
      label.textContent = original;
    }, 3000);
  }
  island.addEventListener('pointerleave', queueCollapse);
  island.addEventListener('focusout', queueCollapse);
  function updatePosition() {
    scheduled = false;
    const y = Math.max(0, scrollY);
    const travel = document.documentElement.scrollHeight - innerHeight;
    const locked = wall && !wall.hidden;
    const active = !locked && travel > 1 && bar.getClientRects().length > 0;
    const progress = active ? Math.min(1, y / travel) : 0;
    const headerBottom = header && ['sticky', 'fixed'].includes(getComputedStyle(header).position)
      ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    const barBounds = bar.getBoundingClientRect();
    const away = active && (compact.matches ? barBounds.top < headerBottom : barBounds.bottom < headerBottom - 48);
    const focused = island.querySelector(':focus-visible');
    if (compact.matches) floating = away;
    else if (!away || (!focused && y > lastY + 5)) floating = false;
    else if (focused || y < lastY - 5) floating = true;
    if (Math.abs(y - lastY) > 5 || !away) lastY = y;
    trackTopic(headerBottom + Math.min(160, innerHeight * .25));
    if (floating) {
      const top = compact.matches ? 'max(' + Math.ceil(headerBottom + 5) + 'px, env(safe-area-inset-top, 0px))' : Math.ceil(headerBottom + 8) + 'px';
      if (island.style.top !== top) island.style.top = top;
    } else {
      island.style.removeProperty('top');
    }
    bar.classList.toggle('is-floating', floating);
    queueCollapse();
    if (beam.hidden === active) beam.hidden = !active;
    if (progress !== lastProgress) {
      beam.style.setProperty('--trace', progress);
      percent.style.setProperty('--read', (progress * 100).toFixed(2) + '%');
      const value = Math.floor(progress * 100) + '%';
      if (percent.textContent !== value) percent.textContent = value;
      lastProgress = progress;
    }
  }
  function schedulePosition() {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(updatePosition);
    }
  }
  addEventListener('scroll', schedulePosition, { passive: true });
  addEventListener('resize', schedulePosition);
  compact.addEventListener('change', schedulePosition);
  addEventListener('pageshow', schedulePosition);
  trigger.addEventListener('focus', schedulePosition);
  trigger.addEventListener('blur', schedulePosition);
  if ('ResizeObserver' in window) {
    const layout = new ResizeObserver(schedulePosition);
    layout.observe(document.body);
    layout.observe(bar);
    if (header) layout.observe(header);
  }
  if (main) {
    collectTopics();
    new MutationObserver(collectTopics).observe(main,{childList:true});
  }
  updatePosition();

  // One delegated listener for asynchronously rendered catalog cards.
  const motion = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  const allowed = () => motion.matches && !document.documentElement.hasAttribute('data-as-lite');
  // Update a single reflection inside the capsule, only for a fine pointer.
  let lightFrame = 0;
  let lightX = 0;
  function clearReflection() {
    cancelAnimationFrame(lightFrame);
    lightFrame = 0;
    island.style.removeProperty('--glass-light');
  }
  island.addEventListener('pointermove', event => {
    if (!allowed() || event.pointerType !== 'mouse') return;
    lightX = event.clientX;
    if (lightFrame) return;
    lightFrame = requestAnimationFrame(() => {
      lightFrame = 0;
      const bounds = island.getBoundingClientRect();
      if (!bounds.width) return;
      const pct = (lightX - bounds.left) * 100 / bounds.width;
      island.style.setProperty('--glass-light', Math.min(96, Math.max(4, pct)).toFixed(1) + '%');
    });
  }, { passive:true });
  island.addEventListener('pointerleave', clearReflection);
  island.addEventListener('pointercancel', clearReflection);
  motion.addEventListener('change', clearReflection);
  const cards = '.case-card,.home-daily-card,.archive-literary-card,.novel-card,.as-result-card,.entries .entry,.timeline .case,.book-card,.comment-card,.season-campaign-card';
  let frame = 0;
  function illuminate(event) {
    if (frame || event.pointerType === 'touch') return;
    const card = event.target.closest(cards);
    if (!card) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--spot-x', (event.clientX - rect.left) + 'px');
      card.style.setProperty('--spot-y', (event.clientY - rect.top) + 'px');
    });
  }
  function syncMotion() {
    if (allowed()) document.addEventListener('pointermove', illuminate, { passive: true });
    else document.removeEventListener('pointermove', illuminate);
  }
  document.addEventListener('as:display', () => {
    clearReflection();
    cancelAnimationFrame(frame);
    frame = 0;
    syncMotion();
  });
  syncMotion();
  motion.addEventListener('change', syncMotion);
})();
