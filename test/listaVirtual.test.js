'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { criar } = require('../src/shared/listaVirtual');
const C = require('../src/shared/cargaCompartilhada');
const lista = n => Array.from({ length: n }, (_, id) => ({ id: String(id) }));
function modelo(n) { const m = criar({ chave: i => i.id, estimar: () => 50 }); m.definir(lista(n)); return m; }
test('lista virtual limita janela de dez mil itens e localiza os extremos', () => {
  const m = modelo(10000);
  assert.equal(m.total(), 500000);
  assert.deepEqual(m.janela(0, 250), { inicio: 0, fim: 10 });
  assert.deepEqual(m.janela(499750, 250), { inicio: 9991, fim: 10000 });
  assert.equal(m.indiceEm(-10), 0); assert.equal(m.indiceEm(Infinity), 9999);
  assert.equal(m.rolarPara('9999', 0, 250), 499750);
  assert.equal(m.rolarPara('0', 499750, 250), 0);
  assert.equal(m.rolarPara('ausente', 100, 250), 100);
});
test('alturas medidas preservam os limites com linhas variáveis e ignoram medidas inválidas', () => {
  const m = modelo(4);
  assert(m.medir([['0', 100], ['2', 75], ['ausente', 500], ['1', 0]]));
  assert.equal(m.total(), 275); assert.equal(m.topo(2), 150);
  assert.equal(m.indiceEm(99), 0); assert.equal(m.indiceEm(100), 1);
  assert.equal(m.indiceEm(225), 3); assert(!m.medir([['2', 75.2]]));
  assert.equal(m.rolarPara('2', 50, 100), 125);
  m.definir([{ id: '2' }, { id: '0' }]); assert.equal(m.total(), 175);
  m.definir([{ id: '2' }, { id: '0' }], true); assert.equal(m.total(), 100);
  m.definir([]); assert.equal(m.total(), 0); assert.deepEqual(m.janela(100, 400), { inicio: 0, fim: 0 });
});
test('janela inclui todas as linhas que cruzam o visor após medição e reordenação', () => {
  const m = modelo(300), itens = lista(300).reverse(); m.definir(itens);
  m.medir(itens.map((i, n) => [i.id, 20 + n % 80]));
  for (let topo = 0; topo < m.total(); topo += 73) {
    const j = m.janela(topo, 240, 0);
    assert(m.topo(j.inicio) <= topo);
    assert(m.topo(j.fim) >= Math.min(topo + 240, m.total()));
  }
});
const adiar = () => { let resolver; const promessa = new Promise(r => { resolver = r; }); return { promessa, resolver }; };
test('cargas simultâneas compartilham leitura e combinam o pedido de seleção', async () => {
  const espera = adiar(), aplicados = []; let leituras = 0;
  const c = C.criar({ ler: () => { leituras++; return espera.promessa; }, aplicar: (d, p) => aplicados.push([d, p]) });
  const a = c.carregar({ origem: 'oficial' }), b = c.carregar({ selecionarTrigger: ';teste' });
  assert.equal(a, b); await Promise.resolve(); assert.equal(leituras, 1);
  espera.resolver('catálogo'); await a;
  assert.deepEqual(aplicados, [['catálogo', { origem: 'oficial', selecionarTrigger: ';teste' }]]);
});
test('notificação durante leitura descarta resultado antigo e aplica somente o mais recente', async () => {
  const espera = adiar(), aplicados = []; let leituras = 0;
  const c = C.criar({ ler: () => ++leituras === 1 ? espera.promessa : 'novo', aplicar: d => aplicados.push(d) });
  const a = c.carregar(); await Promise.resolve(); c.invalidar(); c.carregar(); espera.resolver('antigo'); await a;
  assert.equal(leituras, 2); assert.deepEqual(aplicados, ['novo']);
});
test('notificação durante aplicação pede nova leitura e falha não bloqueia próximas cargas', async () => {
  let leituras = 0; const aplicados = [];
  const c = C.criar({ ler: () => ++leituras, aplicar: d => { aplicados.push(d); if (d === 1) c.invalidar(); } });
  await c.carregar(); assert.deepEqual(aplicados, [1, 2]);
  let falhar = true;
  const outro = C.criar({ ler: () => { if (falhar) throw Error('indisponível'); return 3; }, aplicar: d => aplicados.push(d) });
  await assert.rejects(outro.carregar(), /indisponível/); falhar = false; await outro.carregar(); assert.equal(aplicados.at(-1), 3);
});
