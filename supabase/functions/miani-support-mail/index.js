import { dispatchSupportMail } from "./dispatch.mjs";

const env = key => Deno.env.get(key);
const reply = (status, body) => Response.json(body, { status });
const equal = async (a, b) => {
  const encode = value => crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  const [left, right] = (await Promise.all([encode(a), encode(b)])).map(x => new Uint8Array(x));
  return left.reduce((diff, value, i) => diff | (value ^ right[i]), 0) === 0;
};

Deno.serve(async request => {
  if (request.method !== "POST") return reply(405, { error: "method_not_allowed" });
  const cronToken = env("MIANI_SUPPORT_MAIL_CRON_TOKEN");
  if (!cronToken || !await equal(request.headers.get("x-miani-cron") || "", cronToken)) {
    return reply(401, { error: "unauthorized" });
  }
  const mode = env("MIANI_SUPPORT_MAIL_MODE");
  const after = env("MIANI_SUPPORT_MAIL_AFTER");
  const sender = env("MIANI_SUPPORT_MAIL_FROM");
  const apiKey = env("RESEND_API_KEY");
  const url = env("SUPABASE_URL");
  const role = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!["test", "live"].includes(mode) || !after || !Number.isFinite(Date.parse(after)) ||
      !sender || !apiKey || !url || !role) {
    return reply(503, { error: "dispatch_disabled" });
  }

  const headers = { apikey: role, Authorization: "Bearer " + role, "Content-Type": "application/json" };
  async function rpc(name, args) {
    const response = await fetch(url + "/rest/v1/rpc/" + name, {
      method: "POST", headers, body: JSON.stringify(args), signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("miani_rpc_error");
    return response.json();
  }
  const lease = job => ({ p_id: job.id, p_lease: job.lease_id });
  const services = {
    async getReader(id) {
      const response = await fetch(url + "/auth/v1/admin/users/" + id, {
        headers, signal: AbortSignal.timeout(8000),
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("miani_auth_lookup_error");
      return response.json();
    },
    store: (job, payload) => rpc("miani_store_support_mail", { ...lease(job), p_payload: payload }),
    finish: (job, outcome, detail) => rpc("miani_finish_support_mail", {
      ...lease(job), p_outcome: outcome, p_detail: detail,
    }),
    async send(payload, key) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(12000),
      });
      const result = response.ok ? await response.json() : {};
      return { ok: response.ok, status: response.status, id: result.id };
    },
  };

  let processed = 0;
  try {
    while (processed < 4) {
      const [job] = await rpc("miani_claim_support_mail", { p_test: mode === "test", p_after: after });
      if (!job) break;
      await dispatchSupportMail(job, services, { mode, sender });
      processed++;
    }
    return reply(200, { processed });
  } catch {
    return reply(503, { error: "dispatch_retry" });
  }
});
