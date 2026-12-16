"use strict";
// Camada de apresentação: não substitui os filtros, a ordenação nem o carregamento atuais.
(() => {
  const panel=document.querySelector(".dossies-v2-search-panel");
  if(!panel)return;
  const byId=id=>document.getElementById(id);
  const advanced=byId("filtros-avancados"), toggle=byId("abrir-filtros-avancados");
  const indicator=byId("filtro-ativo-label"), reset=byId("resetar-filtros");
  if(!advanced||!toggle||!indicator||!reset)return;
  const advancedIds=["filtro-status","filtro-crime","filtro-autor","filtro-pais","filtro-acompanhamento"];
  function sync(){
    // O controle de acompanhamento é criado pelo script legado na inicialização.
    const tracking=byId("filtro-acompanhamento")?.closest(".tracking-filter");
    if(tracking&&tracking.parentElement!==advanced)advanced.append(tracking);
    const chips=[...panel.querySelectorAll(".filter-chip")];
    chips.forEach(ch=>ch.setAttribute("aria-pressed",String(ch.classList.contains("active"))));
    toggle.setAttribute("aria-expanded",String(!advanced.hidden));
    const count=advancedIds.filter(id=>Boolean(byId(id)?.value)).length;
    const active=Boolean(byId("busca-casos")?.value.trim()) || chips.some(ch=>ch.classList.contains("active")&&ch.dataset.filtro!=="todos") || count>0 || (byId("ordenar-casos")?.value||"padrao")!=="padrao";
    const message=active?"RESULTADOS FILTRADOS":"ACERVO COMPLETO";
    if(indicator.textContent.trim()!==message)indicator.textContent=message;
    if(!active&&document.activeElement===reset)byId("busca-casos")?.focus();
    if(advanced.hidden&&advanced.contains(document.activeElement))toggle.focus();
    reset.hidden=!active;
    toggle.dataset.activeCount=count?String(count):"";
    toggle.setAttribute("aria-label",count?"Mais filtros: "+count+" ativos":"Mais filtros");
  }
  panel.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&!advanced.hidden&&(advanced.contains(event.target)||event.target===toggle)){
      event.preventDefault();advanced.hidden=true;toggle.focus();sync();
    }
  });
  panel.addEventListener("input",()=>queueMicrotask(sync));
  panel.addEventListener("change",()=>queueMicrotask(sync));
  panel.addEventListener("click",()=>queueMicrotask(sync));
  document.addEventListener("arquivo:casos-carregados",()=>queueMicrotask(sync));
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",sync,{once:true});
  else sync();
  new MutationObserver(sync).observe(advanced,{attributes:true,attributeFilter:["hidden"]});
})();
