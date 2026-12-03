'use strict';

// Inserir com campos (Marco 21): o que o validador descreve e o texto que o TextCDSP monta com as respostas.

const test = require('node:test');
const assert = require('node:assert/strict');
const { validarBiblioteca } = require('../src/shared/validador');
const {
  TAMANHO_MAXIMO_CAMPO,
  MENSAGEM_RESPOSTAS,
  precisaPreencher,
  camposParaAJanela,
  validarRespostas,
  montarTextoPreenchido,
} = require('../src/shared/preenchimento');

const hoje = new Date(2026, 11, 3, 10, 0);
const m = (extra) => `matches:\n  - trigger: "/a1"\n    label: "x"\n${extra}`;
const snippetDe = (yaml) => {
  const r = validarBiblioteca([{ nome: 'a.yml', conteudo: yaml }]);
  assert.deepEqual(r.erros, [], JSON.stringify(r.erros));
  return r.snippets[0];
};
const montar = (s, respostas, extra = {}) => montarTextoPreenchido(s, respostas, { agora: hoje, ...extra });

const FORM = '    vars:\n      - name: form1\n        type: form\n        params:\n          layout: |\n            Nome da parte: [[nome]]\n            Observações: [[obs]]\n          fields:\n            nome:\n              default: "Fulano"\n            obs:\n              multiline: true\n';
const ESCOLHA = '      - name: opcao_1\n        type: choice\n        params:\n          values:\n            - label: "Não incluir: busca patrimonial"\n              id: ""\n            - label: "Incluir: busca patrimonial"\n              id: "<b>busca</b> patrimonial"\n';

// ---------------------------------------------------------------------------
// O que o validador descreve
// ---------------------------------------------------------------------------

test('validador: formulário e escolha viram campos, com rótulo do layout e da escolha ("Incluir: X" → X)', () => {
  const s = snippetDe(m(`    html: "<p>{{form1.nome}}</p><p>{{form1.obs}}</p><p>{{opcao_1}}</p>"\n${FORM}${ESCOLHA}`));
  assert.equal(s.preenchimento.possivel, true);
  assert.deepEqual(camposParaAJanela(s), [
    { chave: 'form1.nome', tipo: 'texto', rotulo: 'Nome da parte', padrao: 'Fulano' },
    { chave: 'form1.obs', tipo: 'texto-longo', rotulo: 'Observações', padrao: '' },
    { chave: 'opcao_1', tipo: 'escolha', rotulo: 'busca patrimonial', opcoes: ['Não incluir: busca patrimonial', 'Incluir: busca patrimonial'] },
  ]);
  assert.equal(precisaPreencher(s), true);
  // O texto das opções não vai para a janela.
  assert.doesNotMatch(JSON.stringify(camposParaAJanela(s)), /<b>busca/);
});

test('validador: sem rótulo no layout, o nome do campo vira rótulo ("data_de_nascimento" → "Data de nascimento")', () => {
  const s = snippetDe(m('    replace: "{{f.data_de_nascimento}}"\n    vars:\n      - name: f\n        type: form\n        params:\n          layout: "[[data_de_nascimento]]"\n'));
  assert.equal(camposParaAJanela(s)[0].rotulo, 'Data de nascimento');
});

test('validador: só data ou área de transferência não precisa de formulário (mas pode inserir)', () => {
  const data = snippetDe(m('    replace: "{{d}}"\n    vars:\n      - name: d\n        type: date\n        params:\n          format: "%d/%m/%Y"\n'));
  const cola = snippetDe(m('    replace: "{{c}}"\n    vars:\n      - name: c\n        type: clipboard\n'));
  for (const s of [data, cola]) {
    assert.equal(s.preenchimento.possivel, true);
    assert.equal(precisaPreencher(s), false);
  }
  assert.deepEqual(cola.preenchimento.areaDeTransferencia, ['c']);
});

test('validador: echo, random e variável global não são preenchidos pelo TextCDSP', () => {
  const echo = snippetDe(m('    replace: "{{e}}"\n    vars:\n      - name: e\n        type: echo\n        params:\n          echo: "oi"\n'));
  const random = snippetDe(m('    replace: "{{r}}"\n    vars:\n      - name: r\n        type: random\n        params:\n          choices: ["a", "b"]\n'));
  const global = validarBiblioteca([{ nome: 'a.yml', conteudo: 'global_vars:\n  - name: g\n    type: date\n    params:\n      format: "%d"\nmatches:\n  - trigger: "/a1"\n    label: "x"\n    replace: "{{g}}"\n' }]).snippets[0];
  for (const s of [echo, random, global]) assert.equal(s.preenchimento.possivel, false);
  assert.deepEqual(camposParaAJanela(echo), []);
});

test('validador: um valor que cita outra variável não é preenchido (o TextCDSP não encadeia variáveis)', () => {
  const s = validarBiblioteca([{ nome: 'a.yml', conteudo: m('    replace: "{{o}}"\n    vars:\n      - name: d\n        type: date\n        params:\n          format: "%d"\n      - name: o\n        type: choice\n        params:\n          values:\n            - label: "A"\n              id: "dia {{d}}"\n') }]).snippets[0];
  assert.equal(s.preenchimento.possivel, false);
});

