/* ==========================================================================
   ARQUIVO SOMBRIO
   SCRIPT PRINCIPAL — NAVEGAÇÃO, ACERVO, FÓRUM E ADMINISTRAÇÃO
   ========================================================================== */

"use strict";


/* ==========================================================================
   SUPABASE
   ========================================================================== */

const SUPABASE_URL =
    "https://iuhotznurbyujzbyhizf.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_bpAZ5EhYLIuVoE4Q97s_-A_XQwwRxUj";

const SUPABASE_SDK_URL =
    "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.116.0";

const TURNSTILE_SITE_KEY =
    "0x4AAAAAAEnNLBi2BDt_aJkF";


let clienteSupabase = null;
let promessaClienteSupabase = null;
let promessaSupabaseSDK = null;
let casosSupabase = window.ArquivoListagens?.read("Casos") || [];
let livrosSupabase = [];
// A listagem pública usa a mesma fotografia de dados do build.
 // Na rota de leitura ?id=, o texto integral continua vindo do Supabase.
let periciasSupabase = new URLSearchParams(location.search).has("id")
    ? [] : (window.ArquivoListagens?.read("pericias") || []);

/* =========================================================
   CLOUDFLARE TURNSTILE
   ========================================================= */

const TURNSTILE_SDK_URL =
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let promessaTurnstileSDK = null;


function carregarTurnstileSDK() {

    if (window.turnstile) {
        return Promise.resolve(
            window.turnstile
        );
    }

    if (promessaTurnstileSDK) {
        return promessaTurnstileSDK;
    }

    promessaTurnstileSDK =
        new Promise(
            (resolve, reject) => {

                let finalizado = false;

                const finalizar =
                    (acao, valor) => {

                        if (finalizado) {
                            return;
                        }

                        finalizado = true;
                        window.clearTimeout(
                            temporizadorCarregamento
                        );
                        acao(valor);
                    };

                const script =
                    document.createElement(
                        "script"
                    );

                script.src =
                    TURNSTILE_SDK_URL;

                script.async = true;
                script.defer = true;

                const temporizadorCarregamento =
                    window.setTimeout(
                        () => {

                            script.remove();

                            finalizar(
                                reject,
                                new Error(
                                    "A proteção de segurança não carregou. Desative o bloqueador de anúncios para este site e tente novamente."
                                )
                            );
                        },
                        15000
                    );

                script.onload = () => {

                    if (window.turnstile) {

                        finalizar(
                            resolve,
                            window.turnstile
                        );

                        return;
                    }

                    finalizar(
                        reject,
                        new Error(
                            "Cloudflare Turnstile não foi carregado."
                        )
                    );
                };

                script.onerror = () => {

                    finalizar(
                        reject,
                        new Error(
                            "Não foi possível carregar a proteção anti-bot. Desative o bloqueador de anúncios para este site e tente novamente."
                        )
                    );
                };

                document.head.appendChild(
                    script
                );

            }
        );

    promessaTurnstileSDK.catch(
        () => {
            promessaTurnstileSDK = null;
        }
    );

    return promessaTurnstileSDK;
}


// Share an in-progress challenge; never open competing security dialogs.
let promessaVerificacaoTurnstile = null;
function obterTokenTurnstile() {
    if (promessaVerificacaoTurnstile) return promessaVerificacaoTurnstile;
    promessaVerificacaoTurnstile = carregarTurnstileSDK().then(turnstile => new Promise((resolve, reject) => {
        const anterior = document.activeElement;
        const container = document.createElement("div");
        container.id = "arquivo-sombrio-turnstile";
        container.setAttribute("role", "dialog");
        container.setAttribute("aria-modal", "true");
        container.setAttribute("aria-label", "Verificação de segurança");
        container.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.96);color:#eee;font:14px/1.5 Arial,sans-serif;text-align:center";
        const aviso = document.createElement("p");
        aviso.textContent = "Conclua a verificação de segurança abaixo. Você tem até 2 minutos.";
        // The widget owns an empty element, separate from instructions and controls.
        const widget = document.createElement("div");
        const cancelar = document.createElement("button");
        cancelar.type = "button";
        cancelar.textContent = "Voltar ao formulário";
        cancelar.style.cssText = "margin-top:20px;padding:12px 18px;background:#211b16;border:1px solid #b59970;color:#fff;cursor:pointer;font:14px Arial,sans-serif";
        container.append(aviso, widget, cancelar);
        document.body.appendChild(container);
        let widgetId = null, terminado = false, temporizador = null;
        const limpar = () => {
            clearTimeout(temporizador);
            document.removeEventListener("keydown", onEsc);
            if (widgetId !== null) { try { turnstile.remove(widgetId); } catch (_) {} }
            container.remove();
            if (anterior?.isConnected) anterior.focus();
        };
        const finalizar = (erro, token) => {
            if (terminado) return;
            terminado = true;
            limpar();
            if (erro) reject(erro); else resolve(token);
        };
        const falhar = (mensagem, codigo) => {
            const erro = new Error(mensagem);
            erro.code = codigo;
            finalizar(erro);
        };
        const voltar = () => falhar("Verificação cancelada. Seus dados continuam no formulário; tente novamente quando desejar.", "captcha_cancelled");
        function onEsc(event) { if (event.key === "Escape") voltar(); }
        document.addEventListener("keydown", onEsc);
        cancelar.addEventListener("click", voltar);
        temporizador = setTimeout(() => falhar("O prazo de 2 minutos para a verificação terminou. Seus dados foram mantidos; tente novamente.", "captcha_timeout"), 120000);
        try {
            widgetId = turnstile.render(widget, {
                sitekey: TURNSTILE_SITE_KEY,
                theme: "dark",
                language: "pt-BR",
                callback: token => {
                    if (!token) return falhar("A verificação não retornou uma confirmação válida. Tente novamente.", "captcha_empty");
                    finalizar(null, token);
                },
                "error-callback": codigo => {
                    const referencia = /^\d{3,6}$/.test(String(codigo)) ? ` (código ${codigo})` : "";
                    falhar("A verificação de segurança falhou" + referencia + ". Confira sua conexão e permita a proteção do Cloudflare neste site antes de tentar novamente.", "captcha_failed");
                    return true;
                },
                "expired-callback": () => falhar("A verificação de segurança expirou. Tente novamente para obter uma nova confirmação.", "captcha_expired"),
                "timeout-callback": () => falhar("A verificação de segurança demorou demais. Confira sua conexão e tente novamente.", "captcha_timeout")
            });
            // Also clean up if a provider callback ran synchronously during render.
            if (terminado && widgetId !== null) { try { turnstile.remove(widgetId); } catch (_) {} }
        } catch (_) {
            falhar("Não foi possível abrir a verificação de segurança. Recarregue a página e tente novamente.", "captcha_render");
        }
    })).finally(() => { promessaVerificacaoTurnstile = null; });
    return promessaVerificacaoTurnstile;
}


/* ==========================================================================
   CONFIGURAÇÕES
   ========================================================================== */

const CONFIG = {

    STORAGE_CASOS:
        "arquivo_sombrio_casos",

    STORAGE_LIVROS:
        "arquivo_sombrio_livros",

    STORAGE_COMENTARIOS:
        "arquivo_sombrio_comentarios",

    STORAGE_SUGESTOES:
        "arquivo_sombrio_sugestoes"

};


/* ==========================================================================
   LIVROS INICIAIS
   ========================================================================== */

const livrosIniciais = [

    {

        id: 1,

        titulo:
            "Casos de Rotina: Perícia Forense em Ação",

        autor:
            "Dr. A. Forense",

        ano:
            2024,

        editora:
            "Arquivo Sombrio",

        capa:
            "imagens/livros/pericia.jpg",

        descricao:
            "Uma introdução aos métodos científicos utilizados na análise de vestígios e cenas de crime.",

        tag:
            "PERÍCIA & CRIMINOLOGIA",

        recomendado:
            true,

        criadoEm:
            "2026-01-01T12:00:00.000Z"

    },

    {

        id: 2,

        titulo:
            "Compêndio de Lendas Urbanas e Mitos",

        autor:
            "H. P. Silva",

        ano:
            2023,

        editora:
            "Arquivo Sombrio",

        capa:
            "imagens/livros/lendas.jpg",

        descricao:
            "Uma compilação sobre a origem histórica de mitos, lendas urbanas e folclore obscuro.",

        tag:
            "FOLCLORE & MISTÉRIOS",

        recomendado:
            true,

        criadoEm:
            "2026-01-02T12:00:00.000Z"

    }

];


/* ==========================================================================
   INICIALIZAÇÃO
   ========================================================================== */

document.addEventListener(
    "DOMContentLoaded",
    () => {

        inicializarMenuMobile();

        inicializarFiltrosForenses();

        inicializarNavegacaoInterna();

        // Templates share hidden sections. Fetch only collections used by this page.
        const home = document.body.classList.contains("home-page");
        const forensic = document.body.classList.contains("forensic-page");
        if (home || forensic || document.body.classList.contains("archive-page")) {
            carregarCasosSupabase(true);
        }
        if (home || forensic) carregarPericiasSupabase(true);
        if (home) carregarLivrosSupabase();

        inicializarForum();

        // Formulário de sugestões inicializado por js/public-suggestion.js.

        inicializarAdmin();

        inicializarModais();

    }
);


/* ==========================================================================
   SUPABASE / AUTENTICAÇÃO
   ========================================================================== */

function carregarSupabaseSDK() {

    if (
        window.supabase &&
        typeof window.supabase.createClient ===
            "function"
    ) {

        return Promise.resolve();

    }


    if (promessaSupabaseSDK) {

        return promessaSupabaseSDK;

    }


    promessaSupabaseSDK =
        new Promise(
            (resolve, reject) => {

                let encerrado = false;

                const encerrar = (acao, valor) => {
                    if (encerrado) return;
                    encerrado = true;
                    window.clearTimeout(tempoLimite);
                    acao(valor);
                };

                const tempoLimite =
                    window.setTimeout(
                        () => encerrar(
                            reject,
                            new Error(
                                "O Supabase demorou demais para carregar. Atualize a página e tente novamente."
                            )
                        ),
                        15000
                    );

                const scriptExistente =
                    document.querySelector(
                        'script[data-arquivo-sombrio-supabase="true"]'
                    );


                if (scriptExistente) {

                    scriptExistente
                        .addEventListener(
                            "load",
                            () => encerrar(resolve),
                            {
                                once: true
                            }
                        );

                    scriptExistente
                        .addEventListener(
                            "error",
                            () =>
                                encerrar(
                                    reject,
                                    new Error(
                                        "Falha ao carregar o Supabase."
                                    )
                                ),
                            {
                                once: true
                            }
                        );

                    return;
                }


                const script =
                    document.createElement(
                        "script"
                    );


                script.src =
                    SUPABASE_SDK_URL;

                script.async =
                    true;

                script.dataset
                    .arquivoSombrioSupabase =
                    "true";


                script.addEventListener(
                    "load",
                    () => encerrar(resolve),
                    {
                        once: true
                    }
                );


                script.addEventListener(
                    "error",
                    () =>
                        encerrar(
                            reject,
                            new Error(
                                "Falha ao carregar o Supabase."
                            )
                        ),
                    {
                        once: true
                    }
                );


                document.head.appendChild(
                    script
                );

            }
        );


    return promessaSupabaseSDK;
}


/* ==========================================================================
   OBTER CLIENTE SUPABASE
   ========================================================================== */

async function obterClienteSupabase() {

    if (window.arquivoAdminSupabaseClient) {

        clienteSupabase =
            window.arquivoAdminSupabaseClient;

        return clienteSupabase;

    }

    if (clienteSupabase) {

        return clienteSupabase;

    }

    if (promessaClienteSupabase) {

        return promessaClienteSupabase;

    }

    promessaClienteSupabase =
        (async () => {

            await carregarSupabaseSDK();

            if (
                !window.supabase ||
                typeof window.supabase.createClient !==
                    "function"
            ) {

                throw new Error(
                    "A biblioteca do Supabase não ficou disponível."
                );

            }

            const opcoesAuth = {

                persistSession:
                    true,

                autoRefreshToken:
                    true,

                detectSessionInUrl:
                    true

            };

            clienteSupabase =
                window.supabase.createClient(
                    SUPABASE_URL,
                    SUPABASE_PUBLISHABLE_KEY,
                    {

                        auth: opcoesAuth

                    }
                );

            return clienteSupabase;

        })();

    try {

        return await promessaClienteSupabase;

    } catch (erro) {

        promessaClienteSupabase = null;

        throw erro;

    }

}


/* ==========================================================================
   OBTER SESSÃO ADMINISTRATIVA
   ========================================================================== */

async function obterSessaoAdmin() {

    try {

        const supabaseClient =
            await obterClienteSupabase();


        const {
            data,
            error
        } =
            await Promise.race([
                supabaseClient
                    .auth
                    .getSession(),
                new Promise((_, reject) =>
                    window.setTimeout(
                        () => reject(
                            new Error(
                                "A verificação da sessão demorou demais."
                            )
                        ),
                        10000
                    )
                )
            ]);


        if (error) {

            console.warn(
                "Não foi possível verificar a sessão:",
                error
            );

            return null;

        }


        const sessao =
            data?.session;


        if (!sessao?.user) {

            return null;

        }


        const usuario =
            sessao.user;


        const role =
            usuario
                .app_metadata
                ?.role;


        if (
            role !==
            "admin"
        ) {

            console.warn(
                "Acesso administrativo negado."
            );

            return null;

        }


        return sessao;


    } catch (erro) {

        console.error(
            "Falha ao validar a sessão administrativa:",
            erro
        );

        return null;

    }

}


/* ==========================================================================
   SAIR DA ÁREA ADMINISTRATIVA
   ========================================================================== */

async function sairAdmin() {

    try {

        const supabaseClient =
            await obterClienteSupabase();


        await supabaseClient
            .auth
            .signOut();


    } catch (erro) {

        console.warn(
            "Não foi possível encerrar a sessão no Supabase.",
            erro
        );

    }


    if (window.ARQUIVO_ADMIN_PAINEL_DIRETO) {

        window.location.replace(
            "admin.html?logout=1"
        );

        return;
    }


    document
        .getElementById(
            "admin-manager"
        )
        ?.classList.remove(
            "active"
        );


    if (window.ARQUIVO_ADMIN_CAPTCHA_ATIVO) {

        document.body.classList.remove(
            "admin-dashboard-open"
        );

        const modal =
            document.getElementById(
                "modal-admin"
            );

        if (modal) {
            modal.hidden = false;
            modal.classList.add("active");
            modal.setAttribute("aria-hidden", "false");
        }

        if (
            typeof window.arquivoAdminCaptchaReset ===
                "function"
        ) {
            window.arquivoAdminCaptchaReset();
        }

    }


    fecharFormularioAdmin();

}


/* ==========================================================================
   UTILITÁRIOS
   ========================================================================== */

function lerStorage(chave) {

    try {

        const valor =
            localStorage.getItem(
                chave
            );


        if (!valor) {

            return [];

        }


        const dados =
            JSON.parse(
                valor
            );


        return Array.isArray(
            dados
        )
            ? dados
            : [];


    } catch (erro) {

        console.warn(
            `Não foi possível ler o armazenamento "${chave}".`,
            erro
        );


        return [];

    }

}


function salvarStorage(
    chave,
    dados
) {

    try {

        localStorage.setItem(
            chave,
            JSON.stringify(
                dados
            )
        );


        return true;


    } catch (erro) {

        console.error(
            `Não foi possível salvar "${chave}".`,
            erro
        );


        alert(
            "Não foi possível salvar os dados neste navegador."
        );


        return false;

    }

}


function escaparHTML(valor) {

    if (
        valor === null ||
        valor === undefined
    ) {

        return "";

    }


    return String(
        valor
    )
        .replace(
            /&/g,
            "&amp;"
        )
        .replace(
            /</g,
            "&lt;"
        )
        .replace(
            />/g,
            "&gt;"
        )
        .replace(
            /"/g,
            "&quot;"
        )
        .replace(
            /'/g,
            "&#039;"
        );

}


function normalizarEvidencias(
    evidencias
) {

    if (
        Array.isArray(
            evidencias
        )
    ) {

        return evidencias
            .map(
                item =>
                    String(
                        item
                    ).trim()
            )
            .filter(
                Boolean
            );

    }


    if (
        typeof evidencias ===
        "string"
    ) {

        return evidencias
            .split(
                "\n"
            )
            .map(
                item =>
                    item.trim()
            )
            .filter(
                Boolean
            );

    }


    return [];

}


function obterCasosIniciais() {

    if (
        typeof casosArquivo !==
            "undefined" &&
        Array.isArray(
            casosArquivo
        )
    ) {

        return casosArquivo;

    }


    return [];

}


/* ==========================================================================
   UPLOADS — SUPABASE STORAGE
   ========================================================================== */

const STORAGE_BUCKET_IMAGENS =
    "imagens";

const STORAGE_BUCKET_DOCUMENTOS =
    "documentos";


function limparNomeArquivo(
    nome
) {

    const partes =
        String(
            nome ||
            "arquivo"
        ).split(
            "."
        );


    const extensao =
        partes.length > 1
            ? partes
                .pop()
                .toLowerCase()
            : "";


    const base =
        partes
            .join(
                "."
            )
            .normalize(
                "NFD"
            )
            .replace(
                /[\u0300-\u036f]/g,
                ""
            )
            .replace(
                /[^a-zA-Z0-9_-]+/g,
                "-"
            )
            .replace(
                /^-+|-+$/g,
                ""
            )
            .toLowerCase() ||
        "arquivo";


    return extensao
        ? `${base}.${extensao}`
        : base;

}


function criarCaminhoStorage(
    pasta,
    arquivo
) {

    const nomeSeguro =
        limparNomeArquivo(
            arquivo.name
        );


    const identificador =
        `${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 9)}`;


    return `${pasta}/${identificador}-${nomeSeguro}`;

}


async function exigirSessaoAdminUpload() {

    const sessao =
        await obterSessaoAdmin();


    if (!sessao) {

        throw new Error(
            "Sua sessão administrativa expirou. Entre novamente na área restrita."
        );

    }


    return sessao;

}


async function enviarArquivoStorage(
    bucket,
    pasta,
    arquivo
) {

    if (!arquivo) {

        throw new Error(
            "Nenhum arquivo foi selecionado."
        );
    }

    await exigirSessaoAdminUpload();

    const supabaseClient =
        await obterClienteSupabase();

    const caminho =
        criarCaminhoStorage(
            pasta,
            arquivo
        );

    const { error } =
        await supabaseClient.storage
            .from(bucket)
            .upload(
                caminho,
                arquivo,
                {
                    cacheControl: "3600",
                    upsert: false,
                    contentType:
                        arquivo.type ||
                        undefined
                }
            );

    if (error) {
        throw error;
    }

    const { data } =
        supabaseClient.storage
            .from(bucket)
            .getPublicUrl(caminho);

    if (!data?.publicUrl) {

        throw new Error(
            "Não foi possível gerar a URL pública do arquivo."
        );
    }

    return {
        bucket,
        caminho,
        url: data.publicUrl,
        nome: arquivo.name,
        tipo: arquivo.type || "",
        tamanho: Number(arquivo.size) || 0
    };
}


async function excluirArquivoStorage(
    bucket,
    caminho
) {

    if (!bucket || !caminho) {
        return;
    }

    await exigirSessaoAdminUpload();

    const supabaseClient =
        await obterClienteSupabase();

    const { error } =
        await supabaseClient.storage
            .from(bucket)
            .remove([caminho]);

    if (error) {
        throw error;
    }
}


function formatarTamanhoArquivo(bytes) {

    const tamanho =
        Number(bytes) || 0;

    if (tamanho < 1024) {
        return `${tamanho} B`;

       }

    if (tamanho < 1024 * 1024) {

        return `${(
            tamanho / 1024
        ).toFixed(1)} KB`;
    }

    return `${(
        tamanho / (1024 * 1024)
    ).toFixed(1)} MB`;
}


function normalizarDocumentos(documentos) {

    if (!Array.isArray(documentos)) {
        return [];
    }

    const categoriasSensiveisPermitidas = [
        "",
        "cena_crime",
        "autopsia",
        "cadaver",
        "ferimento",
        "conteudo_medico",
        "outro"
    ];

    return documentos
        .map(documento => {

            const categoriaSensivel =
                String(
                    documento?.categoria_sensivel ||
                    ""
                )
                    .trim()
                    .toLowerCase();

            return {

                nome:
                    String(
                        documento?.nome || ""
                    ).trim(),

                url:
                    String(
                        documento?.url || ""
                    ).trim(),

                caminho:
                    String(
                        documento?.caminho || ""
                    ).trim(),

                bucket:
                    String(
                        documento?.bucket ||
                        STORAGE_BUCKET_DOCUMENTOS
                    ).trim(),

                tipo:
                    String(
                        documento?.tipo || ""
                    ).trim(),

                tamanho:
                    Number(
                        documento?.tamanho
                    ) || 0,

                legenda:
                    String(
                        documento?.legenda || ""
                    ).trim(),

                fonte:
                    String(
                        documento?.fonte || ""
                    ).trim(),

                credito:
                    String(
                        documento?.credito || ""
                    ).trim(),

                link:
                    String(
                        documento?.link || ""
                    ).trim(),

                sensivel:
                    documento?.sensivel === true ||
                    documento?.sensivel === "true",

                categoria_sensivel:
                    categoriasSensiveisPermitidas
                        .includes(
                            categoriaSensivel
                        )
                        ? categoriaSensivel
                        : "outro"

            };

        })
        .filter(
            documento =>
                documento.nome &&
                documento.url
        );
}


function criarItemDocumentoAdmin(documento) {

    const sensivel =
        documento?.sensivel === true ||
        documento?.sensivel === "true";

    const categoriaSensivel =
        String(
            documento?.categoria_sensivel || ""
        ).trim();

    return `
        <div
            class="admin-document-item"
            data-document-name="${escaparHTML(documento.nome || "")}"
            data-document-url="${escaparHTML(documento.url || "")}"
            data-document-path="${escaparHTML(documento.caminho || "")}"
            data-document-bucket="${escaparHTML(documento.bucket || STORAGE_BUCKET_DOCUMENTOS)}"
            data-document-type="${escaparHTML(documento.tipo || "")}"
            data-document-size="${Number(documento.tamanho) || 0}"
        >

            <div class="admin-document-info">

                <i class="fa-solid fa-file-lines"></i>

                <div>
                    <strong>
                        ${escaparHTML(documento.nome || "Documento")}
                    </strong>

                    <small>
                        ${escaparHTML(documento.tipo || "Documento")}
                        ${
                            documento.tamanho
                                ? ` • ${escaparHTML(
                                    formatarTamanhoArquivo(
                                        documento.tamanho
                                    )
                                )}`
                                : ""
                        }
                    </small>
                </div>

            </div>


            <div class="admin-document-metadata">

                <label>
                    Legenda
                    <input
                        type="text"
                        class="admin-document-caption"
                        value="${escaparHTML(documento.legenda || "")}"
                        placeholder="Ex.: Tribunal durante o julgamento de Lizzie Borden"
                    >
                </label>


                <label>
                    Fonte
                    <input
                        type="text"
                        class="admin-document-source"
                        value="${escaparHTML(documento.fonte || "")}"
                        placeholder="Ex.: Library of Congress"
                    >
                </label>


                <label>
                    Crédito
                    <input
                        type="text"
                        class="admin-document-credit"
                        value="${escaparHTML(documento.credito || "")}"
                        placeholder="Fotógrafo, arquivo ou instituição"
                    >
                </label>


                <label>
                    Link da fonte
                    <input
                        type="url"
                        class="admin-document-link"
                        value="${escaparHTML(documento.link || "")}"
                        placeholder="https://..."
                        inputmode="url"
                    >
                </label>


                <div class="admin-sensitive-control">

                    <label class="admin-sensitive-checkbox">

                        <input
                            type="checkbox"
                            class="admin-document-sensitive"
                            ${sensivel ? "checked" : ""}
                        >

                        <span>
                            Esta imagem contém conteúdo sensível
                        </span>

                    </label>


                    <label
                        class="admin-sensitive-category-wrap"
                        ${sensivel ? "" : 'style="display:none;"'}
                    >
                        Tipo de conteúdo sensível

                        <select class="admin-document-sensitive-category">

                            <option
                                value=""
                                ${!categoriaSensivel ? "selected" : ""}
                            >
                                Selecione
                            </option>

                            <option
                                value="cena_crime"
                                ${categoriaSensivel === "cena_crime" ? "selected" : ""}
                            >
                                Cena de crime
                            </option>

                            <option
                                value="autopsia"
                                ${categoriaSensivel === "autopsia" ? "selected" : ""}
                            >
                                Autópsia
                            </option>

                            <option
                                value="cadaver"
                                ${categoriaSensivel === "cadaver" ? "selected" : ""}
                            >
                                Cadáver
                            </option>

                            <option
                                value="ferimento"
                                ${categoriaSensivel === "ferimento" ? "selected" : ""}
                            >
                                Ferimento
                            </option>

                            <option
                                value="conteudo_medico"
                                ${categoriaSensivel === "conteudo_medico" ? "selected" : ""}
                            >
                                Conteúdo médico
                            </option>

                            <option
                                value="outro"
                                ${categoriaSensivel === "outro" ? "selected" : ""}
                            >
                                Outro
                            </option>

                        </select>

                    </label>

                </div>

            </div>


            <div class="admin-document-actions">

                <a
                    href="${escaparHTML(documento.url || "#")}"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="admin-document-open"
                >
                    Abrir
                </a>

                <button
                    type="button"
                    class="admin-document-remove"
                    title="Remover documento"
                    aria-label="Remover documento"
                >
                    <i class="fa-solid fa-trash"></i>
                </button>

            </div>

        </div>
    `;
}


function coletarDocumentosAdmin() {

    return Array
        .from(
            document.querySelectorAll(
                "#admin-documents-list .admin-document-item"
            )
        )
        .map(item => {

            const campoLegenda =
                item.querySelector(
                    ".admin-document-caption"
                );

            const campoFonte =
                item.querySelector(
                    ".admin-document-source"
                );

            const campoCredito =
                item.querySelector(
                    ".admin-document-credit"
                );

            const campoLink =
                item.querySelector(
                    ".admin-document-link"
                );

            const campoSensivel =
                item.querySelector(
                    ".admin-document-sensitive"
                );

            const campoCategoriaSensivel =
                item.querySelector(
                    ".admin-document-sensitive-category"
                );


            return {

                nome:
                    item.dataset.documentName ||
                    "",

                url:
                    item.dataset.documentUrl ||
                    "",

                caminho:
                    item.dataset.documentPath ||
                    "",

                bucket:
                    item.dataset.documentBucket ||
                    STORAGE_BUCKET_DOCUMENTOS,

                tipo:
                    item.dataset.documentType ||
                    "",

                tamanho:
                    Number(
                        item.dataset.documentSize
                    ) || 0,

                legenda:
                    campoLegenda?.value.trim() ||
                    "",

                fonte:
                    campoFonte?.value.trim() ||
                    "",

                credito:
                    campoCredito?.value.trim() ||
                    "",

                link:
                    campoLink?.value.trim() ||
                    "",

                sensivel:
                    Boolean(
                        campoSensivel?.checked
                    ),

                categoria_sensivel:
                    campoSensivel?.checked
                        ? (
                            campoCategoriaSensivel
                                ?.value || ""
                        )
                        : ""

            };

        })
        .filter(
            documento =>
                documento.nome &&
                documento.url
        );
}

function criarIdentificadorBlocoAdmin() {

    if (window.crypto?.randomUUID) {
        return window.crypto.randomUUID();
    }

    return `bloco-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 10)}`;
}


function normalizarDadosBlocoAdmin(bloco = {}) {

    const dadosNovos =
        bloco?.dados &&
        typeof bloco.dados === "object" &&
        !Array.isArray(bloco.dados)
            ? bloco.dados
            : {};

    return {
        ...dadosNovos,
        texto:
            dadosNovos.texto ??
            bloco.conteudo ??
            "",
        url:
            dadosNovos.url ??
            bloco.conteudo ??
            "",
        titulo:
            dadosNovos.titulo ??
            bloco.titulo ??
            bloco.legenda ??
            "",
        legenda:
            dadosNovos.legenda ??
            bloco.legenda ??
            "",
        descricao:
            dadosNovos.descricao ??
            bloco.observacao ??
            "",
        fonte:
            dadosNovos.fonte ??
            bloco.fonte ??
            "",
        credito:
            dadosNovos.credito ??
            bloco.credito ??
            "",
        link_fonte:
            dadosNovos.link_fonte ??
            bloco.link_fonte ??
            "",
        texto_alternativo:
            dadosNovos.texto_alternativo ??
            bloco.texto_alternativo ??
            "",
        sensivel:
            dadosNovos.sensivel === true ||
            bloco.sensivel === true,
        categoria_sensivel:
            dadosNovos.categoria_sensivel ??
            bloco.categoria_sensivel ??
            "",
        alinhamento:
            dadosNovos.alinhamento ??
            bloco.alinhamento ??
            "centro",
        tamanho:
            dadosNovos.tamanho ??
            bloco.tamanho ??
            "medio",

       posicao:
    dadosNovos.posicao ??
    bloco.posicao ??
    "",
       
        acao:
            dadosNovos.acao ??
            bloco.acao ??
            "abrir",
        itens:
            Array.isArray(dadosNovos.itens)
                ? dadosNovos.itens
                : []
    };
}


function separarItensBlocoAdmin(texto, limite = null) {

    const itens =
        String(texto || "")
            .split(/\n\s*\n/)
            .map(item => item.trim())
            .filter(Boolean);

    return Number.isInteger(limite)
        ? itens.slice(0, limite)
        : itens;
}


function validarUrlVideoAdmin(url) {

    if (!url) {
        return false;
    }

    try {

        const endereco =
            new URL(url);

        const dominio =
            endereco.hostname
                .replace(/^www\./, "")
                .toLowerCase();

        return [
            "youtube.com",
            "m.youtube.com",
            "youtu.be",
            "vimeo.com",
            "player.vimeo.com"
        ].includes(dominio);

    } catch (erro) {
        return false;
    }
}


function coletarBlocosConteudoAdmin() {

    const editor =
        document.getElementById(
            "admin-content-blocks"
        );

    const lerCampo = id =>
        document
            .getElementById(id)
            ?.value
            ?.trim() || "";

    const criarBloco = (
        tipo,
        dados
    ) => ({
        id:
            criarIdentificadorBlocoAdmin(),
        tipo,
        ordem: 0,
        dados
    });

    const historia =
        lerCampo(
            "admin-history"
        );

    const cronologia =
        separarItensBlocoAdmin(
            lerCampo(
                "admin-chronology"
            )
        );

    const evidencias =
        separarItensBlocoAdmin(
            lerCampo(
                "admin-evidence"
            ),
            5
        );

    const hipoteses =
        separarItensBlocoAdmin(
            lerCampo(
                "admin-theories"
            )
        );

    const situacaoOficial =
        lerCampo(
            "admin-official-status"
        );

    const fontes =
        lerCampo(
            "admin-sources"
        );

    /*
     * A História permanece em uma única caixa na administração.
     * Internamente, os trechos são separados somente no momento
     * de salvar para permitir imagens entre os parágrafos.
     *
     * Para criar um subtítulo dentro da História, escreva:
     * ## Nome do subtítulo
     */
    const blocosHistoria =
        historia
            .split(/\n\s*\n/)
            .map(trecho =>
                trecho.trim()
            )
            .filter(Boolean)
            .map(trecho => {

                const ehSubtitulo =
                    trecho.startsWith(
                        "## "
                    );

                const texto =
                    ehSubtitulo
                        ? trecho
                            .replace(
                                /^##\s+/,
                                ""
                            )
                            .trim()
                        : trecho;

                return criarBloco(
                    ehSubtitulo
                        ? "subtitulo"
                        : "paragrafo",
                    {
                        texto
                    }
                );
            });

    const blocosMidia =
        editor
            ? Array
                .from(
                    editor.querySelectorAll(
                        "[data-content-block]"
                    )
                )
                .map(bloco => {

                    const tipo =
                        bloco.dataset.blockType;

                    if (
                        ![
                            "imagem",
                            "documento",
                            "video"
                        ].includes(tipo)
                    ) {
                        return null;
                    }

                    const ler = seletor =>
                        bloco
                            .querySelector(
                                seletor
                            )
                            ?.value
                            ?.trim() || "";

                    const dados = {};

                    if (tipo === "imagem") {

                        Object.assign(
                            dados,
                            {
                                url:
                                    ler(
                                        "[data-block-content]"
                                    ),

                                legenda:
                                    ler(
                                        "[data-block-caption]"
                                    ),

                                descricao:
                                    ler(
                                        "[data-block-note]"
                                    ),

                                fonte:
                                    ler(
                                        "[data-block-source]"
                                    ),

                                credito:
                                    ler(
                                        "[data-block-credit]"
                                    ),

                                link_fonte:
                                    ler(
                                        "[data-block-source-link]"
                                    ),

                                texto_alternativo:
                                    ler(
                                        "[data-block-alt]"
                                    ),

                                sensivel:
                                    Boolean(
                                        bloco.querySelector(
                                            "[data-block-sensitive]"
                                        )?.checked
                                    ),

                                categoria_sensivel:
                                    ler(
                                        "[data-block-sensitive-category]"
                                    ),

                                alinhamento:
                                    ler(
                                        "[data-block-align]"
                                    ) ||
                                    "centro",

                                tamanho:
                                    ler(
                                        "[data-block-size]"
                                    ) ||
                                    "medio",

                                posicao:
                                    bloco.dataset
                                        .insertPosition ||
                                    ""
                            }
                        );
                    }

                    if (tipo === "documento") {

                        Object.assign(
                            dados,
                            {
                                url:
                                    ler(
                                        "[data-block-content]"
                                    ),

                                titulo:
                                    ler(
                                        "[data-block-title]"
                                    ),

                                descricao:
                                    ler(
                                        "[data-block-description]"
                                    ),

                                fonte:
                                    ler(
                                        "[data-block-source]"
                                    ),

                                link_original:
                                    ler(
                                        "[data-block-original-link]"
                                    ),

                                acao:
                                    ler(
                                        "[data-block-action]"
                                    ) ||
                                    "abrir",

                                posicao:
                                    bloco.dataset
                                        .insertPosition ||
                                    ""
                            }
                        );
                    }

                    if (tipo === "video") {

                        Object.assign(
                            dados,
                            {
                                url:
                                    ler(
                                        "[data-block-content]"
                                    ),

                                titulo:
                                    ler(
                                        "[data-block-title]"
                                    ),

                                posicao:
                                    bloco.dataset
                                        .insertPosition ||
                                    ""
                            }
                        );
                    }

                    if (!dados.url) {
                        return null;
                    }

                    return {
                        id:
                            bloco.dataset.blockId ||
                            criarIdentificadorBlocoAdmin(),

                        tipo,

                        ordem: 0,

                        dados
                    };
                })
                .filter(Boolean)
            : [];

    const conteudoNarrativo = [
        ...blocosHistoria
    ];

    /*
     * Insere imagens, documentos e vídeos no ponto escolhido.
     * Formato da posição:
     * antes-0
     * apos-0
     */
    blocosMidia.forEach(
        blocoMidia => {

            const posicao =
                blocoMidia.dados
                    .posicao || "";

            const correspondencia =
                posicao.match(
                    /^(antes|apos)-(\d+)$/
                );

            if (!correspondencia) {

                conteudoNarrativo.push(
                    blocoMidia
                );

                return;
            }

            const modo =
                correspondencia[1];

            const indiceTrecho =
                Number(
                    correspondencia[2]
                );

            const blocoAlvo =
                blocosHistoria[
                    indiceTrecho
                ];

            if (!blocoAlvo) {

                conteudoNarrativo.push(
                    blocoMidia
                );

                return;
            }

            const indiceAlvo =
                conteudoNarrativo.indexOf(
                    blocoAlvo
                );

            if (indiceAlvo === -1) {

                conteudoNarrativo.push(
                    blocoMidia
                );

                return;
            }

            conteudoNarrativo.splice(
                modo === "apos"
                    ? indiceAlvo + 1
                    : indiceAlvo,
                0,
                blocoMidia
            );
        }
    );

    if (cronologia.length) {

        conteudoNarrativo.push(
            criarBloco(
                "cronologia",
                {
                    itens:
                        cronologia
                }
            )
        );
    }

    if (evidencias.length) {

        conteudoNarrativo.push(
            criarBloco(
                "evidencias",
                {
                    itens:
                        evidencias
                }
            )
        );
    }

    if (hipoteses.length) {

        conteudoNarrativo.push(
            criarBloco(
                "hipoteses",
                {
                    itens:
                        hipoteses
                }
            )
        );
    }

    if (situacaoOficial) {

        conteudoNarrativo.push(
            criarBloco(
                "situacao_oficial",
                {
                    texto:
                        situacaoOficial
                }
            )
        );
    }

    if (fontes) {

        conteudoNarrativo.push(
            criarBloco(
                "fontes",
                {
                    texto:
                        fontes
                }
            )
        );
    }

    return conteudoNarrativo
        .map(
            (bloco, indice) => ({
                ...bloco,
                ordem:
                    indice + 1
            })
        );
}

function atualizarPreviewImagemAdmin(
    url,
    seletorPreview
) {

    const preview =
        document.querySelector(
            seletorPreview
        );

    if (!preview) {
        return;
    }

    if (!url) {

        preview.innerHTML = `
            <div class="admin-upload-empty">
                <i class="fa-regular fa-image"></i>
                <span>
                    Nenhuma imagem selecionada
                </span>
            </div>
        `;

        return;
    }

    preview.innerHTML = `
        <img
            src="${escaparHTML(url)}"
            alt="Pré-visualização da imagem"
        >
    `;
}


