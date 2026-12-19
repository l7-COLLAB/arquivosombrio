"use strict";
(async () => {
  const notice = document.querySelector("#digital-notice");
  const cards = [...document.querySelectorAll(".digital-book")];
  const reader = document.querySelector("#digital-reader");
  const formatPrice = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  let activeUser;
  let waitingForAccount = false;

  let refreshVersion = 0;

  const el = id => document.getElementById(id);
  const {read,save} = window.MianiReader;
  const {settings} = window.MianiReader.init(reader);
  const prose = el("prose"), sheet = el("sheet"), page = el("page");
  let currentBook, current, progressKey, renderId = 0;
  reader.oncancel = e => { e.preventDefault(); closeReader();refresh(); };
  el("prev").onclick = () => show(current-1);
  el("next").onclick = () => show(current+1);
  page.onchange = () => show(Number(page.value));
  const combo = "combo-helena-ward";
  // Accept the explicit checkout URL and legacy links from the free previews.
  const requested = new URLSearchParams(location.search).get("comprar") || location.hash.slice(1);
  const selectedCard = cards.find(card => card.id === requested);
  const checkoutMode = Boolean(selectedCard);
  if(checkoutMode){
    document.body.classList.add("miani-checkout");
    document.title="Finalizar compra | MIANI Editora";
    document.querySelector(".introduction h1").textContent="Finalizar compra";
    document.querySelector(".introduction p").textContent="Confira o livro selecionado e pague via Pix. O acesso digital será liberado na conta após a confirmação do pagamento.";
    el("checkout-navigation").hidden=false;
    el("meus-livros").hidden=true;
    el("digital-catalog-title").hidden=true;
    for(const card of cards)card.hidden=card!==selectedCard;
    for(const link of selectedCard.querySelectorAll("a")){
      if(!link.closest("[data-actions]"))link.hidden=true;
      if(link.parentElement.tagName==="P")link.parentElement.hidden=true;
    }
    const seller=el("seller-info"),help=document.querySelector(".miani-help");
    document.querySelector(".digital-books").after(help,seller);
    // Old hash links still work, but don't force the visitor to scroll past the heading.
    if(location.hash==="#"+requested)history.replaceState(null,"",location.pathname+"?comprar="+encodeURIComponent(requested));
    window.scrollTo(0,0);
  }
  const count = slug => slug === "fora-da-planta" ? 34 : 33;
  const label = (slug,n) => n===1 ? "Prólogo" : n===count(slug) ? "Epílogo" : "Capítulo "+(n-1);

  let syncTimer, pending, syncQueue=Promise.resolve();
  function device(){
    let id=localStorage.getItem("miani-device-v1");
    if(!id){id=crypto.randomUUID();localStorage.setItem("miani-device-v1",id);}
    return id;
  }
  function deviceLabel(){
    const a=navigator.userAgent;
    const browser=/Edg/.test(a)?"Edge":/Firefox|FxiOS/.test(a)?"Firefox":/Chrome|CriOS/.test(a)?"Chrome":/Safari/.test(a)?"Safari":"Navegador";
    return browser+" · "+(/iPhone/.test(a)?"iPhone":/iPad/.test(a)?"iPad":/Android/.test(a)?"Android":/Windows/.test(a)?"Windows":/Mac/.test(a)?"Mac":"Computador");
  }
  function params(){return {p_book:currentBook,p_section:current,p_device:device(),p_label:deviceLabel()};}
  function flush(){
    clearTimeout(syncTimer);
    if(!pending)return syncQueue;
    const job=pending;pending=null;
    syncQueue=syncQueue.then(async()=>{
      if(activeUser!==job.owner)return;
      const {data,error}=await client.rpc("miani_reader",job.args);
      if(error || !data?.saved) throw Error();
      if(activeUser===job.owner)window.mianiMeasure?.(client,"reading",job.args.p_book);
    }).catch(()=>{el("sync-status").textContent="Progresso salvo apenas neste navegador.";});
    return syncQueue;
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden)flush();});
  function line(parent,tag,text){
    const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;
  }
  async function library(user,orders,version){
    const shelf=el("shelf"),devices=el("devices"),history=el("history");
    [shelf,devices,history].forEach(n=>n.replaceChildren());
    el("manage").hidden=!user;
    if(!user){
      const a=line(shelf,"a","Entrar para ver meus livros ↗");
      a.href="../index.html#forum-auth-area";a.target="_blank";a.rel="noopener";
      shelf.append(button("Já entrei",refresh));return;
    }
    await flush();
    const [list,progress]=await Promise.all([
      client.from("miani_devices").select("id,label,last_seen").order("last_seen",{ascending:false}),
      client.from("miani_progress").select("book_slug,section_no,position,updated_at").eq("owner_id",user.id)
    ]);
    if(version!==refreshVersion)return;
    const approved=orders.filter(o=>o.status==="approved");
    for(const card of cards){
      const slug=card.id;
      if(slug===combo||!approved.some(o=>[slug,combo].includes(o.book_slug)))continue;
      const key="miani-section:"+user.id+":"+slug;
      const local=read(key);
      const cloud=progress.data?.find(p=>p.book_slug===slug);
      if(cloud&&(!local?.time||Date.parse(cloud.updated_at)>=local.time))
        save(key,{n:cloud.section_no,ratio:Number(cloud.position),time:Date.parse(cloud.updated_at)});
      const saved=read(key),title=card.querySelector("h2").textContent;
      const row=document.createElement("article");shelf.append(row);
      const img=card.querySelector("img").cloneNode();row.append(img);
      const body=document.createElement("div");row.append(body);
      line(body,"h3",title);
      const pct=saved?Math.min(100,Math.floor(100*(saved.n-1+(saved.ratio||0))/count(slug))):0;
      line(body,"p",saved?label(slug,saved.n)+" · "+pct+"% da leitura por seções":"Disponível para leitura");
      const bar=line(body,"progress","");bar.max=100;bar.value=pct;bar.setAttribute("aria-label","Progresso de "+title);
      body.append(button(saved?"Continuar leitura":"Começar leitura",()=>prepareReader(slug,title,key)));
    }
    if(!shelf.children.length)line(shelf,"p","Seus livros aparecerão aqui após a confirmação do Pix.");
    if(progress.error)line(shelf,"p","Não foi possível consultar o progresso da conta.");
    line(devices,"p",list.error?"Não foi possível carregar os dispositivos.":list.data.length+" de 3 vagas ocupadas. Cada navegador ou perfil conta como um dispositivo.");
    for(const d of list.data||[]){
      const row=line(devices,"div",d.label+" · "+new Date(d.last_seen).toLocaleString("pt-BR"));
      row.append(button("Remover",async()=>{
        if(!confirm("Remover este navegador da lista de leitura? A vaga ficará livre."))return;
        const {error}=await client.from("miani_devices").delete().eq("id",d.id);
        if(error)line(devices,"p","Não foi possível remover. Tente novamente.");else refresh();
      }));
    }
    for(const o of orders){
      const title=o.book_slug===combo?"Combo Helena Ward":el(o.book_slug)?.querySelector("h2")?.textContent;
      const help=line(history,"a","Atendimento e reembolso · pedido "+o.id.slice(0,8));
      help.href="./atendimento.html#solicitar";
      help.onclick=()=>{try{sessionStorage.setItem("miani-support",o.id)}catch{}};
      line(history,"p",[new Date(o.created_at).toLocaleDateString("pt-BR"),title,formatPrice.format(o.amount_cents/100),({approved:"Aprovado",pending:"Em análise",awaiting_payment:"Aguardando Pix",cancelled:"Cancelado ou devolvido",rejected:"Recusado"})[o.status]].join(" · "));
    }
    if(!orders.length)line(history,"p","Nenhuma compra registrada.");
  }
  async function show(number,offset=0,ratio=null) {
    flush();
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
      const {data,error}=await client.rpc("miani_reader",params());
      if (id!==renderId) return;
      if (error) throw error;
      if(data?.limit){
        closeReader();await refresh();
        el("manage").open=true;el("manage").scrollIntoView();
        notice.textContent="Limite de três dispositivos atingido. Remova um navegador para ler aqui.";
        return;
      }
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
      el("sync-status").textContent="";
      sheet.scrollTop=ratio==null?offset:ratio*Math.max(0,sheet.scrollHeight-sheet.clientHeight);
      sheet.onscroll=()=>{
        const position=Math.max(0,Math.min(1,sheet.scrollTop/Math.max(1,sheet.scrollHeight-sheet.clientHeight)));
        save(progressKey,{n:current,ratio:position,time:Date.now()});
        pending={owner:activeUser,args:{...params(),p_position:position}};
        clearTimeout(syncTimer);syncTimer=setTimeout(flush,650);
      };
      sheet.onscroll();
    } catch {
      if(id!==renderId) return;
      prose.textContent="Não foi possível abrir esta seção. Confira seu acesso. ";
      prose.append(button("Tentar novamente",()=>show(current,offset)));
    }
  }

  function closeReader() {
    flush();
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

  client.from("miani_supplier").select("*").maybeSingle().then(({data:d})=>{if(d)el("seller-info").prepend([d.seller,d.registration].join(" · ")+" · ")});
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
    settings();
    reader.showModal();
    const saved=read(key);
    show(Number(saved?.n)||1,Number(saved?.offset)||0,saved?.ratio);
  }

  function checkout(book,state,actions,resume=false){
    const owner=activeUser;
    const start=button(resume?"Consultar Pix":"Gerar Pix · "+formatPrice.format(book.price_cents/100),async()=>{
      start.disabled=true;
      state.textContent="Consultando o Mercado Pago…";
      try{
        const {data:identity,error:authError}=await client.auth.getUser();
        if(authError||!owner||identity.user?.id!==owner||identity.user?.is_anonymous||!identity.user?.email_confirmed_at||activeUser!==owner||!start.isConnected){
          await refresh();
          notice.textContent="Entre novamente com a conta em que deseja receber o livro.";
          return;
        }
        if(!resume)window.mianiMeasure?.(client,"start",book.slug);
        const {data,error}=await client.functions.invoke("miani-pix",{body:{
          terms:resume?undefined:"MIANI-1.0",buyer:owner,slug:book.slug,amount:book.price_cents,action:resume?"check":"create"
        }});
        if(owner!==activeUser||!start.isConnected) return;
        if([401,403].includes(error?.context?.status)){
          await client.auth.signOut({scope:"local"});
          notice.textContent="Entre novamente para gerar o Pix.";
          return;
        }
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
          if(!resume)window.mianiMeasure?.(client,"issued",book.slug);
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
    if(!resume){
      const accept=document.createElement("label"),box=document.createElement("input"),link=document.createElement("a");
      box.type="checkbox";accept.className="miani-accept";
      link.href="./atendimento.html#termos";link.target="_blank";link.rel="noopener";link.textContent="termos e reembolso ↗";
      accept.append(box," Concordo com os ",link,". Leitura online sem PDF, até três navegadores. Posso desistir em sete dias. Para corrigir, troco de conta ou de oferta antes de pagar.");
      start.disabled=true;
      box.onchange=()=>{start.disabled=!box.checked};
      start.addEventListener("click",e=>{if(!box.checked)e.stopImmediatePropagation()},true);
      actions.append(accept);
    }
    actions.append(start);
  }

  async function refresh() {
    const version = ++refreshVersion;
    try {
      const { data: { session } } = await client.auth.getSession();
      const user = session?.user?.is_anonymous ? null : session?.user;
      if (version !== refreshVersion) return;
      activeUser=user?.id;
      const [catalog, orders] = await Promise.all([
        client.from("miani_digital_books").select("slug,price_cents").eq("on_sale", true),
        user ? client.from("miani_pix_orders").select("id,book_slug,status,amount_cents,created_at").eq("buyer_id", user.id)
          .order("created_at", { ascending: false }) : { data: [] }
      ]);
      if (version !== refreshVersion) return;
      if (catalog.error || orders.error) throw catalog.error || orders.error;
      notice.textContent = "";
      if(!checkoutMode)await library(user,orders.data,version);
      if(version!==refreshVersion)return;
      waitingForAccount=false;
      for (const card of checkoutMode ? [selectedCard] : cards) {
        const slug = card.id;
        const title = card.querySelector("h2").textContent;
        const state = card.querySelector("[data-state]");
        const actions = card.querySelector("[data-actions]");
        const book = catalog.data.find(item => item.slug === slug);
        if(checkoutMode && book && card.querySelector("strong"))card.querySelector("strong").textContent="Digital · "+formatPrice.format(book.price_cents/100);
        const order = orders.data.find(item => item.book_slug === slug && !["cancelled","rejected"].includes(item.status));
        actions.replaceChildren();
        const bundle=orders.data.find(o=>o.book_slug===combo && o.status==="approved");
        const individual=orders.data.some(o=>o.book_slug!==combo && o.status==="approved");
        if(slug===combo && (bundle||individual)) {
          state.textContent=bundle ? "Os dois livros estão disponíveis na sua conta." : "Você já tem um título da série. Confira seus livros.";
          if(checkoutMode){const a=line(actions,"a","Ir para Meus livros");a.href="./leitura-online.html#meus-livros";a.className="preview-link"}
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
          checkout({slug,price_cents:order.amount_cents},state,actions,true);
        } else if (orders.data.some(o=>o.status==="awaiting_payment" && (o.book_slug===combo || slug===combo))) {
          state.textContent="Há um Pix em aberto para esta série. Consulte o pedido antes de comprar.";
          if(checkoutMode){const a=line(actions,"a","Consultar pedidos");a.href="./leitura-online.html#meus-livros";a.className="preview-link"}
        } else if (book) {
          state.textContent = formatPrice.format(book.price_cents / 100) + " via Pix";
          if (user?.email_confirmed_at && user.email) {
            state.textContent="Acesso vinculado a "+user.email+". Confira a conta antes de pagar.";
            checkout(book,state,actions);
          } else if(user) {
            waitingForAccount=true;
            state.textContent="Confirme o e-mail da sua conta e entre novamente para comprar.";
            actions.append(button("Atualizar",refresh));
          } else {
            const signIn = document.createElement("a");
            signIn.href = "../index.html#forum-auth-area";
            signIn.target = "_blank";
            signIn.rel = "noopener";
            signIn.className = "preview-link";
            waitingForAccount=true;
            if(checkoutMode)state.textContent=formatPrice.format(book.price_cents/100)+" via Pix. Entre ou crie uma conta para concluir a compra deste livro.";
            signIn.textContent = checkoutMode ? "Entrar ou criar conta para pagar ↗" : "Entrar ou criar conta ↗";
            actions.append(signIn, button(checkoutMode?"Já entrei · continuar pagamento":"Já entrei", refresh));
            if(checkoutMode)line(actions,"small","O livro ficará selecionado nesta página. Depois de entrar na outra aba, volte aqui para gerar o Pix.");
          }
        } else {
          state.textContent = "Leitura integral exclusiva para contas com compra aprovada. Venda indisponível.";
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
      ["shelf","devices","history"].forEach(id=>el(id).replaceChildren());
      cards.forEach(card=>{card.querySelector("[data-actions]").replaceChildren();card.querySelector("[data-state]").textContent="";});
      setTimeout(refresh, 0);
    }
  });
  window.addEventListener("focus",()=>{if(checkoutMode&&waitingForAccount)refresh()});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&checkoutMode&&waitingForAccount)refresh()});
  await refresh();
})();

