'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { criarCaminhos } = require('../src/main/caminhos');
const { PESSOAL_INICIAL } = require('../src/main/motor');
const { carregarBiblioteca: listarBiblioteca, prepararCopia, salvarPessoal, excluirPessoal, corrigirSimbolosPessoais, alternarFavorito } = require('../src/main/biblioteca');
const { lerPessoais } = require('../src/shared/pessoais');
const { filtrarSnippets } = require('../src/shared/busca');

const raiz = path.resolve(__dirname, '..');
const hoje = new Date(2026, 10, 26, 9, 5);

// ---------------------------------------------------------------------------
// Auxiliares
// ---------------------------------------------------------------------------

const bloco = (trigger, label = 'Rótulo', texto = 'texto') => `  - trigger: "${trigger}"\n    label: "${label}"\n    replace: "${texto}"\n`;
const yml = (...blocos) => `matches:\n${blocos.join('')}`;

// Dados do app em pasta temporária, com um pessoal.yml inicial e arquivos oficiais.
function ambiente(t, { oficiais = {}, pessoal = PESSOAL_INICIAL } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'textcdsp-bib-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const caminhos = criarCaminhos({ empacotado: false, appPath: raiz, userData: path.join(base, 'dados') });
  fs.mkdirSync(caminhos.oficial, { recursive: true });
  for (const [nome, conteudo] of Object.entries(oficiais)) {
    const destino = path.join(caminhos.oficial, nome);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, conteudo);
  }
  if (pessoal !== null) fs.writeFileSync(caminhos.pessoalYml, pessoal);
  return { caminhos, lerPessoal: () => fs.readFileSync(caminhos.pessoalYml, 'utf8') };
}

const exemplos = () => fs.readFileSync(path.join(raiz, 'snippets', 'exemplos.yml'), 'utf8');
const entrada = (campos) => ({ operacao: 'criar', trigger: '/ola', label: 'Saudação', texto: 'Olá', ...campos });

test('a pasta real do Drive permanece após edição local de conteúdo e atalho', async (t) => {
  const arquivo = 'Tópicos/19. Medicamentos/Atalhos.yml';
  const a = ambiente(t, { oficiais: { [arquivo]: yml(bloco(';novo', 'Editado', 'Texto alterado')) }, pessoal: null });
  a.caminhos.docsNativos = path.join(a.caminhos.dados, 'nativos-teste');
  fs.mkdirSync(a.caminhos.docsNativos, { recursive: true });
  const pasta = 'Tópicos/19. Medicamentos/Oncológicos';
  fs.writeFileSync(path.join(a.caminhos.docsNativos, 'indice.json'), JSON.stringify({ versao: 1, pastasBiblioteca: [pasta, pasta + '/Vazia'], itens: [{ arquivo, trigger: ';antigo', guia: 'a'.repeat(32), htmlSha256: 'b'.repeat(64), inicio: 0, fim: 10, tituloPosicao: null, pastaBiblioteca: pasta }] }));
  fs.writeFileSync(a.caminhos.ajustesOficiais, JSON.stringify({ versao: 1, ajustes: [{ arquivo, trigger: ';antigo', acao: 'editar', novo: { trigger: ';novo', label: 'Editado', replace: 'Texto alterado' } }] }));
  const lista = await carregarBiblioteca(a.caminhos);
  assert.equal(lista.snippets[0].pasta, pasta);
  assert.equal(lista.snippets[0].triggerOriginal, ';antigo');
  assert.equal(lista.snippets[0].arquivo, arquivo);
  assert.deepEqual(lista.pastasOficiais, [pasta, pasta + '/Vazia']);
});

// ---------------------------------------------------------------------------
// carregarBiblioteca
// ---------------------------------------------------------------------------

test('lista os oficiais e marca os pessoais como "Pessoal"', async (t) => {
  const a = ambiente(t, { oficiais: { 'medicamentos.yml': yml(bloco('/cont', 'Contestação')) }, pessoal: yml(bloco('/ola', 'Saudação', 'Olá')) });
  const r = await carregarBiblioteca(a.caminhos, { agora: hoje });
  assert.deepEqual(r.snippets.map((s) => [s.trigger, s.origem, s.categoria]), [
    ['/cont', 'oficial', 'medicamentos'],
    ['/ola', 'pessoal', 'Pessoal'],
  ]);
  assert.equal(r.categorias, undefined); // a lista suspensa de categorias saiu (Marco 10)
  assert.equal(r.erroPessoal, null);
});

test('Marco 10: oficiais em subpastas trazem pasta e categoria com o caminho; pessoais não têm pasta', async (t) => {
  const a = ambiente(t, {
    oficiais: {
      'exemplos.yml': yml(bloco('/hoje')),
      'Medicamentos/contestacao.yml': yml(bloco('/cont')),
      'Medicamentos/Recursos/agravo.yml': yml(bloco('/agravo')),
    },
    pessoal: yml(bloco('/ola', 'Saudação', 'Olá')),
  });
  const r = await carregarBiblioteca(a.caminhos, { agora: hoje });
  const por = (trigger) => r.snippets.find((s) => s.trigger === trigger);
  assert.deepEqual([por('/hoje').pasta, por('/hoje').categoria], ['', 'exemplos']);
  assert.deepEqual([por('/cont').pasta, por('/cont').categoria], ['Medicamentos', 'Medicamentos/contestacao']);
  assert.deepEqual([por('/agravo').pasta, por('/agravo').categoria], ['Medicamentos/Recursos', 'Medicamentos/Recursos/agravo']);
  assert.equal(por('/agravo').arquivo, 'Medicamentos/Recursos/agravo.yml');
  assert.deepEqual([por('/ola').origem, por('/ola').pasta, por('/ola').categoria], ['pessoal', '', 'Pessoal']);
});

test('Marco 10: copiar e criar atalho pessoal funcionam com a árvore em subpastas', async (t) => {
  const a = ambiente(t, { oficiais: { 'Medicamentos/Recursos/agravo.yml': yml(bloco('/agravo', 'Agravo', 'Texto do agravo')) } });
  const lista = await carregarBiblioteca(a.caminhos);
  const copia = await prepararCopia(a.caminhos, { id: lista.snippets[0].id, modo: 'texto' }, hoje);
  assert.deepEqual([copia.ok, copia.texto], [true, 'Texto do agravo']);
  // Um pessoal que conflita com um oficial de uma subpasta é bloqueado, citando o caminho.
  const r = await salvarPessoal(a.caminhos, entrada({ trigger: '/agravos' }));
  assert.equal(r.ok, false);
  assert.match(r.erros.trigger, /\/agravo\b/);
});

