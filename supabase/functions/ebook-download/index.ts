import { createClient } from "npm:@supabase/supabase-js@2.116.0";

const origins = new Set(["https://arquivosombrio.net.br", "https://www.arquivosombrio.net.br"]);

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const headers: Record<string, string> = { "Content-Type": "application/json", "Cache-Control": "no-store", "Vary": "Origin" };
  if (origins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers });
  if (req.method === "OPTIONS") {
    return new Response(null, { status: origins.has(origin) ? 204 : 403, headers: { ...headers, "Access-Control-Allow-Methods": "POST,OPTIONS", "Access-Control-Allow-Headers": "authorization,content-type,apikey" } });
  }
  if (req.method !== "POST" || !origins.has(origin)) return reply({ error: "Requisição não permitida." }, 403);
  if (Number(req.headers.get("content-length") || 0) > 1000) return reply({ error: "Dados muito grandes." }, 413);

  try {
    const token = (req.headers.get("authorization") || "").match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply({ error: "Entre na sua conta." }, 401);

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const user = await db.auth.getUser(token);
    if (user.error || !user.data.user) return reply({ error: "Sessão inválida." }, 401);
    const uid = user.data.user.id;

    const body = await req.json().catch(() => null);
    const slug = typeof body?.slug === "string" ? body.slug : "";
    if (!/^[a-z0-9-]{3,60}$/.test(slug)) return reply({ error: "Livro inválido." }, 400);

    const limit = await db.rpc("security_consume_rate_limit", { p_scope: "ebook_download", p_subject_hash: "user:" + uid, p_max: 20, p_window_seconds: 3600, p_block_seconds: 1800 });
    if (limit.error) return reply({ error: "Serviço temporariamente indisponível." }, 503);
    if (limit.data === false) return reply({ error: "Muitos downloads em pouco tempo. Tente mais tarde." }, 429);

    // Acesso só para quem tem direito ativo sobre este livro.
    const ent = await db.from("ebook_entitlements").select("product_slug").eq("user_id", uid).eq("product_slug", slug).maybeSingle();
    if (ent.error) return reply({ error: "Serviço temporariamente indisponível." }, 503);
    if (!ent.data) return reply({ error: "Você não tem acesso a este livro." }, 403);

    const product = await db.from("ebook_products").select("storage_path,title").eq("slug", slug).maybeSingle();
    if (product.error || !product.data) return reply({ error: "Livro indisponível." }, 404);

    const filename = product.data.title.replace(/ \(PDF\)$/, "").replace(/[^\p{L}\p{N} ._-]/gu, "") + ".pdf";
    const signed = await db.storage.from("ebooks").createSignedUrl(product.data.storage_path, 60, { download: filename });
    if (signed.error || !signed.data?.signedUrl) return reply({ error: "Arquivo indisponível no momento." }, 503);
    return reply({ ok: true, url: signed.data.signedUrl });
  } catch {
    return reply({ error: "Dados inválidos." }, 400);
  }
});
