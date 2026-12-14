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
        cards.forEach(card=>{card.querySelector("[data-actions]").replaceChildren();card.querySelector("[data-state]").textContent="";});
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

  function checkout(book,state,actions,resume=false){
    const owner=activeUser;
    const start=button(resume?"Consultar Pix":book.trial?"Gerar Pix de R$ 1,00":"Gerar Pix",async()=>{
      start.disabled=true;
      state.textContent="Consultando o Mercado Pago…";
      try{
        const {data,error}=await client.functions.invoke("miani-pix",{body:{
          slug:book.slug,amount:book.price_cents,action:resume?"check":book.trial?"private_trial":"create"
        }});
        if(owner!==activeUser||!start.isConnected) return;
        if(error) throw error;
        if(["approved","cancelled"].includes(data.status)) return refresh();
        if(data.status==="retry"){
          state.textContent="Retome o pedido para recuperar o código Pix.";
          actions.replaceChildren();
          checkout(book,state,actions);
          return;
        }
        actions.replaceChildren();
        state.textContent="Aguardando confirmação do Mercado Pago. Se já pagou, não repita o Pix.";
        if(data.code){
          const label=document.createElement("p");
          label.textContent="Pix · "+formatPrice.format(data.amount/100);
          const input=document.createElement("textarea");
          input.readOnly=true;
          input.value=data.code;
          input.style.width="100%";
          input.setAttribute("aria-label","Pix Copia e Cola");
          actions.append(label);
          if(data.image){
            const qr=document.createElement("img");
            qr.src="data:image/png;base64,"+data.image;
            qr.alt="QR Code do Pix";
            qr.style.maxWidth="240px";
            actions.append(qr);
          }
          const copy=button("Copiar código Pix",async()=>{
            try{await navigator.clipboard.writeText(input.value);copy.textContent="Código copiado";}
            catch{input.focus();input.select();copy.textContent="Copie o código selecionado";}
          });
          actions.append(input,copy);
        }
        const check=button("Atualizar pagamento",refresh);
        actions.append(check);
        let tries=0;
        const poll=async()=>{
          if(!check.isConnected||owner!==activeUser||++tries>120) return;
          if(!document.hidden){
            const {data:rows}=await client.from("miani_pix_orders").select("status")
              .eq("buyer_id",owner).eq("book_slug",book.slug).eq("status","approved");
            if(rows?.length&&check.isConnected) return refresh();
          }
          setTimeout(poll,6000);
        };
        setTimeout(poll,6000);
      }catch{
        if(start.isConnected) state.textContent="Não foi possível consultar o Pix. Confira seu pedido antes de tentar novamente. Se pagou, não repita o pagamento.";
      }finally{ start.disabled=false; }
    });
    actions.append(start);
  }

  async function refresh() {
    const version = ++refreshVersion;
    try {
      const { data: { session } } = await client.auth.getSession();
      const user = session?.user?.is_anonymous ? null : session?.user;
      if (version !== refreshVersion) return;
      activeUser=user?.id;
      const trialLink=new URLSearchParams(location.search).get("oferta")==="teste-pix";
      const [catalog, orders, trial] = await Promise.all([
        client.from("miani_digital_books").select("slug,price_cents").eq("on_sale", true),
        user ? client.from("miani_pix_orders").select("id,book_slug,status,amount_cents").eq("buyer_id", user.id)
          .neq("status", "cancelled").order("created_at", { ascending: false }) : { data: [] },
        trialLink && user?.app_metadata?.role==="admin" ?
          client.from("miani_private_trial").select("expires_at").eq("buyer_id",user.id) : {data:[]}
      ]);
      if (version !== refreshVersion) return;
      if (catalog.error || orders.error) throw catalog.error || orders.error;
      notice.textContent = "";
      for (const card of cards) {
        const slug = card.id;
        const title = card.querySelector("h2").textContent;
        const state = card.querySelector("[data-state]");
        const actions = card.querySelector("[data-actions]");
        const trialCard=trialLink && slug==="os-dias-de-outubro";
        const trialAllowed=trialCard && user?.app_metadata?.role==="admin" && trial.data?.length===1;
        const price=card.querySelector("strong");
        if(trialCard && price) price.textContent=trialAllowed?"Teste privado · R$ 1,00":"Digital · R$ 25,89";
        const book = catalog.data.find(item => item.slug === slug);
        const order = orders.data.find(item => item.book_slug === slug && item.status !== "rejected");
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
          state.textContent = "Pix iniciado · "+formatPrice.format(order.amount_cents/100);
          checkout({slug,price_cents:order.amount_cents,trial:trialAllowed && order.amount_cents===100},state,actions,true);
        } else if (trialCard) {
          if(trialAllowed){
            state.textContent="Pagamento real único. Após a aprovação, o Livro I será liberado nesta conta. Oferta válida até "+new Date(Date.parse(trial.data[0].expires_at)-1).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})+".";
            checkout({slug,price_cents:100,trial:true},state,actions);
          } else if(!user){
            state.textContent="Entre com a conta autorizada para consultar a oferta privada.";
            const login=document.createElement("a");
            login.href="../index.html#forum-auth-area";
            login.target="_blank";
            login.rel="noopener";
            login.textContent="Entrar no Arquivo Sombrio ↗";
            actions.append(login,button("Já entrei",refresh));
          } else {
            state.textContent="Oferta privada indisponível para esta conta ou fora do prazo.";
          }
        } else if (book) {
          state.textContent = formatPrice.format(book.price_cents / 100) + " via Pix";
          if (user) {
            checkout(book,state,actions);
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
