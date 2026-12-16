'use strict';

// Favoritos (Marco 19): a lista pura (src/shared/favoritos.js) e o arquivo (src/main/favoritos.js).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const F = require('../src/shared/favoritos');
const { lerFavoritosDoArquivo, alterarFavoritos } = require('../src/main/favoritos');
const { montarArvore, linhasVisiveis, chavesDosAncestrais, chaveDe } = require('../src/shared/arvore');

const oficial = (id, trigger, extra = {}) => ({ id, origem: 'oficial', arquivo: 'Aline.yml', trigger, triggerOriginal: trigger, pasta: '', categoria: 'Aline', ...extra });
const pessoal = (id, trigger) => ({ id, origem: 'pessoal', arquivo: 'pessoal.yml', trigger, triggerOriginal: trigger, pasta: '', categoria: 'Pessoal' });

// ---------------------------------------------------------------------------
// Lista
// ---------------------------------------------------------------------------

test('chaveDoSnippet: oficial pelo atalho ORIGINAL (o do oficial); pessoal pelo próprio atalho', () => {
  assert.deepEqual(F.chaveDoSnippet(oficial('a', '/novo', { triggerOriginal: '/cont' })), { arquivo: 'Aline.yml', trigger: '/cont' });
  assert.deepEqual(F.chaveDoSnippet(pessoal('p', '/ola')), { arquivo: 'pessoal.yml', trigger: '/ola' });
});

test('alternarFavorito: favorita no fim da lista (ordem de favoritar) e desfavorita', () => {
  let r = F.alternarFavorito([], { arquivo: 'a.yml', trigger: '/b' });
  assert.equal(r.favorito, true);
  r = F.alternarFavorito(r.favoritos, { arquivo: 'a.yml', trigger: '/a' });
  assert.deepEqual(r.favoritos.map((f) => f.trigger), ['/b', '/a'], 'ordem de favoritar, não alfabética');
  r = F.alternarFavorito(r.favoritos, { arquivo: 'a.yml', trigger: '/b' });
  assert.equal(r.favorito, false);
  assert.deepEqual(r.favoritos.map((f) => f.trigger), ['/a']);
});

test('renomearFavorito e removerFavorito: o pessoal renomeado continua no mesmo lugar da ordem; o excluído sai', () => {
  const lista = [{ arquivo: 'pessoal.yml', trigger: '/x' }, { arquivo: 'pessoal.yml', trigger: '/y' }];
  assert.deepEqual(F.renomearFavorito(lista, 'pessoal.yml', '/x', '/z').map((f) => f.trigger), ['/z', '/y']);
  assert.deepEqual(F.removerFavorito(lista, { arquivo: 'pessoal.yml', trigger: '/x' }).map((f) => f.trigger), ['/y']);
});

test('idsDosFavoritos: na ordem de favoritar; o que não existe mais fica de fora (e volta quando o snippet volta)', () => {
  const favoritos = [{ arquivo: 'Aline.yml', trigger: '/z' }, { arquivo: 'Aline.yml', trigger: '/sumiu' }, { arquivo: 'pessoal.yml', trigger: '/ola' }];
  const snippets = [oficial('o1', '/a'), oficial('o2', '/z'), pessoal('p1', '/ola')];
  assert.deepEqual(F.idsDosFavoritos(favoritos, snippets), ['o2', 'p1']);
  assert.deepEqual(F.idsDosFavoritos(favoritos, [...snippets, oficial('o3', '/sumiu')]), ['o2', 'o3', 'p1']);
});

