"use strict";
(()=>{
 const $=id=>document.getElementById(id),set=(id,t)=>$(id).textContent=t;
 if(!window.supabase){set("state","Não foi possível iniciar. Recarregue a página.");return}
 const client = window.supabase.createClient(
    "https://iuhotznurbyujzbyhizf.supabase.co",
    "sb_publishable_bpAZ5EhYLIuVoE4Q97s_-A_XQwwRxUj",
    { auth: { storageKey: "arquivo-sombrio-admin-auth-v2" } }
  );
 const names={"os-dias-de-outubro":"Os Dias de Outubro","fora-da-planta":"Fora da Planta","combo-helena-ward":"Combo Helena Ward"};
 const fmt=n=>Number(n).toLocaleString("pt-BR",{maximumFractionDigits:1});
 const rate=(a,b)=>b?fmt(a*100/b)+"%":"—";
 function node(tag,t,cls){const n=document.createElement(tag);n.textContent=t??"";if(cls)n.className=cls;return n}
 function stat(parent,k,v){
   const line=node("div","","stat");line.append(node("dt",k),node("dd",v));parent.append(line)
 }
 function bar(parent,pct){
   const track=node("div","","bar"),fill=node("i");fill.style.width=(pct||0)+"%";track.append(fill);parent.append(track)
 }
 function render(d){
   const s=d.sessions;
   for(const id of ["steps","orders","sample","books"])$(id).replaceChildren();
   set("readers",d.readers);set("week",d.active.week);set("month",d.active.month);set("rate",rate(s.paid,s.total));
   for(const [k,title] of [["total","Sessões medidas"],["starts","Compra iniciada"],["issued","Pix gerado"],["paid","Compra aprovada"]]){
     const item=node("div","","step"),top=node("div","","flex");
     top.append(node("span",title),node("b",s[k]+" · "+rate(s[k],s.total)));
     item.append(top);bar(item,100*s[k]/s.total);$("steps").append(item)
   }
   for(const [k,v] of [["Visitas à vitrine",s.catalog],["Abriram uma amostra",s.preview],["Acessaram a loja",s.store],["Compra na sessão da vitrine",rate(s.converted,s.catalog)],["Compra na sessão da amostra",rate(s.sampleBuyers,s.preview)]])stat($("sample"),k,v);
   const total={issued:0,paid:0,pending:0,closed:0};
   for(const o of [...d.sales,total]){
     const tr=node("tr");
     for(const v of [names[o.sku]||"Total",o.issued,o.paid,o.pending,o.closed,rate(o.paid,o.issued)])tr.append(node("td",v));
     $("orders").append(tr);
     if(o!==total)for(const k of Object.keys(total))total[k]+=o[k]
   }
   set("note",d.readers?"Leitura integral com medição autorizada. O combo dá acesso aos dois títulos.":"Ainda não há registros de leitura integral autorizados no período.");
   for(const b of d.books){
     const a=node("article"),dl=node("dl"),sales=d.sales.find(x=>x.sku===b.sku);
     a.append(node("h3",names[b.sku]));
     stat(dl,"Sessões com amostra",sales.samples);stat(dl,"Inícios de compra avulsa",sales.starts);
     stat(dl,"Leitores que iniciaram ou retomaram",b.readers);
     stat(dl,"Conclusões estimadas",b.finished+" · "+rate(b.finished,b.readers));
     stat(dl,"Leitores que voltaram",b.returning_readers);
     stat(dl,"Dias ativos por leitor",b.frequency==null?"—":fmt(b.frequency));
     stat(dl,"Avanço médio",b.progress==null?"—":fmt(b.progress)+"%");
     a.append(dl);bar(a,b.progress);
     a.append(node("p","Pausas de 7 dias ou mais","tag"));
     const list=node("dl");
     for(const r of b.paused||[]){
       const name=r.lastsec===1?"Prólogo":r.lastsec===(b.sku==="fora-da-planta"?34:33)?"Epílogo":"Capítulo "+(r.lastsec-1);
       stat(list,name,r.readers+" · "+rate(r.readers,b.readers))
     }
     a.append(b.paused?.length?list:node("small",$("days").value==="7"?"Selecione 30 ou 90 dias para avaliar pausas.":"Nenhuma pausa registrada no período."));
     $("books").append(a)
   }
   set("state","Desde "+d.since.split("-").reverse().join("/")+" · Atualizado em "+new Date(d.asof).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})+" · Brasília");
   $("report").hidden=false
 }
 let seq=0;
 function clear(){
   seq++;$("report").hidden=true;set("state","Este relatório exige uma conta administrativa. ");
   const login=node("a","Entrar no painel");login.href="../index.html";$("state").append(login);
   for(const id of ["readers","week","month","rate","note","steps","orders","sample","books"])$(id).replaceChildren();
 }
 async function load(){
   clear();const version=seq;set("state","Consultando indicadores…");
   try{
     const {data:{user}}=await client.auth.getUser();
     if(seq!==version)return;
     if(user?.app_metadata?.role!=="admin"){clear();return}
     const {data,error}=await client.rpc("miani_audience",{p_days:Number($("days").value)});
     if(seq!==version)return;
     if(error||!data)throw Error();
     render(data);
   }catch{if(seq===version)set("state","Falha na consulta. Confira a sessão e clique em Atualizar.")}
 }
 $("refresh").onclick=$("days").onchange=load;
 client.auth.onAuthStateChange((event,session)=>{
   if(!session||session.user?.app_metadata?.role!=="admin")clear();
   else if(event==="SIGNED_IN"||event==="INITIAL_SESSION")setTimeout(load,0)
 });
 window.addEventListener("pagehide",clear);
 window.addEventListener("pageshow",e=>{if(e.persisted)load()});
 load();
})();