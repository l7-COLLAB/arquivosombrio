"use strict";
(async () => {
  const notice = document.querySelector("#digital-notice");
  const cards = [...document.querySelectorAll(".digital-book")];
  const reader = document.querySelector("#digital-reader");
  const formatPrice = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  let activeUser;

  let refreshVersion = 0;

  const el = id => document.getElementById(id);
  const defaults = {theme:"archive", font:"Georgia", size:1.16, spacing:"comfortable"};
  const prefKey = "miani-reader-v1";
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch {} };
  const save = (key,value) => { try { localStorage.setItem(key,JSON.stringify(value)); } catch {} };
  const prose = el("prose"), sheet = el("sheet"), page = el("page");
  let currentBook, current, progressKey, renderId = 0;
  function applySettings() {
    const prefs = Object.fromEntries(Object.keys(defaults).map(k => [k,el(k).value]));
    reader.dataset.theme = prefs.theme;
    prose.style.fontFamily = prefs.font + ", serif";
    prose.style.fontSize = prefs.size + "rem";
    prose.style.lineHeight = {compact:1.4,comfortable:1.75,wide:2.1}[prefs.spacing];
    save(prefKey,prefs);
  }
  function settings(values) {
    for (const k of Object.keys(defaults)) {
      el(k).value = values?.[k] || defaults[k];
      if (!el(k).value) el(k).value = defaults[k];
      el(k).oninput = applySettings;
    }
    applySettings();
  }
  el("reset").onclick = () => settings(defaults);
  el("focus-mode").onclick = e => {
    e.target.textContent = reader.classList.toggle("focus") ? "Sair do foco" : "Modo foco";
  };
  reader.oncancel = e => { e.preventDefault(); closeReader(); };
  el("prev").onclick = () => show(current-1);
  el("next").onclick = () => show(current+1);
  page.onchange = () => show(Number(page.value));
  const combo = "combo-helena-ward";
  const count = slug => slug === "fora-da-planta" ? 34 : 33;
  const label = (slug,n) => n===1 ? "Prólogo" : n===count(slug) ? "Epílogo" : "Capítulo "+(n-1);

  async function show(number,offset=0) {
    if (!reader.open) return;
    const id=++renderId;
    const total=count(currentBook);
    current=Math.max(1,Math.min(total,Math.round(number)));
    page.value=current;
    el("prev").disabled=current===1;
    el("next").disabled=current===total;
    reader.querySelector("progress").value=current/total;
    sheet.onscroll=null;
    prose.textContent="Carregando…";
    try {
      const {data,error}=await client.rpc("miani_read_section",{p_book:currentBook,p_section:current});
      if (id!==renderId) return;
      if (error) throw error;
      if (!data?.paragraphs?.length) {
        closeReader();
        cards.forEach(card=>card.querySelector("[data-actions]").replaceChildren());
        await refresh();
        notice.textContent="A leitura integral exige uma compra aprovada nesta conta.";
        return;
      }
      const heading=document.createElement("h2");
      heading.textContent=label(currentBook,current);
      prose.replaceChildren(heading,...data.paragraphs.map(text=>{
        const p=document.createElement("p");
        p.textContent=text;
        if(text==="⁂") p.style.textAlign="center";
        return p;
      }));
      sheet.scrollTop=offset;
      sheet.onscroll=()=>save(progressKey,{n:current,offset:sheet.scrollTop});
      sheet.onscroll();
    } catch {
      if(id!==renderId) return;
      prose.textContent="Não foi possível abrir esta seção. Confira seu acesso. ";
      prose.append(button("Tentar novamente",()=>show(current,offset)));
    }
  }

  function closeReader() {
    renderId++;
    sheet.onscroll=null;
    prose.replaceChildren();
    reader.close();
    reader.querySelector("details").open=false;
  }

  document.querySelector("#digital-close").addEventListener("click", () => { closeReader(); refresh(); });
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

  function prepareReader(slug,title,key) {
    currentBook=slug;
    progressKey=key;
    page.replaceChildren(...Array.from({length:count(slug)},(_,i)=>new Option(label(slug,i+1),i+1)));
    el("digital-reader-title").textContent=title;
    settings(read(prefKey)||read("as-novel-reader-v1"));
    reader.showModal();
    const saved=read(key);
    show(Number(saved?.n)||1,Number(saved?.offset)||0);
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
      if (version !== refreshVersion) return;
      activeUser=user?.id;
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
        const bundle=orders.data.find(o=>o.book_slug===combo && o.status==="approved");
        const individual=orders.data.some(o=>o.book_slug!==combo && o.status==="approved");
        if(slug===combo && (bundle||individual)) {
          state.textContent=bundle ? "Os dois livros estão disponíveis acima." : "Você já tem um título da série. Confira os livros acima.";
        } else if (slug!==combo && (order?.status==="approved" || bundle)) {
          state.textContent = "Disponível na sua conta.";
          const key="miani-section:"+user.id+":"+slug;
          const saved=read(key);
          actions.append(button(saved?.n ? "Continuar · "+label(slug,saved.n) : "Ler online", event => prepareReader(slug, title, key)));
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
          state.textContent = "Leitura integral exclusiva para contas com compra aprovada. Vendas em breve.";
        }
      }
    } catch {
      if (version === refreshVersion) {
        notice.textContent = "Não foi possível consultar as edições digitais. Tente novamente.";
      }
    }
  }

  client.auth.onAuthStateChange((event,session) => {
    if (event === "SIGNED_OUT" || (event === "SIGNED_IN" && session?.user?.id !== activeUser)) {
      closeReader();
      refreshVersion++;
      cards.forEach(card=>card.querySelector("[data-actions]").replaceChildren());
      setTimeout(refresh, 0);
    }
  });
  await refresh();
})();