function definirEstadoUpload(
    botao,
    carregando,
    texto = "Enviando..."
) {

    if (!botao) {
        return;
    }

    if (carregando) {

        botao.dataset.originalHtml =
            botao.innerHTML;

        botao.disabled = true;

        botao.innerHTML = `
            <i class="fa-solid fa-spinner fa-spin"></i>
            ${escaparHTML(texto)}
        `;

        return;
    }

    botao.disabled = false;

    if (botao.dataset.originalHtml) {

        botao.innerHTML =
            botao.dataset.originalHtml;

        delete botao.dataset.originalHtml;
    }
}


async function processarUploadImagemAdmin({
    inputArquivo,
    inputUrl,
    preview,
    pasta,
    botao
}) {

    const arquivo =
        inputArquivo?.files?.[0];

    if (!arquivo) {
        return;
    }

    const tiposPermitidos = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (
        !tiposPermitidos.includes(
            arquivo.type
        )
    ) {

        alert(
            "Escolha uma imagem JPG, PNG ou WEBP."
        );

        inputArquivo.value = "";

        return;
    }

    const limiteImagem =
        10 * 1024 * 1024;

    if (arquivo.size > limiteImagem) {

        alert(
            "A imagem deve ter no máximo 10 MB."
        );

        inputArquivo.value = "";

        return;
    }

    try {

        definirEstadoUpload(
            botao,
            true,
            "Enviando imagem..."
        );

        const resultado =
            await enviarArquivoStorage(
                STORAGE_BUCKET_IMAGENS,
                pasta,
                arquivo
            );

        inputUrl.value =
            resultado.url;

        inputUrl.dataset.storagePath =
            resultado.caminho;

        inputUrl.dataset.storageBucket =
            resultado.bucket;

        atualizarPreviewImagemAdmin(
            resultado.url,
            preview
        );

    } catch (erro) {

        console.error(
            "Falha no upload da imagem.",
            erro
        );

        alert(
            erro?.message ||
            "Não foi possível enviar a imagem."
        );

    } finally {

        definirEstadoUpload(
            botao,
            false
        );

        inputArquivo.value = "";
    }
}


function inicializarUploadImagemCaso(
    dados = null,
    pasta = "casos/capas"
) {

    const inputArquivo =
        document.getElementById(
            "admin-image-file"
        );

    const inputUrl =
        document.getElementById(
            "admin-image"
        );

    const botao =
        document.getElementById(
            "admin-image-upload-button"
        );

    if (
        !inputArquivo ||
        !inputUrl ||
        !botao
    ) {
        return;
    }

    atualizarPreviewImagemAdmin(
        inputUrl.value,
        "#admin-image-preview"
    );

    botao.addEventListener(
        "click",
        () => {

            inputArquivo.click();

        }
    );

    inputArquivo.addEventListener(
        "change",
        async () => {

            await processarUploadImagemAdmin({
                inputArquivo,
                inputUrl,
                preview:
                    "#admin-image-preview",
                pasta,
                botao
            });

        }
    );

    inputUrl.addEventListener(
        "input",
        () => {

            atualizarPreviewImagemAdmin(
                inputUrl.value.trim(),
                "#admin-image-preview"
            );

        }
    );

    if (dados?.imagem) {

        atualizarPreviewImagemAdmin(
            dados.imagem,
            "#admin-image-preview"
        );
    }
}
function inicializarUploadCapaLivro(
    dados = null
) {

    const inputArquivo =
        document.getElementById(
            "admin-book-cover-file"
        );

    const inputUrl =
        document.getElementById(
            "admin-book-cover"
        );

    const botao =
        document.getElementById(
            "admin-book-cover-upload-button"
        );

    if (
        !inputArquivo ||
        !inputUrl ||
        !botao
    ) {
        return;
    }

    atualizarPreviewImagemAdmin(
        inputUrl.value,
        "#admin-book-cover-preview"
    );

    botao.addEventListener(
        "click",
        () => inputArquivo.click()
    );

    inputArquivo.addEventListener(
        "change",
        () =>
            processarUploadImagemAdmin({
                inputArquivo,
                inputUrl,
                preview:
                    "#admin-book-cover-preview",
                pasta: "livros",
                botao
            })
    );
}
let blocoInsercaoSelecionadoAdmin = null;

function criarBlocoConteudoAdmin(tipo = "paragrafo", dados = {}) {
    const bloco = document.createElement("div");

    bloco.className = "admin-content-block";
    bloco.dataset.contentBlock = "";
    bloco.dataset.blockType = tipo;

    let titulo = "Parágrafo";
    let placeholder = "Escreva o conteúdo deste parágrafo...";

    if (tipo === "subtitulo") {
        titulo = "Subtítulo";
        placeholder = "Digite o subtítulo...";
    }

    if (tipo === "imagem") {
        titulo = "Imagem";
        placeholder = "Cole a URL da imagem...";
    }

    if (tipo === "documento") {
        titulo = "Documento";
        placeholder = "Cole a URL do documento...";
    }

    bloco.innerHTML = `
        <div class="admin-content-block-header">
            <strong>${titulo}</strong>

            <div class="admin-content-block-actions">
                <button
                    type="button"
                    data-block-up
                    aria-label="Mover para cima"
                >
                    ↑
                </button>

                <button
                    type="button"
                    data-block-down
                    aria-label="Mover para baixo"
                >
                    ↓
                </button>

                <button
                    type="button"
                    data-block-remove
                    aria-label="Excluir bloco"
                >
                    ×
                </button>
            </div>
        </div>

        <textarea
            data-block-content
            rows="${tipo === "paragrafo" ? "6" : "3"}"
            placeholder="${placeholder}"
        >${escaparHTML(dados.conteudo || "")}</textarea>

        ${
            tipo === "imagem"
                ? `
                    <div class="admin-content-block-options">
                        <label>
                            Alinhamento
                          <select data-block-align>
    <option value="centro" ${dados.alinhamento === "centro" || !dados.alinhamento ? "selected" : ""}>Centro</option>
    <option value="esquerda" ${dados.alinhamento === "esquerda" ? "selected" : ""}>Esquerda</option>
    <option value="direita" ${dados.alinhamento === "direita" ? "selected" : ""}>Direita</option>
    <option value="total" ${dados.alinhamento === "total" ? "selected" : ""}>Largura total</option>
</select>
                        </label>

                        <label>
                            Tamanho
                            <select data-block-size>
    <option value="medio" ${dados.tamanho === "medio" || !dados.tamanho ? "selected" : ""}>Médio</option>
    <option value="pequeno" ${dados.tamanho === "pequeno" ? "selected" : ""}>Pequeno</option>
    <option value="grande" ${dados.tamanho === "grande" ? "selected" : ""}>Grande</option>
</select>
                        </label>
                    </div>
                `
                : ""
        }
    `;


    if (tipo === "imagem") {
        const campos = document.createElement("div");
        const campoUrlImagem = bloco.querySelector("[data-block-content]");
        const uploadArea = document.createElement("div");
        uploadArea.style.cssText = "display:grid;gap:12px;margin:16px 0";
        uploadArea.innerHTML = `
            <input type="file" data-block-image-file accept="image/jpeg,image/png,image/webp" hidden>
            <button type="button" class="admin-upload-button" data-block-image-upload>
                Enviar imagem do computador
            </button>
            <small data-block-image-status role="status" aria-live="polite">
                JPG, PNG ou WEBP, até 10 MB. A URL será preenchida após o envio.
            </small>
        `;
        campoUrlImagem.before(uploadArea);
        const inputImagem = uploadArea.querySelector("[data-block-image-file]");
        const botaoUpload = uploadArea.querySelector("[data-block-image-upload]");
        const statusUpload = uploadArea.querySelector("[data-block-image-status]");
        botaoUpload.addEventListener("click", () => inputImagem.click());
        inputImagem.addEventListener("change", async () => {
            const arquivo = inputImagem.files?.[0];
            if (!arquivo) return;
            if (!["image/jpeg", "image/png", "image/webp"].includes(arquivo.type) || arquivo.size > 10 * 1024 * 1024) {
                statusUpload.textContent = "Escolha uma imagem JPG, PNG ou WEBP de até 10 MB.";
                inputImagem.value = "";
                return;
            }
            const formulario = bloco.closest("form");
            const botaoSalvar = formulario?.querySelector('button[type="submit"]');
            const anteriores = [
    [botaoUpload, botaoUpload.disabled],
    [campoUrlImagem, campoUrlImagem.readOnly]
];
            formulario.dataset.uploadsImagens = String(Number(formulario.dataset.uploadsImagens || 0) + 1);
            if (Number(formulario.dataset.uploadsImagens) === 1 && botaoSalvar) {
                formulario.dataset.salvarAntesUpload = String(botaoSalvar.disabled);
            }
            botaoUpload.disabled = true;
            campoUrlImagem.readOnly = true;
            if (botaoSalvar) botaoSalvar.disabled = true;
            statusUpload.textContent = "Enviando imagem...";
            try {
                const resultado = await enviarArquivoStorage(
                    STORAGE_BUCKET_IMAGENS, "casos/conteudo", arquivo
                );
                campoUrlImagem.value = resultado.url;
                campoUrlImagem.dispatchEvent(new Event("input", { bubbles: true }));
                statusUpload.textContent = "Imagem enviada. Clique em Salvar para confirmar no dossiê.";
            } catch (erro) {
                statusUpload.textContent = erro?.message || "Falha no envio. Tente novamente.";
            } finally {
                botaoUpload.disabled = anteriores[0][1];
                campoUrlImagem.readOnly = anteriores[1][1];
                formulario.dataset.uploadsImagens = String(Math.max(0, Number(formulario.dataset.uploadsImagens || 1) - 1));
                if (botaoSalvar && Number(formulario.dataset.uploadsImagens) === 0) {
                    botaoSalvar.disabled = formulario.dataset.salvarAntesUpload === "true";
                }
                inputImagem.value = "";
            }
        });
        campos.className = "admin-image-metadata";
        campos.style.cssText = "display:grid;gap:16px;margin-top:16px";
        campos.innerHTML = `
            <label>Pesquisar uma frase no histórico
                <input type="search" data-block-position-search placeholder="Digite ou cole a frase que deseja encontrar..." autocomplete="off">
            </label>
            <small data-block-position-results role="status" aria-live="polite"></small>
            <div data-block-phrase-results style="display:grid;gap:12px;max-height:360px;overflow:auto"></div>
            <label>Posição no histórico
                <select data-block-position></select>
            </label>
            <small>Os trechos são separados por linhas em branco na História / Relatório. Revise a posição se alterar esse texto.</small>
            <label>Nome / legenda
                <input type="text" data-block-caption value="${escaparHTML(dados.legenda || "")}">
            </label>
            <label>Observação da imagem
                <textarea rows="3" data-block-note>${escaparHTML(dados.observacao || "")}</textarea>
            </label>
            <label>Fonte / crédito
                <input type="text" data-block-source value="${escaparHTML(dados.fonte || "")}">
            </label>
            <label>Link da fonte
                <input type="url" data-block-source-link value="${escaparHTML(dados.link_fonte || "")}" placeholder="https://...">
            </label>
        `;
        bloco.appendChild(campos);
        const seletor = campos.querySelector("[data-block-position]");
        const buscaPosicao = campos.querySelector("[data-block-position-search]");
        const resultadoBusca = campos.querySelector("[data-block-position-results]");
        const listaBusca = campos.querySelector("[data-block-phrase-results]");
        const atualizar = () => {
            const atual = seletor.value || dados.posicao || "fim";
            const textosEditor = Array.from(document.querySelectorAll("#admin-content-blocks [data-content-block]"))
                .filter(el => ["paragrafo", "subtitulo"].includes(el.dataset.blockType))
                .map(el => ({ tipo: el.dataset.blockType, conteudo: el.querySelector("[data-block-content]")?.value.trim() || "" }))
                .filter(el => el.conteudo);
            const trechos = textosEditor.length
                ? textosEditor.flatMap(el => el.tipo === "subtitulo" ? [el.conteudo] : el.conteudo.split(/\n\s*\n/).map(t => t.trim()).filter(Boolean))
                : String(document.getElementById("admin-history")?.value || "")
                    .split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
            const consulta = buscaPosicao.value.trim();
            const correspondentes = filtrarTrechosImagemAdmin(trechos, consulta);
            const opcoes = [["fim", "No final do histórico"], ["inicio", "No início do histórico"]];
            const todasOpcoes = new Map(opcoes);
            trechos.forEach((texto, i) => {
                todasOpcoes.set("antes-" + i, "Antes do trecho " + (i + 1));
                todasOpcoes.set("apos-" + i, "Depois do trecho " + (i + 1));
            });
            if (!opcoes.some(([valor]) => valor === atual)) {
                opcoes.push([atual, todasOpcoes.has(atual)
                    ? "Posição atual: " + todasOpcoes.get(atual)
                    : "Posição anterior indisponível: revise antes de salvar"]);
            }
            seletor.replaceChildren(...opcoes.map(([valor, texto]) => {
                const opcao = document.createElement("option");
                opcao.value = valor;
                opcao.textContent = texto;
                return opcao;
            }));
            seletor.value = atual;
            resultadoBusca.textContent = consulta
                ? (correspondentes.length ? correspondentes.length + " resultado(s). Escolha onde inserir a imagem." : "Nenhuma frase encontrada.")
                : "Digite uma frase. O número do trecho aparecerá ao lado de cada resultado.";
            listaBusca.replaceChildren();
            if (consulta) correspondentes.forEach(i => {
                const resultado = document.createElement("div");
                resultado.style.cssText = "padding:14px;border:1px solid #75613f;background:rgba(166,140,85,.06)";
                const linha = document.createElement("div");
                linha.style.cssText = "display:flex;align-items:flex-start;gap:14px";
                const numero = document.createElement("strong");
                numero.textContent = "Trecho " + (i + 1);
                numero.style.cssText = "flex:0 0 auto;color:#bba16d";
                const frase = document.createElement("span");
                frase.textContent = trechos[i];
                frase.style.cssText = "min-width:0;overflow-wrap:anywhere;white-space:pre-line";
                linha.append(numero, frase);
                const acoes = document.createElement("div");
                acoes.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;margin-top:12px";
                [["antes", "Inserir antes"], ["apos", "Inserir depois"]].forEach(([valor, rotulo]) => {
                    const botao = document.createElement("button");
                    botao.type = "button";
                    botao.className = "admin-secondary-button";
                    botao.textContent = rotulo;
                    botao.addEventListener("click", () => {
                        const posicao = valor + "-" + i;
                      blocoInsercaoSelecionadoAdmin = {
    modo: valor,
    indice: i
};
                        if (!Array.from(seletor.options).some(o => o.value === posicao)) {
                            const opcao = document.createElement("option");
                            opcao.value = posicao;
                            opcao.textContent = todasOpcoes.get(posicao);
                            seletor.append(opcao);
                        }
                        seletor.value = posicao;
                        seletor.dispatchEvent(new Event("change", {bubbles:true}));
                        resultadoBusca.textContent = "Imagem posicionada: " + todasOpcoes.get(posicao) + ". Clique em Salvar para confirmar.";
                    });
                    acoes.append(botao);
                });
                resultado.append(linha, acoes);
                listaBusca.append(resultado);
            });
        };
        atualizar();
        seletor.addEventListener("focus", atualizar);
        buscaPosicao.addEventListener("input", atualizar);
    }

    return bloco;
}
function configurarBlocoConteudoAdmin(bloco) {
    if (!bloco) return;

    const botaoSubir =
        bloco.querySelector("[data-block-up]");

    const botaoDescer =
        bloco.querySelector("[data-block-down]");

    const botaoRemover =
        bloco.querySelector("[data-block-remove]");

    botaoSubir?.addEventListener(
        "click",
        () => {
            const anterior =
                bloco.previousElementSibling;

            if (anterior) {
                bloco.parentElement.insertBefore(
                    bloco,
                    anterior
                );
            }
        }
    );

    botaoDescer?.addEventListener(
        "click",
        () => {
            const proximo =
                bloco.nextElementSibling;

            if (proximo) {
                bloco.parentElement.insertBefore(
                    proximo,
                    bloco
                );
            }
        }
    );

    botaoRemover?.addEventListener(
        "click",
        () => {
            bloco.remove();
        }
    );
}
function inicializarEditorConteudoAdminLegado(dados = null) {
    const editor =
        document.getElementById(
            "admin-content-blocks"
        );

    if (!editor) return;

    const botoesAdicionar =
        document.querySelectorAll(
            "[data-add-content-block]"
        );

    const adicionarBloco = (
        tipo,
        dadosBloco = {}
    ) => {
        const bloco =
            criarBlocoConteudoAdmin(
                tipo,
                dadosBloco
            );

    if (
    blocoInsercaoSelecionadoAdmin &&
    editor.children[blocoInsercaoSelecionadoAdmin.indice]
) {

    const alvo =
        editor.children[
            blocoInsercaoSelecionadoAdmin.indice
        ];

    if (
        blocoInsercaoSelecionadoAdmin.modo === "apos"
    ) {

        alvo.after(bloco);

    } else {

        alvo.before(bloco);

    }

    blocoInsercaoSelecionadoAdmin = null;

} else {

    editor.appendChild(bloco);

}
        configurarBlocoConteudoAdmin(
            bloco
        );

        return bloco;
    };

    botoesAdicionar.forEach(botao => {
        botao.addEventListener(
            "click",
            () => {
                adicionarBloco(
                    botao.dataset.addContentBlock
                );
            }
        );
    });

    const blocosExistentes =
        Array.isArray(
            dados?.conteudo_blocos
        )
            ? dados.conteudo_blocos
            : [];

    if (blocosExistentes.length) {
        blocosExistentes
            .slice()
            .sort(
                (a, b) =>
                    (a.ordem ?? 0) -
                    (b.ordem ?? 0)
            )
            .forEach(dadosBloco => {
                adicionarBloco(
                    dadosBloco.tipo ||
                        "paragrafo",
                    dadosBloco
                );
            });

        return;
    }

    const historiaAntiga =
        dados?.historia?.trim() || "";

    if (historiaAntiga) {
        adicionarBloco(
            "paragrafo",
            {
                conteudo:
                    historiaAntiga
            }
        );
    }

    const evidenciasAntigas =
        normalizarEvidencias(
            dados?.evidencias
        );

    if (evidenciasAntigas.length) {
        adicionarBloco(
            "evidencias",
            {
                dados: {
                    itens:
                        evidenciasAntigas.slice(0, 5)
                }
            }
        );
    }

    const hipotesesAntigas =
        normalizarEvidencias(
            dados?.teorias
        );

    if (hipotesesAntigas.length) {
        adicionarBloco(
            "hipoteses",
            {
                dados: {
                    itens: hipotesesAntigas
                }
            }
        );
    }
}


function obterConfiguracaoTipoBlocoAdmin(tipo) {

    const configuracoes = {
        subtitulo: ["Subtítulo", "Digite o subtítulo...", 3],
        paragrafo: ["Parágrafo", "Escreva o conteúdo do parágrafo...", 7],
        imagem: ["Imagem", "Cole a URL da imagem ou faça o upload...", 3],
        documento: ["Documento ou anexo", "Cole a URL do documento ou faça o upload...", 3],
        video: ["Vídeo ou incorporação", "Cole um link válido do YouTube...", 3],
        cronologia: ["Cronologia", "Digite um acontecimento por bloco de texto, separando cada item com uma linha em branco...", 7],
        evidencias: ["Evidências", "Digite uma evidência por bloco de texto, separando cada item com uma linha em branco. Limite de cinco...", 7],
        hipoteses: ["Hipóteses e controvérsias", "Digite uma hipótese ou controvérsia por bloco de texto, separando cada item com uma linha em branco...", 7],
        situacao_oficial: ["Situação oficial", "Descreva a situação oficial atual do caso...", 6],
        fontes: ["Fontes", "Informe as fontes utilizadas, preferencialmente uma por linha...", 7]
    };

    return configuracoes[tipo] ||
        configuracoes.paragrafo;
}


function criarCamposExtrasBlocoAdmin(tipo, dados) {

    if (tipo === "imagem") {
        return `
            <div class="admin-content-block-options">
                <label>
                    Alinhamento
                    <select data-block-align>
                        <option value="centro" ${dados.alinhamento === "centro" ? "selected" : ""}>Centro</option>
                        <option value="esquerda" ${dados.alinhamento === "esquerda" ? "selected" : ""}>Esquerda</option>
                        <option value="direita" ${dados.alinhamento === "direita" ? "selected" : ""}>Direita</option>
                        <option value="total" ${dados.alinhamento === "total" ? "selected" : ""}>Largura total</option>
                    </select>
                </label>

                <label>
                    Tamanho
                    <select data-block-size>
                        <option value="pequeno" ${dados.tamanho === "pequeno" ? "selected" : ""}>Pequeno</option>
                        <option value="medio" ${dados.tamanho === "medio" ? "selected" : ""}>Médio</option>
                        <option value="grande" ${dados.tamanho === "grande" ? "selected" : ""}>Grande</option>
                    </select>
                </label>
            </div>

            <div class="admin-image-metadata">
                <label>
                    Legenda
                    <input type="text" data-block-caption value="${escaparHTML(dados.legenda)}">
                </label>

                <label>
                    Descrição ou observação
                    <textarea rows="3" data-block-note>${escaparHTML(dados.descricao)}</textarea>
                </label>

                <label>
                    Fonte
                    <input type="text" data-block-source value="${escaparHTML(dados.fonte)}">
                </label>

                <label>
                    Crédito
                    <input type="text" data-block-credit value="${escaparHTML(dados.credito)}">
                </label>

                <label>
                    Link da fonte
                    <input type="url" data-block-source-link value="${escaparHTML(dados.link_fonte)}" placeholder="https://...">
                </label>

                <label>
                    Texto alternativo
                    <input type="text" data-block-alt value="${escaparHTML(dados.texto_alternativo)}" placeholder="Descreva objetivamente o conteúdo da imagem">
                </label>

                <label class="admin-sensitive-checkbox">
                    <input type="checkbox" data-block-sensitive ${dados.sensivel ? "checked" : ""}>
                    <span>Esta imagem contém conteúdo sensível</span>
                </label>

                <label data-block-sensitive-category-wrap ${dados.sensivel ? "" : 'style="display:none"'}>
                    Tipo de conteúdo sensível
                    <select data-block-sensitive-category>
                        <option value="">Selecione</option>
                        <option value="cena_crime" ${dados.categoria_sensivel === "cena_crime" ? "selected" : ""}>Cena de crime</option>
                        <option value="autopsia" ${dados.categoria_sensivel === "autopsia" ? "selected" : ""}>Autópsia</option>
                        <option value="cadaver" ${dados.categoria_sensivel === "cadaver" ? "selected" : ""}>Cadáver</option>
                        <option value="ferimento" ${dados.categoria_sensivel === "ferimento" ? "selected" : ""}>Ferimento</option>
                        <option value="conteudo_medico" ${dados.categoria_sensivel === "conteudo_medico" ? "selected" : ""}>Conteúdo médico</option>
                        <option value="outro" ${dados.categoria_sensivel === "outro" ? "selected" : ""}>Outro</option>
                    </select>
                </label>
            </div>
        `;
    }

    if (tipo === "documento") {
        return `
            <div class="admin-document-metadata">
                <label>
                    Título do documento
                    <input type="text" data-block-title value="${escaparHTML(dados.titulo)}">
                </label>

                <label>
                    Descrição
                    <textarea rows="3" data-block-description>${escaparHTML(dados.descricao)}</textarea>
                </label>

                <label>
                    Fonte
                    <input type="text" data-block-source value="${escaparHTML(dados.fonte)}">
                </label>

                <label>
                    Link original
                    <input type="url" data-block-original-link value="${escaparHTML(dados.link_original || dados.link_fonte)}" placeholder="https://...">
                </label>

                <label>
                    Ação oferecida ao leitor
                    <select data-block-action>
                        <option value="abrir" ${dados.acao === "abrir" ? "selected" : ""}>Abrir</option>
                        <option value="baixar" ${dados.acao === "baixar" ? "selected" : ""}>Baixar</option>
                    </select>
                </label>
            </div>
        `;
    }

    if (tipo === "video") {
        return `
            <label>
                Título do vídeo
                <input type="text" data-block-title value="${escaparHTML(dados.titulo)}">
            </label>
            <small>
                Somente links validados serão incorporados. Não cole códigos HTML ou iframe.
            </small>
        `;
    }

    return "";
}


function criarBlocoNarrativoAdmin(tipo = "paragrafo", blocoSalvo = {}) {

    const tiposPermitidos = [
        "subtitulo",
        "paragrafo",
        "imagem",
        "documento",
        "video",
        "cronologia",
        "evidencias",
        "hipoteses",
        "situacao_oficial",
        "fontes"
    ];

    const tipoSeguro =
        tiposPermitidos.includes(tipo)
            ? tipo
            : "paragrafo";

    const dados =
        normalizarDadosBlocoAdmin(
            blocoSalvo
        );

    const [titulo, placeholder, linhas] =
        obterConfiguracaoTipoBlocoAdmin(
            tipoSeguro
        );

    const textoItens =
        dados.itens.length
            ? dados.itens.join("\n\n")
            : dados.texto;

    const valorPrincipal =
        ["imagem", "documento", "video"]
            .includes(tipoSeguro)
                ? dados.url
                : textoItens;

    const bloco =
        document.createElement("div");

    bloco.className =
        "admin-content-block";

    bloco.dataset.contentBlock = "";
    bloco.dataset.blockType = tipoSeguro;
    bloco.dataset.blockId =

               blocoSalvo.id ||
        criarIdentificadorBlocoAdmin();

if (dados.posicao) {

    bloco.dataset.insertPosition =
        dados.posicao;
}
   
    bloco.innerHTML = `
    
        <div class="admin-content-block-header">
            <strong>${escaparHTML(titulo)}</strong>

            <div class="admin-content-block-actions">
                <button type="button" data-block-up aria-label="Mover para cima">↑</button>
                <button type="button" data-block-down aria-label="Mover para baixo">↓</button>
                <button type="button" data-block-remove aria-label="Excluir bloco">×</button>
            </div>
        </div>

        ${
            tipoSeguro === "imagem" ||
            tipoSeguro === "documento"
                ? `
                    <input
                        type="file"
                        data-block-file
                        ${tipoSeguro === "imagem" ? 'accept="image/jpeg,image/png,image/webp"' : 'accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"'}
                        hidden
                    >
                    <button type="button" class="admin-upload-button" data-block-upload>
                        ${tipoSeguro === "imagem" ? "Enviar imagem" : "Enviar documento"}
                    </button>
                    <small data-block-upload-status role="status" aria-live="polite"></small>
                `
                : ""
        }

        <label>
            ${["imagem", "documento", "video"].includes(tipoSeguro) ? "URL" : "Conteúdo"}
            <textarea
                data-block-content
                rows="${linhas}"
                placeholder="${escaparHTML(placeholder)}"
            >${escaparHTML(valorPrincipal)}</textarea>
        </label>

        ${criarCamposExtrasBlocoAdmin(tipoSeguro, dados)}
    `;

    return bloco;
}


function configurarUploadBlocoNarrativoAdmin(bloco) {

    const tipo =
        bloco.dataset.blockType;

    if (![
        "imagem",
        "documento"
    ].includes(tipo)) {
        return;
    }

    const input =
        bloco.querySelector("[data-block-file]");

    const botao =
        bloco.querySelector("[data-block-upload]");

    const status =
        bloco.querySelector("[data-block-upload-status]");

    const campoUrl =
        bloco.querySelector("[data-block-content]");

    botao?.addEventListener(
        "click",
        () => input?.click()
    );

    input?.addEventListener(
        "change",
        async () => {

            const arquivo = input.files?.[0];

            if (!arquivo) {
                return;
            }

            if (
                tipo === "imagem" &&
                !["image/jpeg", "image/png", "image/webp"]
                    .includes(arquivo.type)
            ) {
                status.textContent =
                    "Escolha uma imagem JPG, PNG ou WEBP.";
                input.value = "";
                return;
            }

            const limite =
                tipo === "imagem"
                    ? 10 * 1024 * 1024
                    : 20 * 1024 * 1024;

            if (arquivo.size > limite) {
                status.textContent =
                    `O arquivo deve ter no máximo ${tipo === "imagem" ? "10" : "20"} MB.`;
                input.value = "";
                return;
            }

            const formulario =
                bloco.closest("form");

            formulario.dataset.uploadsImagens =
                String(
                    Number(
                        formulario.dataset.uploadsImagens || 0
                    ) + 1
                );

            definirEstadoUpload(
                botao,
                true,
                "Enviando..."
            );

            try {

                const resultado =
                    await enviarArquivoStorage(
                        tipo === "imagem"
                            ? STORAGE_BUCKET_IMAGENS
                            : STORAGE_BUCKET_DOCUMENTOS,
                        tipo === "imagem"
                            ? "casos/conteudo"
                            : "casos/documentos",
                        arquivo
                    );

                campoUrl.value =
                    resultado.url;

                status.textContent =
                    "Arquivo enviado. Salve o dossiê para confirmar.";

            } catch (erro) {

                status.textContent =
                    erro?.message ||
                    "Não foi possível enviar o arquivo.";

            } finally {

                definirEstadoUpload(
                    botao,
                    false
                );

                formulario.dataset.uploadsImagens =
                    String(
                        Math.max(
                            0,
                            Number(
                                formulario.dataset.uploadsImagens || 1
                            ) - 1
                        )
                    );

                input.value = "";
            }
        }
    );
}


function configurarBlocoNarrativoAdmin(bloco) {

    configurarBlocoConteudoAdmin(
        bloco
    );

    configurarUploadBlocoNarrativoAdmin(
        bloco
    );
   
   configurarLocalizadorImagemNarrativoAdmin(
    bloco
);
    const checkboxSensivel =
        bloco.querySelector(
            "[data-block-sensitive]"
        );

    const categoriaSensivel =
        bloco.querySelector(
            "[data-block-sensitive-category-wrap]"
        );

    checkboxSensivel?.addEventListener(
        "change",
        () => {
            categoriaSensivel.style.display =
                checkboxSensivel.checked
                    ? ""
                    : "none";
        }
    );
}


function inicializarEditorConteudoAdmin(dados = null) {

    const editor =
        document.getElementById(
            "admin-content-blocks"
        );

    if (!editor) {
        return;
    }

    const adicionarBloco = (
        tipo,
        dadosBloco = {}
    ) => {

        const bloco =
            criarBlocoNarrativoAdmin(
                tipo,
                dadosBloco
            );

        if (
    blocoInsercaoSelecionadoAdmin &&
    editor.children[blocoInsercaoSelecionadoAdmin.indice]
) {

    const alvo =
        editor.children[
            blocoInsercaoSelecionadoAdmin.indice
        ];

    if (
        blocoInsercaoSelecionadoAdmin.modo === "apos"
    ) {

        alvo.after(bloco);

    } else {

        alvo.before(bloco);

    }

    blocoInsercaoSelecionadoAdmin = null;

} else {

    editor.appendChild(bloco);

}

        configurarBlocoNarrativoAdmin(
            bloco
        );
    };

    document
        .querySelectorAll(
            "[data-add-content-block]"
        )
        .forEach(botao => {
            botao.addEventListener(
                "click",
                () =>
                    adicionarBloco(
                        botao.dataset.addContentBlock
                    )
            );
        });

  
const blocosExistentes =
    Array.isArray(
        dados?.conteudo_blocos
    )
        ? dados.conteudo_blocos
        : [];

const tiposPermitidosNoEditor = [
    "imagem",
    "documento",
    "video"
];

blocosExistentes
    .slice()
    .sort(
        (a, b) =>
            Number(a.ordem || 0) -
            Number(b.ordem || 0)
    )
    .filter(bloco =>
        tiposPermitidosNoEditor.includes(
            bloco.tipo
        )
    )
    .forEach(bloco => {
        adicionarBloco(
            bloco.tipo,
            bloco
        );
    });

   }

function inicializarDocumentosCaso(
    dados = null
) {

    const input =
        document.getElementById(
            "admin-document-file"
        );

    const botao =
        document.getElementById(
            "admin-document-upload-button"
        );

    const lista =
        document.getElementById(
            "admin-documents-list"
        );

    if (!input || !botao || !lista) {
        return;
    }

    const documentosExistentes =
        normalizarDocumentos(
            dados?.documentos
        );

    lista.innerHTML =
        documentosExistentes
            .map(
                criarItemDocumentoAdmin
            )
            .join("");

const configurarConteudoSensivel = item => {

    const checkbox =
        item.querySelector(
            ".admin-document-sensitive"
        );

    const categoriaWrap =
        item.querySelector(
            ".admin-sensitive-category-wrap"
        );

    const categoria =
        item.querySelector(
            ".admin-document-sensitive-category"
        );

    if (
        !checkbox ||
        !categoriaWrap
    ) {
        return;
    }

    const atualizarEstado = () => {

        if (checkbox.checked) {

            categoriaWrap.style.display = "";

        } else {

            categoriaWrap.style.display = "none";

            if (categoria) {
                categoria.value = "";
            }

        }

    };

    checkbox.addEventListener(
        "change",
        atualizarEstado
    );

    atualizarEstado();
};


lista
    .querySelectorAll(
        ".admin-document-item"
    )
    .forEach(
        configurarConteudoSensivel
    );

    const configurarRemocao =
        item => {

            item
                .querySelector(
                    ".admin-document-remove"
                )
                ?.addEventListener(
                    "click",
                    async () => {

                        const nome =
                            item.dataset
                                .documentName ||
                            "este documento";

                        if (
                            !confirm(
                                `Remover "${nome}" do dossiê?`
                            )
                        ) {
                            return;
                        }

                        const caminho =
                            item.dataset
                                .documentPath;

                        const bucket =
                            item.dataset
                                .documentBucket ||
                            STORAGE_BUCKET_DOCUMENTOS;

                        try {

                            if (caminho) {

                                await excluirArquivoStorage(
                                    bucket,
                                    caminho
                                );
                            }

                            item.remove();

                        } catch (erro) {

                            console.error(
                                "Falha ao remover documento.",
                                erro
                            );

                            alert(
                                "Não foi possível remover o documento."
                            );
                        }
                    }
                );
        };

    lista
        .querySelectorAll(
            ".admin-document-item"
        )
        .forEach(
            configurarRemocao
        );

    botao.addEventListener(
        "click",
        () => input.click()
    );

    input.addEventListener(
        "change",
        async () => {

            const arquivos =
                Array.from(
                    input.files || []
                );

            if (!arquivos.length) {
                return;
            }

            try {

                definirEstadoUpload(
                    botao,
                    true,
                    arquivos.length > 1
                        ? "Enviando documentos..."
                        : "Enviando documento..."
                );

                for (
                    const arquivo
                    of arquivos
                ) {

                    const resultado =
                        await enviarArquivoStorage(
                            STORAGE_BUCKET_DOCUMENTOS,
                            "casos",
                            arquivo
                        );

                    const documento = {

                        nome:
                            resultado.nome,

                        url:
                            resultado.url,

                        caminho:
                            resultado.caminho,

                        bucket:
                            resultado.bucket,

                        tipo:
                            resultado.tipo,

                        tamanho:
                            resultado.tamanho
                    };

                    lista.insertAdjacentHTML(
                        "beforeend",
                        criarItemDocumentoAdmin(
                            documento
                        )
                    );

configurarConteudoSensivel(
    lista.lastElementChild
);

                    configurarRemocao(
                        lista.lastElementChild
                    );
                }

            } catch (erro) {

                console.error(
                    "Falha no upload de documentos.",
                    erro
                );

                alert(
                    erro?.message ||
                    "Não foi possível enviar um dos documentos."
                );

            } finally {

                definirEstadoUpload(
                    botao,
                    false
                );

                input.value = "";
            }
        }
    );
}


/* ==========================================================================
   BANCO DE CASOS
   ========================================================================== */

function imagemVitrine(url) {
    return window.ArquivoListagens?.preview?.(url) || url || "";
}

async function carregarCasosSupabase(listagem = false) {

    try {

        const supabaseClient =
            await obterClienteSupabase();

        const tabela = supabaseClient.from("Casos");
        const consulta = listagem
            ? tabela.select("id,titulo,titulo_vitrine,categoria,resumo,imagem,local,ano,status,status_publicacao,acompanhamento_status,published_at,created_at")
                .eq("status_publicacao", "publicado")
            : tabela.select("*");
        const {data, error} = await consulta.order("created_at", {ascending:false});

        if (error) {
            throw error;
        }

        casosSupabase =
            Array.isArray(data)
                ? data
                : [];

        if (!listagem || !document.body.classList.contains("forensic-page")) carregarCasos();
        if (!listagem || (!document.body.classList.contains("archive-page") &&
            !new URLSearchParams(location.search).has("id"))) carregarForense();

    } catch (erro) {

        console.error(
            "Não foi possível carregar os casos do Supabase.",
            erro
        );
    }
}


/* ==========================================================================
   BANCO DE PERÍCIAS
   ========================================================================== */

