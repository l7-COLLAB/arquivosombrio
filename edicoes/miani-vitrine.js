"use strict";
// Vitrine MIANI — etapa de layout.
// Pagamento (Mercado Pago) e resgate de código ainda NÃO estão ligados ao backend.
// Os botões só mostram mensagens; nada é cobrado nem liberado.
(function(){
  const dialog=document.getElementById("redeem-dialog");
  const openBtn=document.querySelector(".redeem-open");
  const input=document.getElementById("redeem-code");
  const status=document.querySelector(".redeem-status");
  const form=document.querySelector(".redeem-form");

  function setStatus(msg,kind){
    if(!status)return;
    status.textContent=msg;
    status.className="redeem-status"+(kind?" "+kind:"");
  }

  // Formata como MIANI-XXXX-XXXX enquanto a pessoa digita (sem letras ambíguas no código gerado).
  function formatCode(v){
    let raw=v.toUpperCase().replace(/[^A-Z0-9]/g,"");
    if(raw.startsWith("MIANI"))raw=raw.slice(5);
    raw=raw.slice(0,8);
    const parts=[raw.slice(0,4),raw.slice(4,8)].filter(Boolean);
    return parts.length?"MIANI-"+parts.join("-"):"";
  }

  if(openBtn&&dialog){
    openBtn.addEventListener("click",()=>{
      setStatus("");
      if(typeof dialog.showModal==="function")dialog.showModal();
      else dialog.setAttribute("open","");
      setTimeout(()=>input&&input.focus(),30);
    });
  }
  if(input){
    input.addEventListener("input",()=>{
      const pos=input.value.length;
      input.value=formatCode(input.value);
      if(pos>=input.value.length)input.setSelectionRange(input.value.length,input.value.length);
    });
  }
  if(form){
    form.addEventListener("submit",ev=>{
      if(ev.submitter&&ev.submitter.value==="cancel")return;
      ev.preventDefault();
      const code=input?input.value:"";
      if(!/^MIANI-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)){
        setStatus("Confira o código: ele tem o formato MIANI-XXXX-XXXX.","err");
        return;
      }
      setStatus("O resgate de códigos ainda está em preparação. Nenhum livro foi liberado.","");
    });
  }
  document.querySelectorAll(".format-buy").forEach(btn=>{
    btn.addEventListener("click",()=>{
      const small=btn.parentElement.querySelector(".format-small");
      if(small)small.textContent="Venda on-line em preparação. Em breve, Pix ou cartão pelo Mercado Pago.";
    });
  });
})();
