(() => {
  'use strict';
  const main = document.querySelector('main');
  if (!main || !document.querySelector('[data-as-catalog]')) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const counters = '#atlas-main .stats strong,#atlas-count,#contador-casos,#forensic-results-status,.as-discovery-count,#as-results-count';
  const states = '.loading-state,.home-preview-loading,.archive-no-results,.arquivo-empty-state,.empty-state,.archive-literary-empty,#novel-grid .empty,#as-search-message';
  const animations = new WeakMap();
  // Keep the real value in the live region. Only the visual overlay counts up.
  function count(node) {
    const raw = node.textContent.trim();
    const match = raw.match(/^(\d+)\b/);
    const previous = animations.get(node);
    if (previous?.raw === raw) return;
    if (previous) cancelAnimationFrame(previous.frame);
    node.removeAttribute('data-as-value');
    const record = {raw, frame:0};
    animations.set(node,record);
    if (!match || (reduced.matches || document.documentElement.hasAttribute('data-as-lite')) || !node.getClientRects().length) return;
    const target = Number(match[1]);
    const from = Number(previous?.raw.match(/^\d+/)?.[0] || 0);
    if (from === target) return;
    const start = performance.now();
    function step(now) {
      const t = Math.max(0,(now-start)/380);
      if (!node.isConnected || t>=1 || (reduced.matches || document.documentElement.hasAttribute('data-as-lite'))) {
        node.removeAttribute('data-as-value');
        return;
      }
      const value = Math.round(target + (from-target)*(1-t)**3);
      node.dataset.asValue = value + raw.slice(match[1].length);
      record.frame = requestAnimationFrame(step);
    }
    record.frame = requestAnimationFrame(step);
  }
  function decorate(node) {
    if (node.matches(counters)) return count(node);
    const text = node.textContent.trim();
    if (/^(consultando|carregando|abrindo|preparando|buscando)/i.test(text)) {
      node.dataset.asState = 'loading';
    } else if (/\b(nenhum[a]?|acervo vazio|sem resultados)\b/i.test(text)) {
      node.dataset.asState = 'empty';
    } else delete node.dataset.asState;
  }
  const selector = states + ',' + counters;
  function scan(root) {
    if (root.nodeType !== 1) return;
    if (root.matches(selector)) decorate(root);
    root.querySelectorAll(selector).forEach(decorate);
  }
  scan(main);
  new MutationObserver(records => {
    for (const record of records) {
      const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      const state = target?.closest(selector);
      if (state) decorate(state);
      for (const child of record.addedNodes) scan(child);
    }
  }).observe(main,{subtree:true,childList:true,characterData:true});

  const toast = document.createElement('div');
  toast.className = 'as-feedback-toast';
  toast.setAttribute('role','status');
  toast.setAttribute('aria-atomic','true');
  document.body.append(toast);
  let timer;
  function confirmReset() {
    clearTimeout(timer);
    const header = document.querySelector('.main-header,.topbar,.as-search-header');
    const edge = header && ['sticky','fixed'].includes(getComputedStyle(header).position)
      ? Math.max(0,header.getBoundingClientRect().bottom) : 0;
    toast.style.setProperty('--header-edge', Math.ceil(edge) + 'px');
    const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('viewBox','0 0 24 24');
    icon.setAttribute('aria-hidden','true');
    icon.innerHTML = '<path d="M4 12l5 5L20 6"/>';
    toast.replaceChildren(icon,'Filtros limpos');
    timer = setTimeout(() => toast.replaceChildren(), 2800);
  }
  // Confirm a real change after the catalog's own click handler has run.
  const defaults = {
    'resetar-filtros': {'busca-casos':'','filtro-status':'','filtro-crime':'','filtro-autor':'','filtro-pais':'','filtro-acompanhamento':'','ordenar-casos':'padrao'},
    'atlas-clear': {'atlas-search':'','atlas-country':'','atlas-type':'','atlas-period':'','atlas-region':'','atlas-city':'','atlas-neighborhood':''},
    'forensic-clear': {'forensic-search':'','forensic-type':'todos','forensic-order':'recentes'},
    literary: {'literary-search':'','.as-discovery-literary select':''}
  };
  main.addEventListener('click', event => {
    const reset = event.target.closest('#atlas-clear,#resetar-filtros,#forensic-clear,.as-discovery-clear');
    if (!reset) return;
    const controls = Object.entries(defaults[reset.id] || defaults.literary);
    const active = () => controls.some(([key,value]) => {
      const field = key.startsWith('.') ? main.querySelector(key) : document.getElementById(key);
      return field && field.value !== value;
    }) || (reset.id === 'atlas-clear' && document.getElementById('atlas-viewport')?.checked)
      || (reset.id === 'resetar-filtros' && main.querySelector('.filter-chip.active:not([data-filtro="todos"])'));
    if (active()) requestAnimationFrame(() => { if (!active()) confirmReset(); });
  }, true);
})();