test('um pessoal.yml só com comentários não gera snippets nem erro', async (t) => {
  const a = ambiente(t, { oficiais: { 'a.yml': yml(bloco('/cont')) } });
  const r = await carregarBiblioteca(a.caminhos);
  assert.deepEqual(r.snippets.map((s) => s.trigger), ['/cont']);
  assert.equal(r.erroPessoal, null);
});

test('sem pessoal.yml e sem pasta oficial: lista vazia', async (t) => {
  const a = ambiente(t, { pessoal: null });
  fs.rmSync(a.caminhos.oficial, { recursive: true });
  const r = await carregarBiblioteca(a.caminhos);
  assert.deepEqual(r.snippets, []);
  assert.equal(r.categorias, undefined);
});

test('os dados do snippet: tipo, campos, preview completo (datas resolvidas) e rodapé', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos() } });
  const r = await carregarBiblioteca(a.caminhos, { agora: hoje, aplicadoEm: new Date(2026, 10, 25, 18, 30).toISOString() });
  const por = (trigger) => r.snippets.find((s) => s.trigger === trigger);
  assert.equal(por('/hoje').tipo, 'data');
  assert.equal(por('/hoje').previewCompleto, 'Cuiabá-MT, 26 de novembro de 2026.');
  assert.equal(por('/qualif').tipo, 'formulario');
  assert.deepEqual(por('/qualif').campos.map((c) => c.nome), ['nome', 'cnj', 'medicamento', 'obs']);
  assert.match(por('/fmt').previewCompleto, /^DOS PEDIDOS/);
  assert.equal(r.atualizadoEmTexto, '25/11 18:30');
  assert.equal(r.snippets.length, 7);
  assert.equal(por('/estilo').tipo, 'formatado');
});

test('a lista vai em ordem alfabética de atalho e cada item tem um id único', async (t) => {
  const a = ambiente(t, { oficiais: { 'b.yml': yml(bloco('/zeta'), bloco('/alfa')), 'a.yml': yml(bloco('/meio')) } });
  const r = await carregarBiblioteca(a.caminhos);
  assert.deepEqual(r.snippets.map((s) => s.trigger), ['/alfa', '/meio', '/zeta']);
  assert.equal(new Set(r.snippets.map((s) => s.id)).size, 3);
});

test('atalhos duplicados aparecem os dois, com ids diferentes', async (t) => {
  const a = ambiente(t, { oficiais: { 'a.yml': yml(bloco('/cont')), 'b.yml': yml(bloco('/cont')) } });
  const r = await carregarBiblioteca(a.caminhos);
  assert.equal(r.snippets.length, 2);
  assert.notEqual(r.snippets[0].id, r.snippets[1].id);
});

test('pessoal editável traz o texto original; o escrito à mão não é editável', async (t) => {
  const aMao = 'matches:\n  - trigger: "/dh"\n    label: "Data"\n    replace: "{{d}}"\n    vars:\n      - name: d\n        type: date\n        params:\n          format: "%d/%m/%Y"\n';
  const a = ambiente(t, { pessoal: aMao });
  assert.equal((await salvarPessoal(a.caminhos, entrada({ trigger: '/ola', texto: 'linha 1\nlinha 2' }))).ok, true);
  const r = await carregarBiblioteca(a.caminhos);
  const dh = r.snippets.find((s) => s.trigger === '/dh');
  const ola = r.snippets.find((s) => s.trigger === '/ola');
  assert.equal(dh.editavel, false);
  assert.equal(dh.textoOriginal, null);
  assert.equal(ola.editavel, true);
  assert.equal(ola.textoOriginal, 'linha 1\nlinha 2');
});

test('oficial: editável (Marco 17, só neste computador), mas o texto original NÃO vai na lista (só no canal oficial:ler)', async (t) => {
  const a = ambiente(t, { oficiais: { 'a.yml': yml(bloco('/cont')) } });
  const r = await carregarBiblioteca(a.caminhos);
  assert.equal(r.snippets[0].editavel, true);
  assert.equal(r.snippets[0].textoOriginal, null);
  assert.equal(r.snippets[0].htmlOriginal, null);
  assert.equal(r.snippets[0].ajustado, null);
  assert.equal(r.snippets[0].triggerOriginal, '/cont');
});

test('oficial com markdown: não é editável (só pode ser removido)', async (t) => {
  const a = ambiente(t, { oficiais: { 'a.yml': 'matches:\n  - trigger: "/md"\n    label: "Markdown"\n    markdown: "**negrito**"\n' } });
  const r = await carregarBiblioteca(a.caminhos);
  assert.equal(r.snippets[0].editavel, false);
});

test('pessoal.yml com erro: a lista dos oficiais continua e o erro vem com a linha', async (t) => {
  const a = ambiente(t, { oficiais: { 'a.yml': yml(bloco('/cont')) }, pessoal: '# c\nmatches:\n  - trigger: "/x\n' });
  const r = await carregarBiblioteca(a.caminhos);
  assert.deepEqual(r.snippets.map((s) => s.trigger), ['/cont']);
  assert.equal(typeof r.erroPessoal.linha, 'number');
  assert.match(r.erroPessoal.mensagem, /O seu arquivo de atalhos pessoais tem um erro perto da linha \d+ e, por isso, os seus atalhos pessoais não estão funcionando/);
});

// ---------------------------------------------------------------------------
// salvarPessoal: criar
// ---------------------------------------------------------------------------

test('criar /ola com texto de 3 linhas e acentos: grava, a Biblioteca lista e o texto volta igual', async (t) => {
  const a = ambiente(t);
  const texto = 'Olá, tudo bem?\nAção: veja o ofício nº 1.\nAtenciosamente,';
  const r = await salvarPessoal(a.caminhos, entrada({ texto }));
  assert.deepEqual(r, { ok: true, trigger: '/ola' });
  assert.equal(lerPessoais(a.lerPessoal()).matches[0].texto, texto);
  const lista = await carregarBiblioteca(a.caminhos);
  assert.equal(lista.snippets[0].trigger, '/ola');
  assert.equal(lista.snippets[0].previewCompleto, texto);
});

test('Marco 9: a lista entregue à janela traz os caracteres iniciais e o exemplo', async (t) => {
  const r = await carregarBiblioteca(ambiente(t).caminhos);
  assert.deepEqual(r.prefixosTrigger, ['/', ';', '!', '#', '=', '+', '-', '\\']);
  assert.equal(r.exemploAtalho, '/ola ou ;ola');
});

