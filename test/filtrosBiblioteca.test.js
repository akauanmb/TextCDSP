'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
const crypto = require('node:crypto'), zlib = require('node:zlib');
const F = require('../src/shared/filtrosBiblioteca');
const P = require('../src/shared/painelRapido');
const B = require('../src/main/biblioteca');
const D = require('../src/main/docsNativos');
const N = require('../src/shared/docsNativo');
const { criarCaminhos } = require('../src/main/caminhos');
function s(id, label, pasta = 'Tópicos/Medicamentos', guia = 'A', extra = {}) {
  const item = { id, label, pasta, categoria: pasta + '/Atalhos', origem: 'oficial', arquivo: pasta + '/Atalhos.yml',
    trigger: ';' + id, tipo: 'texto', preview: 'Ministério Público', ...extra };
  item.filtros = F.metadadosDoSnippet(item, guia ? { id: guia, nome: 'Guia ' + guia } : null); return item;
}
const base = () => [s('a', 'Contestação'), s('b', 'Agravo interno'),
  s('c', 'Contestação e apelação', 'Tópicos/Medicamentos/Canabidiol', 'B'),
  s('d', 'Sem peça definida', 'Tópicos/Terapias', 'C'), s('e', 'Contestação', 'Prompts', null)];

test('condições do painel contam somente tipo, peça, pasta e guia; consulta fica independente', () => {
  assert.equal(F.contarCondicoes({ texto: 'Ministério Público' }), 0);
  assert.equal(F.contarCondicoes({ tipo: 'topicos', peca: 'Contestação', pasta: 'Tópicos', guia: 'A', texto: 'texto' }), 4);
  assert.deepEqual(F.normalizarCondicoes({ tipo: ' topicos ', pasta: null, guia: {}, texto: 'consulta' }), { tipo: 'topicos', peca: '', pasta: '', guia: '' });
});
test('reconciliação descarta apenas escolhas ausentes e mantém combinações sem resultado', () => {
  const condicoes = { tipo: 'topicos', peca: 'Agravo interno', pasta: 'Tópicos/Medicamentos/Canabidiol', guia: 'A' };
  assert.deepEqual(F.reconciliarCondicoes(base(), condicoes), condicoes);
  assert.equal(F.pesquisar(base(), condicoes).length, 0);
  assert.deepEqual(F.reconciliarCondicoes(base(), { ...condicoes, guia: 'inexistente' }), { ...condicoes, guia: '' });
  assert.equal(F.reconciliarCondicoes([], { pasta: 'Tópicos/Vazia' }, ['Tópicos/Vazia']).pasta, 'Tópicos/Vazia');
});
test('rascunho e condições normalizadas são cópias independentes, inclusive ao limpar', () => {
  const aplicado = F.normalizarCondicoes({ tipo: 'topicos', peca: 'Contestação' });
  const rascunho = F.normalizarCondicoes(aplicado); rascunho.peca = 'Apelação';
  assert.equal(aplicado.peca, 'Contestação'); assert.equal(rascunho.peca, 'Apelação');
  assert.equal(F.contarCondicoes(F.normalizarCondicoes()), 0); assert.equal(F.contarCondicoes(aplicado), 2);
});