async function carregarPericiasSupabase(listagem = false) {

    try {

        const supabaseClient =
            await obterClienteSupabase();

        const tabela = supabaseClient.from("pericias");
        const id = listagem && new URLSearchParams(location.search).get("id");
        const campos = "id,titulo,categoria,resumo,imagem,legenda_imagem,status_publicacao,publicado_em,created_at,introducao,como_funciona";
        const consulta = listagem
            ? tabela.select(campos).eq("status_publicacao", "publicado")
            : tabela.select("*");
        const [grade, artigo] = await Promise.all([
            consulta.order("created_at", {ascending:false}),
            id && /^\d+$/.test(id) ? supabaseClient.from("pericias").select("*")
                .eq("status_publicacao","publicado").eq("id",id).maybeSingle() : null
        ]);
        const {data, error} = grade;
        if (artigo?.error) throw artigo.error;
        if (id && data) {
            const i = data.findIndex(item => String(item.id) === id);
            if (i >= 0) {
                if (artigo?.data) data[i] = artigo.data;
                else data.splice(i,1);
            }
        }

        if (error) {
            throw error;
        }

        periciasSupabase =
            Array.isArray(data)
                ? data
                : [];

        carregarForense();

    } catch (erro) {

        /*
         * A tabela será criada na próxima etapa do projeto.
         * Até lá, a falha fica isolada e não impede o restante do site.
         */
        console.warn(
            "A área de perícias aguarda a configuração da tabela no Supabase.",
            erro
        );

        // Não apagar as perícias já entregues no HTML se a rede falhar.
        periciasSupabase = window.ArquivoListagens?.read("pericias") || [];
    }
}


function casoEstaPublicado(
    caso
) {

    /*
     * Registros sem a coluna status_publicacao
     * (legado / antes da migração SQL) são
     * tratados como publicados.
     */

    const status =
        String(
            caso?.status_publicacao ||
            "publicado"
        ).toLowerCase();

    return status === "publicado" && (!window.ArquivoListagens || window.ArquivoListagens.published(caso));
}


function obterTodosCasos() {

    const iniciais =
        window.ArquivoListagens?.has("Casos") ? [] : obterCasosIniciais();

    const casosSupabasePublicos =
        casosSupabase.filter(
            casoEstaPublicado
        );

    const idsSupabase =
        new Set(
            casosSupabasePublicos.map(
                caso =>
                    String(caso.id)
            )
        );

    const casosIniciaisFiltrados =
        iniciais.filter(
            caso =>
                !idsSupabase.has(
                    String(caso.id)
                )
        );

    return [
        ...casosSupabasePublicos,
        ...casosIniciaisFiltrados
    ];
}


/* ==========================================================================
   RENDERIZAÇÃO DOS CASOS
   ========================================================================== */

function tituloVitrine(table, caso) {
    return caso.titulo_vitrine || window.ArquivoListagens?.cardTitle?.(table, caso) || caso.titulo;
}

function criarCardCaso(caso) {
    const tituloCard = tituloVitrine('Casos', caso) || 'Dossiê';

    return `
        <article
            class="case-card"
            data-case-id="${escaparHTML(caso.id)}"
        >

            <button
                type="button"
                class="content-favorite-button"
                aria-label="Adicionar caso aos favoritos"
                data-favorite-type="case"
                data-favorite-id="${escaparHTML(caso.id)}"
                data-favorite-title="${escaparHTML(caso.titulo || "Dossiê") }"
                data-favorite-subtitle="${escaparHTML(caso.categoria || "Caso") }"
                data-favorite-image="${escaparHTML(caso.imagem || "") }"
                data-favorite-url="${obterURLPublicaDossie(caso)}"
            >
                <i class="fa-regular fa-bookmark"></i>
            </button>

            <a
                href="${obterURLPublicaDossie(caso)}"
                class="case-card-link"
                aria-label="Abrir dossiê: ${escaparHTML(tituloCard)}"
            >

                <div class="card-image">

                    <img
                        src="${escaparHTML(imagemVitrine(caso.imagem))}"
                        alt="${escaparHTML(caso.titulo)}"
                        loading="lazy" decoding="async" width="800" height="500"
                        onerror="this.onerror=null;this.src='imagem-compartilhamento.jpg';"
                    >

                    <span class="badge status">
                        ${escaparHTML(
                            caso.status ||
                            "EM ARQUIVO"
                        )}
                    </span>

                </div>

                <div class="card-content">
                    ${window.ArquivoTracking?.badge(caso)||""}
                    <span class="badge category">
                        ${escaparHTML(
                            caso.categoria ||
                            "ARQUIVO"
                        )}
                    </span>

                    <h3>
                        ${escaparHTML(tituloCard)}
                    </h3>

                    <div class="card-meta">

                        <span>
                            <i class="fa-solid fa-location-dot"></i>
                            ${escaparHTML(
                                caso.local ||
                                "Local desconhecido"
                            )}
                        </span>

                        <span>
                            <i class="fa-solid fa-calendar"></i>
                            ${escaparHTML(
                                caso.ano ||
                                "Data desconhecida"
                            )}
                        </span>

                    </div>

                    <p class="card-summary">
                        ${escaparHTML(
                            caso.resumo ||
                            "Sem resumo disponível."
                        )}
                    </p>

                    <span class="btn-read-more">
                        Abrir dossiê
                        <i class="fa-solid fa-arrow-right"></i>
                    </span>

                </div>

            </a>

        </article>
    `;
}


function carregarCasos() {

    const grid =
        document.getElementById(
            "grid-casos"
        );

    if (!grid) {
        return;
    }

    const casos =
        obterTodosCasos()
            .filter(
                caso =>
                    String(
                        caso.categoria
                    ).toUpperCase() !==
                    "PERÍCIA"
            );

    if (casos.length === 0) {

        grid.innerHTML = `
            <div class="empty-state">
                <i class="fa-solid fa-folder-open"></i>
                <h3>Acervo vazio</h3>
                <p>
                    Nenhum dossiê disponível no momento.
                </p>
            </div>
        `;

        return;
    }

    grid.innerHTML =
        casos
            .map(criarCardCaso)
            .join("");
    document.dispatchEvent(new Event("arquivo:casos-carregados"));
}


/* ==========================================================================
   PERÍCIA / FILTROS FORENSES
   ========================================================================== */

function normalizarTextoForense(valor) {

    return String(valor || "")
        .normalize("NFD")
        .replace(
            /[\u0300-\u036f]/g,
            ""
        )
        .toLowerCase()
        .trim();
}
function identificarTipoForense(caso) {

    const texto =
        normalizarTextoForense(
            [
                caso.titulo,
                caso.resumo,
                caso.historia,
                caso.descricao,
                caso.categoria,
                caso.tipoForense,
                caso.tag
            ].join(" ")
        );

    if (
        texto.includes("papiloscopia") ||
        texto.includes(
            "impressao digital"
        ) ||
        texto.includes(
            "impressoes digitais"
        ) ||
        texto.includes("datiloscopia")
    ) {
        return "papiloscopia";
    }

    if (
        texto.includes("dna") ||
        texto.includes("biologico") ||
        texto.includes("biologica") ||
        texto.includes("sangue") ||
        texto.includes("saliva") ||
        texto.includes("genetica")
    ) {
        return "biologica";
    }

    if (
        texto.includes("vestigio") ||
        texto.includes("quimica") ||
        texto.includes("luminol") ||
        texto.includes("toxicologia") ||
        texto.includes("substancia") ||
        texto.includes("reagente")
    ) {
        return "vestigios";
    }

    return "geral";
}


const estadoFiltroForense = { busca: "", tipo: "todos", ordem: "recentes" };

function obterPericiasParaGrade() {
    const novas = (Array.isArray(periciasSupabase) ? periciasSupabase : []).filter(casoEstaPublicado).map(item => ({ ...item, origem_forense: "nova" }));
    const legadas = obterTodosCasos().filter(item => String(item.categoria).toUpperCase() === "PERÍCIA").map(item => ({ ...item, origem_forense: "legada" }));
    const titulosNovos = new Set(novas.map(item => normalizarTextoForense(item.titulo)));
    return novas.concat(legadas.filter(item => !titulosNovos.has(normalizarTextoForense(item.titulo))));
}

function criarCardPericia(pericia) {
    const url = pericia.__static_url || ("pericia.html?id=" + encodeURIComponent(pericia.id) + "#forense");
    return '<article class="case-card" data-forensic-id="' + escaparHTML(pericia.id) + '">' +
        '<button type="button" class="content-favorite-button" aria-label="Adicionar perícia aos favoritos" data-favorite-type="forensic" data-favorite-id="' + escaparHTML(pericia.id) + '" data-favorite-title="' + escaparHTML(pericia.titulo || "Perícia") + '" data-favorite-subtitle="' + escaparHTML(pericia.categoria || "Ciência Forense") + '" data-favorite-image="' + escaparHTML(pericia.imagem || "") + '" data-favorite-url="' + escaparHTML(url) + '"><i class="fa-regular fa-bookmark"></i></button>' +
        '<a href="' + escaparHTML(url) + '" class="case-card-link" aria-label="Abrir perícia: ' + escaparHTML(pericia.titulo || "") + '">' +
        '<div class="card-image"><img src="' + escaparHTML(imagemVitrine(pericia.imagem)) + '" alt="' + escaparHTML(pericia.legenda_imagem || pericia.titulo || "") + '" loading="lazy" decoding="async" width="800" height="500" onerror="this.onerror=null;this.src=\'imagem-compartilhamento.jpg\';"><span class="badge status">TÉCNICO / METODOLÓGICO</span></div>' +
        '<div class="card-content"><span class="badge category">' + escaparHTML(pericia.categoria || "PERÍCIA") + '</span><h3>' + escaparHTML(pericia.titulo || "Matéria forense") + '</h3>' +
        '<div class="card-meta"><span><i class="fa-solid fa-flask-vial"></i> Ciência Forense</span><span><i class="fa-solid fa-file-lines"></i> Artigo técnico</span></div>' +
        '<p class="card-summary">' + escaparHTML(pericia.resumo || "Sem resumo disponível.") + '</p><span class="btn-read-more">Abrir perícia <i class="fa-solid fa-arrow-right"></i></span></div></a></article>';
}

