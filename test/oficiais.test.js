'use strict';

// Ajustes locais nos snippets oficiais (src/shared/oficiais.js): tudo em memória.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('yaml');
const {
  ErroOficial,
  lerMatchesOficiais,
  impressaoDoMatch,
  aplicarAlteracaoOficial: editar,
  removerOficial: remover,
  problemasQueBloqueiam,
  aplicarAjustes,
} = require('../src/shared/oficiais');
const { validarBiblioteca } = require('../src/shared/validador');

const ARQUIVO = [
  '# Cabeçalho do arquivo',
  '',
  'matches:',
  '  # comentário do primeiro',
  '  - trigger: "/aa"',
  '    label: "Primeiro"',
  '    replace: "um"',
  '  - trigger: "/bb"',
  '    label: "Com campo"',
  '    replace: "Olá {{nome}}!"',
  '    vars:',
  '      - name: nome',
  '        type: choice',
  '        params:',
  '          values:',
  '            - "Ana"',
  '            - "Beto"',
  '  - trigger: "/cc"',
  '    label: "Formatado"',
  '    html: "<p><b>três</b></p>"',
  '  - trigger: "/dd"',
  '    label: "Markdown"',
  '    markdown: "**quatro**"',
  '',
].join('\n');

const OUTRO = 'matches:\n  - trigger: "/zz"\n    label: "Outro arquivo"\n    replace: "zz"\n';

const arquivos = () => [{ nome: 'Geral.yml', conteudo: ARQUIVO }, { nome: 'Pasta/Outro.yml', conteudo: OUTRO }];
const validar = (lista) => validarBiblioteca(lista);
const matchesDe = (conteudo) => parse(conteudo).matches;
const porTrigger = (conteudo, trigger) => matchesDe(conteudo).find((m) => m.trigger === trigger);

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

test('lerMatchesOficiais: atalho, nome, chave de texto e se pode ser editado', () => {
  const m = lerMatchesOficiais(ARQUIVO);
  assert.deepEqual(m.map((x) => [x.trigger, x.label, x.chave, x.editavel]), [
    ['/aa', 'Primeiro', 'replace', true],
    ['/bb', 'Com campo', 'replace', true],
    ['/cc', 'Formatado', 'html', true],
    ['/dd', 'Markdown', null, false],
  ]);
  assert.equal(m[1].valor, 'Olá {{nome}}!');
});

test('lerMatchesOficiais: arquivo com erro de sintaxe ou sem matches devolve lista vazia', () => {
  assert.deepEqual(lerMatchesOficiais('matches:\n  - trigger: "/a"\n   label: x\n    replace: ['), []);
  assert.deepEqual(lerMatchesOficiais(''), []);
  assert.deepEqual(lerMatchesOficiais('global_vars: []\n'), []);
});

test('impressaoDoMatch: igual para o mesmo match e diferente quando o texto, o nome ou o atalho mudam', () => {
  const base = { trigger: '/aa', label: 'x', chave: 'replace', valor: 'um' };
  assert.equal(impressaoDoMatch(base), impressaoDoMatch({ ...base }));
  for (const mudanca of [{ valor: 'dois' }, { label: 'y' }, { trigger: '/ab' }, { chave: 'html' }]) {
    assert.notEqual(impressaoDoMatch({ ...base, ...mudanca }), impressaoDoMatch(base), JSON.stringify(mudanca));
  }
});

// ---------------------------------------------------------------------------
// Editar
// ---------------------------------------------------------------------------

test('editar: altera só o match pedido; comentários, ordem e os outros matches ficam como estavam', () => {
  const novo = editar(ARQUIVO, { triggerOriginal: '/aa', trigger: '/aa', label: 'Primeiro editado', texto: 'um editado' });
  const antes = ARQUIVO.split('\n');
  const depois = novo.split('\n');
  assert.deepEqual(depois.filter((l, i) => l !== antes[i]).map((l) => l.trim()), ['label: "Primeiro editado"', 'replace: "um editado"']);
  assert.equal(depois.length, antes.length);
  assert.ok(novo.startsWith('# Cabeçalho do arquivo\n'));
  assert.ok(novo.includes('# comentário do primeiro'));
  for (const t of ['/bb', '/cc', '/dd']) assert.deepEqual(porTrigger(novo, t), porTrigger(ARQUIVO, t), t);
  assert.deepEqual(matchesDe(novo).map((m) => m.trigger), ['/aa', '/bb', '/cc', '/dd']);
});

