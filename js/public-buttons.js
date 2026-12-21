(() => {
  'use strict';
  if (!document.querySelector('[data-as-catalog]')) return;
  const motion = matchMedia('screen and (prefers-reduced-motion:no-preference) and (forced-colors:none)');
  const allowed = () => motion.matches && !document.documentElement.hasAttribute('data-as-lite');
  const mouse = matchMedia('(hover:hover) and (pointer:fine)');
  const ripple = '.as-section-bar button,button.filter-chip,.quick-filters button,.updates-tools button,.season-filter button,.as-search-filters button';
  const magnet = '.gabinete-action,.miani-collage .buy-link,#atlas-main .primary-action';
  const blocked = ':disabled,[aria-disabled=true],[aria-busy=true],[inert]';
  function wave(event) {
    if (!allowed() || (event.type === 'click' ? event.detail !== 0 : !event.isPrimary || event.button !== 0)) return;
    const button = event.target.closest(ripple);
    if (!button || button.closest(blocked)) return;
    const rect = button.getBoundingClientRect();
    const keyboard = event.type === 'click';
    const x = keyboard ? rect.width / 2 : event.clientX - rect.left;
    const y = keyboard ? rect.height / 2 : event.clientY - rect.top;
    const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y));
    button.querySelector(':scope > .as-ripple-clip')?.remove();
    const clip = document.createElement('b');
    clip.className = 'as-ripple-clip';
    clip.setAttribute('aria-hidden','true');
    clip.style.setProperty('--wave-size', 2 * radius + 'px');
    clip.style.setProperty('--wave-x', x + 'px');
    clip.style.setProperty('--wave-y', y + 'px');
    button.append(clip);
    setTimeout(() => clip.remove(), 520);
  }
  document.addEventListener('pointerdown', wave, { passive:true });
  document.addEventListener('click', wave, { passive:true });

  let current = null;
  let frame = 0;
  let x, y;
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!current) return;
    current.style.removeProperty('--as-mx');
    current.style.removeProperty('--as-my');
    current = null;
  }
  function move(event) {
    const button = event.target.closest(magnet);
    if (!button || event.pointerType !== 'mouse' || event.buttons || button.closest(blocked)) return reset();
    if (button !== current) {
      reset();
      current = button;
    }
    x = event.clientX;
    y = event.clientY;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const rect = current.getBoundingClientRect();
      const dx = x - rect.left - rect.width / 2;
      const dy = y - rect.top - rect.height / 2;
      current.style.setProperty('--as-mx', Math.max(-4, Math.min(4, dx * .055)) + 'px');
      current.style.setProperty('--as-my', Math.max(-2, Math.min(2, dy * .09)) + 'px');
    });
  }
  function sync() {
    reset();
    if (allowed() && mouse.matches) document.addEventListener('pointermove', move, { passive:true });
    else document.removeEventListener('pointermove', move);
  }
  document.addEventListener('pointerout', event => {
    if (current && !current.contains(event.relatedTarget)) reset();
  });
  window.addEventListener('blur', reset);
  document.addEventListener('keydown', reset);
  document.addEventListener('as:display', sync);
  motion.addEventListener('change', sync);
  mouse.addEventListener('change', sync);
  sync();
})();