test('Marco 9: criar ;ola, !ola, #ola, =ola e +ola; a Biblioteca lista todos e a busca por ";ola" o encontra', async (t) => {
  const a = ambiente(t);
  for (const trigger of [';ola', '!ola', '#ola', '=ola', '+ola']) {
    const r = await salvarPessoal(a.caminhos, entrada({ trigger, label: `Saudação ${trigger}` }));
    assert.deepEqual(r, { ok: true, trigger }, trigger);
  }
  const lista = await carregarBiblioteca(a.caminhos);
  assert.equal(lista.erroPessoal, null);
  assert.deepEqual(lista.snippets.map((s) => s.trigger).sort(), ['!ola', '#ola', '+ola', ';ola', '=ola']);
  const achados = filtrarSnippets(lista.snippets, { texto: ';ola' });
  assert.deepEqual(achados.map((s) => s.trigger), [';ola']);
});

test('Marco 9: "@ola" é recusado, sem virar "/@ola", e a mensagem cita os caracteres', async (t) => {
  const a = ambiente(t);
  const r = await salvarPessoal(a.caminhos, entrada({ trigger: '@ola' }));
  assert.equal(r.ok, false);
  assert.match(r.erros.trigger, /precisa começar com \/ ; ! # = \+/);
  assert.equal(a.lerPessoal(), PESSOAL_INICIAL); // nada foi gravado
});

test('Marco 9: /cont oficial e ;cont pessoal convivem; ;cont e ;contestacao não', async (t) => {
  const a = ambiente(t, { oficiais: { 'm.yml': yml(bloco('/cont'), bloco(';contrato')) } });
  assert.deepEqual(await salvarPessoal(a.caminhos, entrada({ trigger: ';cont' })).then((r) => r.ok), false); // ;cont é começo de ;contrato
  assert.equal((await salvarPessoal(a.caminhos, entrada({ trigger: '!cont' }))).ok, true); // outro caractere inicial: sem conflito
  const r = await salvarPessoal(a.caminhos, entrada({ trigger: ';contratos' }));
  assert.equal(r.ok, false); // ;contrato é começo de ;contratos
  assert.match(r.erros.trigger, /;contrato\b/);
});

test('criar normaliza o atalho (minúsculas e barra inicial)', async (t) => {
  const a = ambiente(t);
  assert.deepEqual(await salvarPessoal(a.caminhos, entrada({ trigger: 'Ola' })), { ok: true, trigger: '/ola' });
  assert.ok(lerPessoais(a.lerPessoal()).matches.some((m) => m.trigger === '/ola'));
});

test('criar guarda o conteúdo anterior em pessoal.yml.bak (só a última cópia) e não deixa .tmp', async (t) => {
  const a = ambiente(t);
  await salvarPessoal(a.caminhos, entrada({ trigger: '/um1', label: 'Um' }));
  assert.equal(fs.readFileSync(a.caminhos.pessoalBak, 'utf8'), PESSOAL_INICIAL);
  const depoisDoPrimeiro = a.lerPessoal();
  await salvarPessoal(a.caminhos, entrada({ trigger: '/dois', label: 'Dois' }));
  assert.equal(fs.readFileSync(a.caminhos.pessoalBak, 'utf8'), depoisDoPrimeiro); // só a última
  assert.deepEqual(fs.readdirSync(path.dirname(a.caminhos.pessoalYml)).filter((n) => n.startsWith('pessoal')).sort(), ['pessoal.yml', 'pessoal.yml.bak']);
});

test('criar sem pessoal.yml cria o arquivo', async (t) => {
  const a = ambiente(t, { pessoal: null });
  assert.equal((await salvarPessoal(a.caminhos, entrada())).ok, true);
  assert.equal(lerPessoais(a.lerPessoal()).matches[0].trigger, '/ola');
});

// ---------------------------------------------------------------------------
// salvarPessoal: bloqueios
// ---------------------------------------------------------------------------

test('/contestacao com /cont oficial: bloqueia, cita o /cont e não grava nada', async (t) => {
  const a = ambiente(t, { oficiais: { 'medicamentos.yml': yml(bloco('/cont')) } });
  const antes = a.lerPessoal();
  const r = await salvarPessoal(a.caminhos, entrada({ trigger: '/contestacao' }));
  assert.equal(r.ok, false);
  assert.match(r.erros.trigger, /atalho oficial \/cont\b/);
  assert.equal(a.lerPessoal(), antes);
  assert.equal(fs.existsSync(a.caminhos.pessoalBak), false);
});

test('mesmo atalho de um oficial: bloqueia ("já existe o atalho oficial")', async (t) => {
  const a = ambiente(t, { oficiais: { 'medicamentos.yml': yml(bloco('/cont')) } });
  const r = await salvarPessoal(a.caminhos, entrada({ trigger: '/cont' }));
  assert.equal(r.ok, false);
  assert.match(r.erros.trigger, /Já existe o atalho oficial \/cont/);
});

test('pessoal que é o começo de um oficial também bloqueia', async (t) => {
  const a = ambiente(t, { oficiais: { 'm.yml': yml(bloco('/contestacao')) } });
  const r = await salvarPessoal(a.caminhos, entrada({ trigger: '/cont' }));
  assert.equal(r.ok, false);
  assert.match(r.erros.trigger, /atalho oficial \/contestacao/);
});

test('conflito com outro atalho pessoal bloqueia, citando "pessoal"', async (t) => {
  const a = ambiente(t);
  await salvarPessoal(a.caminhos, entrada({ trigger: '/ola' }));
  const mesmo = await salvarPessoal(a.caminhos, entrada({ trigger: '/ola' }));
  assert.equal(mesmo.ok, false);
  assert.ok(mesmo.erros.trigger);
  const prefixo = await salvarPessoal(a.caminhos, entrada({ trigger: '/olamundo' }));
  assert.equal(prefixo.ok, false);
  assert.match(prefixo.erros.trigger, /atalho pessoal \/ola\b/);
});

test('campos inválidos: mensagem por campo e nada é gravado', async (t) => {
  const a = ambiente(t);
  const antes = a.lerPessoal();
  const r = await salvarPessoal(a.caminhos, { operacao: 'criar', trigger: 'a', label: '', texto: 'tem {{variavel}}' });
  assert.equal(r.ok, false);
  assert.ok(r.erros.trigger);
  assert.ok(r.erros.label);
  assert.match(r.erros.texto, /\{\{/);
  assert.equal(a.lerPessoal(), antes);
});

test('pessoal.yml com erro de sintaxe: não grava e devolve a linha', async (t) => {
  const quebrado = '# c\nmatches:\n  - trigger: "/a1"\n   label: "x"\n    replace: [\n';
  const a = ambiente(t, { pessoal: quebrado });
  const r = await salvarPessoal(a.caminhos, entrada());
  assert.equal(r.ok, false);
  assert.equal(typeof r.arquivoInvalido.linha, 'number');
  assert.match(r.arquivoInvalido.mensagem, /O seu arquivo de atalhos pessoais tem um erro perto da linha \d+ e, por isso, os seus atalhos pessoais não estão funcionando/);
  assert.equal(a.lerPessoal(), quebrado);
  assert.equal(fs.existsSync(a.caminhos.pessoalBak), false);
  const excluir = await excluirPessoal(a.caminhos, { trigger: '/a1' });
  assert.equal(excluir.ok, false);
  assert.ok(excluir.arquivoInvalido);
  assert.equal(a.lerPessoal(), quebrado);
});

test('pedidos malformados são recusados sem gravar', async (t) => {
  const a = ambiente(t);
  const antes = a.lerPessoal();
  for (const pedido of [null, undefined, {}, { operacao: 'apagar' }, { operacao: 'editar', trigger: '/a1', label: 'x', texto: 'y' }]) {
    assert.equal((await salvarPessoal(a.caminhos, pedido)).ok, false);
  }
  assert.equal((await excluirPessoal(a.caminhos, undefined)).ok, false);
  assert.equal((await excluirPessoal(a.caminhos, { trigger: 5 })).ok, false);
  assert.equal(a.lerPessoal(), antes);
});

// ---------------------------------------------------------------------------
// salvarPessoal: editar
// ---------------------------------------------------------------------------

test('editar /ola para /saudacao: o antigo some e o novo existe', async (t) => {
  const a = ambiente(t);
  await salvarPessoal(a.caminhos, entrada());
  const r = await salvarPessoal(a.caminhos, { operacao: 'editar', triggerOriginal: '/ola', trigger: '/saudacao', label: 'Saudação', texto: 'Olá' });
  assert.deepEqual(r, { ok: true, trigger: '/saudacao' });
  const triggers = lerPessoais(a.lerPessoal()).matches.map((m) => m.trigger);
  assert.deepEqual(triggers, ['/saudacao']);
});

test('editar trocando o atalho para um conflitante com oficial é bloqueado', async (t) => {
  const a = ambiente(t, { oficiais: { 'm.yml': yml(bloco('/cont')) } });
  await salvarPessoal(a.caminhos, entrada());
  const antes = a.lerPessoal();
  const r = await salvarPessoal(a.caminhos, { operacao: 'editar', triggerOriginal: '/ola', trigger: '/contestacao', label: 'x', texto: 'y' });
  assert.equal(r.ok, false);
  assert.match(r.erros.trigger, /oficial \/cont\b/);
  assert.equal(a.lerPessoal(), antes);
});

test('editar sem trocar o atalho não é bloqueado por um conflito que já existia', async (t) => {
  const a = ambiente(t);
  await salvarPessoal(a.caminhos, entrada({ trigger: '/ola' }));
  // Depois, a pasta oficial passa a ter um atalho que conflita com o /ola pessoal:
  fs.writeFileSync(path.join(a.caminhos.oficial, 'novo.yml'), yml(bloco('/olamundo')));
  const r = await salvarPessoal(a.caminhos, { operacao: 'editar', triggerOriginal: '/ola', trigger: '/ola', label: 'Novo nome', texto: 'Novo texto' });
  assert.equal(r.ok, true);
  assert.equal(lerPessoais(a.lerPessoal()).matches[0].label, 'Novo nome');
});

test('editar um atalho escrito à mão é recusado e o arquivo fica como estava', async (t) => {
  const aMao = 'matches:\n  - trigger: "/dh"\n    label: "Data"\n    replace: "{{d}}"\n    vars:\n      - name: d\n        type: date\n        params:\n          format: "%d/%m/%Y"\n';
  const a = ambiente(t, { pessoal: aMao });
  const r = await salvarPessoal(a.caminhos, { operacao: 'editar', triggerOriginal: '/dh', trigger: '/dh', label: 'x', texto: 'y' });
  assert.equal(r.ok, false);
  assert.ok(r.erros.geral);
  assert.equal(a.lerPessoal(), aMao);
  assert.equal((await excluirPessoal(a.caminhos, { trigger: '/dh' })).ok, false);
  assert.equal(a.lerPessoal(), aMao);
});

test('editar um atalho que não existe mais', async (t) => {
  const a = ambiente(t);
  const r = await salvarPessoal(a.caminhos, { operacao: 'editar', triggerOriginal: '/nada', trigger: '/nada', label: 'x', texto: 'y' });
  assert.equal(r.ok, false);
  assert.ok(r.erros.geral);
});

// ---------------------------------------------------------------------------
// excluirPessoal e preservação do que foi escrito à mão
// ---------------------------------------------------------------------------

test('excluir /saudacao: some da lista e do arquivo', async (t) => {
  const a = ambiente(t);
  await salvarPessoal(a.caminhos, entrada({ trigger: '/saudacao' }));
  assert.deepEqual(await excluirPessoal(a.caminhos, { trigger: '/saudacao' }), { ok: true, trigger: '/saudacao' });
  const lista = await carregarBiblioteca(a.caminhos);
  assert.deepEqual(lista.snippets, []);
  assert.equal(lista.erroPessoal, null);
  assert.deepEqual(lerPessoais(a.lerPessoal()).matches, []);
});

test('match escrito à mão (com data) e seus comentários seguem no arquivo depois de criar outro pela janela', async (t) => {
  const aMao = '# meus atalhos\nmatches:\n  # data de hoje\n  - trigger: "/dh"\n    label: "Data de hoje"\n    replace: "{{d}}"\n    vars:\n      - name: d\n        type: date\n        params:\n          format: "%d/%m/%Y"\n';
  const a = ambiente(t, { pessoal: aMao });
  assert.equal((await salvarPessoal(a.caminhos, entrada({ trigger: '/ola' }))).ok, true);
  const depois = a.lerPessoal();
  assert.ok(depois.startsWith('# meus atalhos\nmatches:\n  # data de hoje\n  - trigger: "/dh"'));
  assert.ok(depois.includes('        params:\n          format: "%d/%m/%Y"\n'));
  const lista = await carregarBiblioteca(a.caminhos, { agora: hoje });
  assert.equal(lista.snippets.find((s) => s.trigger === '/dh').previewCompleto, '26/11/2026');
  assert.ok(lista.snippets.find((s) => s.trigger === '/ola'));
});

test('várias gravações seguidas, disparadas ao mesmo tempo, não se perdem', async (t) => {
  const a = ambiente(t);
  const resultados = await Promise.all(['/um1', '/dois', '/tres', '/quatro'].map((trigger) => salvarPessoal(a.caminhos, entrada({ trigger, label: trigger }))));
  assert.ok(resultados.every((r) => r.ok));
  assert.deepEqual(lerPessoais(a.lerPessoal()).matches.map((m) => m.trigger).sort(), ['/dois', '/quatro', '/tres', '/um1']);
});

// ---------------------------------------------------------------------------
// prepararCopia
// ---------------------------------------------------------------------------

async function achar(a, trigger) {
  return (await carregarBiblioteca(a.caminhos, { agora: hoje })).snippets.find((s) => s.trigger === trigger);
}

test('copiar atalho: devolve o trigger', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos() } });
  const s = await achar(a, '/qualif');
  assert.deepEqual(await prepararCopia(a.caminhos, { id: s.id, modo: 'atalho' }, hoje), { ok: true, texto: '/qualif', html: null });
});

