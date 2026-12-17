const {chromium, devices}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
(async()=>{
 const browser=await chromium.launch({headless:true});
 fs.mkdirSync("screenshots",{recursive:true});
 for(const [name,options] of [
  ["desktop",{viewport:{width:1366,height:768}}],
  ["iphone-13",devices["iPhone 13"]],
  ["android-360",{viewport:{width:360,height:800},deviceScaleFactor:2,isMobile:true,hasTouch:true}]
 ]){
  for(const slug of ["os-dias-de-outubro","fora-da-planta"]){
   const ctx=await browser.newContext(options);
   const p=await ctx.newPage();
   const errors=[];p.on("pageerror",e=>errors.push(e.message));
   await p.goto("https://arquivosombrio.net.br/edicoes/ler-"+slug+".html",{waitUntil:"domcontentloaded"});
   const root=p.locator("#digital-reader");
   await p.locator("#digital-reader[open]").waitFor();
   assert.equal(await p.locator("#page option").count(),4);
   assert.equal(await p.locator("#prev").isDisabled(),true);
   assert.equal(await p.locator("#prose h2").textContent(),"Prólogo");
   const layout=()=>p.evaluate(()=>{
    const root=document.querySelector("#digital-reader"),v=innerWidth;
    return {width:v,height:innerHeight,overflow:root.scrollWidth>root.clientWidth+1,visible:[...root.querySelectorAll("header button,header summary,footer button,footer select")].filter(x=>x.getBoundingClientRect().width).every(x=>{const r=x.getBoundingClientRect();return r.left>=-1&&r.right<=v+1&&r.top>=-1&&r.bottom<=innerHeight+1;})};
   });
   const initial=await layout();
   assert.equal(initial.overflow,false);assert.equal(initial.visible,true);
   await p.screenshot({path:"screenshots/"+name+"-"+slug+"-reader.png"});
   await p.locator("#digital-reader summary").click();
   await p.selectOption("#theme","paper");
   await p.selectOption("#font","Verdana");
   await p.selectOption("#spacing","wide");
   await p.locator("#size").fill("1.5");
   assert.equal(await root.getAttribute("data-theme"),"paper");
   assert.equal(await p.locator("#prose").evaluate(e=>getComputedStyle(e).fontSize),"24px");
   const settings=await layout();assert.equal(settings.overflow,false);
   const panel=await p.locator("#digital-reader details").boundingBox();
   assert.ok(panel.x>=0&&panel.x+panel.width<=initial.width+1&&panel.y+panel.height<=initial.height+1);
   await p.screenshot({path:"screenshots/"+name+"-"+slug+"-settings.png"});
   await p.locator("#digital-reader summary").click();
   await p.locator("#focus-mode").click();
   assert.equal(await p.locator("#digital-reader details").isVisible(),false);
   await p.locator("#focus-mode").click();
   await p.locator("#next").click();
   assert.equal(await p.locator("#prose h2").textContent(),"Capítulo 1");
   await p.locator("#prev").click();
   assert.equal(await p.locator("#prose h2").textContent(),"Prólogo");
   await p.selectOption("#page","3");
   assert.equal(await p.locator("#next").isDisabled(),true);
   assert.equal(await p.locator(".preview-end a").count(),2);
   await p.reload({waitUntil:"domcontentloaded"});
   await p.locator("#digital-reader[open]").waitFor();
   assert.equal(await p.locator("#page").inputValue(),"3");
   assert.equal(await root.getAttribute("data-theme"),"paper");
   await p.locator("#digital-reader summary").click();
   await p.locator("#reset").click();
   assert.equal(await root.getAttribute("data-theme"),"archive");
   await p.locator("#digital-reader summary").click();
   await p.locator("#digital-close").click();
   assert.equal(await root.isVisible(),false);
   await p.locator("#preview-open").click();
   assert.equal(await p.locator("#page").inputValue(),"3");
   assert.deepEqual(errors,[]);
   console.log("PASS",name,slug,JSON.stringify({initial,settings,panel}));
   await ctx.close();
  }
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