// Interpreta somente marcadores Markdown no início de um parágrafo.
// Todos os textos passam por escaparHTML para impedir injeção de HTML.
function renderizarTextoEditorialComTitulos(valor) {
    return String(valor || "")
        .split(/\n\s*\n/)
        .map(trecho => trecho.trim())
        .filter(Boolean)
        .map(trecho => {
            const titulo = trecho.match(/^(#{2,3})[ \t]+([^\n]+)$/);
            if (titulo) {
                const nivel = titulo[1].length === 2 ? "h3" : "h4";
                return "<" + nivel + ' class="archive-editorial-heading archive-editorial-heading--' +
                    nivel + '">' + escaparHTML(titulo[2]) + "</" + nivel + ">";
            }
            return "<p>" + escaparHTML(trecho).replace(/\n/g, "<br>") + "</p>";
        }).join("");
}

function paragrafosPericia(valor) {
    return renderizarTextoEditorialComTitulos(valor);
}

function renderizarCasosRelacionadosPericia(valor) {
    return String(valor || "").split(/\n\s*\n/).map(trecho => {
        const vinculo = trecho.trim().match(/^([^|\n]+?)\s*\|\s*((?:(?:https:\/\/arquivosombrio\.net\.br)?\/)?(?:garimpo|dossies)\.html\?id=\d+)$/);
        if (!vinculo) return paragrafosPericia(trecho);
        return '<p><a href="' + escaparHTML(vinculo[2]) + '">' +
            escaparHTML(vinculo[1].trim()) + "</a></p>";
    }).join("");
}

function renderizarDetalhePericia(grid, pericia) {
    const secoes = [
        ["Introdução", pericia.introducao], ["Como funciona", pericia.como_funciona],
        ["História da técnica", pericia.historia_tecnica], ["Aplicação em casos reais", pericia.aplicacao_casos_reais],
        ["Limitações e controvérsias", pericia.limitacoes_controversias], ["Curiosidades", pericia.curiosidades],
        ["Casos relacionados", pericia.casos_relacionados, renderizarCasosRelacionadosPericia], ["Fontes", pericia.fontes]
    ].filter(item => String(item[1] || "").trim());
    const imagem = pericia.imagem ? '<figure class="forensic-detail-image"><img src="' + escaparHTML(pericia.imagem) + '" alt="' + escaparHTML(pericia.legenda_imagem || pericia.titulo || "") + '">' + (pericia.legenda_imagem ? "<figcaption>" + escaparHTML(pericia.legenda_imagem) + (pericia.fonte_imagem ? " · " + escaparHTML(pericia.fonte_imagem) : "") + "</figcaption>" : "") + "</figure>" : "";
    grid.innerHTML = '<article class="forensic-detail"><a class="forensic-back" href="pericia.html#forense"><i class="fa-solid fa-arrow-left"></i> Voltar para todas as perícias</a><header><span class="badge category">' + escaparHTML(pericia.categoria || "CIÊNCIA FORENSE") + '</span><h1>' + escaparHTML(pericia.titulo || "Matéria forense") + '</h1><p>' + escaparHTML(pericia.resumo || "") + '</p></header>' + imagem + '<div class="forensic-detail-content">' + secoes.map(item => "<section><h2>" + escaparHTML(item[0]) + "</h2>" + (item[2] || paragrafosPericia)(item[1]) + "</section>").join("") + "</div></article>";
    window.ArquivoSEO?.aplicar({
        id: pericia.id,
        titulo: pericia.titulo,
        descricao: pericia.resumo,
        imagem: pericia.imagem || pericia.imagem_capa,
        caminho: "pericia.html",
        secao: "Ciência Forense",
        publicadoEm: pericia.publicado_em,
        modificadoEm: pericia.updated_at,
        createdAt: pericia.created_at
    });
}

function atualizarCategoriasForenses() {
    const select = document.getElementById("forensic-type");
    if (!select) return;
    const atual = select.value || estadoFiltroForense.tipo;
    const categorias = [...new Set(obterPericiasParaGrade().map(item => String(item.categoria || "Geral").trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b, "pt-BR"));
    select.innerHTML = '<option value="todos">Todos os assuntos</option>' + categorias.map(cat => '<option value="' + escaparHTML(normalizarTextoForense(cat)) + '">' + escaparHTML(cat) + "</option>").join("");
    if ([...select.options].some(opcao => opcao.value === atual)) select.value = atual;
}

function carregarForense() {
    const grid = document.getElementById("grid-forense");
    if (!grid) return;
    const secaoForense = grid.closest(".forensic-section");
    const id = new URLSearchParams(location.search).get("id");
    if (id) {
        const selecionada = (Array.isArray(periciasSupabase) ? periciasSupabase : []).find(item => String(item.id) === String(id) && String(item.status_publicacao || "").trim().toLowerCase() === "publicado");
        if (selecionada) {
            secaoForense?.classList.add("forensic-detail-mode");
            renderizarDetalhePericia(grid, selecionada);
            const candidatos=(Array.isArray(periciasSupabase)?periciasSupabase:[])
              .filter(item=>String(item.categoria||"")===String(selecionada.categoria||""));
            window.ArquivoLeiturasRelacionadas?.render(grid,candidatos,{
              currentId:selecionada.id,route:"pericia.html",anchor:"#forense",archive:"pericia.html",
              heading:"Outras técnicas desta especialidade",
              note:"Conteúdos da mesma especialidade forense. A indicação não constitui laudo nem associação entre investigações."
            });
            document.querySelector(".forensic-tools")?.setAttribute("hidden", "");
            document.getElementById("forensic-results-status")?.setAttribute("hidden", "");
            return;
        }
    }
    secaoForense?.classList.remove("forensic-detail-mode");
    document.querySelector(".forensic-tools")?.removeAttribute("hidden");
    document.getElementById("forensic-results-status")?.removeAttribute("hidden");
    atualizarCategoriasForenses();
    let itens = obterPericiasParaGrade();
    const busca = normalizarTextoForense(estadoFiltroForense.busca);
    if (busca) itens = itens.filter(item => normalizarTextoForense([item.titulo,item.categoria,item.resumo,item.introducao,item.como_funciona].join(" ")).includes(busca));
    if (estadoFiltroForense.tipo !== "todos") itens = itens.filter(item => normalizarTextoForense(item.categoria || "Geral") === estadoFiltroForense.tipo);
    itens.sort((a,b) => {
        if (estadoFiltroForense.ordem === "az") return String(a.titulo||"").localeCompare(String(b.titulo||""),"pt-BR");
        if (estadoFiltroForense.ordem === "za") return String(b.titulo||"").localeCompare(String(a.titulo||""),"pt-BR");
        const da = new Date(a.created_at || a.criadoEm || 0).getTime() || 0, db = new Date(b.created_at || b.criadoEm || 0).getTime() || 0;
        return estadoFiltroForense.ordem === "antigos" ? da-db : db-da;
    });
    const status = document.getElementById("forensic-results-status");
    if (status) status.textContent = itens.length === 1 ? "1 matéria encontrada" : itens.length + " matérias encontradas";
    grid.innerHTML = itens.length ? itens.map(item => item.origem_forense === "nova" ? criarCardPericia(item) : criarCardCaso(item)).join("") : '<div class="empty-state"><i class="fa-solid fa-magnifying-glass"></i><h3>Nenhuma perícia encontrada</h3><p>Tente outro nome ou selecione todos os assuntos.</p></div>';
}

function inicializarFiltrosForenses() {
    const busca = document.getElementById("forensic-search"), tipo = document.getElementById("forensic-type"), ordem = document.getElementById("forensic-order"), limpar = document.getElementById("forensic-clear");
    busca?.addEventListener("input", () => { estadoFiltroForense.busca = busca.value; carregarForense(); });
    tipo?.addEventListener("change", () => { estadoFiltroForense.tipo = tipo.value; carregarForense(); });
    ordem?.addEventListener("change", () => { estadoFiltroForense.ordem = ordem.value; carregarForense(); });
    limpar?.addEventListener("click", () => { estadoFiltroForense.busca=""; estadoFiltroForense.tipo="todos"; estadoFiltroForense.ordem="recentes"; if(busca)busca.value=""; if(tipo)tipo.value="todos"; if(ordem)ordem.value="recentes"; carregarForense(); });
}

/* ==========================================================================
   LIVROS
   ========================================================================== */

function normalizarLinksAfiliados(links) {

    if (!Array.isArray(links)) {
        return [];
    }

    return links
        .map(link => ({
            loja:
                String(
                    link?.loja || ""
                ).trim(),

            formato:
                String(
                    link?.formato || ""
                ).trim(),

            url:
                String(
                    link?.url || ""
                ).trim(),

            destaque:
                String(
                    link?.destaque || ""
                ).trim()
        }))
        .filter(
            link =>
                link.loja ||
                link.formato ||
                link.url ||
                link.destaque
        );
}


function normalizarURLComercial(url) {

    const valor =
        String(url || "").trim();

    if (!valor) {
        return "";
    }

    try {

        const urlValida =
            new URL(valor);

        if (
            urlValida.protocol !==
                "https:" &&
            urlValida.protocol !==
                "http:"
        ) {
            return "";
        }

        return urlValida.href;

    } catch (erro) {

        return "";
    }
}


function renderizarLinksAfiliadosLivro(
    livro
) {

    const links =
        normalizarLinksAfiliados(
            livro.linksAfiliados
        )
            .map(link => ({
                ...link,
                url:
                    normalizarURLComercial(
                        link.url
                    )
            }))
            .filter(
                link => link.url
            );

    if (!links.length) {
        return "";
    }

    return `
        <div class="book-commerce">

            <div class="book-commerce-heading">

                <span>
                    ONDE ENCONTRAR
                </span>

                <p>
                    Edições e ofertas em lojas parceiras.
                </p>

            </div>

            <div class="book-commerce-links">

                ${
                    links
                        .map(
                            link => `

                                <a
                                    class="book-commerce-link"
                                    href="${escaparHTML(link.url)}"
                                    target="_blank"
                                    rel="sponsored nofollow noopener noreferrer"
                                >

                                    <span class="book-commerce-store">
                                        ${escaparHTML(
                                            link.loja ||
                                            "Loja parceira"
                                        )}
                                    </span>

                                    ${
                                        link.formato
                                            ? `
                                                <small>
                                                    ${escaparHTML(
                                                        link.formato
                                                    )}
                                                </small>
                                            `
                                            : ""
                                    }

                                    <strong>
                                        ${escaparHTML(
                                            link.destaque ||
                                            "Consultar oferta"
                                        )}
                                    </strong>

                                    <i class="fa-solid fa-arrow-up-right-from-square"></i>

                                </a>

                            `
                        )
                        .join("")
                }

            </div>

            <p class="book-affiliate-disclosure">
                Alguns links são de afiliados. O Arquivo Sombrio
                pode receber comissão sem custo adicional para você.
            </p>

        </div>
    `;
}


function criarLinhaAfiliado(link = {}) {

    const loja =
        escaparHTML(link.loja || "");

    const formato =
        escaparHTML(link.formato || "");

    const url =
        escaparHTML(link.url || "");

    const destaque =
        escaparHTML(link.destaque || "");

    return `
        <div class="admin-affiliate-row">

            <label>
                Loja
                <input
                    type="text"
                    class="admin-affiliate-store"
                    value="${loja}"
                    placeholder="Ex.: Shopee"
                >
            </label>

            <label>
                Formato
                <input
                    type="text"
                    class="admin-affiliate-format"
                    value="${formato}"
                    placeholder="Físico, Digital, Audiobook..."
                >
            </label>

            <label class="admin-affiliate-url-field">
                Link
                <input
                    type="url"
                    class="admin-affiliate-url"
                    value="${url}"
                    placeholder="https://..."
                >
            </label>

            <label>
                Texto da oferta
                <input
                    type="text"
                    class="admin-affiliate-highlight"
                    value="${destaque}"
                    placeholder="Consultar oferta"
                >
            </label>

            <button
                type="button"
                class="admin-remove-affiliate-link"
                aria-label="Remover link comercial"
                title="Remover link"
            >
                <i class="fa-solid fa-trash"></i>
            </button>

        </div>
    `;
}


function adicionarLinhaAfiliado(
    container,
    link = {}
) {

    if (!container) {
        return;
    }

    container.insertAdjacentHTML(
        "beforeend",
        criarLinhaAfiliado(link)
    );

    const linha =
        container.lastElementChild;

    linha
        ?.querySelector(
            ".admin-remove-affiliate-link"
        )
        ?.addEventListener(
            "click",
            () => linha.remove()
        );
}


function coletarLinksAfiliadosAdmin() {

    return Array
        .from(
            document.querySelectorAll(
                "#admin-affiliate-links .admin-affiliate-row"
            )
        )
        .map(linha => {

            const loja =
                linha
                    .querySelector(
                        ".admin-affiliate-store"
                    )
                    ?.value
                    .trim() || "";

            const formato =
                linha
                    .querySelector(
                        ".admin-affiliate-format"
                    )
                    ?.value
                    .trim() || "";

            const url =
                linha
                    .querySelector(
                        ".admin-affiliate-url"
                    )
                    ?.value
                    .trim() || "";

            const destaque =
                linha
                    .querySelector(
                        ".admin-affiliate-highlight"
                    )
                    ?.value
                    .trim() || "";

            return {
                loja,
                formato,
                url,
                destaque
            };
        })
        .filter(link =>
            link.loja ||
            link.formato ||
            link.url ||
            link.destaque
        );
}

async function carregarLivrosSupabase() {

    try {

        const supabaseClient =
            await obterClienteSupabase();

        const {
            data,
            error
        } =
            await supabaseClient
                .from("livros")
                .select("*")
                .order(
                    "created_at",
                    {
                        ascending: false
                    }
                );

        if (error) {
            throw error;
        }

        livrosSupabase =
            Array.isArray(data)
                ? data.map(
                    livro => ({
                        ...livro,

                        linksAfiliados:
                            Array.isArray(
                                livro.links_afiliados
                            )
                                ? livro.links_afiliados
                                : []
                    })
                )
                : [];

        carregarLivros();

    } catch (erro) {

        console.error(
            "Não foi possível carregar os livros do Supabase:",
            erro
        );

        livrosSupabase = [];

        carregarLivros();
    }
}


function obterTodosLivros() {

    const idsSupabase =
        new Set(
            livrosSupabase.map(
                livro =>
                    String(
                        livro.id
                    )
            )
        );

    const iniciaisFiltrados =
        livrosIniciais.filter(
            livro =>
                !idsSupabase.has(
                    String(
                        livro.id
                    )
                )
        );

    return [
        ...livrosSupabase,
        ...iniciaisFiltrados
    ];
}

function normalizarTextoLivro(valor) {

    return String(valor || "")
        .normalize("NFD")
        .replace(
            /[\u0300-\u036f]/g,
            ""
        )
        .toLowerCase()
        .trim();
}
function obterDataLivro(livro) {

    const valor =
        livro.criadoEm ||
        livro.created_at ||
        livro.dataCadastro ||
        "";

    const timestamp =
        Date.parse(valor);

    if (!Number.isNaN(timestamp)) {
        return timestamp;
    }

    const idNumerico =
        Number(livro.id);

    if (
        Number.isFinite(idNumerico) &&
        idNumerico > 1000000000000
    ) {
        return idNumerico;
    }

    return 0;
}


function livroEhRecomendado(livro) {

    if (
        typeof livro.recomendado ===
        "boolean"
    ) {
        return livro.recomendado;
    }

    const texto =
        normalizarTextoLivro(
            `${livro.tag || ""} ${livro.destaque || ""}`
        );

    return texto.includes(
        "recomendado"
    );
}


function livroTemLinkCompra(livro) {

    return normalizarLinksAfiliados(
        livro.linksAfiliados
    ).some(
        link =>
            Boolean(
                normalizarURLComercial(
                    link.url
                )
            )
    );
}


function carregarLivros() {

    const grid =
        document.getElementById(
            "grid-livros"
        );

    if (!grid) {
        return;
    }

    const livros =
        obterTodosLivros();

    if (livros.length === 0) {

        grid.innerHTML = `
            <div class="empty-state">

                <i class="fa-solid fa-book"></i>

                <h3>
                    Nenhuma recomendação
                </h3>

                <p>
                    O arquivo ainda não possui livros cadastrados.
                </p>

            </div>
        `;

        return;
    }


    function identificarCategoria(livro) {

        const categoriaOriginal =
            livro.categoriaLivro ||
            livro.categoria ||
            livro.tag ||
            "";

        const categoria =
            normalizarTextoLivro(
                categoriaOriginal
            );

        if (
            categoria.includes("crime real") ||
            categoria.includes("true crime")
        ) {
            return {
                id: "crimes-reais",
                nome: "Crimes Reais"
            };
        }

        if (
            categoria.includes("terror") ||
            categoria.includes("horror")
        ) {
            return {
                id: "terror",
                nome: "Terror"
            };
        }

        if (
            categoria.includes("mister")
        ) {
            return {
                id: "misterios",
                nome: "Mistérios"
            };
        }

        if (
            categoria.includes("serial")
        ) {
            return {
                id: "serial-killers",
                nome: "Serial Killers"
            };
        }

        if (
            categoria.includes("forense") ||
            categoria.includes("pericia")
        ) {
            return {
                id: "forense",
                nome: "Ciência Forense"
            };
        }

        if (
            categoria.includes("psicologia") ||
            categoria.includes("criminologia")
        ) {
            return {
                id: "psicologia-criminal",
                nome: "Psicologia Criminal"
            };
        }

        if (
            categoria.includes("sem solucao") ||
            categoria.includes("nao solucionado")
        ) {
            return {
                id: "casos-sem-solucao",
                nome: "Casos sem Solução"
            };
        }

        if (
            categoria.includes("lenda") ||
            categoria.includes("folclore")
        ) {
            return {
                id: "lendas",
                nome: "Lendas & Folclore"
            };
        }

        if (
            categoria.includes("arquivo") ||
            categoria.includes("segredo")
        ) {
            return {
                id: "arquivos-secretos",
                nome: "Arquivos Secretos"
            };
        }

        return {
            id: "outros",
            nome:
                categoriaOriginal ||
                "Outros"
        };
    }


    const categorias =
        new Map();

    livros.forEach(
        livro => {

            const categoria =
                identificarCategoria(
                    livro
                );

            if (!categorias.has(categoria.id)) {

                categorias.set(
                    categoria.id,
                    {
                        id: categoria.id,
                        nome: categoria.nome,
                        livros: []
                    }
                );
            }

            categorias
                .get(categoria.id)
                .livros
                .push(livro);
        }
    );


    function renderizarEstantes() {

        grid.innerHTML = `
            <div class="bookshelf-library">

                <div class="bookshelf-intro">

                    <span>
                        ESCOLHA UMA ESTANTE
                    </span>

                    <p>
                        Cada volume foi arquivado de acordo com o tema da investigação.
                    </p>

                </div>

                <div class="bookshelf">

                    ${
                        Array
                            .from(
                                categorias.values()
                            )
                            .map(
                                categoria => `
                                    <button
                                        type="button"
                                        class="bookshelf-spine"
                                        data-categoria="${escaparHTML(categoria.id)}"
                                    >

                                        <span class="bookshelf-spine-title">
                                            ${escaparHTML(categoria.nome)}
                                        </span>

                                        <small>
                                            ${categoria.livros.length}
                                        </small>

                                    </button>
                                `
                            )
                            .join("")
                    }

                </div>

                <div class="bookshelf-base"></div>

            </div>
        `;

        grid
            .querySelectorAll(
                ".bookshelf-spine"
            )
            .forEach(lombada => {

                lombada.addEventListener(
                    "click",
                    () => {

                        const categoria =
                            categorias.get(
                                lombada.dataset.categoria
                            );

                        if (categoria) {
                            renderizarCategoria(
                                categoria
                            );
                        }
                    }
                );
            });
    }


    function criarOpcoesUnicas(
        lista,
        campo
    ) {

        return Array.from(
            new Set(
                lista
                    .map(item =>
                        String(
                            item?.[campo] || ""
                        ).trim()
                    )
                    .filter(Boolean)
            )
        ).sort(
            (a, b) =>
                a.localeCompare(
                    b,
                    "pt-BR",
                    { sensitivity: "base" }
                )
        );
    }


    function criarCardLivro(
        livro,
        categoria
    ) {

        const metadados = [];

        if (livro.ano) {
            metadados.push(
                `<span><i class="fa-regular fa-calendar"></i>${escaparHTML(livro.ano)}</span>`
            );
        }

        if (livro.editora) {
            metadados.push(
                `<span><i class="fa-solid fa-building-columns"></i>${escaparHTML(livro.editora)}</span>`
            );
        }

        return `
            <article class="book-card" data-book-id="${escaparHTML(livro.id || livro.titulo || "livro")}">

                <button
                    type="button"
                    class="content-favorite-button"
                    aria-label="Adicionar livro aos favoritos"
                    data-favorite-type="book"
                    data-favorite-id="${escaparHTML(livro.id || livro.titulo || "livro") }"
                    data-favorite-title="${escaparHTML(livro.titulo || "Livro") }"
                    data-favorite-subtitle="${escaparHTML(livro.autor || "Autor não informado") }"
                    data-favorite-image="${escaparHTML(livro.capa || "") }"
                    data-favorite-url="index.html#livros"
                >
                    <i class="fa-regular fa-bookmark"></i>
                </button>

                <div class="book-image">

                    <img
                        src="${escaparHTML(
                            livro.capa || ""
                        )}"
                        alt="${escaparHTML(
                            livro.titulo || "Livro"
                        )}"
                        loading="lazy"
                        decoding="async"
                        referrerpolicy="no-referrer"
                        onerror="if(!this.dataset.capaDireta){this.dataset.capaDireta='1';try{const original=new URL(this.src).searchParams.get('url');if(original){this.src=original;return;}}catch(erro){} }this.onerror=null;this.src='icon-512.png';this.alt='Capa temporariamente indisponível';"
                    >

                    ${
                        livroEhRecomendado(livro)
                            ? `
                                <span class="book-label">
                                    RECOMENDADO
                                </span>
                            `
                            : ""
                    }

                </div>

                <div class="book-content">

                    <span class="book-category">
                        ${escaparHTML(
                            livro.tag ||
                            categoria.nome
                        )}
                    </span>

                    <h3>
                        ${escaparHTML(
                            livro.titulo ||
                            "Sem título"
                        )}
                    </h3>

                    <p class="book-author">
                        ${escaparHTML(
                            livro.autor ||
                            "Autor não informado"
                        )}
                    </p>

                    ${
                        metadados.length
                            ? `
                                <div class="book-meta">
                                    ${metadados.join("")}
                                </div>
                            `
                            : ""
                    }

                    <p class="book-description">
                        ${escaparHTML(
                            livro.descricao || ""
                        )}
                    </p>

                    ${renderizarLinksAfiliadosLivro(
                        livro
                    )}

                </div>

            </article>
        `;
    }


    function renderizarCategoria(
        categoria
    ) {

        const autores =
            criarOpcoesUnicas(
                categoria.livros,
                "autor"
            );

        const editoras =
            criarOpcoesUnicas(
                categoria.livros,
                "editora"
            );

        const anos =
            Array.from(
                new Set(
                    categoria.livros
                        .map(livro =>
                            Number(livro.ano)
                        )
                        .filter(ano =>
                            Number.isFinite(ano) &&
                            ano > 0
                        )
                )
            )
                .sort((a, b) => b - a);

        grid.innerHTML = `
            <div class="books-category-view">

                <div class="books-category-header">

                    <button
                        type="button"
                        class="books-back-button"
                        id="voltar-estantes"
                    >
                        <i class="fa-solid fa-arrow-left"></i>
                        VOLTAR ÀS ESTANTES
                    </button>

                    <div>

                        <span>
                            ESTANTE SELECIONADA
                        </span>

                        <h3>
                            ${escaparHTML(
                                categoria.nome
                            )}
                        </h3>

                        <p>
                            ${categoria.livros.length}
                            ${
                                categoria.livros.length === 1
                                    ? "livro arquivado"
                                    : "livros arquivados"
                            }
                        </p>

                    </div>

                </div>


                <div class="books-filter-panel">

                    <div class="books-filter-search">

                        <i class="fa-solid fa-magnifying-glass"></i>

                        <input
                            type="search"
                            id="books-search"
                            placeholder="Pesquisar título, autor ou editora..."
                            autocomplete="off"
                        >

                        <button
                            type="button"

                        </button>

                    </div>

                    <div class="books-filter-chips">

                        <button
                            type="button"
                            class="books-filter-chip active"
                            data-book-highlight="todos"
                        >
                            Todos
                        </button>

                        <button
                            type="button"
                            class="books-filter-chip"
                            data-book-highlight="recomendados"
                        >
                            Recomendados
                        </button>

                        <button
                            type="button"
                            class="books-filter-chip"
                            data-book-highlight="comprar"
                        >
                            Com link de compra
                        </button>

                    </div>

                    <div class="books-filter-grid">

                        <label>
                            ORDENAR POR
                            <select id="books-sort">
                                <option value="recentes">
                                    Adicionados recentemente
                                </option>

                                <option value="antigos-adicionados">
                                    Adicionados há mais tempo
                                </option>

                                <option value="titulo-az">
                                    Título: A–Z
                                </option>

                                <option value="titulo-za">
                                    Título: Z–A
                                </option>

                                <option value="autor-az">
                                    Autor: A–Z
                                </option>

                                <option value="autor-za">
                                    Autor: Z–A
                                </option>

                                <option value="ano-recente">
                                    Ano: mais recente
                                </option>

                                <option value="ano-antigo">
                                    Ano: mais antigo
                                </option>
                            </select>
                        </label>


                        <label>
                            AUTOR

                            <select id="books-author-filter">

                                <option value="">
                                    Todos os autores
                                </option>

                                ${
                                    autores
                                        .map(autor => `
                                            <option value="${escaparHTML(autor)}">
                                                ${escaparHTML(autor)}
                                            </option>
                                        `)
                                        .join("")
                                }

                            </select>
                        </label>


                        <label>
                            ANO

                            <select id="books-year-filter">

                                <option value="">
                                    Todos os anos
                                </option>

                                ${
                                    anos
                                        .map(ano => `
                                            <option value="${ano}">
                                                ${ano}
                                            </option>
                                        `)
                                        .join("")
                                }

                            </select>
                        </label>


                        <label>
                            EDITORA

                            <select id="books-publisher-filter">

                                <option value="">
                                    Todas as editoras
                                </option>

                                ${
                                    editoras
                                        .map(editora => `
                                            <option value="${escaparHTML(editora)}">
                                                ${escaparHTML(editora)}
                                            </option>
                                        `)
                                        .join("")
                                }

                            </select>
                        </label>

                    </div>


                    <div class="books-results-bar">

                        <p id="books-results-count">
                            Exibindo ${categoria.livros.length} de ${categoria.livros.length}
                        </p>

                        <button
                            type="button"
                            class="books-reset-filters"
                            id="books-reset-filters"
                        >
                            <i class="fa-solid fa-rotate-left"></i>
                            Limpar filtros
                        </button>

                    </div>

                </div>


                <div
                    class="books-category-grid"
                    id="books-category-results"
                ></div>

            </div>
        `;


        const campoBusca =
            document.getElementById(
                "books-search"
            );

        const ordenar =
            document.getElementById(
                "books-sort"
            );

        const filtroAutor =
            document.getElementById(
                "books-author-filter"
            );

        const filtroAno =
            document.getElementById(
                "books-year-filter"
            );

        const filtroEditora =
            document.getElementById(
                "books-publisher-filter"
            );

        const resultados =
            document.getElementById(
                "books-category-results"
            );

        const contador =
            document.getElementById(
                "books-results-count"
            );

        const chips =
            Array.from(
                document.querySelectorAll(
                    "[data-book-highlight]"
                )
            );

        let destaqueAtivo =
            "todos";


        function aplicarFiltrosLivros() {

            const busca =
                normalizarTextoLivro(
                    campoBusca?.value
                );

            const autor =
                filtroAutor?.value || "";

            const ano =
                filtroAno?.value || "";

            const editora =
                filtroEditora?.value || "";

            const ordem =
                ordenar?.value ||
                "recentes";

            let filtrados =
                categoria.livros.filter(
                    livro => {

                        const textoBusca =
                            normalizarTextoLivro(
                                [
                                    livro.titulo,
                                    livro.autor,
                                    livro.editora,
                                    livro.ano,
                                    livro.tag
                                ].join(" ")
                            );

                        if (
                            busca &&
                            !textoBusca.includes(
                                busca
                            )
                        ) {
                            return false;
                        }

                        if (
                            autor &&
                            String(
                                livro.autor || ""
                            ) !== autor
                        ) {
                            return false;
                        }

                        if (
                            ano &&
                            String(
                                livro.ano || ""
                            ) !== ano
                        ) {
                            return false;
                        }

                        if (
                            editora &&
                            String(
                                livro.editora || ""
                            ) !== editora
                        ) {
                            return false;
                        }

                        if (
                            destaqueAtivo ===
                                "recomendados" &&
                            !livroEhRecomendado(
                                livro
                            )
                        ) {
                            return false;
                        }

                        if (
                            destaqueAtivo ===
                                "comprar" &&
                            !livroTemLinkCompra(
                                livro
                            )
                        ) {
                            return false;
                        }

                        return true;
                    }
                );


            filtrados =
                [...filtrados];


            const compararTexto =
                (a, b, campo) =>
                    String(
                        a?.[campo] || ""
                    )
                        .localeCompare(
                            String(
                                b?.[campo] || ""
                            ),
                            "pt-BR",
                            {
                                sensitivity:
                                    "base"
                            }
                        );


            switch (ordem) {

                case "antigos-adicionados":

                    filtrados.sort(
                        (a, b) =>
                            obterDataLivro(a) -
                            obterDataLivro(b)
                    );

                    break;


                case "titulo-az":

                    filtrados.sort(
                        (a, b) =>
                            compararTexto(
                                a,
                                b,
                                "titulo"
                            )
                    );

                    break;


                case "titulo-za":

                    filtrados.sort(
                        (a, b) =>
                            compararTexto(
                                b,
                                a,
                                "titulo"
                            )
                    );

                    break;


                case "autor-az":

                    filtrados.sort(
                        (a, b) =>
                            compararTexto(
                                a,
                                b,
                                "autor"
                            )
                    );

                    break;


                case "autor-za":

                    filtrados.sort(
                        (a, b) =>
                            compararTexto(
                                b,
                                a,
                                "autor"
                            )
                    );

                    break;


                case "ano-recente":

                    filtrados.sort(
                        (a, b) =>
                            Number(
                                b.ano || 0
                            ) -
                            Number(
                                a.ano || 0
                            )
                    );

                    break;


                case "ano-antigo":

                    filtrados.sort(
                        (a, b) => {

                            const anoA =
                                Number(
                                    a.ano || 0
                                ) ||
                                Number.MAX_SAFE_INTEGER;

                            const anoB =
                                Number(
                                    b.ano || 0
                                ) ||
                                Number.MAX_SAFE_INTEGER;

                            return anoA - anoB;
                        }
                    );

                    break;


                case "recentes":
                default:

                    filtrados.sort(
                        (a, b) =>
                            obterDataLivro(b) -
                            obterDataLivro(a)
                    );

                    break;
            }


            if (!filtrados.length) {

                resultados.innerHTML = `
                    <div class="empty-state">

                        <i class="fa-solid fa-book-open"></i>

                        <h3>
                            Nenhum livro encontrado
                        </h3>

                        <p>
                            Nenhum volume desta estante corresponde aos filtros selecionados.
                        </p>

                    </div>
                `;

            } else {

                resultados.innerHTML =
                    filtrados
                        .map(
                            livro =>
                                criarCardLivro(
                                    livro,
                                    categoria
                                )
                        )
                        .join("");
            }


            if (contador) {

                contador.textContent =
                    `Exibindo ${filtrados.length} de ${categoria.livros.length} ${
                        categoria.livros.length === 1
                            ? "livro"
                            : "livros"
                    }`;
            }
        }


        campoBusca?.addEventListener(
            "input",
            aplicarFiltrosLivros
        );


        ordenar?.addEventListener(
            "change",
            aplicarFiltrosLivros
        );


        filtroAutor?.addEventListener(
            "change",
            aplicarFiltrosLivros
        );


        filtroAno?.addEventListener(
            "change",
            aplicarFiltrosLivros
        );


        filtroEditora?.addEventListener(
            "change",
            aplicarFiltrosLivros
        );


        chips.forEach(
            chip => {

                chip.addEventListener(
                    "click",
                    () => {

                        destaqueAtivo =
                            chip.dataset
                                .bookHighlight ||
                            "todos";

                        chips.forEach(
                            item =>
                                item.classList
                                    .remove(
                                        "active"
                                    )
                        );

                        chip.classList.add(
                            "active"
                        );

                        aplicarFiltrosLivros();
                    }
                );
            }
        );


        document
            .getElementById(
                "books-clear-search"
            )
            ?.addEventListener(
                "click",
                () => {

                    if (campoBusca) {

                        campoBusca.value =
                            "";

                        campoBusca.focus();
                    }

                    aplicarFiltrosLivros();
                }
            );


        document
            .getElementById(
                "books-reset-filters"
            )
            ?.addEventListener(
                "click",
                () => {

                    if (campoBusca) {
                        campoBusca.value = "";
                    }

                    if (ordenar) {
                        ordenar.value =
                            "recentes";
                    }

                    if (filtroAutor) {
                        filtroAutor.value =
                            "";
                    }

                    if (filtroAno) {
                        filtroAno.value =
                            "";
                    }

                    if (filtroEditora) {
                        filtroEditora.value =
                            "";
                    }

                    destaqueAtivo =
                        "todos";

                    chips.forEach(
                        item =>
                            item.classList
                                .toggle(
                                    "active",
                                    item.dataset
                                        .bookHighlight ===
                                        "todos"
                                )
                    );

                    aplicarFiltrosLivros();
                }
            );


        document
            .getElementById(
                "voltar-estantes"
            )
            ?.addEventListener(
                "click",
                renderizarEstantes
            );


        aplicarFiltrosLivros();
    }


    renderizarEstantes();
}
/* ==========================================================================
   MENU MOBILE
   ========================================================================== */

function inicializarMenuMobile() {

    const button =
        document.getElementById(
            "menu-toggle"
        );

    const sidebar =
        document.getElementById(
            "sidebar-menu"
        );

    const closeButton =
        document.getElementById(
            "close-sidebar"
        );

    if (!button || !sidebar) {
        return;
    }

    let overlay =
        document.getElementById(
            "mobile-overlay"
        );

    if (!overlay) {

        overlay =
            document.createElement(
                "div"
            );

        overlay.id =
            "mobile-overlay";

        overlay.className =
            "mobile-overlay";

        document.body.appendChild(
            overlay
        );
    }


    function abrir() {

        sidebar.classList.add(
            "active"
        );

        overlay.classList.add(
            "active"
        );

        document.body.classList.add(
            "menu-open"
        );

        button.setAttribute(
            "aria-expanded",
            "true"
        );
    }


    function fechar() {

        sidebar.classList.remove(
            "active"
        );

        overlay.classList.remove(
            "active"
        );

        document.body.classList.remove(
            "menu-open"
        );

        button.setAttribute(
            "aria-expanded",
            "false"
        );
    }


    button.addEventListener(
        "click",
        abrir
    );

    if (closeButton) {

        closeButton.addEventListener(
            "click",
            fechar
        );
    }

    overlay.addEventListener(
        "click",
        fechar
    );

    sidebar
        .querySelectorAll("a")
        .forEach(link => {

            link.addEventListener(
                "click",
                fechar
            );
        });

    document.addEventListener(
        "keydown",
        evento => {

            if (
                evento.key ===
                "Escape"
            ) {
                fechar();
            }
        }
    );
}


/* ==========================================================================
   NAVEGAÇÃO INTERNA
   ========================================================================== */

function inicializarNavegacaoInterna() {

    document
        .querySelectorAll(
            'a[href^="#"]'
        )
        .forEach(link => {

            link.addEventListener(
                "click",
                evento => {

                    const alvoId =
                        link.getAttribute(
                            "href"
                        );

                    if (
                        !alvoId ||
                        alvoId === "#"
                    ) {
                        return;
                    }

                    const alvo =
                        document.querySelector(
                            alvoId
                        );

                    if (!alvo) {
                        return;
                    }

                    evento.preventDefault();

                    alvo.scrollIntoView({
                        behavior: "smooth",
                        block: "start"
                    });
                }
            );
        });
}


/* ==========================================================================
   FÓRUM — AUTENTICAÇÃO DA COMUNIDADE
   ========================================================================== */

async function inicializarForum() {

    const formulario =
        document.getElementById("form-forum");

    const botaoLogin =
        document.getElementById("forum-btn-login");

    const botaoCadastro =
        document.getElementById("forum-btn-signup");

    const botaoLoginNoForum =
        document.getElementById("forum-inline-login");

    const botaoCadastroNoForum =
        document.getElementById("forum-inline-signup");

    const botaoSair =
        document.getElementById("forum-btn-logout");

    const botaoExcluirConta =
        document.getElementById(
            "forum-btn-delete-account"
        );


    if (
        !formulario &&
        !botaoLogin &&
        !botaoCadastro
    ) {
        return;
    }


    try {

        const supabaseClient =
            await obterClienteSupabase();


        /* VERIFICAR SESSÃO ATUAL */

        const { data } =
            await supabaseClient.auth.getSession();

        atualizarInterfaceForum(
            data?.session || null
        );

        await concluirCadastroGoogleForum(
            data?.session || null
        );


        /* OBSERVAR LOGIN / LOGOUT */

        supabaseClient.auth.onAuthStateChange(
            (_evento, sessao) => {

                atualizarInterfaceForum(
                    sessao || null
                );

                concluirCadastroGoogleForum(
                    sessao || null
                );

            }
        );


    } catch (erro) {

        console.error(
            "Não foi possível inicializar a autenticação do fórum.",
            erro
        );

    }


    botaoLogin?.addEventListener(
        "click",
        entrarForum
    );


    botaoCadastro?.addEventListener(
        "click",
        cadastrarForum
    );


    botaoLoginNoForum?.addEventListener(
        "click",
        entrarForum
    );


    botaoCadastroNoForum?.addEventListener(
        "click",
        cadastrarForum
    );


    botaoSair?.addEventListener(
        "click",
        sairForum
    );


    botaoExcluirConta?.addEventListener(
        "click",
        excluirPropriaConta
    );


    formulario?.addEventListener(
        "submit",
        publicarForum
    );


    if (!document.body.matches(".archive-page,.forensic-page,.suggestion-page")) await carregarComentarios();

}


/* ==========================================================================
   INTERFACE DO USUÁRIO
   ========================================================================== */

function atualizarInterfaceForum(sessao) {

    const visitante =
        document.getElementById(
            "forum-guest-area"
        );

    const usuarioArea =
        document.getElementById(
            "forum-user-area"
        );

    const formulario =
        document.getElementById(

                   "form-forum"
        );

    const conviteVisitante =
        document.getElementById(
            "forum-guest-prompt"
        );

    const nome =
        document.getElementById(
            "forum-user-name"
        );


    const usuario =
        sessao?.user || null;


    if (!usuario) {

        if (visitante) {
            visitante.hidden = false;
        }

        if (usuarioArea) {
            usuarioArea.hidden = true;
        }

        if (formulario) {
            formulario.hidden = true;
        }

        if (conviteVisitante) {
            conviteVisitante.hidden = false;
        }

        return;
    }


    if (visitante) {
        visitante.hidden = true;
    }

    if (usuarioArea) {
        usuarioArea.hidden = false;
    }

    if (formulario) {
        formulario.hidden = false;
    }

    if (conviteVisitante) {
        conviteVisitante.hidden = true;
    }


    if (nome) {

        nome.textContent =
            usuario.user_metadata?.display_name ||
            usuario.user_metadata?.name ||
            usuario.email?.split("@")[0] ||
            "Investigador";

    }

}
/* ==========================================================================
   CADASTRO
   ========================================================================== */

const GOOGLE_AUTH_PENDING_KEY = "arquivo_sombrio_google_auth_pending";

function confirmarRequisitosContaForum() {
    const confirmouMaioridade = confirm(
        "CONFIRMAÇÃO DE IDADE\n\n" +
        "A Comunidade do Arquivo Sombrio é destinada exclusivamente a pessoas com 18 anos ou mais.\n\n" +
        "Você confirma que possui 18 anos ou mais?"
    );

    if (!confirmouMaioridade) {
        alert("Não é possível criar uma conta na Comunidade sem confirmar que você possui 18 anos ou mais.");
        return false;
    }

    const aceitouPoliticas = confirm(
        "TERMOS E POLÍTICAS\n\n" +
        "Antes de criar sua conta, consulte:\n" +
        "Termos: https://arquivosombrio.net.br/termos.html\n" +
        "Privacidade: https://arquivosombrio.net.br/privacidade.html\n" +
        "Diretrizes: https://arquivosombrio.net.br/diretrizes.html\n\n" +
        "Você declara que leu e aceita os Termos de Uso e as Diretrizes, e que tomou ciência da Política de Privacidade vigente?\n\n" +
        "Você concorda com esses documentos?"
    );

    if (!aceitouPoliticas) {
        alert("Para criar uma conta, é necessário aceitar os Termos de Uso, a Política de Privacidade e as Diretrizes da Comunidade.");
        return false;
    }

    return true;
}

function escolherMetodoCadastroForum() {
    return new Promise((resolve) => {
        document.getElementById("auth-method-modal")?.remove();

        const modal = document.createElement("div");
        modal.id = "auth-method-modal";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.setAttribute("aria-labelledby", "auth-method-title");

        modal.innerHTML = `
            <div class="auth-method-backdrop" data-auth-close></div>
            <div class="auth-method-panel">
                <button type="button" class="auth-method-close" aria-label="Fechar" data-auth-close>&times;</button>
                <p class="auth-method-kicker">ARQUIVO SOMBRIO</p>
                <h2 id="auth-method-title">Criar conta</h2>
                <p class="auth-method-copy">Escolha como deseja acessar o seu arquivo.</p>
                <button type="button" class="auth-method-google" data-auth-google>
                    <span class="auth-google-mark" aria-hidden="true">G</span>
                    Continuar com Google
                </button>
                <div class="auth-method-divider"><span>ou</span></div>
                <button type="button" class="auth-method-email" data-auth-email>
                    Criar conta com e-mail
                </button>
                <p class="auth-method-note">Ao continuar, serão solicitadas a confirmação de idade e a aceitação dos documentos da plataforma.</p>
            </div>
        `;

        if (!document.getElementById("auth-method-modal-style")) {
            const style = document.createElement("style");
            style.id = "auth-method-modal-style";
            style.textContent = `
                #auth-method-modal{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:20px;font-family:var(--font-mono,monospace)}
                .auth-method-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.78);backdrop-filter:blur(4px)}
                .auth-method-panel{position:relative;width:min(100%,420px);padding:28px;border:1px solid rgba(255,255,255,.12);background:#0b0a09;color:#eee8dc;box-shadow:0 24px 70px rgba(0,0,0,.55)}
                .auth-method-close{position:absolute;top:10px;right:12px;border:0;background:transparent;color:#aaa;font-size:25px;cursor:pointer}
                .auth-method-kicker{margin:0 0 8px;color:#9d2b2b;font-size:11px;letter-spacing:.18em}
                .auth-method-panel h2{margin:0 0 8px;font-family:var(--font-serif,serif);font-size:25px;font-weight:500}
                .auth-method-copy{margin:0 0 22px;color:#aaa;font-size:13px;line-height:1.6}
                .auth-method-google,.auth-method-email{width:100%;min-height:46px;border:1px solid rgba(255,255,255,.16);cursor:pointer;font:inherit;font-size:13px}
                .auth-method-google{display:flex;align-items:center;justify-content:center;gap:10px;background:#f5f5f5;color:#161616}
                .auth-google-mark{display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#fff;color:#4285f4;font-family:Arial,sans-serif;font-weight:700}
                .auth-method-email{background:transparent;color:#eee8dc}
                .auth-method-divider{display:flex;align-items:center;gap:10px;margin:14px 0;color:#777;font-size:11px}
                .auth-method-divider:before,.auth-method-divider:after{content:"";height:1px;flex:1;background:rgba(255,255,255,.1)}
                .auth-method-note{margin:18px 0 0;color:#777;font-size:10px;line-height:1.55}
            `;
            document.head.appendChild(style);
        }

        const finish = (value) => {
            modal.remove();
            resolve(value);
        };

        modal.querySelector("[data-auth-google]").addEventListener("click", () => finish("google"));
        modal.querySelector("[data-auth-email]").addEventListener("click", () => finish("email"));
        modal.querySelectorAll("[data-auth-close]").forEach((el) => el.addEventListener("click", () => finish(null)));
        document.body.appendChild(modal);
    });
}

async function entrarComGoogleForum() {
    if (!confirmarRequisitosContaForum()) return;

    try {
        const supabaseClient = await obterClienteSupabase();

        localStorage.setItem(
            GOOGLE_AUTH_PENDING_KEY,
            JSON.stringify({
                createdAt: new Date().toISOString(),
                returnTo: window.location.href
            })
        );

        const { error } = await supabaseClient.auth.signInWithOAuth({
            provider: "google",
            options: {
                redirectTo: window.location.href,
                queryParams: {
                    access_type: "offline",
                    prompt: "select_account"
                }
            }
        });

        if (error) throw error;
    } catch (erro) {
        localStorage.removeItem(GOOGLE_AUTH_PENDING_KEY);
        console.error("Falha no acesso com Google.", erro);
        alert(erro?.message || "Não foi possível continuar com o Google.");
    }
}

async function concluirCadastroGoogleForum(sessao) {
    if (!sessao?.user || !localStorage.getItem(GOOGLE_AUTH_PENDING_KEY)) return;

    try {
        const supabaseClient = await obterClienteSupabase();
        const nomeGoogle =
            sessao.user.user_metadata?.full_name ||
            sessao.user.user_metadata?.name ||
            sessao.user.email?.split("@")[0] ||
            "Investigador";

        const { error } = await supabaseClient.auth.updateUser({
            data: {
                display_name: sessao.user.user_metadata?.display_name || nomeGoogle,
                age_18_confirmed: true,
                legal_acceptance: true,
                terms_version: "1.2",
                privacy_version: "1.4",
                guidelines_version: "1.0",
                legal_accepted_at: new Date().toISOString(),
                signup_method: "google"
            }
        });

        if (error) throw error;
        localStorage.removeItem(GOOGLE_AUTH_PENDING_KEY);
    } catch (erro) {
        console.error("Não foi possível concluir os dados legais do cadastro Google.", erro);
    }
}

async function cadastrarForum() {
    const metodo = await escolherMetodoCadastroForum();
    if (metodo === "google") {
        await entrarComGoogleForum();
        return;
    }
    if (metodo === "email") {
        await cadastrarForumComEmail();
    }
}

async function cadastrarForumComEmail() {
    /* Formulário acessível: substitui prompt/confirm, sobretudo no iPhone. */
    const dados = await new Promise((resolve) => {
        document.getElementById("arquivo-signup-form-modal")?.remove();
        if (!document.getElementById("arquivo-signup-form-style")) {
            const style = document.createElement("style");
            style.id = "arquivo-signup-form-style";
            style.textContent = `
              #arquivo-signup-form-modal{position:fixed;inset:0;z-index:100001;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(0,0,0,.84);font-family:Arial,sans-serif;overflow-y:auto}
              .as-signup-form{background:#1a1713;color:#e8dcc9;border:1px solid #947d58;border-radius:6px;width:min(100%,470px);max-height:calc(100dvh - 24px);overflow-y:auto;box-sizing:border-box;padding:22px}
              .as-signup-form h2{font:600 27px/1.2 Georgia,serif;margin:5px 0 12px;color:#f3e3c6}
              .as-signup-form p{font:14px/1.55 Arial,sans-serif;color:#d7c6a9}
              .as-signup-form label.as-field{display:block;font-size:13px;margin:12px 0}
              .as-signup-form .as-field input{display:block;box-sizing:border-box;margin-top:6px;width:100%;padding:11px;background:#100f0d;color:#fff;border:1px solid #857354;border-radius:3px;font:16px Arial,sans-serif}
              .as-signup-form label.as-check{display:flex;gap:9px;align-items:flex-start;margin:12px 0;font:13px/1.5 Arial,sans-serif}
              .as-signup-form .as-check input{min-width:18px;min-height:18px;margin:0;accent-color:#c4a675}
              .as-signup-form a{color:#e4c78d;text-decoration:underline}
              .as-signup-form .as-signup-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:18px}
              .as-signup-form button{padding:11px 15px;border-radius:3px;border:1px solid #c8ae81;cursor:pointer;font:600 13px Arial,sans-serif}
              .as-signup-form [type=submit]{background:#d4bd91;color:#241c12}
              .as-signup-form [data-as-cancel]{background:transparent;color:#e8dcc9}
              .as-signup-form [data-as-error]{color:#ffd2bd;min-height:1em;font-size:13px}
            `;
            document.head.appendChild(style);
        }
        const modal = document.createElement("div");
        modal.id = "arquivo-signup-form-modal";
        modal.setAttribute("role","dialog");
        modal.setAttribute("aria-modal","true");
        modal.setAttribute("aria-labelledby","arquivo-signup-heading");
        modal.innerHTML = `
          <form class="as-signup-form" autocomplete="on">
            <h2 id="arquivo-signup-heading">Criar meu Arquivo</h2>
            <p>Cadastro gratuito para maiores de 18 anos. Seus dossiês continuam disponíveis sem conta.</p>
            <label class="as-field">Nome ou codinome
              <input name="display_name" type="text" maxlength="60" autocomplete="nickname" required placeholder="Como deseja aparecer no Arquivo">
            </label>
            <label class="as-field">E-mail
              <input name="email" type="email" maxlength="254" autocomplete="email" required placeholder="voce@exemplo.com">
            </label>
            <label class="as-field">Senha
              <input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required placeholder="12+ caracteres, maiúscula, minúscula, número e símbolo">
            </label>
            <label class="as-field">Confirmar senha
              <input name="password_confirm" type="password" minlength="12" maxlength="128" autocomplete="new-password" required>
            </label>
            <label class="as-check"><input type="checkbox" name="adult" required> <span>Confirmo que tenho 18 anos ou mais.</span></label>
            <label class="as-check"><input type="checkbox" name="legal" required>
              <span>Li e aceito os <a href="/termos.html" target="_blank" rel="noopener">Termos de Uso</a> e as <a href="/diretrizes.html" target="_blank" rel="noopener">Diretrizes</a>, e estou ciente da <a href="/privacidade.html" target="_blank" rel="noopener">Política de Privacidade</a>.</span>
            </label>
            <p data-as-error role="alert" aria-live="assertive"></p>
            <div class="as-signup-actions">
              <button type="submit">Criar conta</button>
              <button type="button" data-as-cancel>Cancelar</button>
            </div>
          </form>`;
        document.body.appendChild(modal);
        const form = modal.querySelector("form"), first = form.elements.namedItem("display_name");
        const finish = (value) => {document.removeEventListener("keydown",onEsc);modal.remove();resolve(value);};
        const onEsc = (event) => {if(event.key==="Escape")finish(null);};
        document.addEventListener("keydown",onEsc);
        modal.querySelector("[data-as-cancel]").addEventListener("click",()=>finish(null));
        form.addEventListener("submit",(event)=>{
            event.preventDefault();
            const nome = form.elements.namedItem("display_name").value.trim();
            const email = form.elements.namedItem("email").value.trim();
            const senha = form.elements.namedItem("password").value;
            const confirmacao = form.elements.namedItem("password_confirm").value;
            const error = form.querySelector("[data-as-error]");
            if (!nome || !email) {error.textContent="Preencha todos os campos obrigatórios.";return;}
            if (!(senha.length >= 12 && /[a-z]/.test(senha) && /[A-Z]/.test(senha) && /\d/.test(senha) && /[^A-Za-z0-9]/.test(senha))) {error.textContent="Use pelo menos 12 caracteres, incluindo maiúscula, minúscula, número e símbolo.";return;}
            if (senha!==confirmacao) {error.textContent="As senhas não coincidem.";return;}
            if (!form.elements.namedItem("adult").checked || !form.elements.namedItem("legal").checked) {error.textContent="Confirme a idade e a leitura dos documentos.";return;}
            finish({nome,email,senha});
        });
        first.focus();
    });
    if (!dados) return;
    const {nome,email,senha} = dados;

    try {

        const supabaseClient =
            await obterClienteSupabase();


        const captchaToken =
            await obterTokenTurnstile();


        const {
            data,
            error
        } =
            await supabaseClient.auth.signUp({

                email,

                password: senha,

                options: {

                    captchaToken,

                    emailRedirectTo:
                        "https://arquivosombrio.net.br/",

                    data: {

                        display_name:
                            nome,

                        age_18_confirmed:
                            true,

                        legal_acceptance:
                            true,

                        terms_version: "1.2",

                        privacy_version: "1.4",

                        guidelines_version:
                            "1.0",

                        legal_accepted_at:
                            new Date().toISOString()

                    }

                }

            });


        if (error) {
            throw error;
        }


        if (data?.session) {

            alert(
                "Conta criada. Você já está conectado ao Arquivo Sombrio."
            );

        } else {

            alert(
                "Conta criada. Verifique seu e-mail para confirmar o cadastro antes de entrar."
            );
        }


    } catch (erro) {

        console.error(
            "Falha ao criar conta no fórum.",
            erro
        );

        alert(
            erro?.message ||
            "Não foi possível criar sua conta."
        );

    }

}


/* ==========================================================================
   LOGIN
   ========================================================================== */

async function entrarForum() {

    const email =
        prompt(
            "Digite o e-mail da sua conta:"
        )?.trim();

    if (!email) {
        return;
    }


    const senha =
        prompt(
            "Digite sua senha:"
        );


    if (!senha) {
        return;
    }


    try {

        const supabaseClient =
            await obterClienteSupabase();


        const captchaToken =
            await obterTokenTurnstile();


        const {
            error
        } =
            await supabaseClient.auth
                .signInWithPassword({

                    email,

                    password:
                        senha,

                    options: {

                        captchaToken

                    }

                });


        if (error) {
            throw error;
        }


        alert(
            "Login realizado com sucesso."
        );


    } catch (erro) {

        console.error(
            "Falha no login do fórum.",
            erro
        );

        alert(
            erro?.message ||
            "E-mail ou senha inválidos."
        );

    }

}


/* ==========================================================================
   LOGOUT
   ========================================================================== */

async function sairForum() {

    try {

        const supabaseClient =
            await obterClienteSupabase();


        const {
            error
        } =
            await supabaseClient.auth
                .signOut();


        if (error) {
            throw error;
        }


    } catch (erro) {

        console.error(
            "Falha ao sair do fórum.",
            erro
        );

        alert(
            "Não foi possível encerrar a sessão."
        );

    }

}


/* ==========================================================================
   EXCLUSÃO DA PRÓPRIA CONTA
   ========================================================================== */

async function excluirPropriaConta() {

    const primeiraConfirmacao =
        confirm(
            "ATENÇÃO, INVESTIGADOR:\n\n" +
            "Esta ação é permanente. Sua conta e os dados associados " +
            "a ela serão excluídos do Arquivo Sombrio.\n\n" +
            "Deseja realmente prosseguir?"
        );


    if (!primeiraConfirmacao) {
        return;
    }


    const confirmacaoFinal =
        prompt(
            "Para confirmar a exclusão permanente, digite EXCLUIR:"
        );


    if (
        String(
            confirmacaoFinal || ""
        )
            .trim()
            .toUpperCase() !==
        "EXCLUIR"
    ) {

        alert(
            "Exclusão cancelada. A palavra de confirmação não foi informada corretamente."
        );

        return;
    }


    try {

        const supabaseClient =
            await obterClienteSupabase();


        const {
            data: sessaoData,
            error: erroSessao
        } =
            await supabaseClient.auth
                .getSession();


        if (erroSessao) {
            throw erroSessao;
        }


        const session =
            sessaoData?.session;


        if (
            !session?.user ||
            !session?.access_token
        ) {

            alert(
                "Sua sessão expirou. Entre novamente antes de excluir a conta."
            );

            return;
        }


        const urlEdgeFunction =
            `${SUPABASE_URL}/functions/v1/delete-own-account`;


        const resposta =
            await fetch(
                urlEdgeFunction,
                {

                    method:
                        "POST",

                    headers: {

                        "Content-Type":
                            "application/json",

                        "Authorization":
                            `Bearer ${session.access_token}`

                    },

                    body:
                        JSON.stringify({})

                }
            );


        let dadosResposta =
            null;


        try {

            dadosResposta =
                await resposta.json();

        } catch (erroJson) {

            console.warn(
                "A Edge Function retornou uma resposta sem JSON.",
                erroJson
            );

        }


        if (!resposta.ok) {

            throw new Error(
                dadosResposta?.error ||
                "Não foi possível excluir a conta."
            );
        }


        if (!dadosResposta?.success) {

            throw new Error(
                dadosResposta?.error ||
                "O servidor não confirmou a exclusão da conta."
            );
        }


        try {

            await supabaseClient.auth
                .signOut({
                    scope: "local"
                });

        } catch (erroLogout) {

            console.warn(
                "A conta foi excluída, mas não foi possível limpar completamente a sessão local.",
                erroLogout
            );

        }


        alert(
            "Sua conta foi excluída permanentemente do Arquivo Sombrio."
        );


        window.location.href =
            "index.html";


    } catch (erro) {

        console.error(
            "Falha ao excluir a conta:",
            erro
        );


        alert(
            "Não foi possível excluir sua conta. Nenhuma nova tentativa será realizada automaticamente."
        );

    }

}
/* ==========================================================================
   CARREGAR PUBLICAÇÕES
   ========================================================================== */

async function carregarComentarios() {

    const lista =
        document.getElementById(
            "lista-comentarios"
        );

    if (!lista) {
        return;
    }


    try {

        const supabaseClient =
            await obterClienteSupabase();


        const {
            data,
            error
        } =
            await supabaseClient
                .from("forum_posts")
                .select("*")
                .order(
                    "is_pinned",
                    {
                        ascending: false
                    }
                )
                .order(
                    "created_at",
                    {
                        ascending: false
                    }
                );


        if (error) {
            throw error;
        }


        const publicacoes =
            Array.isArray(data)
                ? data
                : [];


        if (!publicacoes.length) {

            lista.innerHTML = `
                <div class="empty-state">

                    <i class="fa-solid fa-comments"></i>

                    <h3>
                        Nenhuma análise publicada
                    </h3>

                    <p>
                        Seja o primeiro investigador
                        a iniciar uma discussão.
                    </p>

                </div>
            `;

            return;
        }


        lista.innerHTML =
            publicacoes
                .map(publicacao => `

                    <article
                        class="comment-card"
                        data-post-id="${escaparHTML(publicacao.id)}"
                    >

                        <div class="comment-header">

                            <strong>
                                <i class="fa-solid fa-user-secret"></i>

                                ${escaparHTML(
                                    publicacao.author_name ||
                                    "Investigador"
                                )}
                            </strong>

                            <time>
                                ${escaparHTML(
                                    new Date(
                                        publicacao.created_at
                                    ).toLocaleString(
                                        "pt-BR",
                                        {
                                            dateStyle: "short",
                                            timeStyle: "short"
                                        }
                                    )
                                )}
                            </time>

                        </div>

                        ${
                            publicacao.title
                                ? `
                                    <h3>
                                        ${escaparHTML(
                                            publicacao.title
                                        )}
                                    </h3>
                                `
                                : ""
                        }

                        <p>
                            ${escaparHTML(
                                publicacao.content || ""
                            )}
                        </p>

                    </article>

                `)
                .join("");


    } catch (erro) {

        console.error(
            "Falha ao carregar publicações do fórum.",
            erro
        );

        lista.innerHTML = `
            <div class="empty-state">

                <i class="fa-solid fa-triangle-exclamation"></i>

                <h3>
                    Não foi possível carregar o fórum
                </h3>

                <p>
                    Tente novamente em alguns instantes.
                </p>

            </div>
        `;

    }

}


/* ==========================================================================
   PUBLICAR
   ========================================================================== */

async function publicarForum(evento) {

    evento.preventDefault();


    const titulo =
        document
            .getElementById(
                "forum-titulo"
            )
            ?.value
            .trim();


    const categoria =
        document
            .getElementById(
                "forum-categoria"
            )
            ?.value;


    const conteudo =
        document
            .getElementById(
                "forum-mensagem"
            )
            ?.value
            .trim();


    if (
        !titulo ||
        !categoria ||
        !conteudo
    ) {

        alert(
            "Preencha todos os campos da publicação."
        );

        return;
    }


    try {

        const supabaseClient =
            await obterClienteSupabase();


        const {
            data: sessaoData,
            error: sessaoErro
        } =
            await supabaseClient.auth
                .getSession();


        if (sessaoErro) {
            throw sessaoErro;
        }


        const usuario =
            sessaoData?.session?.user;


        if (!usuario) {

            alert(
                "Entre na sua conta para publicar."
            );

            atualizarInterfaceForum(null);

            return;
        }


        const nome =
            usuario.user_metadata?.display_name ||
            usuario.user_metadata?.name ||
            usuario.email?.split("@")[0] ||
            "Investigador";


        const {
            error
        } =
            await supabaseClient
                .from("forum_posts")
                .insert({

                    author_name: nome,
                    title: titulo,
                    content: conteudo,
                    category: categoria,
                    user_id: usuario.id,
                    status: "publicado",
                    is_pinned: false

                });


        if (error) {
            throw error;
        }


        evento.target.reset();


        mostrarMensagem(
            "comentario-sucesso",
            "Sua análise foi publicada no arquivo."
        );


        await carregarComentarios();


    } catch (erro) {

        console.error(
            "Falha ao publicar no fórum.",
            erro
        );

        alert(
            erro?.message ||
            "Não foi possível publicar sua análise."
        );

    }

}


/* O formulário público de sugestões é gerenciado por js/public-suggestion.js. */


/* ==========================================================================
   MENSAGENS
   ========================================================================== */

function mostrarMensagem(
    id,
    texto
) {

    const elemento =
        document.getElementById(
            id
        );

    if (!elemento) {
        return;
    }

    elemento.textContent =
        texto;

    elemento.classList.add(
        "visible"
    );

    window.setTimeout(
        () => {

            elemento.classList.remove(
                "visible"
            );

        },
        4500
    );
}


/* ==========================================================================
   PAINEL ADMINISTRATIVO
   ========================================================================== */
function inicializarAdmin() {

    const abrir =
        document.getElementById(
            "btn-open-admin"
        );

    const abrirMobile =
        document.getElementById(
            "mobile-btn-admin"
        );

    const modal =
        document.getElementById(
            "modal-admin"
        );

    const fechar =
        document.getElementById(
            "close-modal"
        );

    const formulario =
        document.getElementById(
            "form-admin-login"
        );

    if (abrir) {

        abrir.addEventListener(
            "click",
            async () => {

                const sessao =
                    await obterSessaoAdmin();

                if (sessao) {

                    abrirPainelAdmin();
                    return;
                }

                modal?.classList.add(
                    "active"
                );
            }
        );
    }


    if (abrirMobile) {

        abrirMobile.addEventListener(
            "click",
            async evento => {

                evento.preventDefault();

                const sessao =
                    await obterSessaoAdmin();

                if (sessao) {

                    abrirPainelAdmin();
                    return;
                }

                modal?.classList.add(
                    "active"
                );
            }
        );
    }


    if (fechar) {

        fechar.addEventListener(
            "click",
            fecharModalAdmin
        );
    }


    if (formulario) {

        formulario.addEventListener(
            "submit",
            autenticarAdmin
        );
    }


    obterSessaoAdmin()
        .then(sessao => {

            if (!sessao) {
                return;
            }

            console.info(
                "Sessão administrativa ativa."
            );
        });
}


function fecharModalAdmin() {

    const modal =
        document.getElementById(
            "modal-admin"
        );

    if (!modal) {
        return;
    }

    modal.classList.remove(
        "active"
    );

    modal.setAttribute(
        "aria-hidden",
        "true"
    );

    if (window.ARQUIVO_ADMIN_CAPTCHA_ATIVO) {
        modal.hidden = true;
    }
}


async function abrirPainelAdmin(sessaoValidada = null) {

    const sessao =
        sessaoValidada ||
        await obterSessaoAdmin();

    if (!sessao) {

        alert(
            "Acesso administrativo não autorizado."
        );

        return;
    }

    /*
     * O gerenciador não pode ser montado antes que o acervo termine
     * de carregar. Sem essa espera, a primeira renderização usa
     * casosSupabase = [] e mostra falsamente uma lista vazia.
     */
    await Promise.all([
        carregarCasosSupabase(),
        carregarPericiasSupabase(),
        carregarLivrosSupabase()
    ]);

    renderizarGerenciadorAdmin();

    const painel =
        document.getElementById(
            "admin-manager"
        );

    if (
        !painel ||
        !painel.querySelector(
            ".admin-manager"
        )
    ) {
        throw new Error(
            "O painel administrativo não pôde ser montado."
        );
    }

    if (window.ARQUIVO_ADMIN_CAPTCHA_ATIVO) {

        painel.hidden = false;
        painel.classList.add("active");
        painel.setAttribute("aria-hidden", "false");

        document.body.classList.add(
            "admin-dashboard-open"
        );

    }

    fecharModalAdmin();
}


/* ==========================================================================
   LOGIN ADMINISTRATIVO COM SUPABASE
   ========================================================================== */

async function autenticarAdmin(evento) {

    evento.preventDefault();

    const formulario =
        evento.currentTarget;

    const email =
        document
            .getElementById(
                "admin-email"
            )
            ?.value
            .trim();

    const senha =
        document
            .getElementById(
                "admin-pass"
            )
            ?.value || "";

    const erroElemento =
        document.getElementById(
            "admin-login-erro"
        );

    if (erroElemento) {

        erroElemento.textContent =
            "";

        erroElemento.classList.remove(
            "visible"
        );
    }


    if (!email || !senha) {

        if (erroElemento) {

            erroElemento.textContent =
                "Preencha o e-mail e a senha.";

            erroElemento.classList.add(
                "visible"
            );
        }

        return;
    }


    const botao =
        formulario
            .querySelector(
                'button[type="submit"]'
            );

    const htmlOriginal =
        botao?.innerHTML;


    if (botao) {

        botao.disabled = true;

        botao.innerHTML = `
            <i class="fa-solid fa-spinner fa-spin"></i>
            Verificando...
        `;
    }


    /*
     * Orientação imediata: o widget do
     * Cloudflare pode exigir clique no
     * checkbox. Sem este aviso, a tela
     * parece travada em "Verificando...".
     */

    if (erroElemento) {

        erroElemento.textContent =
            window.ARQUIVO_ADMIN_CAPTCHA_ATIVO
                ? "Entrando na área administrativa..."
                : "Se aparecer uma caixa de verificação, conclua-a para continuar.";

        erroElemento.classList.add(
            "visible"
        );
    }


    try {

        const supabaseClient =
            await Promise.race([
                obterClienteSupabase(),
                new Promise((_, reject) =>
                    window.setTimeout(
                        () => reject(
                            new Error(
                                "O Supabase demorou demais para iniciar. Atualize a página e tente novamente."
                            )
                        ),
                        15000
                    )
                )
            ]);

        const captchaToken =
            window.ARQUIVO_ADMIN_CAPTCHA_TOKEN ||
            await Promise.race([
                obterTokenTurnstile(),
                new Promise((_, reject) =>
                    window.setTimeout(
                        () => reject(
                            new Error(
                                "A verificação de segurança demorou demais. Feche a janela, abra novamente e tente outra vez."
                            )
                        ),
                        50000
                    )
                )
            ]);


        if (erroElemento) {

            erroElemento.textContent = "";

            erroElemento.classList.remove(
                "visible"
            );
        }


        const {
            data,
            error
        } =
            await Promise.race([
                supabaseClient
                    .auth
                    .signInWithPassword({
                        email,
                        password: senha,

                        options: {
                            captchaToken
                        }
                    }),
                new Promise((_, reject) =>
                    window.setTimeout(
                        () => reject(
                            new Error(
                                "O servidor demorou demais para responder. Tente novamente."
                            )
                        ),
                        20000
                    )
                )
            ]);


        if (error) {
            throw error;
        }


        if (!data?.session) {

            throw new Error(
                "Não foi possível iniciar a sessão."
            );
        }


        const role =
            data.session.user
                ?.app_metadata
                ?.role;


        if (role !== "admin") {

            await supabaseClient.auth.signOut();

            throw new Error(
                "Este usuário não possui permissão administrativa."
            );
        }


        if (window.ARQUIVO_ADMIN_CAPTCHA_ATIVO) {

            window.location.replace(
                "painel-admin.html?v=20260923-agendado-1"
            );

            return;
        }


        formulario.reset();

        await abrirPainelAdmin(
            data.session
        );


    } catch (erro) {

        console.error(
            "Falha no login administrativo.",
            erro
        );

        if (
            window.ARQUIVO_ADMIN_CAPTCHA_ATIVO &&
            typeof window.arquivoAdminCaptchaReset === "function"
        ) {
            window.arquivoAdminCaptchaReset();
        }


        if (erroElemento) {

            const mensagemAntiBot =
                /anti-bot|verificação|Turnstile/i.test(
                    erro?.message ||
                    ""
                );

            erroElemento.textContent =
                mensagemAntiBot
                    ? erro.message
                    : "Credenciais inválidas ou acesso não autorizado.";

            erroElemento.classList.add(
                "visible"
            );
        }


    } finally {

        if (botao) {

            botao.disabled = Boolean(
                window.ARQUIVO_ADMIN_CAPTCHA_ATIVO &&
                !window.ARQUIVO_ADMIN_CAPTCHA_TOKEN
            );

            if (
                htmlOriginal !==
                undefined
            ) {
                botao.innerHTML =
                    htmlOriginal;
            }
        }
    }
}



function obterURLPublicaDossie(caso) {
    if (caso?.__static_url) return caso.__static_url;

    const rotas = {
        "2": "dossies/caso-isabella-nardoni.html",
        "4": "dossies/lizzie-borden.html",
        "5": "dossies/caso-dana-chandler.html",
        "6": "dossies/unabomber-ted-kaczynski.html",
        "7": "dossies/caso-jonbenet-ramsey.html",
        "8": "dossies/gemeos-reimer-john-money.html"
    };

    return rotas[String(caso?.id)] ||
        `caso.html?id=${encodeURIComponent(caso?.id)}`;
}


/* ==========================================================================
   GERENCIADOR ADMINISTRATIVO
   ========================================================================== */

let secaoAdminAtiva = "dossies";

function renderizarGerenciadorAdmin() {

    let painel =
        document.getElementById(
            "admin-manager"
        );

    if (!painel) {

        painel =
            document.createElement(
                "div"
            );

        painel.id =
            "admin-manager";

        painel.className =
            "admin-manager-overlay";

        document.body.appendChild(
            painel
        );
    }


    /*
     * CASOS:
     * Agora vêm diretamente do Supabase.
     */
    const casos =
        Array.isArray(casosSupabase)
            ? casosSupabase
            : [];


    /*
 * LIVROS:
 * Agora vêm diretamente do Supabase.
 */
const livros =
    Array.isArray(livrosSupabase)
        ? livrosSupabase
        : [];

const pericias =
    Array.isArray(periciasSupabase)
        ? periciasSupabase
        : [];


    painel.innerHTML = `

        <div class="admin-manager">

            <button
                type="button"
                class="admin-close"
                id="admin-manager-close"
                aria-label="Fechar painel"
            >
                &times;
            </button>


            <div class="admin-heading">

                <span class="admin-eyebrow">
                    ÁREA RESTRITA
                </span>

                <h2>
                    Central de Arquivo
                </h2>

                <p>
                    Gerencie os conteúdos personalizados do site.
                </p>

            </div>


            <nav class="admin-content-tabs" aria-label="Categorias administrativas">
                <button type="button" data-admin-tab="dossies"><i class="fa-regular fa-folder-open"></i><span>Dossiês</span><small>${casos.length}</small></button>
                <button type="button" data-admin-tab="diarios"><i class="fa-regular fa-newspaper"></i><span>Casos diários</span><small>${casosDiariosAdmin?.length || 0}</small></button>
                <button type="button" data-admin-tab="pericias"><i class="fa-solid fa-microscope"></i><span>Perícia</span><small>${pericias.length}</small></button>
                <button type="button" data-admin-tab="livros"><i class="fa-solid fa-book-open"></i><span>Livros</span><small>${livros.length}</small></button>
            </nav>

            <div class="admin-content-tools">
                <label class="admin-content-search">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="search" id="admin-content-search" placeholder="Pesquisar nesta área..." autocomplete="off">
                </label>
                <select id="admin-content-order" aria-label="Ordenar registros">
                    <option value="recentes">Mais recentes</option>
                    <option value="az">Nome: A–Z</option>
                    <option value="za">Nome: Z–A</option>
                </select>
            </div>


            <div class="admin-actions">

                <button
                    type="button"
                    class="admin-action-button"
                    id="admin-new-case"
                    data-admin-create="dossies"
                >
                    <i class="fa-solid fa-folder-plus"></i>
                    Novo Dossiê
                </button>

<button
    type="button"
    class="admin-action-button"
    id="admin-new-forensic"
    data-admin-create="pericias"
>
    <i class="fa-solid fa-microscope"></i>
    Nova Perícia
</button>

                <button
                    type="button"
                    class="admin-action-button"
                    id="admin-new-book"
                    data-admin-create="livros"
                >
                    <i class="fa-solid fa-book-medical"></i>
                    Novo Livro
                </button>

                <button
                    type="button"
                    class="admin-action-button"
                    id="admin-logout"
                >
                    <i class="fa-solid fa-right-from-bracket"></i>
                    Sair
                </button>

            </div>


            <section class="admin-list-section" data-admin-section="dossies">

                <h3>
                    Dossiês
                </h3>

                <div class="admin-list">

                    ${
                        casos.length === 0

                        ? `
                            <p class="admin-empty">
                                Nenhum dossiê cadastrado no Supabase.
                            </p>
                          `

                        : casos.map(caso => `

                            <div class="admin-item" data-admin-title="${escaparHTML(caso.titulo || "")}" data-admin-date="${escaparHTML(caso.created_at || "")}">

                                <div>

                                    <strong>
                                        ${escaparHTML(
                                            caso.titulo ||
                                            "Dossiê sem título"
                                        )}
                                    </strong>

                                    <small>
                                        ${escaparHTML(
                                            caso.categoria ||
                                            "Sem categoria"
                                        )}${caso.status_publicacao === "rascunho" ? " · <strong style=\"color:#c96a5a;\">RASCUNHO</strong>" : ""}
                                    </small>

                                </div>

                                <div class="admin-item-buttons">

                                    <button
                                        type="button"
                                        data-edit-case="${escaparHTML(caso.id)}"
                                    >
                                        Editar
                                    </button>

                                    <button
                                        type="button"
                                        data-delete-case="${escaparHTML(caso.id)}"
                                    >
                                        Excluir
                                    </button>

                                </div>

                            </div>

                        `).join("")
                    }

                </div>

            </section>


            <section class="admin-list-section" data-admin-section="pericias">

                <h3>
                    Ciência Forense
                </h3>

                <div class="admin-list">

                    ${
                        pericias.length === 0

                        ? `
                            <p class="admin-empty">
                                Nenhum conteúdo pericial cadastrado.
                            </p>
                          `

                        : pericias.map(pericia => `

                            <div class="admin-item" data-admin-title="${escaparHTML(pericia.titulo || "")}" data-admin-date="${escaparHTML(pericia.created_at || "")}">

                                <div>

                                    <strong>
                                        ${escaparHTML(
                                            pericia.titulo ||
                                            "Perícia sem título"
                                        )}
                                    </strong>

                                    <small>
                                        ${escaparHTML(
                                            pericia.categoria ||
                                            "Sem categoria"
                                        )}
                                    </small>

                                </div>

                                <div class="admin-item-buttons">

                                    <button
                                        type="button"
                                        data-edit-forensic="${escaparHTML(pericia.id)}"
                                    >
                                        Editar
                                    </button>

                                    <button
                                        type="button"
                                        data-delete-forensic="${escaparHTML(pericia.id)}"
                                    >
                                        Excluir
                                    </button>

                                </div>

                            </div>

                        `).join("")
                    }

                </div>

            </section>


            <section class="admin-list-section" data-admin-section="livros">

                <h3>
                    Livros personalizados
                </h3>

                <div class="admin-list">

                    ${
                        livros.length === 0

                        ? `
                            <p class="admin-empty">
                                Nenhum livro personalizado.
                            </p>
                          `

                        : livros.map(livro => `

                            <div class="admin-item" data-admin-title="${escaparHTML(livro.titulo || "")}" data-admin-date="${escaparHTML(livro.created_at || livro.criadoEm || "")}">

                                <div>

                                    <strong>
                                        ${escaparHTML(
                                            livro.titulo
                                        )}
                                    </strong>

                                    <small>
                                        ${escaparHTML(
                                            livro.autor
                                        )}
                                    </small>

                                </div>

                                <div class="admin-item-buttons">

                                    <button
                                        type="button"
                                        data-edit-book="${livro.id}"
                                    >
                                        Editar
                                    </button>

                                    <button
                                        type="button"
                                        data-delete-book="${livro.id}"
                                    >
                                        Excluir
                                    </button>

                                </div>

                            </div>

                        `).join("")
                    }

                </div>

            </section>

        </div>
    `;


    painel.classList.add(
        "active"
    );


    document
        .getElementById(
            "admin-manager-close"
        )
        ?.addEventListener(
            "click",
            () =>
                painel.classList.remove(
                    "active"
                )
        );


    document
        .getElementById(
            "admin-new-case"
        )
        ?.addEventListener(
            "click",
            () =>
                abrirFormularioAdmin(
                    "caso"
                )
        );


    document
        .getElementById(
            "admin-new-book"
        )
        ?.addEventListener(
            "click",
            () =>
                abrirFormularioAdmin(
                    "livro"
                )
        );

document
.getElementById(
    "admin-new-forensic"
)
?.addEventListener(
    "click",
    () => 
        abrirFormularioAdmin(
            "pericia"
        )
);
    document
        .getElementById(
            "admin-logout"
        )
        ?.addEventListener(
            "click",
            sairAdmin
        );


    /*
     * IMPORTANTE:
     * Não usamos Number() nos IDs dos casos.
     * Assim o código funciona também se o
     * Supabase utilizar UUID ou outro formato.
     */
    painel
        .querySelectorAll(
            "[data-edit-case]"
        )
        .forEach(button => {

            button.addEventListener(
                "click",
                () =>
                    editarCaso(
                        button.dataset.editCase
                    )
            );

        });


    painel
        .querySelectorAll(
            "[data-delete-case]"
        )
        .forEach(button => {

            button.addEventListener(
                "click",
                () =>
                    removerCaso(
                        button.dataset.deleteCase
                    )
            );

        });


    /*
     * Livros ainda utilizam IDs numéricos
     * porque continuam no localStorage.
     */
    painel
        .querySelectorAll(
            "[data-edit-book]"
        )
        .forEach(button => {

            button.addEventListener(
                "click",
                () =>
                    editarLivro(
    button.dataset.editBook
)
            );

        });


    painel
        .querySelectorAll(
            "[data-delete-book]"
        )
        .forEach(button => {

            button.addEventListener(
                "click",
                () =>
                   removerLivro(
    button.dataset.deleteBook
)
            );

        });


    painel
        .querySelectorAll(
            "[data-edit-forensic]"
        )
        .forEach(button => {

            button.addEventListener(
                "click",
                () =>
                    editarPericia(
                        button.dataset.editForensic
                    )
            );
        });


    painel
        .querySelectorAll(
            "[data-delete-forensic]"
        )
        .forEach(button => {

            button.addEventListener(
                "click",
                () =>
                    removerPericia(
                        button.dataset.deleteForensic
                    )
            );
        });
}


/* ==========================================================================
   FORMULÁRIOS ADMINISTRATIVOS
   ========================================================================== */
function abrirFormularioAdmin(
    tipo,
    dados = null
) {

    let modal =
        document.getElementById(
            "admin-form-modal"
        );

    if (!modal) {

        modal =
            document.createElement(
                "div"
            );

        modal.id =
            "admin-form-modal";

        modal.className =
            "admin-form-overlay";

        document.body.appendChild(
            modal
        );
    }


    const caso =
        tipo === "caso";
   
const pericia =
    tipo === "pericia";

const livro =
    tipo === "livro";
    modal.innerHTML = `

        <div class="admin-form-card">

            <button
                type="button"
                class="admin-close"
                id="admin-form-close"
            >
                &times;
            </button>


            <span class="admin-eyebrow">

                ${
                    caso
                        ? "DOSSIÊ"
                        : pericia
                            ? "CIÊNCIA FORENSE"
                            : "RECOMENDAÇÃO"
                }

            </span>


            <h2>
                ${
                    dados
                        ? "Editar"
                        : "Cadastrar"
                }

                ${
                    caso
                        ? " Dossiê"
                        : pericia
                            ? " Perícia"
                            : " Livro"
                }

            </h2>


            <form id="admin-content-form">

                <input
                    type="hidden"
                    id="admin-edit-id"
                    value="${
                        dados
                            ? escaparHTML(
                                dados.id
                            )
                            : ""
                    }"
                >


                ${
                    caso

                    ? `

                    <label>
                        Título

                        <input
                            type="text"
                            id="admin-title"
                            value="${
                                dados
                                    ? escaparHTML(
                                        dados.titulo
                                    )
                                    : ""
                            }"
                            required
                        >

                    </label>
                    <label>Título de vitrine <small>Nome do caso: gancho factual. Até 120 caracteres.</small><input id="admin-showcase-title" type="text" maxlength="120" value="${escaparHTML(dados?.titulo_vitrine || "")}" placeholder="Madeleine McCann: desapareceu durante as férias"></label>


                    <label>

                        Categoria

                        <select
                            id="admin-category"
                        >

                            <option
                                value="INVESTIGAÇÃO"
                                ${
                                    dados?.categoria ===
                                    "INVESTIGAÇÃO"
                                        ? "selected"
                                        : ""
                                }
                            >
                                Investigação
                            </option>


                            <option
                                value="DESAPARECIMENTO"
                                ${
                                    dados?.categoria ===
                                    "DESAPARECIMENTO"
                                        ? "selected"
                                        : ""
                                }
                            >
                                Desaparecimento
                            </option>


                            <option
                                value="MISTÉRIO"
                                ${
                                    dados?.categoria ===
                                    "MISTÉRIO"
                                        ? "selected"
                                        : ""
                                }
                            >
                                Mistério
                            </option>


                            <option
                                value="PERÍCIA"
                                ${
                                    dados?.categoria ===
                                    "PERÍCIA"
                                        ? "selected"
                                        : ""
                                }
                            >
                                Perícia
                            </option>


                            <option
                                value="LENDA"
                                ${
                                    dados?.categoria ===
                                    "LENDA"
                                        ? "selected"
                                        : ""
                                }
                            >
                                Lenda
                            </option>

                        </select>

                    </label>


                    <label>

                        Local

                        <input
                            type="text"
                            id="admin-location"
                            value="${
                                dados
                                    ? escaparHTML(
                                        dados.local
                                    )
                                    : ""
                            }"
                        >

                    </label>


                    <label>

                        Ano / Período

                        <input
                            type="text"
                            id="admin-year"
                            value="${
                                dados
                                    ? escaparHTML(
                                        dados.ano
                                    )
                                    : ""
                            }"
                        >

                    </label>


                    <label>

                        Status

                        <input
                            type="text"
                            id="admin-status"
                            value="${
                                dados
                                    ? escaparHTML(
                                        dados.status
                                    )
                                    : "EM ARQUIVO"
                            }"
                        >

                    </label>


                    <label>

                        Publicação

                        <select
                            id="admin-publicacao"
                        >

                            <option
                                value="publicado"
                                ${dados?.status_publicacao === "publicado" ? "selected" : ""}
                            >
                                Publicado
                            </option>

                            <option
                                value="agendado"
                                ${dados?.status_publicacao === "agendado" ? "selected" : ""}
                            >
                                Agendado (invisível ao público)
                            </option>

                            <option
                                value="rascunho"
                                ${!dados || !["publicado", "agendado"].includes(dados?.status_publicacao) ? "selected" : ""}
                            >
                                Rascunho (invisível ao público)
                            </option>

                        </select>

                    </label>


                    <label>

                        Endereço amigável (slug)

                        <input
                            type="text"
                            id="admin-slug"
                            value="${
                                dados
                                    ? escaparHTML(
                                        dados.slug ||
                                        ""
                                    )
                                    : ""
                            }"
                            placeholder="ex.: lizzie-borden (gerado a partir do título se vazio)"
                        >

                        <small>
                            Usado em caso.html?slug=... Deixe vazio para gerar automaticamente.
                        </small>

                    </label>


                    <div class="admin-upload-section">


                        <div class="admin-upload-heading">

                            <span class="admin-eyebrow">
                                IMAGEM DO DOSSIÊ
                            </span>

                            <p>
                                Selecione uma imagem do computador.
                                O arquivo será enviado para o Supabase automaticamente.
                            </p>

                        </div>


                        <input
                            type="file"
                            id="admin-image-file"
                            accept="image/jpeg,image/png,image/webp"
                            hidden
                        >


                        <button
                            type="button"
                            class="admin-upload-button"
                            id="admin-image-upload-button"
                        >

                            <i class="fa-solid fa-cloud-arrow-up"></i>

                            Escolher imagem

                        </button>


                        <div
                            class="admin-image-preview"
                            id="admin-image-preview"
                        ></div>


                        <label>

                            URL da imagem

                            <input
                                type="url"
                                id="admin-image"
                                value="${
                                    dados
                                        ? escaparHTML(
                                            dados.imagem
                                        )
                                        : ""
                                }"
                                placeholder="A URL será preenchida automaticamente"
                            >

                        </label>

                    </div>


                    <label>

                        Resumo

                        <textarea
                            id="admin-summary"
                            rows="4"
                            required
                        >${
                            dados
    ? escaparHTML(
        dados.resumo
    )
    : ""
                        }</textarea>

                    </label>


                    <label>

                        História / Relatório

                        <textarea
                            id="admin-history"
                            rows="24"
                            required
                            placeholder="Escreva toda a narrativa do dossiê nesta caixa. Separe os parágrafos com uma linha em branco."
                        >${
                            dados
                                ? escaparHTML(
                                    dados.historia
                                )
                                : ""
                        }</textarea>

                        <small>
                            Mantenha toda a narrativa nesta única caixa. Separe os parágrafos e subtítulos com uma linha em branco.
                        </small>

                    </label>


                    <div class="admin-content-editor">

                        <div class="admin-content-editor-header">

                            <div>

                                <strong>
                                    Imagens, documentos e vídeos
                                </strong>

                                <small>
                                    Adicione somente os materiais que deverão aparecer durante a leitura do dossiê.
                                </small>

                            </div>

                        </div>

                        <div
                            id="admin-content-blocks"
                            class="admin-content-blocks"
                        ></div>

                        <div class="admin-content-toolbar">

                            <button
                                type="button"
                                class="admin-secondary-button"
                                data-add-content-block="imagem"
                            >
                                + Imagem
                            </button>

                            <button
                                type="button"
                                class="admin-secondary-button"
                                data-add-content-block="documento"
                            >
                                + Documento
                            </button>

                            <button
                                type="button"
                                class="admin-secondary-button"
                                data-add-content-block="video"
                            >
                                + Vídeo
                            </button>

                        </div>

                        <p class="admin-field-help">
                            O posicionamento de cada material dentro da História será definido pelo localizador de trechos.
                        </p>

                    </div>


                    <label>

                        Cronologia

                        <textarea
                            id="admin-chronology"
                            rows="12"
                            placeholder="Digite um acontecimento por bloco de texto. Separe cada acontecimento com uma linha em branco."
                        >${
                            dados &&
                            Array.isArray(
                                dados.conteudo_blocos
                            )
                                ? escaparHTML(
                                    dados.conteudo_blocos
                                        .filter(
                                            bloco =>
                                                bloco.tipo ===
                                                "cronologia"
                                        )
                                        .flatMap(
                                            bloco =>
                                                Array.isArray(
                                                    bloco.dados?.itens
                                                )
                                                    ? bloco.dados.itens
                                                    : []
                                        )
                                        .join("\n\n")
                                )
                                : ""
                        }</textarea>

                        <small>
                            Separe cada acontecimento com uma linha em branco.
                        </small>

                    </label>


                    <label>

                        Evidências

                        <textarea
                            id="admin-evidence"
                            rows="12"
                            placeholder="Digite uma evidência por bloco de texto. Separe cada evidência com uma linha em branco."
                        >${
                            dados
                                ? escaparHTML(
                                    normalizarEvidencias(
                                        dados.evidencias
                                    ).join("\n\n")
                                )
                                : ""
                        }</textarea>

                        <small>
                            Limite de cinco evidências. Separe cada evidência com uma linha em branco.
                        </small>

                    </label>


                    <label>

                        Hipóteses e controvérsias

                        <textarea
                            id="admin-theories"
                            rows="14"
                            placeholder="Digite uma hipótese ou controvérsia por bloco de texto. Separe cada item com uma linha em branco."
                        >${
                            dados
                                ? escaparHTML(
                                    normalizarEvidencias(
                                        dados.teorias
                                    ).join("\n\n")
                                )
                                : ""
                        }</textarea>

                        <small>
                            Separe cada hipótese ou controvérsia com uma linha em branco.
                        </small>

                    </label>


                    <label>

                        Situação oficial

                        <textarea
                            id="admin-official-status"
                            rows="8"
                            placeholder="Descreva a situação oficial e atual do caso."
                        >${
                            dados &&
                            Array.isArray(
                                dados.conteudo_blocos
                            )
                                ? escaparHTML(
                                    dados.conteudo_blocos
                                        .filter(
                                            bloco =>
                                                bloco.tipo ===
                                                "situacao_oficial"
                                        )
                                        .map(
                                            bloco =>
                                                bloco.dados?.texto ||
                                                ""
                                        )
                                        .filter(Boolean)
                                        .join("\n\n")
                                )
                                : ""
                        }</textarea>

                    </label>


                    <label>

                        Fontes

                        <textarea
                            id="admin-sources"
                            rows="14"
                            placeholder="Informe as fontes utilizadas, preferencialmente uma por linha."
                        >${
                            dados &&
                            Array.isArray(
                                dados.conteudo_blocos
                            )
                                ? escaparHTML(
                                    dados.conteudo_blocos
                                        .filter(
                                            bloco =>
                                                bloco.tipo ===
                                                "fontes"
                                        )
                                        .map(
                                            bloco =>
                                                bloco.dados?.texto ||
                                                ""
                                        )
                                        .filter(Boolean)
                                        .join("\n\n")
                                )
                                : ""
                        }</textarea>

                        <small>
                            Inclua o nome da fonte e o link correspondente sempre que estiver disponível.
                        </small>

                    </label>


                    <div
                        class="admin-upload-section admin-documents-section"
                    >


                        <div class="admin-upload-heading">

                            <span class="admin-eyebrow">
                                DOCUMENTOS DO ARQUIVO
                            </span>

                            <p>
                                Anexe PDF, Word, Excel, CSV ou TXT relacionados ao dossiê.
                            </p>

                        </div>


                        <input
                            type="file"
                            id="admin-document-file"
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain"
                            multiple
                            hidden
                        >


                        <button
                            type="button"
                            class="admin-upload-button"
                            id="admin-document-upload-button"
                        >

                            <i class="fa-solid fa-paperclip"></i>

                            Anexar documento

                        </button>


                        <div
                            class="admin-documents-list"
                            id="admin-documents-list"
                        ></div>


                        <small
                            class="admin-upload-hint"
                        >
                            Limite configurado no Storage:
                            20 MB por arquivo.
                        </small>

                    </div>

                    `

                    : pericia

                    ? `

                    <label>
                        Título
                        <input
                            type="text"
                            id="admin-forensic-title"
                            value="${dados ? escaparHTML(dados.titulo || "") : ""}"
                            required
                        >
                    </label>

                    <label>
                        Categoria
                        <select id="admin-forensic-category" required>
                            ${[
                                "DNA Forense",
                                "Balística",
                                "Medicina Legal",
                                "Entomologia Forense",
                                "Toxicologia",
                                "Psicologia Criminal",
                                "Impressões Digitais",
                                "Técnicas de Investigação"
                            ].map(categoria => `
                                <option
                                    value="${escaparHTML(categoria)}"
                                    ${dados?.categoria === categoria ? "selected" : ""}
                                >
                                    ${escaparHTML(categoria)}
                                </option>
                            `).join("")}
                        </select>
                    </label>

                    <label>
                        Resumo
                        <textarea
                            id="admin-forensic-summary"
                            rows="4"
                            required
                        >${dados ? escaparHTML(dados.resumo || "") : ""}</textarea>
                    </label>

                    <div class="admin-upload-section">
                        <div class="admin-upload-heading">
                            <span class="admin-eyebrow">
                                IMAGEM PRINCIPAL
                            </span>
                            <p>
                                Selecione uma imagem do computador.
                                O arquivo será enviado para o Supabase automaticamente.
                            </p>
                        </div>

                        <input
                            type="file"
                            id="admin-image-file"
                            accept="image/jpeg,image/png,image/webp"
                            hidden
                        >

                        <button
                            type="button"
                            class="admin-upload-button"
                            id="admin-image-upload-button"
                        >
                            <i class="fa-solid fa-cloud-arrow-up"></i>
                            Escolher imagem
                        </button>

                        <div
                            class="admin-image-preview"
                            id="admin-image-preview"
                        ></div>

                        <label>
                            URL da imagem
                            <input
                                type="url"
                                id="admin-image"
                                value="${dados ? escaparHTML(dados.imagem || "") : ""}"
                                placeholder="A URL será preenchida automaticamente"
                            >
                        </label>

                        <label>
                            Legenda
                            <input
                                type="text"
                                id="admin-forensic-image-caption"
                                value="${dados ? escaparHTML(dados.legenda_imagem || "") : ""}"
                            >
                        </label>

                        <label>
                            Fonte da imagem
                            <input
                                type="text"
                                id="admin-forensic-image-source"
                                value="${dados ? escaparHTML(dados.fonte_imagem || "") : ""}"
                                placeholder="Instituição, arquivo ou endereço da fonte"
                            >
                        </label>
                    </div>

                    ${[
                        ["introduction", "Introdução", "introducao", 7],
                        ["operation", "Como funciona", "como_funciona", 7],
                        ["history", "História da técnica", "historia_tecnica", 7],
                        ["real-cases", "Aplicação em casos reais", "aplicacao_casos_reais", 7],
                        ["limitations", "Limitações e controvérsias", "limitacoes_controversias", 7],
                        ["curiosities", "Curiosidades", "curiosidades", 5],
                        ["sources", "Fontes", "fontes", 6],
                        ["related-cases", "Casos relacionados", "casos_relacionados", 5]
                    ].map(([id, rotulo, campo, linhas]) => `
                        <label>
                            ${rotulo}
                            <textarea
                                id="admin-forensic-${id}"
                                rows="${linhas}"
                            >${dados ? escaparHTML(dados[campo] || "") : ""}</textarea>
                        </label>
                    `).join("")}

                    `

                    : `

                    <label>

                        Título

                        <input
                            type="text"
                            id="admin-book-title"
                            value="${
                                dados
                                    ? escaparHTML(
                                        dados.titulo
                                    )
                                    : ""
                            }"
                            required
                        >

                    </label>


                    <label>

                        Autor

                        <input
                            type="text"
                            id="admin-book-author"
                            value="${
                                dados
                                    ? escaparHTML(
                                        dados.autor
                                    )
                                    : ""
                            }"
                            required
                        >

                    </label>


                    <div class="admin-book-metadata-grid">

                        <label>

                            Ano de publicação

                            <input
                                type="number"
                                id="admin-book-year"
                                min="0"
                                max="2100"
                                step="1"
                                value="${
                                    dados?.ano
                                        ? escaparHTML(
                                            dados.ano
                                        )
                                        : ""
                                }"
                                placeholder="Ex.: 1977"
                            >

                        </label>


                        <label>

                            Editora

                            <input
                                type="text"
                                id="admin-book-publisher"
                                value="${
                                    dados?.editora
                                        ? escaparHTML(
                                            dados.editora
                                        )
                                        : ""
                                }"
                                placeholder="Ex.: Suma"
                            >

                        </label>

                    </div>


                    <label class="admin-book-featured-option">

                        <input
                            type="checkbox"
                            id="admin-book-recommended"
                            ${
                                dados
                                    ? (
                                        livroEhRecomendado(dados)
                                            ? "checked"
                                            : ""
                                    )
                                    : "checked"
                            }
                        >

                        <span>
                            Marcar como livro recomendado
                        </span>

                    </label>


                    <div class="admin-upload-section">


                        <div class="admin-upload-heading">

                            <span class="admin-eyebrow">
                                CAPA DO LIVRO
                            </span>

                            <p>
                                Selecione a capa do computador.
                                O arquivo será enviado para o Supabase automaticamente.
                            </p>

                        </div>


                        <input
                            type="file"
                            id="admin-book-cover-file"
                            accept="image/jpeg,image/png,image/webp"
                            hidden
                        >


                        <button
                            type="button"
                            class="admin-upload-button"
                            id="admin-book-cover-upload-button"
                        >

                            <i class="fa-solid fa-cloud-arrow-up"></i>

                            Escolher capa

                        </button>


                        <div
                            class="admin-image-preview admin-book-cover-preview"
                            id="admin-book-cover-preview"
                        ></div>


                        <label>

                            URL da capa

                            <input
                                type="url"
                                id="admin-book-cover"
                                value="${
                                    dados
                                        ? escaparHTML(
                                            dados.capa
                                        )
                                        : ""
                                }"
                                placeholder="A URL será preenchida automaticamente"
                                required
                            >

                        </label>

                    </div>


                    <label>

                        Descrição

                        <textarea
                            id="admin-book-description"
                            rows="5"
                            required
                        >${
                            dados
                                ? escaparHTML(
                                    dados.descricao
                                )
                                : ""
                        }</textarea>

                    </label>


                    <label>

                        Categoria / Tag

                        <input
                            type="text"
                            id="admin-book-tag"
                            value="${
                                dados
                                    ? escaparHTML(
                                        dados.tag
                                    )
                                    : ""
                            }"
                            placeholder="CRIMINOLOGIA"
                        >

                    </label>


                    <div class="admin-affiliate-section">


                        <div class="admin-affiliate-header">

                            <div>

                                <span
                                    class="admin-affiliate-eyebrow"
                                >
                                    LINKS COMERCIAIS
                                </span>

                                <h4>
                                    Onde encontrar este livro
                                </h4>

                                <p>
                                    Adicione links de lojas,
                                    afiliados ou parceiros.
                                    Você pode cadastrar quantas
                                    opções quiser.
                                </p>

                            </div>

                        </div>


                        <div
                            id="admin-affiliate-links"
                            class="admin-affiliate-links"
                        ></div>


                        <button
                            type="button"
                            id="admin-add-affiliate-link"
                            class="admin-add-affiliate-link"
                        >

                            <i class="fa-solid fa-plus"></i>

                            Adicionar loja / link

                        </button>


                        <p class="admin-affiliate-hint">
                            Ex.: Amazon, Shopee,
                            Mercado Livre, Kobo,
                            Estante Virtual ou qualquer
                            outra loja parceira.
                        </p>


                    </div>

                    `
                }


                <button
                    type="submit"
                    class="admin-submit"
                >

                    <i class="fa-solid fa-floppy-disk"></i>

                    Salvar

                </button>

            </form>

        </div>
    `;


    modal.classList.add(
        "active"
    );


    if (caso || pericia) {

        inicializarUploadImagemCaso(
            dados,
            pericia
                ? "pericias/capas"
                : "casos/capas"
        );

        if (caso) {

            inicializarDocumentosCaso(
                dados
            );

            inicializarEditorConteudoAdmin(
                dados
            );
        }

    } else {

        inicializarUploadCapaLivro(
            dados
        );
    }


    document
        .getElementById(
            "admin-form-close"
        )
        ?.addEventListener(
            "click",
            () =>
                modal.classList.remove(
                    "active"
                )
        );


    document
        .getElementById(
            "admin-content-form"
        )
        ?.addEventListener(
            "submit",
            evento => {

                if (caso) {

                    salvarCasoAdmin(
                        evento,
                        dados
                    );

                } else if (pericia) {

                    salvarPericiaAdmin(
                        evento,
                        dados
                    );

                } else {

                    salvarLivroAdmin(
                        evento,
                        dados
                    );
                }
            }
        );


    if (livro) {

        const containerLinks =
            document.getElementById(
                "admin-affiliate-links"
            );

        const botaoAdicionar =
            document.getElementById(
                "admin-add-affiliate-link"
            );


        const linksExistentes =
            normalizarLinksAfiliados(
                dados?.linksAfiliados
            );


        if (
            linksExistentes.length > 0
        ) {

            linksExistentes.forEach(
                link => {

                    adicionarLinhaAfiliado(
                        containerLinks,
                        link
                    );
                }
            );

        } else {

            adicionarLinhaAfiliado(
                containerLinks
            );
        }


        botaoAdicionar
            ?.addEventListener(
                "click",
                () => {

                    adicionarLinhaAfiliado(
                        containerLinks
                    );
                }
            );
    }
}


