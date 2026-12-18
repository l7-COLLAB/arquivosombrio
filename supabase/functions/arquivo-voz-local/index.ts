import { createClient } from "npm:@supabase/supabase-js@2.116.0";
import { AwsClient } from "npm:aws4fetch@1.0.20";

const url = Deno.env.get("SUPABASE_URL")!;
const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {auth:{persistSession:false}});
const headers = {"Access-Control-Allow-Origin":"https://arquivosombrio.net.br","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info,x-worker-token,x-supabase-api-version","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
const json = (data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sha = /^[0-9a-f]{64}$/i;
const hash = async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,"0")).join("");
const secret = ()=>Array.from(crypto.getRandomValues(new Uint8Array(32))).map(x=>x.toString(16).padStart(2,"0")).join("");
function checked<T>(result:{data:T,error:unknown}):T{ if(result.error)throw new Error("database operation failed");return result.data; }
function storage(){
 const endpoint=Deno.env.get("R2_ENDPOINT"),accessKeyId=Deno.env.get("R2_ACCESS_KEY_ID"),secretAccessKey=Deno.env.get("R2_SECRET_ACCESS_KEY"),bucket=Deno.env.get("R2_BUCKET");
 if(!endpoint||!accessKeyId||!secretAccessKey||!bucket)throw new Error("R2 unavailable");
 const aws=new AwsClient({accessKeyId,secretAccessKey,region:"auto",service:"s3"});
 const object=(path:string)=>endpoint.replace(/\/$/,"")+"/"+encodeURIComponent(bucket)+"/"+path.split("/").map(encodeURIComponent).join("/");
 const sign=async(path:string,method:string,h?:HeadersInit,seconds=600)=>{
   const u=new URL(object(path));u.searchParams.set("X-Amz-Expires",String(seconds));
   return (await aws.sign(new Request(u,{method,headers:h}),{aws:{signQuery:true,allHeaders:true}})).url;
 };
 return {aws,object,sign,bucket};
}
async function currentJob(worker:string,job:string,lease:string,progress=0){
 if(!uuid.test(job)||!uuid.test(lease))return null;
 if(!checked(await db.rpc("arquivo_voz_local_heartbeat",{p_worker:worker,p_job:job,p_lease:lease,p_progress:progress})))return null;
 return checked(await db.from("arquivo_voz_cloud_jobs").select("id,content_type,content_id,local_lease").eq("id",job).eq("local_worker_id",worker).eq("local_lease",lease).eq("status","running").maybeSingle());
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return json({error:"Método inválido"},405);
 try{
  // Bounded input, never accept audio data or arbitrary object paths.
  const reader=req.body?.getReader();if(!reader)return json({error:"Requisição vazia"},400);
  const parts:Uint8Array[]=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;
    if(size>16384){await reader.cancel();return json({error:"Requisição grande"},413)}parts.push(value)}
  const bytes=new Uint8Array(size);let offset=0;for(const b of parts){bytes.set(b,offset);offset+=b.length}
  const b=JSON.parse(new TextDecoder().decode(bytes)),action=String(b.action||"");
  const token=req.headers.get("x-worker-token");
  if(token){
   if(!sha.test(token))return json({error:"Conexão inválida"},401);
   const worker=checked(await db.from("arquivo_voz_local_workers").select("id,enabled").eq("token_hash",await hash(token)).maybeSingle());
   if(!worker||!worker.enabled)return json({error:"Hospedeiro desativado"},403);
   const wid=worker.id;
   checked(await db.from("arquivo_voz_local_workers").update({last_seen:new Date().toISOString()}).eq("id",wid));
   if(action==="probe")return json({ok:true,pilot:true});
   if(action==="sync")return json({inserted:0,pilot:true});
   if(action==="claim"){
    // Do not reserve a job if the existing private storage is unavailable.
    storage();
    const jobs=checked(await db.rpc("arquivo_voz_local_claim",{p_worker:wid}))||[];
    const j=jobs[0];
    return json({job:j?{id:j.id,lease:j.local_lease,content_type:j.content_type,content_id:j.content_id,text:j.narration_text,voice:j.voice,speed:j.speed,source_hash:j.source_hash}:null});
   }
   const job=String(b.job||""),lease=String(b.lease||"");
   if(!uuid.test(job)||!uuid.test(lease))return json({error:"Trabalho inválido"},400);
   if(action==="fail"){
     // Error classes only; no stack traces, signed URLs, tokens or article contents.
     const reasons=["engine_error","network_error","validation_error","stopped"];
     const ok=checked(await db.rpc("arquivo_voz_local_fail",{p_worker:wid,p_job:job,p_lease:lease,p_error:reasons.includes(b.reason)?b.reason:"engine_error"}));
     return json({ok});
   }
   const j=await currentJob(wid,job,lease,Number.isInteger(b.progress)?b.progress:0);
   if(!j)return json({error:"Trabalho expirado, revogado ou texto alterado"},409);
   if(action==="heartbeat")return json({ok:true});
   const finalPath="local-kokoro/"+j.content_type+"/"+j.content_id+"/"+j.id+"/"+lease+".mp3";
   const stagePath="local-kokoro-staging/"+j.content_type+"/"+j.content_id+"/"+j.id+"/"+lease+".mp3";
   const size=Number(b.size),duration=Number(b.duration),digest=String(b.sha256||"");
   if(!Number.isSafeInteger(size)||size<1024||size>104857600||!Number.isFinite(duration)||duration<=0||duration>86400||!sha.test(digest))return json({error:"Metadados inválidos"},400);
   const r=storage();
   if(action==="upload"){
    const h={"Content-Type":"audio/mpeg","x-amz-meta-sha256":digest};
    return json({upload_url:await r.sign(stagePath,"PUT",h),read_url:await r.sign(stagePath,"GET"),upload_headers:h});
   }
   if(action==="finish"){
    const head=await r.aws.fetch(r.object(stagePath),{method:"HEAD"});
    if(!head.ok||Number(head.headers.get("content-length"))!==size||head.headers.get("x-amz-meta-sha256")!==digest)return json({error:"Upload incompleto"},422);
    // Copy to a different private key: the PC's temporary PUT URL cannot
    // modify a recording submitted for review. Bind copy to the verified ETag.
    const etag=head.headers.get("etag");
    if(!etag)return json({error:"Objeto sem ETag"},422);
    const copy=await r.aws.fetch(r.object(finalPath),{method:"PUT",headers:{"x-amz-copy-source":"/"+encodeURIComponent(r.bucket)+"/"+stagePath.split("/").map(encodeURIComponent).join("/"),"x-amz-copy-source-if-match":etag}});
    if(!copy.ok)return json({error:"Falha ao consolidar arquivo privado"},502);
    const copied=await r.aws.fetch(r.object(finalPath),{method:"HEAD"});
    const sample=await r.aws.fetch(r.object(finalPath),{method:"GET",headers:{Range:"bytes=0-31"}});
    const first=sample.ok?new Uint8Array(await sample.arrayBuffer()):new Uint8Array();
    const mp3=(first[0]===73&&first[1]===68&&first[2]===51)||(first[0]===255&&(first[1]&224)===224);
    if(!copied.ok||Number(copied.headers.get("content-length"))!==size||copied.headers.get("x-amz-meta-sha256")!==digest||!mp3)return json({error:"MP3 consolidado inválido"},422);
    const ok=checked(await db.rpc("arquivo_voz_local_finish",{p_worker:wid,p_job:job,p_lease:lease,p_path:finalPath,p_size:size,p_duration:duration,p_sha:digest}));
    if(!ok)return json({error:"Versão ou lease expirado"},409);
    // Cleanup best-effort; the review object is already protected.
    await r.aws.fetch(r.object(stagePath),{method:"DELETE"}).catch(()=>{});
    return json({status:"review"});
   }
   return json({error:"Ação não autorizada"},403);
  }

  const bearer=req.headers.get("authorization")||"";
  if(!bearer.startsWith("Bearer "))return json({error:"Sessão necessária"},401);
  const userClient=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:bearer}},auth:{persistSession:false}});
  const {data:{user},error}=await userClient.auth.getUser();
  if(error||!user)return json({error:"Sessão inválida"},401);
  const isAdmin=checked(await userClient.rpc("is_arquivo_sombrio_admin"));
  if(isAdmin!==true)return json({error:"Acesso administrativo necessário"},403);
  if(action==="register"){
   const name=String(b.name||"PC principal").trim().slice(0,80);if(!name)return json({error:"Informe nome"},400);
   const raw=secret();
   checked(await db.from("arquivo_voz_local_workers").insert({name,owner_id:user.id,token_hash:await hash(raw)}));
   return json({token:raw});
  }
  if(action==="toggle"){
   if(!uuid.test(String(b.worker||""))||typeof b.enabled!=="boolean")return json({error:"Hospedeiro inválido"},400);
   checked(await db.from("arquivo_voz_local_workers").update({enabled:b.enabled}).eq("id",b.worker));
   return json({ok:true});
  }
  if(action==="status"){
   const coverage=checked(await db.from("arquivo_voz_local_coverage").select("content_type,content_id,title,source_hash,state"));
   const workers=checked(await db.from("arquivo_voz_local_workers").select("id,name,enabled,last_seen,pilot_job_id").order("created_at",{ascending:false}));
   const jobs=checked(await db.from("arquivo_voz_cloud_jobs").select("id,content_type,content_id,status,local_progress,local_attempts,local_duration_seconds,error,updated_at").not("local_worker_id","is",null).order("updated_at",{ascending:false}).limit(20));
   const totals:Record<string,number>={};for(const c of coverage||[])totals[c.state]=(totals[c.state]||0)+1;
   const candidates=checked(await db.from("arquivo_voz_cloud_jobs").select("id,content_type,content_id,source_hash,local_duration_seconds,updated_at").eq("status","review").not("audio_path","is",null).order("updated_at",{ascending:false}).limit(250));
   const current=new Map((coverage||[]).map(c=>[c.content_type+":"+c.content_id,c]));
   const reviews=(candidates||[]).filter(j=>{const c=current.get(j.content_type+":"+j.content_id);return c?.state==="review"&&c.source_hash===j.source_hash}).map(j=>({id:j.id,title:current.get(j.content_type+":"+j.content_id)?.title,content_type:j.content_type,content_id:j.content_id,duration:j.local_duration_seconds}));
   const active=checked(await db.from("arquivo_voz_cloud_jobs").select("content_type,content_id,source_hash,local_progress").eq("status","running").not("local_worker_id","is",null));
   const activeByCase=new Map((active||[]).map(j=>[j.content_type+":"+j.content_id+":"+j.source_hash,j.local_progress]));
   const cases=(coverage||[]).map(c=>({content_type:c.content_type,content_id:c.content_id,title:c.title,state:c.state,progress:c.state==="approved"||c.state==="review"?100:c.state==="running"?Math.max(0,Math.min(99,Number(activeByCase.get(c.content_type+":"+c.content_id+":"+c.source_hash))||0)):0}));
   return json({totals,workers,jobs,reviews,cases});
  }
  if(action==="preview"||action==="approve"){
   const id=String(b.job||"");if(!uuid.test(id))return json({error:"Trabalho inválido"},400);
   const j=checked(await db.from("arquivo_voz_cloud_jobs").select("id,content_type,content_id,source_hash,status,audio_path").eq("id",id).eq("status","review").maybeSingle());
   if(!j?.audio_path||!checked(await db.rpc("is_kokoro_job_snapshot_current",{p_job_id:id})))return json({error:"Narração desatualizada"},409);
   const c=checked(await db.from("arquivo_voz_local_coverage").select("state,source_hash").eq("content_type",j.content_type).eq("content_id",j.content_id).maybeSingle());
   if(c?.state!=="review"||c.source_hash!==j.source_hash)return json({error:"Conteúdo indisponível ou já possui áudio atual"},409);
   if(action==="preview")return json({url:await storage().sign(j.audio_path,"GET")});
   if(b.confirm!==true)return json({error:"Confirmação necessária"},400);
   checked(await db.rpc("arquivo_voz_admin_review",{p_job_id:id,p_approve:true}));
   return json({status:"approved"});
  }
  return json({error:"Ação desconhecida"},400);
 }catch(_){return json({error:"Não foi possível concluir a operação"},500)}
});