// ---------------------------------------------------------------------------
// As respostas
// ---------------------------------------------------------------------------

test('respostas: faltando, de tipo errado ou com opção que não existe, são recusadas', () => {
  const s = snippetDe(m(`    replace: "{{form1.nome}} {{form1.obs}} {{opcao_1}}"\n${FORM}${ESCOLHA}`));
  const boas = { 'form1.nome': 'a', 'form1.obs': 'b', opcao_1: 1 };
  assert.equal(validarRespostas(s, boas).ok, true);
  for (const ruins of [null, [], 'x', {}, { ...boas, opcao_1: 2 }, { ...boas, opcao_1: -1 }, { ...boas, opcao_1: '1' }, { ...boas, opcao_1: 0.5 }, { ...boas, 'form1.nome': 3 }, { 'form1.nome': 'a', opcao_1: 0 }]) {
    assert.deepEqual(validarRespostas(s, ruins), { ok: false, mensagem: MENSAGEM_RESPOSTAS }, JSON.stringify(ruins));
  }
  const grande = validarRespostas(s, { ...boas, 'form1.obs': 'x'.repeat(TAMANHO_MAXIMO_CAMPO + 1) });
  assert.equal(grande.ok, false);
  assert.match(grande.mensagem, /Observações/);
});

test('respostas: chaves a mais são ignoradas (só entram os campos do atalho)', () => {
  const s = snippetDe(m(`    replace: "{{opcao_1}}"\n    vars:\n${ESCOLHA}`));
  const r = montar(s, { opcao_1: 0, __proto__x: 'y', outro: 'z' });
  assert.deepEqual(r, { ok: true, texto: '', html: null });
});

// ---------------------------------------------------------------------------
// O texto montado
// ---------------------------------------------------------------------------

test('replace: o valor digitado entra como está (com as quebras de linha), e a escolha entra pelo texto da opção', () => {
  const s = snippetDe(m(`    replace: "A: {{form1.nome}}\\nB: {{form1.obs}}\\nC: {{opcao_1}}"\n${FORM}${ESCOLHA}`));
  const r = montar(s, { 'form1.nome': '<Maria> & cia', 'form1.obs': 'l1\r\nl2', opcao_1: 1 });
  assert.deepEqual(r, { ok: true, texto: 'A: <Maria> & cia\nB: l1\nl2\nC: <b>busca</b> patrimonial', html: null });
});

test('html: o valor digitado é escapado e as quebras viram <br>; a escolha entra como html (P13 e P14)', () => {
  const s = snippetDe(m(`    html: "<p>{{form1.nome}}</p><p>{{form1.obs}}</p><p>{{opcao_1}}</p>"\n${FORM}${ESCOLHA}`));
  const r = montar(s, { 'form1.nome': '<Maria> & "cia"', 'form1.obs': 'l1\nl2', opcao_1: 1 });
  assert.equal(r.ok, true);
  assert.equal(r.html, '<p>&lt;Maria&gt; &amp; &quot;cia&quot;</p><p>l1<br>l2</p><p><b>busca</b> patrimonial</p>');
  assert.equal(r.texto, '<Maria> & "cia"\nl1\nl2\nbusca patrimonial');
});

test('html: "Não incluir" (opção vazia) some sem deixar marca', () => {
  const s = snippetDe(m(`    html: "<p>Antes{{opcao_1}}</p>"\n    vars:\n${ESCOLHA}`));
  assert.equal(montar(s, { opcao_1: 0 }).html, '<p>Antes</p>');
});

test('html: o resultado passa pela lista permitida (nada de script ou atributo, mesmo que venha num campo ou numa opção)', () => {
  const s = snippetDe(m(`    html: "<p>{{form1.nome}}</p>{{opcao_1}}"\n${FORM}${ESCOLHA}`));
  const r = montar(s, { 'form1.nome': '<script>alert(1)</script>', 'form1.obs': '', opcao_1: 1 });
  assert.doesNotMatch(r.html, /<script/);
  assert.match(r.html, /&lt;script&gt;/);
});

test('data e área de transferência entram junto com os campos; a área de transferência é escapada no html', () => {
  const s = snippetDe(m('    html: "<p>{{c}} em {{d}}</p>"\n    vars:\n      - name: c\n        type: clipboard\n      - name: d\n        type: date\n        params:\n          format: "%d/%m/%Y"\n'));
  const r = montar(s, {}, { areaDeTransferencia: 'x < y' });
  assert.equal(r.html, '<p>x &lt; y em 03/12/2026</p>');
  assert.equal(montar(s, undefined, {}).html, '<p> em 03/12/2026</p>');
});

test('snippet sem preenchimento possível não monta nada', () => {
  const s = snippetDe(m('    replace: "{{e}}"\n    vars:\n      - name: e\n        type: echo\n        params:\n          echo: "oi"\n'));
  assert.deepEqual(montar(s, {}), { ok: false, mensagem: MENSAGEM_RESPOSTAS });
  assert.equal(validarRespostas(null, {}).ok, false);
});