test('copiar texto de /hoje: data resolvida para hoje', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos() } });
  const s = await achar(a, '/hoje');
  assert.deepEqual(await prepararCopia(a.caminhos, { id: s.id, modo: 'texto' }, hoje), { ok: true, texto: 'Cuiabá-MT, 26 de novembro de 2026.', html: null });
});

test('copiar texto de /qualif: campos como [campo]', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos() } });
  const s = await achar(a, '/qualif');
  const r = await prepararCopia(a.caminhos, { id: s.id, modo: 'texto' }, hoje);
  assert.match(r.texto, /^Processo n\. \[cnj\]\nParte autora: \[nome\]\nObjeto: fornecimento de \[medicamento\]\./);
  assert.equal(r.html, null);
});

test('copiar texto de /fmt: html com negrito e lista, mais o texto puro', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos() } });
  const s = await achar(a, '/fmt');
  const r = await prepararCopia(a.caminhos, { id: s.id, modo: 'texto' }, hoje);
  assert.equal(r.ok, true);
  assert.match(r.html, /<b>DOS PEDIDOS<\/b>/);
  assert.match(r.html, /<ol>\s*<li>/);
  assert.match(r.html, /26 de novembro de 2026/);
  assert.ok(!r.texto.includes('<'));
  assert.match(r.texto, /^DOS PEDIDOS/);
});

