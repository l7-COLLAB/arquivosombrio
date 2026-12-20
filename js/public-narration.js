"use strict";
(() => {
  const FN_URL="https://iuhotznurbyujzbyhizf.supabase.co/functions/v1/public-narration";
  const KEY="sb_publishable_bpAZ5EhYLIuVoE4Q97s_-A_XQwwRxUj";
  const SUPABASE_URL="https://iuhotznurbyujzbyhizf.supabase.co";
  const SUPABASE_SDK_URL="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.116.0";
  const TURNSTILE_SITE_KEY="0x4AAAAAAEnNLBi2BDt_aJkF";
  const TURNSTILE_SDK_URL="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  const PENDING_KEY="arquivoSombrioPendingAudio";
  let localClient=null;
  let sdkPromise=null;
  let turnstilePromise=null;

  function getContext(){
    const id=new URLSearchParams(location.search).get("id")||window.ARQUIVO_CASO_ID;
    if(!id)return null;
    const p=location.pathname.toLowerCase();
    if(p.endsWith("caso.html")||p==="/dossies/lizzie-borden.html")return{type:"dossie",id};
    if(p.endsWith("garimpo.html"))return{type:"garimpo",id};
    if(p.endsWith("pericia.html"))return{type:"pericia",id};
    if(document.body.dataset.archiveType==="lendas")return{type:"lenda",id};
    if(document.body.dataset.archiveType==="creepypastas")return{type:"creepypasta",id};
    return null;
  }

  function contextKey(ctx){return ctx.type+":"+ctx.id}

  async function loadSupabaseSDK(){
    if(window.supabase?.createClient)return window.supabase;
    if(sdkPromise)return sdkPromise;
    sdkPromise=new Promise((resolve,reject)=>{
      const existing=document.querySelector('script[data-narration-supabase]');
      if(existing){
        existing.addEventListener("load",()=>window.supabase?.createClient?resolve(window.supabase):reject(new Error("Supabase não carregou.")),{once:true});
        existing.addEventListener("error",()=>reject(new Error("Falha ao carregar Supabase.")),{once:true});
        return;
      }
      const s=document.createElement("script");
      s.src=SUPABASE_SDK_URL;
      s.async=true;
      s.dataset.narrationSupabase="1";
      s.onload=()=>window.supabase?.createClient?resolve(window.supabase):reject(new Error("Supabase não carregou."));
      s.onerror=()=>reject(new Error("Falha ao carregar Supabase."));
      document.head.appendChild(s);
    }).catch(e=>{sdkPromise=null;throw e});
    return sdkPromise;
  }

  async function getClient(){
    if(typeof window.obterClienteSupabase==="function")return await window.obterClienteSupabase();
    if(localClient)return localClient;
    const sdk=await loadSupabaseSDK();
    localClient=sdk.createClient(SUPABASE_URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    return localClient;
  }

  async function getSession(){
    const c=await getClient();
    const {data,error}=await c.auth.getSession();
    if(error)throw error;
    return data?.session||null;
  }

  async function logMetric(ctx,eventType,metadata={}){
    try{
      const c=await getClient();
      const {data}=await c.auth.getSession();
      const headers={"Content-Type":"application/json",apikey:KEY};
      if(data?.session?.access_token)headers.Authorization="Bearer "+data.session.access_token;
      await fetch(SUPABASE_URL+"/functions/v1/public-contribution-submit",{
        method:"POST",headers,
        body:JSON.stringify({kind:"audio_metric",event_type:eventType,content_type:ctx.type,content_id:Number(ctx.id),metadata})
      });
    }catch(_){}
  }

  async function loadTurnstile(){
    if(window.turnstile)return window.turnstile;
    if(turnstilePromise)return turnstilePromise;
    turnstilePromise=new Promise((resolve,reject)=>{
      const s=document.createElement("script");
      s.src=TURNSTILE_SDK_URL;
      s.async=true;
      s.defer=true;
      s.onload=()=>window.turnstile?resolve(window.turnstile):reject(new Error("A verificação de segurança não carregou."));
      s.onerror=()=>reject(new Error("A verificação de segurança não carregou."));
      document.head.appendChild(s);
    }).catch(e=>{turnstilePromise=null;throw e});
    return turnstilePromise;
  }

  async function localCaptchaToken(){
    const ts=await loadTurnstile();
    return await new Promise((resolve,reject)=>{
      const wrap=document.createElement("div");
      wrap.className="narration-turnstile-overlay";
      wrap.innerHTML='<div class="narration-turnstile-box"><strong>Verificação de segurança</strong><div data-turnstile-slot></div></div>';
      document.body.appendChild(wrap);
      let widget=null;
      const clean=()=>{
        try{if(widget!==null)ts.remove(widget)}catch(_){}
        wrap.remove();
      };
      const timer=setTimeout(()=>{clean();reject(new Error("A verificação de segurança expirou."))},60000);
      widget=ts.render(wrap.querySelector("[data-turnstile-slot]"),{
        sitekey:TURNSTILE_SITE_KEY,
        callback:token=>{clearTimeout(timer);clean();resolve(token)},
        "error-callback":()=>{clearTimeout(timer);clean();reject(new Error("A verificação de segurança falhou."))},
        "expired-callback":()=>{clearTimeout(timer);clean();reject(new Error("A verificação de segurança expirou."))}
      });
    });
  }

  async function captchaToken(){
    if(typeof window.obterTokenTurnstile==="function")return await window.obterTokenTurnstile();
    return await localCaptchaToken();
  }

  function returnUrl(){
    const u=new URL(location.href);
    u.searchParams.set("ouvir","1");
    u.hash="";
    return u.toString();
  }

  function findTarget(type){
    if(type==="dossie")return document.querySelector(".case-reader-toolbar");
    if(type==="garimpo")return document.querySelector(".daily-reader > header");
    if(type==="pericia")return document.querySelector(".forensic-detail > header");
    if(type==="lenda"||type==="creepypasta")return document.querySelector(".archive-literary-detail .archive-literary-meta")||document.querySelector(".archive-literary-detail .archive-literary-title");
    return null;
  }

  function createAuthGate(ctx,onAuthenticated){
    let overlay=document.querySelector(".narration-auth-overlay");
    if(overlay)return overlay;

    overlay=document.createElement("div");
    overlay.className="narration-auth-overlay";
    overlay.hidden=true;
    overlay.innerHTML=`
      <div class="narration-auth-dialog" role="dialog" aria-modal="true" aria-labelledby="narration-auth-title">
        <button type="button" class="narration-auth-close" aria-label="Fechar"><i class="fa-solid fa-xmark"></i></button>
        <div class="narration-auth-mark"><i class="fa-solid fa-headphones"></i></div>
        <span class="narration-auth-kicker">ÁUDIO DOCUMENTAL</span>
        <h2 id="narration-auth-title">Entre para ouvir este arquivo</h2>
        <p class="narration-auth-intro">A leitura continua aberta para todos. A narração em áudio é um recurso gratuito para contas do Arquivo Sombrio.</p>

        <div class="narration-auth-tabs" role="tablist">
          <button type="button" class="active" data-auth-tab="login">Entrar</button>
          <button type="button" data-auth-tab="signup">Criar conta</button>
        </div>

        <form class="narration-auth-form" data-auth-form="login">
          <label>E-mail<input type="email" autocomplete="email" required data-login-email></label>
          <label>Senha<input type="password" autocomplete="current-password" required data-login-password></label>
          <button type="submit" class="narration-auth-primary">Entrar e ouvir</button>
        </form>

        <form class="narration-auth-form" data-auth-form="signup" hidden>
          <label>Nome ou codinome<input type="text" autocomplete="nickname" required maxlength="60" data-signup-name></label>
          <label>E-mail<input type="email" autocomplete="email" required data-signup-email></label>
          <label>Senha<input type="password" autocomplete="new-password" minlength="12" required aria-describedby="narration-password-rule" data-signup-password></label>\n          <p id="narration-password-rule">Use pelo menos 12 caracteres, incluindo maiúscula, minúscula, número e símbolo.</p>
          <label class="narration-auth-check"><input type="checkbox" required data-signup-age><span>Confirmo que tenho 18 anos ou mais.</span></label>
          <label class="narration-auth-check"><input type="checkbox" required data-signup-legal><span>Li e aceito os <a href="termos.html" target="_blank" rel="noopener">Termos</a>, a <a href="privacidade.html" target="_blank" rel="noopener">Privacidade</a> e as <a href="diretrizes.html" target="_blank" rel="noopener">Diretrizes</a>.</span></label>
          <button type="submit" class="narration-auth-primary">Criar conta e ouvir</button>
        </form>

        <p class="narration-auth-state" data-auth-state></p>
      </div>`;
    document.body.appendChild(overlay);

    const state=overlay.querySelector("[data-auth-state]");
    const forms=[...overlay.querySelectorAll("[data-auth-form]")];
    const tabs=[...overlay.querySelectorAll("[data-auth-tab]")];

    function showTab(name){
      tabs.forEach(b=>b.classList.toggle("active",b.dataset.authTab===name));
      forms.forEach(f=>f.hidden=f.dataset.authForm!==name);
      state.textContent="";
    }

    function close(){
      overlay.hidden=true;
      document.body.classList.remove("narration-auth-open");
    }

    function open(tab="login"){
      logMetric(ctx,"login_gate_shown");
      showTab(tab);
      overlay.hidden=false;
      document.body.classList.add("narration-auth-open");
      requestAnimationFrame(()=>overlay.querySelector('[data-auth-form="'+tab+'"] input')?.focus());
    }

    overlay.querySelector(".narration-auth-close").onclick=close;
    overlay.addEventListener("click",e=>{if(e.target===overlay)close()});
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!overlay.hidden)close()});
    tabs.forEach(b=>b.onclick=()=>showTab(b.dataset.authTab));

    overlay.querySelector('[data-auth-form="login"]').addEventListener("submit",async e=>{
      e.preventDefault();
      const form=e.currentTarget;
      const submit=form.querySelector('button[type="submit"]');
      submit.disabled=true;
      state.textContent="Verificando sua conta...";
      try{
        const c=await getClient();
        const token=await captchaToken();
        const args={
          email:form.querySelector("[data-login-email]").value.trim(),
          password:form.querySelector("[data-login-password]").value
        };
        if(token)args.options={captchaToken:token};
        const {data,error}=await c.auth.signInWithPassword(args);
        if(error)throw error;
        if(!data?.session)throw new Error("A sessão não foi iniciada.");
        localStorage.setItem(PENDING_KEY,contextKey(ctx));
        await logMetric(ctx,"login_success");
        close();
        state.textContent="";
        await onAuthenticated();
      }catch(err){
        state.textContent=err?.message||"Não foi possível entrar na conta.";
      }finally{submit.disabled=false}
    });

    overlay.querySelector('[data-auth-form="signup"]').addEventListener("submit",async e=>{
      e.preventDefault();
      const form=e.currentTarget;
      const submit=form.querySelector('button[type="submit"]');
      submit.disabled=true;
      state.textContent="Criando sua conta...";
      try{
        const c=await getClient();
        const name=form.querySelector("[data-signup-name]").value.trim();
        const email=form.querySelector("[data-signup-email]").value.trim();
        const password=form.querySelector("[data-signup-password]").value;
        if(!(password.length>=12 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password) && /[^A-Za-z0-9]/.test(password))){
          throw new Error("Use pelo menos 12 caracteres, incluindo maiúscula, minúscula, número e símbolo.");
        }
        if(!form.querySelector("[data-signup-age]").checked||!form.querySelector("[data-signup-legal]").checked){
          throw new Error("Confirme a idade e os documentos legais para continuar.");
        }
        const token=await captchaToken();
        localStorage.setItem(PENDING_KEY,contextKey(ctx));
        await logMetric(ctx,"signup_started");
        const options={
          emailRedirectTo:returnUrl(),
          data:{
            display_name:name,
            age_18_confirmed:true,
            legal_acceptance:true,
            terms_version:"1.2",
            privacy_version:"1.4",
            guidelines_version:"1.0",
            legal_accepted_at:new Date().toISOString()
          }
        };
        if(token)options.captchaToken=token;
        const {data,error}=await c.auth.signUp({email,password,options});
        if(error)throw error;
        if(data?.session){
          await logMetric(ctx,"signup_success");
          close();
          await onAuthenticated();
        }else{
          await logMetric(ctx,"signup_success",{confirmation_required:true});
          state.textContent="Conta criada. Confirme o e-mail; o link trará você de volta para este arquivo e a narração será preparada automaticamente.";
        }
      }catch(err){
        state.textContent=err?.message||"Não foi possível criar sua conta.";
      }finally{submit.disabled=false}
    });

    overlay._open=open;
    overlay._close=close;
    return overlay;
  }

  function createPlayer(ctx,target){
    if(document.querySelector(".public-narration-player"))return;
    const box=document.createElement("div");
    box.className="public-narration-player";
    box.innerHTML=`
      <button type="button" class="public-narration-main" aria-label="Ouvir este arquivo">
        <span class="public-narration-icon"><i class="fa-solid fa-headphones"></i><span class="as-wave" aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></span></span>
        <span class="public-narration-copy">
          <small>ÁUDIO DOCUMENTAL</small>
          <strong>Ouvir este arquivo</strong>
          <em>Disponível para contas do Arquivo Sombrio</em>
        </span>
        <span class="public-narration-action"><i class="fa-solid fa-play"></i></span>
      </button>
      <button type="button" class="public-narration-expand" aria-expanded="false" aria-label="Mostrar controles de áudio" hidden>Controles <span aria-hidden="true">⌄</span></button>
      <div class="public-narration-progress" hidden>
        <div><span data-narration-status>Carregando áudio...</span><span data-narration-count></span></div>
        <div class="public-narration-timeline"><span data-elapsed>0:00</span><input data-seek type="range" min="0" max="1000" value="0" aria-label="Selecionar ponto da narração" disabled><span data-duration>--:--</span></div><div class="public-narration-controls"><button type="button" data-back disabled aria-label="Voltar 10 segundos">↶ 10s</button><button type="button" data-forward disabled aria-label="Avançar 10 segundos">10s ↷</button><label>Velocidade <select data-speed aria-label="Velocidade"><option value="0.85">0,85×</option><option value="1" selected>1×</option><option value="1.15">1,15×</option><option value="1.3">1,3×</option></select></label></div>
      </div>`;
    if(ctx.type==="dossie"&&target.classList?.contains("case-reader-toolbar")) { const inner=target.querySelector(".case-reader-toolbar-inner"); if(inner) inner.insertBefore(box,inner.querySelector(".case-reader-actions")); else target.appendChild(box); } else target.insertAdjacentElement("afterend",box);

    // Não exibir controles antes de confirmar áudio aprovado no servidor.
    box.hidden=true;box.style.display="none";
    fetch(FN_URL,{method:"POST",headers:{"Content-Type":"application/json",apikey:KEY},body:JSON.stringify({...ctx,action:"availability"})})
      .then(r=>r.ok?r.json():{available:false})
      .then(result=>{if(result?.available===true&&box.isConnected){box.hidden=false;box.style.removeProperty("display")}})
      .catch(()=>{box.hidden=true;box.style.display="none"});
    const button=box.querySelector(".public-narration-main");
    const action=box.querySelector(".public-narration-action i");
    const progress=box.querySelector(".public-narration-progress");
    const expand=box.querySelector(".public-narration-expand");
    const showControls=visible=>{progress.hidden=!visible;expand.setAttribute("aria-expanded",String(visible));expand.querySelector("span").textContent=visible?"⌃":"⌄";};
    expand.addEventListener("click",()=>showControls(progress.hidden));
    const status=box.querySelector("[data-narration-status]");
    const count=box.querySelector("[data-narration-count]");
    const seek=box.querySelector("[data-seek]"),elapsed=box.querySelector("[data-elapsed]"),duration=box.querySelector("[data-duration]"),back=box.querySelector("[data-back]"),forward=box.querySelector("[data-forward]"),speed=box.querySelector("[data-speed]");
    const positionKey="arquivoAudioPosition:"+contextKey(ctx);
    const fmt=t=>{if(!Number.isFinite(t))return "--:--";const n=Math.floor(t);return n>=3600?Math.floor(n/3600)+":"+String(Math.floor(n%3600/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0"):Math.floor(n/60)+":"+String(n%60).padStart(2,"0")};
    let lastSave=0;
    function timeline(){
      if(!audio)return;
      elapsed.textContent=fmt(audio.currentTime);duration.textContent=fmt(audio.duration);
      const valid=Number.isFinite(audio.duration)&&audio.duration>0;
      seek.disabled=!valid;back.disabled=!valid;forward.disabled=!valid;
      if(valid)seek.value=String(Math.round(audio.currentTime/audio.duration*1000));
      if(valid&&chunks?.length===1&&Date.now()-lastSave>4000){lastSave=Date.now();try{localStorage.setItem(positionKey,String(Math.floor(audio.currentTime)))}catch(_){}}
    }
    back.onclick=()=>{if(audio&&Number.isFinite(audio.duration)){audio.currentTime=Math.max(0,audio.currentTime-10);timeline()}};
    forward.onclick=()=>{if(audio&&Number.isFinite(audio.duration)){audio.currentTime=Math.min(audio.duration,audio.currentTime+10);timeline()}};
    seek.oninput=()=>{if(audio&&Number.isFinite(audio.duration)&&audio.duration>0){audio.currentTime=audio.duration*Number(seek.value)/1000;timeline()}};
    speed.onchange=()=>{if(audio)audio.playbackRate=Number(speed.value)};

    let chunks=null,index=0,audio=null,loading=false;
    let resumeAfterAuth=false;

    function setState(stateName){
      box.dataset.state=stateName;
      action.className=stateName==="playing"?"fa-solid fa-pause":"fa-solid fa-play";
      const strong=box.querySelector(".public-narration-copy strong");
      if(strong)strong.textContent=stateName==="playing"?"Pausar narração":stateName==="paused"?"Continuar ouvindo":"Ouvir este arquivo";
    }

    function bindAudio(){
      if(!chunks?.length)return;
      if(audio){audio.pause();audio.src=""}
      const current=chunkCache.get(index);
      const url=typeof current==="string"?current:null;
      if(!url)return;
      box.removeAttribute("data-audible");
      audio=new Audio(url);
      for(const event of ["playing","pause","waiting","ended","error","emptied"]){
        audio.addEventListener(event,e=>{
          if(e.target===audio)box.toggleAttribute("data-audible",event==="playing");
        });
      }
      audio.preload="auto";
      audio.playbackRate=Number(speed.value);
      audio.addEventListener("loadedmetadata",()=>{
        if(chunks?.length===1){let saved=0;try{saved=Number(localStorage.getItem(positionKey)||0)}catch(_){}if(saved>0&&Number.isFinite(audio.duration)&&saved<audio.duration-15)audio.currentTime=saved}
        timeline();
      });
      audio.addEventListener("durationchange",timeline);
      audio.addEventListener("seeked",timeline);
      audio.addEventListener("play",prefetchNext);
      audio.addEventListener("timeupdate",()=>{
        if(!audio.duration||!Number.isFinite(audio.duration))return;
        timeline();
      });
      audio.addEventListener("ended",()=>{
        seek.value="0";
        if(index+1>=chunks.length){logMetric(ctx,"play_completed",{chunks:chunks.length});try{localStorage.removeItem(positionKey)}catch(_){}}
        if(index+1<chunks.length){
          index++;
          getChunk(index).then(url=>{
            chunks[index]={index,url};
            playCurrent();
            prefetchNext();
          }).catch(()=>{
            setState("ready");
            status.textContent="Não foi possível carregar o próximo trecho.";
          });
        }else{
          index=0;
          setState("ready");
          status.textContent="Narração concluída";
          count.textContent=chunks.length===1?"Áudio completo":chunks.length+" trechos";
        }
      });
      audio.addEventListener("error",()=>{
        logMetric(ctx,"play_error",{index});
        setState("ready");
        status.textContent="Não foi possível reproduzir este trecho.";
      });
    }

    let playStartedLogged=false;

    function playCurrent(){
      bindAudio();
      if(!playStartedLogged){playStartedLogged=true;logMetric(ctx,"play_started",{chunks:chunks?.length||0});}
      status.textContent="Reproduzindo";
      count.textContent=chunks.length===1?"Áudio completo":"Trecho "+(index+1)+" de "+chunks.length;
      setState("playing");
      audio.play().catch(()=>{
        setState("ready");
        status.textContent="Toque novamente para iniciar o áudio.";
      });
    }

    let totalChunks=0;
    const chunkCache=new Map();
    let prefetching=null;

    async function callNarration(body){
      const session=await getSession();
      if(!session?.access_token){
        const err=new Error("Entre na sua conta para ouvir este arquivo.");
        err.code="LOGIN_REQUIRED";
        throw err;
      }
      const r=await fetch(FN_URL,{
        method:"POST",
        headers:{"Content-Type":"application/json",apikey:KEY,Authorization:"Bearer "+session.access_token},
        body:JSON.stringify({...ctx,...body})
      });
      const data=await r.json().catch(()=>({}));
      if(r.status===401){
        const err=new Error(data.error||"Entre na sua conta para ouvir este arquivo.");
        err.code="LOGIN_REQUIRED";
        throw err;
      }
      if(r.status===409&&data?.code==="CHUNK_BUSY"){
        const retry=Number(body?._busyRetry||0);
        if(retry<6){
          await new Promise(resolve=>setTimeout(resolve,900));
          return await callNarration({...body,_busyRetry:retry+1});
        }
      }
      if(!r.ok){
        const err=new Error(data?.code==="AUDIO_UNAVAILABLE"?"Áudio ainda indisponível para este arquivo.":(data.error||"Não foi possível carregar a narração."));
        err.code=data?.code||"";
        throw err;
      }
      return data;
    }

    async function getChunk(i){
      if(chunkCache.has(i))return chunkCache.get(i);
      const p=callNarration({action:"chunk",index:i}).then(data=>{
        if(!data?.url)throw new Error("Trecho de áudio indisponível.");
        chunkCache.set(i,data.url);
        return data.url;
      });
      chunkCache.set(i,p);
      const url=await p;
      chunkCache.set(i,url);
      return url;
    }

    function prefetchNext(){
      const next=index+1;
      if(next>=totalChunks||chunkCache.has(next))return;
      prefetching=getChunk(next).catch(()=>null).finally(()=>{prefetching=null});
    }

    async function prepare(){
      loading=true;
      button.disabled=true;
      expand.hidden=false;
      showControls(false);
      status.textContent="Localizando áudio aprovado...";
      count.textContent="";
      try{
        const manifest=await callNarration({action:"manifest"});
        await logMetric(ctx,"manifest_ready",{total_chunks:Number(manifest.total_chunks||0)});
        totalChunks=Number(manifest.total_chunks||0);
        if(!totalChunks)throw new Error("Áudio aprovado indisponível.");
        await getChunk(0);
        chunks=Array.from({length:totalChunks},(_,i)=>({index:i,url:chunkCache.get(i)||null}));
        index=0;
        status.textContent="Áudio pronto";
        count.textContent=totalChunks===1?"Áudio completo":totalChunks+" trechos";
        prefetchNext();
      }finally{
        loading=false;
        button.disabled=false;
      }
    }

    async function startAudio(){
      try{
        if(!chunks)await prepare();
        if(audio&&!audio.paused){
          audio.pause();
          setState("paused");
          status.textContent="Narração pausada";
          return;
        }
        if(audio&&audio.paused&&audio.currentTime>0){
          setState("playing");
          status.textContent="Reproduzindo";
          count.textContent="Trecho "+(index+1)+" de "+chunks.length;
          await audio.play();
          return;
        }
        playCurrent();
        localStorage.removeItem(PENDING_KEY);
        const u=new URL(location.href);
        if(u.searchParams.get("ouvir")==="1"){
          u.searchParams.delete("ouvir");
          history.replaceState(null,"",u.toString());
        }
      }catch(e){
        if(e?.code==="LOGIN_REQUIRED"){
          resumeAfterAuth=true;
          localStorage.setItem(PENDING_KEY,contextKey(ctx));
          authGate._open("login");
          return;
        }
        setState("ready");
        expand.hidden=false;
        showControls(true);
        status.textContent=e?.message||"Não foi possível abrir a narração.";
        count.textContent="";
        console.error(e);
      }
    }

    const authGate=createAuthGate(ctx,async()=>{
      resumeAfterAuth=false;
      await startAudio();
    });

    button.addEventListener("click",async()=>{
      if(loading)return;
      logMetric(ctx,"audio_click");
      const session=await getSession().catch(()=>null);
      if(!session?.user){
        resumeAfterAuth=true;
        localStorage.setItem(PENDING_KEY,contextKey(ctx));
        authGate._open("login");
        return;
      }
      await startAudio();
    });

    (async()=>{
      const pending=localStorage.getItem(PENDING_KEY)===contextKey(ctx);
      const requested=new URLSearchParams(location.search).get("ouvir")==="1";
      if(!pending&&!requested)return;
      const session=await getSession().catch(()=>null);
      if(session?.user){
        setTimeout(()=>startAudio(),350);
      }
    })();
  }

  function init(){
    const ctx=getContext();
    if(!ctx)return;
    let tries=0;
    const attempt=()=>{
      const target=findTarget(ctx.type);
      if(target){createPlayer(ctx,target);return true}
      return false;
    };
    if(attempt())return;
    const obs=new MutationObserver(()=>{
      if(attempt())obs.disconnect();
    });
    obs.observe(document.documentElement,{childList:true,subtree:true});
    const timer=setInterval(()=>{
      tries++;
      if(attempt()||tries>40){clearInterval(timer);obs.disconnect()}
    },250);
  }

  document.readyState==="loading"?document.addEventListener("DOMContentLoaded",init):init();
})();
