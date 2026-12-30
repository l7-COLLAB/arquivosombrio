/* Optional editorial CTR, limited to the public showcase links. */
(() => {
  "use strict";
  const path = location.pathname.replace(/\/$/,"/index.html").split("/").pop();
  if (!["index.html","dossies.html","garimpo.html"].includes(path) || !window.IntersectionObserver || !window.MutationObserver || !crypto.randomUUID) return;
  const endpoint="https://iuhotznurbyujzbyhizf.supabase.co/functions/v1/hook-analytics";
  const consent=()=>{try{return localStorage.getItem("arquivo_analytics_consent_v1")==="yes" && localStorage.getItem("arquivo_hook_analytics_consent_v1")==="yes";}catch(_){return false;}};
  const rules=[
    ["#grid-casos .case-card[data-case-id] .case-card-link","h3","dossies",path==="index.html"?"home_dossies":"dossies"],
    ["#home-daily-feed .home-daily-card","strong","garimpo","home_garimpo"],
    ["#daily-archive-grid .home-daily-card","strong","garimpo","garimpo"],
    ["#hero-editorial-dossie","#hero-editorial-dossie-title","dossies","home_destaque"],
    ["#hero-editorial-garimpo","#hero-editorial-garimpo-title","garimpo","home_destaque"]
  ];
  const selector=rules.map(r=>r[0]).join(",");
  const roots=["#grid-casos","#home-daily-feed","#daily-archive-grid","#hero-editorial-dossie","#hero-editorial-garimpo"];
  let running=false, viewId=null, timer=null, scanTimer=null, sending=false;
  const observed=new Map(), recorded=new Map(), pending=new Map();
  function describe(link){
    const rule=rules.find(r=>link.matches(r[0]));
    if(!rule)return null;
    const title=link.querySelector(rule[1]);
    const hook=title?.textContent.replace(/\s+/g," ").trim();
    if(!hook||hook.length<8||hook.length>120||hook.indexOf(":")<1)return null;
    let url;
    try{url=new URL(link.href,location.href);}catch(_){return null;}
    if(url.origin!==location.origin)return null;
    const base=rule[2]==="dossies"?"caso":"garimpo";
    const slug=url.pathname.match(new RegExp("/arquivo/"+base+"-([0-9]+)\\.html$"));
    const query=url.pathname.endsWith("/"+base+".html")?url.searchParams.get("id"):null;
    const id=rule[2]==="dossies"&&link.closest("[data-case-id]")?.dataset.caseId || slug?.[1] || query;
    if(!id||! /^[1-9][0-9]{0,14}$/.test(id))return null;
    return {title,link,key:JSON.stringify([rule[2],id,rule[3],hook]),record:{view_id:viewId,editoria:rule[2],case_id:id,surface:rule[3],hook,clicked:false}};
  }
  function transmit(batch,finalAttempt){
    const body=JSON.stringify(batch);
    if(finalAttempt&&navigator.sendBeacon){try{if(navigator.sendBeacon(endpoint,new Blob([body],{type:"text/plain;charset=UTF-8"})))return Promise.resolve(true);}catch(_){}}
    return fetch(endpoint,{method:"POST",mode:"cors",headers:{"Content-Type":"text/plain;charset=UTF-8"},body,keepalive:true,credentials:"omit",referrerPolicy:"no-referrer"}).then(r=>r.ok).catch(()=>false);
  }
  function flush(finalAttempt=false){
    clearTimeout(timer);timer=null;
    if(!running||!consent()){pending.clear();return;}
    if(sending&&!finalAttempt){timer=setTimeout(()=>flush(),1500);return;}
    if(!pending.size)return;
    const batch=Array.from(pending.entries()).slice(0,30);
    batch.forEach(([key])=>pending.delete(key));
    if(!finalAttempt)sending=true;
    // A click can send an upgrade while an impression is in flight; the server's OR is monotonic.
    transmit(batch.map(([,record])=>record),finalAttempt).finally(()=>{
      if(!finalAttempt)sending=false;
      if(pending.size&&!timer&&running)timer=setTimeout(()=>flush(),1500);
    });
    if(finalAttempt&&pending.size)flush(true);
  }
  function mark(item,clicked){
    if(!running||!consent()||!item)return;
    const prev=recorded.get(item.key);
    if(prev===true||prev===false&&!clicked)return;
    recorded.set(item.key,clicked);
    pending.set(item.key,{...item.record,clicked});
    if(clicked)flush(true);
    else if(!timer)timer=setTimeout(()=>flush(),1500);
  }
  function cancel(state){if(state.timer){clearTimeout(state.timer);state.timer=null;}}
  function begin(state){
    if(!state.visible||document.hidden||!running||state.timer||recorded.has(state.item.key))return;
    state.timer=setTimeout(()=>{
      state.timer=null;
      if(state.visible&&!document.hidden&&state.item.title.isConnected&&describe(state.item.link)?.key===state.item.key)mark(state.item,false);
    },1000);
  }
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const state=observed.get(entry.target);
      if(!state)continue;
      state.visible=entry.isIntersecting&&entry.intersectionRatio>=0.5;
      if(state.visible)begin(state);else cancel(state);
    }
  },{threshold:[0,0.5,1]});
  function scan(){
    scanTimer=null;
    if(!running)return;
    const current=new Map();
    document.querySelectorAll(selector).forEach(link=>{
      const item=describe(link);
      if(item)current.set(item.title,item);
    });
    for(const [title,state] of observed){
      if(!current.has(title)||current.get(title).key!==state.item.key){cancel(state);observer.unobserve(title);observed.delete(title);}
    }
    for(const [title,item] of current){
      if(!observed.has(title)&&!recorded.has(item.key)){
        const state={item,visible:false,timer:null};
        observed.set(title,state);observer.observe(title);
      }
    }
  }
  const mutation=new MutationObserver(()=>{if(!scanTimer)scanTimer=setTimeout(scan,80);});
  function start(){
    if(running||!consent())return;
    viewId=crypto.randomUUID();running=true;scan();
    roots.forEach(sel=>{const root=document.querySelector(sel);if(root)mutation.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["href","data-case-id"]});});
  }
  function stop(){
    running=false;mutation.disconnect();observer.disconnect();
    clearTimeout(timer);clearTimeout(scanTimer);timer=scanTimer=null;
    observed.forEach(cancel);observed.clear();pending.clear();recorded.clear();
  }
  function preference(){if(consent())start();else stop();}
  function click(e){
    if(!running||!consent()||!e.isTrusted||(e.type==="auxclick"&&e.button!==1)||(e.type==="click"&&e.button!==0))return;
    const link=e.target.closest?.(selector);
    if(link)mark(describe(link),true);
  }
  document.addEventListener("click",click,true);
  document.addEventListener("auxclick",click,true);
  window.addEventListener("arquivo:analytics-preference",preference);
  window.addEventListener("storage",preference);
  window.addEventListener("pagehide",()=>flush(true));
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){observed.forEach(cancel);flush(true);}
    else observed.forEach(begin);
  });
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",preference,{once:true});else preference();
})();
