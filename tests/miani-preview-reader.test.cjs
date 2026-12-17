"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = name => fs.readFileSync(path.join(__dirname,"../edicoes",name),"utf8");
test("Amostras e leitor pago usam os mesmos ajustes",()=>{
 const paid=read("leitura-online.html");
 const dialog=html=>html.match(/<dialog id="digital-reader"[\s\S]*?<\/dialog>/)[0];
 for(const slug of ["os-dias-de-outubro","fora-da-planta"]){
  const sample=read("ler-"+slug+".html");
  assert.deepEqual([...sample.matchAll(/<section class="chapter" id="(cap\d+)"/g)].map(m=>m[1]),["cap0","cap1","cap2","cap3"]);
  assert.equal(dialog(sample).replace("Progresso da prévia","Progresso"),dialog(paid));
  assert.match(sample,/miani-reader\.css\?v=1/);
  assert.match(sample,/miani-reader\.js\?v=1/);
  assert.match(sample,/miani-preview\.js\?v=1/);
 }
 assert.match(paid,/miani-reader\.css\?v=1/);
 assert.match(paid,/miani-reader\.js\?v=1/);
 assert.match(read("miani-reader.js"),/miani-reader-v1/);
 assert.match(read("leitura-online.js"),/window\.MianiReader\.init\(reader\)/);
});
test("Amostra não consulta o conteúdo reservado nem grava o progresso da conta",()=>{
 const preview=read("miani-preview.js");
 assert.doesNotMatch(preview,/supabase|\.rpc\(|miani-section:|miani_reader|miani-device-v1/);
 assert.match(preview,/miani-preview-position:/);
 assert.match(preview,/if \(chapters\.length !== 4\) return/);
 assert.match(preview,/Math\.min\(3,/);
 assert.match(preview,/el\("next"\)\.disabled=current===3/);
 assert.match(preview,/#leitura > \.cta/);
 assert.match(read("leitura-online.js"),/client\.rpc\("miani_reader",params\(\)\)/);
});