/* ==========================================================================
   SLUG DE DOSSIÊ
   ========================================================================== */

function normalizarSlugDossie(
    texto
) {

    return String(
        texto || ""
    )
        .normalize("NFD")
        .replace(
            /[\u0300-\u036f]/g,
            ""
        )
        .toLowerCase()
        .replace(
            /[^a-z0-9]+/g,
            "-"
        )
        .replace(
            /^-+|-+$/g,
            ""
        )
        .slice(
            0,
            80
        );
}


/* ==========================================================================
   SALVAR CASO ADMIN — SUPABASE
   ========================================================================== */
function tituloVitrineValido(value) {
    const v = String(value ?? "");
    return Array.from(v).length <= 120 && v === v.trim() && !/[\r\n—–]/u.test(v) && /^[^:]{2,60}: [^\s].{9,}$/u.test(v);
}

async function salvarCasoAdmin(
    evento,
    casoExistente = null
) {

    evento.preventDefault();
    if (Number(document.getElementById("admin-content-form")?.dataset.uploadsImagens || 0) > 0) {
        alert("Aguarde o envio das imagens terminar antes de salvar.");
        return;
    }

    const formulario =
        evento.currentTarget;

    const botaoSalvar =
        formulario?.querySelector(
            'button[type="submit"]'
        );

    const htmlOriginal =
        botaoSalvar?.innerHTML;


    if (botaoSalvar) {

        botaoSalvar.disabled =
            true;

        botaoSalvar.innerHTML = `
            <i class="fa-solid fa-spinner fa-spin"></i>
            Salvando...
        `;
    }


    try {

        const sessao =
            await obterSessaoAdmin();


        if (!sessao) {
            throw new Error(
                "Sua sessão administrativa expirou. Entre novamente."
            );
        }


        const supabaseClient =
            await obterClienteSupabase();


        const caso = {
            titulo_vitrine: document.getElementById("admin-showcase-title")?.value.trim() || null,

            titulo:
                document
                    .getElementById(
                        "admin-title"
                    )
                    ?.value
                    .trim() ||
                "",

            categoria:
                document
                    .getElementById(
                        "admin-category"
                    )
                    ?.value ||
                "",


            local:
                document
                    .getElementById(
                        "admin-location"
                    )
                    ?.value
                    .trim() ||
                "",

            ano:
                document
                    .getElementById(
                        "admin-year"
                    )
                    ?.value
                    .trim() ||
                "",


            status:
                document
                    .getElementById(
                        "admin-status"
                    )
                    ?.value
                    .trim() ||
                "EM ARQUIVO",

            status_publicacao:
                ["publicado", "agendado", "rascunho"].includes(
                    document.getElementById("admin-publicacao")?.value
                )
                    ? document.getElementById("admin-publicacao").value
                    : "rascunho",

            slug:
                normalizarSlugDossie(
                    document
                        .getElementById(
                            "admin-slug"
                        )
                        ?.value
                ) ||
                normalizarSlugDossie(
                    document
                        .getElementById(
                            "admin-title"
                        )
                        ?.value
                ) ||
                null,

            imagem:
                document
                    .getElementById(
                        "admin-image"
                    )
                    ?.value
                    .trim() ||
                "",


            resumo:
                document
                    .getElementById(
                        "admin-summary"
                    )
                    ?.value
                    .trim() ||
                "",

            historia:
                document
                    .getElementById(
                        "admin-history"
                    )
                    ?.value
                    .trim() ||
                "",

conteudo_blocos:
    coletarBlocosConteudoAdmin(),

            evidencias:
                normalizarEvidencias(
                    document
                        .getElementById(
                            "admin-evidence"
                        )
                        ?.value ||
                    ""
                ),

            teorias:
                normalizarEvidencias(
                    document
                        .getElementById(
                            "admin-theories"
                        )
                        ?.value ||
                    ""
                ),


            documentos:
                coletarDocumentosAdmin()
        };

           const blocosNarrativos =
            Array.isArray(caso.conteudo_blocos)
                ? caso.conteudo_blocos
                : [];

        const videosInvalidos =
            blocosNarrativos.filter(
                bloco =>
                    bloco.tipo === "video" &&
                    !validarUrlVideoAdmin(
                        bloco.dados?.url
                    )
            );

        if (videosInvalidos.length) {
            throw new Error(
                "Revise os blocos de vídeo. São aceitos links válidos do YouTube ou Vimeo, sem códigos HTML."
            );
        }

        const textoNarrativo =
            blocosNarrativos
                .filter(bloco =>
                    bloco.tipo === "paragrafo" ||
                    bloco.tipo === "subtitulo"
                )
.map(bloco => {

    const texto =
        bloco.dados?.texto || "";

    return bloco.tipo === "subtitulo"
        ? `## ${texto}`
        : texto;
})
                .filter(Boolean)
                .join("\n\n")
                .trim();

        if (textoNarrativo) {
            caso.historia = textoNarrativo;
        }

        const evidenciasDosBlocos =
            blocosNarrativos
                .filter(
                    bloco =>
                        bloco.tipo === "evidencias"
                )
                .flatMap(
                    bloco =>
                        Array.isArray(bloco.dados?.itens)
                            ? bloco.dados.itens
                            : []
                )
                .slice(0, 5);

        if (evidenciasDosBlocos.length) {
            caso.evidencias =
                evidenciasDosBlocos;
        }

        const hipotesesDosBlocos =
            blocosNarrativos
                .filter(
                    bloco =>
                        bloco.tipo === "hipoteses"
                )
                .flatMap(
                    bloco =>
                        Array.isArray(bloco.dados?.itens)
                            ? bloco.dados.itens
                            : []
                );

        if (hipotesesDosBlocos.length) {
            caso.teorias =
                hipotesesDosBlocos;
        }


        if (["publicado", "agendado"].includes(caso.status_publicacao) && (casoExistente?.status_publicacao !== caso.status_publicacao || (casoExistente?.titulo_vitrine || null) !== caso.titulo_vitrine) && !tituloVitrineValido(caso.titulo_vitrine)) throw new Error("Informe o título de vitrine no formato Nome do caso: gancho factual (até 120 caracteres).");
        if (!caso.titulo) {

            throw new Error(
                "Informe o título do dossiê."
            );
        }

        if (!caso.resumo) {

            throw new Error(
                "Informe o resumo do dossiê."
            );
        }


if (
    !caso.historia &&
    (
        !Array.isArray(caso.conteudo_blocos) ||
        !caso.conteudo_blocos.length
    )
) {
    throw new Error(
        "Adicione conteúdo à história ou ao editor do dossiê."
    );
}


        let resultado;


        if (
            casoExistente &&
            casoExistente.id !== undefined &&
            casoExistente.id !== null
        ) {

            resultado =
                await supabaseClient
                    .from("Casos")
                    .update(
                        caso
                    )
                    .eq(
                        "id",
                        casoExistente.id
                    )
                    .select()
                    .single();

        } else {

            resultado =
                await supabaseClient
                    .from("Casos")
                    .insert([
                        caso
                    ])
                    .select()
                    .single();
        }


        if (resultado.error) {

            /*
             * Compatibilidade: se a migração SQL
             * ainda não foi aplicada, o banco não
             * conhece status_publicacao/slug.
             * Repete a operação sem esses campos
             * em vez de falhar.
             */

            const mensagemErro =
                String(
                    resultado.error.message ||
                    ""
                );

            const faltaColuna =
                mensagemErro.includes(
                    "status_publicacao"
                ) ||
                mensagemErro.includes(
                    "'slug'"
                );

            if (faltaColuna) {

                const casoCompativel =
                    {
                        ...caso
                    };

                delete casoCompativel.status_publicacao;

                delete casoCompativel.slug;

                resultado =
                    casoExistente
                        ? await supabaseClient
                              .from("Casos")
                              .update(casoCompativel)
                              .eq(
                                  "id",
                                  casoExistente.id
                              )
                              .select()
                              .single()
                        : await supabaseClient
                              .from("Casos")
                              .insert([
                                  casoCompativel
                              ])
                              .select()
                              .single();

                if (resultado.error) {

                    throw resultado.error;
                }

            } else {

                throw resultado.error;
            }
        }


        await concluirRascunhoAdmin();
        fecharFormularioAdmin();

        await carregarCasosSupabase();

        renderizarGerenciadorAdmin();

        alert(
            casoExistente
                ? "Dossiê atualizado com sucesso."
                : "Dossiê salvo com sucesso."
        );


    } catch (erro) {

        console.error(
            "Erro ao salvar dossiê no Supabase:",
            erro
        );


        alert(
            erro?.message ||
            "Não foi possível salvar o dossiê."
        );


    } finally {

        if (botaoSalvar) {

            botaoSalvar.disabled =
                false;

            if (
                htmlOriginal !==
                undefined
            ) {

                botaoSalvar.innerHTML =
                    htmlOriginal;
            }
        }
    }
}