test('editar: o bloco vars e os {{...}} ficam intactos', () => {
  const novo = editar(ARQUIVO, { triggerOriginal: '/bb', trigger: '/bb', label: 'Com campo 2', texto: 'Oi {{nome}}, tudo bem?' });
  assert.deepEqual(porTrigger(novo, '/bb').vars, porTrigger(ARQUIVO, '/bb').vars);
  assert.equal(porTrigger(novo, '/bb').replace, 'Oi {{nome}}, tudo bem?');
  assert.deepEqual(validarBiblioteca([{ nome: 'a.yml', conteudo: novo }]).erros, []);
});

test('editar: replace vira html (no mesmo lugar) e html volta a replace', () => {
  const html = editar(ARQUIVO, { triggerOriginal: '/aa', trigger: '/aa', label: 'Primeiro', html: '<p><b>um</b></p>' });
  const m = porTrigger(html, '/aa');
  assert.deepEqual(Object.keys(m), ['trigger', 'label', 'html'], 'a chave nova ocupa o lugar da antiga');
  assert.equal(m.html, '<p><b>um</b></p>');
  const volta = editar(html, { triggerOriginal: '/aa', trigger: '/aa', label: 'Primeiro', texto: 'um' });
  assert.deepEqual(Object.keys(porTrigger(volta, '/aa')), ['trigger', 'label', 'replace']);
  assert.equal(volta, ARQUIVO.replace('replace: "um"', 'replace: "um"'), 'voltou ao original, byte a byte');
});

test('editar: pode trocar o atalho; o antigo deixa de existir', () => {
  const novo = editar(ARQUIVO, { triggerOriginal: '/cc', trigger: '/novocc', label: 'Formatado', html: '<p><b>três</b></p>' });
  assert.deepEqual(matchesDe(novo).map((m) => m.trigger), ['/aa', '/bb', '/novocc', '/dd']);
});

test('editar: texto de várias linhas vira bloco literal e volta igual', () => {
  const texto = 'linha 1\nlinha 2\n\nlinha 4';
  const novo = editar(ARQUIVO, { triggerOriginal: '/aa', trigger: '/aa', label: 'Primeiro', texto });
  assert.match(novo, /replace: \|-\n      linha 1\n/);
  assert.equal(porTrigger(novo, '/aa').replace, texto);
});

test('editar (P12): texto que começa por TAB ou espaço NÃO vira bloco literal (o Espanso descartaria o arquivo)', () => {
  for (const texto of ['\tlinha 1\n linha 2', ' começa com espaço\nsegunda', '\n\nlinhas em branco no começo\nfim']) {
    const novo = editar(ARQUIVO, { triggerOriginal: '/aa', trigger: '/aa', label: 'Primeiro', texto });
    assert.doesNotMatch(novo, /replace: \|/, JSON.stringify(texto));
    assert.equal(porTrigger(novo, '/aa').replace, texto, JSON.stringify(texto));
  }
});

test('editar: uma linha só de espaço entre aspas volta igual (defeito da biblioteca yaml, P12)', () => {
  const texto = ' \n ';
  const novo = editar(ARQUIVO, { triggerOriginal: '/aa', trigger: '/aa', label: 'Primeiro', texto });
  assert.equal(porTrigger(novo, '/aa').replace, texto);
});

test('editar: aspas, dois-pontos, #, barras e acentos no texto e no nome', () => {
  const texto = 'Cuiabá-MT: "aspas" \'simples\' # não é comentário \\ barra {{nome}}';
  const novo = editar(ARQUIVO, { triggerOriginal: '/bb', trigger: '/bb', label: 'Nome: "x" # y', texto });
  assert.equal(porTrigger(novo, '/bb').replace, texto);
  assert.equal(porTrigger(novo, '/bb').label, 'Nome: "x" # y');
});

