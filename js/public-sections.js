(() => {
  'use strict';
  const bar = document.querySelector('[data-as-catalog]');
  const dialog = document.querySelector('#as-sections');
  if (!bar || !dialog || typeof dialog.showModal !== 'function') return;
  const trigger = bar.querySelector('button');
  const input = dialog.querySelector('input');
  const links = [...dialog.querySelectorAll('a')];
  const empty = dialog.querySelector('[role=status]');
  const normalize = s => s.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function filter() {
    const query = normalize(input.value);
    for (const link of links) link.hidden = !normalize(link.textContent).includes(query);
    empty.hidden = links.some(link => !link.hidden);
  }
  function openSections() {
    input.value = '';
    filter();
    dialog.showModal();
    input.focus();
  }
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
  trigger.addEventListener('click', openSections);
  input.addEventListener('input', filter);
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

  // Reuse the section picker. Only float it when the visitor scrolls back up.
  const island = bar.querySelector(':scope > div');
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
    if (!floating) return;
    collapseTimer = setTimeout(() => {
      if (trigger.matches(':focus-visible') || (hoverCapable.matches && island.matches(':hover'))) return;
      floating = false;
      island.style.removeProperty('top');
      bar.classList.remove('is-floating');
    }, 3000);
  }
  island.addEventListener('pointerleave', queueCollapse);
  trigger.addEventListener('blur', queueCollapse);
  function updatePosition() {
    scheduled = false;
    const y = Math.max(0, scrollY);
    const travel = document.documentElement.scrollHeight - innerHeight;
    const locked = wall && !wall.hidden;
    const active = !locked && travel > 1 && bar.getClientRects().length > 0;
    const progress = active ? Math.min(1, y / travel) : 0;
    const headerBottom = header && ['sticky', 'fixed'].includes(getComputedStyle(header).position)
      ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    const away = active && bar.getBoundingClientRect().bottom < headerBottom - 48;
    const focused = trigger.matches(':focus-visible');
    if (!away || (!focused && y > lastY + 5)) floating = false;
    else if (focused || y < lastY - 5) floating = true;
    if (Math.abs(y - lastY) > 5 || !away) lastY = y;
    if (floating) {
      const top = Math.ceil(headerBottom + 8) + 'px';
      if (island.style.top !== top) island.style.top = top;
    } else {
      island.style.removeProperty('top');
    }
    bar.classList.toggle('is-floating', floating);
    queueCollapse();
    beam.hidden = !active;
    if (progress !== lastProgress) {
      beam.style.setProperty('--trace', progress);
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
  addEventListener('pageshow', schedulePosition);
  trigger.addEventListener('focus', schedulePosition);
  trigger.addEventListener('blur', schedulePosition);
  if ('ResizeObserver' in window) {
    const layout = new ResizeObserver(schedulePosition);
    layout.observe(document.body);
    layout.observe(bar);
    if (header) layout.observe(header);
  }
  updatePosition();

  // One delegated listener for asynchronously rendered catalog cards.
  const motion = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  // Update a single reflection inside the capsule, only for a fine pointer.
  let lightFrame = 0;
  let lightX = 0;
  function clearReflection() {
    cancelAnimationFrame(lightFrame);
    lightFrame = 0;
    island.style.removeProperty('--glass-light');
  }
  island.addEventListener('pointermove', event => {
    if (!motion.matches || event.pointerType !== 'mouse') return;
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
    if (motion.matches) document.addEventListener('pointermove', illuminate, { passive: true });
    else document.removeEventListener('pointermove', illuminate);
  }
  syncMotion();
  motion.addEventListener('change', syncMotion);
})();
