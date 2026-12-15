// MIANI · Mercado Pago Orders. Secrets only in Edge environment.
const env = name => Deno.env.get(name);
const base = env("SUPABASE_URL"), key = env("SUPABASE_SERVICE_ROLE_KEY");
const token = env("MIANI_MP_ACCESS_TOKEN"), secret = env("MIANI_MP_WEBHOOK_SECRET");
const cors = {"Access-Control-Allow-Origin":"https://arquivosombrio.net.br","Access-Control-Allow-Headers":"authorization,apikey,x-client-info,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"};
const reply=(data,status=200)=>Response.json(data,{status,headers:cors});
const validId=id=>/^ORD[A-Z0-9]{10,60}$/i.test(id||"");
const enc=new TextEncoder();
const simulatorId="123456"; // Reserved numeric ID, never a real ORD resource.
async function signed(req,id){
 const h=req.headers, rid=h.get("x-request-id");
 const parts=Object.fromEntries((h.get("x-signature")||"").split(",").map(x=>x.trim().split("=")));
 const {ts,v1}=parts;
 if(!rid||(id!==simulatorId&&!validId(id))||!/^\d{10,13}$/.test(ts)||!/^[a-f0-9]{64}$/i.test(v1)) return false;
 const k=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
 return crypto.subtle.verify("HMAC",k,Uint8Array.from(v1.match(/../g),s=>parseInt(s,16)),enc.encode("id:"+id.toLowerCase()+";request-id:"+rid+";ts:"+ts+";"));
}
async function json(url,options){
 const response=await fetch(url,{...options,signal:AbortSignal.timeout(9000)});
 if(!response.ok) throw Error("Upstream "+response.status);
 return response.json();
}
const db=(path,method="GET",body)=>json(base+"/rest/v1/"+path,{method,headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify(body)});
const mp=(id,body,ref)=>json("https://api.mercadopago.com/v1/orders"+(id?"/"+id:""),{method:id?"GET":"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",...(ref?{"X-Idempotency-Key":ref}:{})},body:JSON.stringify(body)});
function cents(v){
 if(!/^\d+(\.\d{1,2})?$/.test(String(v))) return -1;
 return Math.round(Number(v)*100);
}
function verify(order,row){
 const payments=order.transactions?.payments;
 const p=payments?.[0];
 if(!validId(order.id)||order.live_mode===false||order.external_reference!==row.id||
   (row.mp_order_id && row.mp_order_id!==order.id)||order.type!=="online"||
   (order.country_code && order.country_code!=="BRA")||(order.currency_id && order.currency_id!=="BRL")||
   cents(order.total_amount)!==row.amount_cents||payments?.length!==1||
   cents(p.amount)!==row.amount_cents||p.payment_method?.id!=="pix"||p.payment_method.type!=="bank_transfer") throw Error("Order mismatch");
 const revoked=[order.status,p.status,order.status_detail,p.status_detail].some(s=>["refunded","partially_refunded","charged_back","cancelled","canceled","expired","failed","rejected"].includes(s)) || Number(p.refunded_amount)>0;
 if(revoked) return "cancelled";
 if([order,p].every(x=>x.status==="processed"&&x.status_detail==="accredited") &&
   (p.paid_amount==null||cents(p.paid_amount)===row.amount_cents)) return "approved";
 return "awaiting_payment";
}
const titles={
 "os-dias-de-outubro":"Os Dias de Outubro",
 "fora-da-planta":"Fora da Planta",
 "combo-helena-ward":"Combo Helena Ward · Os Dias de Outubro e Fora da Planta"
};
async function confirmPurchase(row){
 if(row.confirmation_sent_at) return;
 const [latest]=await db("miani_pix_orders?id=eq."+row.id+"&status=eq.approved&confirmation_sent_at=is.null");
 if(!latest) return;
 const recipient=await json(base+"/auth/v1/admin/users/"+row.buyer_id,{headers:{apikey:key,Authorization:"Bearer "+key}});
 const apiKey=env("RESEND_API_KEY");
 if(!apiKey||!recipient.email_confirmed_at||!recipient.email) throw Error("Mail unavailable");
 const title=titles[row.book_slug];
 const amount=(row.amount_cents/100).toFixed(2).replace(".",",");
 const link="https://arquivosombrio.net.br/edicoes/leitura-online.html#meus-livros";
 const result=await json("https://api.resend.com/emails",{
  method:"POST",headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":"miani-pix-"+row.id},
  body:JSON.stringify({from:"MIANI Editora <boasvindas@arquivosombrio.net.br>",to:[recipient.email],
  subject:"Compra confirmada · "+title,
  text:["MIANI EDITORA | SÉRIE HELENA WARD","","Recebemos seu Pix de R$ "+amount+" pela edição digital de "+title+".",
  "A leitura já está disponível em Meus livros. Entre com a mesma conta usada na compra.","",link,"",
  "Você pode registrar até três navegadores e continuar a leitura de onde parou.",
  "Pedido "+row.id,"","Atendimento, desistência e reembolso (sete dias para arrependimento):",
  "https://arquivosombrio.net.br/edicoes/atendimento.html#solicitar",
  "Termos de aquisição: https://arquivosombrio.net.br/edicoes/atendimento.html#termos",
  "Sem acesso à conta? Escreva para arquivosombrio3108@gmail.com.","","MIANI Editora · Arquivo Sombrio"].join("\n")})
 });
 if(!result.id) throw Error("Mail not accepted");
 await db("miani_pix_orders?id=eq."+row.id,"PATCH",{confirmation_sent_at:new Date().toISOString()});
}
async function reconcile(order,row,hook){
 let status=verify(order,row);
 if(row.status==="cancelled") return reply({status:"cancelled"});
 if(row.status==="approved" && status==="awaiting_payment") return reply({status:"approved"});
 // Approval requires a signed notification. Browser checks never release a book.
 if(!hook && status==="approved" && row.status!=="approved") return reply({status:"processing"});
 if(row.mp_order_id!==order.id || row.status!==status){
   const saved=await db("miani_pix_orders?id=eq."+row.id+"&status=eq."+row.status,"PATCH",{mp_order_id:order.id,status,mp_verified_at:new Date().toISOString()});
   if(!saved.length) throw Error("Concurrent update");
 }
 if(hook && status==="approved" && !row.confirmation_sent_at){
   try {await confirmPurchase(row);}
   catch {console.error("MIANI confirmation pending");return reply({error:"confirmation_pending"},503);}
 }
 const method=order.transactions.payments[0].payment_method;
 return reply(!hook && status==="awaiting_payment" && order.status==="action_required" ?
 {status,amount:row.amount_cents,code:method.qr_code,image:method.qr_code_base64}:{status});
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS") return new Response(null,{headers:cors});
 if(req.method!=="POST") return reply({},405);
 const url=new URL(req.url);
 const hook=url.pathname.endsWith("/webhook");
 try{
   if(!token||!secret) return reply({error:"indisponivel"},503);
   if(hook){
     const id=url.searchParams.get("data.id");
     if(!await signed(req,id)) return reply({},401);
     if(id===simulatorId) return reply({simulation:true,signature_verified:true});
     const order=await mp(id.toUpperCase());
     if(order.id!==id.toUpperCase()) return reply({},409);
     if(!/^[0-9a-f-]{36}$/.test(order.external_reference||"")) return reply({ignored:true});
     const [row]=await db("miani_pix_orders?id=eq."+order.external_reference);
     if(!row) return reply({ignored:true});
     return await reconcile(order,row,true);
   }
   const auth=req.headers.get("Authorization");
   if(!auth?.startsWith("Bearer ")) return reply({},401);
   const res=await fetch(base+"/auth/v1/user",{headers:{apikey:key,Authorization:auth}});
   if(!res.ok) return reply({},401);
   const user=await res.json();
   if(!user.email_confirmed_at||!user.email||user.is_anonymous) return reply({},403);
   // Auth verified the bearer above. Also reject sessions revoked before JWT expiry.
   const claims=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(auth.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0))));
   if(!claims.session_id || claims.sub!==user.id || !await db("rpc/miani_checkout_session","POST",{p_user:user.id,p_session:claims.session_id})) return reply({},401);
   const {slug,amount,action,buyer,terms}=await req.json();
   if(buyer && buyer!==user.id) return reply({},403);
   if(!["os-dias-de-outubro","fora-da-planta","combo-helena-ward"].includes(slug)) return reply({},400);
   let row;
   // The catalog's on_sale flag is checked by miani_reserve_pix for each offer.
   if(action==="create"){
     if(!Number.isSafeInteger(amount)||token.startsWith("TEST-")) return reply({},409);
     const x=await db("rpc/miani_reserve_pix","POST",{p_user:user.id,p_slug:slug,p_cents:amount});
     row=Array.isArray(x)?x[0]:x;
   } else if(action==="check"){
     [row]=await db("miani_pix_orders?buyer_id=eq."+user.id+"&book_slug=eq."+slug+"&status=in.(approved,awaiting_payment)&limit=1");
   }
   if(!row||row.buyer_id!==user.id) return reply({},404);
   if(row.status==="approved") return reply({status:"approved"});
   if(row.mp_order_id) return await reconcile(await mp(row.mp_order_id),row,false);
   if(action!=="create") return reply({status:"retry"});
   if(terms==="MIANI-1.0") await db("miani_pix_orders?id=eq."+row.id+"&terms_version=is.null","PATCH",{terms_version:terms});
   const value=(row.amount_cents/100).toFixed(2);
   const order=await mp(null,{type:"online",processing_mode:"automatic",external_reference:row.id,total_amount:value,
     description:"MIANI · "+titles[slug]+" · Leitura online",
     items:[{title:titles[slug],description:"Edição digital · MIANI Editora",unit_price:value,quantity:1}],
     payer:{email:user.email},transactions:{payments:[{amount:value,expiration_time:"PT30M",payment_method:{id:"pix",type:"bank_transfer"}}]}},row.id);
   return await reconcile(order,row,false);
 }catch {return reply({error:"consulta_indisponivel"},502)}
});
