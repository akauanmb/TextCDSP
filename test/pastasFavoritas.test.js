'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const F = require('../src/shared/favoritos');
const A = require('../src/shared/arvore');
const P = require('../src/shared/painelRapido');
const B = require('../src/main/biblioteca');
const { criarCaminhos } = require('../src/main/caminhos');
const pai = { tipo: 'pasta', chave: 'pasta:Tópicos/Terapias' };
const filha = { tipo: 'pasta', chave: 'pasta:Tópicos/Terapias/ABA' };
const s = (id, pasta = 'Tópicos/Terapias') => ({ id, pasta, categoria: pasta + '/Atalhos', origem: 'oficial', arquivo: 'a.yml', trigger: ';' + id, label: id, preview: 'Ministério Público', tipo: 'texto' });

test('favoritos v1 migram sem perder identidade, ordem nem registros temporariamente ausentes', () => {
  const antigas = [{ arquivo: 'pessoal.yml', trigger: ';meu' }, { arquivo: 'a.yml', trigger: ';ausente' }];
  const lida = F.lerFavoritos(JSON.stringify({ versao: 1, favoritos: antigas }));
  assert.equal(lida.invalido, false);
  const nova = F.alternarFavorito(lida.favoritos, pai).favoritos;
  assert.deepEqual(nova, [...antigas, pai]);
  assert.deepEqual(F.lerFavoritos(F.serializarFavoritos(nova)).favoritos, nova);
  assert.equal(JSON.parse(F.serializarFavoritos(nova)).versao, 2);
});

test('pai, subpasta e snippet são independentes; renomear pessoal preserva referências', () => {
  const chave = { arquivo: 'a.yml', trigger: ';a' };
  let lista = [pai, filha, chave];
  lista = F.alternarFavorito(lista, pai).favoritos;
  assert.deepEqual(lista, [filha, chave]);
  assert.equal(F.mesmaChave(pai, chave), false);
  assert.deepEqual(F.renomearFavorito(lista, 'a.yml', ';a', ';b'), [filha, { ...chave, trigger: ';b' }]);
  assert.deepEqual(F.removerFavorito(lista, chave), [filha]);
});

test('referências expansíveis refletem conteúdo, ordem e pastas vazias, sem ciclos ou chaves repetidas', () => {
  const snippets = [s('a'), s('b', 'Tópicos/Terapias/ABA')];
  const tree = A.montarArvore(snippets, ['a', pai, filha], {}, ['Tópicos/Terapias/Vazia']);
  assert.equal(tree[0].total, 3);
  assert.deepEqual(tree[0].filhos.map(n => n.tipo), ['snippet', 'pasta', 'pasta']);
  const ref = tree[0].filhos[1];
  assert.equal(ref.total, 2);
  assert.equal(ref.chaveOriginal, pai.chave);
  assert.equal(ref.filhos.find(n => n.nome === 'Vazia').total, 0);
  const linhas = A.linhasVisiveis(tree, () => true);
  assert.equal(new Set(linhas.map(l => l.chave)).size, linhas.length);
  assert.deepEqual(A.chavesDosAncestrais(tree, 'b'), ['pasta:Tópicos', pai.chave, filha.chave]);
  const atualizada = A.montarArvore([...snippets, s('novo')], [pai]);
  assert.equal(atualizada[0].filhos[0].total, 3);
});

test('remoção oculta referências e restauração recupera-as sem modificar favoritos guardados', () => {
  const salvos = [pai, filha];
  assert.equal(A.montarArvore([], salvos).length, 0);
  assert.equal(A.montarArvore([s('b', 'Tópicos/Terapias/ABA')], salvos)[0].filhos.length, 2);
  assert.deepEqual(salvos, [pai, filha]);
});

test('painel tem acessos diretos e hierarquia; favoritos de pastas não duplicam nem priorizam resultados', () => {
  const snippets = [s('a'), s('b', 'Tópicos/Terapias/ABA')];
  const dados = P.montarListaDoPainel({ snippets, favoritos: [pai, 'a', filha], pastasOficiais: ['Tópicos/Terapias/Vazia'] });
  assert.deepEqual(dados.favoritos.map(f => f.tipo || 'snippet'), ['pasta', 'snippet', 'pasta']);
  assert.equal(dados.pastas.find(p => p.chave === filha.chave).pai, 'Tópicos/Terapias');
  assert.equal(dados.pastas.find(p => p.label === 'Vazia').total, 0);
  assert.equal(dados.itens.some(i => i.favorito), false);
  assert.deepEqual(P.resultadosDaBusca(dados.itens, 'Minsterio Publico', { favoritos: dados.favoritos }).map(i => i.id), ['a', 'b']);
});

test('backend valida pasta, mantém favoritos v1 e reordena lista mista sem alterar YAML', async t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cdsp-fav-pastas-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const c = criarCaminhos({ empacotado: false, appPath: path.resolve(__dirname, '..'), userData: base });
  c.docsNativos = path.join(base, 'sem-indice');
  fs.mkdirSync(path.join(c.oficial, 'Tópicos/Terapias/ABA'), { recursive: true });
  const arquivo = path.join(c.oficial, 'Tópicos/Terapias/ABA/Atalhos.yml');
  const texto = 'matches:\n - trigger: ";teste"\n   replace: Texto\n';
  fs.writeFileSync(arquivo, texto);
  const chave = { arquivo: 'Tópicos/Terapias/ABA/Atalhos.yml', trigger: ';teste' };
  fs.writeFileSync(c.favoritos, JSON.stringify({ versao: 1, favoritos: [chave] }));
  assert.equal((await B.alternarFavorito(c, { chave: pai.chave })).favorito, true);
  assert.deepEqual(F.lerFavoritos(fs.readFileSync(c.favoritos, 'utf8')).favoritos, [chave, pai]);
  assert.equal((await B.alternarFavorito(c, { chave: 'pasta::favoritos' })).ok, false);
  assert.equal((await B.alternarFavorito(c, { chave: 'pasta:inexistente' })).ok, false);
  const dados = await B.carregarBiblioteca(c);
  const tree = A.montarArvore(dados.snippets, dados.favoritos);
  assert.equal((await B.moverNaOrdem(c, { pai: 'pasta::favoritos', filhos: tree[0].filhos.map(A.chaveDeOrdem).reverse() })).ok, true);
  assert.deepEqual(F.lerFavoritos(fs.readFileSync(c.favoritos, 'utf8')).favoritos, [pai, chave]);
  assert.equal((await B.moverNaOrdem(c, { pai: A.chaveDe(tree[0].filhos[1]), filhos: [] })).ok, false);
  assert.equal(fs.readFileSync(arquivo, 'utf8'), texto);
  assert.equal((await B.limparFavoritos(c)).ok, true);
  assert.equal((await B.carregarBiblioteca(c)).snippets.length, 1);
});
