'use strict';

// Marco 24: scripts/aplicar-links-textblaze.js, com exportações e YAML de mentira (os textos reais ficam fora do git).

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDocument } = require('yaml');
const { linksDaExportacao, envolverLink, jaTemLink, aplicarLinks } = require('../scripts/aplicar-links-textblaze');
const { validarBiblioteca } = require('../src/shared/validador');

const OPCOES_YAML = { lineWidth: 0, doubleQuotedAsJSON: true };

const exportacao = (snippets) => ({ version: 1, folders: [{ name: 'Pasta', snippets }] });

test('linksDaExportacao: texto e endereço de cada link, pelo atalho normalizado; âncora vazia e endereço recusado ficam de fora', () => {
  const { porAtalho, problemas } = linksDaExportacao(exportacao([
    { name: 'A', shortcut: '/Médico', type: 'text', text: '', html: '<p>Veja o <a href="https://www.gov.br/saude?a=1&amp;b=2" style="x"><span>portal&nbsp;da</span> saúde</a>.</p>' },
    { name: 'B', shortcut: '/b', type: 'text', text: '', html: '<p><a href="https://a.com"></a> e <a href="javascript:x">mau</a></p>' },
    { name: 'C', shortcut: '/c', type: 'text', text: 'sem link', html: '<p>sem link</p>' },
  ]));
  assert.deepEqual(porAtalho.get('/medico'), [{ texto: 'portal da saúde', href: 'https://www.gov.br/saude?a=1&b=2' }]);
  assert.equal(porAtalho.has('/b'), false);
  assert.equal(porAtalho.has('/c'), false);
  assert.deepEqual(problemas.map((p) => p.motivo), ['link sem texto (âncora vazia na exportação)', 'endereço que o TextCDSP não aceita']);
});

test('linksDaExportacao: --renomear leva o link para o atalho novo', () => {
  const { porAtalho } = linksDaExportacao(exportacao([{ shortcut: '/x', html: '<a href="https://a.com">t</a>' }]), { renomear: { '/x': '/xnovo' } });
  assert.ok(porAtalho.has('/xnovo'));
});

test('envolverLink: envolve só o trecho de texto, com espaço, quebra ou &nbsp; entre as palavras', () => {
  assert.deepEqual(envolverLink('<p>Veja o portal da saúde.</p>', 'portal da saúde', 'https://a.com'),
    { fragmento: '<p>Veja o <a href="https://a.com">portal da saúde</a>.</p>', fim: '<p>Veja o <a href="https://a.com">portal da saúde</a>'.length });
  assert.equal(envolverLink('<p>portal&nbsp;da saúde</p>', 'portal da saúde', 'https://a.com').fragmento, '<p><a href="https://a.com">portal&nbsp;da saúde</a></p>');
  // Em pedaço desequilibrado (valor de uma opção), nada além do trecho muda.
  assert.equal(envolverLink('fim</p><p>no site oficial', 'site oficial', 'https://a.com').fragmento, 'fim</p><p>no <a href="https://a.com">site oficial</a>');
});

test('envolverLink: não pega texto dentro de tag, dentro de outro link, nem cortado por uma tag', () => {
  assert.equal(envolverLink('<span title="portal">x</span>', 'portal', 'https://a.com'), null);
  assert.equal(envolverLink('<a href="https://b.com">portal</a>', 'portal', 'https://a.com'), null);
  assert.equal(envolverLink('<b>portal</b> da saúde', 'portal da saúde', 'https://a.com'), null);
  // Escapes: & e aspas no texto e no endereço.
  assert.equal(envolverLink('<p>A &amp; B</p>', 'A & B', 'https://a.com/?x="1"&y=2').fragmento, '<p><a href="https://a.com/?x=&quot;1&quot;&amp;y=2">A &amp; B</a></p>');
});

test('envolverLink: a partir de `desde` (a segunda ocorrência)', () => {
  const primeiro = envolverLink('ChatGPT e ChatGPT', 'ChatGPT', 'https://a.com');
  const segundo = envolverLink(primeiro.fragmento, 'ChatGPT', 'https://b.com', primeiro.fim);
  assert.equal(segundo.fragmento, '<a href="https://a.com">ChatGPT</a> e <a href="https://b.com">ChatGPT</a>');
});

const YAML = `matches:
  - trigger: "/um"
    label: "Um"
    html: "<p>Veja o portal da saúde e o {{opcao}}</p>"
    vars:
      - name: "opcao"
        type: "choice"
        params:
          values:
            - label: "Não incluir"
              id: ""
            - label: "Incluir"
              id: "fim</p><p>site oficial"
  - trigger: "/dois"
    label: "Dois"
    replace: "texto simples"
`;

test('aplicarLinks: no html e no valor das opções; o resto do arquivo não muda; rodar de novo não duplica', () => {
  const porAtalho = new Map([['/um', [{ texto: 'portal da saúde', href: 'https://a.com' }, { texto: 'site oficial', href: 'https://b.com' }, { texto: 'não existe', href: 'https://c.com' }]], ['/tres', [{ texto: 'x', href: 'https://d.com' }]]]);
  const doc = parseDocument(YAML);
  const r = aplicarLinks([{ nome: 'A.yml', documento: doc }], porAtalho);
  assert.deepEqual(r.aplicados.map((a) => a.campo), ['html', 'opção de opcao']);
  assert.deepEqual(r.naoAchados.map((a) => a.texto), ['não existe']);
  assert.deepEqual(r.semSnippet, ['/tres']);
  const novo = doc.toString(OPCOES_YAML);
  assert.match(novo, /<a href=\\"https:\/\/a\.com\\">portal da saúde<\/a>/);
  assert.match(novo, /fim<\/p><p><a href=\\"https:\/\/b\.com\\">site oficial<\/a>/);
  assert.equal(novo.replace(/<a href=\\"[^"\\]*\\">/g, '').replace(/<\/a>/g, ''), parseDocument(YAML).toString(OPCOES_YAML));
  // O validador aceita o resultado.
  const { erros } = validarBiblioteca([{ nome: 'A.yml', conteudo: novo }]);
  assert.deepEqual(erros, []);
  // De novo: já tinha, nada muda.
  const doc2 = parseDocument(novo);
  const r2 = aplicarLinks([{ nome: 'A.yml', documento: doc2 }], porAtalho);
  assert.equal(r2.alterados.size, 0);
  assert.equal(doc2.toString(OPCOES_YAML), novo);
  assert.equal(jaTemLink('<a href="https://a.com">portal da saúde</a>', 'portal da saúde', 'https://a.com'), true);
});