test('copiar um pessoal de várias linhas mantém as quebras', async (t) => {
  const a = ambiente(t);
  await salvarPessoal(a.caminhos, entrada({ texto: 'l1\nl2\nl3' }));
  const s = await achar(a, '/ola');
  assert.equal((await prepararCopia(a.caminhos, { id: s.id, modo: 'texto' }, hoje)).texto, 'l1\nl2\nl3');
});

test('copiar: id que não existe mais e pedidos inválidos', async (t) => {
  const a = ambiente(t, { oficiais: { 'a.yml': yml(bloco('/cont')) } });
  assert.equal((await prepararCopia(a.caminhos, { id: 'x::nada::0', modo: 'texto' })).ok, false);
  for (const pedido of [null, {}, { id: 5, modo: 'texto' }, { id: 'a', modo: 'outro' }]) {
    assert.equal((await prepararCopia(a.caminhos, pedido)).ok, false);
  }
});

// ---------------------------------------------------------------------------
// prepararInsercao (Marco 12)
// ---------------------------------------------------------------------------

const { MENSAGEM_NAO_INSERIVEL, podeInserir } = require('../src/shared/inserir');
const { MENSAGEM_RESPOSTAS } = require('../src/shared/preenchimento');
const { prepararInsercao, prepararCampos } = require('../src/main/biblioteca');

test('inserir: um snippet de texto simples devolve o texto e o atalho (e só isso)', async (t) => {
  const a = ambiente(t, { oficiais: { 'm.yml': yml(bloco('/ola', 'Saudação', 'Olá, mundo')) } });
  const s = await achar(a, '/ola');
  assert.deepEqual(await prepararInsercao(a.caminhos, { id: s.id }, hoje), { ok: true, texto: 'Olá, mundo', trigger: '/ola' });
});

test('inserir: texto de várias linhas sai como está (a conversão para \r\n é do Inserir, depois)', async (t) => {
  const a = ambiente(t, { pessoal: 'matches:\n  - trigger: "/tres"\n    label: "Três"\n    replace: |-\n      linha 1\n      linha 2\n      linha 3\n' });
  const s = await achar(a, '/tres');
  const r = await prepararInsercao(a.caminhos, { id: s.id }, hoje);
  assert.deepEqual(r, { ok: true, texto: 'linha 1\nlinha 2\nlinha 3', trigger: '/tres' });
});

test('inserir: oficial e pessoal podem; o atalho pessoal com caractere especial (;ola) também', async (t) => {
  const a = ambiente(t, { oficiais: { 'm.yml': yml(bloco('/cont', 'Contestação', 'texto fixo')) }, pessoal: yml(bloco(';ola', 'Saudação', 'Olá')) });
  for (const trigger of ['/cont', ';ola']) {
    const s = await achar(a, trigger);
    assert.equal((await prepararInsercao(a.caminhos, { id: s.id }, hoje)).ok, true, trigger);
  }
});

test('inserir (Marco 21): formulário (/qualif) sem as respostas é recusado; com elas, sai o texto preenchido', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos() } });
  const s = await achar(a, '/qualif');
  assert.equal(s.tipo, 'formulario');
  assert.equal(s.preenchivel, true);
  assert.equal(s.precisaPreencher, true);
  assert.deepEqual(await prepararInsercao(a.caminhos, { id: s.id }, hoje), { ok: false, mensagem: MENSAGEM_RESPOSTAS });
  const respostas = { 'form1.nome': 'Maria', 'form1.cnj': '1000', 'form1.medicamento': 2, 'form1.obs': 'linha 1\nlinha 2' };
  const r = await prepararInsercao(a.caminhos, { id: s.id, respostas }, hoje);
  assert.deepEqual(r, {
    ok: true,
    texto: 'Processo n. 1000\nParte autora: Maria\nObjeto: fornecimento de medicamento sem registro na ANVISA.\n\nlinha 1\nlinha 2\n\nCuiabá-MT, 26 de novembro de 2026.',
    trigger: '/qualif',
  });
});

test('inserir (Marco 21): todos os exemplos com variáveis podem ser inseridos; só a data vai direto, sem formulário', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos() } });
  const lista = await carregarBiblioteca(a.caminhos, { agora: hoje });
  for (const s of lista.snippets) assert.equal(podeInserir(s), true, s.trigger);
  const hojeS = lista.snippets.find((s) => s.trigger === '/hoje');
  assert.equal(hojeS.precisaPreencher, false);
  assert.deepEqual(await prepararInsercao(a.caminhos, { id: hojeS.id }, hoje), { ok: true, texto: 'Cuiabá-MT, 26 de novembro de 2026.', trigger: '/hoje' });
});

