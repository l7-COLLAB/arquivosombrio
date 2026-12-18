import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const page = read('admin-v2/index.html');
const nav = read('admin-v2/js/easy-navigation.js');
const assist = read('admin-v2/js/content-assist.js');
const legacyHub = read('admin-v2/legacy/js/admin-dashboard.js');
const legacyEditor = read('admin-v2/legacy/js/script.js');

test('scripts do painel são sintaticamente válidos', () => {
  for (const [file, code] of [
    ['easy-navigation.js', nav],
    ['content-assist.js', assist],
    ['admin-dashboard.js', legacyHub],
    ['legacy/script.js', legacyEditor],
  ]) {
    assert.doesNotThrow(() => new vm.Script(code, { filename: file }));
  }
});

test('acesso administrativo é verificado antes de montar os módulos', () => {
  const auth = page.indexOf('obterSessaoAdminIsolada()');
  const role = page.indexOf('arquivo-admin-verified-at');
  const mount = page.indexOf('await abrirPainelAdmin(sessao)');
  const navLoad = page.indexOf('await load("a busca de funções"');
  const contentLoad = page.indexOf('await load("o guia do editor');
  assert.ok(auth >= 0 && role > auth && mount > role);
  assert.ok(navLoad > mount && contentLoad > navLoad);
  assert.match(legacyHub, /app_metadata\?\.role\s*!==\s*"admin"/);
});

test('navegação tem saída segura sem alterar operações de edição', () => {
  assert.match(page, /easy-navigation\.css\?v=1/);
  assert.match(page, /content-assist\.css\?v=1/);
  assert.match(nav, /dataset\.easyNavReady/);
  assert.match(nav, /data-admin-hub-view/);
  assert.match(nav, /function update\(\)/);
  assert.match(nav, /keydown/);
  assert.match(assist, /dataset\.contentToolsReady/);
  assert.match(assist, /admin-content-search/);
  assert.match(assist, /admin-content-order/);
  assert.match(assist, /admin-content-tracking/);
  assert.doesNotMatch(nav + assist, /\.functions\.invoke\s*\(|\.from\s*\(\s*['"]/);
});

test('editor mantém ações originais e suas categorias', () => {
  for (const token of [
    'data-admin-tab="dossies"',
    'data-admin-tab="diarios"',
    'data-admin-tab="pericias"',
    'id="admin-content-search"',
    'id="admin-content-order"',
    'data-admin-create="dossies"',
    'data-admin-create="pericias"',
    'status_publicacao',
  ]) assert.ok(legacyEditor.includes(token), 'Ausente: ' + token);
  assert.match(assist, /Rascunho: ainda não publicado/);
  assert.match(assist, /ausência de etiqueta não comprova publicação/);
});

test('modo de manutenção está desativado e novels não são importadas pela UI de QA', () => {
  const workflow = read('.github/workflows/deploy-pages.yml');
  assert.match(workflow, /MAINTENANCE_MODE: 'false'/);
  assert.doesNotMatch(page, /\.\.\/css\/novels\.css/);
  assert.doesNotMatch(nav + assist, /novels\.html/);
});


test('reformulação visual é carregada após a autenticação, sem novas operações de dados', () => {
  const visual = read('admin-v2/js/admin-visual.js');
  const css = read('admin-v2/css/admin-visual.css');
  assert.doesNotThrow(() => new vm.Script(visual, { filename: 'admin-visual.js' }));
  assert.match(page, /admin-visual\.css\?v=/);
  assert.ok(page.indexOf('await load("o visual administrativo"') > page.indexOf('await abrirPainelAdmin(sessao)'));
  assert.match(page, /ArquivoAdminVisual\?\.init\(hub,metrics\)/);
  assert.doesNotMatch(visual, /\.functions\.invoke\s*\(|\.from\s*\(\s*[\x27\x22]|fetch\s*\(|localStorage|sessionStorage/);
  for (const token of ['data-admin-tab','data-admin-hub-view','aria-expanded','aria-pressed','MutationObserver','registrations.parentElement']) assert.ok(visual.includes(token), token);
  for (const token of ['.as-glass-folder','.as-orbit-node','backdrop-filter','prefers-reduced-motion:reduce','max-width:700px']) assert.ok(css.includes(token), token);
  assert.match(css, /--as-admin-red:#ff535a/);
  assert.match(css, /--as-admin-yellow:#ffcf39/);
  assert.match(css, /--as-admin-ice:#9bdeff/);
});

test('painel diário evita atalhos duplicados e mantém acesso opcional às funções secundárias', () => {
  const visual = read('admin-v2/js/admin-visual.js');
  const css = read('admin-v2/css/admin-visual.css');
  assert.match(visual,/primaryViews = new Set\(\["overview", "content", "schedule", "voiceStudio"\]\)/);
  assert.match(visual,/primaryLinks = new Set\(\["\.\/editorial\/", "\.\/campanhas\.html"\]\)/);
  assert.match(visual,/as-secondary-nav/);
  assert.match(visual,/syncSecondarySearch/);
  assert.match(visual,/legacyNarration\.onclick = \(\) => metrics\.narration\.click\(\)/);
  assert.match(visual,/as-overview-details/);
  assert.match(visual,/\["users", "community", "content", "narration"\]/);
  assert.doesNotMatch(visual,/label:"Produção editorial"/);
  assert.match(css,/as-secondary-nav:not\(\[open\]\)/);
  assert.match(css,/as-overview-details:not\(\[open\]\)/);
});