test('lerFavoritos: vazio, válido (repetido fica uma vez) e danificado', () => {
  assert.deepEqual(F.lerFavoritos(''), { favoritos: [], invalido: false, mensagem: '' });
  assert.deepEqual(F.lerFavoritos(null).favoritos, []);
  const texto = F.serializarFavoritos([{ arquivo: 'a.yml', trigger: '/a' }, { arquivo: 'a.yml', trigger: '/a' }]);
  assert.deepEqual(F.lerFavoritos(`﻿${texto}`).favoritos, [{ arquivo: 'a.yml', trigger: '/a' }]);
  for (const ruim of ['{ quebrado', '[]', '{"versao":99,"favoritos":[]}', '{"versao":1}', '{"versao":1,"favoritos":[{"arquivo":""}]}']) {
    const r = F.lerFavoritos(ruim);
    assert.equal(r.invalido, true, ruim);
    assert.match(r.mensagem, /danificado.*não foi apagado/, ruim);
  }
});

// ---------------------------------------------------------------------------
// Arquivo (userData)
// ---------------------------------------------------------------------------

function caminhosTemporarios(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'textcdsp-fav-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  return { favoritos: path.join(base, 'favoritos.json'), favoritosBak: path.join(base, 'favoritos.json.bak') };
}

test('arquivo: ausente = nenhum; gravar e ler de volta; o anterior fica no .bak', async (t) => {
  const c = caminhosTemporarios(t);
  assert.deepEqual(lerFavoritosDoArquivo(c).favoritos, []);
  await alterarFavoritos(c, (lista) => [...lista, { arquivo: 'a.yml', trigger: '/a' }]);
  await alterarFavoritos(c, (lista) => [...lista, { arquivo: 'a.yml', trigger: '/b' }]);
  assert.deepEqual(lerFavoritosDoArquivo(c).favoritos.map((f) => f.trigger), ['/a', '/b']);
  assert.deepEqual(F.lerFavoritos(fs.readFileSync(c.favoritosBak, 'utf8')).favoritos.map((f) => f.trigger), ['/a']);
});

test('arquivo danificado: nenhum favorito, nada é gravado e ele NÃO é apagado nem alterado', async (t) => {
  const c = caminhosTemporarios(t);
  fs.writeFileSync(c.favoritos, '{ quebrado');
  assert.equal(lerFavoritosDoArquivo(c).invalido, true);
  const r = await alterarFavoritos(c, (lista) => [...lista, { arquivo: 'a.yml', trigger: '/a' }]);
  assert.equal(r.ok, false);
  assert.equal(fs.readFileSync(c.favoritos, 'utf8'), '{ quebrado');
  assert.equal(fs.existsSync(c.favoritosBak), false);
});

// ---------------------------------------------------------------------------
// Árvore
// ---------------------------------------------------------------------------

test('árvore: "Favoritos" no topo, na ordem de favoritar, e o snippet continua na pasta de origem', () => {
  const snippets = [oficial('o1', '/a'), oficial('o2', '/b'), pessoal('p1', '/ola')];
  const nos = montarArvore(snippets, ['o2', 'p1', 'nao-existe']);
  assert.equal(nos[0].nome, 'Favoritos');
  assert.equal(nos[0].total, 2);
  assert.deepEqual(nos[0].filhos.map((f) => f.snippet.id), ['o2', 'p1']);
  // na origem também
  const aline = nos.find((n) => n.nome === 'Aline');
  assert.deepEqual(aline.filhos.map((f) => f.snippet.id), ['o1', 'o2']);
  // as duas aparições têm chaves diferentes (a seleção e as setas não se confundem)
  const todas = linhasVisiveis(nos, () => true).filter((l) => l.no.tipo === 'snippet' && l.no.snippet.id === 'o2').map((l) => l.chave);
  assert.equal(todas.length, 2);
  assert.notEqual(todas[0], todas[1]);
  assert.ok(todas.includes(chaveDe({ tipo: 'snippet', caminho: 'o2' })));
});

test('árvore: sem favoritos, a pasta não aparece; chavesDosAncestrais leva à pasta de ORIGEM, nunca à Favoritos', () => {
  const snippets = [oficial('o1', '/a')];
  assert.equal(montarArvore(snippets).some((n) => n.nome === 'Favoritos'), false);
  const nos = montarArvore(snippets, ['o1']);
  assert.deepEqual(chavesDosAncestrais(nos, 'o1'), ['arquivo:Aline']);
});
