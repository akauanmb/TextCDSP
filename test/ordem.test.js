'use strict';

// Ordem manual da Biblioteca (Marco 22): o formato, a árvore com a ordem, o disco e a conferência do pedido da página.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { lerOrdem, serializarOrdem, mesmosFilhos, definirOrdemDaPasta, renomearNaOrdem } = require('../src/shared/ordem');
const { montarArvore, chaveDe, chaveDeOrdem, CHAVE_RAIZ } = require('../src/shared/arvore');
const { criarCaminhos } = require('../src/main/caminhos');
const { carregarBiblioteca, moverNaOrdem, restaurarOrdem, salvarPessoal, alternarFavorito } = require('../src/main/biblioteca');

const raiz = path.resolve(__dirname, '..');
const hoje = new Date(2026, 11, 3, 10, 0);

// ---------------------------------------------------------------------------
// Formato
// ---------------------------------------------------------------------------

test('lerOrdem: ausente ou vazio = ordem alfabética; o que foi gravado volta igual', () => {
  for (const vazio of [null, undefined, '', '  \n', '﻿']) assert.deepEqual(lerOrdem(vazio), { ordem: {}, invalido: false, mensagem: '' });
  const ordem = { ':raiz': ['pasta:B', 'pasta:A'], 'arquivo:A/x': ['snippet:A/x.yml::/b', 'snippet:A/x.yml::/a'] };
  assert.deepEqual(lerOrdem(serializarOrdem(ordem)), { ordem, invalido: false, mensagem: '' });
});

test('lerOrdem: arquivo danificado é ignorado (com o motivo), e repetidos numa lista ficam uma vez só', () => {
  for (const ruim of ['{', '[]', '{"versao":2,"ordem":{}}', '{"versao":1}', '{"versao":1,"ordem":[]}', '{"versao":1,"ordem":{"a":"b"}}', '{"versao":1,"ordem":{"a":[1]}}', '{"versao":1,"ordem":{"a":[""]}}']) {
    const r = lerOrdem(ruim);
    assert.equal(r.invalido, true, ruim);
    assert.deepEqual(r.ordem, {});
    assert.match(r.mensagem, /não foi apagado/);
  }
  assert.deepEqual(lerOrdem('{"versao":1,"ordem":{"p":["a","b","a"]}}').ordem, { p: ['a', 'b'] });
});

test('mesmosFilhos: só aceita exatamente os filhos de agora, sem repetição', () => {
  const atuais = ['a', 'b', 'c'];
  assert.equal(mesmosFilhos(atuais, ['c', 'a', 'b']), true);
  for (const ruim of [['a', 'b'], ['a', 'b', 'c', 'd'], ['a', 'a', 'b'], ['a', 'b', 'x'], 'abc', null, [1, 2, 3]]) assert.equal(mesmosFilhos(atuais, ruim), false, JSON.stringify(ruim));
});

test('definirOrdemDaPasta e renomearNaOrdem devolvem objetos novos', () => {
  const ordem = { p: ['a', 'b'] };
  assert.deepEqual(definirOrdemDaPasta(ordem, 'q', ['x']), { p: ['a', 'b'], q: ['x'] });
  assert.deepEqual(renomearNaOrdem(ordem, 'a', 'z'), { p: ['z', 'b'] });
  assert.deepEqual(ordem, { p: ['a', 'b'] });
});

// ---------------------------------------------------------------------------
// Árvore com a ordem
// ---------------------------------------------------------------------------

const s = (trigger, extra = {}) => ({ id: `x::${trigger}::0`, trigger, origem: 'oficial', arquivo: 'A/x.yml', pasta: 'A', categoria: 'A/x', ...extra });
const nomes = (nos) => nos.map((n) => n.nome);

