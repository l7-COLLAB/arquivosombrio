"use strict";
const sb=window.supabase.createClient("https://iuhotznurbyujzbyhizf.supabase.co","sb_publishable_bpAZ5EhYLIuVoE4Q97s_-A_XQwwRxUj",{auth:{storageKey:"arquivo-sombrio-admin-auth-v2",persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
const $=s=>document.querySelector(s);
const publicationGuard=window.ArquivoNovelPublicationGuard;
let works=[],chapters=[],current=null,activeWorkId=null,chapterSequence=0,chaptersReady=false,workDirty=false,chapterSaving=false,workSaving=false; 
const stateLabels={rascunho:"Rascunho",revisao:"Em revisão",agendado:"Agendado",publicado:"Publicado",arquivado:"Arquivado"};
const stateLabel=value=>stateLabels[value]||String(value||"Sem estado");
const escapeHtml=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const status=s=>{const el=$("#novel-feedback");el.textContent=s||"";el.dataset.error=String(/erro|falha|indisponível|não foi possível|bloquead/i.test(s||""))};
function backupChapter(c){try{localStorage.setItem("arquivo-sombrio-chapter-backup:"+c.id,JSON.stringify({...c,backedUpAt:new Date().toISOString()}))}catch(e){console.warn("Backup local indisponível",e)}}

let draftUserId=null,draftTimer=null,draftKey=null;
const draftPrefix="arquivo-sombrio-novel-draft-v1:";
const draftMessage=s=>{$("#draft-state").textContent=s||""};
function keyForDraft(novelId,chapterId){return draftPrefix+draftUserId+":"+novelId+":"+(chapterId||"novo")}
function saveDraftNow(){if(!draftKey||$("#chapter-editor").hidden)return;const f=$("#chapter-form");try{const data={numero:f.elements.numero.value,titulo:f.elements.titulo.value,conteudo:f.elements.conteudo.value,status_publicacao:f.elements.status_publicacao.value,agendado_para:f.elements.agendado_para.value,savedAt:new Date().toISOString()};localStorage.setItem(draftKey,JSON.stringify(data));$("#restore-draft").hidden=false;$("#discard-draft").hidden=false;draftMessage("Rascunho local salvo neste navegador às "+new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}))}catch(e){draftMessage("Não foi possível salvar localmente. Use Salvar capítulo.")}}
function stopDraft(){clearTimeout(draftTimer);draftTimer=null;draftKey=null}
function prepareDraft(novelId,chapterId){stopDraft();draftKey=keyForDraft(novelId,chapterId);draftMessage("Salvamento local automático ativado neste dispositivo.");let stored=null;try{stored=JSON.parse(localStorage.getItem(draftKey)||"null")}catch(e){draftMessage("Não foi possível ler o rascunho local.")}const hasDraft=!!stored;$("#restore-draft").hidden=!hasDraft;$("#discard-draft").hidden=!hasDraft;$("#restore-draft").onclick=()=>{try{stored=JSON.parse(localStorage.getItem(draftKey)||"null")}catch(e){}if(!stored){draftMessage("Nenhum rascunho local encontrado.");return}const f=$("#chapter-form");for(const k of ["numero","titulo","conteudo","status_publicacao","agendado_para"])if(stored[k]!=null)f.elements[k].value=stored[k];const scheduled=f.elements.status_publicacao.value==="agendado";$("#chapter-schedule-wrap").hidden=!scheduled;$("#chapter-schedule-note").hidden=!scheduled;draftMessage("Rascunho recuperado. Confira antes de salvar.");updateWordCount();$("#restore-draft").hidden=true};$("#discard-draft").onclick=()=>{try{localStorage.removeItem(draftKey)}catch(e){}stored=null;$("#restore-draft").hidden=true;$("#discard-draft").hidden=true;draftMessage("Rascunho local descartado.")}}
function scheduleDraft(){clearTimeout(draftTimer);draftTimer=setTimeout(saveDraftNow,1200)}

async function uploadCover(file,slug){if(!file)return null;if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8388608)throw Error("Use JPEG, PNG ou WebP de até 8 MB.");const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";const path=slug+"/"+Date.now()+"."+ext;const {error}=await sb.storage.from("novel-capas").upload(path,file,{upsert:false});if(error)throw error;return sb.storage.from("novel-capas").getPublicUrl(path).data.publicUrl}
/* Workspace: organize dados já consultados, sem novas operações de gravação. */
function statePill(value){return '<span class="publication-state" data-state="'+escapeHtml(value||"")+'">'+escapeHtml(stateLabel(value))+'</span>'}
function updateWordCount(){
 const text=$("#chapter-form").elements.conteudo.value.trim();
 const count=text?text.split(/\s+/).length:0;
 $("#word-count").textContent=count.toLocaleString("pt-BR")+(count===1?" palavra":" palavras");
}
function scrollPanel(selector){$(selector).scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"})}
function renderCatalog(){
 const q=$("#novel-search").value.trim().toLocaleLowerCase("pt-BR"),filter=$("#novel-status-filter").value;
 const visible=works.filter(n=>[n.titulo,n.autor_nome].join(" ").toLocaleLowerCase("pt-BR").includes(q)&&(!filter||n.status_publicacao===filter));
 $("#catalog-count").textContent=visible.length===works.length?works.length.toLocaleString("pt-BR"):visible.length+" de "+works.length;
 $("#admin-novel-list").innerHTML=visible.map(n=>{
  const id=escapeHtml(n.id),selected=String(n.id)===String(activeWorkId);
  const cover=n.imagem_capa?'<img class="book-cover" src="'+escapeHtml(n.imagem_capa)+'" alt="" loading="lazy">':'<span class="book-cover cover-placeholder" aria-hidden="true"><i class="fa-solid fa-book"></i></span>';
  return '<article class="admin-row work-row" data-selected="'+selected+'">'+cover+
   '<div class="work-copy"><strong>'+escapeHtml(n.titulo)+'</strong><small>'+escapeHtml(n.autor_nome)+'</small>'+statePill(n.status_publicacao)+'</div>'+
   '<div class="actions"><button type="button" data-action="edit" data-id="'+id+'">Editar</button><button type="button" data-action="chapters" data-id="'+id+'"'+(selected?' aria-current="true"':'')+'>Capítulos</button><button type="button" data-action="cover" data-id="'+id+'">Trocar capa</button></div></article>';
 }).join("")||'<p class="empty">'+(works.length?"Nenhuma obra corresponde aos filtros.":"Nenhuma obra cadastrada.")+'</p>';
}
function showWorkHeader(w){
 activeWorkId=w.id;
 $("#workspace-empty").hidden=true;
 $("#selected-work").hidden=false;
 $("#selected-work-title").textContent=w.titulo||"Obra";
 $("#selected-work-author").textContent=w.autor_nome||"";
 const state=$("#selected-work-state");state.textContent=stateLabel(w.status_publicacao);state.dataset.state=w.status_publicacao||"";
 $("#admin-novel-list").querySelectorAll(".work-row").forEach(el=>{
  const button=el.querySelector('[data-action="chapters"]'),selected=button?.dataset.id===String(w.id);
  el.dataset.selected=String(selected);
  if(selected)button.setAttribute("aria-current","true");else button?.removeAttribute("aria-current");
 });
}
function setWritingFocus(enabled){
 document.body.classList.toggle("writing-mode",enabled);
 const b=$("#writing-focus");b.setAttribute("aria-pressed",String(enabled));
 b.querySelector("span").textContent=enabled?"Sair do modo de escrita":"Modo de escrita";
 b.querySelector("i").className=enabled?"fa-solid fa-compress":"fa-solid fa-expand";
}
function closeChapter(){
 if(!$("#chapter-editor").hidden&&draftKey)saveDraftNow();
 $("#chapter-editor").hidden=true;stopDraft();setWritingFocus(false);
}
function closeWork(){
 if(!$("#work-editor").hidden&&workDirty&&!window.confirm("Descartar as alterações não salvas dos dados desta obra?"))return false;
 $("#work-editor").hidden=true;workDirty=false;return true;
}
function switchWork(w){
 if(chapterSaving||workSaving){status("Aguarde o salvamento antes de trocar de obra.");return false}
 if(String(activeWorkId)!==String(w.id)){
  if(!closeWork())return false;
  closeChapter();chapterSequence++;chapters=[];chaptersReady=false;current=null;
  $("#chapter-list-section").hidden=true;$("#chapter-status-filter").value="";
 }
 showWorkHeader(w);return true;
}
async function load(){
 status("Consultando obras…");
 const {data,error}=await sb.from("novels").select("*").order("created_at",{ascending:false});
 if(error){status("Erro ao consultar obras: "+error.message);$("#admin-novel-list").textContent="Não foi possível carregar as obras.";$("#catalog-count").textContent="";return}
 works=data||[];renderCatalog();
 const selected=works.find(w=>String(w.id)===String(activeWorkId));
 if(selected){showWorkHeader(selected);if(current?.id===selected.id)current=selected}
 status("");
}
function openNewChapter(id){
 if(!chaptersReady||current?.id!==id||chapterSaving)return;
 if(!$("#chapter-editor").hidden&&$("#chapter-form").dataset.mode==="new"&&$("#chapter-form").elements.novel_id.value===String(id)){scrollPanel("#chapter-editor");return}
 closeChapter();
 const f=$("#chapter-form");f.reset();f.elements.id.value="";f.elements.novel_id.value=id;f.dataset.mode="new";
 $("#chapter-editor-title").textContent="Novo capítulo";$("#chapter-work-title").textContent=current.titulo||"";
 $("#chapter-schedule-wrap").hidden=true;$("#chapter-schedule-note").hidden=true;$("#chapter-editor").hidden=false;
 prepareDraft(id,null);updateWordCount();scrollPanel("#chapter-editor");
}
function renderChapters(){
 if(!chaptersReady)return;
 const filter=$("#chapter-status-filter").value,visible=chapters.filter(c=>!filter||c.status_publicacao===filter);
 $("#chapter-count").textContent=visible.length===chapters.length?chapters.length+" capítulo(s)":visible.length+" de "+chapters.length+" capítulos";
 $("#chapter-list").innerHTML=visible.map(c=>'<article class="admin-row chapter-row"><div class="chapter-copy"><strong>Capítulo '+escapeHtml(c.numero)+': '+escapeHtml(c.titulo)+'</strong>'+statePill(c.status_publicacao)+'</div><div class="actions"><button type="button" data-chapter="'+escapeHtml(c.id)+'">Editar capítulo</button><button type="button" data-archive="'+escapeHtml(c.id)+'" class="'+(c.status_publicacao==="arquivado"?"":"danger-outline")+'">'+(c.status_publicacao==="arquivado"?"Restaurar":"Arquivar")+'</button></div></article>').join("")||'<p class="empty">'+(chapters.length?"Nenhum capítulo corresponde ao filtro.":"Nenhum capítulo cadastrado.")+'</p>';
 $("#new-chapter").hidden=false;$("#new-chapter").onclick=()=>openNewChapter(current.id);
}
async function showChapters(id,{scroll=true}={}){
 const w=works.find(w=>w.id===id);if(!w||!switchWork(w)||!closeWork())return;
 current=w;const seq=++chapterSequence;chaptersReady=false;
 $("#chapter-list-section").hidden=false;$("#new-chapter").hidden=true;$("#chapter-count").textContent="";$("#chapter-list").textContent="Carregando capítulos…";
 const {data,error}=await sb.from("novel_capitulos").select("id,numero,titulo,status_publicacao,conteudo,agendado_para").eq("novel_id",id).order("numero");
 if(seq!==chapterSequence||current?.id!==id||activeWorkId!==id)return;
 if(error){chapters=[];$("#chapter-list").textContent="Erro: "+error.message;return}
 chapters=data||[];chaptersReady=true;renderChapters();if(scroll)scrollPanel("#chapter-list-section");
}
document.addEventListener("DOMContentLoaded",async()=>{
const {data:{user},error:authError}=await sb.auth.getUser();if(authError||user?.app_metadata?.role!=="admin"){status("Sessão administrativa indisponível. Retorne à Central Administrativa e valide seu acesso.");$("#novel-form").querySelector("button").disabled=true;return}
draftUserId=user.id;
$("#novels-workspace").hidden=false;
$("#chapter-form").addEventListener("input",()=>{scheduleDraft();updateWordCount()});
$("#chapter-form").addEventListener("change",scheduleDraft);
$("#save-draft-local").onclick=()=>{if(!draftKey){draftMessage("Abra um capítulo antes de salvar.");return}saveDraftNow()};
window.addEventListener("pagehide",()=>{if(draftKey)saveDraftNow()});
$("#novel-search").oninput=renderCatalog;
$("#novel-status-filter").onchange=renderCatalog;
$("#chapter-status-filter").onchange=renderChapters;
$("#work-form").addEventListener("input",()=>{workDirty=true});
$("#work-form").addEventListener("change",()=>{workDirty=true});
$("#close-work-editor").onclick=()=>{if(!workSaving&&closeWork()&&$("#chapter-list-section").hidden){$("#selected-work").hidden=true;$("#workspace-empty").hidden=false;activeWorkId=null;renderCatalog()}};
$("#close-chapter-editor").onclick=()=>{if(chapterSaving)return;closeChapter();if(!$("#chapter-list-section").hidden)scrollPanel("#chapter-list-section")};
$("#writing-focus").onclick=()=>{setWritingFocus(!document.body.classList.contains("writing-mode"));scrollPanel("#chapter-editor")};
$("#chapter-form").elements.status_publicacao.onchange=e=>{const show=e.target.value==="agendado";$("#chapter-schedule-wrap").hidden=!show;$("#chapter-schedule-note").hidden=!show};
$("#novel-cover-file").onchange=e=>{const f=e.target.files?.[0];const p=$("#novel-cover-preview");if(!f){p.hidden=true;return}p.src=URL.createObjectURL(f);p.hidden=false};
$("#admin-novel-list").onclick=async e=>{const b=e.target.closest("button[data-action]");if(!b)return;const w=works.find(n=>n.id===b.dataset.id);if(!w)return;if(b.dataset.action==="edit"){if(!switchWork(w)||!closeWork())return;closeChapter();chapterSequence++;chaptersReady=false;chapters=[];current=null;$("#chapter-list-section").hidden=true;const f=$("#work-form");for(const key of ["id","titulo","subtitulo","autor_nome","sinopse","status_publicacao","status_obra","classificacao_etaria","idioma","tags"])f.elements[key].value=w[key]||"";f.elements.generos.value=(w.generos||[]).join(", ");workDirty=false;$("#work-editor").hidden=false;scrollPanel("#work-editor")}else if(b.dataset.action==="chapters"){await showChapters(w.id)}else{const input=document.createElement("input");input.type="file";input.accept="image/jpeg,image/png,image/webp";input.onchange=async()=>{if(!input.files?.[0])return;b.disabled=true;try{const url=await uploadCover(input.files[0],w.slug);const {error}=await sb.from("novels").update({imagem_capa:url}).eq("id",w.id);if(error)throw error;await load();status("Capa atualizada.")}catch(err){status("Falha ao enviar capa: "+err.message)}finally{b.disabled=false}};input.click()}};
$("#chapter-list").onclick=async e=>{const archive=e.target.closest("button[data-archive]");if(archive){const ch=chapters.find(x=>x.id===archive.dataset.archive);if(!ch||!current||!chaptersReady||chapterSaving)return;const archiveWorkId=current.id;const restoring=ch.status_publicacao==="arquivado";if(!restoring&&!confirm("Arquivar o capítulo "+ch.numero+"? Ele sairá da publicação, mas poderá ser restaurado."))return;backupChapter(ch);archive.disabled=true;const {error}=await sb.from("novel_capitulos").update({status_publicacao:restoring?"rascunho":"arquivado",agendado_para:null}).eq("id",ch.id);if(error){status("Não foi possível alterar o capítulo: "+error.message);archive.disabled=false;return}if(current?.id===archiveWorkId){if(!$("#chapter-editor").hidden&&String($("#chapter-form").elements.id.value)===String(ch.id))closeChapter();await showChapters(archiveWorkId,{scroll:false})}status(restoring?"Capítulo restaurado como rascunho.":"Capítulo arquivado. É possível restaurá-lo.");return}const b=e.target.closest("button[data-chapter]");if(!b)return;const c=chapters.find(x=>x.id===b.dataset.chapter);if(!c||!current||!chaptersReady||chapterSaving)return;const f=$("#chapter-form");if(!$("#chapter-editor").hidden&&String(f.elements.id.value)===String(c.id)){scrollPanel("#chapter-editor");return}closeChapter();f.dataset.mode="edit";for(const k of ["id","numero","titulo","conteudo","status_publicacao"])f.elements[k].value=c[k]??"";f.elements.novel_id.value=current.id;f.elements.agendado_para.value=c.agendado_para?new Date(new Date(c.agendado_para).getTime()-new Date(c.agendado_para).getTimezoneOffset()*60000).toISOString().slice(0,16):"";$("#chapter-editor-title").textContent="Editar capítulo "+c.numero;$("#chapter-work-title").textContent=current.titulo||"";$("#chapter-schedule-wrap").hidden=c.status_publicacao!=="agendado";$("#chapter-schedule-note").hidden=c.status_publicacao!=="agendado";$("#chapter-editor").hidden=false;prepareDraft(current.id,c.id);updateWordCount();scrollPanel("#chapter-editor")};
$("#work-form").onsubmit=async e=>{e.preventDefault();if(workSaving||chapterSaving)return;workSaving=true;const saveButton=e.currentTarget.querySelector("button[type=submit]");saveButton.disabled=true;try{const f=e.currentTarget,row=Object.fromEntries(new FormData(f));const id=row.id;delete row.id;row.generos=row.generos.split(",").map(s=>s.trim()).filter(Boolean);row.tags=(row.tags||"").split(",").map(s=>s.trim()).filter(Boolean);const previousWork=works.find(w=>String(w.id)===String(id));
if((row.status_publicacao==="publicado"||row.status_publicacao==="agendado")&&previousWork?.status_publicacao!==row.status_publicacao){
 if(!publicationGuard){status("Validação editorial indisponível. A publicação foi bloqueada.");return}
 const {data:allChapters,error:chapterError}=await sb.from("novel_capitulos").select("numero,titulo,conteudo,status_publicacao").eq("novel_id",id);
 if(chapterError){status("Não foi possível validar a publicação: "+chapterError.message);return}
 const issues=publicationGuard.checkBook({...previousWork,...row},allChapters);
 if(issues.length){status("Publicação bloqueada: "+issues.join(" "));return}
 if(previousWork?.slug==="dracula"&&!window.confirm("Os 27 capítulos de Drácula estão aprovados, sem avisos editoriais. Confirma a publicação da obra?"))return;
}
const {error}=await sb.from("novels").update(row).eq("id",id);if(error){status(error.message);return}workDirty=false;$("#work-editor").hidden=true;await load();status("Obra atualizada.")}finally{workSaving=false;saveButton.disabled=false}};
$("#novel-form").onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,row=Object.fromEntries(new FormData(f)),file=$("#novel-cover-file").files?.[0];delete row.capa_arquivo;row.generos=row.generos.split(",").map(s=>s.trim()).filter(Boolean);row.tags=(row.tags||"").split(",").map(s=>s.trim()).filter(Boolean);
if(String(row.slug||"").toLowerCase()==="dracula"&&row.status_publicacao!=="rascunho"){status("Drácula deve ser cadastrado como rascunho e só poderá ser publicado após revisão dos 27 capítulos.");return}
if(row.status_publicacao==="publicado")row.publicado_em=new Date().toISOString();try{row.imagem_capa=await uploadCover(file,row.slug);const {error}=await sb.from("novels").insert(row);if(error)throw error;f.reset();$("#novel-cover-preview").hidden=true;$("#novel-create details").open=false;await load();status("Obra cadastrada.")}catch(err){status("Falha ao salvar: "+err.message)}};
$("#chapter-form").onsubmit=async e=>{e.preventDefault();if(chapterSaving||workSaving||!chaptersReady||String(current?.id)!==$("#chapter-form").elements.novel_id.value){status("Aguarde a consulta dos capítulos ou abra o editor novamente.");return}chapterSaving=true;const saveButton=e.currentTarget.querySelector("button[type=submit]");saveButton.disabled=true;try{const f=e.currentTarget,row=Object.fromEntries(new FormData(f));const isNew=f.dataset.mode==="new";const id=isNew?"":String(row.id||"").trim();delete row.id;row.numero=Number(row.numero);if(!Number.isInteger(row.numero)||row.numero<1){status("Informe um número de capítulo válido.");return}const duplicate=chapters.find(c=>Number(c.numero)===row.numero&&String(c.id)!==id);if(duplicate){status("Já existe o capítulo "+row.numero+" nesta obra. Abra o capítulo existente para editar ou escolha outro número.");return}if(row.status_publicacao==="agendado"){if(!row.agendado_para){status("Informe a data e o horário do agendamento.");return}row.agendado_para=new Date(row.agendado_para).toISOString()}else row.agendado_para=null;row.palavras=row.conteudo.trim().split(/\s+/).filter(Boolean).length;
if(row.status_publicacao==="publicado"||row.status_publicacao==="agendado"){
 if(!publicationGuard){draftMessage("Validação editorial indisponível. Publicação bloqueada.");return}
 const issues=publicationGuard.checkChapter(row);
 if(issues.length){draftMessage("Publicação bloqueada: "+issues.join(" "));return}
 if(current?.slug==="dracula"&&!window.confirm("Este capítulo foi cotejado integralmente com o original e recebeu prova literária? Confirma a liberação editorial?"))return;
}
if(row.status_publicacao==="publicado")row.publicado_em=new Date().toISOString();if(id){const previous=chapters.find(c=>String(c.id)===id);if(!previous){status("O capítulo original não foi encontrado. Feche o editor e abra-o novamente antes de salvar.");return}if(previous.status_publicacao==="publicado"&&!window.confirm("Este capítulo está publicado. Salvar substituirá o registro atual; se mantiver como rascunho ou agendado, a versão publicada deixará de aparecer até nova publicação. Continuar?"))return;backupChapter(previous)}else if(!isNew){status("Não foi possível identificar se este é um capítulo novo ou uma edição. Feche o editor e abra novamente.");return}const query=id?sb.from("novel_capitulos").update(row).eq("id",id):sb.from("novel_capitulos").insert(row);const {error}=await query;if(error){status("Erro no capítulo: "+error.message);return}clearTimeout(draftTimer);if(draftKey){try{localStorage.removeItem(draftKey)}catch(e){}}stopDraft();delete f.dataset.mode;f.elements.id.value="";$("#chapter-editor").hidden=true;setWritingFocus(false);chapterSaving=false;await showChapters(row.novel_id,{scroll:false});scrollPanel("#chapter-list-section");status(id?"Capítulo atualizado.":"Novo capítulo criado.")}finally{chapterSaving=false;saveButton.disabled=false}};
await load();
const liteMode=new URLSearchParams(location.search).get("lite");
let liteTransfer=null;
try{liteTransfer=JSON.parse(localStorage.getItem("arquivo-sombrio-lite-v2-transfer:"+user.id)||"null")}catch(e){}
if(liteTransfer&&liteTransfer.owner===user.id&&liteTransfer.kind===liteMode&&liteMode==="book"){
 const p=liteTransfer.payload||{},form=$("#novel-form"),details=$("#novel-create details");
 details.open=true;
 scrollPanel("#novel-create");
 form.elements.titulo.value=p.titulo||"";
 form.elements.autor_nome.value=p.autor_nome||p.autor||"";
 form.elements.subtitulo.value=p.subtitulo||"";
 form.elements.status_obra.value=p.status_obra||"";
 form.elements.classificacao_etaria.value=p.classificacao_etaria||"";
 form.elements.idioma.value=p.idioma||"";
 form.elements.tags.value=Array.isArray(p.tags)?p.tags.join(", "):String(p.tags||"");
 form.elements.imagem_capa.value=p.imagem_capa||p.capa||"";
 var liteSlug=String(p.titulo||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,150);
 if(p._source&&p._source.snapshot&&p._source.snapshot.id&&liteTransfer.staging_id)liteSlug=liteSlug.slice(0,130)+"-lite-"+String(liteTransfer.staging_id).replace(/-/g,"").slice(0,12);
 form.elements.slug.value=liteSlug;
 form.elements.generos.value=Array.isArray(p.generos)?p.generos.join(", "):String(p.generos||p.tags||"");
 form.elements.sinopse.value=p.sinopse||p.resumo||"";
 form.elements.status_publicacao.value="rascunho";
 status(p._source&&p._source.snapshot&&p._source.snapshot.id?"Cópia do acervo preparada como nova obra em rascunho; a obra original permanece intacta. Confira e pressione Salvar obra no V2 para gravar.":"Rascunho Lite carregado no formulário do V2. Nada foi gravado. Confira os campos e pressione Salvar obra para criar o rascunho.");
}
if(liteTransfer&&liteTransfer.owner===user.id&&liteTransfer.kind===liteMode&&liteMode==="chapter"){
 if(!liteTransfer.novel_id){status("Este capítulo ainda não está associado a uma obra existente no V2. O rascunho Lite continua salvo.");}
 else{
  await showChapters(liteTransfer.novel_id);
  if(!chaptersReady||current?.id!==liteTransfer.novel_id){status("Não foi possível carregar a obra do capítulo. O rascunho Lite continua salvo.");return}
  const f=$("#chapter-form"),p=liteTransfer.payload||{};
  if(liteTransfer.chapter_id){const btn=$("#chapter-list").querySelector('[data-chapter="'+CSS.escape(String(liteTransfer.chapter_id))+'"]');if(!btn){status("O capítulo de origem não foi encontrado no V2. O rascunho Lite continua salvo.");return;}btn.click();}
  else $("#new-chapter")?.click();
  f.elements.novel_id.value=liteTransfer.novel_id;
  f.elements.numero.value=p.numero||"";
  f.elements.titulo.value=p.titulo||"";
  f.elements.conteudo.value=p.conteudo||"";
  f.elements.status_publicacao.value="rascunho";
  f.elements.agendado_para.value="";
  $("#chapter-schedule-wrap").hidden=true;$("#chapter-schedule-note").hidden=true;
  updateWordCount();if(draftKey)saveDraftNow();
  status(liteTransfer.chapter_id&&p._source&&p._source.snapshot&&p._source.snapshot.status_publicacao==="publicado"?"Cópia de capítulo carregada; o original permanece público. Nada foi gravado. Salvar capítulo no V2 pedirá confirmação antes de substituir o registro.":"Rascunho Lite carregado no editor do V2. Nada foi gravado. Confira o capítulo e pressione Salvar capítulo para continuar.");
 }
}
});