test('editar: match com markdown só pode ser removido; atalho inexistente e YAML inválido têm erro próprio', () => {
  const codigo = (fn) => { try { fn(); } catch (e) { assert.ok(e instanceof ErroOficial); return e.codigo; } return null; };
  assert.equal(codigo(() => editar(ARQUIVO, { triggerOriginal: '/dd', trigger: '/dd', label: 'x', texto: 'y' })), 'nao-editavel');
  assert.equal(codigo(() => editar(ARQUIVO, { triggerOriginal: '/nada', trigger: '/nada', label: 'x', texto: 'y' })), 'nao-encontrado');
  assert.equal(codigo(() => editar('matches:\n  - trigger: "/a"\n   label: x\n    replace: [', { triggerOriginal: '/a', trigger: '/a', label: 'x', texto: 'y' })), 'yaml-invalido');
  assert.equal(codigo(() => editar(ARQUIVO, { triggerOriginal: '/aa', trigger: '/aa', label: 'x' })), 'nao-editavel', 'sem texto');
  assert.equal(codigo(() => remover(ARQUIVO, '/nada')), 'nao-encontrado');
});

test('editar: um match com as DUAS chaves de texto (replace e html) não é editável', () => {
  const duplo = 'matches:\n  - trigger: "/aa"\n    label: "x"\n    replace: "a"\n    html: "<p>a</p>"\n';
  assert.equal(lerMatchesOficiais(duplo)[0].editavel, false);
  assert.throws(() => editar(duplo, { triggerOriginal: '/aa', trigger: '/aa', label: 'x', texto: 'y' }), (e) => e.codigo === 'nao-editavel');
});

// ---------------------------------------------------------------------------
// Remover
// ---------------------------------------------------------------------------

test('remover: tira só aquele match, mesmo o que não pode ser editado; o resto fica igual', () => {
  const novo = remover(ARQUIVO, '/bb');
  assert.deepEqual(matchesDe(novo).map((m) => m.trigger), ['/aa', '/cc', '/dd']);
  assert.ok(novo.includes('# comentário do primeiro'));
  assert.deepEqual(matchesDe(remover(ARQUIVO, '/dd')).map((m) => m.trigger), ['/aa', '/bb', '/cc']);
  assert.deepEqual(porTrigger(novo, '/cc'), porTrigger(ARQUIVO, '/cc'));
});

test('remover o último match deixa "matches: []", e o arquivo continua válido', () => {
  const um = 'matches:\n  - trigger: "/aa"\n    label: "x"\n    replace: "y"\n';
  assert.equal(remover(um, '/aa'), 'matches: []\n');
  assert.deepEqual(validarBiblioteca([{ nome: 'v.yml', conteudo: 'matches: []\n' }]).erros.map((e) => e.regra), []);
});

// ---------------------------------------------------------------------------
// Nos arquivos oficiais de verdade
// ---------------------------------------------------------------------------

const pastaOficial = path.join(__dirname, '..', 'snippets-oficiais');
const temOficiais = fs.existsSync(pastaOficial);

test('arquivos oficiais reais: editar um match muda só ele; remover tira só ele; 0 erros no conjunto', { skip: !temOficiais && 'snippets-oficiais/ não existe aqui (fica fora do git)' }, () => {
  const lista = fs.readdirSync(pastaOficial).filter((n) => n.endsWith('.yml')).map((nome) => ({ nome, conteudo: fs.readFileSync(path.join(pastaOficial, nome), 'utf8') }));
  const baseline = validarBiblioteca(lista);
  for (const arquivo of lista) {
    const matches = lerMatchesOficiais(arquivo.conteudo).filter((m) => m.editavel);
    if (matches.length === 0) continue;
    const alvo = matches[Math.floor(matches.length / 2)];
    const editado = editar(arquivo.conteudo, { triggerOriginal: alvo.trigger, trigger: alvo.trigger, label: `${alvo.label} (editado)`, ...(alvo.chave === 'html' ? { html: alvo.valor } : { texto: alvo.valor }) });
    const antes = arquivo.conteudo.split('\n');
    const depois = editado.split('\n');
    assert.ok(depois.length === antes.length, arquivo.nome);
    assert.equal(depois.filter((l, i) => l !== antes[i]).length, 1, `${arquivo.nome}: só a linha do nome muda`);
    const novaLista = lista.map((a) => (a.nome === arquivo.nome ? { ...a, conteudo: editado } : a));
    assert.equal(validarBiblioteca(novaLista).erros.length, baseline.erros.length, arquivo.nome);
    const sem = remover(arquivo.conteudo, alvo.trigger);
    assert.equal(lerMatchesOficiais(sem).length, lerMatchesOficiais(arquivo.conteudo).length - 1, arquivo.nome);
  }
});