test('árvore: sem ordem, a de sempre (alfabética); com ordem, a guardada', () => {
  const lista = [s('/a'), s('/b'), s('/c'), s('/z', { arquivo: 'B.yml', pasta: '', categoria: 'B' }), s('/p', { origem: 'pessoal', arquivo: 'pessoal.yml' })];
  const padrao = montarArvore(lista);
  assert.deepEqual(nomes(padrao), ['A', 'B', 'Pessoal']);
  const arquivo = padrao[0].filhos[0];
  assert.deepEqual(nomes(arquivo.filhos), ['/a', '/b', '/c']);

  const ordem = {
    [CHAVE_RAIZ]: ['pasta::pessoal', 'arquivo:B', 'pasta:A'],
    [chaveDe(arquivo)]: ['snippet:A/x.yml::/c', 'snippet:A/x.yml::/a', 'snippet:A/x.yml::/b'],
  };
  const r = montarArvore(lista, [], ordem);
  assert.deepEqual(nomes(r), ['Pessoal', 'B', 'A']);
  assert.deepEqual(nomes(r[2].filhos[0].filhos), ['/c', '/a', '/b']);
});

test('árvore: item novo (fora da lista guardada) vai para o fim; chave que sumiu não atrapalha', () => {
  const lista = [s('/a'), s('/b'), s('/c'), s('/novo')];
  const ordem = { 'arquivo:A/x': ['snippet:A/x.yml::/sumiu', 'snippet:A/x.yml::/c', 'snippet:A/x.yml::/b', 'snippet:A/x.yml::/a'] };
  assert.deepEqual(nomes(montarArvore(lista, [], ordem)[0].filhos[0].filhos), ['/c', '/b', '/a', '/novo']);
});

test('árvore: Favoritos fica sempre no topo, mesmo com ordem na raiz', () => {
  const lista = [s('/a'), s('/z', { arquivo: 'B.yml', pasta: '', categoria: 'B' })];
  const r = montarArvore(lista, ['x::/z::0'], { [CHAVE_RAIZ]: ['arquivo:B', 'pasta:A'] });
  assert.deepEqual(nomes(r), ['Favoritos', 'B', 'A']);
});

test('chaveDeOrdem: o atalho ORIGINAL do oficial (não muda se a pessoa trocou o atalho); o id não entra', () => {
  const folha = (snippet) => ({ tipo: 'snippet', snippet });
  assert.equal(chaveDeOrdem(folha(s('/novo', { triggerOriginal: '/antigo' }))), 'snippet:A/x.yml::/antigo');
  assert.equal(chaveDeOrdem(folha(s('/p', { origem: 'pessoal', arquivo: 'pessoal.yml', triggerOriginal: '/outro' }))), 'snippet:pessoal.yml::/p');
  assert.equal(chaveDeOrdem({ tipo: 'pasta', caminho: 'A' }), 'pasta:A');
});

// ---------------------------------------------------------------------------
// Disco e o pedido da página (processo principal)
// ---------------------------------------------------------------------------

const bloco = (trigger) => `  - trigger: "${trigger}"\n    label: "R"\n    replace: "t"\n`;
const yml = (...blocos) => `matches:\n${blocos.join('')}`;

function ambiente(t, { oficiais = {}, pessoal = 'matches: []\n' } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'textcdsp-ordem-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const caminhos = criarCaminhos({ empacotado: false, appPath: raiz, userData: path.join(base, 'dados') });
  caminhos.docsNativos = path.join(base, 'docs-nativos');
  fs.mkdirSync(caminhos.oficial, { recursive: true });
  for (const [nome, conteudo] of Object.entries(oficiais)) {
    const destino = path.join(caminhos.oficial, nome);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, conteudo);
  }
  fs.writeFileSync(caminhos.pessoalYml, pessoal);
  return caminhos;
}

const OFICIAIS = { 'A/x.yml': yml(bloco('/a'), bloco('/b'), bloco('/c')), 'B.yml': yml(bloco('/z')) };
const arvoreDe = async (caminhos) => {
  const r = await carregarBiblioteca(caminhos, { agora: hoje });
  return montarArvore(r.snippets, r.favoritos, r.ordem, r.pastasOficiais || []);
};

