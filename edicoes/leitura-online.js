"use strict";
(async () => {
  const notice = document.querySelector("#digital-notice");
  const cards = [...document.querySelectorAll(".digital-book")];
  const reader = document.querySelector("#digital-reader");
  const openLink = document.querySelector("#digital-open-tab");
  const formatPrice = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  let objectUrl;
  let requestForReader = 0;
  let refreshVersion = 0;

  function closeReader() {
    requestForReader++;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = undefined;
    openLink.removeAttribute("href");
    reader.hidden = true;
  }

  document.querySelector("#digital-close").addEventListener("click", closeReader);
  window.addEventListener("pagehide", () => {
    closeReader();
    refreshVersion++;
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) location.reload();
  });

  if (!window.supabase) {
    notice.textContent = "Não foi possível consultar as edições digitais. Tente novamente.";
    return;
  }

  const client = window.supabase.createClient(
    "https://iuhotznurbyujzbyhizf.supabase.co",
    "sb_publishable_bpAZ5EhYLIuVoE4Q97s_-A_XQwwRxUj"
  );

  function button(text, action) {
    const control = document.createElement("button");
    control.type = "button";
    control.className = "preview-link";
    control.textContent = text;
    control.addEventListener("click", action);
    return control;
  }

  async function prepareReader(control, slug, title) {
    closeReader();
    const request = requestForReader;
    control.disabled = true;
    notice.textContent = "Preparando o livro…";
    try {
      const { data, error } = await client.storage.from("miani-edicoes-digitais").download(slug + ".pdf");
      if (request !== requestForReader) return;
      if (error) throw error;
      objectUrl = URL.createObjectURL(data);
      openLink.href = objectUrl;
      document.querySelector("#digital-reader-title").textContent = title;
      reader.hidden = false;
      notice.textContent = "";
      document.querySelector("#digital-reader-title").focus();
    } catch {
      if (request === requestForReader) {
        notice.textContent = "Não foi possível abrir esta edição. Confira seu acesso e tente novamente.";
      }
    } finally {
      control.disabled = false;
    }
  }

  function paymentForm(order) {
    const form = document.createElement("form");
    form.className = "digital-payment";

    const instructions = document.createElement("p");
    instructions.textContent = "No aplicativo do seu banco, pague " + formatPrice.format(order.amount_cents / 100) + " para " + order.pix_recipient + " usando a chave Pix abaixo. Depois, informe o identificador EndToEnd do comprovante para conferência.";
    const key = document.createElement("input");
    key.readOnly = true;
    key.value = order.pix_key;
    key.setAttribute("aria-label", "Chave Pix");
    key.addEventListener("focus", () => key.select());

    const label = document.createElement("label");
    label.textContent = "Identificador EndToEnd do Pix";
    const reference = document.createElement("input");
    reference.autocomplete = "off";
    reference.spellcheck = false;
    reference.required = true;
    reference.maxLength = 32;
    reference.pattern = "E[0-9]{16}[A-Za-z0-9]{15}";
    reference.title = "Copie o identificador de 32 caracteres do comprovante, começando pela letra E.";
    label.append(reference);

    const submit = document.createElement("button");
    submit.className = "preview-link";
    submit.textContent = "Enviar pagamento para conferência";
    const feedback = document.createElement("p");
    feedback.setAttribute("role", "status");
    const cancel = button("Cancelar pedido sem pagar", async () => {
      if (!window.confirm("Cancele apenas se você ainda não fez o Pix. Cancelar pedido?")) return;
      cancel.disabled = true;
      try {
        const { error } = await client.from("miani_pix_orders").update({ status: "cancelled" })
          .eq("id", order.id).eq("status", "awaiting_payment").select("id").single();
        if (error) throw error;
        await refresh();
      } catch {
        cancel.disabled = false;
        feedback.textContent = "Não foi possível cancelar o pedido. Atualize a página.";
      }
    });
    form.append(instructions, key, label, submit, cancel, feedback);

    form.addEventListener("submit", async event => {
      event.preventDefault();
      submit.disabled = true;
      try {
        const { error } = await client.from("miani_pix_orders")
          .update({ pix_reference: reference.value.trim(), status: "pending" })
          .eq("id", order.id).eq("status", "awaiting_payment").select("id").single();
        if (error) throw error;
      } catch {
        submit.disabled = false;
        feedback.textContent = "O pagamento não pôde ser registrado. Confira o identificador e atualize a página antes de tentar novamente. Se você já pagou, não repita o Pix.";
        return;
      }
      await refresh();
    });
    return form;
  }

  async function refresh() {
    const version = ++refreshVersion;
    try {
      const { data: { session } } = await client.auth.getSession();
      const user = session?.user?.is_anonymous ? null : session?.user;
      const [catalog, orders] = await Promise.all([
        client.from("miani_digital_books").select("slug,price_cents,pix_key,pix_recipient").eq("on_sale", true),
        user ? client.from("miani_pix_orders").select("id,book_slug,status,amount_cents,pix_key,pix_recipient").eq("buyer_id", user.id)
          .neq("status", "cancelled").order("created_at", { ascending: false }) : { data: [] }
      ]);
      if (version !== refreshVersion) return;
      if (catalog.error || orders.error) throw catalog.error || orders.error;
      notice.textContent = "";
      for (const card of cards) {
        const slug = card.id;
        const title = card.querySelector("h2").textContent;
        const state = card.querySelector("[data-state]");
        const actions = card.querySelector("[data-actions]");
        const book = catalog.data.find(item => item.slug === slug);
        const order = orders.data.find(item => item.book_slug === slug && item.status !== "rejected");
        const rejected = orders.data.some(item => item.book_slug === slug && item.status === "rejected");
        actions.replaceChildren();
        if (order?.status === "approved") {
          state.textContent = "Disponível na sua conta.";
          actions.append(button("Preparar leitura", event => prepareReader(event.currentTarget, slug, title)));
        } else if (order?.status === "pending") {
          state.textContent = "Pagamento informado. Aguardando conferência do Pix.";
          actions.append(button("Atualizar situação", refresh));
        } else if (order?.status === "awaiting_payment") {
          state.textContent = "Pedido aguardando pagamento.";
          actions.append(paymentForm(order));
        } else if (book) {
          state.textContent = rejected
            ? "O último Pix informado foi recusado. Se você já pagou, confira o identificador antes de enviar outro pedido."
            : formatPrice.format(book.price_cents / 100) + " via Pix";
          if (user) {
            actions.append(button("Pagar com Pix", async event => {
              const control = event.currentTarget;
              control.disabled = true;
              try {
                const { error } = await client.from("miani_pix_orders").insert({
                  buyer_id: user.id,
                  book_slug: book.slug,
                  amount_cents: book.price_cents,
                  pix_key: book.pix_key,
                  pix_recipient: book.pix_recipient
                });
                if (error) throw error;
                await refresh();
              } catch {
                await refresh();
                notice.textContent = "Confira o valor e a situação do pedido antes de prosseguir.";
              } finally {
                control.disabled = false;
              }
            }));
          } else {
            const signIn = document.createElement("a");
            signIn.href = "../index.html#forum-auth-area";
            signIn.target = "_blank";
            signIn.rel = "noopener";
            signIn.className = "preview-link";
            signIn.textContent = "Entrar para comprar ↗";
            actions.append(signIn, button("Já entrei", refresh));
          }
        } else {
          state.textContent = "A edição digital ainda está indisponível.";
        }
      }
    } catch {
      if (version === refreshVersion) {
        notice.textContent = "Não foi possível consultar as edições digitais. Tente novamente.";
      }
    }
  }

  client.auth.onAuthStateChange(event => {
    if (event === "SIGNED_OUT" || event === "SIGNED_IN") {
      closeReader();
      setTimeout(refresh, 0);
    }
  });
  await refresh();
})();