/* ==========================================================================
   SALVAR PERÍCIA ADMIN — SUPABASE
   ========================================================================== */

async function salvarPericiaAdmin(
    evento,
    periciaExistente = null
) {

    evento.preventDefault();

    const formulario =
        evento.currentTarget;

    const botaoSalvar =
        formulario?.querySelector(
            'button[type="submit"]'
        );

    const htmlOriginal =
        botaoSalvar?.innerHTML;

    if (botaoSalvar) {

        botaoSalvar.disabled = true;

        botaoSalvar.innerHTML = `
            <i class="fa-solid fa-spinner fa-spin"></i>
            Salvando...
        `;
    }

    const valor = id =>
        document
            .getElementById(id)
            ?.value
            .trim() || "";

    try {

        const sessao =
            await obterSessaoAdmin();

        if (!sessao) {
            throw new Error(
                "Sua sessão administrativa expirou. Entre novamente."
            );
        }

        const pericia = {
            titulo:
                valor("admin-forensic-title"),
            categoria:
                valor("admin-forensic-category"),
            resumo:
                valor("admin-forensic-summary"),
            imagem:
                valor("admin-image"),
            legenda_imagem:
                valor("admin-forensic-image-caption"),
            fonte_imagem:
                valor("admin-forensic-image-source"),
            introducao:
                valor("admin-forensic-introduction"),
            como_funciona:
                valor("admin-forensic-operation"),
            historia_tecnica:
                valor("admin-forensic-history"),
            aplicacao_casos_reais:
                valor("admin-forensic-real-cases"),
            limitacoes_controversias:
                valor("admin-forensic-limitations"),
            curiosidades:
                valor("admin-forensic-curiosities"),
            fontes:
                valor("admin-forensic-sources"),
            casos_relacionados:
                valor("admin-forensic-related-cases")
        };

        if (!pericia.titulo) {
            throw new Error(
                "Informe o título da perícia."
            );
        }

        if (!pericia.categoria) {
            throw new Error(
                "Selecione a categoria da perícia."
            );
        }

        if (!pericia.resumo) {
            throw new Error(
                "Informe o resumo da perícia."
            );
        }

        const supabaseClient =
            await obterClienteSupabase();

        let resultado;

        if (
            periciaExistente?.id !== undefined &&
            periciaExistente?.id !== null
        ) {

            resultado =
                await supabaseClient
                    .from("pericias")
                    .update(pericia)
                    .eq(
                        "id",
                        periciaExistente.id
                    )
                    .select()
                    .single();

        } else {

            resultado =
                await supabaseClient
                    .from("pericias")
                    .insert([pericia])
                    .select()
                    .single();
        }

        if (resultado.error) {
            throw resultado.error;
        }

        await concluirRascunhoAdmin();
        fecharFormularioAdmin();

        await carregarPericiasSupabase();

        renderizarGerenciadorAdmin();

        alert(
            periciaExistente
                ? "Perícia atualizada com sucesso."
                : "Perícia cadastrada com sucesso."
        );

    } catch (erro) {

        console.error(
            "Erro ao salvar perícia no Supabase:",
            erro
        );

        alert(
            erro?.message ||
            "Não foi possível salvar a perícia. Verifique se a tabela pericias já foi criada no Supabase."
        );

    } finally {

        if (botaoSalvar) {

            botaoSalvar.disabled = false;

            if (htmlOriginal !== undefined) {
                botaoSalvar.innerHTML = htmlOriginal;
            }
        }
    }
}


/* ==========================================================================
   SALVAR LIVRO ADMIN
   ========================================================================== */

async function salvarLivroAdmin(
    evento,
    livroExistente = null
) {

    evento.preventDefault();

    const titulo =
        document
            .getElementById(
                "admin-book-title"
            )
            ?.value
            .trim() ||
        "";

    const autor =
        document
            .getElementById(
                "admin-book-author"
            )
            ?.value
            .trim() ||
        "";

    const capa =
        document
            .getElementById(
                "admin-book-cover"
            )
            ?.value
            .trim() ||
        "";

    const descricao =
        document
            .getElementById(
                "admin-book-description"
            )
            ?.value
            .trim() ||
        "";

    const tag =
        document
            .getElementById(
                "admin-book-tag"
            )
            ?.value
            .trim() ||
        "RECOMENDADO";

    const anoValor =
        document
            .getElementById(
                "admin-book-year"
            )
            ?.value
            .trim() ||
        "";

    const editora =
        document
            .getElementById(
                "admin-book-publisher"
            )
            ?.value
            .trim() ||
        "";

    const recomendado =
        Boolean(
            document
                .getElementById(
                    "admin-book-recommended"
                )
                ?.checked
        );

    if (!titulo) {
        alert(
            "Informe o título do livro."
        );
        return;
    }

    if (!autor) {
        alert(
            "Informe o autor do livro."
        );
        return;
    }

    if (!capa) {
        alert(
            "Adicione uma capa para o livro."
        );
        return;
    }

    if (!descricao) {
        alert(
            "Informe uma descrição para o livro."
        );
        return;
    }

    let ano = null;

    if (anoValor) {

        ano =
            Number(
                anoValor
            );

        if (
            !Number.isInteger(ano) ||
            ano < 0 ||
            ano > 2100
        ) {

            alert(
                "Informe um ano de publicação válido."
            );

            return;
        }
    }

    const livro = {

        titulo,

        autor,

        ano,

        editora,

        capa,

        descricao,

        tag,

        recomendado,

        links_afiliados:
            coletarLinksAfiliadosAdmin()

    };

    try {

        const sessao =
            await obterSessaoAdmin();

        if (!sessao) {

            throw new Error(
                "Sua sessão administrativa expirou. Entre novamente."
            );
        }

        const supabaseClient =
            await obterClienteSupabase();

        let consulta;

        if (livroExistente?.id) {

            consulta =
                supabaseClient
                    .from("livros")
                    .update(livro)
                    .eq(
                        "id",
                        livroExistente.id
                    );

        } else {

            consulta =
                supabaseClient
                    .from("livros")
                    .insert(livro);
        }

        const {
            error
        } =
            await consulta;

        if (error) {
            throw error;
        }

        await concluirRascunhoAdmin();
        fecharFormularioAdmin();

        await carregarLivrosSupabase();

        renderizarGerenciadorAdmin();

        alert(
            livroExistente
                ? "Livro atualizado com sucesso."
                : "Livro cadastrado com sucesso."
        );

    } catch (erro) {

        console.error(
            "Erro ao salvar livro no Supabase:",
            erro
        );

        alert(
            erro?.message ||
            "Não foi possível salvar o livro."
        );
    }
}

/* ==========================================================================
   EDIÇÃO
   ========================================================================== */

async function editarCaso(id) {

    try {

        let caso =
            casosSupabase.find(
                item =>
                    String(item.id) ===
                    String(id)
            );


        if (!caso) {

            const supabaseClient =
                await obterClienteSupabase();


            const {
                data,
                error
            } =
                await supabaseClient
                    .from("Casos")
                    .select("*")
                    .eq(
                        "id",
                        id
                    )
                    .single();


            if (error) {

                throw error;
            }


            caso =
                data;
        }


        if (!caso) {

            throw new Error(
                "Dossiê não encontrado."
            );
        }


        abrirFormularioAdmin(
            "caso",
            caso
        );


    } catch (erro) {

        console.error(
            "Erro ao abrir dossiê para edição:",
            erro
        );


        alert(
            erro?.message ||
            "Não foi possível abrir este dossiê."
        );
    }
}


async function editarLivro(id) {

    try {

        let livro =
            livrosSupabase.find(
                item =>
                    String(item.id) ===
                    String(id)
            );

        if (!livro) {

            const supabaseClient =
                await obterClienteSupabase();

            const {
                data,
                error
            } =
                await supabaseClient
                    .from("livros")
                    .select("*")
                    .eq(
                        "id",
                        id
                    )
                    .single();

            if (error) {
                throw error;
            }

            livro =
                data
                    ? {
                        ...data,

                        linksAfiliados:
                            Array.isArray(
                                data.links_afiliados
                            )
                                ? data.links_afiliados
                                : []
                    }
                    : null;
        }

        if (!livro) {

            throw new Error(
                "Livro não encontrado."
            );
        }

        abrirFormularioAdmin(
            "livro",
            livro
        );

    } catch (erro) {

        console.error(
            "Erro ao abrir livro para edição:",
            erro
        );

        alert(
            erro?.message ||
            "Não foi possível abrir este livro."
        );
    }
}


async function editarPericia(id) {

    try {

        let pericia =
            periciasSupabase.find(
                item =>
                    String(item.id) ===
                    String(id)
            );

        if (!pericia) {

            const supabaseClient =
                await obterClienteSupabase();

            const {
                data,
                error
            } =
                await supabaseClient
                    .from("pericias")
                    .select("*")
                    .eq(
                        "id",
                        id
                    )
                    .single();

            if (error) {
                throw error;
            }

            pericia = data;
        }

        if (!pericia) {
            throw new Error(
                "Perícia não encontrada."
            );
        }

        abrirFormularioAdmin(
            "pericia",
            pericia
        );

    } catch (erro) {

        console.error(
            "Erro ao abrir perícia para edição:",
            erro
        );

        alert(
            erro?.message ||
            "Não foi possível abrir esta perícia."
        );
    }
}


/* ==========================================================================
   EXCLUSÃO
   ========================================================================== */

async function removerCaso(id) {

    const confirmar =
        confirm(
            "Tem certeza que deseja excluir este dossiê? Esta ação não poderá ser desfeita."
        );


    if (!confirmar) {

        return;
    }


    try {

        const sessao =
            await obterSessaoAdmin();


        if (!sessao) {

            throw new Error(
                "Sua sessão administrativa expirou. Entre novamente."
            );
        }


        const supabaseClient =
            await obterClienteSupabase();


        const {
            error
        } =
            await supabaseClient
                .from("Casos")
                .delete()
                .eq(
                    "id",
                    id
                );


        if (error) {

            throw error;
        }


        await carregarCasosSupabase();

        renderizarGerenciadorAdmin();


        alert(
            "Dossiê excluído com sucesso."
        );


    } catch (erro) {

        console.error(
            "Erro ao excluir dossiê do Supabase:",
            erro
        );


        alert(
            erro?.message ||
            "Não foi possível excluir o dossiê."
        );
    }
}


async function removerPericia(id) {

    const confirmar =
        confirm(
            "Tem certeza que deseja excluir esta perícia? Esta ação não poderá ser desfeita."
        );

    if (!confirmar) {
        return;
    }

    try {

        const sessao =
            await obterSessaoAdmin();

        if (!sessao) {
            throw new Error(
                "Sua sessão administrativa expirou. Entre novamente."
            );
        }

        const supabaseClient =
            await obterClienteSupabase();

        const {
            error
        } =
            await supabaseClient
                .from("pericias")
                .delete()
                .eq(
                    "id",
                    id
                );

        if (error) {
            throw error;
        }

        await carregarPericiasSupabase();

        renderizarGerenciadorAdmin();

        alert(
            "Perícia excluída com sucesso."
        );

    } catch (erro) {

        console.error(
            "Erro ao excluir perícia do Supabase:",
            erro
        );

        alert(
            erro?.message ||
            "Não foi possível excluir a perícia."
        );
    }
}





/* ==========================================================================
   FECHAMENTO DE FORMULÁRIO ADMIN
   ========================================================================== */

function fecharFormularioAdmin() {

    const modal =
        document.getElementById(
            "admin-form-modal"
        );


    if (modal) {

        modal.classList.remove(
            "active"
        );
    }
}
async function removerLivro(id) {

    const confirmar =
        confirm(
            "Tem certeza que deseja excluir este livro? Esta ação não poderá ser desfeita."
        );

    if (!confirmar) {
        return;
    }

    try {

        const sessao =
            await obterSessaoAdmin();

        if (!sessao) {

            throw new Error(
                "Sua sessão administrativa expirou. Entre novamente."
            );
        }

        const supabaseClient =
            await obterClienteSupabase();

        const {
            error
        } =
            await supabaseClient
                .from("livros")
                .delete()
                .eq(
                    "id",
                    id
                );

        if (error) {
            throw error;
        }

        await carregarLivrosSupabase();

        renderizarGerenciadorAdmin();

        alert(
            "Livro excluído com sucesso."
        );

    } catch (erro) {

        console.error(
            "Erro ao excluir livro do Supabase:",
            erro
        );

        alert(
            erro?.message ||
            "Não foi possível excluir o livro."
        );
    }
}

/* ==========================================================================
   MODAIS
   ========================================================================== */
function inicializarModais() {

    document.addEventListener(
        "click",
        evento => {


            if (
                evento.target
                    .classList
                    .contains(
                        "modal-overlay"
                    )
            ) {

                evento.target
                    .classList
                    .remove(
                        "active"
                    );
            }


            if (
                evento.target
                    .classList
                    .contains(
                        "admin-manager-overlay"
                    )
            ) {

                evento.target
                    .classList
                    .remove(
                        "active"
                    );
            }


            if (
                evento.target
                    .classList
                    .contains(
                        "admin-form-overlay"
                    )
            ) {

                evento.target
                    .classList
                    .remove(
                        "active"
                    );
            }

        }
    );


    document.addEventListener(
        "keydown",
        evento => {

            if (
                evento.key !==
                "Escape"
            ) {

                return;
            }


            document
                .querySelectorAll(
                    ".modal-overlay.active, .admin-manager-overlay.active, .admin-form-overlay.active"
                )
                .forEach(
                    modal => {

                        modal.classList.remove(
                            "active"
                        );
                    }
                );

        }
    );
}


/* ==========================================================================
   COMPATIBILIDADE
   ========================================================================== */

window.carregarCasos =
    carregarCasos;

window.carregarForense =
    carregarForense;

window.carregarLivros =
    carregarLivros;

window.carregarComentarios =
    carregarComentarios;


window.abrirPainelAdmin =
    abrirPainelAdmin;

window.fecharAdmin =
    fecharModalAdmin;


window.removerCaso =
    removerCaso;

window.removerLivro =
    removerLivro;

window.removerPericia =
    removerPericia;


window.editarCaso =
    editarCaso;

window.editarLivro =
    editarLivro;

window.editarPericia =
    editarPericia;


window.sairAdmin =
    sairAdmin;

/* Busca para posicionar imagens: número exato do trecho ou texto completo. */
function filtrarTrechosImagemAdmin(trechos, consulta) {
    const normalizar = valor => String(valor || "").normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const termo = normalizar(consulta);
    return trechos.reduce((indices, texto, i) => {
        if (!termo || normalizar(texto).includes(termo)) indices.push(i);
        return indices;
    }, []);
}

/* =========================================================
   POSICIONAMENTO DE IMAGENS NO EDITOR NARRATIVO ATUAL
   ========================================================= */

function configurarLocalizadorImagemNarrativoAdmin(blocoMidia) {

    if (
        !blocoMidia ||
        ![
            "imagem",
            "documento",
            "video"
        ].includes(
            blocoMidia.dataset.blockType
        ) ||
        blocoMidia.querySelector(
            "[data-image-position-manager]"
        )
    ) {
        return;
    }

    const campoHistoria =
        document.getElementById(
            "admin-history"
        );

    if (!campoHistoria) {
        return;
    }

    const painel =
        document.createElement(
            "div"
        );

    painel.dataset.imagePositionManager =
        "";

    painel.style.cssText = `
        display: grid;
        gap: 12px;
        margin-top: 16px;
        padding: 16px;
        border: 1px solid rgba(187, 161, 109, 0.45);
        background: rgba(166, 140, 85, 0.06);
    `;

    painel.innerHTML = `
        <label>
            Localizar trecho para posicionar este material

            <input
                type="search"
                data-image-position-search
                placeholder="Digite ou cole uma frase da História..."
                autocomplete="off"
            >
        </label>

        <small
            data-image-position-status
            role="status"
            aria-live="polite"
        >
            Digite uma frase presente na caixa História / Relatório.
        </small>

        <div
            data-image-current-position
            style="
                display: none;
                padding: 10px 12px;
                border-left: 3px solid #bba16d;
                background: rgba(187, 161, 109, 0.08);
            "
        ></div>

        <div
            data-image-position-results
            style="
                display: grid;
                gap: 12px;
                max-height: 420px;
                overflow: auto;
            "
        ></div>

        <button
            type="button"
            class="admin-secondary-button"
            data-image-position-end
        >
            Colocar no final da História
        </button>
    `;

    blocoMidia.appendChild(
        painel
    );

    const busca =
        painel.querySelector(
            "[data-image-position-search]"
        );

    const status =
        painel.querySelector(
            "[data-image-position-status]"
        );

    const posicaoAtual =
        painel.querySelector(
            "[data-image-current-position]"
        );

    const resultados =
        painel.querySelector(
            "[data-image-position-results]"
        );

    const botaoFinal =
        painel.querySelector(
            "[data-image-position-end]"
        );

    const normalizar = valor =>
        String(valor || "")
            .normalize("NFD")
            .replace(
                /[\u0300-\u036f]/g,
                ""
            )
            .toLowerCase()
            .trim();

    const obterTrechos = () =>
        String(
            campoHistoria.value || ""
        )
            .split(/\n\s*\n/)
            .map(trecho =>
                trecho.trim()
            )
            .filter(Boolean);

    const nomePosicao = posicao => {

        if (!posicao) {
            return "";
        }

        if (posicao === "fim") {
            return "No final da História";
        }

        const correspondencia =
            posicao.match(
                /^(antes|apos)-(\d+)$/
            );

        if (!correspondencia) {
            return "";
        }

        const modo =
            correspondencia[1] ===
            "antes"
                ? "Antes"
                : "Depois";

        const numero =
            Number(
                correspondencia[2]
            ) + 1;

        return `${modo} do trecho ${numero}`;
    };

    const mostrarPosicaoAtual = () => {

        const posicao =
            blocoMidia.dataset
                .insertPosition || "";

        const nome =
            nomePosicao(
                posicao
            );

        if (!nome) {

            posicaoAtual.style.display =
                "none";

            posicaoAtual.textContent =
                "";

            return;
        }

        posicaoAtual.style.display =
            "block";

        posicaoAtual.textContent =
            `Posição definida: ${nome}.`;
    };

    const definirPosicao = (
        modo,
        indice
    ) => {

        const posicao =
            modo === "fim"
                ? "fim"
                : `${modo}-${indice}`;

        blocoMidia.dataset
            .insertPosition =
                posicao;

        mostrarPosicaoAtual();

        resultados.replaceChildren();

        busca.value = "";

        status.textContent =
            "Posição registrada. Clique em Salvar para aplicar na página pública.";
    };

    const pesquisar = () => {

        const consulta =
            normalizar(
                busca.value
            );

        resultados.replaceChildren();

        if (!consulta) {

            status.textContent =
                "Digite uma frase presente na caixa História / Relatório.";

            return;
        }

        const trechos =
            obterTrechos();

        const encontrados =
            trechos
                .map(
                    (trecho, indice) => ({
                        trecho,
                        indice
                    })
                )
                .filter(item =>
                    normalizar(
                        item.trecho
                    )
                        .includes(
                            consulta
                        )
                );

        if (!encontrados.length) {

            status.textContent =
                "Nenhum trecho foi encontrado na História.";

            return;
        }

        status.textContent =
            `${encontrados.length} trecho(s) encontrado(s). Escolha a posição.`;

        encontrados.forEach(item => {

            const resultado =
                document.createElement(
                    "div"
                );

            resultado.style.cssText = `
                padding: 14px;
                border: 1px solid rgba(117, 97, 63, 0.8);
                background: rgba(0, 0, 0, 0.16);
            `;

            const texto =
                document.createElement(
                    "p"
                );

            texto.style.cssText = `
                margin: 0;
                white-space: pre-line;
                overflow-wrap: anywhere;
            `;

            texto.textContent =
                `Trecho ${item.indice + 1}: ` +
                item.trecho.replace(
                    /^##\s+/,
                    ""
                );

            const acoes =
                document.createElement(
                    "div"
                );

            acoes.style.cssText = `
                display: flex;
                flex-wrap: wrap;
                gap: 10px;
                margin-top: 12px;
            `;

            const botaoAntes =
                document.createElement(
                    "button"
                );

            botaoAntes.type =
                "button";

            botaoAntes.className =
                "admin-secondary-button";

            botaoAntes.textContent =
                "Inserir antes";

            botaoAntes.addEventListener(
                "click",
                () =>
                    definirPosicao(
                        "antes",
                        item.indice
                    )
            );

            const botaoDepois =
                document.createElement(
                    "button"
                );

            botaoDepois.type =
                "button";

            botaoDepois.className =
                "admin-secondary-button";

            botaoDepois.textContent =
                "Inserir depois";

            botaoDepois.addEventListener(
                "click",
                () =>
                    definirPosicao(
                        "apos",
                        item.indice
                    )
            );

            acoes.append(
                botaoAntes,
                botaoDepois
            );

            resultado.append(
                texto,
                acoes
            );

            resultados.appendChild(
                resultado
            );
        });
    };

    busca.addEventListener(
        "input",
        pesquisar
    );

    botaoFinal.addEventListener(
        "click",
        () =>
            definirPosicao(
                "fim",
                null
            )
    );

    mostrarPosicaoAtual();
}

/* ==========================================================================
   FÓRUM — COMENTÁRIOS VINCULADOS AOS POSTS
   ========================================================================== */

function formatarDataForum(valor) {
    if (!valor) return "";

    return new Date(valor).toLocaleString("pt-BR", {
        dateStyle: "short",
        timeStyle: "short"
    });
}


async function carregarComentarios() {
    const lista = document.getElementById("lista-comentarios");

    if (!lista) return;

    try {
        const supabaseClient = await obterClienteSupabase();
        const { data: sessaoData } = await supabaseClient.auth.getSession();
        const usuario = sessaoData?.session?.user || null;

        const { data: postsData, error: postsErro } = await supabaseClient
            .from("forum_posts")
            .select("id, created_at, author_name, title, content, category, user_id, is_pinned")
            .order("is_pinned", { ascending: false })
            .order("created_at", { ascending: false });

        if (postsErro) throw postsErro;

        const publicacoes = Array.isArray(postsData) ? postsData : [];

        if (!publicacoes.length) {
            lista.innerHTML = `
                <div class="empty-state">
                    <i class="fa-solid fa-comments"></i>
                    <h3>Nenhuma análise publicada</h3>
                    <p>Seja o primeiro investigador a iniciar uma discussão.</p>
                </div>
            `;
            return;
        }

        const idsPosts = publicacoes.map(publicacao => publicacao.id);

        const { data: comentariosData, error: comentariosErro } = await supabaseClient
            .from("forum_comments")
            .select("id, created_at, post_id, user_id, author_name, content")
            .in("post_id", idsPosts)
            .order("created_at", { ascending: true });

        if (comentariosErro) throw comentariosErro;

        const comentarios = Array.isArray(comentariosData) ? comentariosData : [];

        const comentariosPorPost = comentarios.reduce((grupos, comentario) => {
            const chave = String(comentario.post_id);

            if (!grupos[chave]) grupos[chave] = [];
            grupos[chave].push(comentario);
            return grupos;
        }, {});

        lista.innerHTML = publicacoes.map(publicacao => {
            const comentariosPost = comentariosPorPost[String(publicacao.id)] || [];
            const totalComentarios = comentariosPost.length;
            const textoContagem = totalComentarios === 1
                ? "1 comentário"
                : `${totalComentarios} comentários`;

            const respostasHTML = comentariosPost.length
                ? comentariosPost.map(comentario => `
                    <article class="forum-reply-card">
                        <div class="forum-reply-header">
                            <strong>
                                <i class="fa-solid fa-user-secret"></i>
                                ${escaparHTML(comentario.author_name || "Investigador")}
                            </strong>
                            <div class="forum-entry-meta">
                                <time>${escaparHTML(formatarDataForum(comentario.created_at))}</time>
                                ${usuario?.id === comentario.user_id ? `
                                    <button
                                        type="button"
                                        class="forum-delete-action forum-delete-comment"
                                        data-comment-id="${escaparHTML(comentario.id)}"
                                    >
                                        <i class="fa-regular fa-trash-can"></i>
                                        Excluir
                                    </button>
                                ` : ""}
                            </div>
                        </div>
                        <p>${escaparHTML(comentario.content || "")}</p>
                    </article>
                `).join("")
                : `<p class="forum-no-replies">Ainda não há comentários nesta análise.</p>`;

            const formularioHTML = usuario
                ? `
                    <form class="forum-comment-form" data-post-id="${escaparHTML(publicacao.id)}" hidden>
                        <label>
                            ADICIONAR COMENTÁRIO
                            <textarea
                                name="comment-content"
                                rows="3"
                                maxlength="1500"
                                placeholder="Escreva seu comentário..."
                                required
                            ></textarea>
                        </label>
                        <div class="forum-comment-actions">
                            <button type="button" class="btn-secondary forum-comment-cancel">
                                Cancelar
                            </button>
                            <button type="submit" class="btn-primary">
                                <i class="fa-solid fa-paper-plane"></i>
                                Publicar comentário
                            </button>
                        </div>
                    </form>
                `
                : `
                    <p class="forum-comment-guest">
                        Entre na sua conta para comentar.
                        <button type="button" class="forum-comment-login">Entrar</button>
                    </p>
                `;

            return `
                <article class="comment-card forum-post-card" data-post-id="${escaparHTML(publicacao.id)}">
                    <div class="comment-header">
                        <strong>
                            <i class="fa-solid fa-user-secret"></i>
                            ${escaparHTML(publicacao.author_name || "Investigador")}
                        </strong>
                        <div class="forum-entry-meta">
                            <time>${escaparHTML(formatarDataForum(publicacao.created_at))}</time>
                            ${usuario?.id === publicacao.user_id ? `
                                <button
                                    type="button"
                                    class="forum-delete-action forum-delete-post"
                                    data-post-id="${escaparHTML(publicacao.id)}"
                                >
                                    <i class="fa-regular fa-trash-can"></i>
                                    Excluir publicação
                                </button>
                            ` : ""}
                        </div>
                    </div>

                    ${publicacao.title ? `<h3>${escaparHTML(publicacao.title)}</h3>` : ""}

                    <p class="forum-post-content">${escaparHTML(publicacao.content || "")}</p>

                    <section class="forum-comments-thread">
                        <div class="forum-comments-heading">
                            <span>
                                <i class="fa-regular fa-comments"></i>
                                ${textoContagem}
                            </span>

                            ${usuario ? `
                                <button
                                    type="button"
                                    class="forum-comment-toggle"
                                    data-post-id="${escaparHTML(publicacao.id)}"
                                >
                                    Comentar
                                </button>
                            ` : ""}
                        </div>

                        <div class="forum-replies-list">${respostasHTML}</div>
                        ${formularioHTML}
                    </section>
                </article>
            `;
        }).join("");

        liberarEnvioPublicacaoForum();

    } catch (erro) {
        console.error("Falha ao carregar publicações e comentários do fórum.", erro);

        lista.innerHTML = `
            <div class="empty-state">
                <i class="fa-solid fa-triangle-exclamation"></i>
                <h3>Não foi possível carregar o fórum</h3>
                <p>Tente novamente em alguns instantes.</p>
            </div>
        `;
    }
}


async function publicarComentarioForum(formulario) {
    const campo = formulario.querySelector('textarea[name="comment-content"]');
    const conteudo = campo?.value.trim();
    const postId = formulario.dataset.postId;

    if (!conteudo || !postId) return;

    if (formulario.dataset.submitting === "true") return;
    formulario.dataset.submitting = "true";

    let botao = null;

    try {
        const supabaseClient = await obterClienteSupabase();
        const { data: sessaoData, error: sessaoErro } = await supabaseClient.auth.getSession();

        if (sessaoErro) throw sessaoErro;

        const usuario = sessaoData?.session?.user;

        if (!usuario) {
            alert("Entre na sua conta para comentar.");
            atualizarInterfaceForum(null);
            return;
        }

        const nome = usuario.user_metadata?.display_name ||
            usuario.user_metadata?.name ||
            usuario.email?.split("@")[0] ||
            "Investigador";

        botao = formulario.querySelector('button[type="submit"]');
        if (botao) botao.disabled = true;

        const { error } = await supabaseClient
            .from("forum_comments")
            .insert({
                post_id: Number(postId),
                user_id: usuario.id,
                author_name: nome,
                content: conteudo,
                account_content_state: "active"
            });

        if (error) throw error;

        formulario.reset();
        await carregarComentarios();

    } catch (erro) {
        console.error("Falha ao publicar comentário no fórum.", erro);
        alert(erro?.message || "Não foi possível publicar o comentário.");

    } finally {
        if (botao) botao.disabled = false;
        formulario.dataset.submitting = "false";
    }
}


function liberarEnvioPublicacaoForum() {
    const formulario = document.getElementById("form-forum");
    const botao = formulario?.querySelector('button[type="submit"]');

    if (formulario) formulario.dataset.submitting = "false";
    if (botao) botao.disabled = false;
}


async function excluirItemForum(tabela, id, descricao) {
    const numeroId = Number(id);

    if (!Number.isFinite(numeroId)) return;

    const confirmou = confirm(
        `Excluir ${descricao}?\n\nEsta ação é permanente e não poderá ser desfeita.`
    );

    if (!confirmou) return;

    try {
        const supabaseClient = await obterClienteSupabase();
        const { data: sessaoData, error: sessaoErro } = await supabaseClient.auth.getSession();

        if (sessaoErro) throw sessaoErro;

        const usuario = sessaoData?.session?.user;

        if (!usuario) {
            alert("Entre novamente na sua conta para excluir este conteúdo.");
            atualizarInterfaceForum(null);
            return;
        }

        const { data, error } = await supabaseClient
            .from(tabela)
            .delete()
            .eq("id", numeroId)
            .eq("user_id", usuario.id)
            .select("id");

        if (error) throw error;

        if (!Array.isArray(data) || !data.length) {
            throw new Error("O conteúdo não foi encontrado ou não pertence à sua conta.");
        }

        await carregarComentarios();

    } catch (erro) {
        console.error(`Falha ao excluir ${descricao}.`, erro);
        alert(erro?.message || `Não foi possível excluir ${descricao}.`);
    }
}