test('mover considera também as pastas vazias trazidas do Drive', async (t) => {
  const caminhos = ambiente(t);
  fs.mkdirSync(caminhos.docsNativos);
  fs.writeFileSync(path.join(caminhos.docsNativos, 'indice.json'), JSON.stringify({ versao: 1, itens: [], pastasBiblioteca: ['Tópicos/01. Primeira', 'Tópicos/02. Segunda'] }));
  const pedido = { pai: 'pasta:Tópicos', filhos: ['pasta:Tópicos/02. Segunda', 'pasta:Tópicos/01. Primeira'] };
  assert.deepEqual(await moverNaOrdem(caminhos, pedido, hoje), { ok: true });
  assert.deepEqual(nomes((await arvoreDe(caminhos))[0].filhos), ['02. Segunda', '01. Primeira']);
});

test('mover: grava a ordem nova de um arquivo e da raiz; a Biblioteca passa a mostrar assim', async (t) => {
  const caminhos = ambiente(t, { oficiais: OFICIAIS });
  assert.deepEqual(await moverNaOrdem(caminhos, { pai: 'arquivo:A/x', filhos: ['snippet:A/x.yml::/c', 'snippet:A/x.yml::/a', 'snippet:A/x.yml::/b'] }, hoje), { ok: true });
  assert.deepEqual(await moverNaOrdem(caminhos, { pai: CHAVE_RAIZ, filhos: ['arquivo:B', 'pasta:A'] }, hoje), { ok: true });
  const r = await arvoreDe(caminhos);
  assert.deepEqual(nomes(r), ['B', 'A']);
  assert.deepEqual(nomes(r[1].filhos[0].filhos), ['/c', '/a', '/b']);
  assert.ok(fs.existsSync(caminhos.ordem));
  // Nada muda nos arquivos do Espanso.
  assert.equal(fs.readFileSync(path.join(caminhos.oficial, 'A', 'x.yml'), 'utf8'), OFICIAIS['A/x.yml']);
});

test('mover: recusa lista que não bate (faltando, sobrando, de outra pasta ou pasta que não existe) e não grava nada', async (t) => {
  const caminhos = ambiente(t, { oficiais: OFICIAIS });
  for (const pedido of [
    { pai: 'arquivo:A/x', filhos: ['snippet:A/x.yml::/a', 'snippet:A/x.yml::/b'] },
    { pai: 'arquivo:A/x', filhos: ['snippet:A/x.yml::/a', 'snippet:A/x.yml::/b', 'snippet:A/x.yml::/c', 'snippet:B.yml::/z'] },
    { pai: 'arquivo:B', filhos: ['snippet:A/x.yml::/a'] },
    { pai: 'pasta:Nada', filhos: [] },
    { pai: CHAVE_RAIZ, filhos: ['pasta:A', 'arquivo:B', 'pasta::favoritos'] },
  ]) {
    const r = await moverNaOrdem(caminhos, pedido, hoje);
    assert.equal(r.ok, false, JSON.stringify(pedido));
  }
  for (const ruim of [null, {}, { pai: 1, filhos: [] }, { pai: CHAVE_RAIZ, filhos: 'x' }]) assert.equal((await moverNaOrdem(caminhos, ruim, hoje)).ok, false);
  assert.equal(fs.existsSync(caminhos.ordem), false);
});

test('mover na pasta Favoritos: muda a ordem do favoritos.json (e não grava ordem.json)', async (t) => {
  const caminhos = ambiente(t, { oficiais: OFICIAIS });
  const lista = (await carregarBiblioteca(caminhos, { agora: hoje })).snippets;
  for (const trigger of ['/a', '/z']) await alternarFavorito(caminhos, { id: lista.find((x) => x.trigger === trigger).id });
  assert.deepEqual(nomes((await arvoreDe(caminhos))[0].filhos), ['/a', '/z']);
  assert.deepEqual(await moverNaOrdem(caminhos, { pai: 'pasta::favoritos', filhos: ['snippet:B.yml::/z', 'snippet:A/x.yml::/a'] }, hoje), { ok: true });
  assert.deepEqual(nomes((await arvoreDe(caminhos))[0].filhos), ['/z', '/a']);
  assert.equal(fs.existsSync(caminhos.ordem), false);
});

