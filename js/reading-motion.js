(() => {
  'use strict';
  const body = document.body;
  const main = document.querySelector('main') || body;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const content = 'body.case-reading .case-main-content,#reader-body,.daily-reader,.forensic-detail-content,#literary-detail:not([hidden])';
  const meter = document.createElement('div');
  meter.id = 'as-reading-progress';
  meter.hidden = true;
  meter.setAttribute('role','progressbar');
  meter.setAttribute('aria-label','Progresso de leitura');
  body.append(meter);

  let target, counter, previous, turn, pending;
  const resize = window.ResizeObserver && new ResizeObserver(schedule);
  const pagination = new MutationObserver(schedule);
  function schedule() {
    if (!pending) pending = requestAnimationFrame(update);
  }
  function locate() {
    const next = document.querySelector(content);
    if (target !== next) {
      resize?.disconnect();
      target = next;
      if (target) {
        resize?.observe(target);
        resize?.observe(body);
      }
      previous = null;
    }
    const output = document.querySelector('.reader-page-navigation [data-page-count]');
    if (output !== counter) {
      pagination.disconnect();
      counter = output;
      if (counter) pagination.observe(counter,{childList:true,subtree:true,characterData:true});
    }
    schedule();
  }
  function pageChange(page,total) {
    if (previous?.total === total && previous.page !== page) {
      turn?.cancel();
      const sheet = document.querySelector('.reader-page-window');
      if (!(reduced.matches || document.documentElement.hasAttribute('data-as-lite')) && sheet?.animate) {
        const offset = page > previous.page ? 9 : -9;
        turn = sheet.animate([
          {translate:offset+'px 0',opacity:.78},
          {translate:'0px 0',opacity:1}
        ],{duration:185,easing:'cubic-bezier(.2,.7,.3,1)'});
      }
    }
    previous = {page,total};
  }
  function update() {
    pending = 0;
    const paged = body.classList.contains('case-paginated');
    const numbers = paged && counter?.textContent.match(/(\d+)\s*\/\s*(\d+)/);
    let fraction;
    if (numbers && +numbers[2] > 0) {
      const page = +numbers[1], total = +numbers[2];
      pageChange(page,total);
      fraction = page / total;
    } else {
      if (previous) turn?.cancel();
      previous = null;
      const rect = target?.getBoundingClientRect();
      if (!rect || rect.height <= innerHeight || rect.top >= innerHeight) {
        meter.hidden = true;
        return;
      }
      const toolbar = document.querySelector('.case-reader-toolbar');
      const top = toolbar && ['fixed','sticky'].includes(getComputedStyle(toolbar).position)
        ? Math.max(0,toolbar.getBoundingClientRect().bottom) : 0;
      fraction = (top - rect.top) / (rect.height - innerHeight + top);
    }
    const value = Math.min(1,Math.max(0,fraction));
    meter.style.setProperty('--read-fraction',value.toFixed(4));
    const percent = String(Math.round(value*100));
    if (meter.getAttribute('aria-valuenow') !== percent) meter.setAttribute('aria-valuenow',percent);
    meter.hidden = false;
  }
  // Readers and chapter bodies can arrive after the initial document.
  new MutationObserver(changes => {
    if (changes.some(m => m.type === 'attributes' || [...m.addedNodes,...m.removedNodes].some(n =>
      n.nodeType === 1 && (n.matches(content + ',[data-page-count]') ||
      n.querySelector(content + ',[data-page-count]') || n === target || n.contains(target))))) locate();
  }).observe(main,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  new MutationObserver(locate).observe(body,{attributes:true,attributeFilter:['class']});
  reduced.addEventListener('change',()=>turn?.cancel());
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule);
  addEventListener('pageshow',locate);
  locate();
})();
