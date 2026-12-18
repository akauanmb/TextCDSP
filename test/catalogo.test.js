'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os');
const { obterCatalogo, invalidarCatalogo } = require('../src/main/catalogo');
const { criarCaminhos } = require('../src/main/caminhos');
const B = require('../src/main/biblioteca');
async function ambiente(t) {
  const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'textcdsp-catalogo-'));
  t.after(() => fs.rm(pasta, { recursive: true, force: true }));
  const c = criarCaminhos({ empacotado: false, appPath: pasta, userData: path.join(pasta, 'dados') });
  await fs.mkdir(c.oficialEmUso, { recursive: true }); await fs.mkdir(path.dirname(c.pessoalYml), { recursive: true });
  await fs.writeFile(c.pessoalYml, 'matches: []\n');
  const arquivo = path.join(c.oficialEmUso, 'Exemplo.yml');
  const escrever = valor => fs.writeFile(arquivo, 'matches:\n - trigger: ";teste"\n   label: Teste\n   replace: ' + valor + '\n');
  await escrever('Original');
  return { c, arquivo, escrever };
}
test('catálogo compartilha uma carga concorrente e reutiliza a mesma revisão', async t => {
  const { c } = await ambiente(t); let construcoes = 0;
  const construir = async () => { construcoes++; return { dado: 1 }; };
  const cargas = await Promise.all(Array.from({ length: 12 }, () => obterCatalogo(c, construir)));
  assert.equal(construcoes, 1); cargas.forEach(d => assert.equal(d, cargas[0]));
  assert.equal(await obterCatalogo(c, construir), cargas[0]); assert.equal(construcoes, 1);
});
test('metadados detectam edição de mesmo tamanho e mtime preservado, novos arquivos, remoção e troca de origem', async t => {
  const { c, arquivo, escrever } = await ambiente(t); let construcoes = 0;
  const ler = () => obterCatalogo(c, async () => ({ numero: ++construcoes }));
  await ler(); const stat = await fs.stat(arquivo);
  await escrever('Alterado'); await fs.utimes(arquivo, stat.atime, stat.mtime); await ler();
  assert.equal(construcoes, 2);
  const outro = path.join(c.oficialEmUso, 'Sub/Novo.yml'); await fs.mkdir(path.dirname(outro)); await fs.writeFile(outro, 'matches: []'); await ler();
  assert.equal(construcoes, 3); await fs.rm(outro); await ler(); assert.equal(construcoes, 4);
  await fs.rm(c.oficialEmUso, { recursive: true }); await ler(); assert.equal(construcoes, 5);
});
test('ignora pastas de apoio; favoritos, ordem e perfil não reconstroem conteúdo', async t => {
  const { c } = await ambiente(t); let construcoes = 0;
  const ler = () => obterCatalogo(c, async () => ({ numero: ++construcoes })); await ler();
  for (const nome of ['_apoio', '.oculta']) { await fs.mkdir(path.join(c.oficialEmUso, nome)); await fs.writeFile(path.join(c.oficialEmUso, nome, 'a.yml'), 'inválido'); }
  await fs.writeFile(path.join(c.oficialEmUso, '_ignorado.yml'), 'inválido');
  for (const arquivo of [c.favoritos, c.ordem, c.perfil]) await fs.writeFile(arquivo, '{}');
  await ler(); assert.equal(construcoes, 1);
});
test('invalidação durante uma carga obriga nova leitura; falha não se torna cache válido', async t => {
  const { c } = await ambiente(t); let entrou, concluir, contagem = 0;
  const iniciado = new Promise(r => { entrou = r; });
  const carga = obterCatalogo(c, async () => {
    contagem++; if (contagem === 1) { entrou(); await new Promise(r => { concluir = r; }); }
    return { numero: contagem };
  });
  await iniciado; invalidarCatalogo(c); concluir(); assert.equal((await carga).numero, 2);
  invalidarCatalogo(c); await assert.rejects(obterCatalogo(c, async () => { throw Error('Falha'); }), /Falha/);
  assert.equal((await obterCatalogo(c, async () => ({ numero: 3 }))).numero, 3);
});
test('transação em andamento não publica nem reutiliza um catálogo intermediário', async t => {
  const { c } = await ambiente(t); const construir = async () => ({}); await obterCatalogo(c, construir);
  await fs.writeFile(c.transacaoPastas, '{}'); await assert.rejects(obterCatalogo(c, construir), /sendo atualizada/);
  await fs.rm(c.transacaoPastas); assert(await obterCatalogo(c, construir));
});
test('lista é leve; detalhes preservam formatação e cache não congela datas nem respostas', async t => {
  const { c, arquivo } = await ambiente(t);
  const html = '<h2 style="border-top:1px solid #000000;border-bottom:1px solid #000000"><span style="font-family:Times New Roman;font-size:12pt;background-color:#ffff00">Título</span></h2><p style="margin-left:36pt;text-align:justify">{{hoje}}</p>';
  await fs.writeFile(arquivo, 'matches:\n - trigger: ";teste"\n   label: Formatado\n   html: ' + JSON.stringify(html) + '\n   vars:\n    - name: hoje\n      type: date\n      params:\n        format: "%d/%m/%Y"\n');
  const primeira = await B.carregarBiblioteca(c), item = primeira.snippets[0];
  for (const chave of ['previewCompleto', 'previewFormatado', 'textoOriginal', 'htmlOriginal', 'campos']) assert.equal(chave in item, false);
  const d1 = await B.lerDetalhes(c, { id: item.id, versaoCatalogo: primeira.versaoCatalogo }, new Date(2026, 11, 18));
  const d2 = await B.lerDetalhes(c, { id: item.id }, new Date(2026, 11, 19));
  assert(d1.ok); assert.equal(d1.snippet.previewCompleto, 'Título\n18/12/2026');
  assert.equal(d2.snippet.previewCompleto, 'Título\n19/12/2026');
  assert.match(JSON.stringify(d1.snippet.previewFormatado), /Times New Roman/);
  assert.match(JSON.stringify(d1.snippet.previewFormatado), /border-top/);
  assert.match(JSON.stringify(d1.snippet.previewFormatado), /margin-left/);
  assert.equal((await B.carregarBiblioteca(c)).versaoCatalogo, primeira.versaoCatalogo);
  await fs.writeFile(arquivo, 'matches: []\n');
  assert.equal((await B.lerDetalhes(c, { id: item.id, versaoCatalogo: primeira.versaoCatalogo })).mudou, true);
});
test('favoritos e perfil preservam identidades sem reconstruir núcleo; edição pessoal invalida', async t => {
  const { c } = await ambiente(t), inicial = await B.carregarBiblioteca(c), item = inicial.snippets[0];
  assert((await B.alternarFavorito(c, { id: item.id })).ok);
  const comFavorito = await B.carregarBiblioteca(c);
  assert.equal(comFavorito.versaoCatalogo, inicial.versaoCatalogo); assert.equal(comFavorito.snippets[0].favorito, true);
  comFavorito.snippets[0].label = 'Mutação da resposta';
  assert.equal((await B.carregarBiblioteca(c)).snippets[0].label, 'Teste');
  const { criarPerfil } = require('../src/main/perfil');
  assert(criarPerfil({ arquivo: c.perfil }).salvar({ funcao: 'Triagem', setores: ['medicamentos'], lembrar: true }).ok);
  assert.equal((await B.carregarBiblioteca(c)).versaoCatalogo, inicial.versaoCatalogo);
  assert((await B.salvarPessoal(c, { operacao: 'criar', trigger: ';meu', label: 'Meu', texto: 'Novo' })).ok);
  const depois = await B.carregarBiblioteca(c); assert.notEqual(depois.versaoCatalogo, inicial.versaoCatalogo);
  assert.equal(depois.snippets.length, 2); assert.equal(depois.favoritos[0], item.id);
});
test('resumos têm limite, usam a mesma versão e não enviam detalhes completos', async t => {
  const { c, arquivo } = await ambiente(t);
  await fs.writeFile(arquivo, 'matches:\n - trigger: ";teste"\n   label: Teste\n   html: ' + JSON.stringify('<p><b>Negrito</b> e <span style="color:#ff0000">cor</span></p>') + '\n');
  const lista = await B.carregarBiblioteca(c), id = lista.snippets[0].id;
  const r = await B.lerResumos(c, { ids: [id], versaoCatalogo: lista.versaoCatalogo });
  assert(r.ok); assert.deepEqual(Object.keys(r.resumos[0]), ['id', 'comecoFormatado']);
  assert.match(JSON.stringify(r), /Negrito/); assert.match(JSON.stringify(r), /#ff0000/);
  assert.equal((await B.lerResumos(c, { ids: Array(51).fill(id) })).ok, false);
  assert.equal((await B.lerResumos(c, { ids: [id], versaoCatalogo: -1 })).mudou, true);
});