test('atalho pessoal renomeado continua no mesmo lugar da ordem', async (t) => {
  const caminhos = ambiente(t, { pessoal: yml(bloco('/p1'), bloco('/p2'), bloco('/p3')) });
  await moverNaOrdem(caminhos, { pai: 'pasta::pessoal', filhos: ['snippet:pessoal.yml::/p3', 'snippet:pessoal.yml::/p1', 'snippet:pessoal.yml::/p2'] }, hoje);
  const r = await salvarPessoal(caminhos, { operacao: 'editar', triggerOriginal: '/p1', trigger: '/p9', label: 'R', texto: 't' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(nomes((await arvoreDe(caminhos))[0].filhos), ['/p3', '/p9', '/p2']);
});

test('voltar à ordem alfabética esquece a ordem manual (com .bak) e não mexe nos favoritos', async (t) => {
  const caminhos = ambiente(t, { oficiais: OFICIAIS });
  await moverNaOrdem(caminhos, { pai: CHAVE_RAIZ, filhos: ['arquivo:B', 'pasta:A'] }, hoje);
  assert.deepEqual(await restaurarOrdem(caminhos), { ok: true });
  assert.deepEqual(nomes(await arvoreDe(caminhos)), ['A', 'B']);
  assert.ok(fs.existsSync(caminhos.ordemBak));
});

test('ordem.json danificado: vale a alfabética, aparece o aviso, e ele não é apagado nem sobrescrito', async (t) => {
  const caminhos = ambiente(t, { oficiais: OFICIAIS });
  fs.writeFileSync(caminhos.ordem, '{ isto não é json');
  const r = await carregarBiblioteca(caminhos, { agora: hoje });
  assert.deepEqual(r.ordem, {});
  assert.match(r.erroOrdem, /danificado/);
  assert.equal((await moverNaOrdem(caminhos, { pai: CHAVE_RAIZ, filhos: ['arquivo:B', 'pasta:A'] }, hoje)).ok, false);
  assert.equal((await restaurarOrdem(caminhos)).ok, false);
  assert.equal(fs.readFileSync(caminhos.ordem, 'utf8'), '{ isto não é json');
});

// ---------------------------------------------------------------------------
// Janela (conferida pelo código)
// ---------------------------------------------------------------------------

test('janela: alça só fora da busca e fora da pasta Favoritos; Alt+↑/↓; o arraste começa só pela alça', () => {
  const js = fs.readFileSync(path.join(raiz, 'src', 'renderer', 'principal', 'biblioteca.js'), 'utf8');
  assert.match(js, /return Boolean\(linha\) && !modoBusca && !linha\.no\.favoritos && !\(linha\.no\.referencia/);
  assert.match(js, /evento\.altKey\)/);
  assert.match(js, /moverComTeclado\(evento\.key === 'ArrowDown' \? 1 : -1\)/);
  assert.match(js, /if \(!arrasteDaAlca \|\| !achado \|\| !podeArrastar\(achado\.linha\)\) \{\s*e\.preventDefault\(\);/);
  assert.match(js, /api\.moverOrdem\(\{ pai: pai \|\| CHAVE_RAIZ, filhos: nos\.map\(chaveDeOrdem\) \}\)/);
  const html = fs.readFileSync(path.join(raiz, 'src', 'renderer', 'principal', 'index.html'), 'utf8');
  for (const id of ['titulo-ordem', 'ordem-restaurar', 'ordem-confirmar', 'ordem-restaurar-confirmar', 'ordem-restaurar-cancelar', 'ordem-mensagem']) assert.doesNotMatch(html, new RegExp(`id="${id}"`));
});
