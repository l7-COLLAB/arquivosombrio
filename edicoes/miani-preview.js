"use strict";
(() => {
  const reader = document.querySelector("#digital-reader");
  if (!reader || !reader.showModal || !window.MianiReader) return;
  const chapters = [...document.querySelectorAll("#leitura > .chapter")].filter(c => /^cap[0-3]$/.test(c.id));
  if (chapters.length !== 4) return;
  const el = id => document.getElementById(id);
  const {settings} = MianiReader.init(reader);
  const {read,save} = MianiReader;
  const title = document.querySelector(".intro h1").textContent;
  const key = "miani-preview-position:"+document.body.dataset.book;
  const sheet=el("sheet"), prose=el("prose"), page=el("page");
  const labels = ["Prólogo","Capítulo 1","Capítulo 2","Capítulo 3"];
  let current=0;
  function remember() {
    if (!reader.open) return;
    const ratio=Math.max(0,Math.min(1,sheet.scrollTop/Math.max(1,sheet.scrollHeight-sheet.clientHeight)));
    save(key,{section:current,ratio});
  }
  function show(index,ratio=0) {
    current=Math.min(3,Math.max(0,Number.isInteger(index)?index:0));
    sheet.onscroll=null;
    page.value=String(current);
    el("prev").disabled=current===0;
    el("next").disabled=current===3;
    reader.querySelector("progress").value=(current+1)/chapters.length;
    const heading=document.createElement("h2");
    heading.textContent=labels[current];
    const chapter=chapters[current];
    prose.replaceChildren(heading);
    const date=chapter.querySelector(".chapter-heading h2:not(.chapter-number)");
    if(date){
      const subtitle=document.createElement("p");
      subtitle.className="preview-date";
      subtitle.textContent=date.textContent;
      prose.append(subtitle);
    }
    for(const paragraph of chapter.querySelectorAll(":scope > p")){
      const copy=paragraph.cloneNode(true);
      if(copy.textContent.trim()==="⁂") copy.style.textAlign="center";
      prose.append(copy);
    }
    if(current===3){
      const end=document.querySelector("#leitura > .cta").cloneNode(true);
      end.className="preview-end";
      prose.append(end);
    }
    sheet.scrollTop=Math.max(0,Math.min(1,Number(ratio)||0))*Math.max(0,sheet.scrollHeight-sheet.clientHeight);
    sheet.onscroll=remember;
    remember();
  }
  function open(index,ratio=0){
    if(reader.open) return;
    settings();
    reader.showModal();
    show(index,ratio);
    el("digital-reader-title").focus({preventScroll:true});
  }
  function close(){
    remember();
    sheet.onscroll=null;
    reader.querySelector("details").open=false;
    reader.close();
    el("preview-open").focus({preventScroll:true});
  }
  el("digital-reader-title").textContent=title+" · Prévia gratuita";
  page.replaceChildren(...labels.map((label,i)=>new Option(label,i)));
  el("prev").onclick=()=>show(current-1);
  el("next").onclick=()=>show(current+1);
  page.onchange=()=>show(Number(page.value));
  el("digital-close").onclick=close;
  reader.oncancel=e=>{e.preventDefault();close();};
  const reopen=el("preview-open");
  reopen.hidden=false;
  reopen.onclick=()=>{const saved=read(key);open(saved?.section,saved?.ratio);};
  document.querySelectorAll("#sumario a").forEach(link=>link.addEventListener("click",e=>{
    e.preventDefault();open(Number(link.hash.slice(4)));
  }));
  window.addEventListener("pagehide",remember);
  const hash=location.hash.match(/^#cap([0-3])$/);
  const saved=read(key);
  open(hash?Number(hash[1]):saved?.section,hash?0:saved?.ratio);
})();
