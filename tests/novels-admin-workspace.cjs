"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const mock = "(function(){\n window.__qa={writes:[]};\n const works=[{id:\"obra-a\",titulo:\"O Arquivo das Sombras\",autor_nome:\"Autora de teste\",slug:\"obra-a\",generos:[\"Mistério\"],tags:[\"ficção\"],sinopse:\"Sinopse de homologação.\",status_publicacao:\"rascunho\"},{id:\"obra-b\",titulo:\"A Última Página\",autor_nome:\"Autor de amostra\",slug:\"obra-b\",generos:[],tags:[],sinopse:\"Segunda obra de QA.\",status_publicacao:\"publicado\"}];\n const chapters={\"obra-a\":[{id:\"a1\",numero:1,titulo:\"O começo\",conteudo:\"Texto fictício de homologação.\",status_publicacao:\"rascunho\"},{id:\"a2\",numero:2,titulo:\"Outra pista\",conteudo:\"Texto de teste publicado.\",status_publicacao:\"publicado\"}],\"obra-b\":[{id:\"b1\",numero:1,titulo:\"A abertura\",conteudo:\"Um capítulo de outro livro.\",status_publicacao:\"publicado\"}]};\n window.supabase={createClient:()=>({auth:{getUser:async()=>({data:{user:{id:\"fixture\",app_metadata:{role:location.search.includes(\"deny=1\")?\"reader\":\"admin\"}}},error:null})},from(table){let id=null;const q={select(){return q},eq(field,value){id=value;return q},order(){return Promise.resolve({data:table===\"novels\"?works:chapters[id]||[],error:null})},update(row){window.__qa.writes.push({table,row});return q},insert(row){window.__qa.writes.push({table,row});return Promise.resolve({error:null})},then(resolve){resolve({data:table===\"novels\"?works:chapters[id]||[],error:null})}};return q},storage:{from(){throw Error(\"Uploads não fazem parte da homologação visual\")}}})};\n})();";
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.NOVELS_QA_CHROMIUM?{executablePath:process.env.NOVELS_QA_CHROMIUM}:{}),args:["--no-sandbox"]});
 try{
 const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:"reduce"});
 const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await context.route("**/*",async route=>{
  const u=new URL(route.request().url());
  if(u.hostname==="cdn.jsdelivr.net"&&u.pathname.includes("@supabase"))return route.fulfill({contentType:"application/javascript",body:mock});
  if(u.origin!=="http://novels.test")return route.abort();
  const relative=u.pathname.replace(/^\/+/,"");const file=path.join(root,relative);
  if(!relative.startsWith("admin-v2/")||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:""});
  return route.fulfill({body:fs.readFileSync(file),contentType:file.endsWith(".html")?"text/html":file.endsWith(".css")?"text/css":file.endsWith(".js")?"application/javascript":"application/octet-stream"});
 });
 const url="http://novels.test/admin-v2/novels.html";
 const assertLayout=async()=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true,"Sem overflow horizontal");assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),"rgb(11, 13, 17)")};
 await page.goto(url+"?deny=1");await page.getByText("Sessão administrativa indisponível.",{exact:false}).waitFor();
 assert.equal(await page.locator("#novels-workspace").isVisible(),false);
 await page.goto(url);await page.locator(".work-row").first().waitFor();assert.equal(await page.locator(".work-row").count(),2);await assertLayout();
 await page.locator("#novel-search").fill("inexistente");await page.getByText("Nenhuma obra corresponde aos filtros.").waitFor();await page.locator("#novel-search").fill("");
 await page.locator("#novel-status-filter").selectOption("publicado");assert.equal(await page.locator(".work-row").count(),1);await page.locator("#novel-status-filter").selectOption("");
 await page.locator('[data-action="edit"][data-id="obra-a"]').click();assert.equal(await page.locator('#work-form input[name="titulo"]').inputValue(),"O Arquivo das Sombras");await page.locator("#close-work-editor").click();
 await page.locator('[data-action="chapters"][data-id="obra-a"]').click();await page.locator('[data-chapter="a1"]').waitFor();assert.equal(await page.locator(".chapter-row").count(),2);
 await page.locator("#chapter-status-filter").selectOption("publicado");assert.equal(await page.locator(".chapter-row").count(),1);await page.locator("#chapter-status-filter").selectOption("");
 await page.locator('[data-chapter="a1"]').click();
 const content=page.locator('#chapter-form textarea[name="conteudo"]');
 await content.fill("Rascunho seguro para trocar de obra.");assert.equal(await page.locator("#word-count").textContent(),"6 palavras");
 await page.locator("#writing-focus").click();assert.equal(await page.locator("#existing-novels").isVisible(),false);assert.equal(await page.locator("#writing-focus").getAttribute("aria-pressed"),"true");await assertLayout();
 await page.locator("#writing-focus").click();assert.equal(await page.locator("#existing-novels").isVisible(),true);
 await page.locator('[data-action="chapters"][data-id="obra-b"]').click();await page.locator('[data-chapter="b1"]').waitFor();assert.equal(await page.locator("#chapter-editor").isVisible(),false);assert.equal(await page.locator("#selected-work-title").textContent(),"A Última Página");
 await page.locator('[data-action="chapters"][data-id="obra-a"]').click();await page.locator('[data-chapter="a1"]').click();await page.locator("#restore-draft").click();assert.equal(await content.inputValue(),"Rascunho seguro para trocar de obra.");assert.equal(await page.locator("#word-count").textContent(),"6 palavras");
 await page.locator('#chapter-form select[name="status_publicacao"]').selectOption("agendado");assert.equal(await page.locator("#chapter-schedule-wrap").isVisible(),true);
 await page.locator('#chapter-form select[name="status_publicacao"]').selectOption("rascunho");assert.equal(await page.locator("#chapter-schedule-wrap").isVisible(),false);
 await page.locator("#new-chapter").click();assert.equal(await page.locator('#chapter-form input[name="id"]').inputValue(),"");assert.equal(await page.locator('#chapter-form input[name="novel_id"]').inputValue(),"obra-a");assert.equal(await content.inputValue(),"");
 await page.locator("#close-chapter-editor").click();await page.locator('[data-chapter="a1"]').click();await page.locator("#restore-draft").click();
 if(process.env.NOVELS_QA_SCREENSHOTS){fs.mkdirSync(process.env.NOVELS_QA_SCREENSHOTS,{recursive:true});await page.locator("#writing-focus").click();await page.screenshot({path:path.join(process.env.NOVELS_QA_SCREENSHOTS,"desktop-writing.png")});await page.locator("#writing-focus").click();await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:path.join(process.env.NOVELS_QA_SCREENSHOTS,"desktop-acervo.png")})}
 await page.setViewportSize({width:390,height:844});await assertLayout();await page.locator("#writing-focus").click();await assertLayout();
 if(process.env.NOVELS_QA_SCREENSHOTS)await page.screenshot({path:path.join(process.env.NOVELS_QA_SCREENSHOTS,"mobile-writing.png")});
 assert.equal(await page.evaluate(()=>window.__qa.writes.length),0,"Nenhuma escrita no banco");assert.deepEqual(errors,[]);
 console.log("Novels: acesso restrito, catálogo, filtros, troca de obra, rascunho, foco, novo capítulo e layout desktop/mobile aprovados; nenhuma gravação.");
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exit(1)});
