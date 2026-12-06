import { createClient } from "npm:@supabase/supabase-js@2.116.0";

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf)).map((x) => x.toString(16).padStart(2, "0")).join("");
const hmac = async (secret: string, text: string) => {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
};
const same = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
};

Deno.serve(async (req: Request) => {
  const ok = (status = 200) => new Response("ok", { status });
  if (req.method !== "POST") return ok(405);
  try {
    const secret = Deno.env.get("MP_WEBHOOK_SECRET");
    const mpToken = Deno.env.get("MP_ACCESS_TOKEN");
    if (!secret || !mpToken) return ok(503);

    const url = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const dataId = String(url.searchParams.get("data.id") || body?.data?.id || "");
    const type = String(url.searchParams.get("type") || body?.type || "");
    if (type !== "order" || !/^[A-Za-z0-9]{10,40}$/.test(dataId)) return ok();

    // Assinatura oficial do Mercado Pago: manifesto id;request-id;ts assinado com o segredo do webhook.
    // Para ids alfanuméricos o manifesto usa o id em minúsculas.
    const sig = req.headers.get("x-signature") || "";
    const ts = sig.match(/ts=(\d+)/)?.[1];
    const v1 = sig.match(/v1=([a-f0-9]+)/)?.[1];
    const requestId = req.headers.get("x-request-id") || "";
    if (!ts || !v1) return ok(401);
    const expected = await hmac(secret, `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`);
    if (!same(expected, v1)) return ok(401);

    // Nunca confiamos no corpo do aviso: consultamos a order direto no Mercado Pago.
    const res = await fetch("https://api.mercadopago.com/v1/orders/" + dataId, { headers: { Authorization: "Bearer " + mpToken } });
    if (!res.ok) return ok(res.status === 404 ? 200 : 502);
    const mpo = await res.json();
    const orderId = String(mpo.external_reference || "");
    if (!/^[0-9a-f-]{36}$/.test(orderId)) return ok();

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const order = await db.from("ebook_orders").select("id,user_id,product_slug,amount_cents,status,mp_order_id").eq("id", orderId).maybeSingle();
    if (order.error) return ok(503);
    if (!order.data) return ok();
    const o = order.data;
    // A order do Mercado Pago precisa ser a mesma que o servidor criou para este pedido.
    if (o.mp_order_id !== String(mpo.id)) { console.error("ebook order id mismatch", orderId); return ok(); }

    if (mpo.status === "processed" && mpo.status_detail === "accredited") {
      // Valor pago e moeda precisam bater com o pedido criado pelo servidor.
      const paid = Math.round(Number(mpo.total_paid_amount) * 100);
      if (mpo.currency && mpo.currency !== "BRL" || paid !== o.amount_cents) {
        console.error("ebook amount mismatch", orderId);
        return ok();
      }
      const up = await db.from("ebook_orders").update({ status: "approved", paid_at: new Date().toISOString() }).eq("id", o.id).neq("status", "refunded");
      if (up.error) return ok(503);
      const ent = await db.from("ebook_entitlements").upsert({ user_id: o.user_id, product_slug: o.product_slug, order_id: o.id }, { onConflict: "user_id,product_slug", ignoreDuplicates: true });
      if (ent.error) return ok(503);
    } else if (mpo.status === "refunded") {
      await db.from("ebook_orders").update({ status: "refunded" }).eq("id", o.id);
      await db.from("ebook_entitlements").delete().eq("order_id", o.id);
    } else if (mpo.status === "failed" || mpo.status === "canceled" || mpo.status === "expired") {
      await db.from("ebook_orders").update({ status: "rejected" }).eq("id", o.id).eq("status", "pending");
    }
    return ok();
  } catch {
    return ok(500);
  }
});