test('campos (Marco 21): a janela recebe rótulos, tipos, padrão e os rótulos das opções; nunca os textos das opções', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos() } });
  const qualif = await achar(a, '/qualif');
  const r = await prepararCampos(a.caminhos, { id: qualif.id }, hoje);
  assert.equal(r.ok, true);
  assert.equal(r.trigger, '/qualif');
  assert.deepEqual(r.campos, [
    { chave: 'form1.nome', tipo: 'texto', rotulo: 'Nome da parte autora', padrao: '' },
    { chave: 'form1.cnj', tipo: 'texto', rotulo: 'Número CNJ', padrao: '0000000-00.0000.8.11.0000' },
    { chave: 'form1.medicamento', tipo: 'lista', rotulo: 'Medicamento', opcoes: ['medicamento incorporado ao SUS', 'medicamento não incorporado ao SUS', 'medicamento sem registro na ANVISA', 'insumo / produto para saúde'] },
    { chave: 'form1.obs', tipo: 'texto-longo', rotulo: 'Observações', padrao: '' },
  ]);
  const prelim = await prepararCampos(a.caminhos, { id: (await achar(a, '/prelim')).id }, hoje);
  assert.deepEqual(prelim.campos[0].opcoes, ['Incompetência da Justiça Estadual', 'Incompetência do Juizado Especial', 'Ausência de interesse de agir', 'Nenhuma preliminar']);
  assert.doesNotMatch(JSON.stringify(prelim), /PRELIMINAR - /);
  for (const pedido of [null, {}, { id: 5 }]) assert.equal((await prepararCampos(a.caminhos, pedido, hoje)).ok, false);
  assert.equal((await prepararCampos(a.caminhos, { id: 'x::nada::0' }, hoje)).ok, false);
});

test('inserir e copiar (Marco 21): {{clipboard}} usa o texto lido ANTES, escapado no html', async (t) => {
  const html = '<p>Colado: {{area}}</p>';
  const a = ambiente(t, { oficiais: { 'm.yml': yml(blocoHtml('/cola', html, '    vars:\n      - name: area\n        type: clipboard\n')) } });
  const s = await achar(a, '/cola');
  assert.equal(s.precisaPreencher, false);
  const lerAreaDeTransferencia = async () => 'a <b> & c';
  const r = await prepararInsercao(a.caminhos, { id: s.id }, hoje, { lerAreaDeTransferencia });
  assert.equal(r.html, '<p>Colado: a &lt;b&gt; &amp; c</p>');
  assert.equal(r.texto, 'Colado: a <b> & c');
  const copia = await prepararCopia(a.caminhos, { id: s.id, modo: 'texto', respostas: {} }, hoje, { lerAreaDeTransferencia });
  assert.equal(copia.html, '<p>Colado: a &lt;b&gt; &amp; c</p>');
});

test('copiar (Marco 21): com respostas, o texto preenchido; sem respostas, continua [campo]', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos() } });
  const s = await achar(a, '/prelim');
  assert.equal((await prepararCopia(a.caminhos, { id: s.id, modo: 'texto' }, hoje)).texto, '[paragrafo]');
  const r = await prepararCopia(a.caminhos, { id: s.id, modo: 'texto', respostas: { paragrafo: 2 } }, hoje);
  assert.equal(r.texto, 'PRELIMINAR - AUSÊNCIA DE INTERESSE DE AGIR. [Parágrafo de exemplo sobre a falta de requerimento administrativo prévio.]');
  assert.equal((await prepararCopia(a.caminhos, { id: s.id, modo: 'texto', respostas: { paragrafo: 9 } }, hoje)).ok, false);
});

test('inserir: id inexistente e pedidos inválidos são recusados', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos() } });
  const inexistente = await prepararInsercao(a.caminhos, { id: 'x::nada::0' }, hoje);
  assert.deepEqual(inexistente, { ok: false, mensagem: 'Este snippet não existe mais. A lista foi atualizada.' });
  for (const pedido of [null, undefined, {}, { id: 5 }, { id: null }, 'texto', []]) {
    assert.equal((await prepararInsercao(a.caminhos, pedido, hoje)).ok, false, JSON.stringify(pedido));
  }
});

test('inserir: o texto vem do snippet no processo principal, nunca do que a página manda', async (t) => {
  const a = ambiente(t, { oficiais: { 'm.yml': yml(bloco('/ola', 'Saudação', 'texto verdadeiro')) } });
  const s = await achar(a, '/ola');
  const r = await prepararInsercao(a.caminhos, { id: s.id, texto: 'texto falso vindo da página', trigger: '/outro' }, hoje);
  assert.deepEqual(r, { ok: true, texto: 'texto verdadeiro', trigger: '/ola' });
});

// ---------------------------------------------------------------------------
// Texto formatado (Marco 15): prévia formatada e Inserir com html
// ---------------------------------------------------------------------------

const blocoHtml = (trigger, html, extra = '') => `  - trigger: "${trigger}"\n    label: "Formatado"\n    html: ${JSON.stringify(html)}\n${extra}`;
const SERIE = '<p><b>Negrito</b> e <span style="color:#c00000;background-color:#ffff00;font-family:\'Times New Roman\';font-size:14pt">tudo</span></p><ol><li>um</li></ol>';

test('Marco 15: snippet html traz previewFormatado (árvore limpa), formato e temVariaveis; texto simples traz null', async (t) => {
  const a = ambiente(t, { oficiais: { 'm.yml': yml(bloco('/ola', 'Saudação', 'Olá'), blocoHtml('/estilo', SERIE)) } });
  const r = await carregarBiblioteca(a.caminhos, { agora: hoje });
  const por = (trigger) => r.snippets.find((s) => s.trigger === trigger);
  assert.equal(por('/ola').previewFormatado, null);
  const f = por('/estilo');
  assert.equal(f.tipo, 'formatado');
  assert.equal(f.formato, 'html');
  assert.equal(f.temVariaveis, false);
  assert.equal(f.previewCompleto, 'Negrito e tudo\num');
  const [p, ol] = f.previewFormatado;
  assert.deepEqual([p.tag, ol.tag], ['p', 'ol']);
  assert.equal(p.filhos[0].tag, 'b');
  assert.deepEqual(p.filhos[2].estilo, { color: '#c00000', 'background-color': '#ffff00', 'font-family': 'Times New Roman', 'font-size': '14pt' });
});

