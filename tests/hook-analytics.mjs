import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
function harness(){
  const timers=new Map(), storage=new Map(), wEvents={}, dEvents={}, sent=[];
  let counter=0, now=0, intersection, mutation;
  const path="https://arquivosombrio.net.br/index.html";
  const fixture=(selector,href,hook,id)=>{
    const title={textContent:hook,isConnected:true};
    const link={href,matches:s=>s===selector,querySelector:()=>title,closest:s=>s==="[data-case-id]"&&id?{dataset:{caseId:id}}:s.includes(selector)?link:null};
    return {title,link};
  };
  const d=fixture("#grid-casos .case-card[data-case-id] .case-card-link","https://arquivosombrio.net.br/dossies/caso-isabella-nardoni.html","Caso conhecido: detalhe verificável","2");
  const g=fixture("#home-daily-feed .home-daily-card","https://arquivosombrio.net.br/arquivo/garimpo-4.html","Registro conhecido: detalhe investigativo");
  const hero=fixture("#hero-editorial-dossie","https://arquivosombrio.net.br/caso.html?id=3","Destaque: outra versão documental");
  const links=[d.link,g.link,hero.link];
  const document={readyState:"complete",hidden:false,querySelectorAll:()=>links,querySelector:()=>({}),addEventListener:(k,f)=>dEvents[k]=f};
  const window={IntersectionObserver:true,MutationObserver:true,addEventListener:(k,f)=>wEvents[k]=f};
  const context=vm.createContext({window,document,location:new URL(path),URL,localStorage:{getItem:k=>storage.get(k)},crypto:{randomUUID:()=>"af313f9b-a57d-4d83-b4cb-c366b9677777"},IntersectionObserver:class{constructor(f){intersection=f;}observe(){}unobserve(){}disconnect(){}},MutationObserver:class{constructor(f){mutation=f;}observe(){}disconnect(){}},navigator:{sendBeacon:()=>false},fetch:async(_,o)=>{sent.push(...JSON.parse(o.body));return {ok:true};},setTimeout:(f,ms)=>{timers.set(++counter,{f,at:now+ms});return counter;},clearTimeout:i=>timers.delete(i),console,Blob});
  function advance(ms){
    const end=now+ms;while(true){const next=[...timers.entries()].filter(([,x])=>x.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;timers.delete(next[0]);now=next[1].at;next[1].f();}now=end;
  }
  vm.runInContext(read("js/hook-analytics.js"),context);
  return {d,g,hero,document,storage,sent,advance,visibility:(item,ratio)=>intersection([{target:item.title,isIntersecting:ratio>0,intersectionRatio:ratio}]),consent:()=>wEvents["arquivo:analytics-preference"](),change:()=>mutation(),click:(item,trusted=true)=>dEvents.click({isTrusted:trusted,type:"click",button:0,target:item.link})};
}
test("consent, visible title dwell time, deduplication, exact hook, surfaces and revoke",()=>{
  const h=harness();h.visibility(h.d,1);h.advance(3000);assert.equal(h.sent.length,0);
  h.storage.set("arquivo_analytics_consent_v1","yes");h.consent();h.visibility(h.d,1);h.advance(3000);assert.equal(h.sent.length,0);
  h.storage.set("arquivo_hook_analytics_consent_v1","yes");h.consent();
  h.visibility(h.d,.49);h.advance(3000);assert.equal(h.sent.length,0);
  h.visibility(h.d,1);h.advance(700);h.visibility(h.d,0);h.advance(3000);assert.equal(h.sent.length,0);
  h.visibility(h.d,.75);h.advance(1000);h.advance(1500);
  assert.equal(h.sent.length,1);assert.equal(h.sent[0].clicked,false);assert.equal(h.sent[0].surface,"home_dossies");assert.equal(h.sent[0].case_id,"2");
  h.click(h.d,false);assert.equal(h.sent.length,1);
  h.click(h.d);h.click(h.d);assert.equal(h.sent.length,2);assert.equal(h.sent[1].clicked,true);assert.equal(h.sent[0].view_id,h.sent[1].view_id);
  h.d.title.textContent="Caso conhecido: uma nova versão do título";h.change();h.advance(80);h.click(h.d);
  assert.equal(h.sent[2].hook,"Caso conhecido: uma nova versão do título");
  h.click(h.g);assert.equal(h.sent[3].surface,"home_garimpo");assert.equal(h.sent[3].case_id,"4");
  h.click(h.hero);assert.equal(h.sent[4].surface,"home_destaque");assert.equal(h.sent[4].case_id,"3");
  h.storage.set("arquivo_analytics_consent_v1","no");h.consent();h.d.title.textContent="Caso conhecido: sem autorização";h.click(h.d);h.advance(2000);assert.equal(h.sent.length,5);
});
test("hidden page cancels a visibility timer",()=>{
 const h=harness();h.storage.set("arquivo_analytics_consent_v1","yes");h.storage.set("arquivo_hook_analytics_consent_v1","yes");h.consent();h.visibility(h.d,1);h.advance(600);h.document.hidden=true;h.advance(3000);assert.equal(h.sent.length,0);
});
test("all target pages load both updated privacy notice and tracking, and admin page has responsive sizing",()=>{
 for(const p of ["index.html","dossies.html","garimpo.html"]){assert.match(read(p),/reader-analytics\.js\?v=hook-consent/);assert.match(read(p),/hook-analytics\.js\?v=20261230/);}
 assert.match(read("admin-v2/index.html"),/href="\.\/ganchos\.html"/);
 assert.match(read("admin-v2/css/hook-analytics.css"),/@media\(max-width:680px\)/);
 assert.match(read("admin-v2/css/hook-analytics.css"),/overflow-x:auto/);
 assert.doesNotThrow(()=>new vm.Script(read("admin-v2/js/hook-analytics.js")));
});
test("admin report weighted totals, CTR ranking, search and minimum sample",async()=>{
 class Node {
   constructor(){this.children=[];this.listeners={};this.dataset={};this.textContent="";this.value="";this.checked=false;}
   append(...items){this.children.push(...items);}
   replaceChildren(...items){this.children=items.flatMap(i=>i.children);}
   addEventListener(k,f){this.listeners[k]=f;}
 }
 const nodes=new Map(), get=id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id);};
 get("hook-days").value="30";get("hook-sort").value="ctr";
 const button=new Node();get("hook-filters").querySelector=()=>button;get("hook-filters").querySelectorAll=()=>[];
 const data=[{editoria:"dossies",case_id:2,hook:"Caso A: título",impressions:100,clicks:25,ctr:25},{editoria:"garimpo",case_id:4,hook:"Caso B: título",impressions:5,clicks:5,ctr:100},{editoria:"garimpo",case_id:5,hook:"Caso C: título",impressions:50,clicks:5,ctr:10}];
 const ctx=vm.createContext({document:{getElementById:get,createElement:()=>new Node(),createDocumentFragment:()=>new Node()},Intl,Date,console,sessionStorage:{getItem:k=>k==="arquivo-admin-verified-user"?"admin":String(Date.now())},obterSessaoAdminIsolada:async()=>({user:{id:"admin"}}),obterClienteAdminIsolado:()=>({rpc:()=>({range:async()=>({data})})})});
 vm.runInContext(read("admin-v2/js/hook-analytics.js"),ctx);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(get("hook-impressions").textContent,"155");assert.equal(get("hook-clicks").textContent,"35");assert.equal(get("hook-ctr").textContent,"22,58%");
 assert.equal(get("hook-rows").children[0].children[0].children[0].textContent,"Caso A: título");
 get("hook-ready").checked=true;get("hook-ready").listeners.change();assert.equal(get("hook-rows").children.length,2);
 get("hook-search").value="Caso C";get("hook-search").listeners.input();assert.equal(get("hook-rows").children.length,1);
});
