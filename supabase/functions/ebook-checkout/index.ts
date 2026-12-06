import { createClient } from "npm:@supabase/supabase-js@2.116.0";

const origins = new Set(["https://arquivosombrio.net.br", "https://www.arquivosombrio.net.br"]);
const SITE = "https://arquivosombrio.net.br";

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
    if (!token) return reply({ error: "Entre na sua conta para comprar." }, 401);

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const user = await db.auth.getUser(token);
    if (user.error || !user.data.user) return reply({ error: "Sessão inválida." }, 401);
    const uid = user.data.user.id;

    const body = await req.json().catch(() => null);
    const slug = typeof body?.slug === "string" ? body.slug : "";
    if (!/^[a-z0-9-]{3,60}$/.test(slug)) return reply({ error: "Livro inválido." }, 400);

    // Limite de tentativas por conta, para não gerar pedidos em massa.
    const limit = await db.rpc("security_consume_rate_limit", { p_scope: "ebook_checkout", p_subject_hash: "user:" + uid, p_max: 10, p_window_seconds: 3600, p_block_seconds: 3600 });
    if (limit.error) return reply({ error: "Serviço temporariamente indisponível." }, 503);
    if (limit.data === false) return reply({ error: "Muitas tentativas. Tente novamente mais tarde." }, 429);

    // O preço vem sempre do banco, nunca do navegador.
    const product = await db.from("ebook_products").select("slug,title,price_cents").eq("slug", slug).eq("active", true).maybeSingle();
    if (product.error || !product.data) return reply({ error: "Livro indisponível." }, 404);

    const owned = await db.from("ebook_entitlements").select("product_slug").eq("user_id", uid).eq("product_slug", slug).maybeSingle();
    if (owned.data) return reply({ error: "Você já tem este livro em Meu Arquivo.", owned: true }, 409);

    const order = await db.from("ebook_orders").insert({ user_id: uid, product_slug: slug, amount_cents: product.data.price_cents }).select("id").single();
    if (order.error) return reply({ error: "Não foi possível criar o pedido." }, 503);

    const mpToken = Deno.env.get("MP_ACCESS_TOKEN");
    if (!mpToken) return reply({ error: "Pagamento indisponível no momento." }, 503);

    // API de Orders (Checkout Pro). O valor é texto com duas casas e igual à soma dos itens.
    const amount = (product.data.price_cents / 100).toFixed(2);
    const mp = await fetch("https://api.mercadopago.com/v1/orders", {
      method: "POST",
      headers: { "Authorization": "Bearer " + mpToken, "Content-Type": "application/json", "X-Idempotency-Key": order.data.id },
      body: JSON.stringify({
        type: "online",
        processing_mode: "manual",
        total_amount: amount,
        external_reference: order.data.id,
        payer: { email: user.data.user.email },
        items: [{ title: product.data.title, unit_price: amount, quantity: 1 }],
        config: {
          statement_descriptor: "MIANI EDITORA",
          online: {
            success_url: SITE + "/meu-arquivo.html?livro=pago",
            pending_url: SITE + "/meu-arquivo.html?livro=pendente",
            failure_url: SITE + "/helena-ward.html?pagamento=falhou",
            auto_return: "approved",
          },
        },
      }),
    });
    const mpData = await mp.json().catch(() => null);
    if (!mp.ok || !mpData?.checkout_url || !mpData?.id) {
      console.error("mp order", mp.status);
      return reply({ error: "Não foi possível iniciar o pagamento." }, 502);
    }
    await db.from("ebook_orders").update({ mp_order_id: String(mpData.id) }).eq("id", order.data.id);
    return reply({ ok: true, url: mpData.checkout_url });
  } catch {
    return reply({ error: "Dados inválidos." }, 400);
  }
});
