"use strict";
(async()=>{
 const el=id=>document.getElementById(id);
 el("print").onclick=()=>window.print();
 if(!window.supabase)return;
 const client = window.supabase.createClient(
    "https://iuhotznurbyujzbyhizf.supabase.co",
    "sb_publishable_bpAZ5EhYLIuVoE4Q97s_-A_XQwwRxUj"
  );
 client.from("miani_supplier").select("*").maybeSingle().then(({data:d})=>{if(d)el("supplier").textContent=[d.seller,d.registration,d.address].join(" · ")+" · "});
 const {data:{user}}=await client.auth.getUser();
 if(!user||user.is_anonymous)return;
 client.auth.onAuthStateChange((event,session)=>{if(session?.user?.id!==user.id)location.reload()});
 window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
 const form=el("ticket"),info=el("feedback"),orders=el("order"),topic=el("topic"),msg=el("message");
 const date=t=>new Date(t).toLocaleString("pt-BR");
 el("login").hidden=true;
 form.hidden=false;
 const names={"os-dias-de-outubro":"Os Dias de Outubro","fora-da-planta":"Fora da Planta","combo-helena-ward":"Combo Helena Ward"};
 const {data:rows,error}=await client.from("miani_pix_orders").select("id,book_slug,status,amount_cents,created_at").eq("buyer_id",user.id).order("created_at",{ascending:false});
 if(error)info.textContent="Não conseguimos listar suas compras. Informe a referência na mensagem.";
 for(const o of rows||[])orders.add(new Option([names[o.book_slug]||o.book_slug,date(o.created_at),(o.amount_cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}),o.id.slice(0,8)].join(" · "),o.id));
 try{const ref=sessionStorage.getItem("miani-support");sessionStorage.removeItem("miani-support");if(rows?.some(o=>o.id===ref))orders.value=ref}catch{}
 async function list(){
 const {data,error}=await client.from("miani_support").select("id,topic,message,order_id,created_at,response,answered_at").eq("buyer",user.id).order("created_at",{ascending:false});
 const box=el("tickets");box.replaceChildren();
 if(error){box.textContent="Histórico indisponível. Recarregue a página ou escreva por e-mail.";return}
 for(const t of data){
 const a=document.createElement("article");
 for(const line of [t.topic+" · "+(t.answered_at?"Respondido":"Recebido"),date(t.created_at)+" · Protocolo "+t.id,t.order_id&&"Pedido "+t.order_id,t.message,t.response&&"Resposta da MIANI · "+date(t.answered_at)+"\n"+t.response].filter(Boolean)){
 const p=document.createElement(a.children.length?"p":"h3");p.textContent=line;a.append(p)}
 box.append(a)
 }}
 form.onsubmit=async e=>{
 e.preventDefault();
 if(!msg.value.trim()&&topic.value!=="Arrependimento"){info.textContent="Descreva sua solicitação.";msg.focus();return}
 const btn=form.querySelector("button");btn.disabled=true;
 try{
 const {data:{user:current}}=await client.auth.getUser();
 if(current?.id!==user.id)throw Error();
 const {data,error}=await client.rpc("miani_request",{p_order:orders.value||null,p_topic:topic.value,p_message:msg.value.trim()||"Solicito a desistência da compra."});
 if(error||!data)throw Error();
 info.textContent="Solicitação recebida. Protocolo "+data+". Guarde este número e consulte a resposta abaixo.";
 form.reset();await list()
 }catch{info.textContent="Não foi possível confirmar o envio. Confira o histórico ou escreva agora para arquivosombrio3108@gmail.com."}
 finally{btn.disabled=false}
 };
 await list()
})();