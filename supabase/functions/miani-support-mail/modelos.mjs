const site = "https://arquivosombrio.net.br";
const fallback = "arquivosombrio3108@gmail.com";
const protocoloUrl = site + "/edicoes/atendimento.html#tickets";
const bibliotecaUrl = site + "/edicoes/leitura-online.html#meus-livros";
const painelUrl = site + "/admin-v2/editorial/leitura-online.html";
const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "long",
  timeStyle: "short",
});
const subjectTopics = new Set(["Arrependimento", "Reembolso", "Acesso", "Pagamento", "Conta", "Outro"]);
const escape = value => String(value).replace(/[&<>"']/g, ch => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[ch]);
const clean = value => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();

export function renderMianiMail({ event, name, reference, topic, date, bookTitle, supportEmail = fallback }) {
  const contato = /^[a-z0-9._+-]+@[a-z0-9.-]+$/i.test(supportEmail) ? supportEmail : fallback;
  const ref = clean(reference);
  if (!/^[a-z0-9-]{8,45}$/i.test(ref)) throw new Error("Referência inválida");
  const reader = clean(name).slice(0, 80);
  const dateLabel = dateFormat.format(new Date(date)) + " (horário de Brasília)";
  const publicTopic = subjectTopics.has(topic) ? topic : "Outro";
  const common = { label: "Protocolo", fields: [["Protocolo", ref]], url: protocoloUrl };
  const entries = {
    opened: {
      ...common,
      heading: "Recebemos sua solicitação",
      description: "Sua solicitação foi registrada. Você pode acompanhar o andamento entrando com a mesma conta que usou para abrir o pedido de atendimento.",
      fields: [...common.fields, ["Assunto", publicTopic], ["Registro", dateLabel]],
      button: "Acompanhar atendimento",
    },
    answered: {
      ...common,
      heading: "A MIANI respondeu à sua solicitação",
      description: "Há uma resposta disponível. Entre na sua conta para ler a mensagem na central de atendimento.",
      fields: [...common.fields, ["Resposta registrada", dateLabel]],
      button: "Ler resposta na minha conta",
    },
    adminRequest: {
      ...common,
      heading: "Nova solicitação de atendimento",
      description: "Consulte o protocolo no painel da MIANI para analisar e responder ao leitor.",
      fields: [...common.fields, ["Assunto", publicTopic], ["Registro", dateLabel]],
      url: painelUrl,
      button: "Abrir painel de atendimento",
    },
    refundReview: {
      ...common,
      heading: "Análise prioritária de reembolso",
      description: "Há uma solicitação financeira para análise. Consulte o protocolo no painel e confira o pagamento no Mercado Pago antes de decidir sobre o reembolso.",
      fields: [...common.fields, ["Assunto", publicTopic], ["Registro", dateLabel]],
      url: painelUrl,
      button: "Abrir painel financeiro",
    },
    purchase: {
      label: "Pedido",
      heading: "Sua edição digital está disponível",
      description: "O Pix foi aprovado. Entre com a conta usada na compra e encontre a edição em Meus livros.",
      fields: [["Pedido", ref], ["Edição", clean(bookTitle).slice(0, 160)], ["Confirmação", dateLabel]],
      url: bibliotecaUrl,
      button: "Abrir Meus livros",
    },
  };
  const entry = entries[event];
  if (!Object.hasOwn(entries, event)) throw new Error("Evento inválido");
  const greeting = event === "adminRequest" || event === "refundReview" ? "" : (reader ? "Olá, " + reader + "." : "Olá.");
  const subject = entry.heading + " · " + entry.label + " " + ref;
  const text = [
    "MIANI Editora · Arquivo Sombrio", "", entry.heading, "", greeting, entry.description, "",
    ...entry.fields.map(([label, value]) => label + " — " + value),
    "", entry.button, entry.url, "", "Atendimento MIANI — " + contato,
  ].filter((line, i, lines) => line || lines[i - 1]).join("\n");
  const detail = entry.fields.map(([label, value]) =>
    '<tr><td style="padding:7px 0;font:15px/1.5 Arial,sans-serif;color:#242120;"><strong>' + escape(label) +
    '</strong><br><span style="overflow-wrap:anywhere;word-break:break-word;">' + escape(value) + '</span></td></tr>'
  ).join("");
  const welcome = greeting ? '<p style="margin:0 0 14px;">' + escape(greeting) + '</p>' : "";
  const url = escape(entry.url);
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:0;background:#f2eee5;color:#242120;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F2EEE5">
<tr><td align="center" style="padding:16px 8px;">
<!--[if mso]><table role="presentation" width="600" align="center" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;">
<tr><td bgcolor="#050608" style="padding:18px 22px;border-bottom:3px solid #FFDA00;color:#F5F5F5;font:22px/1.25 Georgia,'Times New Roman',serif;">MIANI Editora</td></tr>
<tr><td bgcolor="#FAF7EF" style="padding:24px 22px;color:#242120;font:16px/1.6 Arial,sans-serif;">
<h1 style="margin:0 0 18px;font:28px/1.17 Georgia,'Times New Roman',serif;color:#500009;">${escape(entry.heading)}</h1>
${welcome}<p style="margin:0 0 18px;">${escape(entry.description)}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #c5bbab;border-bottom:1px solid #c5bbab;">${detail}</table>
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0 4px;"><tr><td bgcolor="#A00014" style="mso-padding-alt:12px 14px;"><a href="${url}" style="display:inline-block;padding:12px 14px;color:#FFFFFF;font:bold 15px/1.5 Arial,sans-serif;text-decoration:underline;mso-padding-alt:0;">${escape(entry.button)}</a></td></tr></table>
</td></tr>
<tr><td bgcolor="#050608" style="padding:16px 22px;color:#F5F5F5;font:13px/1.55 Arial,sans-serif;">MIANI Editora · Arquivo Sombrio<br><a style="color:#FFDA00;overflow-wrap:anywhere;" href="mailto:${contato}">${contato}</a></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table></body></html>`;
  return { subject, text, html };
}
