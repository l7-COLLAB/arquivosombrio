const {chromium}=require('playwright');
const fs=require('fs'),assert=require('assert/strict');
const path=require('path'),repo=path.resolve(__dirname,'..');
const output=path.join(repo,'test-results/admin-v2-visual');fs.mkdirSync(output,{recursive:true});
process.chdir(repo);
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const tabs=['dossies','diarios','especiais','pericias','livros','novels'].map((k,i)=>'<button data-admin-tab="'+k+'"><i class="fa-solid fa-folder-open"></i><span>'+['Dossiês','Garimpo Sombrio','Especiais','Perícia','Livros','Novels'][i]+'</span><small>4</small></button>').join('');
 await page.setContent('<html lang="pt-BR"><body class="admin-dashboard-open"><div id="admin-manager" class="admin-manager-overlay active"><div class="admin-manager"><button id="admin-manager-close">×</button><div class="admin-heading">Central de arquivo</div><nav class="admin-content-tabs" aria-label="Categorias administrativas">'+tabs+'</nav><div class="admin-content-tools"><label class="admin-content-search"><input id="admin-content-search"></label><select id="admin-content-order"><option value="recentes">Mais recentes</option></select></div><button id="admin-logout">Sair</button><section data-admin-section="dossies"><div class="admin-list"></div></section></div></div></body></html>');
 for (const file of ['legacy/css/style-base.css','legacy/css/style.css','legacy/css/admin-dashboard.css'])await page.addStyleTag({path:path.join(repo,'admin-v2',file)});
 await page.addStyleTag({content:fs.readFileSync('admin-v2/index.html','utf8').match(/<style>([\s\S]*?)<\/style>/)[1]});
 for(const file of ['voice-studio.css','admin-controls.css','admin-identity-20261018.css','easy-navigation.css','admin-visual.css'])await page.addStyleTag({path:path.join(repo,'admin-v2/css',file)});
 // Fixture only: use glyphs in place of remote Font Awesome.
 await page.addStyleTag({content:'.fa-solid::before,.fa-regular::before{content:"◇";font-style:normal}.fa-fingerprint::before{content:"◎"}.fa-chevron-up::before{content:"⌃"}.fa-arrow-right::before{content:"→"}.fa-bars::before{content:"☰"}.fa-rotate::before{content:"↻"}'});
 await page.evaluate(()=> {
   window.lastTab=null;
   document.querySelectorAll('[data-admin-tab]').forEach(b=>b.onclick=()=>window.lastTab=b.dataset.adminTab);
   window.obterSessaoAdminIsolada=async()=>({user:{id:'fixture',app_metadata:{role:'admin'}}});
   window.obterClienteAdminIsolado=()=>({
     functions:{invoke:async()=>({data:{data:Array(12).fill({})}})},
     from:(table)=>{const q={select(){return q},eq(){return q},order(){return q},limit(){return q},then(resolve){resolve({data:[],count:table==='admin_v2_content_state'?21:3})}};return q}
   });
   window.ArquivoVozStudio={render(){},renderPilot(p){p.textContent='Arquivo Voz — teste'}};
   window.ArquivoNarracao={render(p){p.textContent='Narração — teste'}};
 });
 await page.addScriptTag({path:path.join(repo,'admin-v2/legacy/js/admin-dashboard.js')});
 await page.locator('.admin-hub-metrics').waitFor();
 await page.evaluate(()=>{
   const nav=document.querySelector('.admin-hub-sidebar nav');
   const extras=document.createElement('div');extras.className='admin-v2-extra-nav';
   extras.innerHTML='<a href="./editorial/"><i class="fa-solid fa-book-open"></i><span>Estúdio de livros</span></a><a href="./campanhas.html"><i class="fa-solid fa-calendar-days"></i><span>Campanhas temáticas</span></a><a href="./atlas.html"><i class="fa-solid fa-map-location-dot"></i><span>Atlas Criminal</span></a>';nav.append(extras);
   window.fixtureMetrics=document.createElement('section');fixtureMetrics.className='admin-hub-card admin-v2-registrations';fixtureMetrics.innerHTML='<h2>CADASTROS DE LEITORES</h2><p id="registration-summary">Total: 12 | Confirmadas: 10 | Pendentes: 2 | Últimos 7 dias: 2</p><button>Atualizar</button>';
   document.querySelector('[data-admin-hub-panel="overview"]').append(fixtureMetrics);
 });
 await page.addScriptTag({path:path.join(repo,'admin-v2/js/easy-navigation.js')});
 await page.evaluate(()=>window.ArquivoAdminEasyNav.init());
 await page.addScriptTag({path:path.join(repo,'admin-v2/js/admin-visual.js')});
 await page.evaluate(()=>window.ArquivoAdminVisual.init(document.querySelector('.admin-hub-shell'),window.fixtureMetrics));
 assert.equal(await page.locator('.as-glass-folder').count(),3);
 assert.equal(await page.locator('.admin-hub-metrics button').count(),4);
 assert.equal(await page.locator('.as-orbit-node').count(),4);
 const sidebarVisible=await page.locator('[data-admin-hub-view="overview"]').evaluate(node=>{
   const r=node.getBoundingClientRect();
   const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
   return r.top>=0 && r.bottom<=innerHeight && (hit===node || node.contains(hit));
 });
 assert.equal(sidebarVisible,true,'menu desktop deve ficar visível e clicável sem rolar a página');
 await page.screenshot({path:path.join(output,'desktop.png')});
 await page.getByRole('button',{name:'Abrir pasta Acervo criminal'}).click();
 assert.equal(await page.locator('.as-glass-folder.is-open').count(),1);
 assert.equal(await page.getByRole('button',{name:'Fechar pasta Acervo criminal'}).getAttribute('aria-expanded'),'true');
 await page.waitForTimeout(100);
 const openFiles=page.locator('.as-glass-folder.is-open .as-folder-file');
 assert.equal(await openFiles.count(),3);
 assert.equal(await openFiles.evaluateAll(nodes=>nodes.every(node=>getComputedStyle(node).opacity==='1' && node.getBoundingClientRect().height>0)),true);
 await page.screenshot({path:path.join(output,'pasta-aberta.png')});
 await page.locator('.as-glass-folder.is-open').getByRole('button',{name:'Dossiês',exact:true}).click();
 assert.equal(await page.evaluate(()=>window.lastTab),'dossies');
 assert.equal(await page.locator('[data-admin-hub-panel="content"]').isVisible(),true);
 await page.locator('[data-admin-hub-view="overview"]').click();
 await page.getByRole('button',{name:'Agenda',exact:true}).click();
 assert.equal(await page.locator('.as-orbit-value strong').innerText(),'21');
 await page.getByRole('button',{name:'Abrir módulo'}).click();
 assert.equal(await page.locator('[data-admin-hub-panel="schedule"]').isVisible(),true);
 await page.locator('[data-admin-hub-view="overview"]').click();
 await page.locator('.admin-hub-refresh').click();
 await page.locator('.as-glass-folder').first().waitFor();
 await page.waitForFunction(()=>document.querySelector('#registration-summary')?.closest('[data-admin-hub-panel=overview]'));
 assert.equal(await page.locator('.as-glass-folder').count(),3);
 assert.equal(await page.locator('#registration-summary').count(),1);
 // Narrow viewport / touch drawer / no horizontal overflow
 await page.setViewportSize({width:390,height:844});
 await page.waitForTimeout(250);
 await page.screenshot({path:path.join(output,'mobile.png')});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
 const scroll=page.locator('.admin-hub-panels');
 await scroll.evaluate(node=>node.scrollTop=node.scrollHeight);
 await page.waitForTimeout(100);
 await page.screenshot({path:path.join(output,'mobile-fluxo.png')});
 assert.equal(await scroll.evaluate(node=>node.scrollTop>0),true);
 assert.equal(await page.locator('#registration-summary').evaluate(node=>node.getBoundingClientRect().bottom<=innerHeight),true);
 await scroll.evaluate(node=>node.scrollTop=0);
 assert.equal(await page.locator('.admin-hub-sidebar').evaluate(e=>e.inert),true);
 await page.getByRole('button',{name:'Abrir menu'}).click();
 assert.equal(await page.locator('.admin-hub-sidebar').evaluate(e=>e.inert),false);
 await page.getByRole('button',{name:'Fechar menu'}).click({position:{x:380,y:20}});
 assert.equal(await page.locator('.admin-hub-sidebar').evaluate(e=>e.inert),true);
 assert.deepEqual(errors,[]);
 console.log('Desktop e celular: pastas, módulos, métricas, refresh, menu, sem overflow/erros JavaScript: OK');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