// ---------------------------------------------------------------------------
// aplicarAjustes
// ---------------------------------------------------------------------------

const ajusteEditar = (arquivo, trigger, novo, base) => ({ arquivo, trigger, acao: 'editar', novo, base });
const ajusteRemover = (arquivo, trigger) => ({ arquivo, trigger, acao: 'remover' });
const impressaoDe = (conteudo, trigger) => impressaoDoMatch(lerMatchesOficiais(conteudo).find((m) => m.trigger === trigger));

test('aplicarAjustes: sem ajustes devolve os arquivos como estão', () => {
  const r = aplicarAjustes(arquivos(), [], validar);
  assert.deepEqual(r.arquivos, arquivos());
  assert.deepEqual(r.situacao, []);
});

test('aplicarAjustes: edita e remove em arquivos diferentes; os puros não são alterados', () => {
  const puros = arquivos();
  const copia = JSON.stringify(puros);
  const r = aplicarAjustes(puros, [
    ajusteEditar('Geral.yml', '/aa', { trigger: '/aa', label: 'Primeiro editado', replace: 'um editado' }, impressaoDe(ARQUIVO, '/aa')),
    ajusteRemover('Pasta/Outro.yml', '/zz'),
  ], validar);
  assert.equal(JSON.stringify(puros), copia, 'a entrada não foi mexida');
  assert.deepEqual(r.situacao.map((s) => [s.acao, s.estado, s.desatualizado]), [['editar', 'aplicado', false], ['remover', 'aplicado', false]]);
  assert.equal(porTrigger(r.arquivos[0].conteudo, '/aa').replace, 'um editado');
  assert.deepEqual(matchesDe(r.arquivos[1].conteudo), []);
});

test('aplicarAjustes: ajuste de um snippet que sumiu (arquivo ou atalho) fica "orfao" e não derruba nada', () => {
  const r = aplicarAjustes(arquivos(), [
    ajusteEditar('Some.yml', '/aa', { trigger: '/aa', label: 'x', replace: 'y' }),
    ajusteRemover('Geral.yml', '/nao-existe'),
    ajusteEditar('Geral.yml', '/aa', { trigger: '/aa', label: 'Primeiro editado', replace: 'ok' }, impressaoDe(ARQUIVO, '/aa')),
  ], validar);
  assert.deepEqual(r.situacao.map((s) => s.estado), ['orfao', 'orfao', 'aplicado']);
  assert.equal(porTrigger(r.arquivos[0].conteudo, '/aa').replace, 'ok');
});

test('aplicarAjustes: o oficial mudou depois da edição -> "desatualizado", mas o texto da pessoa vale', () => {
  const mudado = ARQUIVO.replace('replace: "um"', 'replace: "um (texto novo do oficial)"');
  const r = aplicarAjustes([{ nome: 'Geral.yml', conteudo: mudado }], [
    ajusteEditar('Geral.yml', '/aa', { trigger: '/aa', label: 'Primeiro', replace: 'meu texto' }, impressaoDe(ARQUIVO, '/aa')),
  ], validar);
  assert.equal(r.situacao[0].estado, 'aplicado');
  assert.equal(r.situacao[0].desatualizado, true);
  assert.equal(porTrigger(r.arquivos[0].conteudo, '/aa').replace, 'meu texto');
});

test('aplicarAjustes: sem "base" gravada, nunca marca desatualizado', () => {
  const r = aplicarAjustes(arquivos(), [ajusteEditar('Geral.yml', '/aa', { trigger: '/aa', label: 'x', replace: 'y' })], validar);
  assert.equal(r.situacao[0].desatualizado, false);
});

