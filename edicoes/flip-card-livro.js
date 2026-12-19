/* Componente progressivo: navegação e preços continuam acessíveis sem JS. */
document.querySelectorAll('[data-flip-card]').forEach(card => {
  const front = card.querySelector('[data-flip-front]');
  const back = card.querySelector('[data-flip-back]');
  const open = card.querySelector('[data-flip-open]');
  const close = card.querySelector('[data-flip-close]');
  if (!front || !back || !open || !close) return;

  let flipped = false;
  let keyboard = false;
  const setFlipped = (next, focus = false) => {
    if (next === flipped && card.classList.contains('is-ready')) return;
    flipped = next;
    card.classList.toggle('is-flipped', next);
    front.inert = next;
    back.inert = !next;
    front.setAttribute('aria-hidden', String(next));
    back.setAttribute('aria-hidden', String(!next));
    open.setAttribute('aria-expanded', String(next));
    if (focus) (next ? close : open).focus({preventScroll: true});
  };

  open.hidden = false;
  close.hidden = false;
  setFlipped(false);
  card.classList.add('is-ready');

  card.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse' && !open.matches(':focus-visible')) {
      keyboard = false;
      setFlipped(true);
    }
  });
  card.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !keyboard) {
      const restore = back.contains(document.activeElement);
      setFlipped(false, restore);
    }
  });
  open.addEventListener('click', event => {
    keyboard = event.detail === 0;
    setFlipped(true, keyboard);
  });
  close.addEventListener('click', event => {
    keyboard = false;
    setFlipped(false, event.detail === 0 || back.contains(document.activeElement));
  });
  card.addEventListener('keydown', event => {
    if (event.key === 'Escape' && flipped) {
      event.preventDefault();
      keyboard = false;
      setFlipped(false, true);
    }
  });
  card.addEventListener('focusout', event => {
    if (keyboard && !card.contains(event.relatedTarget)) {
      keyboard = false;
      setFlipped(false);
    }
  });
});
