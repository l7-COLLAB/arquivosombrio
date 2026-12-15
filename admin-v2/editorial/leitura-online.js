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

  function addBook(book) {
    titles.set(book.slug, book.title);
    const group = document.createElement("section");
    const title = document.createElement("h3");
    title.textContent = book.title;
    const fileState = document.createElement("p");
    fileState.textContent = book.slug==="combo-helena-ward" ? "Libera os dois livros da série." : "Leitura por capítulos no site.";
    const form = document.createElement("form");
    const price = field(form, "Preço em reais", {
      type: "number", min: "0.01", max: "10000", step: "0.01",
      value: book.price_cents == null ? "" : (book.price_cents / 100).toFixed(2)
    });
    const sale = field(form, "Venda disponível", { type: "checkbox", checked: book.on_sale });
    const save = control("Salvar configuração", "submit");
    const feedback = document.createElement("p");
    feedback.setAttribute("role", "status");
    form.append(save, feedback);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const amount = price.value === "" ? null : Math.round(price.valueAsNumber * 100);
      if (sale.checked && !amount) {
        feedback.textContent = "Informe o preço antes de ativar.";
        return;
      }
      if (sale.checked && !book.on_sale && !window.confirm("Disponibilizar esta edição via Mercado Pago pelo valor informado?")) return;
      save.disabled = true;
      try {
        const { data, error } = await client.from("miani_digital_books").update({
          price_cents: amount, on_sale: sale.checked
        }).eq("slug", book.slug).select("on_sale").single();
        if (error) throw error;
        book.on_sale = data.on_sale;
        feedback.textContent = data.on_sale ? "Venda disponível." : "Configuração salva. Venda pausada.";
      } catch (error) {
        feedback.textContent = error.message?.includes("Edição incompleta")
          ? "Confira os capítulos antes de ativar a venda."
          : "Não foi possível salvar. Confira os dados e tente novamente.";
      } finally {
        save.disabled = false;
      }
    });

    group.append(title, fileState, form);
    offers.append(group);
  }

  async function loadOrders() {
    const refresh = document.querySelector("#digital-refresh");
    refresh.disabled = true;
    try {
      const { data, error } = await client.from("miani_pix_orders")
        .select("id,book_slug,amount_cents,status,mp_order_id,created_at")
        .order("created_at",{ascending:false}).limit(100);
      if (error) throw error;
      const items = data.map(order => {
        const row = document.createElement("li");
        const summary = document.createElement("p");
        summary.textContent = (titles.get(order.book_slug) || order.book_slug) + " · "
          + money.format(order.amount_cents / 100) + " · " + ({approved:"Aprovado",awaiting_payment:"Aguardando Pix",cancelled:"Encerrado"}[order.status]||order.status) + " · " + (order.mp_order_id||order.id);
        row.append(summary);
        return row;
      });
      if (items.length === 0) {
        const empty = document.createElement("li");
        empty.textContent = "Nenhum pedido registrado.";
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

    const books=await client.from("miani_digital_books").select("*").order("title",{ascending:false});
    if(books.error) throw books.error;
    for(const book of books.data) addBook(book);
    notice.textContent = "";
    document.querySelector("#digital-workspace").hidden = false;
    document.querySelector("#digital-refresh").addEventListener("click", loadOrders);
    const get=id=>document.getElementById(id);
    const supplier=get("supplier");
    const {data:published,error:problem}=await client.from("miani_supplier").select("*").maybeSingle();
    if(published)for(const k of ["seller","registration"])supplier.elements[k].value=published[k];
    if(problem) supplier.querySelector("p:last-child").textContent="Falha ao carregar os dados.";
    supplier.onsubmit=async e=>{
      e.preventDefault();
      if(!confirm("Publicar estes dados, inclusive CPF ou CNPJ, para qualquer visitante?"))return;
      const {error}=await client.from("miani_supplier").upsert({singleton:true,...Object.fromEntries(new FormData(supplier))});
      supplier.querySelector("p:last-child").textContent=error?"Falha ao publicar.":"Dados publicados.";
    };
    async function queue(){
      const out=get("support"),note=get("queue");
      const {data,error}=await client.from("miani_support").select("*,miani_pix_orders(book_slug,amount_cents,status,mp_order_id)").order("answered_at",{ascending:false,nullsFirst:true}).order("created_at");
      if(error){note.textContent="Falha ao atualizar a fila.";return}
      const priority = ticket => !ticket.answered_at && ["Reembolso", "Arrependimento"].includes(ticket.topic);
      const pending = data.filter(t => !t.answered_at);
      note.textContent = pending.length + " aguardando resposta · " +
        pending.filter(priority).length + " com prioridade financeira · " + new Date().toLocaleString("pt-BR");
      out.replaceChildren();
      for (const t of data.sort((a, b) => Number(priority(b)) - Number(priority(a)))) {
        const a=document.createElement("article"),o=t.miani_pix_orders;
        if (priority(t)) {
          const tag = document.createElement("strong");
          tag.textContent = "Prioridade financeira";
          a.append(tag);
        }
        const line=s=>{const p=document.createElement("p");p.textContent=s;a.append(p)};
        line(t.topic+" · "+new Date(t.created_at).toLocaleString("pt-BR")+" · "+(t.answered_at?"Respondido":"Responder até "+new Date(Date.parse(t.created_at)+432000000).toLocaleString("pt-BR")));
        line("Protocolo "+t.id+" · Conta "+t.buyer);
        if(t.order_id)line("Pedido "+t.order_id);
        if(o)line([o.book_slug,money.format(o.amount_cents/100),o.status,o.mp_order_id].join(" · "));
        line(t.message);
        if(t.answered_at)line(new Date(t.answered_at).toLocaleString("pt-BR")+" · "+t.response);
        else{
          const reply=document.createElement("textarea"),send=document.createElement("button");
          reply.maxLength=3000;reply.rows=4;reply.setAttribute("aria-label","Resposta ao leitor");
          send.textContent="Publicar resposta na conta";
          send.onclick=async()=>{
            if(!reply.value.trim()||!confirm("Publicar esta resposta definitiva para o leitor?"))return;
            send.disabled=true;
            const r=await client.rpc("miani_respond",{p_ticket:t.id,p_message:reply.value.trim()});
            if(!r.data||r.error){send.disabled=false;line("Resposta não confirmada. Atualize a fila.");return}
            send.replaceWith("Resposta publicada.");reply.readOnly=true;
          };
          a.append(reply,send);
        }
        out.append(a);
      }
    }
    get("reload").onclick=queue;
    await Promise.all([queue(),loadOrders()]);
  } catch {
    notice.textContent = "Não foi possível carregar as configurações da MIANI.";
  }
})();