test('aplicarAjustes: atalho igual ao de outro snippet é recusado, com o motivo, e o oficial segue como estava', () => {
  const r = aplicarAjustes(arquivos(), [ajusteEditar('Geral.yml', '/aa', { trigger: '/zz', label: 'x', replace: 'y' })], validar);
  assert.equal(r.situacao[0].estado, 'recusado');
  assert.match(r.situacao[0].motivo, /\/zz/);
  assert.ok(r.situacao[0].problemas.some((p) => p.regra === 'trigger-duplicado'));
  assert.equal(r.arquivos[0].conteudo, ARQUIVO);
});

test('aplicarAjustes: atalho que é o começo de outro é recusado', () => {
  const r = aplicarAjustes(arquivos(), [ajusteEditar('Geral.yml', '/aa', { trigger: '/z', label: 'x', replace: 'y' })], validar);
  assert.equal(r.situacao[0].estado, 'recusado');
});

test('aplicarAjustes: {{campo}} apagado ou criado sem correspondência em vars é recusado', () => {
  const apagado = aplicarAjustes(arquivos(), [ajusteEditar('Geral.yml', '/bb', { trigger: '/bb', label: 'x', replace: 'Olá sem campo' })], validar);
  assert.equal(apagado.situacao[0].estado, 'recusado');
  assert.ok(apagado.situacao[0].problemas.some((p) => p.regra === 'var-nao-usada'), 'a variável sobrou');
  const criado = aplicarAjustes(arquivos(), [ajusteEditar('Geral.yml', '/bb', { trigger: '/bb', label: 'x', replace: 'Olá {{nome}} {{outro}}' })], validar);
  assert.equal(criado.situacao[0].estado, 'recusado');
  assert.ok(criado.situacao[0].problemas.some((p) => p.regra === 'var-indefinida'));
});

test('aplicarAjustes: html fora da lista permitida é recusado', () => {
  const r = aplicarAjustes(arquivos(), [ajusteEditar('Geral.yml', '/cc', { trigger: '/cc', label: 'x', html: '<p><script>x</script></p>' })], validar);
  assert.equal(r.situacao[0].estado, 'recusado');
  assert.equal(r.arquivos[0].conteudo, ARQUIVO);
});

test('aplicarAjustes: um ajuste recusado não impede os outros', () => {
  const r = aplicarAjustes(arquivos(), [
    ajusteEditar('Geral.yml', '/aa', { trigger: '/zz', label: 'x', replace: 'y' }),
    ajusteEditar('Geral.yml', '/cc', { trigger: '/cc', label: 'Formatado 2', html: '<p>novo</p>' }),
  ], validar);
  assert.deepEqual(r.situacao.map((s) => s.estado), ['recusado', 'aplicado']);
  assert.equal(porTrigger(r.arquivos[0].conteudo, '/cc').label, 'Formatado 2');
  assert.equal(porTrigger(r.arquivos[0].conteudo, '/aa').replace, 'um');
});

test('aplicarAjustes: o que já estava com problema antes não barra o ajuste (só o problema NOVO barra)', () => {
  const comAviso = ARQUIVO.replace('"Beto"', '"Beto"\n    # nada') + '  - trigger: "/ee"\n    label: "Sobra"\n    replace: "sem campo"\n    vars:\n      - name: sobra\n        type: date\n';
  const antes = problemasQueBloqueiam(validarBiblioteca([{ nome: 'Geral.yml', conteudo: comAviso }]));
  assert.ok(antes.some((p) => p.regra === 'var-nao-usada'), 'o oficial já tinha uma variável sobrando');
  const r = aplicarAjustes([{ nome: 'Geral.yml', conteudo: comAviso }], [ajusteEditar('Geral.yml', '/aa', { trigger: '/aa', label: 'Primeiro 2', replace: 'ok' })], validar);
  assert.equal(r.situacao[0].estado, 'aplicado');
});

test('aplicarAjustes: match que mudou de formato no oficial (agora markdown) é recusado, não derruba', () => {
  const r = aplicarAjustes(arquivos(), [ajusteEditar('Geral.yml', '/dd', { trigger: '/dd', label: 'x', replace: 'y' })], validar);
  assert.equal(r.situacao[0].estado, 'recusado');
  assert.match(r.situacao[0].motivo, /não pode ser editado/);
});

