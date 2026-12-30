(() => {
 "use strict";
 const $=id=>document.getElementById(id),
   status=$("hook-status"), report=$("hook-report"), form=$("hook-filters"),
   body=$("hook-rows"), search=$("hook-search"), sort=$("hook-sort"), ready=$("hook-ready");
 const number=new Intl.NumberFormat("pt-BR"), percent=new Intl.NumberFormat("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
 const minimum=30;
 let source=[], client, request=0;
 const fmt=n=>number.format(n), pct=n=>percent.format(n)+"%";
 function message(value,error=false){status.textContent=value;status.dataset.error=String(error);}
 function cell(row,text,cls){const td=document.createElement("td");td.textContent=text;if(cls)td.className=cls;row.append(td);return td;}
 function render(){
   const imp=source.reduce((n,r)=>n+r.impressions,0), clicks=source.reduce((n,r)=>n+r.clicks,0);
   $("hook-impressions").textContent=fmt(imp);
   $("hook-clicks").textContent=fmt(clicks);
   $("hook-ctr").textContent=imp?pct(100*clicks/imp):"—";
   $("hook-qualified").textContent=fmt(source.filter(r=>r.impressions>=minimum).length);
   const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
   const q=normalize(search.value.trim());
   let rows=source.filter(r=>(!ready.checked||r.impressions>=minimum)&&(!q||normalize(r.hook).includes(q)));
   const compare={ctr:(a,b)=>Number(b.impressions>=minimum)-Number(a.impressions>=minimum)||b.ctr-a.ctr||b.impressions-a.impressions,clicks:(a,b)=>b.clicks-a.clicks||b.impressions-a.impressions,impressions:(a,b)=>b.impressions-a.impressions||b.clicks-a.clicks,title:(a,b)=>a.hook.localeCompare(b.hook,"pt-BR")};
   rows.sort(compare[sort.value]||compare.ctr);
   const frag=document.createDocumentFragment();
   for(const r of rows){
     const tr=document.createElement("tr"), first=cell(tr,"");
     const link=document.createElement("a");link.className="hook-case";link.textContent=r.hook;link.href="../"+(r.editoria==="dossies"?"caso":"garimpo")+".html?id="+encodeURIComponent(r.case_id);link.target="_blank";link.rel="noopener";first.append(link);
     cell(tr,r.editoria==="dossies"?"Dossiês":"Garimpo");
     cell(tr,fmt(r.impressions));cell(tr,fmt(r.clicks));cell(tr,pct(r.ctr),"hook-strong");
     cell(tr,r.impressions>=minimum?"Suficiente":"Inicial",r.impressions>=minimum?"":"hook-low");
     frag.append(tr);
   }
   if(!rows.length){const tr=document.createElement("tr"), td=cell(tr,source.length?"Nenhum resultado com estes filtros.":"Ainda não há exposições registradas neste período.","hook-empty");td.colSpan=6;frag.append(tr);}
   body.replaceChildren(frag);
   $("hook-count").textContent=fmt(rows.length)+" de "+fmt(source.length)+" versões de ganchos";
 }
 async function load(){
   const own=++request;form.querySelector("button").disabled=true;
   message("Consultando exposições e cliques...");
   try{
     const args={p_days:Number($("hook-days").value),p_editoria:$("hook-editoria").value||null,p_surface:$("hook-surface").value||null};
     const rows=[];
     for(let offset=0;;offset+=250){
       const {data,error}=await client.rpc("admin_hook_ctr",args).range(offset,offset+249);
       if(error)throw error;
       if(own!==request)return;
       if(!Array.isArray(data))throw Error("Resposta inválida");
       rows.push(...data);if(data.length<250)break;
     }
     source=rows.map(r=>({...r,impressions:Number(r.impressions),clicks:Number(r.clicks),ctr:Number(r.ctr)}));
     render();message("Atualizado às "+new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})+".");
   }catch(e){source=[];render();message("Não foi possível consultar as métricas. Verifique sua sessão e tente novamente.",true);console.warn("CTR:",e?.code||e?.message);}
   finally{if(own===request)form.querySelector("button").disabled=false;}
 }
 async function init(){
   try{
     const session=await obterSessaoAdminIsolada(), verifiedAt=Number(sessionStorage.getItem("arquivo-admin-verified-at")||0), verifiedUser=sessionStorage.getItem("arquivo-admin-verified-user");
     if(!session||verifiedUser!==String(session.user.id)||verifiedAt<=0||Date.now()-verifiedAt>=30*60*1000){location.replace("../admin.html?session=verificacao&next=adm");return;}
     client=obterClienteAdminIsolado();report.hidden=false;
     form.addEventListener("submit",e=>{e.preventDefault();load();});
     form.querySelectorAll("select").forEach(el=>el.addEventListener("change",load));
     [search,sort,ready].forEach(el=>el.addEventListener(el===search?"input":"change",render));
     await load();
   }catch(e){message("Não foi possível validar o acesso administrativo. Retorne à Central e entre novamente.",true);console.warn("CTR admin:",e?.code||e?.message);}
 }
 init();
})();
