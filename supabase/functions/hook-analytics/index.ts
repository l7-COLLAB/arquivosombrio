import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.116.0";

const origins = new Set(["https://arquivosombrio.net.br", "https://www.arquivosombrio.net.br"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const surfaces = { dossies: ["home_dossies","home_destaque","dossies"], garimpo: ["home_garimpo","home_destaque","garimpo"] };
const maxBytes = 16384;
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const allowed = origins.has(origin);
  const headers = {"Access-Control-Allow-Origin": allowed ? origin : "https://arquivosombrio.net.br", "Vary":"Origin", "Access-Control-Allow-Methods":"POST, OPTIONS", "Access-Control-Allow-Headers":"content-type", "Content-Type":"application/json", "Cache-Control":"no-store"};
  const reply = (status: number, data: object) => new Response(JSON.stringify(data), {status, headers});
  if (!allowed) return reply(403, {error:"origin"});
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers});
  if (req.method !== "POST") return reply(405,{error:"method"});
  if (Number(req.headers.get("content-length") || 0) > maxBytes) return reply(413,{error:"size"});
  try {
    // Read a bounded stream rather than trusting Content-Length.
    const reader = req.body?.getReader();
    if (!reader) return reply(400,{error:"body"});
    const decoder = new TextDecoder();
    let raw = "", bytes = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maxBytes) { await reader.cancel(); return reply(413,{error:"size"}); }
      raw += decoder.decode(chunk.value,{stream:true});
    }
    raw += decoder.decode();
    const body = JSON.parse(raw);
    if (!Array.isArray(body) || body.length < 1 || body.length > 40) return reply(400,{error:"batch"});
    const records = body.map((b) => {
      if (!b || typeof b !== "object" || typeof b.view_id !== "string" || !uuid.test(b.view_id) ||
          !Object.hasOwn(surfaces,b.editoria) || !surfaces[b.editoria as keyof typeof surfaces].includes(b.surface) ||
          typeof b.case_id !== "string" || !/^[1-9][0-9]{0,14}$/.test(b.case_id) ||
          typeof b.hook !== "string" || b.hook.length < 8 || b.hook.length > 120 || b.hook.indexOf(":") < 1 ||
          /[\x00-\x1f\x7f]/.test(b.hook) || typeof b.clicked !== "boolean") throw new Error("invalid record");
      return {view_id:b.view_id,editoria:b.editoria,case_id:b.case_id,surface:b.surface,hook:b.hook,clicked:b.clicked};
    });
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const ip = req.headers.get("cf-connecting-ip")?.trim() || "";
    const pepper = Deno.env.get("ANALYTICS_RATE_LIMIT_PEPPER") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const subject = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(pepper+"|hook|"+(ip || "shared"))))).map(v=>v.toString(16).padStart(2,"0")).join("");
    const {data: accepted, error: rateError} = await supabase.rpc("security_consume_rate_limit",{p_scope:ip?"hook_analytics_ip":"hook_analytics_no_ip",p_subject_hash:subject,p_max:ip?180:1200,p_window_seconds:3600,p_block_seconds:300});
    if (rateError) return reply(503,{error:"temporarily_unavailable"});
    if (accepted !== true) return reply(429,{error:"rate_limited"});
    const {error} = await supabase.rpc("ingest_hook_exposures",{p_events:records});
    if (error) { console.error("hook ingest",error.code); return reply(503,{error:"temporarily_unavailable"}); }
    return reply(200,{ok:true});
  } catch (_) { return reply(400,{error:"invalid_event"}); }
});
