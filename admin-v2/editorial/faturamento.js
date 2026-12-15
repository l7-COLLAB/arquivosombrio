"use strict";
(()=>{
 const $=id=>document.getElementById(id),set=(id,v)=>$(id).textContent=v;
 if(!window.supabase){set("status","Falha ao iniciar. Recarregue a página.");return}
 const client = window.supabase.createClient(
    "https://iuhotznurbyujzbyhizf.supabase.co",
    "sb_publishable_bpAZ5EhYLIuVoE4Q97s_-A_XQwwRxUj",
    { auth: { storageKey: "arquivo-sombrio-admin-auth-v2" } }
  );
 const combo="combo-helena-ward",titles={"os-dias-de-outubro":"Os Dias de Outubro","fora-da-planta":"Fora da Planta",[combo]:"Combo Helena Ward"};
 const date=s=>s.split("-").reverse().join("/");
 const iso=d=>d.toISOString().slice(0,10);
 const offset=(s,n)=>iso(new Date(Date.parse(s)+n*86400000));
 const money=c=>(c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 const sum=(arr,key)=>arr.reduce((a,r)=>a+r[key],0);
 const el=(tag,t)=>{const n=document.createElement(tag);n.textContent=t??"";return n};
 const start=$("from"),end=$("to"),range=$("range");
 let report,exportRows,version=0;
 function preset(){
   if(!report)return;
   const t=report.today,r=range.value;
   start.max=end.max=t;start.min=end.min="2026-01-01";
   if(r==="custom")return;
   end.value=t;start.value=t.slice(0,8)+"01";
   if(r==="today")start.value=t;
   if(r==="all")start.value="2026-12-14";
   if(r==="year")start.value=t.slice(0,4)+"-01-01";
   if(r==="previous"){end.value=offset(start.value,-1);start.value=end.value.slice(0,8)+"01"}
   if(r==="7"||r==="30")start.value=offset(t,1-Number(r));
   render()
 }
 function render(){
   if(!report)return;
   const a=start.value,b=end.value;
   end.setCustomValidity(a>b?"A data final deve ser igual ou posterior à inicial.":"");
   if(!start.form.reportValidity())return;
   const rows=report.rows.filter(o=>o.day>=a&&o.day<=b);
   const paid=rows.filter(o=>o.kind==="paid");
   const total=sum(paid,"cents"),count=sum(paid,"qty");
   const matched=sum(paid,"settled"),fees=sum(paid,"fees"),net=sum(paid,"net"),due=count-matched;
   const confirmed=(v,n,q)=>n||!q?money(v):"—";
   set("netLabel",due?"Líquido confirmado até agora":"Receita líquida");
   set("net",confirmed(net,matched,count));set("fees",confirmed(fees,matched,count));
   set("rate",net+fees?"Taxa efetiva de "+(fees/(net+fees)).toLocaleString("pt-BR",{style:"percent",minimumFractionDigits:2}):"Sem base para taxa efetiva");
   set("matched",matched+" de "+count);
   $("pending").hidden=!due;
   set("pending",due?(due===1?"1 venda aguarda":" "+due+" vendas aguardam")+" conciliação. O bruto inclui todas as vendas aprovadas. Taxas e líquido incluem apenas as conciliadas.":"");
   const trial=rows.filter(o=>o.kind==="trial"&&o.settled);
   $("trialNote").hidden=!trial.length;
   if(trial.length)set("trialNote","Teste fora dos totais · Bruto "+money(sum(trial,"net")+sum(trial,"fees"))+" · Taxas "+money(sum(trial,"fees"))+" · Líquido "+money(sum(trial,"net")));
   set("period",date(a)+" a "+date(b)+" · Horário de Brasília");
   set("gross",money(total));set("sales",count);set("books",count+sum(paid.filter(o=>o.sku===combo),"qty"));
   set("average",count?money(total/count):"—");
   for(const k of ["open","closed","trial","review"])set(k,sum(rows.filter(o=>o.kind===k),"qty"));
   $("offers").replaceChildren();
   for(const key of new Set([...Object.keys(titles),...paid.map(o=>o.sku)])){
     const list=paid.filter(o=>o.sku===key),n=sum(list,"qty"),v=sum(list,"cents"),pc=total?100*v/total:0;
     const item=el("div"),head=el("div"),track=el("div"),fill=el("i");
     item.className="item";head.className="row";track.className="track";
     head.append(el("span",titles[key]||"Outra oferta"),el("b",money(v)));
     fill.style.width=pc+"%";track.append(fill);
     item.append(head,track,el("small",n+(n===1?" venda":" vendas")+" · "+pc.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%"));
     if(n)item.append(el("br"),el("small","Líquido confirmado · "+confirmed(sum(list,"net"),sum(list,"settled"),n)+(sum(list,"settled")<n?" (parcial)":"")));
     $("offers").append(item);
   }
   const monthly=Date.parse(b)-Date.parse(a)>=45*86400000;
   const key=d=>d.slice(0,monthly?7:10);
   const bins=new Map();
   for(let d=a;d<=b;d=monthly?iso(new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7),1))):offset(d,1))bins.set(key(d),0);
   const details=new Map();
   for(const o of paid){
     const k=key(o.day),id=k+o.sku;
     bins.set(k,bins.get(k)+o.cents);
     if(!details.has(id))details.set(id,{k,sku:o.sku,qty:0,cents:0,net:0,fees:0,settled:0});
     const row=details.get(id);row.cents+=o.cents;row.qty+=o.qty;row.net+=o.net;row.fees+=o.fees;row.settled+=o.settled;
   }
   const top=Math.max(...bins.values(),0);
   set("trend",monthly?"Faturamento bruto mensal":"Faturamento bruto diário");
   set("first",date(key(a)));set("last",a===b?"":date(key(b)));
   set("peak",top?"Maior valor · "+money(top):"Sem movimento aprovado");
   set("point",top?"Selecione uma barra para ver as vendas.":"");
   $("plot").replaceChildren();
   if(!top)$("plot").append(el("p","Nenhuma venda aprovada no período."));
   else for(const [k,v] of bins){
     const bar=el(v?"a":"span"),mark=el("i"),t=date(k)+" · "+money(v);
     bar.title=t;mark.style.height=(100*v/top)+"%";if(v)mark.style.minHeight="3px";
     bar.onmouseenter=bar.onfocus=()=>set("point",t);
     if(v){bar.href="#d"+k;bar.setAttribute("aria-label",t);bar.onclick=()=>{$("detail").open=true}}
     bar.append(mark);$("plot").append(bar)
   }
   $("lines").replaceChildren();$("empty").hidden=!!count;
   exportRows=[["Início","Fim","Período","Oferta","Pedidos","Livros","Bruto (R$)","Taxas confirmadas (R$)","Líquido confirmado (R$)","Vendas a conciliar"]];
   let prev;
   for(const {k,sku,qty,cents,fees,net,settled} of details.values()){
     const tr=el("tr");if(prev!==k)tr.id="d"+k;prev=k;
     const cols=[date(k),titles[sku]||"Outra oferta",qty,qty*(sku===combo?2:1)];
     for(const field of [...cols,money(cents),confirmed(fees,settled,qty),confirmed(net,settled,qty),qty-settled])tr.append(el("td",field));
     $("lines").append(tr);exportRows.push([date(a),date(b),...cols,...[cents,settled?fees:null,settled?net:null].map(v=>v===null?"":(v/100).toFixed(2).replace(".",",")),qty-settled]);
   }
   $("csv").hidden=false;$("csv").disabled=!count;
 }
 function clear(requireAdmin=false){
   version++;report=null;exportRows=null;$("view").hidden=true;$("csv").hidden=true;
   $("finance-access").hidden=!requireAdmin;
   $("status").hidden=requireAdmin;
   set("status","");
 }
 async function load(){
   clear();const seq=version;
   set("status","Consultando vendas…");
   try{
     const {data:{user}}=await client.auth.getUser();
     if(seq!==version)return;
     if(user?.app_metadata?.role!=="admin"){clear(true);return}
     const {data,error}=await client.rpc("miani_revenue_daily");
     if(seq!==version)return;
     if(error||!Array.isArray(data?.rows))throw Error();
     report=data;$("view").hidden=false;
     if(range.value==="custom"){start.max=end.max=data.today;render()}else preset();
     set("status","Atualizado em "+new Date(data.asof).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})+" · Brasília");
   }catch{if(seq===version){clear();set("status","Falha ao consultar o faturamento. Confira a sessão e tente atualizar.")}}
 }
 $("csv").onclick=()=>{
   if(!exportRows||exportRows.length<2)return;
   const url=URL.createObjectURL(new Blob(["\ufeff"+exportRows.map(r=>r.join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
   const a=el("a");a.href=url;a.download="MIANI-"+start.value+"-"+end.value+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
 };
 start.form.onsubmit=e=>{e.preventDefault();render()};
 start.oninput=end.oninput=()=>{range.value="custom";end.setCustomValidity("");$("csv").disabled=true};
 range.onchange=()=>{end.setCustomValidity("");preset()};
 $("refresh").onclick=load;
 client.auth.onAuthStateChange((event,session)=>{
   if(event==="SIGNED_OUT"||!session||session.user?.app_metadata?.role!=="admin")clear(true);
   else if(event==="SIGNED_IN"||event==="INITIAL_SESSION")setTimeout(load,0)
 });
 window.addEventListener("pageshow",e=>{if(e.persisted)load()});
 load();
})();
