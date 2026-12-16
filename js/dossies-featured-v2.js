"use strict";
// Seleção editorial usa a mesma fonte pública da listagem, sem novas consultas.
(() => {
  const section = document.getElementById("dossies-v2-featured");
  const content = document.getElementById("dossies-v2-featured-content");
  const grid = document.getElementById("grid-casos");
  const panel = document.querySelector(".archive-search-panel");
  if (!section || !content || !grid || !panel) return;
  const normalize = v => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
  const date = row => Date.parse(row.published_at || row.publicado_em || row.created_at || "");
  const eligible = row => {
    const publication = row.published_at || row.publicado_em;
    const category = normalize(row.categoria);
    return row.id != null && String(row.titulo || "").trim() &&
      normalize(row.status_publicacao) === "publicado" &&
      (!publication || (Number.isFinite(Date.parse(publication)) && Date.parse(publication) <= Date.now())) &&
      Number.isFinite(date(row)) && date(row) <= Date.now() &&
      !/^pericia(?:$|\s)/.test(category);
  };
  const filtered = () => Boolean(
    document.getElementById("busca-casos")?.value.trim() ||
    (document.querySelector(".filter-chip.active")?.dataset.filtro || "todos") !== "todos" ||
    ["filtro-status","filtro-crime","filtro-autor","filtro-pais","filtro-acompanhamento"].some(id => document.getElementById(id)?.value) ||
    (document.getElementById("ordenar-casos")?.value || "padrao") !== "padrao"
  );
  let currentKey = "";
  function update() {
    if (filtered() || typeof obterTodosCasos !== "function" || typeof obterURLPublicaDossie !== "function") {
      section.hidden = true; return;
    }
    const visibleIds = new Set([...grid.querySelectorAll(".case-card[data-case-id]")].filter(e => !e.hidden).map(e => e.dataset.caseId));
    const row = obterTodosCasos().filter(r => eligible(r) && visibleIds.has(String(r.id)))
      .sort((a,b) => date(b)-date(a) || String(a.id).localeCompare(String(b.id)))[0];
    if (!row) { section.hidden = true; content.replaceChildren(); currentKey = ""; return; }
    let href;
    try {
      href = new URL(obterURLPublicaDossie(row), location.href);
      if (href.origin !== location.origin || !/^https?:$/.test(href.protocol)) throw Error("invalid route");
    } catch (_) { section.hidden = true; return; }
    const key = JSON.stringify([row.id,row.titulo,row.resumo,row.imagem,row.local,row.ano,row.status,row.categoria,href.href]);
    if (currentKey !== key) {
      const make = (tag,cls,value) => { const e = document.createElement(tag); if(cls)e.className=cls; if(value)e.textContent=String(value); return e; };
      const article = make("article","dossies-v2-feature-card");
      const media = make("div","dossies-v2-feature-media");
      let imageUrl;
      try {
        const u = new URL(row.imagem || "imagem-compartilhamento.jpg",location.href);
        if (!u.username && !u.password && (u.protocol==="https:" || (u.origin===location.origin && u.protocol==="http:"))) imageUrl=u.href;
      } catch (_) {}
      if (imageUrl) {
        const img = make("img"); img.alt=""; img.width=800; img.height=500; img.decoding="async";
        img.addEventListener("error",()=>{ img.remove(); media.classList.add("is-missing"); },{once:true});
        img.src=imageUrl; media.append(img);
      } else media.classList.add("is-missing");
      const copy = make("div","dossies-v2-feature-copy");
      copy.append(make("p","dossies-v2-feature-category",row.categoria || "DOSSIÊ"));
      copy.append(make("h2","dossies-v2-feature-title",row.titulo));
      const metadata = [row.local,row.ano,row.status].filter(v=>v!=null && String(v).trim());
      if(metadata.length)copy.append(make("p","dossies-v2-feature-meta",metadata.join(" · ")));
      if(row.resumo)copy.append(make("p","dossies-v2-feature-summary",row.resumo));
      const link=make("a","dossies-v2-feature-link","Consultar dossiê →");link.href=href.href;link.setAttribute("aria-label","Consultar dossiê: "+row.titulo);
      copy.append(link);article.append(media,copy);content.replaceChildren(article);currentKey=key;
    }
    section.hidden=false;
  }
  // O filtro existente recria a grade; observar somente essa grade não cria ciclos.
  const observer = new MutationObserver(update);
  observer.observe(grid,{childList:true,subtree:false});
  panel.addEventListener("input",update);
  panel.addEventListener("change",update);
  panel.addEventListener("click",()=>queueMicrotask(update));
  document.addEventListener("arquivo:casos-carregados",()=>queueMicrotask(update));
  update();
})();
