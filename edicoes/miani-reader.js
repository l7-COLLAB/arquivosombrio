"use strict";
(() => {
  const defaults = {theme:"archive", font:"Georgia", size:1.16, spacing:"comfortable"};
  const prefKey = "miani-reader-v1";
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch {} };
  const save = (key,value) => { try { localStorage.setItem(key,JSON.stringify(value)); } catch {} };
  function init(reader) {
    const el = id => reader.querySelector("#"+id);
    const prose = el("prose");
    function applySettings() {
      const prefs = Object.fromEntries(Object.keys(defaults).map(k => [k,el(k).value]));
      reader.dataset.theme = prefs.theme;
      prose.style.fontFamily = prefs.font + ", serif";
      prose.style.fontSize = prefs.size + "rem";
      prose.style.lineHeight = {compact:1.4,comfortable:1.75,wide:2.1}[prefs.spacing];
      save(prefKey,prefs);
    }
    function settings(values = read(prefKey)||read("as-novel-reader-v1")) {
      for (const k of Object.keys(defaults)) {
        el(k).value = values?.[k] || defaults[k];
        if (!el(k).value) el(k).value = defaults[k];
        el(k).oninput = applySettings;
      }
      applySettings();
    }
    el("reset").onclick = () => settings(defaults);
    el("focus-mode").onclick = e => {
      if (!reader.classList.contains("focus")) reader.querySelector("details").open=false;
      const focused=reader.classList.toggle("focus");
      e.target.textContent=focused ? "Sair do foco" : "Modo foco";
      e.target.setAttribute("aria-pressed",String(focused));
    };
    return {settings};
  }
  window.MianiReader = {init,read,save};
})();