test('tipo dos cards separa tópicos, prompts, triagem, ofícios, consultas, equipe e pessoal', () => {
  for (const [pasta, tipo] of [['Tópicos/25. Procedimentos', 'topicos'], ['CDSP/Prompts', 'prompts'], ['CDSP - Triagem', 'triagem'],
    ['Ofícios', 'oficios'], ['Tabela SIGTAP', 'consultas'], ['Nomes e assinaturas', 'equipe'], ['Aline', 'outros']]) {
    assert.equal(F.tipoDoConteudo({ categoria: pasta }), tipo);
  }
  assert.equal(F.tipoDoConteudo({ origem: 'pessoal', categoria: 'Prompts' }), 'pessoal');
});
test('peças pelo título, plural e origem são sugestões; texto do corpo não é classificador', () => {
  const a = s('a', 'Preliminares das contestações');
  assert.deepEqual(a.filtros.pecas, ['Contestação']); assert.equal(a.filtros.classificacaoPeca, 'sugerida');
  assert.deepEqual(s('b', 'Geral', 'Tópicos/Contrarrazões').filtros.pecas, ['Contrarrazões']);
  assert.deepEqual(s('c', 'Geral', 'Tópicos/A', null, { preview: 'contestação e agravo interno' }).filtros.pecas, []);
  assert.deepEqual(s('d', 'Reclamação trabalhista').filtros.pecas, []);
  assert.deepEqual(s('e', 'Reclamação constitucional').filtros.pecas, ['Reclamação constitucional']);
  assert.deepEqual(s('f', 'Impugnação ao cump. de sentença').filtros.pecas, ['Impugnação ao cumprimento de sentença']);
});
test('metadados revisados prevalecem sobre inferência e aceitam múltiplas peças ou lista vazia', () => {
  assert.deepEqual(s('a', 'Contestação', undefined, 'A', { pecasProcessuais: [] }).filtros.pecas, []);
  const a = s('b', 'Contestação', undefined, 'A', { pecasProcessuais: ['Agravo interno', 'Apelação', 'Apelação'] });
  assert.deepEqual(a.filtros.pecas, ['Agravo interno', 'Apelação']); assert.equal(a.filtros.classificacaoPeca, 'revisada');
});
test('tipo, peça, subpasta, guia e busca aproximada se combinam por interseção', () => {
  const filtro = { tipo: 'topicos', peca: 'Contestação', pasta: 'Tópicos/Medicamentos', guia: 'B', texto: 'Minsterio Publico' };
  assert.deepEqual(F.pesquisar(base(), filtro).map(r => r.snippet.id), ['c']);
  assert.deepEqual(F.pesquisar(base(), { ...filtro, guia: 'C' }), []);
  assert.deepEqual(F.pesquisar(base(), { ...filtro, pasta: 'Tópicos/Medicamento' }), []);
});
test('Sem classificação, Uso geral e várias peças não perdem conteúdo aplicável', () => {
  const a = s('g', 'Geral', undefined, 'G', { pecasProcessuais: ['Uso geral'] });
  assert.deepEqual(F.pesquisar([...base(), a], { peca: F.SEM_PECA }).map(r => r.snippet.id), ['d']);
  assert.deepEqual(F.pesquisar([...base(), a], { peca: 'Apelação' }).map(r => r.snippet.id), ['c', 'g']);
});
test('facetas contam ignorando apenas sua própria seleção, incluindo consulta e demais filtros', () => {
  const f = F.facetas(base(), { tipo: 'topicos', peca: 'Contestação', pasta: 'Tópicos/Medicamentos', guia: 'B' });
  assert.equal(f.tipos.find(t => t.id === 'topicos').total, 1);
  assert.equal(f.pecas.find(t => t.id === 'Apelação').total, 1);
  assert.equal(f.guias.find(t => t.id === 'A').total, 1);
  assert.equal(f.guias.find(t => t.id === 'C').total, 0);
  assert.equal(f.pastas.find(t => t.id === 'Tópicos/Medicamentos/Canabidiol').total, 1);
  assert.equal(F.facetas(base(), { texto: 'nãoexistequalquercoisa' }).tipos.every(t => t.total === 0), true);
});
test('contagem usa identidades únicas; títulos iguais em guias diferentes permanecem distintos', () => {
  const itens = [s('a', 'Contestação', undefined, 'A'), s('b', 'Contestação', undefined, 'B')];
  const f = F.facetas([...itens, itens[0]]);
  assert.equal(f.tipos[0].total, 2); assert.equal(f.totalTipos, 2);
  assert.deepEqual(f.guias.map(g => g.total), [1, 1]);
  assert.equal(F.pesquisar([...itens, itens[0]]).length, 2);
});
test('guia ausente é explícita; o nome da pasta não é inventado como documento original', () => {
  assert.deepEqual(s('a', 'Contestação', undefined, null).filtros.guia, { id: F.SEM_GUIA, nome: 'Sem guia de origem' });
  assert.deepEqual(F.pesquisar(base(), { guia: F.SEM_GUIA }).map(r => r.snippet.id), ['e']);
});
test('limite do painel só se aplica depois das facetas, sem herdar estrelas de pastas', () => {
  const itens = [...Array.from({ length: 65 }, (_, n) => s('fora' + n, 'Agravo interno')),
    s('alvo', 'Contestação', 'Tópicos/Medicamentos/Canabidiol', 'B')];
  const lista = P.montarListaDoPainel({ snippets: itens, favoritos: [{ tipo: 'pasta', chave: 'pasta:Tópicos' }] });
  assert.deepEqual(F.pesquisar(lista.itens, { peca: 'Contestação', guia: 'B' }).slice(0, 50).map(r => r.snippet.id), ['alvo']);
  assert.equal(lista.itens.some(i => i.favorito), false);
});
test('exatos precedem favoritos aproximados e os filtros não mudam textos nem IDs', () => {
  const itens = [s('a', 'Ministério Público'), s('b', 'MinistUrio Publica', undefined, 'B', { preview: '', favorito: true })];
  const antes = JSON.stringify(itens);
  assert.deepEqual(F.pesquisar(itens, { texto: 'Ministerio Publico' }, ['b']).map(r => r.snippet.id), ['a', 'b']);
  F.facetas(itens, { texto: 'Minsterio Publico' }); assert.equal(JSON.stringify(itens), antes);
});
test('origem nativa segue atalho original; filtros preservam HTML, estilos e payload nativo da cópia/inserção', async t => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'cdsp-filtros-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const c = criarCaminhos({ empacotado: false, appPath: path.resolve(__dirname, '..'), userData: base });
  c.docsNativos = path.join(base, 'nativos');
  await fs.mkdir(path.join(c.docsNativos, 'guias'), { recursive: true });
  await fs.mkdir(path.join(c.oficial, 'Tópicos/A'), { recursive: true });
  const arquivo = 'Tópicos/A/Atalhos.yml', guia = 'a'.repeat(32);
  const html = '<h2 style="border-top:1px solid #000000;border-bottom:1px solid #000000"><span style="font-family:Times New Roman;font-size:12pt">Título</span></h2><p style="margin-left:36pt;text-align:justify">Corpo</p>';
  const yml = 'matches:\n - trigger: ";a"\n   label: Contestação\n   html: ' + JSON.stringify(html) + '\n';
  await fs.writeFile(path.join(c.oficial, arquivo), yml);
  const origem = { arquivo, trigger: ';a', htmlSha256: crypto.createHash('sha256').update(html).digest('hex'), guia,
    inicio: 0, fim: 13, tituloPosicao: 6, nome: 'Documento — Guia 1', origem: 'https://docs.google.com/document/d/exemplo/edit?tab=t.0', pastaBiblioteca: 'Tópicos/A' };
  await fs.writeFile(path.join(c.docsNativos, 'indice.json'), JSON.stringify({ versao: 1, itens: [origem], pastasBiblioteca: ['Tópicos/A'] }));
  const dados = { resolved: { dsl_spacers: 'Título\nCorpo\n', dsl_styleslices: [
    { stsl_type: 'paragraph', stsl_styles: [null, null, null, null, null, null, { ps_ifl: 35.45, ps_hd: 2 }] },
    { stsl_type: 'text', stsl_styles: [{ ts_ff: 'Times New Roman', ts_fs: 12 }] }],
    dsl_metastyleslices: [], dsl_entitypositionmap: {}, dsl_entitymap: {}, dsl_relateddocslices: {} } };
  await fs.writeFile(path.join(c.docsNativos, 'guias', guia + '.json.gz'), zlib.gzipSync(JSON.stringify({ dados, htmlPorTitulo: { 6: html }, extras: [] })));
  const bib = await B.carregarBiblioteca(c), item = bib.snippets[0]; assert(item);
  assert.equal(item.filtros.guia.nome, origem.nome);
  assert.equal(D.origemBiblioteca(c, { arquivo, trigger: ';novo', triggerOriginal: ';a' }).id, origem.origem);
  const antes = await B.prepararCopia(c, { id: item.id, modo: 'texto' });
  const resultado = F.pesquisar(bib.snippets, { tipo: 'topicos', peca: 'Contestação', guia: origem.origem, pasta: 'Tópicos/A' });
  assert.equal(resultado.length, 1);
  const depois = await B.prepararCopia(c, { id: resultado[0].snippet.id, modo: 'texto' });
  const inserir = await B.prepararInsercao(c, { id: resultado[0].snippet.id });
  assert.deepEqual(depois, antes); assert.deepEqual(inserir.docsNativo, antes.docsNativo);
  assert(antes.docsNativo[N.MIME_DOCS]); assert.equal(antes.docsNativo['text/html'], html);
  assert.match(antes.html, /Times New Roman/); assert.match(antes.html, /36pt/); assert.match(antes.html, /border-bottom/);
  assert.equal(await fs.readFile(path.join(c.oficial, arquivo), 'utf8'), yml);
});