function inicializarInteracoesComentariosForum() {
    if (document.body.matches(".archive-page,.forensic-page,.suggestion-page")) return;
    const lista = document.getElementById("lista-comentarios");

    if (!lista || lista.dataset.commentsReady === "true") return;
    lista.dataset.commentsReady = "true";

    const formularioPublicacao = document.getElementById("form-forum");

    if (formularioPublicacao && formularioPublicacao.dataset.submitGuard !== "true") {
        formularioPublicacao.dataset.submitGuard = "true";

        formularioPublicacao.addEventListener("submit", evento => {
            if (formularioPublicacao.dataset.submitting === "true") {
                evento.preventDefault();
                evento.stopImmediatePropagation();
                return;
            }

            formularioPublicacao.dataset.submitting = "true";

            const botao = formularioPublicacao.querySelector('button[type="submit"]');
            if (botao) botao.disabled = true;

            window.setTimeout(liberarEnvioPublicacaoForum, 8000);
        }, true);
    }

    lista.addEventListener("click", evento => {
        const excluirPost = evento.target.closest(".forum-delete-post");

        if (excluirPost) {
            excluirItemForum(
                "forum_posts",
                excluirPost.dataset.postId,
                "esta publicação"
            );
            return;
        }

        const excluirComentario = evento.target.closest(".forum-delete-comment");

        if (excluirComentario) {
            excluirItemForum(
                "forum_comments",
                excluirComentario.dataset.commentId,
                "este comentário"
            );
            return;
        }

        const botaoComentar = evento.target.closest(".forum-comment-toggle");

        if (botaoComentar) {
            const post = botaoComentar.closest(".forum-post-card");
            const formulario = post?.querySelector(".forum-comment-form");

            if (formulario) {
                formulario.hidden = !formulario.hidden;
                if (!formulario.hidden) formulario.querySelector("textarea")?.focus();
            }
            return;
        }

        const botaoCancelar = evento.target.closest(".forum-comment-cancel");

        if (botaoCancelar) {
            const formulario = botaoCancelar.closest(".forum-comment-form");

            if (formulario) {
                formulario.reset();
                formulario.hidden = true;
            }
            return;
        }

        if (evento.target.closest(".forum-comment-login")) entrarForum();
    });

    lista.addEventListener("submit", evento => {
        const formulario = evento.target.closest(".forum-comment-form");

        if (!formulario) return;

        evento.preventDefault();
        publicarComentarioForum(formulario);
    });

    obterClienteSupabase()
        .then(supabaseClient => {
            supabaseClient.auth.onAuthStateChange(event => {
                if (event !== "INITIAL_SESSION") window.setTimeout(carregarComentarios, 0);
            });
        })
        .catch(erro => {
            console.error("Não foi possível observar a sessão dos comentários.", erro);
        });
}


if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        inicializarInteracoesComentariosForum,
        { once: true }
    );
} else {
    inicializarInteracoesComentariosForum();
}


/* ==========================================================================
   FAVORITOS PRIVADOS — CASOS E LIVROS
   ========================================================================== */

async function alternarFavoritoConteudo(botao) {
    if (!botao || botao.disabled) return;

    const supabaseClient = await obterClienteSupabase();
    const { data: sessaoData } = await supabaseClient.auth.getSession();
    const usuario = sessaoData?.session?.user;

    if (!usuario) {
        alert("Entre na sua conta para salvar favoritos.");
        entrarForum();
        return;
    }

    botao.disabled = true;

    try {
        const tipo = botao.dataset.favoriteType;
        const itemId = botao.dataset.favoriteId;
        const ativo = botao.classList.contains("is-favorite");

        if (ativo) {
            const { error } = await supabaseClient
                .from("user_favorites")
                .delete()
                .eq("user_id", usuario.id)
                .eq("item_type", tipo)
                .eq("item_id", itemId);
            if (error) throw error;
        } else {
            const { error } = await supabaseClient.from("user_favorites").upsert({
                user_id: usuario.id,
                item_type: tipo,
                item_id: itemId,
                title: botao.dataset.favoriteTitle || "Favorito",
                subtitle: botao.dataset.favoriteSubtitle || null,
                image_url: botao.dataset.favoriteImage || null,
                target_url: botao.dataset.favoriteUrl || "index.html"
            }, { onConflict: "user_id,item_type,item_id" });
            if (error) throw error;
        }

        botao.classList.toggle("is-favorite", !ativo);
        botao.querySelector("i")?.classList.toggle("fa-solid", !ativo);
        botao.querySelector("i")?.classList.toggle("fa-regular", ativo);
        botao.setAttribute("aria-label", ativo ? "Adicionar aos favoritos" : "Remover dos favoritos");
    } catch (erro) {
        console.error("Não foi possível alterar o favorito.", erro);
        alert("Não foi possível atualizar seus favoritos.");
    } finally {
        botao.disabled = false;
    }
}


async function marcarFavoritosSalvos() {
    const botoes = [...document.querySelectorAll("[data-favorite-type][data-favorite-id]")];
    if (!botoes.length) return;

    try {
        const supabaseClient = await obterClienteSupabase();
        const { data: sessaoData } = await supabaseClient.auth.getSession();
        const usuario = sessaoData?.session?.user;
        if (!usuario) return;

        const { data, error } = await supabaseClient
            .from("user_favorites")
            .select("item_type,item_id")
            .eq("user_id", usuario.id);
        if (error) throw error;

        const salvos = new Set((data || []).map(item => `${item.item_type}:${item.item_id}`));
        botoes.forEach(botao => {
            const ativo = salvos.has(`${botao.dataset.favoriteType}:${botao.dataset.favoriteId}`);
            botao.classList.toggle("is-favorite", ativo);
            botao.querySelector("i")?.classList.toggle("fa-solid", ativo);
            botao.querySelector("i")?.classList.toggle("fa-regular", !ativo);
        });
    } catch (erro) {
        console.warn("Não foi possível identificar os favoritos salvos.", erro);
    }
}


document.addEventListener("click", evento => {
    const botao = evento.target.closest(".content-favorite-button");
    if (botao) alternarFavoritoConteudo(botao);
});


const observadorFavoritos = new MutationObserver(records => {
    const favorito = "[data-favorite-type][data-favorite-id]";
    if (!records.some(r => [...r.addedNodes].some(n => n.nodeType === 1 &&
        (n.matches(favorito) || n.querySelector(favorito))))) return;
    window.clearTimeout(observadorFavoritos.timer);
    observadorFavoritos.timer = window.setTimeout(marcarFavoritosSalvos, 120);
});

document.addEventListener("DOMContentLoaded", () => {
    observadorFavoritos.observe(document.body, { childList: true, subtree: true });
    marcarFavoritosSalvos();
});


/* ==========================================================================
   CASOS CURTOS DIÁRIOS — ADMINISTRAÇÃO
   Módulo independente dos dossiês.
   ========================================================================== */

let casosDiariosAdmin = [];
let casosDiariosAdminCarregados = false;
let casosDiariosAdminCarregando = false;

function normalizarBuscaAdmin(valor) {
    return String(valor || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function aplicarOrganizacaoAdmin() {
    const painel = document.querySelector("#admin-manager .admin-manager");
    if (!painel) return;

    painel.querySelectorAll("[data-admin-tab]").forEach(botao => {
        const ativo = botao.dataset.adminTab === secaoAdminAtiva;
        botao.classList.toggle("active", ativo);
        botao.setAttribute("aria-selected", String(ativo));
    });

    painel.querySelectorAll("[data-admin-section]").forEach(secao => {
        secao.hidden = secao.dataset.adminSection !== secaoAdminAtiva;
    });

    painel.querySelectorAll("[data-admin-create]").forEach(botao => {
        botao.hidden = botao.dataset.adminCreate !== secaoAdminAtiva;
    });

    const secao = painel.querySelector(`[data-admin-section="${secaoAdminAtiva}"]`);
    if (!secao) return;

    const busca = normalizarBuscaAdmin(document.getElementById("admin-content-search")?.value);
    const ordem = document.getElementById("admin-content-order")?.value || "recentes";
    const lista = secao.querySelector(".admin-list");
    const itens = [...(lista?.querySelectorAll(".admin-item") || [])];

    itens.sort((a, b) => {
        const tituloA = normalizarBuscaAdmin(a.dataset.adminTitle || a.textContent);
        const tituloB = normalizarBuscaAdmin(b.dataset.adminTitle || b.textContent);
        if (ordem === "az") return tituloA.localeCompare(tituloB, "pt-BR");
        if (ordem === "za") return tituloB.localeCompare(tituloA, "pt-BR");
        return String(b.dataset.adminDate || "").localeCompare(String(a.dataset.adminDate || ""));
    }).forEach(item => lista?.appendChild(item));

    let visiveis = 0;
    itens.forEach(item => {
        const corresponde = !busca || normalizarBuscaAdmin(item.dataset.adminTitle || item.textContent).includes(busca);
        item.hidden = !corresponde;
        if (corresponde) visiveis += 1;
    });

    let vazio = secao.querySelector(".admin-filter-empty");
    if (!vazio) {
        vazio = document.createElement("p");
        vazio.className = "admin-empty admin-filter-empty";
        vazio.textContent = "Nenhum registro encontrado com esse nome.";
        lista?.appendChild(vazio);
    }
    vazio.hidden = visiveis > 0 || itens.length === 0;
}

function inicializarOrganizacaoAdmin() {
    const painel = document.querySelector("#admin-manager .admin-manager");
    if (!painel) return;

    if (!painel.dataset.organizacaoAtiva) {
        painel.dataset.organizacaoAtiva = "true";
        painel.querySelectorAll("[data-admin-tab]").forEach(botao => {
            botao.addEventListener("click", () => {
                secaoAdminAtiva = botao.dataset.adminTab;
                const busca = document.getElementById("admin-content-search");
                if (busca) busca.value = "";
                aplicarOrganizacaoAdmin();
            });
        });
        document.getElementById("admin-content-search")?.addEventListener("input", aplicarOrganizacaoAdmin);
        document.getElementById("admin-content-order")?.addEventListener("change", aplicarOrganizacaoAdmin);
    }

    const contadorDiarios = painel.querySelector('[data-admin-tab="diarios"] small');
    if (contadorDiarios) contadorDiarios.textContent = String(casosDiariosAdmin.length);
    aplicarOrganizacaoAdmin();
}

function slugCasoDiario(texto) {
    return String(texto || "caso")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 150) || "caso";
}

async function carregarCasosDiariosAdmin() {
    if (casosDiariosAdminCarregando) return;
    casosDiariosAdminCarregando = true;

    try {
        const cliente = await obterClienteSupabase();
        const { data, error } = await cliente
            .from("casos_diarios")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) throw error;
        casosDiariosAdmin = Array.isArray(data) ? data : [];
        casosDiariosAdminCarregados = true;
        injetarCasosDiariosNoGerenciador();
    } catch (erro) {
        console.error("Não foi possível carregar os casos diários.", erro);
    } finally {
        casosDiariosAdminCarregando = false;
    }
}

function injetarCasosDiariosNoGerenciador() {
    const painel = document.querySelector("#admin-manager .admin-manager");
    const acoes = painel?.querySelector(".admin-actions");
    if (!painel || !acoes) return;

    if (!document.getElementById("admin-new-daily-case")) {
        const botao = document.createElement("button");
        botao.type = "button";
        botao.className = "admin-action-button";
        botao.id = "admin-new-daily-case";
        botao.dataset.adminCreate = "diarios";
        botao.innerHTML = '<i class="fa-solid fa-newspaper"></i> Novo Caso Diário';
        const sair = document.getElementById("admin-logout");
        acoes.insertBefore(botao, sair || null);
        botao.addEventListener("click", () => abrirFormularioCasoDiario());
    }

    let secao = document.getElementById("admin-daily-cases-section");
    if (!secao) {
        secao = document.createElement("section");
        secao.id = "admin-daily-cases-section";
        secao.className = "admin-list-section admin-daily-cases-section";
        secao.dataset.adminSection = "diarios";
        acoes.after(secao);
    }

    secao.innerHTML = `
        <div class="admin-section-title-row">
            <div>
                <span class="admin-eyebrow">GARIMPO SOMBRIO</span>
                <h3>Casos curtos diários</h3>
            </div>
            <small>${casosDiariosAdmin.length} registro(s)</small>
        </div>
        <div class="admin-list">
            ${!casosDiariosAdminCarregados
                ? '<p class="admin-empty">Consultando casos diários...</p>'
                : casosDiariosAdmin.length === 0
                    ? '<p class="admin-empty">Nenhum caso diário cadastrado.</p>'
                    : casosDiariosAdmin.map(caso => `
                        <div class="admin-item" data-admin-title="${escaparHTML(caso.titulo || "")}" data-admin-date="${escaparHTML(caso.created_at || caso.publicado_em || "")}">
                            <div>
                                <strong>${escaparHTML(caso.titulo || "Caso sem título")}</strong>
                                <small>${escaparHTML(caso.status_publicacao === "publicado" ? "PUBLICADO" : caso.status_publicacao === "agendado" ? "AGENDADO" : "RASCUNHO")} · ${escaparHTML(caso.categoria || "GARIMPO SOMBRIO")}</small>
                            </div>
                            <div class="admin-item-buttons">
                                <button type="button" data-edit-daily-case="${escaparHTML(caso.id)}">Editar</button>
                                <button type="button" data-delete-daily-case="${escaparHTML(caso.id)}">Excluir</button>
                            </div>
                        </div>
                    `).join("")}
        </div>`;

    secao.querySelectorAll("[data-edit-daily-case]").forEach(botao => {
        botao.addEventListener("click", async () => {
            const caso = casosDiariosAdmin.find(item => String(item.id) === String(botao.dataset.editDailyCase));
            if (!caso) return;
            const agenda = await carregarAgendamentoConteudo("caso_diario", caso.id);
            abrirFormularioCasoDiario({
                ...caso,
                _scheduled_for: agenda?.scheduled_for || null
            });
        });
    });

    secao.querySelectorAll("[data-delete-daily-case]").forEach(botao => {
        botao.addEventListener("click", () => removerCasoDiario(botao.dataset.deleteDailyCase));
    });

    inicializarOrganizacaoAdmin();
}

const renderizarGerenciadorAdminBase = renderizarGerenciadorAdmin;
renderizarGerenciadorAdmin = function renderizarGerenciadorAdminComCasosDiarios() {
    renderizarGerenciadorAdminBase();
    injetarCasosDiariosNoGerenciador();
    inicializarOrganizacaoAdmin();
    if (!casosDiariosAdminCarregados) carregarCasosDiariosAdmin();
};

function criarLinhaImagemCasoDiario(imagem = {}) {
    const linha = document.createElement("div");
    linha.className = "daily-admin-repeat-row daily-admin-image-row";
    linha.innerHTML = `
        <input class="daily-image-url" type="url" placeholder="URL da imagem" value="${escaparHTML(imagem.url || "")}">
        <input class="daily-image-file" type="file" accept="image/jpeg,image/png,image/webp" hidden>
        <button class="admin-secondary-button daily-image-upload" type="button"><i class="fa-solid fa-cloud-arrow-up"></i> Enviar imagem</button>
        <input class="daily-image-caption" type="text" placeholder="Legenda" value="${escaparHTML(imagem.legenda || "")}">
        <input class="daily-image-source" type="text" placeholder="Fonte ou instituição" value="${escaparHTML(imagem.fonte || "")}">
        <input class="daily-image-credit" type="text" placeholder="Crédito" value="${escaparHTML(imagem.credito || "")}">
        <input class="daily-image-link" type="url" placeholder="Link original da fonte" value="${escaparHTML(imagem.link || "")}">
        <label class="daily-sensitive-check"><input class="daily-image-sensitive" type="checkbox" ${imagem.sensivel ? "checked" : ""}> Imagem sensível</label>
        <button class="daily-remove-row" type="button" aria-label="Remover imagem">Remover</button>`;

    const arquivo = linha.querySelector(".daily-image-file");
    const enviar = linha.querySelector(".daily-image-upload");
    enviar.addEventListener("click", () => arquivo.click());
    arquivo.addEventListener("change", async () => {
        const selecionado = arquivo.files?.[0];
        if (!selecionado) return;
        const original = enviar.innerHTML;
        enviar.disabled = true;
        enviar.textContent = "Enviando...";
        try {
            const resultado = await enviarArquivoStorage("imagens", "casos-diarios/conteudo", selecionado);
            linha.querySelector(".daily-image-url").value = resultado.url;
        } catch (erro) {
            alert(erro?.message || "Não foi possível enviar a imagem.");
        } finally {
            enviar.disabled = false;
            enviar.innerHTML = original;
            arquivo.value = "";
        }
    });
    linha.querySelector(".daily-remove-row").addEventListener("click", () => linha.remove());
    return linha;
}

function criarLinhaFonteCasoDiario(fonte = {}) {
    const linha = document.createElement("div");
    linha.className = "daily-admin-repeat-row daily-admin-source-row";
    linha.innerHTML = `
        <input class="daily-source-title" type="text" placeholder="Nome da fonte" value="${escaparHTML(fonte.titulo || "")}">
        <input class="daily-source-url" type="url" placeholder="https://..." value="${escaparHTML(fonte.url || "")}">
        <button class="daily-remove-row" type="button" aria-label="Remover fonte">Remover</button>`;
    linha.querySelector(".daily-remove-row").addEventListener("click", () => linha.remove());
    return linha;
}


function formatarDataHoraLocalAgendamento(valor) {
    if (!valor) return "";
    const data = new Date(valor);
    if (Number.isNaN(data.getTime())) return "";
    const local = new Date(data.getTime() - data.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
}

async function carregarAgendamentoConteudo(tipo, id) {
    if (!id) return null;
    try {
        const cliente = await obterClienteSupabase();
        const { data, error } = await cliente
            .from("admin_v2_content_state")
            .select("scheduled_for,schedule_timezone,schedule_status,editorial_status")
            .eq("content_type", tipo)
            .eq("record_id", String(id))
            .maybeSingle();
        if (error) throw error;
        return data || null;
    } catch (erro) {
        console.error("Não foi possível carregar o agendamento.", erro);
        return null;
    }
}

async function salvarEstadoAgendamentoConteudo(tipo, id, status, dataHoraISO, sessao) {
    if (!id || !sessao?.user?.id) return;
    const cliente = await obterClienteSupabase();
    const agendado = status === "agendado";
    const registro = {
        content_type: tipo,
        record_id: String(id),
        editorial_status: status,
        scheduled_for: agendado ? dataHoraISO : null,
        schedule_timezone: "America/Sao_Paulo",
        schedule_status: agendado ? "scheduled" : "none",
        schedule_note: agendado ? "Aguardando publicação automática" : null,
        scheduled_by: agendado ? sessao.user.id : null,
        updated_by: sessao.user.id,
        updated_at: new Date().toISOString()
    };
    const { error } = await cliente
        .from("admin_v2_content_state")
        .upsert(registro, { onConflict: "content_type,record_id" });
    if (error) throw error;
}

function abrirFormularioCasoDiario(dados = null) {
    let modal = document.getElementById("admin-daily-case-modal");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "admin-daily-case-modal";
        modal.className = "admin-form-overlay";
        document.body.appendChild(modal);
    }

    modal.innerHTML = `
        <div class="admin-form-card daily-case-form-card">
            <button type="button" class="admin-close" id="daily-form-close" aria-label="Fechar">&times;</button>
            <span class="admin-eyebrow">GARIMPO SOMBRIO</span>
            <h2>${dados ? "Editar" : "Cadastrar"} Caso Diário</h2>
            <p class="daily-form-intro">Registro curto, verificável e separado dos dossiês extensos.</p>
            <form id="daily-case-form">
                <div class="daily-admin-grid">
                    <label>Título<input id="daily-title" type="text" maxlength="180" required value="${escaparHTML(dados?.titulo || "")}"></label>
                    <label>Título de vitrine <small>Nome do caso: gancho factual. Até 120 caracteres.</small><input id="daily-showcase-title" type="text" maxlength="120" value="${escaparHTML(dados?.titulo_vitrine || "")}"></label>
                    <label>Categoria
                        <select id="daily-category">
                            ${["GARIMPO SOMBRIO", "CRIME REAL", "DESAPARECIMENTO", "MISTÉRIO", "CASO FAMILIAR", "SOBREVIVÊNCIA", "FALHA INVESTIGATIVA"].map(item => `<option value="${item}" ${dados?.categoria === item ? "selected" : ""}>${item}</option>`).join("")}
                        </select>
                    </label>
                    <label>Local<input id="daily-location" type="text" value="${escaparHTML(dados?.local || "")}"></label>
                    <label>Data ou período<input id="daily-date" type="text" value="${escaparHTML(dados?.data_caso || "")}"></label>
                    <label>Status do caso<input id="daily-case-status" type="text" value="${escaparHTML(dados?.status_caso || "EM INVESTIGAÇÃO")}"></label>
                    <label>Publicação
                        <select id="daily-publication-status">
                            <option value="rascunho" ${!dados || !["publicado", "agendado"].includes(dados?.status_publicacao) ? "selected" : ""}>Rascunho</option>
                            <option value="agendado" ${dados?.status_publicacao === "agendado" ? "selected" : ""}>Agendado</option>
                            <option value="publicado" ${dados?.status_publicacao === "publicado" ? "selected" : ""}>Publicado</option>
                        </select>
                    </label>
                    <label id="daily-schedule-wrap" ${dados?.status_publicacao === "agendado" ? "" : "hidden"}>
                        Data e hora da publicação
                        <input id="daily-scheduled-for" type="datetime-local" value="${formatarDataHoraLocalAgendamento(dados?._scheduled_for || "")}">
                        <small>Horário de Brasília · publicação automática</small>
                    </label>
                </div>

                <div class="admin-upload-section">
                    <span class="admin-eyebrow">IMAGEM DE CAPA</span>
                    <input id="daily-cover-file" type="file" accept="image/jpeg,image/png,image/webp" hidden>
                    <button id="daily-cover-upload" class="admin-upload-button" type="button"><i class="fa-solid fa-cloud-arrow-up"></i> Escolher imagem</button>
                    <div id="daily-cover-preview" class="admin-image-preview"></div>
                    <label>URL da capa<input id="daily-cover" type="url" required value="${escaparHTML(dados?.imagem_capa || "")}"></label>
                </div>

                <label>Resumo curto<textarea id="daily-summary" rows="4" maxlength="700" required>${escaparHTML(dados?.resumo || "")}</textarea></label>
                <label>Relato do caso<textarea id="daily-content" rows="14" required placeholder="Escreva o caso de forma curta, imersiva e objetiva.">${escaparHTML(dados?.conteudo || "")}</textarea></label>
                <label>Cronologia opcional<textarea id="daily-chronology" rows="5">${escaparHTML(dados?.cronologia || "")}</textarea></label>
                <label>Evidências<textarea id="daily-evidence" rows="5" placeholder="Separe os itens com uma linha em branco.">${escaparHTML(Array.isArray(dados?.evidencias) ? dados.evidencias.join("\n\n") : "")}</textarea></label>
                <label>Hipóteses e controvérsias<textarea id="daily-theories" rows="5" placeholder="Separe os itens com uma linha em branco.">${escaparHTML(Array.isArray(dados?.hipoteses) ? dados.hipoteses.join("\n\n") : "")}</textarea></label>
                <label>Situação oficial<textarea id="daily-official-status" rows="4">${escaparHTML(dados?.situacao_oficial || "")}</textarea></label>

                <section class="daily-admin-repeat-section">
                    <div class="daily-repeat-heading"><div><span class="admin-eyebrow">IMAGENS INTERNAS</span><p>Inclua legenda, crédito e origem.</p></div><button id="daily-add-image" class="admin-secondary-button" type="button">+ Imagem</button></div>
                    <div id="daily-images-list"></div>
                </section>

                <section class="daily-admin-repeat-section">
                    <div class="daily-repeat-heading">
                        <div>
                            <span class="admin-eyebrow">FONTES</span>
                            <p>Informe o nome e o link de cada fonte. Separe fontes diferentes com uma linha em branco.</p>
                        </div>
                    </div>
                    <textarea
                        id="daily-sources-text"
                        rows="9"
                        placeholder="Nome da fonte&#10;https://exemplo.com/materia&#10;&#10;Nome da segunda fonte&#10;https://exemplo.com/documento"
                    >${escaparHTML(formatarFontesCasoDiario(dados?.fontes))}</textarea>
                </section>

                <button type="submit" class="admin-submit"><i class="fa-solid fa-floppy-disk"></i> Salvar Caso Diário</button>
            </form>
        </div>`;

    modal.classList.add("active");
    document.getElementById("daily-form-close").addEventListener("click", () => modal.classList.remove("active"));

    const listaImagens = document.getElementById("daily-images-list");
    (Array.isArray(dados?.imagens) ? dados.imagens : []).forEach(item =>
        listaImagens.appendChild(criarLinhaImagemCasoDiario(item))
    );

    document.getElementById("daily-add-image").addEventListener("click", () =>
        listaImagens.appendChild(criarLinhaImagemCasoDiario())
    );

    const capa = document.getElementById("daily-cover");
    atualizarPreviewImagemAdmin(capa.value, "#daily-cover-preview");
    document.getElementById("daily-cover-upload").addEventListener("click", () => document.getElementById("daily-cover-file").click());
    document.getElementById("daily-cover-file").addEventListener("change", async evento => {
        const arquivo = evento.target.files?.[0];
        if (!arquivo) return;
        const botao = document.getElementById("daily-cover-upload");
        definirEstadoUpload(botao, true, "Enviando imagem...");
        try {
            const resultado = await enviarArquivoStorage("imagens", "casos-diarios/capas", arquivo);
            capa.value = resultado.url;
            atualizarPreviewImagemAdmin(resultado.url, "#daily-cover-preview");
        } catch (erro) {
            alert(erro?.message || "Não foi possível enviar a capa.");
        } finally {
            definirEstadoUpload(botao, false);
            evento.target.value = "";
        }
    });
    capa.addEventListener("input", () => atualizarPreviewImagemAdmin(capa.value.trim(), "#daily-cover-preview"));

    const statusPublicacaoEl = document.getElementById("daily-publication-status");
    const agendamentoWrap = document.getElementById("daily-schedule-wrap");
    const agendamentoInput = document.getElementById("daily-scheduled-for");
    const sincronizarAgendamento = () => {
        const ativo = statusPublicacaoEl?.value === "agendado";
        if (agendamentoWrap) agendamentoWrap.hidden = !ativo;
        if (agendamentoInput) agendamentoInput.required = ativo;
    };
    statusPublicacaoEl?.addEventListener("change", sincronizarAgendamento);
    sincronizarAgendamento();

    document.getElementById("daily-case-form").addEventListener("submit", evento => salvarCasoDiario(evento, dados));
}

function coletarImagensCasoDiario() {
    return [...document.querySelectorAll("#daily-images-list .daily-admin-image-row")]
        .map(linha => ({
            url: linha.querySelector(".daily-image-url").value.trim(),
            legenda: linha.querySelector(".daily-image-caption").value.trim(),
            fonte: linha.querySelector(".daily-image-source").value.trim(),
            credito: linha.querySelector(".daily-image-credit").value.trim(),
            link: linha.querySelector(".daily-image-link").value.trim(),
            sensivel: linha.querySelector(".daily-image-sensitive").checked
        }))
        .filter(item => item.url);
}

function formatarFontesCasoDiario(fontes) {
    if (!Array.isArray(fontes)) return "";

    return fontes
        .map(fonte =>
            [
                String(fonte?.titulo || "").trim(),
                String(fonte?.url || "").trim()
            ]
                .filter(Boolean)
                .join("\n")
        )
        .filter(Boolean)
        .join("\n\n");
}

function coletarFontesCasoDiario() {
    const texto =
        document
            .getElementById("daily-sources-text")
            ?.value || "";

    return texto
        .split(/\n\s*\n/)
        .map(bloco => {
            const linhas =
                bloco
                    .split("\n")
                    .map(linha => linha.trim())
                    .filter(Boolean);

            const indiceUrl =
                linhas.findIndex(linha =>
                    /^https?:\/\//i.test(linha)
                );

            if (indiceUrl < 0) {
                return {
                    titulo: linhas.join(" "),
                    url: ""
                };
            }

            return {
                titulo:
                    linhas
                        .filter((_, indice) =>
                            indice !== indiceUrl
                        )
                        .join(" ")
                        .replace(
                            /^(nome da fonte|fonte)\s*:\s*/i,
                            ""
                        )
                        .trim(),
                url: linhas[indiceUrl]
            };
        })
        .filter(fonte =>
            fonte.titulo ||
            fonte.url
        );
}

async function salvarCasoDiario(evento, existente = null) {
    evento.preventDefault();
    const botao = evento.currentTarget.querySelector('button[type="submit"]');
    const original = botao.innerHTML;
    botao.disabled = true;
    botao.textContent = "Salvando...";

    try {
        const sessao = await obterSessaoAdmin();
        if (!sessao) throw new Error("Sua sessão administrativa expirou.");
        const titulo = document.getElementById("daily-title").value.trim();
        const tituloVitrineEditor = document.getElementById("daily-showcase-title")?.value.trim() || null;
        const resumo = document.getElementById("daily-summary").value.trim();
        const conteudo = document.getElementById("daily-content").value.trim();
        const imagemCapa = document.getElementById("daily-cover").value.trim();
        const fontes = coletarFontesCasoDiario();
        const statusPublicacao = document.getElementById("daily-publication-status").value;
        const dataHoraAgendadaLocal = document.getElementById("daily-scheduled-for")?.value || "";
        const dataHoraAgendadaISO = dataHoraAgendadaLocal ? new Date(dataHoraAgendadaLocal).toISOString() : null;

        if (statusPublicacao === "agendado") {
            if (!dataHoraAgendadaLocal || !dataHoraAgendadaISO) {
                throw new Error("Escolha a data e a hora da publicação.");
            }
            if (new Date(dataHoraAgendadaISO).getTime() <= Date.now()) {
                throw new Error("A data e a hora do agendamento precisam estar no futuro.");
            }
        }

        if (["publicado","agendado"].includes(statusPublicacao) && (existente?.status_publicacao !== statusPublicacao || (existente?.titulo_vitrine || null) !== tituloVitrineEditor) && !tituloVitrineValido(tituloVitrineEditor)) throw new Error("Informe o título de vitrine no formato Nome do caso: gancho factual (até 120 caracteres).");
        if (titulo.length < 3) throw new Error("Informe o título do caso.");
        if (resumo.length < 20) throw new Error("O resumo precisa ter pelo menos 20 caracteres.");
        if (conteudo.length < 50) throw new Error("O relato precisa ter pelo menos 50 caracteres.");
        if (!imagemCapa) throw new Error("Adicione a imagem de capa.");
        if (statusPublicacao === "publicado" && !fontes.some(fonte => fonte.titulo && fonte.url)) {
            throw new Error("Para publicar, adicione pelo menos uma fonte com nome e link.");
        }

        const agora = new Date().toISOString();
        const registro = {
            titulo_vitrine: tituloVitrineEditor,
            titulo,
            slug: existente?.slug || `${slugCasoDiario(titulo)}-${Date.now().toString(36)}`,
            categoria: document.getElementById("daily-category").value,
            local: document.getElementById("daily-location").value.trim() || null,
            data_caso: document.getElementById("daily-date").value.trim() || null,
            status_caso: document.getElementById("daily-case-status").value.trim() || "EM INVESTIGAÇÃO",
            status_publicacao: statusPublicacao,
            imagem_capa: imagemCapa,
            resumo,
            conteudo,
            cronologia: document.getElementById("daily-chronology").value.trim() || null,
            evidencias: normalizarEvidencias(document.getElementById("daily-evidence").value),
            hipoteses: normalizarEvidencias(document.getElementById("daily-theories").value),
            situacao_oficial: document.getElementById("daily-official-status").value.trim() || null,
            imagens: coletarImagensCasoDiario(),
            fontes,
            atualizado_em: undefined,
            updated_at: agora,
            publicado_em: statusPublicacao === "publicado" ? (existente?.publicado_em || agora) : null
        };
        delete registro.atualizado_em;

        const cliente = await obterClienteSupabase();
        const consulta = existente?.id
            ? cliente.from("casos_diarios").update(registro).eq("id", existente.id)
            : cliente.from("casos_diarios").insert([registro]);
        const { data: salvo, error } = await consulta.select().single();
        if (error) throw error;

        await salvarEstadoAgendamentoConteudo(
            "caso_diario",
            salvo?.id || existente?.id,
            statusPublicacao,
            dataHoraAgendadaISO,
            sessao
        );

        await concluirRascunhoAdmin();
        document.getElementById("admin-daily-case-modal").classList.remove("active");
        casosDiariosAdminCarregados = false;
        await carregarCasosDiariosAdmin();
        renderizarGerenciadorAdmin();
        alert(existente ? "Caso diário atualizado." : "Caso diário salvo.");
    } catch (erro) {
        console.error("Erro ao salvar caso diário.", erro);
        alert(erro?.message || "Não foi possível salvar o caso diário.");
    } finally {
        botao.disabled = false;
        botao.innerHTML = original;
    }
}

async function removerCasoDiario(id) {
    if (!confirm("Excluir este caso diário permanentemente?")) return;
    try {
        if (!await obterSessaoAdmin()) throw new Error("Sua sessão administrativa expirou.");
        const cliente = await obterClienteSupabase();
        const { error } = await cliente.from("casos_diarios").delete().eq("id", id);
        if (error) throw error;
        casosDiariosAdminCarregados = false;
        await carregarCasosDiariosAdmin();
        renderizarGerenciadorAdmin();
    } catch (erro) {
        console.error("Erro ao excluir caso diário.", erro);
        alert(erro?.message || "Não foi possível excluir o caso diário.");
    }
}

/* ==========================================================================
   GARIMPO SOMBRIO — VITRINE E ACERVO PÚBLICO
   ========================================================================== */

function criarPreviaCasoDiario(caso) {
    return `
        <a class="home-daily-card" href="${caso.__static_url || `garimpo.html?id=${encodeURIComponent(caso.id)}&entry=20261011`}">
            <img src="${escaparHTML(imagemVitrine(caso.imagem_capa))}" alt="" loading="lazy" decoding="async" width="92" height="104" onerror="this.onerror=null;this.src='imagem-compartilhamento.jpg';">
            <div>
                ${window.ArquivoTracking?.badge(caso)||""}
                <small>${escaparHTML(caso.categoria || "GARIMPO SOMBRIO")}</small>
                <strong>${escaparHTML(tituloVitrine("casos_diarios", caso) || "Registro sem título")}</strong>
                <p>${escaparHTML(caso.resumo || "Abrir registro do arquivo.")}</p>
            </div>
        </a>`;
}

async function carregarGarimpoPublico() {
    if (document.body.matches(".archive-page,.forensic-page,.forum-page,.suggestion-page")) return;
    const feed = document.getElementById("home-daily-feed");
    const grade = document.getElementById("daily-archive-grid");
    const detalhe = document.getElementById("daily-case-detail");
    if (!feed && !grade && !detalhe) return;

    const id = detalhe ? new URLSearchParams(location.search).get("id") : null;

    try {
        const cliente = await obterClienteSupabase();
        let consulta = cliente
            .from("casos_diarios")
            // A vitrine usa somente metadados; o texto integral e anexos são buscados apenas na leitura.
            .select(id ? "*" : "id,titulo,titulo_vitrine,resumo,imagem_capa,categoria,local,data_caso,status_caso,acompanhamento_status,publicado_em,created_at")
            .eq("status_publicacao", "publicado");

        if (id) {
            consulta = consulta.eq("id", id).limit(1);
        } else {
            consulta = consulta.order("publicado_em", { ascending: false });
        }

        const { data, error } = await consulta;
        if (error) throw error;

        // Garimpo é exclusivo de casos editoriais, não de artigos de Perícia Forense.
        // Preserva a classificação original e evita exibir registros técnicos nesta coleção.
        const categoriaEhPericia = valor => {
            const categoria = String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
            return categoria === "PERICIA" || categoria.startsWith("PERICIA ");
        };
        const categoriaEhEspecial = valor => String(valor || "").trim().toUpperCase().startsWith("ESPECIAL ");
        const casos = (Array.isArray(data) ? data : []).filter(item => (!window.ArquivoListagens || window.ArquivoListagens.published(item)) && !categoriaEhPericia(item.categoria) && (Boolean(id) || !categoriaEhEspecial(item.categoria)));
        // Rota própria: somente arquivos do Halloween, respeitando a estreia às 20h de Brasília.
        if (id && location.pathname.includes("/7-noites-de-horror-real/arquivo/")) {
            const casoAlvo=casos.find(item=>String(item.id)===String(id));
            if(casoAlvo) {
                const resCalendario=await fetch("/data/especiais.json",{cache:"no-store"});
                if(!resCalendario.ok)throw Error("Calendário do especial indisponível");
                const manifesto=await resCalendario.json();
                const campanha=(manifesto.campaigns||[]).find(e=>e.id==="halloween-2026");
                const normalizar=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
                const dias=(campanha?.days||[]).filter(d=>String(d.caseId||"")===String(id)||(!d.caseId&&(normalizar(casoAlvo.titulo)===normalizar(d.title)||normalizar(casoAlvo.titulo).startsWith(normalizar(d.title)+" "))));
                const partes=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23",minute:"2-digit"}).formatToParts(new Date());
                const pegar=k=>partes.find(x=>x.type===k)?.value||"";
                const agora=pegar("year")+"-"+pegar("month")+"-"+pegar("day");
                const minutos=Number(pegar("hour"))*60+Number(pegar("minute"));
                if(dias.length!==1||!(String(casoAlvo.categoria||"").toUpperCase().startsWith("ESPECIAL ")||Number(id)===53)||(agora<dias[0].date)||(agora===dias[0].date&&minutos<1200))casos.length=0;
            }
        }

        if (feed) {
            feed.innerHTML = casos.length
                ? casos.slice(0, 6).map(criarPreviaCasoDiario).join("")
                : '<p class="home-preview-loading">O primeiro registro será arquivado em breve.</p>';
        }

        if (grade && !id) {
            grade.innerHTML = casos.length
                ? casos.map(criarPreviaCasoDiario).join("")
                : '<p class="home-preview-loading">Nenhum caso curto publicado.</p>';
            instalarFiltrosAcompanhamentoGarimpo(grade, casos);
        }

        if (detalhe) {
            const caso = casos.find(item => String(item.id) === String(id));
            if (id && !caso) {
                detalhe.hidden = false;
                detalhe.innerHTML = '<p class="home-preview-loading">Arquivo não encontrado ou ainda não publicado.</p>';
                document.getElementById("daily-archive-list")?.setAttribute("hidden", "");
                document.body.classList.add("garimpo-detail-mode");
                return;
            }

            detalhe.hidden = !caso;
            document.getElementById("daily-archive-list")?.toggleAttribute("hidden", Boolean(caso));
            document.body.classList.toggle("garimpo-detail-mode", Boolean(caso));
            if (caso) {
                renderizarDetalheCasoDiario(detalhe, caso);
                carregarRelacionadosGarimpo(cliente,detalhe,caso);
            }
        }
    } catch (erro) {
        console.error("Não foi possível abrir o Garimpo Sombrio.", erro);
        const mensagem = id
            ? "Não foi possível carregar este arquivo agora. Tente novamente mais tarde."
            : "Registros temporariamente indisponíveis.";
        const initial = window.ArquivoListagens?.has("casos_diarios");
        const saved = window.ArquivoListagens?.read("casos_diarios") || [];
        if (feed && !initial) feed.innerHTML = '<p class="home-preview-loading">Registros temporariamente indisponíveis.</p>';
        if (grade && !id) {
            if (initial) instalarFiltrosAcompanhamentoGarimpo(grade, saved);
            else grade.innerHTML = '<p class="home-preview-loading">Registros temporariamente indisponíveis.</p>';
        }
        if (detalhe && id) {
            detalhe.hidden = false;
            detalhe.innerHTML = '<p class="home-preview-loading">' + mensagem + '</p>';
            document.getElementById("daily-archive-list")?.setAttribute("hidden", "");
            document.body.classList.add("garimpo-detail-mode");
        }
    }
}

