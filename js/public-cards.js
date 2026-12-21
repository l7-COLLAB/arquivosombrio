(() => {
  'use strict';
  const main = document.querySelector('main');
  if (!main || !document.querySelector('[data-as-catalog]')) return;
  const cards = 'article.case-card,a.archive-literary-card,a.home-daily-card,a.novel-card,.miani-collage .collage-cover';
  const images = '.case-card .card-image img,.archive-literary-card-media img,.home-daily-card > img,.novel-card img.novel-cover,.collage-cover img,.flip-livro-cover img';
  const motion = matchMedia('(prefers-reduced-motion:no-preference) and (forced-colors:none)');
  const allowed = () => motion.matches && !document.documentElement.hasAttribute('data-as-lite');
  const pointer = matchMedia('(hover:hover) and (pointer:fine)');
  const seen = new WeakSet();
  const animations = new Set();
  const viewport = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const img = entry.target;
      viewport.unobserve(img);
      if (!allowed() || !img.animate || !img.naturalWidth) continue;
      const anim = img.animate([{clipPath:'inset(0 62% 0 0)',opacity:.55},
        {clipPath:'inset(0 0% 0 0)',opacity:1}], {duration:420,easing:'cubic-bezier(.2,.7,.2,1)'});
      animations.add(anim);
      anim.onfinish = anim.oncancel = () => animations.delete(anim);
    }
  }) : null;
  function reveal(img) {
    if (!viewport || !allowed() || seen.has(img) || !img.complete || !img.naturalWidth) return;
    seen.add(img);
    viewport.observe(img);
  }
  main.addEventListener('load', event => {
    if (event.target.matches?.(images)) reveal(event.target);
  }, true);

  // Use only public text and the destination already present on the original card.
  let preview;
  function expand(card) {
    const original = card.querySelector('a.case-card-link');
    if (!original) return;
    if (!preview) {
      preview = document.createElement('dialog');
      preview.id = 'as-card-preview';
      preview.setAttribute('aria-labelledby','as-card-heading');
      preview.innerHTML = '<button type="button" aria-label="Fechar ficha" autofocus>×</button><div class="as-preview-layout"><figure></figure><div class="as-preview-copy"><small></small><h2 id="as-card-heading"></h2><div class="as-preview-meta"></div><p></p><a></a></div></div>';
      preview.querySelector('button').onclick = () => preview.close();
      document.body.append(preview);
    }
    const read = selector => original.querySelector(selector)?.textContent.trim() || '';
    const source = original.querySelector('img');
    const figure = preview.querySelector('figure');
    figure.replaceChildren();
    figure.hidden = !source;
    if (source) {
      const img = new Image();
      img.alt = source.alt;
      img.onerror = () => { if (img.isConnected) figure.hidden = true; };
      img.src = source.currentSrc || source.src;
      figure.append(img);
    }
    preview.querySelector('small').textContent = [read('.badge.category'),read('.badge.status')].filter(Boolean).join(' · ');
    preview.querySelector('h2').textContent = read('h3');
    preview.querySelector('.as-preview-meta').textContent = [...original.querySelectorAll('.card-meta span')].map(el=>el.textContent.trim()).join(' · ');
    preview.querySelector('p').textContent = read('.card-summary');
    const link = preview.querySelector('a');
    link.href = original.href;
    link.textContent = read('.btn-read-more') || 'Abrir artigo';
    preview.showModal();
    preview.scrollTop = 0;
  }
  function enhance(card) {
    if (card.matches('article.case-card') && typeof HTMLDialogElement !== 'undefined' &&
        card.querySelector('.case-card-link h3') && !card.querySelector('.as-expand')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'as-expand';
      button.setAttribute('aria-haspopup','dialog');
      button.setAttribute('aria-label','Ampliar ficha de ' + card.querySelector('.case-card-link h3').textContent.trim());
      button.textContent = 'Ampliar ficha';
      button.addEventListener('click', () => expand(card));
      card.append(button);
    }
    const media = card.querySelector('.archive-literary-card-media');
    if (media && !media.querySelector('.as-cipher')) {
      const pattern = document.createElement('span');
      pattern.className = 'as-cipher';
      pattern.setAttribute('aria-hidden','true');
      const alphabet = '·:01/×+≡#░';
      pattern.dataset.pattern = Array.from({length:360},(_,i)=>alphabet[(i*13 + Math.floor(i*i/7))%alphabet.length]).join('');
      media.append(pattern);
    }
  }
  function scan(root) {
    if (root.matches(cards)) enhance(root);
    root.querySelectorAll(cards).forEach(enhance);
    if (root.matches(images)) reveal(root);
    root.querySelectorAll(images).forEach(reveal);
  }
  scan(main);
  new MutationObserver(records => {
    for (const change of records) {
      for (const node of change.removedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.tagName === 'IMG') viewport?.unobserve(node);
        node.querySelectorAll('img').forEach(img=>viewport?.unobserve(img));
        if (current && node.contains(current)) reset();
      }
      for (const node of change.addedNodes) if (node.nodeType === 1) scan(node);
    }
  }).observe(main,{childList:true,subtree:true});

  let current = null, frame = 0, x, y;
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!current) return;
    current.classList.remove('as-tilting');
    for (const prop of ['rx','ry','dx','dy','gx','gy']) current.style.removeProperty('--as-'+prop);
    current = null;
  }
  function move(event) {
    const card = event.target.closest(cards);
    if (!card || event.pointerType !== 'mouse' || event.buttons || event.target.closest('button')) {
      if (current) reset();
      return;
    }
    if (current !== card) {
      reset();
      current = card;
    }
    x = event.clientX;
    y = event.clientY;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const r = card.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const ratio = v => Math.max(-1,Math.min(1,v * 2 - 1));
      const u = ratio((x-r.left)/r.width), v = ratio((y-r.top)/r.height);
      const set = (prop,value,unit) => card.style.setProperty('--as-'+prop,value.toFixed(2)+unit);
      set('rx',-v*2,'deg');
      set('ry',u*(r.width>650 ? 1.1 : 3),'deg');
      set('dx',-u*3,'px');
      set('dy',-v*2,'px');
      set('gx',(u+1)*50,'%');
      set('gy',(v+1)*50,'%');
      card.classList.add('as-tilting');
    });
  }
  function sync() {
    reset();
    if (!allowed()) for (const anim of animations) anim.cancel();
    if (allowed() && pointer.matches) main.addEventListener('pointermove',move,{passive:true});
    else main.removeEventListener('pointermove',move);
  }
  main.addEventListener('pointerout',event=>{
    if (current && !current.contains(event.relatedTarget)) reset();
  });
  main.addEventListener('pointercancel',reset);
  window.addEventListener('blur',reset);
  document.addEventListener('keydown',reset);
  document.addEventListener('as:display',sync);
  motion.addEventListener('change',sync);
  pointer.addEventListener('change',sync);
  sync();
})();
