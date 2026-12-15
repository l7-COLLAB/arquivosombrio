import { renderMianiMail } from "./modelos.mjs";

export const testReader = "arquivosombrio3108@gmail.com";
const domain = "arquivosombrio.net.br";
export const destinations = {
  editorial: "miani@" + domain,
  financial: "financeiro@" + domain,
  general: "atendimento@" + domain,
};

function getDestination(event, topic) {
  if (event === "refundReview" || topic === "Pagamento") return destinations.financial;
  if (topic === "Conta") return destinations.general;
  return destinations.editorial;
}

export async function dispatchSupportMail(job, services, config) {
  const reader = await services.getReader(job.buyer);
  if (!reader?.email_confirmed_at || !reader.email || reader.is_anonymous) {
    return services.finish(job, "hold", "reader_unavailable");
  }
  if (config.mode === "test" && reader.email.toLowerCase() !== testReader) {
    return services.finish(job, "hold", "outside_test_scope");
  }

  const isReader = job.event === "opened" || job.event === "answered";
  const contact = getDestination(job.event, job.topic);
  const recipient = isReader ? reader.email : contact;
  const replyTo = config.mode === "test" ? testReader : contact;
  if (job.payload && job.payload.to?.[0] !== recipient) {
    return services.finish(job, "hold", "recipient_changed");
  }

  let payload = job.payload;
  if (!payload) {
    const email = renderMianiMail({
      event: job.event,
      name: isReader ? reader.user_metadata?.name || reader.user_metadata?.full_name : "",
      reference: job.ticket_id,
      topic: job.topic,
      date: job.event_at,
      supportEmail: replyTo,
    });
    payload = await services.store(job, {
      from: config.sender, to: [recipient], reply_to: replyTo,
      subject: email.subject, html: email.html, text: email.text,
    });
    if (!payload) return;
  }

  try {
    const response = await services.send(payload, "miani-support-" + job.id);
    if (response.ok && response.id) return services.finish(job, "accepted", response.id);
    const retryable = response.status >= 500 || [408, 409, 425, 429].includes(response.status) || response.ok;
    return services.finish(job, retryable ? "retry" : "hold", "resend_" + response.status);
  } catch {
    return services.finish(job, "retry", "transport");
  }
}
