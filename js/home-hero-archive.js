"use strict";
// Usa exclusivamente o snapshot público já gerado pelo deploy, sem nova consulta.
(() => {
  const bg = document.querySelector(".home-page #inicio .hero-archive-bg");
  const toggle = document.querySelector(".home-page #inicio .hero-archive-toggle");
  if (!bg || !toggle) return;

  function start() {
    if (navigator.connection?.saveData || matchMedia('(prefers-reduced-data:reduce)').matches) return;
    if (document.documentElement.matches('[data-as-lite],[data-as-contrast]')) {
      document.addEventListener('as:display', start, {once:true});
      return;
    }
    const catalog = window.ArquivoListagens;
    if (!catalog) return;
    const seen = new Set();
    const urls = [];
    const tables = [["Casos","imagem"],["casos_diarios","imagem_capa"],["pericias","imagem"]];
    const groups = tables.map(([table,field]) => catalog.read(table).filter(row =>
      row.status_publicacao === "publicado" && catalog.published(row)
    ).map(row => row.__thumb || (/\.webp(?:[?#]|$)/i.test(row[field]) ? row[field] : null)));
    const max = Math.max(0, ...groups.map(group => group.length));
    for (let i = 0; i < max && urls.length < 12; i++) {
      for (const group of groups) {
        const raw = group[i];
        if (typeof raw !== "string" || !raw.trim() || urls.length >= 12) continue;
        try {
          const u = new URL(raw, document.baseURI);
          if (u.protocol !== "https:" && !(u.origin === location.origin && u.protocol === "http:")) continue;
          if (u.username || u.password || /placeholder|imagem-compartilhamento|default[-_]?(cover|image)|sem[-_]?capa/i.test(u.pathname)) continue;
          if (seen.has(u.href)) continue;
          seen.add(u.href);
          urls.push(u.href);
        } catch (_) { /* URL inválida: ignora. */ }
      }
    }
    if (urls.length < 4) return;

    // Duas fileiras, cada uma com duas cópias idênticas para uma emenda contínua.
    const rows = [[], []];
    urls.forEach((url, i) => rows[i % 2].push(url));
    const images = [];
    for (const rowUrls of rows) {
      const row = document.createElement("div");
      row.className = "hero-archive-row";
      const track = document.createElement("div");
      track.className = "hero-archive-track";
      for (let copy = 0; copy < 2; copy++) {
        const group = document.createElement("div");
        group.className = "hero-archive-group";
        for (let i = 0; i < 6; i++) {
          const image = document.createElement("img");
          image.alt = "";
          image.decoding = "async";
          image.setAttribute("fetchpriority", "low");
          image.addEventListener("error", () => { image.style.visibility = "hidden"; }, {once:true});
          image.src = rowUrls[i % rowUrls.length];
          if (copy === 0) images.push(image);
          group.append(image);
        }
        track.append(group);
      }
      row.append(track);
      bg.append(row);
    }

    const reduced = matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-data: reduce), (max-width: 480px)");
    const lowPower = Boolean(navigator.connection?.saveData ||
      (navigator.deviceMemory && navigator.deviceMemory <= 2) ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2));
    let visible = true;
    let paused = false;
    let ready = false;
    const sync = () => {
      const allowed = !reduced.matches && !lowPower &&
        !document.documentElement.matches('[data-as-lite],[data-as-contrast]');
      bg.dataset.motion = ready && allowed && visible && !paused && !document.hidden ? "on" : "off";
      toggle.hidden = !ready || !allowed;
      toggle.setAttribute("aria-label", paused ? "Retomar animação do fundo" : "Pausar animação do fundo");
      toggle.title = paused ? "Retomar animação" : "Pausar animação";
      toggle.setAttribute("aria-pressed", String(paused));
    };
    toggle.addEventListener("click", () => { paused = !paused; sync(); });
    reduced.addEventListener?.("change", sync);
    document.addEventListener("visibilitychange", sync);
    document.addEventListener("as:display", sync);
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting; sync();
      });
      observer.observe(bg.closest(".hero-section"));
    }
    // Sem imagem válida, conserva o fundo original. Nenhum bloqueio do conteúdo.
    let loaded = 0;
    const reveal = () => {
      if (++loaded < 2 || ready) return;
      ready = true;
      bg.dataset.ready = "";
      sync();
    };
    images.forEach(image => {
      if (image.complete && image.naturalWidth > 0) reveal();
      else image.addEventListener("load", reveal, {once:true});
    });
    sync();
  }

  // O índice público é inserido no head pelo processo de publicação.
  const schedule = () => window.requestIdleCallback
    ? requestIdleCallback(start, {timeout:1200}) : setTimeout(start, 100);
  if (!window.ArquivoListagens && document.readyState !== "complete") document.addEventListener("DOMContentLoaded", schedule, {once:true});
  else schedule();
})();
