// One-use jobs issued by pg_cron. No caller-supplied order IDs or payment mutations.
const env=k=>Deno.env.get(k);
const key=env("SUPABASE_SERVICE_ROLE_KEY"),token=env("MIANI_MP_ACCESS_TOKEN");
const db=async(path,method="GET",body)=>{
 const r=await fetch(env("SUPABASE_URL")+"/rest/v1/"+path,{method,headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=representation,resolution=merge-duplicates"},body:JSON.stringify(body),signal:AbortSignal.timeout(6000)});
 if(!r.ok)throw Error("storage_"+r.status);
 return r.json();
};
async function mp(path){
 const r=await fetch("https://api.mercadopago.com/v1/"+path,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error("provider_"+r.status);
 return r.json();
}
function cents(x){
 if(!/^\d+(\.\d{1,2})?$/.test(String(x)))return -1;
 const n=Math.round(Number(x)*100);
 return Number.isSafeInteger(n)?n:-1;
}
function matches(p,row){
 return p.external_reference===row.id && p.live_mode===true && p.status==="approved" &&
 p.status_detail==="accredited" && p.currency_id==="BRL" && p.payment_method_id==="pix" &&
 cents(p.transaction_amount)===row.amount_cents && cents(p.transaction_amount_refunded??0)===0;
}
async function settle(row){
 const result={order_id:row.id,gross_cents:row.amount_cents,checked_at:new Date().toISOString()};
 try{
 const s=await mp("payments/search?external_reference="+encodeURIComponent(row.id)+"&limit=50");
 const list=s.results?.filter(p=>matches(p,row))||[];
 if(list.length!==1 || s.paging?.total>50 || !/^\d+$/.test(String(list[0]?.id)))throw Error(list.length?"ambiguous":"unmatched");
 const p=await mp("payments/"+list[0].id);
 if(!matches(p,row)||String(p.id)!==String(list[0].id))throw Error("mismatch");
 const net=cents(p.transaction_details?.net_received_amount);
 const fee=(p.fee_details||[]).filter(f=>f.fee_payer==="collector").reduce((n,f)=>n+cents(f.amount),0);
 if(net<0||net>row.amount_cents||(net===0&&fee!==row.amount_cents))throw Error("pending");
 if(fee>0&&fee!==row.amount_cents-net)throw Error("fee_difference");
 Object.assign(result,{net_cents:net,fee_cents:row.amount_cents-net,payment_id:String(p.id),result:"confirmed"});
 }catch(e){result.result=/^(provider_\d+|unmatched|ambiguous|mismatch|pending|fee_difference)$/.test(e.message)?e.message:"retry"}
 await db("miani_settlements?on_conflict=order_id","POST",result);
 return result.result;
}
Deno.serve(async req=>{
 const reply=(status,body={})=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
 const job=req.headers.get("x-job");
 if(req.method!=="POST"||!job||!/^[a-f0-9-]{36}$/.test(job))return reply(403);
 try{
 if(!token||token.startsWith("TEST-")||!key)return reply(503);
 const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(job));
 const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
 const [task]=await db("miani_fee_jobs?digest=eq."+digest+"&created_at=gt."+encodeURIComponent(new Date(Date.now()-120000).toISOString()),"DELETE");
 if(!task)return reply(403);
 const rows=await db("miani_pix_orders?select=id,amount_cents,mp_order_id&id=in.("+task.ids.join(",")+")&status=eq.approved&mp_verified_at=not.is.null&mp_order_id=not.is.null");
 const results=[];
 for(let i=0;i<rows.length;i+=4)results.push(...await Promise.all(rows.slice(i,i+4).map(settle)));
 return reply(200,{results});
 }catch(e){return reply(502,{error:/^storage_\d+$/.test(e.message)?e.message:"unavailable"})}
});