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

  // One delegated listener for asynchronously rendered catalog cards.
  const motion = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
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
