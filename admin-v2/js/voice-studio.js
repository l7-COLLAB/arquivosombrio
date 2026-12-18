(function(){
"use strict";

const LOCAL_URL="http://127.0.0.1:8890";

function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function client(){return window.obterClienteAdminIsolado?.()||window.arquivoAdminSupabaseClient||null;}

async function localFetch(path,options={}){
  const url=LOCAL_URL+path;
  try{
    const req=new Request(url,{...options,mode:"cors",targetAddressSpace:"loopback"});
    return await fetch(req);
  }catch(firstError){
    return await fetch(url,{...options,mode:"cors"});
  }
}

function extractVoiceIds(data){
  const raw=Array.isArray(data)?data:Array.isArray(data?.voices)?data.voices:[];
  return raw.map(v=>typeof v==="string"?v:(v?.id||v?.name||"")).filter(Boolean)
    .filter(v=>/^p[fm]_/.test(v));
}

async function render(panel){
  const c=client();
  if(!c)throw new Error("Supabase indisponível.");

  const since24h=new Date(Date.now()-24*60*60*1000).toISOString();
  const [queue,enginesRes,benchRes,audioMetricsRes]=await Promise.all([
    c.from("narration_prewarm_queue")
      .select("content_type,content_id,status,next_chunk,total_chunks,attempts,last_error,updated_at")
      .order("updated_at",{ascending:false}).limit(8),
    c.from("arquivo_voz_engines").select("*").eq("enabled",true).order("name",{ascending:true}),
    c.from("arquivo_voz_benchmarks").select("*").eq("active",true).order("created_at",{ascending:true}),
    c.from("audio_usage_events").select("event_type,created_at").gte("created_at",since24h)
  ]);

  const jobs=queue.data||[];
  const engines=enginesRes.data||[];
  const benchmarks=benchRes.data||[];
  const audioEvents=audioMetricsRes.data||[];
  const audioClicks=audioEvents.filter(x=>x.event_type==="audio_click").length;
  const loginGates=audioEvents.filter(x=>x.event_type==="login_gate_shown").length;
  const loginConversions=audioEvents.filter(x=>x.event_type==="login_success"||x.event_type==="signup_success").length;
  const plays=audioEvents.filter(x=>x.event_type==="play_started").length;
  const active=jobs.filter(x=>x.status==="pending"||x.status==="running").length;
  const done=jobs.filter(x=>x.status==="done").length;
  const failed=jobs.filter(x=>x.status==="failed").length;

  let activeBenchmark=benchmarks[0]||null;
  const testText=activeBenchmark?.text_content||"Em Washington, D.C., investigadores analisaram os registros do D.C. General. O arquivo reúne datas, depoimentos e evidências que precisam ser narrados com clareza, sem dramatização excessiva.";

  panel.innerHTML=
    '<div class="voice-studio-head">'+
      '<div><span>LABORATÓRIO DE VOZ</span><h2>Arquivo Voz</h2><p>O painel permanece dentro da V2. O modelo roda no notebook e a V2 envia apenas o texto para o serviço local.</p></div>'+
      '<span class="voice-studio-badge">FASE 2 · KOKORO LOCAL</span>'+
    '</div>'+
    '<div class="voice-studio-metrics">'+
      '<article><strong data-local-engine>OFFLINE</strong><span>Kokoro local</span></article>'+
      '<article><strong>'+active+'</strong><span>gerações em andamento</span></article>'+
      '<article><strong>'+done+'</strong><span>recentes concluídas</span></article>'+
      '<article><strong>'+failed+'</strong><span>com falha</span></article>'+
    '</div>'+
    '<section class="voice-studio-funnel">'+
      '<header><span>ÚLTIMAS 24 HORAS</span><h3>Conversão do áudio</h3></header>'+
      '<div><article><strong>'+audioClicks+'</strong><span>cliques em ouvir</span></article><article><strong>'+loginGates+'</strong><span>barreiras de login</span></article><article><strong>'+loginConversions+'</strong><span>entradas/cadastros</span></article><article><strong>'+plays+'</strong><span>reproduções iniciadas</span></article></div>'+
    '</section>'+
    '<div class="voice-studio-grid">'+
      '<section class="voice-studio-card">'+
        '<header><div><span>SERVIDOR LOCAL</span><h3>Conexão com o notebook</h3></div><i class="fa-solid fa-laptop"></i></header>'+
        '<p>A V2 procura o Arquivo Voz em <code>'+LOCAL_URL+'</code>. O processamento fica no seu notebook, não no navegador.</p>'+
        '<div class="voice-local-status" data-local-status><i class="fa-solid fa-circle"></i><span>Não testado</span></div>'+
        '<div class="voice-studio-actions"><button type="button" class="voice-studio-primary" data-local-test><i class="fa-solid fa-plug"></i> Testar conexão</button><button type="button" data-copy-command><i class="fa-regular fa-copy"></i> Copiar comando de início</button></div>'+
        '<small class="voice-studio-help">Com Docker Desktop instalado, execute <code>docker compose up -d</code> dentro da pasta <code>arquivo-voz-local</code>.</small>'+
      '</section>'+
      '<section class="voice-studio-card">'+
        '<header><div><span>MOTOR DE TESTE</span><h3>Configuração ativa</h3></div><i class="fa-solid fa-wave-square"></i></header>'+
        '<label class="voice-field">Motor<select data-engine-select>'+engines.map(e=>'<option value="'+esc(e.engine_key)+'"'+(e.engine_key==="kokoro-local"?' selected':'')+'>'+esc(e.name)+'</option>').join("")+'</select></label>'+
        '<label class="voice-field">Voz<select data-local-voice><option value="pf_dora">pf_dora · feminina</option><option value="pm_alex">pm_alex · masculina</option><option value="pm_santa">pm_santa · masculina</option></select></label>'+
        '<label class="voice-field">Velocidade<input type="range" min="0.75" max="1.15" step="0.05" value="0.95" data-local-speed><output data-local-speed-value>0.95×</output></label>'+
        '<p>Primeiro vamos comparar naturalidade, pronúncia e ritmo. O Polly continua sendo o motor público enquanto este laboratório estiver em teste.</p>'+
      '</section>'+
      '<section class="voice-studio-card voice-studio-wide">'+
        '<header><div><span>BENCHMARK</span><h3>Teste padronizado de voz</h3></div><i class="fa-solid fa-headphones"></i></header>'+
        '<label class="voice-field">Cenário<select data-benchmark-select>'+benchmarks.map((b,i)=>'<option value="'+esc(b.benchmark_key)+'"'+(i===0?' selected':'')+'>'+esc(b.title)+'</option>').join("")+'</select></label>'+
        '<textarea class="voice-test-text" rows="7" data-local-text>'+esc(testText)+'</textarea>'+
        '<div class="voice-studio-actions"><button type="button" class="voice-studio-primary" data-local-generate><i class="fa-solid fa-play"></i> Gerar teste local</button><span data-local-generation-state>Servidor ainda não testado.</span></div>'+
        '<audio controls class="voice-test-audio" data-local-audio hidden></audio>'+
        '<div class="voice-evaluation" data-voice-evaluation hidden>'+
          '<h4>Avaliação do teste</h4>'+
          '<div class="voice-evaluation-grid">'+
            '<label>Naturalidade<select data-score-natural><option value="">—</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>'+
            '<label>Pronúncia<select data-score-pronunciation><option value="">—</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>'+
            '<label>Ritmo<select data-score-pacing><option value="">—</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>'+
          '</div>'+
          '<label class="voice-field">Observações<textarea rows="3" data-score-notes placeholder="Ex.: D.C. correto, nome Zahra ainda artificial..."></textarea></label>'+
          '<label class="narration-auth-check"><input type="checkbox" data-score-approved><span>Aprovar este resultado para comparação</span></label>'+
          '<button type="button" class="voice-studio-primary" data-save-evaluation><i class="fa-solid fa-floppy-disk"></i> Salvar avaliação</button>'+
        '</div>'+
      '</section>'+
      '<section class="voice-studio-card voice-studio-wide">'+
        '<header><div><span>ARQUITETURA</span><h3>Como o Arquivo Voz ficará</h3></div><i class="fa-solid fa-diagram-project"></i></header>'+
        '<div class="voice-studio-flow"><span>Texto editorial</span><i class="fa-solid fa-arrow-right"></i><span>Interpretação contextual</span><i class="fa-solid fa-arrow-right"></i><span>Kokoro / futuro motor</span><i class="fa-solid fa-arrow-right"></i><span>MP3</span><i class="fa-solid fa-arrow-right"></i><span>Supabase</span></div>'+
      '</section>'+
      '<section class="voice-studio-card voice-studio-wide">'+
        '<header><div><span>FILA PÚBLICA</span><h3>Pré-geração recente</h3></div><i class="fa-solid fa-list-check"></i></header>'+
        (jobs.length?'<div class="voice-studio-jobs">'+jobs.map(j=>{
          const progress=j.total_chunks?Math.min(100,Math.round((Number(j.next_chunk||0)/Number(j.total_chunks))*100)):0;
          return '<article><div><strong>'+esc(j.content_type)+' #'+esc(j.content_id)+'</strong><small>'+esc(j.status)+'</small></div><div class="voice-studio-progress"><span style="width:'+progress+'%"></span></div><em>'+progress+'%</em></article>';
        }).join("")+'</div>':'<p>Nenhuma geração recente na fila.</p>')+
      '</section>'+
    '</div>';

  const localProduction=document.createElement("section"); localProduction.className="voice-studio-card voice-studio-wide";
  panel.querySelector(".voice-studio-funnel").before(localProduction);
  void mountLocalProduction(localProduction,c);

  const status=panel.querySelector("[data-local-status]");
  const engineSelect=panel.querySelector("[data-engine-select]");
  const benchmarkSelect=panel.querySelector("[data-benchmark-select]");
  const engine=panel.querySelector("[data-local-engine]");
  const generation=panel.querySelector("[data-local-generation-state]");
  const voice=panel.querySelector("[data-local-voice]");
  const speed=panel.querySelector("[data-local-speed]");
  const speedValue=panel.querySelector("[data-local-speed-value]");
  const textBox=panel.querySelector("[data-local-text]");
  const audio=panel.querySelector("[data-local-audio]");
  const evaluation=panel.querySelector("[data-voice-evaluation]");

  speed.oninput=()=>speedValue.textContent=Number(speed.value).toFixed(2)+"×";
  benchmarkSelect?.addEventListener("change",()=>{
    activeBenchmark=benchmarks.find(b=>b.benchmark_key===benchmarkSelect.value)||null;
    if(activeBenchmark)textBox.value=activeBenchmark.text_content;
    evaluation.hidden=true;
  });
  engineSelect?.addEventListener("change",()=>{
    const selected=engines.find(e=>e.engine_key===engineSelect.value);
    const cfg=selected?.config||{};
    if(Array.isArray(cfg.voices)&&cfg.voices.length){
      voice.innerHTML=cfg.voices.map(id=>'<option value="'+esc(id)+'">'+esc(id)+'</option>').join("");
      if(cfg.default_voice)voice.value=cfg.default_voice;
    }
    if(Number(cfg.default_speed)) {
      speed.value=String(cfg.default_speed);
      speedValue.textContent=Number(cfg.default_speed).toFixed(2)+"×";
    }
  });

  async function testConnection(){
    status.className="voice-local-status is-testing";
    status.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i><span>Testando conexão local...</span>';
    try{
      const r=await localFetch("/health",{method:"GET"});
      if(!r.ok)throw new Error("HTTP "+r.status);
      const data=await r.json();
      status.className="voice-local-status is-online";
      status.innerHTML='<i class="fa-solid fa-circle-check"></i><span>Kokoro conectado no notebook</span>';
      engine.textContent="ONLINE";
      generation.textContent="Servidor local pronto.";
      try{
        const vr=await localFetch("/voices",{method:"GET"});
        if(vr.ok){
          const ids=extractVoiceIds(await vr.json());
          if(ids.length)voice.innerHTML=ids.map(id=>'<option value="'+esc(id)+'">'+esc(id)+'</option>').join("");
        }
      }catch(_){}
      return data;
    }catch(e){
      status.className="voice-local-status is-offline";
      status.innerHTML='<i class="fa-solid fa-circle-xmark"></i><span>Servidor local não encontrado</span>';
      engine.textContent="OFFLINE";
      generation.textContent="Inicie o laboratório local no notebook.";
      throw e;
    }
  }

  panel.querySelector("[data-local-test]").onclick=async()=>{
    try{await testConnection();}catch(e){
      alert("Não consegui acessar o Arquivo Voz em localhost:8890. Confirme se o Docker Desktop está aberto e se o laboratório foi iniciado.");
    }
  };

  panel.querySelector("[data-copy-command]").onclick=async()=>{
    const cmd="cd arquivo-voz-local\ndocker compose up -d";
    try{
      await navigator.clipboard.writeText(cmd);
      panel.querySelector("[data-copy-command]").innerHTML='<i class="fa-solid fa-check"></i> Comando copiado';
      setTimeout(()=>panel.querySelector("[data-copy-command]").innerHTML='<i class="fa-regular fa-copy"></i> Copiar comando de início',1500);
    }catch(_){alert(cmd);}
  };

  panel.querySelector("[data-local-generate]").onclick=async function(){
    const btn=this;
    const text=textBox.value.trim();
    if(!text)return alert("Escreva um texto para testar.");
    btn.disabled=true;
    generation.textContent="Verificando o motor local...";
    try{
      await testConnection();
      generation.textContent="Gerando no notebook...";
      const r=await localFetch("/synthesize",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({text,voice:voice.value,speed:Number(speed.value)})
      });
      if(!r.ok){
        let msg="HTTP "+r.status;
        try{const d=await r.json();msg=d?.detail||msg;}catch(_){}
        throw new Error(msg);
      }
      const blob=await r.blob();
      if(audio.dataset.objectUrl)URL.revokeObjectURL(audio.dataset.objectUrl);
      const url=URL.createObjectURL(blob);
      audio.dataset.objectUrl=url;
      audio.src=url;
      audio.hidden=false;
      generation.textContent="Teste pronto · "+voice.value+" · "+Number(speed.value).toFixed(2)+"×";
      evaluation.hidden=false;
      await audio.play().catch(()=>{});
    }catch(e){
      generation.textContent="Motor local indisponível.";
      console.error("Arquivo Voz local:",e);
      alert("O Arquivo Voz local não respondeu. Abra o Docker Desktop e inicie o laboratório local antes de gerar o teste.");
    }finally{btn.disabled=false;}
  };

  panel.querySelector("[data-save-evaluation]")?.addEventListener("click",async()=>{
    const nat=Number(panel.querySelector("[data-score-natural]").value||0);
    const pro=Number(panel.querySelector("[data-score-pronunciation]").value||0);
    const pac=Number(panel.querySelector("[data-score-pacing]").value||0);
    if(!nat||!pro||!pac)return alert("Avalie naturalidade, pronúncia e ritmo antes de salvar.");
    const {data:{session}}=await c.auth.getSession();
    const payload={
      engine_key:engineSelect.value,
      voice_id:voice.value,
      benchmark_key:benchmarkSelect.value,
      speed:Number(speed.value),
      score_naturalness:nat,
      score_pronunciation:pro,
      score_pacing:pac,
      approved:panel.querySelector("[data-score-approved]").checked,
      notes:panel.querySelector("[data-score-notes]").value.trim()||null,
      tested_by:session?.user?.id||null
    };
    const {error}=await c.from("arquivo_voz_test_results").insert(payload);
    if(error)return alert("Não foi possível salvar a avaliação: "+error.message);
    alert("Avaliação salva no Arquivo Voz.");
  });
}

// Mount in the existing Arquivo Voz admin screen; no public client changes.
async function mountLocalProduction(section, c) {
  const text=(value)=>String(value??"");
  const el=(tag,value)=>{const n=document.createElement(tag);if(value!=null)n.textContent=text(value);return n};
  const api=async(action,fields={})=>{
    const {data,error}=await c.functions.invoke("arquivo-voz-local",{body:{action,...fields}});
    if(error||data?.error)throw Error(data?.error||"A integração local ainda não está disponível.");
    return data;
  };
  const head=el("header"),title=el("h3","Produção local · Piloto"),hint=el("p","Conecte o Kokoro para testar um único caso. A fila completa está bloqueada; os áudios permanecem privados até a aprovação.");
  head.append(title);section.append(head,hint);
  const status=el("p","Consultando fila…");status.setAttribute("role","status");section.append(status);
  const metrics=el("div");metrics.className="voice-studio-metrics";
  const devices=el("div"),reviews=el("div"),queue=el("div"),actions=el("div");actions.className="voice-studio-actions";
  const register=el("button","Conectar computador"),refresh=el("button","Atualizar");
  register.type=refresh.type="button";register.className="voice-studio-primary";actions.append(register,refresh);
  const secretBox=el("div");secretBox.hidden=true;section.append(actions,secretBox,queue,metrics,devices,reviews);
  const actionButton=(label,fn)=>{const b=el("button",label);b.type="button";b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){status.textContent=e.message}finally{b.disabled=false}};return b};
  // Keep one compact progress bar per case, using server-confirmed coverage.
  const overall=el("div"),rows=el("div"),filter=el("select"),summary=el("p");
  filter.setAttribute("aria-label","Filtrar casos da fila");
  for(const [value,label] of [["all","Todos os casos"],["running","Em produção"],["waiting","Aguardando"],["ready","Áudio pronto"]]){
    const option=el("option",label);option.value=value;filter.append(option);
  }
  rows.style.cssText="max-height:420px;overflow:auto;display:grid;gap:10px;padding:4px 8px 4px 0";
  queue.append(el("h4","Progresso da fila"),overall,summary,filter,rows);
  const bar=(value,label)=>{
    const p=el("progress");p.max=100;p.value=Math.max(0,Math.min(100,Number(value)||0));p.setAttribute("aria-label",label);
    p.style.cssText="display:block;width:100%;height:8px;accent-color:#d9b449";return p;
  };
  let list=[],lastQueue="",lastReviews="",loading=false,rerender=false;
  const labels={approved:"Publicado",review:"Em revisão",running:"Gerando",pending:"Na fila",missing:"Sem fila",failed:"Falha"};
  const drawRows=()=>{
    const picked=filter.value;
    const visible=list.filter(j=>picked==="all"||picked==="running"&&j.state==="running"||picked==="waiting"&&["pending","missing","failed"].includes(j.state)||picked==="ready"&&["approved","review"].includes(j.state));
    const scroll=rows.scrollTop;rows.replaceChildren();
    if(!visible.length)rows.append(el("p","Nenhum caso neste filtro."));
    for(const j of visible){
      const row=el("div"),line=el("div"),name=el("span",j.title||j.content_type+" #"+j.content_id);
      row.style.cssText="padding:6px 0;border-bottom:1px solid var(--border,rgba(128,128,128,.24))";
      line.style.cssText="display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:4px";
      const pct=el("small",(labels[j.state]||j.state)+" · "+j.progress+"%");
      line.append(name,pct);row.append(line,bar(j.progress,"Progresso: "+name.textContent));rows.append(row);
    }
    rows.scrollTop=scroll;
  };
  filter.onchange=drawRows;
  const drawQueue=data=>{
    const counts=data.totals||{},total=Object.values(counts).reduce((sum,n)=>sum+Number(n||0),0),ready=Number(counts.approved||0)+Number(counts.review||0);
    const pct=total?Math.round(ready*100/total):0;
    overall.replaceChildren(el("strong",pct+"% · "+ready+" de "+total+" casos com áudio pronto"),bar(pct,"Casos com áudio pronto"));
    summary.textContent=(counts.approved||0)+" publicados · "+(counts.review||0)+" em revisão · "+(counts.running||0)+" em produção";
    const order={running:0,pending:1,missing:2,failed:3,review:4,approved:5};
    list=(data.cases||[]).slice().sort((a,b)=>(order[a.state]??9)-(order[b.state]??9)||String(a.title||"").localeCompare(String(b.title||""),"pt-BR"));
    const signature=JSON.stringify(list);
    if(signature!==lastQueue){lastQueue=signature;drawRows();}
  };
  const render=async()=>{
    if(loading){rerender=true;return;}
    loading=true;
    try{
      const data=await api("status");
      if(!section.isConnected)return;
      drawQueue(data);
      status.textContent="Piloto limitado a um caso por computador. Atualizado às "+new Date().toLocaleTimeString("pt-BR");
      metrics.replaceChildren();
      for(const [key,label] of [["approved","Aprovados"],["review","Em revisão"],["pending","Na fila"],["running","Gerando"],["failed","Falhas"],["missing","Sem fila"]]){
        const card=el("article");card.append(el("strong",data.totals[key]||0),el("span",label));metrics.append(card);
      }
      devices.replaceChildren(el("h4","Computadores"));
      if(!data.workers.length)devices.append(el("p","Nenhum computador conectado."));
      for(const worker of data.workers){
        const row=el("p");const online=worker.enabled&&worker.last_seen&&Date.now()-Date.parse(worker.last_seen)<180000;
        row.append(el("strong",worker.name+" · "+(online?"Online":worker.enabled?"Offline":"Pausado")+(worker.pilot_job_id?" · Caso reservado":" · Aguardando piloto")),document.createTextNode(" "),actionButton(worker.enabled?"Pausar":"Retomar",async()=>{await api("toggle",{worker:worker.id,enabled:!worker.enabled});await render()}));devices.append(row);
      }
      const pilotReviews=data.reviews.filter(j=>data.workers.some(w=>w.pilot_job_id===j.id));
      const reviewSignature=JSON.stringify(pilotReviews);
      if(reviewSignature===lastReviews)return;
      lastReviews=reviewSignature;
      reviews.replaceChildren(el("h4","Narrações do Kokoro aguardando revisão"));
      if(!pilotReviews.length)reviews.append(el("p","O áudio do piloto aparecerá aqui após a geração."));
      for(const job of pilotReviews){
        const row=el("div");row.style.cssText="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0";
        row.append(el("strong",job.title||job.content_type+" #"+job.content_id));
        const player=el("audio");player.controls=true;player.preload="none";player.hidden=true;player.style.width="100%";
        let heard=false;
        const approve=actionButton("Aprovar e publicar",async()=>{
          if(!heard||!confirm("Confirma que revisou esta narração e deseja disponibilizá-la aos leitores?"))return;
          await api("approve",{job:job.id,confirm:true});await render();
        });
        approve.disabled=true;
        player.addEventListener("play",()=>{heard=true;approve.disabled=false});
        row.append(actionButton("Ouvir",async()=>{player.src=(await api("preview",{job:job.id})).url;player.hidden=false;await player.play()}),approve,player);
        reviews.append(row);
      }
    }catch(e){status.textContent=e.message;refresh.disabled=false;}
    finally{loading=false;if(rerender&&section.isConnected){rerender=false;void render();}}
  };
  register.onclick=async()=>{
    const name=prompt("Nome do computador","Notebook principal");if(!name)return;
    register.disabled=true;
    try{
      const result=await api("register",{name});
      const label=el("p","Copie o token uma única vez e cole no instalador do Windows. Não compartilhe.");
      const input=el("input");input.type="password";input.readOnly=true;input.value=result.token;
      const copy=actionButton("Copiar token",async()=>{await navigator.clipboard.writeText(input.value);status.textContent="Token copiado."});
      const hide=actionButton("Ocultar",async()=>{input.value="";secretBox.replaceChildren();secretBox.hidden=true});
      secretBox.replaceChildren(label,input,copy,hide);secretBox.hidden=false;await render();
    }catch(e){status.textContent=e.message}finally{register.disabled=false}
  };
  refresh.onclick=()=>render();
  await render();
  const poll=setInterval(()=>{if(!section.isConnected){clearInterval(poll);return;}void render();},15000);
}

async function renderPilot(panel){
 const c=client();
 if(!c)throw new Error("Supabase indisponível.");
 panel.replaceChildren();
 const section=document.createElement("section");
 section.className="voice-studio-card voice-studio-wide";
 panel.append(section);
 await mountLocalProduction(section,c);
}
window.ArquivoVozStudio={render,renderPilot};
})();