test('Marco 15: a previewFormatado vem LIMPA, mesmo que o arquivo tenha script ou atributo', async (t) => {
  const sujo = '<p onclick="x()">oi <script>alert(1)</script><span style="position:absolute;color:red">c</span></p>';
  const a = ambiente(t, { oficiais: { 'm.yml': yml(blocoHtml('/sujo', sujo)) } });
  const r = await carregarBiblioteca(a.caminhos, { agora: hoje });
  const arvore = JSON.stringify(r.snippets[0].previewFormatado);
  assert.doesNotMatch(arvore, /script|onclick|position|alert/);
  assert.match(arvore, /#ff0000/);
});

test('Marco 15: a previewFormatado resolve as datas e troca os campos por [nome], como o previewCompleto', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos() } });
  const r = await carregarBiblioteca(a.caminhos, { agora: hoje });
  const fmt = r.snippets.find((s) => s.trigger === '/fmt');
  assert.equal(fmt.temVariaveis, true);
  const texto = JSON.stringify(fmt.previewFormatado);
  assert.match(texto, /26 de novembro de 2026/);
  assert.match(texto, /\[nome\]/);
  assert.doesNotMatch(texto, /\{\{/);
});

test('Marco 15: markdown não tem previewFormatado (continua texto)', async (t) => {
  const a = ambiente(t, { oficiais: { 'm.yml': yml('  - trigger: "/md"\n    label: "M"\n    markdown: "**a**"\n') } });
  const r = await carregarBiblioteca(a.caminhos, { agora: hoje });
  assert.equal(r.snippets[0].previewFormatado, null);
  assert.equal(r.snippets[0].formato, 'markdown');
});

test('Marco 15: inserir um formatado sem variável devolve o html LIMPO e o texto puro', async (t) => {
  const a = ambiente(t, { oficiais: { 'm.yml': yml(blocoHtml('/estilo', SERIE)) } });
  const s = await achar(a, '/estilo');
  const r = await prepararInsercao(a.caminhos, { id: s.id }, hoje);
  assert.deepEqual(r, { ok: true, texto: 'Negrito e tudo\num', html: SERIE, trigger: '/estilo' });
});

test('Marco 15: o html que vai ser colado é o limpo, não o do arquivo (script e atributos nunca chegam à área de transferência)', async (t) => {
  const sujo = '<p onclick="x()">oi <strong>forte</strong><script>alert(1)</script><img src="x"></p>';
  const a = ambiente(t, { oficiais: { 'm.yml': yml(blocoHtml('/sujo', sujo)) } });
  const s = await achar(a, '/sujo');
  const r = await prepararInsercao(a.caminhos, { id: s.id }, hoje);
  assert.equal(r.ok, true);
  assert.equal(r.html, '<p>oi <b>forte</b></p>');
  assert.equal(r.texto, 'oi forte');
});

test('Marco 15/21: markdown continua recusado; formatado com variável (/fmt) pede as respostas', async (t) => {
  const a = ambiente(t, { oficiais: { 'exemplos.yml': exemplos(), 'm.yml': yml('  - trigger: "/md"\n    label: "M"\n    markdown: "**a**"\n') } });
  const md = await achar(a, '/md');
  assert.deepEqual(await prepararInsercao(a.caminhos, { id: md.id }, hoje), { ok: false, mensagem: MENSAGEM_NAO_INSERIVEL });
  const fmt = await achar(a, '/fmt');
  assert.deepEqual(await prepararInsercao(a.caminhos, { id: fmt.id }, hoje), { ok: false, mensagem: MENSAGEM_RESPOSTAS });
  const estilo = await achar(a, '/estilo');
  assert.equal((await prepararInsercao(a.caminhos, { id: estilo.id }, hoje)).ok, true);
});

// ---------------------------------------------------------------------------
// Marco 16: pessoais formatados
// ---------------------------------------------------------------------------

test('Marco 16: criar com html grava html:, a Biblioteca mostra a prévia formatada e o formulário recebe htmlOriginal', async (t) => {
  const a = ambiente(t);
  const r = await salvarPessoal(a.caminhos, entrada({ trigger: '/neg', label: 'Negrito', texto: undefined, html: '<p>Olá <b>mundo</b></p>' }));
  assert.deepEqual(r, { ok: true, trigger: '/neg' });
  const corpo = a.lerPessoal().slice(a.lerPessoal().indexOf('\nmatches:'));
  assert.match(corpo, /html: "<p>Olá <b>mundo<\/b><\/p>"/);
  assert.doesNotMatch(corpo, /replace:/);
  const [s] = (await carregarBiblioteca(a.caminhos)).snippets;
  assert.equal(s.editavel, true);
  assert.equal(s.tipo, 'formatado');
  assert.equal(s.htmlOriginal, '<p>Olá <b>mundo</b></p>');
  assert.equal(s.textoOriginal, null);
  assert.ok(s.previewFormatado.some((no) => no.tag === 'p'));
});