async function carregarRelacionadosGarimpo(cliente,detalhe,caso) {
    if(!caso?.categoria || !window.ArquivoLeiturasRelacionadas)return;
    try {
        const {data,error}=await cliente.from("casos_diarios")
          .select("id,titulo,categoria,status_publicacao")
          .eq("status_publicacao","publicado")
          .eq("categoria",caso.categoria)
          .neq("id",caso.id)
          .order("publicado_em",{ascending:false})
          .limit(3);
        if(error)throw error;
        window.ArquivoLeiturasRelacionadas.render(detalhe,data,{
          currentId:caso.id,route:"garimpo.html",archive:"garimpo.html",
          heading:"Outros registros desta categoria",
          note:"Registros organizados pela mesma categoria editorial. Não há vínculo factual presumido entre os casos."
        });
    } catch(error) {console.warn("Sugestões do Garimpo indisponíveis.",error);}
}

function normalizarItensGarimpo(valor) {
    if (Array.isArray(valor)) return valor.filter(Boolean);
    if (!valor) return [];
    return String(valor).split(/\n\s*\n/).map(item => item.trim()).filter(Boolean);
}

function textoItemGarimpo(item) {
    if (typeof item === "string") return item;
    if (!item || typeof item !== "object") return "";
    return item.detalhes || item.descricao || item.texto || item.resumo || item.conteudo || "";
}

function tituloItemGarimpo(item, indice) {
    if (item && typeof item === "object") return item.titulo || item.nome || item.label || `Registro ${indice + 1}`;
    return `Registro ${indice + 1}`;
}

function renderizarSecaoDocumentalGarimpo(classe, rotulo, titulo, itens) {
    const lista = normalizarItensGarimpo(itens);
    if (!lista.length) return "";
    return `
        <section class="daily-reader-documental ${classe}">
            <div class="daily-reader-section-head">
                <small>${escaparHTML(rotulo)}</small>
                <h2>${escaparHTML(titulo)}</h2>
            </div>
            ${classe === "daily-reader-hypotheses" ? '<p class="case-theories-note">Hipóteses, linhas de investigação e versões públicas têm pesos diferentes. Uma suspeita não comprova autoria.</p>' : ""}
            <div class="daily-reader-documental-list">
                ${lista.map((item, indice) => `
                    <article>
                        <span>${String(indice + 1).padStart(2, "0")}</span>
                        <div>
                            ${(() => {
                                const texto = textoItemGarimpo(item) || (typeof item === "string" ? item : "");
                                const tituloExplicito = typeof item === "object" && (item.titulo || item.nome || item.label)
                                    ? tituloItemGarimpo(item, indice) : "";
                                // Itens legados usam "Título: explicação"; separamos apenas
                                // nas seções de evidências e hipóteses, sem alterar os dados.
                                const separar = classe === "daily-reader-evidence" || classe === "daily-reader-hypotheses";
                                const partes = !tituloExplicito && separar && typeof item === "string"
                                    ? texto.match(/^([^:\n]{3,85}):\s+([\s\S]+)$/) : null;
                                const cabecalho = tituloExplicito || (partes ? partes[1] : "");
                                const corpo = partes ? partes[2] : texto;
                                const teoria = classe === "daily-reader-hypotheses" && item && typeof item === "object";
                                const status = teoria && item.classificacao ? String(item.classificacao) : "";
                                const referencia = teoria ? urlImagemDocumentalGarimpo(item.url || item.link || item.link_fonte) : "";
                                return `${status ? `<small>${escaparHTML(status)}</small>` : ""}${cabecalho ? `<h3>${escaparHTML(cabecalho)}</h3>` : ""}
                                    <p>${escaparHTML(corpo).replace(/\n/g, "<br>")}</p>${referencia ? `<a href="${escaparHTML(referencia)}" target="_blank" rel="noopener noreferrer">Consultar referência</a>` : ""}`;
                            })()}
                        </div>
                    </article>`).join("")}
            </div>
        </section>`;
}

function renderizarCronologiaGarimpo(valor) {
    const itens = normalizarItensGarimpo(valor);
    if (!itens.length) return "";
    return `
        <section class="daily-reader-documental daily-reader-timeline">
            <div class="daily-reader-section-head">
                <small>LINHA DO TEMPO</small>
                <h2>Cronologia</h2>
            </div>
            <ol>
                ${itens.map(item => {
                    const objeto = item && typeof item === "object" ? item : null;
                    const data = objeto?.data || objeto?.ano || objeto?.periodo || "";
                    const texto = objeto ? textoItemGarimpo(objeto) || objeto.titulo || "" : item;
                    return `<li>${data ? `<time>${escaparHTML(data)}</time>` : ""}<p>${escaparHTML(texto).replace(/\n/g, "<br>")}</p></li>`;
                }).join("")}
            </ol>
        </section>`;
}

function renderizarSituacaoGarimpo(valor, status) {
    const texto = String(valor || "").trim();
    if (!texto) return "";
    return `
        <section class="daily-reader-official">
            <small>SITUAÇÃO DO ARQUIVO</small>
            <h2>${escaparHTML(status || "Situação atual")}</h2>
            <p>${escaparHTML(texto).replace(/\n/g, "<br>")}</p>
        </section>`;
}


function urlImagemDocumentalGarimpo(valor) {
    try {
        const url = new URL(String(valor || "").trim(), document.baseURI);
        return ["https:", "http:"].includes(url.protocol) && String(valor || "").trim() ? url.href : "";
    } catch (_) { return ""; }
}

function htmlImagemDocumentalGarimpo(imagem) {
    const url = urlImagemDocumentalGarimpo(imagem.url);
    if (!url) return "";
    const img = '<img src="' + escaparHTML(url) + '" alt="' + escaparHTML(imagem.legenda || "Imagem documental") + '" loading="lazy" referrerpolicy="no-referrer" style="display:block;max-width:100%;max-height:650px;width:auto;height:auto;margin:0 auto">';
    const visual = imagem.sensivel === true
        ? '<details class="daily-sensitive-image"><summary style="cursor:pointer;padding:1rem;border:1px solid currentColor">Conteúdo sensível. Clique para visualizar a imagem.</summary>' + img + '</details>'
        : img;
    const link = urlImagemDocumentalGarimpo(imagem.link);
    const contexto = urlImagemDocumentalGarimpo(imagem.link_contexto);
    const origem = imagem.fonte || "Consultar origem";
    return '<figure class="daily-inline-image" style="margin:2rem 0">' + visual +
        '<figcaption style="font-size:.85rem;line-height:1.6;margin-top:.8rem">' +
        '<div>' + escaparHTML(imagem.legenda || "") + '</div>' +
        (imagem.descricao ? '<div>' + escaparHTML(imagem.descricao) + '</div>' : '') +
        (imagem.credito ? '<div>Crédito: ' + escaparHTML(imagem.credito) + '</div>' : '') +
        (link ? '<div>Fonte: <a href="' + escaparHTML(link) + '" target="_blank" rel="noopener noreferrer">' + escaparHTML(origem) + '</a></div>' : imagem.fonte ? '<div>Fonte: ' + escaparHTML(origem) + '</div>' : '') +
        (contexto ? '<div><a href="' + escaparHTML(contexto) + '" target="_blank" rel="noopener noreferrer">Consultar documentação do contexto</a></div>' : '') +
        '</figcaption></figure>';
}

function inserirImagensDocumentaisGarimpo(container, imagens) {
    const texto = container.querySelector(".daily-reader-text");
    const galeria = container.querySelector("[data-daily-gallery]");
    if (!texto || !galeria) return;
    const trechos = Array.from(texto.children);
    const ultimas = new Map();
    imagens.forEach(imagem => {
        const html = htmlImagemDocumentalGarimpo(imagem);
        if (!html) return;
        const secao = String(imagem.secao || "").trim();
        const inicio = secao ? trechos.findIndex(el => el.textContent.trim() === secao) : -1;
        if (inicio >= 0) {
            let fim = inicio;
            for (let i = inicio + 1; i < trechos.length; i++) {
                const valor = trechos[i].textContent.trim();
                const cabecalho = /^H[2-4]$/.test(trechos[i].tagName) ||
                    (valor.length < 150 && /[A-ZÀ-Ý]/.test(valor) && valor === valor.toLocaleUpperCase("pt-BR"));
                if (cabecalho) break;
                fim = i;
            }
            const alvo = ultimas.get(trechos[fim]) || trechos[fim];
            alvo.insertAdjacentHTML("afterend", html);
            ultimas.set(trechos[fim], alvo.nextElementSibling);
        } else {
            galeria.insertAdjacentHTML("beforeend", html);
            galeria.hidden = false;
        }
    });
}

async function renderizarDetalheCasoDiario(container, caso) {
    const fontes = Array.isArray(caso.fontes) ? caso.fontes : [];
    const imagens = Array.isArray(caso.imagens) ? caso.imagens : [];
    container.innerHTML = `
        <a class="archive-back" href="garimpo.html"><i class="fa-solid fa-arrow-left"></i> Voltar ao Garimpo</a>
        <article class="daily-reader">
            <header>
                <small>${escaparHTML(caso.categoria || "GARIMPO SOMBRIO")}</small>
                <h1>${escaparHTML(caso.titulo || "Registro")}</h1>
                <p>${escaparHTML([caso.local, caso.data_caso, caso.status_caso].filter(Boolean).join(" · "))}</p>
            </header>
            ${caso.imagem_capa ? `<img class="daily-reader-cover" src="${escaparHTML(caso.imagem_capa)}" alt="${escaparHTML(caso.titulo || "Imagem de capa do registro")}" loading="eager">` : ""}
            <p class="daily-reader-lead">${escaparHTML(caso.resumo || "")}</p>
            <div class="daily-reader-text">${renderizarTextoEditorialComTitulos(caso.conteudo || "")}</div>
            ${renderizarSecaoDocumentalGarimpo("daily-reader-hypotheses", "LEITURAS DO CASO", "Teorias do caso", caso.hipoteses)}
            ${renderizarCronologiaGarimpo(caso.cronologia)}
            ${renderizarSecaoDocumentalGarimpo("daily-reader-evidence", "VESTÍGIOS E ELEMENTOS", "Evidências", caso.evidencias)}
            ${renderizarSituacaoGarimpo(caso.situacao_oficial, caso.status_caso)}
            <section class="daily-reader-gallery" data-daily-gallery hidden><div class="daily-reader-section-head"><small>ANEXOS VISUAIS</small><h2>Imagens do arquivo</h2></div></section>
            ${fontes.length ? `<section class="daily-reader-sources"><div class="daily-reader-section-head"><small>REFERÊNCIAS</small><h2>Fontes</h2></div>${fontes.map(fonte => `<a href="${escaparHTML(fonte.url || "#")}" target="_blank" rel="noopener noreferrer">${escaparHTML(fonte.titulo || fonte.url || "Fonte")}</a>`).join("")}</section>` : ""}
        </article>`;
    inserirImagensDocumentaisGarimpo(container, imagens);
    window.ArquivoSEO?.aplicar({
        id: caso.id,
        titulo: caso.titulo,
        descricao: caso.resumo,
        imagem: caso.imagem_capa,
        caminho: "garimpo.html",
        secao: "Garimpo Sombrio",
        publicadoEm: caso.publicado_em,
        modificadoEm: caso.updated_at,
        createdAt: caso.created_at
    });
    await window.ArquivoTracking?.mount({client:await obterClienteSupabase(),type:"garimpo",record:caso,headerRoot:container.querySelector(".daily-reader header"),bodyRoot:container.querySelector(".daily-reader")});
}

/* RASCUNHOS AUTOMÁTICOS — ADMINISTRAÇÃO */
const RASCUNHO_ADMIN_ESPERA=800;
let rascunhoAdmin=null,timerRascunhoAdmin=null;
function chaveRascunhoAdmin(tipo,id){return tipo+":"+(id==null||id===""?"novo":id);}
function tituloRascunhoAdmin(tipo){
 const ids={dossie:"admin-title",caso_diario:"daily-title",pericia:"admin-forensic-title",livro:"admin-book-title"};
 return document.getElementById(ids[tipo])?.value?.trim()||"Rascunho sem título";
}
function camposRascunhoAdmin(form){
 const usados={};
 return [...form.querySelectorAll("input,textarea,select")]
 .filter(c=>!["file","submit","button"].includes(c.type)).map(c=>{
  const base=c.id?"#"+c.id:c.name?'[name="'+c.name+'"]':"."+[...c.classList].join(".");
  const indice=usados[base]||0;usados[base]=indice+1;
  return{base,indice,valor:c.value,marcado:c.checked};
 });
}
function aplicarCamposRascunhoAdmin(form,campos){
 (Array.isArray(campos)?campos:[]).forEach(item=>{
  let lista=[];try{lista=[...form.querySelectorAll(item.base)];}catch(_){return;}
  const c=lista[item.indice||0];if(!c)return;
  if(c.type==="checkbox"||c.type==="radio")c.checked=Boolean(item.marcado);
  else c.value=item.valor??"";
 });
}
function extrasRascunhoAdmin(tipo){
 if(tipo==="dossie")return{blocos:coletarBlocosConteudoAdmin(),documentos:coletarDocumentosAdmin()};
 if(tipo==="livro")return{links:coletarLinksAfiliadosAdmin()};
 if(tipo==="caso_diario")return{imagens:coletarImagensCasoDiario(),fontes:coletarFontesCasoDiario()};
 return{};
}
function clonarSemEventosAdmin(seletor){
 const el=document.querySelector(seletor);if(!el)return null;
 const novo=el.cloneNode(true);el.replaceWith(novo);return novo;
}
function aplicarExtrasRascunhoAdmin(tipo,extras){
 if(!extras)return;
 if(tipo==="dossie"){
  const editor=document.getElementById("admin-content-blocks");
  if(editor&&Array.isArray(extras.blocos)){
   editor.replaceChildren();
   document.querySelectorAll("[data-add-content-block]").forEach(b=>{const n=b.cloneNode(true);b.replaceWith(n);});
   inicializarEditorConteudoAdmin({conteudo_blocos:extras.blocos});
  }
  if(Array.isArray(extras.documentos)){
   clonarSemEventosAdmin("#admin-document-file");clonarSemEventosAdmin("#admin-document-upload-button");
   inicializarDocumentosCaso({documentos:extras.documentos});
  }
 }
 if(tipo==="livro"&&Array.isArray(extras.links)){
  const lista=document.getElementById("admin-affiliate-links");
  const botao=clonarSemEventosAdmin("#admin-add-affiliate-link");
  if(lista){lista.replaceChildren();(extras.links.length?extras.links:[{}]).forEach(l=>adicionarLinhaAfiliado(lista,l));}
  botao?.addEventListener("click",()=>adicionarLinhaAfiliado(lista));
 }
 if(tipo==="caso_diario"){
  const imagens=document.getElementById("daily-images-list"),fontes=document.getElementById("daily-sources-list");
  if(imagens&&Array.isArray(extras.imagens)){imagens.replaceChildren();extras.imagens.forEach(i=>imagens.appendChild(criarLinhaImagemCasoDiario(i)));}
  if(fontes&&Array.isArray(extras.fontes)){fontes.replaceChildren();(extras.fontes.length?extras.fontes:[{}]).forEach(f=>fontes.appendChild(criarLinhaFonteCasoDiario(f)));}
  const caixaFontes=document.getElementById("daily-sources-text");
  if(caixaFontes&&Array.isArray(extras.fontes)&&!caixaFontes.value.trim()){
   caixaFontes.value=formatarFontesCasoDiario(extras.fontes);
  }
 }
}
function statusRascunhoAdmin(texto,falha=false){
 const el=rascunhoAdmin?.form?.querySelector("[data-draft-status]");if(!el)return;
 el.textContent=texto;el.style.color=falha?"#d88":"";
}
async function gravarRascunhoAdmin(manual=false){
 const atual=rascunhoAdmin;
 if(!atual||atual.restaurando||atual.finalizado||atual.salvando||!atual.form.isConnected)return false;
 clearTimeout(timerRascunhoAdmin);atual.salvando=true;
 try{
  const sessao=await obterSessaoAdmin();if(!sessao?.user)throw new Error("Sua sessão administrativa expirou.");
  const cliente=await obterClienteSupabase();
  const payload={versao:2,salvo_em:new Date().toISOString(),campos:camposRascunhoAdmin(atual.form),extras:extrasRascunhoAdmin(atual.tipo)};
  const{error}=await cliente.from("admin_drafts").upsert({
   user_id:sessao.user.id,draft_key:atual.chave,content_type:atual.tipo,
   record_id:atual.id==null?null:String(atual.id),title:tituloRascunhoAdmin(atual.tipo),
   payload,updated_at:new Date().toISOString()
  },{onConflict:"user_id,draft_key"});
  if(error)throw error;
  statusRascunhoAdmin(manual?"Rascunho salvo.":"Rascunho salvo automaticamente.");
  return true;
 }catch(erro){
  console.error("Falha ao salvar rascunho.",erro);statusRascunhoAdmin("Falha ao salvar o rascunho.",true);
  if(manual)alert(erro?.message||"Não foi possível salvar o rascunho.");
  return false;
 }finally{if(rascunhoAdmin===atual)atual.salvando=false;}
}
function agendarRascunhoAdmin(){
 if(!rascunhoAdmin||rascunhoAdmin.restaurando||rascunhoAdmin.finalizado)return;
 statusRascunhoAdmin("Salvamento automático pendente...");clearTimeout(timerRascunhoAdmin);
 timerRascunhoAdmin=setTimeout(()=>gravarRascunhoAdmin(false),RASCUNHO_ADMIN_ESPERA);
}
async function apagarRascunhoAdmin(descartar=false){
 const atual=rascunhoAdmin;if(!atual)return true;
 if(descartar&&!confirm("Descartar este rascunho? O conteúdo não publicado será perdido."))return false;
 clearTimeout(timerRascunhoAdmin);atual.finalizado=true;
 try{
  const sessao=await obterSessaoAdmin();if(!sessao?.user)throw new Error("Sua sessão administrativa expirou.");
  const cliente=await obterClienteSupabase();
  const{error}=await cliente.from("admin_drafts").delete().eq("user_id",sessao.user.id).eq("draft_key",atual.chave);
  if(error)throw error;
  if(descartar){atual.modal.classList.remove("active");rascunhoAdmin=null;}return true;
 }catch(erro){
  atual.finalizado=false;console.error("Falha ao apagar rascunho.",erro);
  if(descartar)alert(erro?.message||"Não foi possível descartar o rascunho.");return false;
 }
}
async function concluirRascunhoAdmin(){await apagarRascunhoAdmin(false);}
async function recuperarRascunhoAdmin(){
 const atual=rascunhoAdmin;
 try{
  const sessao=await obterSessaoAdmin();if(!sessao?.user)return;
  const cliente=await obterClienteSupabase();
  const{data,error}=await cliente.from("admin_drafts").select("payload,updated_at")
   .eq("user_id",sessao.user.id).eq("draft_key",atual.chave).maybeSingle();
  if(error)throw error;if(!data?.payload||rascunhoAdmin!==atual)return;
  aplicarCamposRascunhoAdmin(atual.form,data.payload.campos);aplicarExtrasRascunhoAdmin(atual.tipo,data.payload.extras);
  [["admin-image","#admin-image-preview"],["admin-book-cover","#admin-book-cover-preview"],["daily-cover","#daily-cover-preview"]].forEach(([id,seletor])=>{
   const valor=document.getElementById(id)?.value;if(valor)atualizarPreviewImagemAdmin(valor,seletor);
  });
  statusRascunhoAdmin("Rascunho recuperado de "+new Date(data.updated_at).toLocaleString("pt-BR")+".");
 }catch(erro){console.error("Falha ao recuperar rascunho.",erro);statusRascunhoAdmin("Não foi possível recuperar o rascunho.",true);}
 finally{if(rascunhoAdmin===atual)atual.restaurando=false;}
}
function prepararRascunhoAdmin(tipo,id,form,modal,fechar){
 if(!form||!modal)return;
 const submit=form.querySelector('button[type="submit"]'),acoes=document.createElement("div");
 acoes.className="admin-draft-actions";acoes.style.cssText="display:flex;flex-wrap:wrap;gap:10px;align-items:center";
 acoes.innerHTML='<button type="button" class="admin-secondary-button" data-save-draft><i class="fa-regular fa-floppy-disk"></i> Salvar rascunho</button><button type="button" class="admin-secondary-button" data-discard-draft><i class="fa-regular fa-trash-can"></i> Descartar</button><small data-draft-status aria-live="polite"></small>';
 submit?.before(acoes);
 rascunhoAdmin={tipo,id,chave:chaveRascunhoAdmin(tipo,id),form,modal,restaurando:true,finalizado:false,salvando:false};
 form.addEventListener("input",agendarRascunhoAdmin);form.addEventListener("change",agendarRascunhoAdmin);
 form.addEventListener("click",e=>{
  if(e.target.closest("[data-add-content-block],.admin-block-remove,.admin-document-remove,#admin-add-affiliate-link,.admin-affiliate-remove,#daily-add-image,.daily-remove-row"))setTimeout(agendarRascunhoAdmin,0);
 });
 acoes.querySelector("[data-save-draft]").addEventListener("click",async()=>{
  const salvo=await gravarRascunhoAdmin(true);
  if(salvo&&rascunhoAdmin===rascunhoAdmin){
   modal.classList.remove("active");
   rascunhoAdmin=null;
  }
 });
 acoes.querySelector("[data-discard-draft]").addEventListener("click",()=>apagarRascunhoAdmin(true));
 fechar?.addEventListener("click",async e=>{
  e.preventDefault();e.stopImmediatePropagation();await gravarRascunhoAdmin(false);
  modal.classList.remove("active");rascunhoAdmin=null;
 },true);
 recuperarRascunhoAdmin();
}
const abrirFormularioAdminSemRascunho=abrirFormularioAdmin;
abrirFormularioAdmin=function(tipo,dados=null){
 abrirFormularioAdminSemRascunho(tipo,dados);
 const modal=document.getElementById("admin-form-modal");
 prepararRascunhoAdmin(tipo==="caso"?"dossie":tipo==="pericia"?"pericia":"livro",dados?.id??null,
  document.getElementById("admin-content-form"),modal,document.getElementById("admin-form-close"));
};
const abrirFormularioCasoDiarioSemRascunho=abrirFormularioCasoDiario;
abrirFormularioCasoDiario=function(dados=null){
 abrirFormularioCasoDiarioSemRascunho(dados);
 const modal=document.getElementById("admin-daily-case-modal");
 prepararRascunhoAdmin("caso_diario",dados?.id??null,document.getElementById("daily-case-form"),modal,document.getElementById("daily-form-close"));
};
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")gravarRascunhoAdmin(false);});
window.addEventListener("pagehide",()=>gravarRascunhoAdmin(false));

/* GARIMPO SOMBRIO — STORY 24H */
let garimpoStoriesAtivos = [];
let garimpoStoryIndice = 0;
let garimpoStoryTimer = null;

function storyGarimpoVisto(id) {
    try { return localStorage.getItem("garimpo-story-visto:" + id) === "1"; } catch (_) { return false; }
}
function marcarStoryGarimpoVisto(id) {
    try { localStorage.setItem("garimpo-story-visto:" + id, "1"); } catch (_) {}
}
function fecharStoryGarimpo() {
    clearTimeout(garimpoStoryTimer);
    document.getElementById("garimpo-story-viewer")?.remove();
    document.body.classList.remove("garimpo-story-open");
}
function abrirStoryGarimpo(indice = 0) {
    if (!garimpoStoriesAtivos.length) return;
    clearTimeout(garimpoStoryTimer);
    garimpoStoryIndice = (indice + garimpoStoriesAtivos.length) % garimpoStoriesAtivos.length;
    const story = garimpoStoriesAtivos[garimpoStoryIndice];
    marcarStoryGarimpoVisto(story.id);
    document.getElementById("garimpo-story-viewer")?.remove();
    const viewer = document.createElement("div");
    viewer.id = "garimpo-story-viewer";
    viewer.className = "garimpo-story-viewer";
    viewer.setAttribute("role", "dialog");
    viewer.setAttribute("aria-modal", "true");
    viewer.innerHTML = `
      <div class="garimpo-story-frame">
        <div class="garimpo-story-progress">${garimpoStoriesAtivos.map((_,i)=>`<span class="${i < garimpoStoryIndice ? "done" : i === garimpoStoryIndice ? "active" : ""}"><i></i></span>`).join("")}</div>
        <div class="garimpo-story-head"><div><strong>GARIMPO SOMBRIO</strong><small>24H · ARQUIVO SOMBRIO</small></div><button type="button" data-story-close aria-label="Fechar">&times;</button></div>
        <img class="garimpo-story-image" src="${escaparHTML(story.story_imagem || story.imagem_capa || "")}" alt="">
        <div class="garimpo-story-shade"></div>
        <div class="garimpo-story-copy"><small>${escaparHTML(story.categoria || "GARIMPO SOMBRIO")}</small><h2>${escaparHTML(story.story_titulo || story.titulo || "")}</h2><p>${escaparHTML(story.story_texto || story.resumo || "")}</p><a href="garimpo.html?id=${encodeURIComponent(story.id)}">${escaparHTML(story.story_cta || "Abrir arquivo")}</a></div>
        <button class="garimpo-story-nav prev" type="button" data-story-prev aria-label="Story anterior"></button>
        <button class="garimpo-story-nav next" type="button" data-story-next aria-label="Próximo Story"></button>
      </div>`;
    document.body.appendChild(viewer);
    document.body.classList.add("garimpo-story-open");
    viewer.querySelector("[data-story-close]").addEventListener("click", fecharStoryGarimpo);
    viewer.querySelector("[data-story-prev]").addEventListener("click", ()=>abrirStoryGarimpo(garimpoStoryIndice - 1));
    viewer.querySelector("[data-story-next]").addEventListener("click", ()=>garimpoStoryIndice + 1 < garimpoStoriesAtivos.length ? abrirStoryGarimpo(garimpoStoryIndice + 1) : fecharStoryGarimpo());
    garimpoStoryTimer = setTimeout(()=>garimpoStoryIndice + 1 < garimpoStoriesAtivos.length ? abrirStoryGarimpo(garimpoStoryIndice + 1) : fecharStoryGarimpo(), 7000);
}
async function carregarStoriesGarimpo() {
    const host = document.getElementById("garimpo-story-slot");
    if (!host) return;
    const barra = host.closest("[data-garimpo-stories-bar]");
    try {
        const cliente = await obterClienteSupabase();
        const agora = new Date().toISOString();
        const { data, error } = await cliente.from("casos_diarios").select("id,titulo,categoria,imagem_capa,resumo,story_imagem,story_titulo,story_texto,story_cta,story_publicado_em,story_expira_em").eq("status_publicacao","publicado").eq("story_ativo",true).gt("story_expira_em",agora).order("story_publicado_em",{ascending:true});
        if (error) throw error;
        garimpoStoriesAtivos = Array.isArray(data) ? data : [];
        if (!garimpoStoriesAtivos.length) {
            host.hidden = true;
            if (barra) barra.hidden = true;
            return;
        }
        host.hidden = false;
        if (barra) barra.hidden = false;
        host.innerHTML = garimpoStoriesAtivos.map((story, indice) => {
            const visto = storyGarimpoVisto(story.id);
            const imagem = story.story_imagem || story.imagem_capa || "";
            const titulo = story.story_titulo || story.titulo || "Caso do dia";
            return `
                <button type="button"
                    class="garimpo-story-bubble ${visto ? "seen" : "unseen"}"
                    data-story-index="${indice}"
                    aria-label="Abrir story: ${escaparHTML(titulo)}">
                    <span>
                        <img src="${escaparHTML(imagem)}" alt="" loading="lazy">
                    </span>
                    <strong>${escaparHTML(titulo)}</strong>
                    <small>24h</small>
                </button>`;
        }).join("");
        host.querySelectorAll("[data-story-index]").forEach(botao => {
            botao.addEventListener("click", () => abrirStoryGarimpo(Number(botao.dataset.storyIndex) || 0));
        });
    } catch (erro) {
        console.error("Não foi possível carregar o Story do Garimpo.", erro);
        host.hidden = true;
        if (barra) barra.hidden = true;
    }
}
document.addEventListener("DOMContentLoaded", carregarStoriesGarimpo);

document.addEventListener("DOMContentLoaded", carregarGarimpoPublico);

// Aceita links públicos de vídeo de qualquer plataforma no editor administrativo.
function validarUrlVideoAdmin(url) {
    const valor = String(url || "").trim();

    if (!valor || /<\/?(?:iframe|video|script)\b/i.test(valor)) {
        return false;
    }

    try {
        const endereco = new URL(valor);

        return ["http:", "https:"]
            .includes(endereco.protocol);

    } catch (erro) {
        return false;
    }
}


/* ==========================================================================
   HOME — PAINEL EDITORIAL VIVO
   ========================================================================== */
async function carregarPainelEditorialHome() {
    const painel = document.getElementById("hero-editorial-dossie");
    if (!painel) return;

    try {
        const cliente = await obterClienteSupabase();

        const [configResp, garimpoResp, periciaResp] = await Promise.all([
            cliente.from("home_featured_public")
                .select("dossier_id,selected_at")
                .eq("id", 1)
                .maybeSingle(),
            cliente.from("casos_diarios")
                .select("id,titulo,titulo_vitrine,categoria,imagem_capa,publicado_em,status_publicacao,acompanhamento_status")
                .eq("status_publicacao", "publicado")
                .order("publicado_em", { ascending: false })
                .limit(1)
                .maybeSingle(),
            cliente.from("pericias")
                .select("id,titulo,categoria,imagem,publicado_em,status_publicacao")
                .eq("status_publicacao", "publicado")
                .order("publicado_em", { ascending: false })
                .limit(1)
                .maybeSingle()
        ]);

        const config = configResp.data;
        const selectedAt = config?.selected_at ? new Date(config.selected_at) : null;
        const manualActive = Boolean(
            config?.dossier_id &&
            selectedAt &&
            Date.now() - selectedAt.getTime() < 48 * 60 * 60 * 1000
        );

        let dossieResp;
        if (manualActive) {
            dossieResp = await cliente.from("Casos")
                .select("id,titulo,titulo_vitrine,categoria,imagem,local,ano,status_publicacao,published_at,updated_at,acompanhamento_status")
                .eq("id", config.dossier_id)
                .eq("status_publicacao", "publicado")
                .maybeSingle();
        }

        if (!dossieResp?.data) {
            dossieResp = await cliente.from("Casos")
                .select("id,titulo,titulo_vitrine,categoria,imagem,local,ano,status_publicacao,published_at,updated_at,acompanhamento_status")
                .eq("status_publicacao", "publicado")
                .order("published_at", { ascending: false, nullsFirst: false })
                .limit(1)
                .maybeSingle();
        }

        const dossie = dossieResp.data;
        if (dossie) {
            painel.href = "caso.html?id=" + encodeURIComponent(dossie.id);
            const img = document.getElementById("hero-editorial-dossie-image");
            if (img && dossie.imagem) img.src = imagemVitrine(dossie.imagem);
            const titulo = document.getElementById("hero-editorial-dossie-title");
            if (titulo) titulo.textContent = tituloVitrine("Casos", dossie) || "Abrir dossiê";
            const meta = document.getElementById("hero-editorial-dossie-meta");
            if (meta) meta.textContent = [dossie.acompanhamento_status==="ativo"?"EM ACOMPANHAMENTO":"",dossie.categoria || "Dossiê", dossie.local || "", dossie.ano || ""].filter(Boolean).join(" · ");
        }

        const garimpo = garimpoResp.data;
        if (garimpo) {
            const link = document.getElementById("hero-editorial-garimpo");
            if (link) {link.href = "garimpo.html?id=" + encodeURIComponent(garimpo.id);if(garimpo.acompanhamento_status==="ativo")link.insertAdjacentHTML("beforeend",window.ArquivoTracking.badge(garimpo));}
            const titulo = document.getElementById("hero-editorial-garimpo-title");
            if (titulo) titulo.textContent = tituloVitrine("casos_diarios", garimpo) || "Abrir registro diário";
        }

        const pericia = periciaResp.data;
        if (pericia) {
            const link = document.getElementById("hero-editorial-pericia");
            if (link) link.href = "pericia.html?id=" + encodeURIComponent(pericia.id) + "#forense";
            const titulo = document.getElementById("hero-editorial-pericia-title");
            if (titulo) titulo.textContent = pericia.titulo || "Ciência aplicada à investigação";
        }
    } catch (erro) {
        console.warn("Painel editorial da home indisponível.", erro);
    }
}

document.addEventListener("DOMContentLoaded", carregarPainelEditorialHome);

function instalarFiltrosAcompanhamentoGarimpo(grade,casos){
 document.getElementById("garimpo-tracking-filters")?.remove();
 const bar=document.createElement("div");bar.id="garimpo-tracking-filters";bar.className="tracking-filter as-discovery-controls";
 const normalize=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
 const categories=[...new Set(casos.map(item=>String(item.categoria||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
 const option=document.createElement("option");
 bar.innerHTML='<label>Pesquisar registros <input type="search" data-name placeholder="Nome, local, resumo ou palavra-chave..." autocomplete="off" aria-label="Buscar registros publicados"></label><label>Categoria <select data-category aria-label="Filtrar categoria"><option value="">Todas as categorias</option></select></label><label>Acompanhamento <select data-tracking><option value="">Todos</option><option value="ativo">Em acompanhamento</option><option value="encerrado">Encerrados</option></select></label><label>Ordenar <select data-order><option value="recent">Publicados recentemente</option><option value="az">Nome: A–Z</option><option value="za">Nome: Z–A</option></select></label>';
 const cat=bar.querySelector('[data-category]');
 categories.forEach(value=>{const el=option.cloneNode();el.value=value;el.textContent=value;cat.append(el);});
 const foot=document.createElement("div");foot.className="as-discovery-footer";
 const count=document.createElement("output");count.className="as-discovery-count";count.setAttribute("aria-live","polite");
 const clear=document.createElement("button");clear.type="button";clear.className="as-discovery-clear";clear.textContent="Limpar filtros";
 foot.append(count,clear);bar.append(foot);
 const params=new URLSearchParams(location.search);
 const initial=params.get("q");if(initial)bar.querySelector("[data-name]").value=initial.slice(0,120);
 grade.before(bar);
 const render=()=>{
  const name=normalize(bar.querySelector('[data-name]').value);
  const category=cat.value;
  const tracking=bar.querySelector('[data-tracking]').value;
  const order=bar.querySelector('[data-order]').value;
  const terms=name.split(/\s+/).filter(Boolean);
  const rows=casos.filter(r=>{
   if(tracking&&r.acompanhamento_status!==tracking)return false;
   if(category&&String(r.categoria||"").trim()!==category)return false;
   const searchable=normalize([r.titulo,tituloVitrine("casos_diarios",r),r.categoria,r.local,r.resumo,r.data_caso,r.status_caso].join(" "));
   return terms.every(term=>searchable.includes(term));
  });
  rows.sort((a,b)=>order==='recent'?Date.parse(b.publicado_em||b.created_at||0)-Date.parse(a.publicado_em||a.created_at||0):String(tituloVitrine("casos_diarios",a)||"").localeCompare(String(tituloVitrine("casos_diarios",b)||""),'pt-BR')*(order==='za'?-1:1));
  grade.innerHTML=rows.map(criarPreviaCasoDiario).join('')||'<p class="as-discovery-empty">Nenhum arquivo corresponde aos filtros. Experimente outro termo ou limpe a seleção.</p>';
  count.textContent=rows.length+" de "+casos.length+" registros";
 };
 bar.addEventListener("input",render);
 bar.addEventListener("change",render);
 clear.addEventListener("click",()=>{
   bar.querySelector('[data-name]').value="";
   cat.value="";
   bar.querySelector('[data-tracking]').value="";
   bar.querySelector('[data-order]').value="recent";
   render();bar.querySelector('[data-name]').focus();
 });
 render();
}
