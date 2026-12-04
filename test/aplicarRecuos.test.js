'use strict';

// scripts/aplicar-recuos-textblaze.js, com exportações e YAML de mentira (os textos reais ficam fora do git).

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDocument } = require('yaml');
const { recuosDaExportacao, recuarParagrafo, aplicarRecuos } = require('../scripts/aplicar-recuos-textblaze');
const { validarBiblioteca } = require('../src/shared/validador');
const F = require('../src/shared/formatacao');

const OPCOES_YAML = { lineWidth: 0, doubleQuotedAsJSON: true };
const TAB = String.fromCharCode(9);
const exportacao = (snippets) => ({ version: 1, folders: [{ name: 'Pasta', snippets }] });

test('recuosDaExportacao: linhas com tabulação no começo; itens de lista, linhas vazias e começos curtos ficam de fora', () => {
  const texto = ['Título', `${TAB}O Ministério da Saúde, por meio de {formtext: name=x} seu corpo`, `${TAB}${TAB}Dois recuos aqui no começo`,
    `${TAB}* item de lista`, `${TAB}1. item numerado`, TAB, `${TAB}(...)`].join('\n');
  const { porAtalho, curtos } = recuosDaExportacao(exportacao([{ shortcut: '/MS', text: texto }]));
  assert.deepEqual(porAtalho.get('/ms'), [
    { tabs: 1, comeco: 'O Ministério da Saúde, por meio de' },
    { tabs: 2, comeco: 'Dois recuos aqui no começo' },
  ]);
  assert.equal(curtos.length, 2); // a linha só com tabulação e o "(...)"
});

test('recuarParagrafo: só no começo de um parágrafo, dentro das tags de texto, mesmo com tag no meio do começo', () => {
  const html = '<p>Antes. O texto aparece aqui no meio.</p><p style="text-align:justify"><span style="font-size:14pt">O texto <b>aparece</b> aqui</span></p>';
  const r = recuarParagrafo(html, 'O texto aparece aqui', 1);
  assert.equal(r.fragmento, '<p>Antes. O texto aparece aqui no meio.</p><p style="text-align:justify"><span style="font-size:14pt">&#9;O texto <b>aparece</b> aqui</span></p>');
  // De novo: já tinha.
  assert.equal(recuarParagrafo(r.fragmento, 'O texto aparece aqui', 1).jaTinha, true);
  // Duas tabulações; depois de <br> também é começo de linha.
  assert.equal(recuarParagrafo('linha<br>Segunda linha aqui', 'Segunda linha aqui', 2).fragmento, 'linha<br>&#9;&#9;Segunda linha aqui');
  // Nomes de caractere e &nbsp; no html casam com o texto da exportação.
  assert.equal(recuarParagrafo('<p>A &amp; B&nbsp;juntos</p>', 'A & B juntos', 1).fragmento, '<p>&#9;A &amp; B&nbsp;juntos</p>');
  // No meio de um parágrafo: não.
  assert.equal(recuarParagrafo('<p>Antes O texto</p>', 'O texto', 1), null);
});

test('recuarParagrafo: num pedaço desequilibrado (valor de opção), o começo do pedaço vale como começo de parágrafo', () => {
  assert.equal(recuarParagrafo('Texto da opção</p><p>Outro', 'Texto da opção', 1).fragmento, '&#9;Texto da opção</p><p>Outro');
});

const YAML = `matches:
  - trigger: "/um"
    label: "Um"
    html: "<p>Título</p><p>Primeiro parágrafo com recuo. {{opcao}}</p>"
    vars:
      - name: "opcao"
        type: "choice"
        params:
          values:
            - label: "Não incluir"
              id: ""
            - label: "Incluir"
              id: "</p><p>Parágrafo da opção com recuo."
  - trigger: "/dois"
    label: "Dois"
    replace: "Texto simples com recuo"
`;

test('aplicarRecuos: no html e nas opções; texto simples fica de fora; o resto não muda; rodar de novo não duplica', () => {
  const porAtalho = new Map([
    ['/um', [{ tabs: 1, comeco: 'Primeiro parágrafo com recuo.' }, { tabs: 1, comeco: 'Parágrafo da opção com recuo.' }]],
    ['/dois', [{ tabs: 1, comeco: 'Texto simples com recuo' }]],
    ['/tres', [{ tabs: 1, comeco: 'Não existe nos oficiais' }]],
  ]);
  const doc = parseDocument(YAML);
  const r = aplicarRecuos([{ nome: 'A.yml', documento: doc }], porAtalho);
  assert.equal(r.aplicados, 2);
  assert.deepEqual(r.textoSimples, ['/dois']);
  assert.deepEqual(r.semSnippet, ['/tres']);
  const novo = doc.toString(OPCOES_YAML);
  assert.match(novo, /<p>&#9;Primeiro parágrafo com recuo\./);
  assert.match(novo, /<\/p><p>&#9;Parágrafo da opção com recuo\./);
  assert.equal(novo.replace(/&#9;/g, ''), parseDocument(YAML).toString(OPCOES_YAML));
  assert.deepEqual(validarBiblioteca([{ nome: 'A.yml', conteudo: novo }]).erros, []);
  const doc2 = parseDocument(novo);
  const r2 = aplicarRecuos([{ nome: 'A.yml', documento: doc2 }], porAtalho);
  assert.equal(r2.alterados.size, 0);
  assert.equal(r2.jaTinham, 2);
});

test('P19: a tabulação passa pela limpeza como tabulação (&#9;) e vira "\\t" em texto puro', () => {
  assert.equal(F.limparHtml('<p><span style="white-space:pre-wrap">\t</span>A</p>').html, '<p>&#9;A</p>');
  assert.equal(F.limparHtml('<p>&#9;B</p>').html, '<p>&#9;B</p>');
  assert.equal(F.htmlParaTexto('<p>&#9;B</p>'), `${TAB}B\n`);
});