test('Marco 16: o processo principal não confia na página: html perigoso é limpo antes de gravar', async (t) => {
  const a = ambiente(t);
  const sujo = '<p onclick="mal()">oi <script>alert(1)</script><a href="javascript:alert(1)">l</a><img src="x.png"><span style="position:fixed;color:#c00000">c</span></p>';
  assert.equal((await salvarPessoal(a.caminhos, entrada({ trigger: '/sujo', texto: undefined, html: sujo }))).ok, true);
  const gravado = a.lerPessoal();
  assert.doesNotMatch(gravado, /script|onclick|href|img|position/);
  assert.match(gravado, /html: "<p>oi l<span style=\\?"color:#c00000\\?">c<\/span><\/p>"/);
});

test('Marco 16: editar troca replace: por html: e volta; os outros atalhos e o resto do arquivo ficam', async (t) => {
  const a = ambiente(t, { pessoal: `# meu arquivo\n${yml(bloco('/aa', 'Um', 'um'), bloco('/bb', 'Dois', 'dois'))}` });
  assert.equal((await salvarPessoal(a.caminhos, { operacao: 'editar', triggerOriginal: '/aa', trigger: '/aa', label: 'Um', html: '<p><b>um</b></p>' })).ok, true);
  let [primeiro, segundo] = lerPessoais(a.lerPessoal()).matches;
  assert.deepEqual([primeiro.html, primeiro.texto, segundo.texto], ['<p><b>um</b></p>', null, 'dois']);
  assert.ok(a.lerPessoal().startsWith('# meu arquivo'));
  assert.equal((await salvarPessoal(a.caminhos, { operacao: 'editar', triggerOriginal: '/aa', trigger: '/aa', label: 'Um', texto: 'um simples' })).ok, true);
  [primeiro, segundo] = lerPessoais(a.lerPessoal()).matches;
  assert.deepEqual([primeiro.html, primeiro.texto, segundo.texto], [undefined, 'um simples', 'dois']);
});

test('Marco 16: html sem texto não grava nada', async (t) => {
  const a = ambiente(t);
  const r = await salvarPessoal(a.caminhos, entrada({ texto: undefined, html: '<p>&nbsp;</p>' }));
  assert.equal(r.ok, false);
  assert.ok(r.erros.texto);
  assert.equal(a.lerPessoal(), PESSOAL_INICIAL);
});

// ---------------------------------------------------------------------------
// Aspas e símbolos gravados como "&ldquo;" (relato de 01/12/2026): contar e "Corrigir"
// ---------------------------------------------------------------------------

test('carregarBiblioteca conta os atalhos pessoais com "&ldquo;" gravado como texto; "Corrigir" os conserta e guarda o .bak', async (t) => {
  const pessoal = [
    'matches:',
    '  - trigger: "/tese"',
    '    label: "Tese"',
    '    html: "<p>o STJ fixou &amp;ldquo;precedente obrigatório&amp;rdquo;</p>"',
    '  - trigger: "/simples"',
    '    label: "Simples"',
    '    replace: "&sect; 1&ordm; do art. 537"',
    '  - trigger: "/certo"',
    '    label: "Certo"',
    '    html: "<p>“certo” e Fulano &amp; Cia</p>"',
    '',
  ].join('\n');
  const a = ambiente(t, { pessoal });
  assert.equal((await carregarBiblioteca(a.caminhos, { agora: hoje })).simbolosComDefeito, 2);

  const r = await corrigirSimbolosPessoais(a.caminhos);
  assert.deepEqual(r, { ok: true, corrigidos: 2 });
  const lidos = lerPessoais(a.lerPessoal()).matches;
  assert.equal(lidos.find((m) => m.trigger === '/tese').html, '<p>o STJ fixou “precedente obrigatório”</p>');
  assert.equal(lidos.find((m) => m.trigger === '/simples').texto, '§ 1º do art. 537');
  assert.equal(lidos.find((m) => m.trigger === '/certo').html, '<p>“certo” e Fulano &amp; Cia</p>', 'o que estava certo não muda');
  assert.equal(fs.readFileSync(a.caminhos.pessoalBak, 'utf8'), pessoal, 'o arquivo anterior fica no .bak');
  assert.equal((await carregarBiblioteca(a.caminhos, { agora: hoje })).simbolosComDefeito, 0);
});

test('"Corrigir" sem nada a corrigir não grava o arquivo', async (t) => {
  const a = ambiente(t, { pessoal: yml(bloco('/ola', 'Saudação', 'Olá')) });
  assert.deepEqual(await corrigirSimbolosPessoais(a.caminhos), { ok: true, corrigidos: 0 });
  assert.equal(fs.existsSync(a.caminhos.pessoalBak), false);
});

// ---------------------------------------------------------------------------
// Favoritos (Marco 19)
// ---------------------------------------------------------------------------

test('favoritar: o snippet fica marcado, aparece na ordem de favoritar, e os arquivos do Espanso NÃO mudam', async (t) => {
  const a = ambiente(t, { oficiais: { 'Aline.yml': yml(bloco('/zeta'), bloco('/alfa')) }, pessoal: yml(bloco('/ola', 'Saudação', 'Olá')) });
  const oficialAntes = fs.readFileSync(path.join(a.caminhos.oficial, 'Aline.yml'), 'utf8');
  const pessoalAntes = a.lerPessoal();
  const id = async (trigger) => (await carregarBiblioteca(a.caminhos, { agora: hoje })).snippets.find((s) => s.trigger === trigger).id;

  assert.deepEqual(await alternarFavorito(a.caminhos, { id: await id('/zeta') }), { ok: true, favorito: true, trigger: '/zeta' });
  await alternarFavorito(a.caminhos, { id: await id('/ola') });
  const r = await carregarBiblioteca(a.caminhos, { agora: hoje });
  assert.deepEqual(r.favoritos.map((i) => r.snippets.find((s) => s.id === i).trigger), ['/zeta', '/ola'], 'ordem de favoritar');
  assert.deepEqual(r.snippets.filter((s) => s.favorito).map((s) => s.trigger).sort(), ['/ola', '/zeta']);
  assert.equal(r.snippets.length, 3, 'nenhuma cópia: os mesmos 3 snippets');
  assert.equal(fs.readFileSync(path.join(a.caminhos.oficial, 'Aline.yml'), 'utf8'), oficialAntes);
  assert.equal(a.lerPessoal(), pessoalAntes);

  // desfavoritar tira só dos favoritos
  assert.equal((await alternarFavorito(a.caminhos, { id: await id('/zeta') })).favorito, false);
  const depois = await carregarBiblioteca(a.caminhos, { agora: hoje });
  assert.deepEqual(depois.favoritos.length, 1);
  assert.ok(depois.snippets.some((s) => s.trigger === '/zeta'));
});

test('favoritos: renomear o atalho pessoal leva o favorito junto; excluir o pessoal tira o favorito', async (t) => {
  const a = ambiente(t, { pessoal: yml(bloco('/ola', 'Saudação', 'Olá')) });
  const lista = async () => carregarBiblioteca(a.caminhos, { agora: hoje });
  await alternarFavorito(a.caminhos, { id: (await lista()).snippets[0].id });

  const r = await salvarPessoal(a.caminhos, { operacao: 'editar', triggerOriginal: '/ola', trigger: '/oi', label: 'Saudação', texto: 'Olá' });
  assert.equal(r.ok, true);
  let l = await lista();
  assert.equal(l.snippets.find((s) => s.trigger === '/oi').favorito, true);
  assert.equal(l.favoritos.length, 1);

  await excluirPessoal(a.caminhos, { trigger: '/oi' });
  l = await lista();
  assert.deepEqual(l.favoritos, []);
  assert.deepEqual(JSON.parse(fs.readFileSync(a.caminhos.favoritos, 'utf8')).favoritos, []);
});

test('favoritos: arquivo de favoritos danificado não impede salvar um atalho e não é apagado', async (t) => {
  const a = ambiente(t, { pessoal: yml(bloco('/ola', 'Saudação', 'Olá')) });
  fs.writeFileSync(a.caminhos.favoritos, '{ quebrado');
  const r = await alternarFavorito(a.caminhos, { id: (await carregarBiblioteca(a.caminhos, { agora: hoje })).snippets[0].id });
  assert.equal(r.ok, false);
  assert.match(r.mensagem, /danificado/);
  assert.equal((await salvarPessoal(a.caminhos, { operacao: 'editar', triggerOriginal: '/ola', trigger: '/oi', label: 'S', texto: 'x' })).ok, true);
  assert.equal(fs.readFileSync(a.caminhos.favoritos, 'utf8'), '{ quebrado');
});

function carregarBiblioteca(caminhos, opcoes = {}) { return listarBiblioteca(caminhos, { ...opcoes, detalhada: true }); }
