/* E-books PDF da série Helena Ward: compra (Mercado Pago) e biblioteca em Meu Arquivo.
   O preço e o acesso são decididos no servidor. Este arquivo só chama as funções. */
(function () {
    "use strict";

    var SUPABASE_URL = "https://iuhotznurbyujzbyhizf.supabase.co";
    var SUPABASE_KEY = "sb_publishable_bpAZ5EhYLIuVoE4Q97s_-A_XQwwRxUj";
    var SDK = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.116.0";
    var BOOKS = {
        "os-dias-de-outubro": { titulo: "Os Dias de Outubro", serie: "Helena Ward · Livro I", capa: "/img/helena-ward/capa-os-dias-de-outubro.webp" },
        "fora-da-planta": { titulo: "Fora da Planta", serie: "Helena Ward · Livro II", capa: "/img/helena-ward/capa-fora-da-planta.webp" }
    };
    var clientPromise = null;

    function getClient() {
        if (typeof window.obterClienteSupabase === "function") return window.obterClienteSupabase();
        if (clientPromise) return clientPromise;
        clientPromise = new Promise(function (resolve, reject) {
            function make() {
                resolve(window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }));
            }
            if (window.supabase && window.supabase.createClient) return make();
            var s = document.createElement("script");
            s.src = SDK;
            s.onload = make;
            s.onerror = function () { reject(new Error("sdk")); };
            document.head.appendChild(s);
        });
        return clientPromise;
    }

    async function callFn(name, slug) {
        var client = await getClient();
        var sess = await client.auth.getSession();
        var token = sess && sess.data && sess.data.session && sess.data.session.access_token;
        if (!token) return { status: 401, data: {} };
        var res = await fetch(SUPABASE_URL + "/functions/v1/" + name, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token, "apikey": SUPABASE_KEY },
            body: JSON.stringify({ slug: slug })
        });
        var data = await res.json().catch(function () { return {}; });
        return { status: res.status, data: data };
    }

    function note(el, msg) {
        var n = el.parentNode.querySelector(".ebook-msg");
        if (!n) { n = document.createElement("div"); n.className = "ebook-msg"; n.setAttribute("role", "status"); n.style.cssText = "margin-top:8px;font-size:13px;color:#D8C9AD;text-align:center"; el.parentNode.insertBefore(n, el.nextSibling); }
        n.textContent = msg;
    }

    /* ---------- página /helena-ward ---------- */
    function bindBuyButtons() {
        var buttons = document.querySelectorAll("[data-ebook-buy]");
        if (!buttons.length) return;
        buttons.forEach(function (btn) {
            btn.addEventListener("click", async function (ev) {
                ev.preventDefault();
                if (btn.dataset.busy) return;
                var slug = btn.getAttribute("data-ebook-buy");
                btn.dataset.busy = "1";
                var label = btn.textContent;
                btn.textContent = "Abrindo pagamento...";
                try {
                    var r = await callFn("ebook-checkout", slug);
                    if (r.status === 401) {
                        note(btn, "Entre na sua conta para comprar. Depois volte a esta página.");
                        window.location.href = "/index.html?login=1";
                        return;
                    }
                    if (r.status === 409) { window.location.href = "/meu-arquivo.html#meus-livros"; return; }
                    if (r.data && r.data.url && /^https:\/\/(www\.)?mercadopago\.com(\.br)?\//.test(r.data.url)) {
                        window.location.href = r.data.url;
                        return;
                    }
                    note(btn, (r.data && r.data.error) || "Não foi possível iniciar o pagamento. Tente novamente.");
                } catch (e) {
                    note(btn, "Sem conexão. Tente novamente.");
                } finally {
                    delete btn.dataset.busy;
                    btn.textContent = label;
                }
            });
        });
        if (/pagamento=falhou/.test(location.search)) {
            note(buttons[0], "O pagamento não foi concluído. Nada foi cobrado.");
        }
    }

    /* ---------- Meu Arquivo: Meus livros ---------- */
    async function mountLibrary() {
        var host = document.getElementById("meus-livros");
        if (!host) return;
        var client = await getClient();
        var sess = await client.auth.getSession();
        if (!sess.data || !sess.data.session) return;
        var rows = await client.from("ebook_entitlements").select("product_slug,granted_at");
        var owned = (rows.data || []).filter(function (r) { return BOOKS[r.product_slug]; });
        var param = new URLSearchParams(location.search).get("livro");
        if (!owned.length && !param) return;

        host.hidden = false;
        host.textContent = "";
        var title = document.createElement("h2");
        title.textContent = "Meus livros";
        title.style.cssText = "font-family:'Cinzel',serif;color:#D8C9AD;margin:0 0 6px";
        host.appendChild(title);

        if (param && !owned.length) {
            var p = document.createElement("p");
            p.style.cssText = "color:#D8C9AD;opacity:.85";
            p.textContent = param === "pendente"
                ? "Pagamento pendente. Seu livro aparece aqui assim que o Mercado Pago confirmar."
                : "Pagamento recebido. Estamos confirmando; atualize esta página em alguns instantes.";
            host.appendChild(p);
        }

        owned.forEach(function (r) {
            var b = BOOKS[r.product_slug];
            var card = document.createElement("div");
            card.style.cssText = "display:flex;gap:14px;align-items:center;background:#171A1E;border:1px solid #353535;padding:12px;margin-top:12px";
            var img = document.createElement("img");
            img.src = b.capa; img.alt = "Capa de " + b.titulo; img.width = 64; img.height = 96; img.style.cssText = "width:64px;height:96px;object-fit:cover";
            var info = document.createElement("div");
            info.style.cssText = "flex:1;color:#F2EFE6";
            var t = document.createElement("strong"); t.textContent = b.titulo;
            var s = document.createElement("div"); s.textContent = b.serie; s.style.cssText = "font-size:13px;opacity:.7";
            info.appendChild(t); info.appendChild(s);
            var dl = document.createElement("button");
            dl.type = "button"; dl.textContent = "Baixar PDF";
            dl.style.cssText = "background:#80272D;color:#F2EFE6;border:0;padding:12px 16px;font-weight:700;cursor:pointer";
            dl.addEventListener("click", async function () {
                dl.disabled = true; dl.textContent = "Preparando...";
                try {
                    var d = await callFn("ebook-download", r.product_slug);
                    if (d.data && d.data.url) { window.location.href = d.data.url; }
                    else { alert((d.data && d.data.error) || "Não foi possível baixar agora."); }
                } catch (e) { alert("Sem conexão. Tente novamente."); }
                dl.disabled = false; dl.textContent = "Baixar PDF";
            });
            card.appendChild(img); card.appendChild(info); card.appendChild(dl);
            host.appendChild(card);
        });
        var legal = document.createElement("p");
        legal.style.cssText = "font-size:12px;opacity:.6;margin-top:12px;color:#D8C9AD";
        legal.textContent = "Uso pessoal. Proibida a redistribuição do arquivo. © 2026 Letícia Sandri, MIANI Editora.";
        host.appendChild(legal);
    }

    document.addEventListener("DOMContentLoaded", function () {
        bindBuyButtons();
        mountLibrary().catch(function () {});
    });
})();
