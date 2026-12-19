/* A single delegated tooltip for static and dynamically rendered controls. */
(function () {
  'use strict';
  if (!document.body || document.getElementById('as-global-tooltip') ||
      !window.Element || !Element.prototype.closest) return;

  var id = 'as-global-tooltip';
  var selector = 'button, input[type="button"], input[type="submit"], input[type="reset"], input[type="image"], summary, [role="button"], [role="tab"], a[href], [data-tooltip]';
  var buttonClass = /(?:^|[-_\s])(?:btn|button|cta|action|icon|toggle|exit|share|back)(?:$|[-_\s])/i;
  var tip = document.createElement('div');
  tip.id = id;
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  var topLayer = typeof tip.showPopover === 'function';
  if (topLayer) tip.setAttribute('popover', 'manual');
  document.body.appendChild(tip);

  var target = null, pending = null, showTimer = 0, hideTimer = 0, fadeTimer = 0;
  var savedTitle = null, addedName = false, lastTouch = 0, keyboard = false, source = '';
  var pointer = 'PointerEvent' in window;
  function clean(value) { return String(value || '').replace(/\s+/g, ' ').trim(); }
  function visibleText(el) {
    var clone = el.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll('[aria-hidden="true"],[hidden],svg,script,style'), function (node) {
      node.parentNode.removeChild(node);
    });
    return clean(clone.textContent);
  }
  function buttonFrom(node) {
    var el = node && node.nodeType === 1 && node.closest(selector);
    if (!el || el === tip || el.closest('[data-tooltip="off"],[inert],[hidden]') ||
        el.disabled || el.getAttribute('aria-disabled') === 'true') return null;
    if (el.tagName === 'A' && !el.hasAttribute('role') && !el.hasAttribute('data-tooltip') &&
        !el.hasAttribute('aria-label') && !el.hasAttribute('title') &&
        !buttonClass.test(el.getAttribute('class') || '') && !el.querySelector('svg, i')) return null;
    return el;
  }
  function label(el) {
    var explicit = clean(el.getAttribute('data-tooltip'));
    if (explicit) return explicit;
    var labelled = clean(el.getAttribute('aria-labelledby')).split(/\s+/).map(function (key) {
      var ref = key && document.getElementById(key);
      return ref ? clean(ref.textContent) : '';
    }).join(' ').trim();
    var text = labelled || clean(el.getAttribute('aria-label')) ||
      clean(el.getAttribute('title')) ||
      (el.tagName === 'INPUT' ? clean(el.getAttribute('alt') || el.value) : visibleText(el));
    if (!text) {
      var image = el.querySelector('img[alt], svg title');
      if (image) text = clean(image.getAttribute('alt') || image.textContent);
    }
    if (!text && el.tagName === 'INPUT') {
      if (el.type === 'submit') text = 'Enviar';
      if (el.type === 'reset') text = 'Restaurar';
    }
    var glyphs = {'×':'Fechar','✕':'Fechar','✖':'Fechar','+':'Adicionar','←':'Voltar','→':'Avançar','↑':'Mover para cima','↓':'Mover para baixo','⋯':'Mais opções','…':'Mais opções','☰':'Abrir menu'};
    var translated = {'zoom in':'Ampliar mapa','zoom out':'Reduzir mapa','close':'Fechar','settings':'Configurações','search':'Pesquisar','previous':'Anterior','next':'Próximo','play':'Reproduzir','pause':'Pausar','fullscreen':'Tela cheia','exit fullscreen':'Sair da tela cheia'};
    return glyphs[text] || translated[text.toLowerCase()] || text;
  }
  function clearPending() {
    clearTimeout(showTimer); pending = null;
  }
  function position() {
    if (!target || !target.isConnected || !target.getClientRects().length) { dismiss(true); return; }
    var r = target.getBoundingClientRect();
    var viewport = window.visualViewport;
    var left = viewport ? viewport.offsetLeft : 0;
    var top = viewport ? viewport.offsetTop : 0;
    var width = viewport ? viewport.width : document.documentElement.clientWidth;
    var height = viewport ? viewport.height : document.documentElement.clientHeight;
    if (r.bottom <= top || r.top >= top + height || r.right <= left || r.left >= left + width) { dismiss(true); return; }
    tip.style.maxWidth = Math.max(1, Math.min(260, width - 16)) + 'px';
    var w = tip.offsetWidth, h = tip.offsetHeight, gap = 7, edge = 8;
    var x = Math.max(left + edge, Math.min(r.left + r.width / 2 - w / 2, left + width - w - edge));
    var y = r.top - h - gap;
    if (y < top + edge) y = r.bottom + gap;
    y = Math.max(top + edge, Math.min(y, top + height - h - edge));
    tip.style.left = Math.round(x) + 'px';
    tip.style.top = Math.round(y) + 'px';
  }
  function conceal() {
    if (topLayer && tip.matches(':popover-open')) tip.hidePopover();
    tip.hidden = true;
  }
  function dismiss(immediate) {
    clearPending(); clearTimeout(hideTimer); clearTimeout(fadeTimer);
    if (target) {
      var descriptions = clean(target.getAttribute('aria-describedby')).split(/\s+/).filter(function (item) { return item && item !== id; });
      if (descriptions.length) target.setAttribute('aria-describedby', descriptions.join(' '));
      else target.removeAttribute('aria-describedby');
      // Restore the existing native hint, unless application code updated it.
      if (savedTitle !== null && !target.hasAttribute('title')) target.setAttribute('title', savedTitle);
      if (addedName && target.getAttribute('aria-label') === tip.textContent) target.removeAttribute('aria-label');
    }
    target = null; savedTitle = null; addedName = false; source = '';
    tip.removeAttribute('data-visible');
    if (immediate) conceal();
    else fadeTimer = setTimeout(conceal, 130);
  }
  function show(el, via) {
    if (!el.isConnected || !el.getClientRects().length) return;
    var text = label(el);
    if (!text) return;
    dismiss(true);
    target = el; source = via;
    savedTitle = el.getAttribute('title');
    if (savedTitle !== null) {
      // Preserve the accessible name of title-only icon controls.
      if (!el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby') &&
          !visibleText(el) && !el.value && !el.querySelector('img[alt],svg title')) {
        el.setAttribute('aria-label', text); addedName = true;
      }
      el.removeAttribute('title');
    }
    tip.textContent = text;
    var descriptions = clean(el.getAttribute('aria-describedby'));
    el.setAttribute('aria-describedby', (descriptions + ' ' + id).trim());
    tip.hidden = false;
    if (topLayer) {
      try { tip.showPopover(); }
      catch (_) { tip.removeAttribute('popover'); topLayer = false; }
    }
    position();
    if (target) {
      // Force initial style calculation so the opacity transition works.
      tip.getBoundingClientRect();
      tip.setAttribute('data-visible', 'true');
    }
  }
  function schedule(el, via) {
    clearTimeout(hideTimer);
    if (target === el) return;
    dismiss(true);
    pending = el;
    showTimer = setTimeout(function () {
      pending = null; show(el, via);
    }, via === 'keyboard' ? 0 : 280);
  }
  function leave(evt) {
    var el = buttonFrom(evt.target);
    if (!el || (evt.relatedTarget && el.contains(evt.relatedTarget))) return;
    if (pending === el) clearPending();
    if (target === el && source !== 'keyboard') {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(function () { dismiss(false); }, 140);
    }
  }
  document.addEventListener(pointer ? 'pointerover' : 'mouseover', function (evt) {
    if ((evt.pointerType && evt.pointerType !== 'mouse') || Date.now() - lastTouch < 900) return;
    var el = buttonFrom(evt.target);
    if (el && !(evt.relatedTarget && el.contains(evt.relatedTarget))) schedule(el, 'pointer');
  }, true);
  document.addEventListener(pointer ? 'pointerout' : 'mouseout', leave, true);
  tip.addEventListener(pointer ? 'pointerenter' : 'mouseenter', function () { clearTimeout(hideTimer); });
  tip.addEventListener(pointer ? 'pointerleave' : 'mouseleave', function (evt) {
    if (target && source !== 'keyboard' && !(evt.relatedTarget && target.contains(evt.relatedTarget))) dismiss(false);
  });
  document.addEventListener('keydown', function (evt) {
    keyboard = true;
    if (evt.key === 'Escape') dismiss(true);
  }, true);
  document.addEventListener('focusin', function (evt) {
    var el = buttonFrom(evt.target);
    if (!el) return;
    var focusVisible = keyboard;
    try { focusVisible = el.matches(':focus-visible'); } catch (_) {}
    if (focusVisible && Date.now() - lastTouch >= 900) schedule(el, 'keyboard');
  });
  document.addEventListener('focusout', function (evt) {
    if (evt.target === target || evt.target === pending) dismiss(true);
  });
  document.addEventListener(pointer ? 'pointerdown' : 'mousedown', function (evt) {
    keyboard = false;
    if (evt.pointerType === 'touch') lastTouch = Date.now();
    dismiss(true);
  }, true);
  document.addEventListener('touchstart', function () {
    lastTouch = Date.now(); keyboard = false; dismiss(true);
  }, {capture:true,passive:true});
  document.addEventListener('scroll', function () { if (target || pending) dismiss(true); }, true);
  window.addEventListener('resize', function () { if (target) position(); });
  window.addEventListener('blur', function () { dismiss(true); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { if (target) position(); });
  // Close hints if a dynamic editor removes the active button.
  if (window.MutationObserver) {
    new MutationObserver(function () {
      if ((target && !target.isConnected) || (pending && !pending.isConnected)) dismiss(true);
    }).observe(document.body, {childList:true,subtree:true});
  }
})();
