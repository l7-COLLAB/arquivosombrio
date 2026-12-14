"use strict";
(async () => {
  const notice = document.querySelector("#admin-notice");
  const offers = document.querySelector("#digital-offers");
  const orderList = document.querySelector("#digital-orders");
  const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

  if (!window.supabase) {
    notice.textContent = "Não foi possível iniciar o painel. Atualize a página.";
    return;
  }

  const client = window.supabase.createClient(
    "https://iuhotznurbyujzbyhizf.supabase.co",
    "sb_publishable_bpAZ5EhYLIuVoE4Q97s_-A_XQwwRxUj",
    { auth: { storageKey: "arquivo-sombrio-admin-auth-v2" } }
  );
  const files = client.storage.from("miani-edicoes-digitais");
  const titles = new Map();

  function field(form, text, options) {
    const label = document.createElement("label");
    label.textContent = text + " ";
    const input = Object.assign(document.createElement("input"), options);
    label.append(input);
    form.append(label);
    return input;
  }

  function control(label, type = "button") {
    const button = document.createElement("button");
    button.type = type;
    button.className = "preview-link";
    button.textContent = label;
    return button;
  }

  function addBook(book, presentFiles) {
    titles.set(book.slug, book.title);
    const group = document.createElement("section");
    const title = document.createElement("h3");
    title.textContent = book.title;
    const fileState = document.createElement("p");
    const path = book.slug + ".pdf";
    fileState.textContent = presentFiles.has(path) ? "PDF privado disponível." : "Aguardando o PDF integral aprovado.";

    const upload = document.createElement("form");
    const fileInput = field(upload, "PDF integral da edição", {
      type: "file", accept: "application/pdf,.pdf", required: true
    });
    const send = control("Salvar PDF privado", "submit");
    const fileFeedback = document.createElement("p");
    fileFeedback.setAttribute("role", "status");
    upload.append(send, fileFeedback);
    upload.addEventListener("submit", async event => {
      event.preventDefault();
      const file = fileInput.files[0];
      if (!file || file.size > 20 * 1024 * 1024 || (await file.slice(0, 5).text()) !== "%PDF-") {
        fileFeedback.textContent = "Selecione um PDF válido de até 20 MB.";
        return;
      }
      send.disabled = true;
      try {
        const { error } = await files.upload(path, file, {
          upsert: true, contentType: "application/pdf", cacheControl: "0"
        });
        if (error) throw error;
        fileState.textContent = "PDF privado disponível.";
        fileFeedback.textContent = "Arquivo salvo.";
        upload.reset();
      } catch {
        fileFeedback.textContent = "Não foi possível salvar o PDF. Tente novamente.";
      } finally {
        send.disabled = false;
      }
    });

    const form = document.createElement("form");
    const price = field(form, "Preço em reais", {
      type: "number", min: "0.01", max: "10000", step: "0.01",
      value: book.price_cents == null ? "" : (book.price_cents / 100).toFixed(2)
    });
    const recipient = field(form, "Nome exibido do recebedor", {
      maxLength: 100, value: book.pix_recipient || ""
    });
    const key = field(form, "Chave Pix aleatória (EVP)", {
      maxLength: 36, value: book.pix_key || "",
      pattern: "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
    });
    const sale = field(form, "Venda disponível", { type: "checkbox", checked: book.on_sale });
    const save = control("Salvar configuração", "submit");
    const feedback = document.createElement("p");
    feedback.setAttribute("role", "status");
    form.append(save, feedback);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const amount = price.value === "" ? null : Math.round(price.valueAsNumber * 100);
      if (sale.checked && (!amount || !key.value || recipient.value.trim().length < 3)) {
        feedback.textContent = "Informe o preço, a chave Pix e o nome do recebedor antes de ativar.";
        return;
      }
      if (sale.checked && !book.on_sale && !window.confirm("Disponibilizar esta edição pelo valor e pela chave Pix informados?")) return;
      save.disabled = true;
      try {
        const { data, error } = await client.from("miani_digital_books").update({
          price_cents: amount, pix_key: key.value || null,
          pix_recipient: recipient.value.trim() || null, on_sale: sale.checked
        }).eq("slug", book.slug).select("on_sale").single();
        if (error) throw error;
        book.on_sale = data.on_sale;
        feedback.textContent = data.on_sale ? "Venda disponível." : "Configuração salva. Venda pausada.";
      } catch (error) {
        feedback.textContent = error.message?.includes("Envie o PDF")
          ? "Envie o PDF privado antes de ativar a venda."
          : "Não foi possível salvar. Confira os dados e tente novamente.";
      } finally {
        save.disabled = false;
      }
    });

    group.append(title, fileState, upload, form);
    offers.append(group);
  }

  async function loadOrders() {
    const refresh = document.querySelector("#digital-refresh");
    refresh.disabled = true;
    try {
      const { data, error } = await client.from("miani_pix_orders")
        .select("id,book_slug,amount_cents,pix_reference,created_at")
        .eq("status", "pending").order("created_at").limit(100);
      if (error) throw error;
      const items = data.map(order => {
        const row = document.createElement("li");
        const summary = document.createElement("p");
        summary.textContent = (titles.get(order.book_slug) || order.book_slug) + " · "
          + money.format(order.amount_cents / 100) + " · Pix " + order.pix_reference;
        row.append(summary);
        const approve = control("Confirmar recebimento e liberar");
        const reject = control("Recusar pedido");
        for (const [button, status] of [[approve, "approved"], [reject, "rejected"]]) {
          button.addEventListener("click", async () => {
            if (!window.confirm(status === "approved"
              ? "O identificador e o valor conferem com o Pix recebido no extrato?"
              : "Recusar este pedido sem liberar a leitura?")) return;
            approve.disabled = reject.disabled = true;
            try {
              const { error: updateError } = await client.from("miani_pix_orders").update({ status })
                .eq("id", order.id).eq("status", "pending").select("id").single();
              if (updateError) throw updateError;
              notice.textContent = status === "approved" ? "Pagamento confirmado e livro liberado." : "Pedido recusado.";
              await loadOrders();
            } catch {
              notice.textContent = "Não foi possível revisar este pedido. Atualize a lista e confira sua situação.";
              approve.disabled = reject.disabled = false;
            }
          });
          row.append(button);
        }
        return row;
      });
      if (items.length === 0) {
        const empty = document.createElement("li");
        empty.textContent = "Nenhum Pix aguardando conferência.";
        items.push(empty);
      }
      orderList.replaceChildren(...items);
    } catch {
      notice.textContent = "Não foi possível consultar os pedidos Pix.";
    } finally {
      refresh.disabled = false;
    }
  }

  try {
    const { data: { user } } = await client.auth.getUser();
    const { data: allowed } = user?.app_metadata?.role === "admin"
      ? await client.rpc("is_arquivo_sombrio_admin") : { data: false };
    if (!allowed) {
      notice.textContent = "Entre pelo Painel principal com sua conta administrativa para acessar esta área.";
      return;
    }

    const [books, listing] = await Promise.all([
      client.from("miani_digital_books").select("*").order("title", { ascending: false }),
      files.list()
    ]);
    if (books.error || listing.error) throw books.error || listing.error;
    const presentFiles = new Set(listing.data.map(file => file.name));
    for (const book of books.data) addBook(book, presentFiles);
    notice.textContent = "";
    document.querySelector("#digital-workspace").hidden = false;
    document.querySelector("#digital-refresh").addEventListener("click", loadOrders);
    await loadOrders();
  } catch {
    notice.textContent = "Não foi possível carregar as configurações da MIANI.";
  }
})();
