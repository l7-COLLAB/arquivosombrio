const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');
const sql=read('supabase/migrations/20261104173837_atlas_reservar_notas_editoriais_e_incluir_especiais.sql');
const js=read('js/atlas-criminal.js');
const html=read('atlas.html');
test('RLS pública só permite visualizar localidades a pessoas anônimas',()=>{
 assert.match(sql,/drop policy if exists "Atlas apenas localidades publicadas"/);
 assert.match(sql,/for select to anon using/i);
 assert.match(sql,/for select to anon using\s*\(\s*reviewed and is_active/i);
 assert.match(sql,/revoke select on public\.case_atlas_locations from anon/i);
});
test('Notas e referências editoriais não são concedidas à API anônima',()=>{
 const privilege=sql.match(/grant select\s*\(([\s\S]*?)\)\s*on public\.case_atlas_locations to anon/i);
 assert.ok(privilege,'Faltou concessão por coluna para anon');
 assert.doesNotMatch(privilege[1],/review_note|review_reference|reviewed_at/i);
 assert.match(sql,/with\s*\(security_invoker\s*=\s*true\)/);
});
test('Casos especiais publicados agora participam do atlas',()=>{
 assert.match(sql,/create or replace view public\.case_atlas_public/);
 assert.doesNotMatch(sql,/not ilike 'especial%'/i);
 assert.match(sql,/g\.status_publicacao='publicado'/);
 assert.match(sql,/g\.publicado_em is null or g\.publicado_em<=now\(\)/);
});
test('Pesquisa textual recentraliza o mapa',()=>{
 assert.match(js,/fields\.search\.addEventListener\('input',\s*\(\)\s*=>\s*\{[\s\S]*?const matching = locationMatches\(\);[\s\S]*?fitItems\(matching\)/);
 assert.match(html,/\/js\/atlas-criminal\.js\?v=\d+/);
});
test('Não se expõem notas ou endereços pessoais no dataset público',()=>{
 assert.doesNotMatch(js,/review_note|review_reference|exact_address|navigator\.geolocation/);
 assert.match(js,/from\s*['"]?case_atlas_public|rest\/v1\/case_atlas_public/);
});
test('Globo nativo usa cartografia local e mantém navegação por teclado',()=>{
 const globe=read('js/atlas-globe.js');const land=read('js/atlas-globe-land.js');
 assert.match(html,/atlas-globe-land\.js\?v=\d+/);
 assert.match(html,/atlas-globe\.js\?v=\d+/);
 assert.doesNotMatch(html,/leaflet|tile\.openstreetmap/);
 assert.match(globe,/ArrowLeft/);
 assert.match(globe,/prefers-reduced-motion/);
 const vm=require('node:vm');
 const ctx=vm.createContext({window:{}});
 vm.runInContext(land,ctx);
 assert.ok(ctx.window.ATLAS_LAND_DOTS.length>4000);
 vm.runInContext(globe,ctx);
 const result=ctx.window.atlasGlobeAverage([{latitude:0,longitude:179},{latitude:0,longitude:-179}]);
 assert.ok(Math.abs(Math.abs(result[1])-180)<1);
});
test('Filtros, paginação e contagens usam registros do acervo',()=>{
 assert.match(html,/id="atlas-type"/);assert.match(html,/id="atlas-period"/);
 assert.match(js,/uniqueCases\.slice\(0,visibleLimit\)/);
 assert.match(js,/source_type \+ ':' \+ item\.source_id/);
 assert.match(js,/Mistério investigativo/);
});