test('aplicarAjustes: editar e depois remover o mesmo snippet (dois ajustes) e ordem dos ajustes', () => {
  const r = aplicarAjustes(arquivos(), [
    ajusteRemover('Geral.yml', '/aa'),
    ajusteEditar('Geral.yml', '/bb', { trigger: '/aa', label: 'Agora é /aa', replace: 'Olá {{nome}}!' }, impressaoDe(ARQUIVO, '/bb')),
  ], validar);
  assert.deepEqual(r.situacao.map((s) => s.estado), ['aplicado', 'aplicado']);
  assert.deepEqual(matchesDe(r.arquivos[0].conteudo).map((m) => m.trigger), ['/aa', '/cc', '/dd']);
});

// ---------------------------------------------------------------------------
// Desempenho: o conjunto é validado uma vez, não uma por ajuste
// ---------------------------------------------------------------------------

function arquivoGrande(n) {
  const matches = Array.from({ length: n }, (_, k) => `  - trigger: "/t${String(k).padStart(3, '0')}x"\n    label: "Snippet ${k}"\n    replace: "texto ${k}"\n`).join('');
  return [{ nome: 'Grande.yml', conteudo: `matches:\n${matches}` }];
}
const contador = () => {
  const c = { chamadas: 0 };
  c.validar = (lista) => { c.chamadas += 1; return validarBiblioteca(lista); };
  return c;
};

test('aplicarAjustes: com 30 ajustes bons, o validador roda 2 vezes (o puro e o resultado), não 31', () => {
  const puros = arquivoGrande(60);
  const ajustes = Array.from({ length: 30 }, (_, k) => ajusteEditar('Grande.yml', `/t${String(k).padStart(3, '0')}x`, { trigger: `/t${String(k).padStart(3, '0')}x`, label: `Editado ${k}`, replace: `novo ${k}` }));
  const c = contador();
  const r = aplicarAjustes(puros, ajustes, c.validar);
  assert.equal(c.chamadas, 2);
  assert.deepEqual([...new Set(r.situacao.map((s) => s.estado))], ['aplicado']);
  assert.equal(lerMatchesOficiais(r.arquivos[0].conteudo).filter((m) => m.label.startsWith('Editado')).length, 30);
});

test('aplicarAjustes: com um ajuste ruim no meio de vários, só ele é recusado e os outros valem (isolamento)', () => {
  const puros = arquivoGrande(20);
  const bom = (k) => ajusteEditar('Grande.yml', `/t${String(k).padStart(3, '0')}x`, { trigger: `/t${String(k).padStart(3, '0')}x`, label: `Editado ${k}`, replace: `novo ${k}` });
  const ruim = ajusteEditar('Grande.yml', '/t005x', { trigger: '/t007x', label: 'Conflito', replace: 'x' }); // o atalho de outro snippet
  const r = aplicarAjustes(puros, [bom(1), bom(2), ruim, bom(8), bom(9)], contador().validar);
  assert.deepEqual(r.situacao.map((s) => s.estado), ['aplicado', 'aplicado', 'recusado', 'aplicado', 'aplicado']);
  assert.match(r.situacao[2].motivo, /\/t007x/);
  const labels = lerMatchesOficiais(r.arquivos[0].conteudo).map((m) => m.label);
  assert.ok(labels.includes('Editado 1') && labels.includes('Editado 9'));
  assert.ok(labels.includes('Snippet 5'), 'o snippet do ajuste recusado ficou como o oficial');
  assert.ok(!labels.includes('Conflito'));
});

test('aplicarAjustes: dois ajustes que SÓ juntos criam um problema (atalhos iguais): o segundo é o recusado', () => {
  const puros = arquivoGrande(10);
  const r = aplicarAjustes(puros, [
    ajusteEditar('Grande.yml', '/t001x', { trigger: '/novox', label: 'A', replace: 'a' }),
    ajusteEditar('Grande.yml', '/t002x', { trigger: '/novox', label: 'B', replace: 'b' }),
  ], validar);
  assert.deepEqual(r.situacao.map((s) => s.estado), ['aplicado', 'recusado']);
});
