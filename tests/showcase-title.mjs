import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {tituloVitrineValido} from '../admin-v2/js/showcase-title.js';
import {compileDossierForPublic} from '../admin-v2/js/publication.js';
import {compileGarimpoForPublic} from '../admin-v2/js/publication-garimpo.js';
const valid='Madeleine McCann: desapareceu durante as férias e nunca foi localizada';
test('padrão do gancho exige nome, dois-pontos, conteúdo e até 120 caracteres',()=>{
 assert.equal(tituloVitrineValido(valid),true);
 for(const x of ['',null,'Sem gancho','Caso: curto','Caso: conteúdo — inadequado','Caso: '+ 'x'.repeat(120)])assert.equal(tituloVitrineValido(x),false);
});
test('compiladores preservam título e slug e exigem gancho editorial',()=>{
 const base={titulo:'Título documental',slug:'titulo-documental',resumo:'Resumo',conteudo:'Relato',imagem_capa:'https://example.org/img.jpg',fontes:[{titulo:'Fonte',url:'https://example.org'}]};
 for(const compile of [compileDossierForPublic,compileGarimpoForPublic]){
  assert.ok(compile(base).errors.some(e=>e.includes('título de vitrine')));
  const r=compile({...base,titulo_vitrine:valid});
  assert.equal(r.row.titulo,base.titulo);
  assert.equal(r.row.slug,base.slug);
  assert.equal(r.row.titulo_vitrine,valid);
  assert.equal(r.errors.length,0);
 }
});
test('vitrine dinâmica prioriza o campo do registro sobre a manchete do catálogo antigo',()=>{
 const ctx={window:{},document:{getElementById:()=>({textContent:JSON.stringify({Casos:[{id:1,titulo:'Título',__card_title:'Gancho antigo'}]})})},console};
 vm.runInNewContext(fs.readFileSync(new URL('../js/public-listings.js',import.meta.url),'utf8'),ctx);
 assert.equal(ctx.window.ArquivoListagens.cardTitle('Casos',{id:1,titulo:'Título',titulo_vitrine:valid}),valid);
 assert.equal(ctx.window.ArquivoListagens.cardTitle('Casos',{id:1,titulo:'Título'}),'Gancho antigo');
 assert.equal(ctx.window.ArquivoListagens.cardTitle('Casos',{id:2,titulo:'Novo',titulo_vitrine:valid}),valid);
});
