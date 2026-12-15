"use strict";
(()=>{
 const choice="miani-metrics-v1",tab="miani-tab-v1",body=document.body;
 const read=()=>{try{return localStorage.getItem("arquivo_analytics_consent_v1")==="no"?"blocked":localStorage.getItem(choice)}catch{return "blocked"}};
 function session(){
   if(read()!=="yes")return;
   try{
     let id=sessionStorage.getItem(tab);
     if(!id){id=crypto.randomUUID();sessionStorage.setItem(tab,id)}
     return id;
   }catch{return}
 }
 function visit(){
   const id=session();if(!id)return;
   const preview=body.dataset.page==="preview";
   const sku=preview?(body.dataset.book==="outubro"?"os-dias-de-outubro":"fora-da-planta"):"";
   const key="sb_publishable_bpAZ5EhYLIuVoE4Q97s_-A_XQwwRxUj";
   fetch("https://iuhotznurbyujzbyhizf.supabase.co/rest/v1/rpc/miani_measure",{
     method:"POST",referrerPolicy:"no-referrer",keepalive:true,
     headers:{"Content-Type":"application/json",apikey:key},
     body:JSON.stringify({p_sid:id,p_stage:body.dataset.page,p_sku:sku})
   }).catch(()=>{});
 }
 window.mianiMeasure=async(client,stage,sku)=>{
   try{
     const id=session();if(!id)return;
     await client.rpc("miani_measure",{p_sid:id,p_stage:stage,p_sku:sku});
   }catch{}
 };
 const box=document.createElement("aside");
 box.id="miani-choice";
 box.style.cssText="max-width:58rem;margin:14px auto;padding:0 16px;font:14px/1.55 system-ui;color:#ced2d8;text-align:center";
 function show(expanded=false){
   const state=read();box.replaceChildren();
   if(state==="blocked"){box.hidden=true;return}
   box.hidden=false;
   function button(title,fn){
     const b=document.createElement("button");b.type="button";b.textContent=title;b.onclick=fn;
     b.style.cssText="display:inline-block;background:#111419;color:#f5f5f5;border:1px solid #666d78;cursor:pointer;font:inherit;padding:7px 11px;margin:4px;border-radius:4px";box.append(b)
   }
   if(state&&!expanded){button("Métricas da MIANI · "+(state==="yes"?"permitidas":"recusadas")+" · Alterar",()=>show(true));return}
   box.append("Podemos medir visitas, prévias, compras e progresso de leitura para melhorar a MIANI? É opcional. ");
   const a=document.createElement("a");a.href="./atendimento.html#privacidade";a.style.color="#ffda00";a.textContent="Como usamos os dados";box.append(a,document.createElement("br"));
   for(const v of ["yes","no"])button(v==="yes"?"Permitir métricas":"Recusar",()=>{
     try{localStorage.setItem(choice,v);if(v==="no")sessionStorage.removeItem(tab)}catch{}
     show();if(v==="yes")visit()
   })
 }
 const anchor=document.querySelector(".introduction,.intro");
 if(anchor)anchor.after(box);else body.append(box);
 show();visit();
 window.addEventListener("storage",e=>{if([choice,"arquivo_analytics_consent_v1"].includes(e.key)){if(read()!=="yes")try{sessionStorage.removeItem(tab)}catch{}show()}});
})();