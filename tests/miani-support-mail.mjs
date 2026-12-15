import assert from "node:assert/strict";
import test from "node:test";
import { dispatchSupportMail, testReader } from "../supabase/functions/miani-support-mail/dispatch.mjs";

const ticket = "2e46b211-f94a-4b36-9b76-fe00a08a8165";
const base = { id: "queue-item", ticket_id: ticket, event_at: "2026-12-15T03:15:00Z", buyer: "buyer" };
const config = { mode: "test", sender: "MIANI Editora <boasvindas@arquivosombrio.net.br>" };

function harness(reader = {}) {
  const saved = [], sent = [], finished = [];
  return {
    saved, sent, finished,
    services: {
      getReader: async () => ({ email: testReader, email_confirmed_at: "2026-12-14",
        user_metadata: { name: "<Leitora>" }, ...reader }),
      store: async (_, payload) => { saved.push(payload); return payload; },
      send: async (payload, key) => { sent.push({ payload, key }); return { ok: true, id: "mock-id" }; },
      finish: async (_, outcome, detail) => finished.push({ outcome, detail }),
    }
  };
}

test("confirma protocolo ao leitor e envia somente dados mínimos", async () => {
  const mock = harness();
  await dispatchSupportMail({ ...base, event: "opened", topic: "Acesso" }, mock.services, config);
  const [{ payload, key }] = mock.sent;
  assert.deepEqual(payload.to, [testReader]);
  assert.equal(key, "miani-support-queue-item");
  assert.match(payload.text, /Assunto — Acesso/);
  assert.match(payload.html, /&lt;Leitora&gt;/);
  assert.match(payload.html, /atendimento.html#tickets/);
  assert.deepEqual(mock.finished, [{ outcome: "accepted", detail: "mock-id" }]);
});

test("não dispara para outra conta no modo de teste", async () => {
  const mock = harness({email:"outra@example.invalid"});
  await dispatchSupportMail({ ...base, event: "opened", topic: "Acesso" }, mock.services, config);
  assert.equal(mock.sent.length,0);
  assert.deepEqual(mock.finished,[{outcome:"hold",detail:"outside_test_scope"}]);
});

test("encaminha reembolso ao financeiro e usa o painel existente", async () => {
  const mock = harness();
  await dispatchSupportMail({ ...base, event: "refundReview", topic: "Arrependimento" }, mock.services, config);
  const [{ payload }] = mock.sent;
  assert.deepEqual(payload.to, ["financeiro@arquivosombrio.net.br"]);
  assert.match(payload.text,/Análise prioritária/);
  assert.match(payload.html,/admin-v2\/editorial\/leitura-online.html/);
});

test("preserva corpo, destinatário e chave na repetição após falha de transporte", async () => {
  const mock = harness();
  mock.services.send = async () => { throw Error("tempo esgotado"); };
  const job = { ...base, event: "answered", topic: "Reembolso", response: "mensagem privada" };
  await dispatchSupportMail(job, mock.services, config);
  assert.deepEqual(mock.finished,[{outcome:"retry",detail:"transport"}]);
  const [original] = mock.saved;
  mock.services = { ...mock.services, ...harness().services };
  let retry;
  mock.services.send = async (payload,key) => { retry={payload,key}; return {ok:true,id:"mock-id"}; };
  await dispatchSupportMail({ ...job, payload: original }, mock.services, config);
  assert.deepEqual(retry,{payload:original,key:"miani-support-queue-item"});
  assert.doesNotMatch(retry.payload.text,/mensagem privada|Reembolso/);
});

test("segura envio se e-mail confirmado mudou entre tentativas", async () => {
  const mock = harness({email:"novo@example.invalid"});
  await dispatchSupportMail({ ...base, event:"answered", topic:"Acesso", payload:{to:[testReader]} },
    mock.services,{...config,mode:"live"});
  assert.deepEqual(mock.finished,[{outcome:"hold",detail:"recipient_changed"}]);
  assert.equal(mock.sent.length,0);
});
