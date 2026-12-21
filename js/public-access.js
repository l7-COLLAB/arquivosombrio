(() => {
  'use strict';
  const root = document.documentElement;
  const key = 'as-display-v1';
  const defaults = {lite:false, contrast:false};
  const controls = document.querySelectorAll('#as-sections [data-as-display]');
  function load() {
    try { return JSON.parse(localStorage.getItem(key)) || defaults; }
    catch { return defaults; }
  }
  function apply(prefs) {
    for (const name of Object.keys(defaults)) {
      root.toggleAttribute('data-as-'+name, prefs[name] === true);
    }
    for (const button of controls) {
      button.setAttribute('aria-pressed',String(prefs[button.dataset.asDisplay] === true));
    }
    document.dispatchEvent(new Event('as:display'));
  }
  apply(load());
  for (const button of controls) {
    button.addEventListener('click', () => {
      const prefs = {};
      for (const name of Object.keys(defaults)) prefs[name] = root.hasAttribute('data-as-'+name);
      const name = button.dataset.asDisplay;
      prefs[name] = !prefs[name];
      apply(prefs);
      try { localStorage.setItem(key,JSON.stringify(prefs)); } catch { /* Session only. */ }
    });
  }
  addEventListener('storage',event => {
    if (event.key === key || event.key === null) apply(load());
  });
  addEventListener('pageshow',event => { if (event.persisted) apply(load()); });
})();
