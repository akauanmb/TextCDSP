'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const U = require('../src/shared/meuUso'), A = require('../src/main/meuUso');
const B = require('../src/main/biblioteca'), { criarCaminhos } = require('../src/main/caminhos');
const c = trigger => ({ arquivo: 'A.yml', trigger });
const data = n => new Date(Date.UTC(2026, 11, 17, 10, 0, n));
const s = (id, trigger, extra = {}) => ({ id, arquivo: 'A.yml', trigger, origem: 'oficial', ...extra });
async function ambiente(t) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'cdsp-uso-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const caminhos = criarCaminhos({ empacotado: false, appPath: path.resolve(__dirname, '..'), userData: base });
  caminhos.docsNativos = path.join(base, 'nativos'); return caminhos;
}
const acao = (caminhos, { trigger = ';a', executar = async () => ({ ok: true }), ...extra } = {}) => A.executarRegistrando({
  caminhos, pedido: { id: 'id' }, acao: 'copiar', preparar: async capturar => { capturar(s('id', trigger)); return { ok: true, texto: 'texto' }; }, executar, ...extra,
});

test('histórico vazio/ausente e ida e volta preservam somente identidades, quantidades e datas', () => {
  assert.deepEqual(U.lerUso(null), { dados: U.vazio(), erro: null });
  const dados = U.registrar(U.vazio(), c(';a'), 'copiar', data(1));
  dados.itens[0].texto = 'conteúdo privado'; dados.itens[0].respostas = { segredo: 'resposta' };
  const texto = U.serializarUso(dados);
  assert.doesNotMatch(texto, /conteúdo privado|resposta|segredo/);
  const lido = U.lerUso('\uFEFF' + texto);
  assert.equal(lido.erro, null);
  assert.deepEqual(Object.keys(lido.dados.itens[0]).sort(), ['arquivo', 'trigger', 'copias', 'insercoes', 'ultimoUso'].sort());
});
test('arquivo inválido, versão desconhecida, contagens inválidas e recentes sem registro são recusados', () => {
  const bom = JSON.parse(U.serializarUso(U.registrar(U.vazio(), c(';a'), 'copiar', data(1))));
  for (const texto of ['{', '[]', JSON.stringify({ ...bom, versao: 99 }),
    JSON.stringify({ ...bom, recentes: [c(';inexistente')] }),
    JSON.stringify({ ...bom, itens: [{ ...bom.itens[0], copias: -1 }] }),
    JSON.stringify({ ...bom, itens: [{ ...bom.itens[0], insercoes: 1.2 }] }),
    JSON.stringify({ ...bom, itens: [{ ...bom.itens[0], ultimoUso: 'inválido' }] }),
    JSON.stringify({ ...bom, itens: [bom.itens[0], bom.itens[0]] })]) assert(U.lerUso(texto).erro, texto);
});
test('cada ação incrementa seu contador, move ao topo e não altera o estado anterior', () => {
  const a = U.registrar(U.vazio(), c(';a'), 'copiar', data(1)), antes = JSON.stringify(a);
  let b = U.registrar(a, c(';b'), 'inserir', data(2)); b = U.registrar(b, c(';a'), 'inserir', data(3));
  assert.equal(JSON.stringify(a), antes);
  assert.deepEqual(b.recentes.map(i => i.trigger), [';a', ';b']);
  assert.deepEqual(b.itens.find(i => i.trigger === ';a'), { ...c(';a'), copias: 1, insercoes: 1, ultimoUso: data(3).toISOString() });
  assert.throws(() => U.registrar(b, c(';a'), 'abrir'), /inválido/);
});
test('recentes tem 50 identidades únicas; novo uso de item antigo o recoloca sem duplicar', () => {
  let dados = U.vazio(); for (let n = 0; n < 60; n++) dados = U.registrar(dados, c(';s' + n), 'copiar', data(n));
  assert.equal(dados.recentes.length, 50); assert.equal(dados.itens.length, 60);
  dados = U.registrar(dados, c(';s12'), 'inserir', data(61));
  assert.equal(dados.recentes[0].trigger, ';s12'); assert.equal(dados.recentes.length, 50);
});
test('mais utilizados ordena por total, último uso e identidade; recentes mantém a sequência de ações', () => {
  let dados = U.registrar(U.vazio(), c(';a'), 'copiar', data(1));
  dados = U.registrar(dados, c(';a'), 'inserir', data(2));
  dados = U.registrar(dados, c(';b'), 'copiar', data(3));
  dados = U.registrar(dados, c(';c'), 'copiar', data(4));
  const r = U.montarListas(dados, [s('a', ';a'), s('b', ';b'), s('c', ';c')]);
  assert.deepEqual(r.maisUtilizados.map(i => i.snippet.id), ['a', 'c', 'b']);
  assert.deepEqual(r.recentes.map(i => i.snippet.id), ['c', 'b', 'a']);
});
test('identidade original dos oficiais sobrevive a edição/novo ID; indisponíveis somem e voltam ao restaurar', () => {
  const dados = U.registrar(U.vazio(), c(';a'), 'copiar', data(1));
  assert.equal(U.montarListas(dados, []).recentes.length, 0);
  const editado = s('novo-id', ';novo', { triggerOriginal: ';a', label: 'Rótulo atual' });
  const r = U.montarListas(dados, [editado]);
  assert.equal(r.recentes[0].snippet.label, 'Rótulo atual'); assert.equal(r.recentes[0].copias, 1);
  assert.equal(dados.itens[0].trigger, ';a');
});
test('limpezas são independentes e não removem referências necessárias para a outra lista', () => {
  const dados = U.registrar(U.vazio(), c(';a'), 'copiar', data(1));
  const recentes = U.limparRecentes(dados), contagens = U.zerarContagens(dados);
  assert.equal(U.montarListas(recentes, [s('a', ';a')]).recentes.length, 0);
  assert.equal(U.montarListas(recentes, [s('a', ';a')]).maisUtilizados[0].total, 1);
  assert.equal(U.montarListas(contagens, [s('a', ';a')]).recentes.length, 1);
  assert.equal(U.montarListas(contagens, [s('a', ';a')]).maisUtilizados.length, 0);
});
test('renomear pessoal transfere contagens e ordem; excluir remove apenas a referência daquele snippet', () => {
  let dados = U.registrar(U.vazio(), c(';a'), 'copiar', data(1));
  dados = U.registrar(dados, c(';b'), 'inserir', data(2));
  const r = U.renomear(dados, 'A.yml', ';a', ';novo');
  assert.deepEqual(r.recentes.map(i => i.trigger), [';b', ';novo']);
  assert.equal(r.itens.find(i => i.trigger === ';novo').copias, 1);
  assert.deepEqual(U.remover(r, c(';novo')).recentes.map(i => i.trigger), [';b']);
});
test('gravação serializada não perde incrementos concorrentes e conserva backup legível', async t => {
  const caminhos = await ambiente(t); assert.equal(A.ler(caminhos).erro, null);
  await Promise.all(Array.from({ length: 25 }, () => acao(caminhos)));
  assert.equal(A.ler(caminhos).dados.itens[0].copias, 25);
  assert.equal(U.lerUso(await fs.readFile(caminhos.usoBak, 'utf8')).dados.itens[0].copias, 24);
  assert.equal(await fs.stat(caminhos.uso + '.tmp').then(() => true, () => false), false);
});
test('um processo novo lê o histórico persistido sem depender da memória da sessão anterior', async t => {
  const caminhos = await ambiente(t); await acao(caminhos);
  const filho = spawnSync(process.execPath, ['-e', 'const U=require(process.argv[1]);process.stdout.write(JSON.stringify(U.ler({uso:process.argv[2]})));', require.resolve('../src/main/meuUso'), caminhos.uso], { encoding: 'utf8' });
  assert.equal(filho.status, 0, filho.stderr);
  assert.equal(JSON.parse(filho.stdout).dados.itens[0].copias, 1);
});
test('registro espera a execução terminar; preparação falha, inserção ignorada ou ação rejeitada não contam', async t => {
  const caminhos = await ambiente(t); let concluir, iniciou;
  const inicio = new Promise(r => { iniciou = r; });
  const operacao = acao(caminhos, { executar: () => { iniciou(); return new Promise(r => { concluir = r; }); } });
  await inicio; assert.equal(A.ler(caminhos).dados.itens.length, 0);
  concluir({ ok: true }); await operacao; assert.equal(A.ler(caminhos).dados.itens[0].copias, 1);
  await acao(caminhos, { executar: async () => ({ ok: false, ignorado: true }) });
  await acao(caminhos, { preparar: async () => ({ ok: false }) });
  await assert.rejects(acao(caminhos, { executar: async () => { throw Error('Falha de colagem'); } }), /Falha de colagem/);
  await acao(caminhos, { pedido: { id: 'id', modo: 'atalho' } });
  assert.equal(A.ler(caminhos).dados.itens[0].copias, 1);
});
test('arquivo corrompido permanece intacto e não transforma cópia concluída em falha', async t => {
  const caminhos = await ambiente(t); await fs.writeFile(caminhos.uso, '{ quebrado');
  const r = await acao(caminhos); assert.equal(r.ok, true);
  assert.equal(await fs.readFile(caminhos.uso, 'utf8'), '{ quebrado');
  assert.equal((await A.limpar(caminhos, { tipo: 'recentes' })).ok, false);
  assert(A.resumo(caminhos).erro);
});
test('limpeza em disco mantém os dados da outra lista e recusa pedidos inválidos', async t => {
  const caminhos = await ambiente(t); await acao(caminhos);
  assert.equal((await A.limpar(caminhos, { tipo: 'tudo' })).ok, false);
  await A.limpar(caminhos, { tipo: 'recentes' });
  assert.deepEqual(A.resumo(caminhos), { erro: null, temRecentes: false, temContagens: true });
  await acao(caminhos); await A.limpar(caminhos, { tipo: 'contagens' });
  assert.deepEqual(A.resumo(caminhos), { erro: null, temRecentes: true, temContagens: false });
});
test('edição e exclusão pessoal reais mantêm o histórico e não o transferem a um atalho recriado', async t => {
  const caminhos = await ambiente(t); await fs.mkdir(path.dirname(caminhos.pessoalYml), { recursive: true });
  await fs.writeFile(caminhos.pessoalYml, 'matches: []\n');
  assert((await B.salvarPessoal(caminhos, { operacao: 'criar', trigger: ';meu', label: 'Meu', texto: 'Texto' })).ok);
  const item = (await B.carregarBiblioteca(caminhos)).snippets[0];
  await acao(caminhos, { preparar: async capturar => { capturar(item); return { ok: true }; } });
  const editado = await B.salvarPessoal(caminhos, { operacao: 'editar', triggerOriginal: ';meu', trigger: ';novo', label: 'Novo', texto: 'Novo texto' });
  assert(editado.ok, JSON.stringify(editado));
  assert.equal(A.ler(caminhos).dados.itens[0].trigger, ';novo');
  await B.excluirPessoal(caminhos, { trigger: ';novo' }); assert.equal(A.ler(caminhos).dados.itens.length, 0);
  await B.salvarPessoal(caminhos, { operacao: 'criar', trigger: ';novo', label: 'Outro', texto: 'Outro texto' });
  assert.equal(U.montarListas(A.ler(caminhos).dados, (await B.carregarBiblioteca(caminhos)).snippets).recentes.length, 0);
});
test('uso em andamento acompanha renomeação e não ressuscita pessoal excluído', async t => {
  const caminhos = await ambiente(t); let resolver, iniciar;
  const pronto = new Promise(r => { iniciar = r; });
  const operacao = acao(caminhos, { preparar: async capturar => { capturar({ id: 'x', arquivo: 'pessoal.yml', origem: 'pessoal', trigger: ';a' }); return { ok: true }; },
    executar: () => { iniciar(); return new Promise(r => { resolver = r; }); } });
  await pronto; await A.mudarPessoal(caminhos, 'pessoal.yml', ';a', ';b'); resolver({ ok: true }); await operacao;
  assert.equal(A.ler(caminhos).dados.itens[0].trigger, ';b');
  let prepararFim, entrou; const preparando = new Promise(r => { entrou = r; });
  const excluida = acao(caminhos, { preparar: capturar => { entrou(); return new Promise(r => { prepararFim = () => { capturar({ arquivo: 'pessoal.yml', origem: 'pessoal', trigger: ';b' }); r({ ok: true }); }; }); } });
  await preparando; await A.mudarPessoal(caminhos, 'pessoal.yml', ';b', null); prepararFim(); await excluida;
  assert.equal(A.ler(caminhos).dados.itens.length, 0);
});
test('registro preserva exatamente o payload e não guarda valores preenchidos', async t => {
  const caminhos = await ambiente(t), payload = { ok: true, texto: 'Valor sensível', html: '<h2>Título</h2><p style="margin-left:36pt">Valor sensível</p>', docsNativo: { fonte: 'Times New Roman', recuo: 35.45 } };
  let recebido;
  await acao(caminhos, { preparar: async capturar => { capturar(s('id', ';a')); return payload; }, executar: async p => { recebido = p; return { ok: true }; } });
  assert.equal(recebido, payload);
  assert.doesNotMatch(await fs.readFile(caminhos.uso, 'utf8'), /Valor sensível|Times New Roman|35.45|<h2>/);
});
