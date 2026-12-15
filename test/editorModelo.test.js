'use strict';

// O modelo do editor de texto formatado (src/shared/editorModelo.js): sem DOM, tudo em memória.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const M = require('../src/shared/editorModelo');
const F = require('../src/shared/formatacao');

const NBSP = String.fromCharCode(160);
const texto = (t) => M.textoParaModelo(t);
const html = (m) => M.modeloParaHtml(m);
const doHtml = (h, opcoes) => M.htmlParaModelo(h, opcoes);

// ---------------------------------------------------------------------------
// Texto <-> modelo
// ---------------------------------------------------------------------------

test('texto: cada linha é um parágrafo e o texto volta igual', () => {
  const m = texto('um\ndois\n\ntrês');
  assert.equal(m.length, 4);
  assert.equal(M.modeloParaTexto(m), 'um\ndois\n\ntrês');
  assert.equal(M.modeloParaTexto(texto('a\r\nb')), 'a\nb');
  assert.equal(M.modeloParaTexto(texto('')), '');
  assert.equal(M.total(texto('ab\ncd')), 5, 'o salto entre blocos conta 1');
});

test('temFormatacao: texto puro não tem; negrito, lista e alinhamento têm', () => {
  assert.equal(M.temFormatacao(texto('a\nb')), false);
  assert.equal(M.temFormatacao(doHtml('<p>a <b>b</b></p>')), true);
  assert.equal(M.temFormatacao(doHtml('<ul><li>a</li></ul>')), true);
  assert.equal(M.temFormatacao(doHtml('<p style="text-align:center">a</p>')), true);
  assert.equal(M.temFormatacao(doHtml('<p>a</p><p>b</p>')), false);
});

// ---------------------------------------------------------------------------
// Formatar
// ---------------------------------------------------------------------------

test('aplicarFormato e alternarFormato: negrito num pedaço, e de novo para tirar', () => {
  const m = M.alternarFormato(texto('Olá mundo'), 0, 3, 'b');
  assert.equal(html(m), '<p><b>Olá</b> mundo</p>');
  assert.equal(html(M.alternarFormato(m, 0, 3, 'b')), '<p>Olá mundo</p>');
  // se só parte do trecho tem, liga em todo ele
  assert.equal(html(M.alternarFormato(m, 0, 9, 'b')), '<p><b>Olá mundo</b></p>');
});

test('aplicarFormato: cor, grifo, fonte e tamanho; null tira', () => {
  let m = M.aplicarFormato(texto('abc'), 0, 3, { cor: '#c00000', fundo: '#ffff00', fonte: 'Times New Roman', tamanho: 14 });
  assert.equal(html(m), '<p><span style="color:#c00000;background-color:#ffff00;font-family:\'Times New Roman\';font-size:14pt">abc</span></p>');
  // tira a cor e o grifo só do "b"
  m = M.aplicarFormato(m, 1, 2, { cor: null, fundo: null });
  const estilo = "font-family:'Times New Roman';font-size:14pt";
  const cheio = `color:#c00000;background-color:#ffff00;${estilo}`;
  assert.equal(html(m), `<p><span style="${cheio}">a</span><span style="${estilo}">b</span><span style="${cheio}">c</span></p>`);
});

test('o formato escolhido atravessa blocos e a quebra entre eles não é formatada', () => {
  const m = M.aplicarFormato(texto('ab\ncd'), 1, 4, { b: true });
  assert.equal(html(m), '<p>a<b>b</b></p><p><b>c</b>d</p>');
});

test('resumirFormato: valor igual em todo o texto, "" se ninguém tem, null se for misto', () => {
  const m = doHtml('<p><b>a</b><span style="color:#ff0000">b</span></p>');
  assert.deepEqual(M.resumirFormato(m, 0, 1), { b: true, i: false, u: false, s: false, sup: false, cor: '', fundo: '', fonte: '', tamanho: '', link: '' });
  assert.equal(M.resumirFormato(m, 0, 2).b, false);
  assert.equal(M.resumirFormato(m, 1, 2).cor, '#ff0000');
  assert.equal(M.resumirFormato(doHtml('<p><span style="color:#ff0000">a</span>b</p>'), 0, 2).cor, null);
  // cursor sem seleção: vale o caractere antes dele
  assert.equal(M.resumirFormato(m, 1, 1).b, true);
  assert.deepEqual(M.formatoNoCursor(m, 1), { b: true });
});

test('limparFormatacao: tira o formato do intervalo e o alinhamento; lista continua lista', () => {
  const m = doHtml('<p style="text-align:center"><b>a</b> <span style="color:#ff0000">b</span></p><ul><li><i>c</i></li></ul>');
  assert.equal(html(M.limparFormatacao(m, 0, 3)), '<p>a b</p><ul><li><i>c</i></li></ul>');
  assert.equal(html(M.limparFormatacao(m, 0, M.total(m))), '<p>a b</p><ul><li>c</li></ul>');
});

// ---------------------------------------------------------------------------
// Listas
// ---------------------------------------------------------------------------

test('alternarLista: vira lista numerada, e de novo volta a parágrafo; troca de tipo', () => {
  const m = texto('um\ndois\ntrês');
  const lista = M.alternarLista(m, 0, 6, 'ol');
  assert.equal(html(lista), '<ol><li>um</li><li>dois</li></ol><p>três</p>');
  assert.equal(html(M.alternarLista(lista, 0, 6, 'ol')), '<p>um</p><p>dois</p><p>três</p>');
  assert.equal(html(M.alternarLista(lista, 0, 6, 'ul')), '<ul><li>um</li><li>dois</li></ul><p>três</p>');
});

test('alternarLista: a linha depois de uma quebra (<br>) dentro de um item vira o item seguinte', () => {
  // o caso relatado: o item 1 tem linhas em branco e mais linhas dentro dele; "1." na última linha cria o "2."
  const m = doHtml('<ol><li>Intimação <b>TESTE</b><br><br><br>DSA<br>DSD</li></ol>');
  const pos = 23; // dentro de "DSD"
  const r = M.alternarLista(m, pos, pos, 'ol');
  assert.equal(html(r), '<ol><li>Intimação <b>TESTE</b><br><br><br>DSA</li><li>DSD</li></ol>');
  assert.equal(M.total(r), M.total(m), 'as posições não mudam: a seleção continua valendo');
});

test('alternarLista: num parágrafo com quebras, só a linha do cursor vira item', () => {
  const m = doHtml('<p>a<br>b<br>c</p>');
  assert.equal(html(M.alternarLista(m, 2, 2, 'ol')), '<p>a</p><ol><li>b</li></ol><p>c</p>');
  // a quebra mantém o formato que tinha
  const negrito = doHtml('<p><b>a<br>b</b><br>c</p>');
  assert.equal(html(M.alternarLista(negrito, 4, 4, 'ul')), '<p><b>a<br>b</b></p><ul><li>c</li></ul>');
});

test('alternarLista: a seleção de várias linhas vira um item por linha, e de novo volta a parágrafos', () => {
  const m = doHtml('<p>a<br>b<br>c</p>');
  const lista = M.alternarLista(m, 0, 5, 'ul');
  assert.equal(html(lista), '<ul><li>a</li><li>b</li><li>c</li></ul>');
  assert.equal(html(M.alternarLista(lista, 0, 5, 'ul')), '<p>a</p><p>b</p><p>c</p>');
});

test('alternarLista: na primeira linha de um item com quebras, o item inteiro sai da lista', () => {
  const m = doHtml('<ol><li>a<br>b</li></ol>');
  assert.equal(html(M.alternarLista(m, 0, 0, 'ol')), '<p>a<br>b</p>');
});

test('alternarLista: a linha que continua um item de sublista vira item no mesmo nível', () => {
  const m = doHtml('<ul><li>a<ul><li>b<br>c</li></ul></li></ul>');
  assert.equal(html(M.alternarLista(m, 4, 4, 'ul')), '<ul><li>a<ul><li>b</li><li>c</li></ul></li></ul>');
});

test('alternarLista: no meio de um item com quebras, as linhas de baixo continuam no item novo (não viram outro item)', () => {
  // item "a / b / c" (Shift+Enter); cursor em "b"
  const m = doHtml('<ul><li>a<br>b<br>c</li></ul>');
  assert.equal(html(M.alternarLista(m, 2, 2, 'ul')), '<ul><li>a</li><li>b<br>c</li></ul>');
  // trocando para a outra lista, "c" também não ganha marcador próprio
  assert.equal(html(M.alternarLista(m, 2, 2, 'ol')), '<ul><li>a</li></ul><ol><li>b<br>c</li></ol>');
  // num parágrafo, as linhas de baixo continuam parágrafo
  assert.equal(html(M.alternarLista(doHtml('<p>a<br>b<br>c</p>'), 2, 2, 'ol')), '<p>a</p><ol><li>b</li></ol><p>c</p>');
});

test('nomes de caractere: colar html com &ldquo; &rdquo; &ndash; &sect; &ordm; dá os caracteres, e eles voltam iguais', () => {
  const m = doHtml('<p>&ldquo;precedente obrigat&oacute;rio&rdquo; &ndash; art. 543-C, &sect; 1&ordm;</p>');
  assert.equal(M.modeloParaTexto(m), '“precedente obrigatório” – art. 543-C, § 1º');
  // salvar e reabrir: o html gravado tem os caracteres, nunca "&amp;ldquo;"
  const gravado = html(m);
  assert.doesNotMatch(gravado, /&amp;|&ldquo;/);
  assert.equal(M.modeloParaTexto(doHtml(gravado)), '“precedente obrigatório” – art. 543-C, § 1º');
});

test('nomes de caractere gravados como texto (o defeito antigo, "&amp;ldquo;" no html) são consertados ao abrir', () => {
  const m = doHtml('<p>o STJ fixou &amp;ldquo;precedente&amp;rdquo; e Fulano &amp; Cia</p>');
  assert.equal(M.modeloParaTexto(m), 'o STJ fixou “precedente” e Fulano & Cia');
});

test('listas com sublista (nível 1) fazem a viagem html -> modelo -> html', () => {
  const h = '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>';
  assert.equal(html(doHtml(h)), h);
});

// ---------------------------------------------------------------------------
// Apagar, inserir, Enter, extrair
// ---------------------------------------------------------------------------

test('apagar: dentro de um bloco e entre blocos (junta os dois)', () => {
  assert.equal(M.modeloParaTexto(M.apagar(texto('abcdef'), 1, 4)), 'aef');
  assert.equal(M.modeloParaTexto(M.apagar(texto('ab\ncd\nef'), 1, 4)), 'ad\nef');
  assert.equal(M.modeloParaTexto(M.apagar(texto('ab'), 1, 1)), 'ab');
});

test('inserirTexto: com formato, no meio de um trecho; devolve o cursor', () => {
  const r = M.inserirTexto(texto('ab'), 1, 'X', { b: true });
  assert.equal(html(r.modelo), '<p>a<b>X</b>b</p>');
  assert.equal(r.pos, 2);
});

test('inserirFragmento: um bloco entra no meio do texto; vários dividem o bloco', () => {
  const um = M.inserirFragmento(texto('ab'), 1, 1, doHtml('<p><b>X</b></p>'));
  assert.equal(html(um.modelo), '<p>a<b>X</b>b</p>');
  assert.equal(um.pos, 2);
  const dois = M.inserirFragmento(texto('ab'), 1, 1, texto('X\nY'));
  assert.equal(M.modeloParaTexto(dois.modelo), 'aX\nYb');
  assert.equal(dois.pos, 4);
  // troca a seleção
  assert.equal(M.modeloParaTexto(M.inserirFragmento(texto('abcd'), 1, 3, texto('X')).modelo), 'aXd');
});

test('inserirFragmento: uma lista colada num bloco vazio continua lista', () => {
  const r = M.inserirFragmento(texto(''), 0, 0, doHtml('<ul><li>a</li><li>b</li></ul>'));
  assert.equal(html(r.modelo), '<ul><li>a</li><li>b</li></ul>');
});

test('quebrarBloco: divide o bloco e o cursor vai para o começo do segundo', () => {
  const r = M.quebrarBloco(doHtml('<p><b>abcd</b></p>'), 2);
  assert.equal(html(r.modelo), '<p><b>ab</b></p><p><b>cd</b></p>');
  assert.equal(r.pos, 3);
  assert.equal(M.modeloParaTexto(M.quebrarBloco(texto('ab'), 2).modelo), 'ab\n');
});

test('quebrarBloco: item de lista continua a lista; o Enter num item vazio sai dela', () => {
  const m = doHtml('<ol><li>a</li></ol>');
  const novo = M.quebrarBloco(m, 1);
  assert.equal(novo.modelo.length, 2);
  assert.equal(novo.modelo[1].tipo, 'li');
  const saiu = M.quebrarBloco(novo.modelo, novo.pos);
  assert.equal(html(saiu.modelo), '<ol><li>a</li></ol><p>&nbsp;</p>');
});

test('extrair: o trecho com o formato, de um ou de vários blocos', () => {
  const m = doHtml('<p>ab <b>cd</b> ef</p><p>gh</p>');
  assert.equal(html(M.extrair(m, 1, 7)), '<p>b <b>cd</b> e</p>');
  assert.equal(html(M.extrair(m, 6, 11)), '<p>ef</p><p>gh</p>');
  assert.equal(M.modeloParaTexto(M.extrair(m, 3, 3)), '');
});

// ---------------------------------------------------------------------------
// Html <-> modelo
// ---------------------------------------------------------------------------

test('html -> modelo -> html: a viagem completa não muda o html canônico', () => {
  const completo = '<p>a <b>b</b> <i>i</i> <u>u</u> <s>s</s> <span style="color:#0070c0;background-color:#ffff00;font-family:Calibri;font-size:16pt">c</span></p><p style="text-align:center">centro</p><p>&nbsp;</p><ol><li>x</li><li>y</li></ol>';
  assert.equal(html(doHtml(completo)), completo);
  assert.equal(F.limparHtml(html(doHtml(completo))).html, completo, 'o que sai já está limpo');
});

test('html: linha em branco é <p>&nbsp;</p>; espaços duplos e do começo viram espaço sem quebra', () => {
  assert.equal(html(texto('a\n\nb')), '<p>a</p><p>&nbsp;</p><p>b</p>');
  assert.equal(html(texto('a  b')), '<p>a &nbsp;b</p>');
  assert.equal(html(texto('  a')), '<p>&nbsp;&nbsp;a</p>');
  assert.equal(M.modeloParaTexto(doHtml('<p>a&nbsp;&nbsp;b</p>')), 'a  b', 'o espaço sem quebra volta a ser espaço');
});

test('html: <br> dentro do parágrafo é quebra de linha do mesmo parágrafo', () => {
  const m = doHtml('<p>a<br>b</p>');
  assert.equal(m.length, 1);
  assert.equal(M.modeloParaTexto(m), 'a\nb');
  assert.equal(html(m), '<p>a<br>b</p>');
});

test('html: um <br> no fim do parágrafo (marcador do navegador) não é uma quebra', () => {
  assert.equal(M.modeloParaTexto(doHtml('<p>abc<br></p>')), 'abc');
  assert.equal(M.modeloParaTexto(doHtml('<p><br></p>')), '');
});

test('colar: html perigoso chega limpo; {{...}} fica intacto', () => {
  const m = doHtml('<p onclick="x()">ok <script>alert(1)</script><a href="javascript:alert(1)">link</a><img src="x.png"> {{nome}}</p>');
  assert.equal(M.modeloParaTexto(m), 'ok link {{nome}}');
  assert.doesNotMatch(html(m), /script|onclick|href|img/);
});

test('colar do Google Docs: tira o que ele põe em todo texto (preto, Arial, 11 pt) só quando pedido', () => {
  const docs = '<b style="font-weight:normal" id="docs-internal-guid-1"><p dir="ltr"><span style="font-size:11pt;font-family:Arial;color:#000000;font-weight:700">Forte</span><span style="font-size:11pt;font-family:Arial;color:#ff0000"> vermelho</span></p></b>';
  assert.equal(html(doHtml(docs, { padroesDoGoogleDocs: true })), '<p><b>Forte</b><span style="color:#ff0000"> vermelho</span></p>');
  assert.match(html(doHtml(docs)), /font-family:Arial/);
});

test('colar de página da web: div, título e tabela viram linhas', () => {
  const m = doHtml('<div><h2>Título</h2><p>texto</p></div>');
  assert.equal(M.modeloParaTexto(m), 'Título\ntexto');
});

// ---------------------------------------------------------------------------
// Árvore do editor
// ---------------------------------------------------------------------------

test('modeloParaArvore({ editor: true }): texto como está, bloco vazio sem nada e data-b em cada p e li', () => {
  const m = doHtml('<p>a  b</p><ul><li>x</li></ul><p>&nbsp;</p>');
  const arvore = M.modeloParaArvore(m, { editor: true });
  assert.deepEqual(arvore.map((n) => n.tag), ['p', 'ul', 'p']);
  assert.equal(arvore[0].atributos['data-b'], '0');
  assert.equal(arvore[0].filhos[0].valor, 'a  b', 'sem espaço sem quebra');
  assert.equal(arvore[1].filhos[0].atributos['data-b'], '1');
  assert.equal(arvore[2].atributos['data-b'], '2');
  assert.deepEqual(arvore[2].filhos, []);
  // sem a opção, é a árvore canônica (sem atributos)
  assert.deepEqual(M.modeloParaArvore(m)[0].atributos, {});
});

test('localizar e posicaoDe: posições entre blocos', () => {
  const m = texto('ab\ncd');
  assert.deepEqual(M.localizar(m, 0), { i: 0, d: 0 });
  assert.deepEqual(M.localizar(m, 2), { i: 0, d: 2 });
  assert.deepEqual(M.localizar(m, 3), { i: 1, d: 0 });
  assert.deepEqual(M.localizar(m, 99), { i: 1, d: 2 });
  assert.equal(M.posicaoDe(m, 1, 1), 4);
});

// ---------------------------------------------------------------------------
// Carregado na janela
// ---------------------------------------------------------------------------

test('no navegador (sem module), o arquivo publica window.CDSPEditorModelo', () => {
  const janela = {};
  janela.self = janela;
  const contexto = vm.createContext(janela);
  for (const arquivo of ['formatacao.js', 'editorModelo.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'shared', arquivo), 'utf8'), contexto);
  }
  const resultado = vm.runInContext('self.CDSPEditorModelo.modeloParaHtml(self.CDSPEditorModelo.textoParaModelo("a\\nb"))', contexto);
  assert.equal(resultado, '<p>a</p><p>b</p>');
});

test('o modelo não usa DOM, disco nem Electron', () => {
  const codigo = fs.readFileSync(path.join(__dirname, '..', 'src', 'shared', 'editorModelo.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(codigo, /\b(document|window|innerHTML|DOMParser|electron)\b|require\('(node:)?fs/);
});

test('colar do Google Docs: o <br> solto entre parágrafos é uma linha em branco', () => {
  const docs = '<b style="font-weight:normal" id="docs-internal-guid-1"><p dir="ltr"><span>Um</span></p><br /><p dir="ltr"><span>Dois</span></p><br /><br /><ul><li><p>item</p></li></ul></b>';
  const m = doHtml(docs, { padroesDoGoogleDocs: true });
  assert.equal(M.modeloParaTexto(m), 'Um\n\nDois\n\n\nitem');
  assert.equal(html(m), '<p>Um</p><p>&nbsp;</p><p>Dois</p><p>&nbsp;</p><p>&nbsp;</p><ul><li>item</li></ul>');
  // as quebras de div e título (postas pela limpeza) não viram linha em branco; o <br> dentro do texto continua quebra de linha
  assert.equal(M.modeloParaTexto(doHtml('<div>a</div><div>b</div><h2>c</h2><p>d</p>')), 'a\nb\nc\nd');
  assert.equal(M.modeloParaTexto(doHtml('x<br>y')), 'x\ny');
});

test('inserirFragmento: um item de lista colado numa linha vazia continua item de lista; num texto, só o texto entra', () => {
  const item = doHtml('<ul><li>x</li></ul>');
  assert.equal(html(M.inserirFragmento(texto(''), 0, 0, item).modelo), '<ul><li>x</li></ul>');
  assert.equal(html(M.inserirFragmento(texto('ab'), 1, 1, item).modelo), '<p>axb</p>');
  // numa linha vazia, um parágrafo formatado também entra por inteiro (com o alinhamento)
  assert.equal(html(M.inserirFragmento(texto(''), 0, 0, doHtml('<p style="text-align:center">c</p>')).modelo), '<p style="text-align:center">c</p>');
  // num item de lista vazio, um parágrafo colado continua dentro da lista
  const vazioNaLista = M.quebrarBloco(doHtml('<ul><li>a</li></ul>'), 1);
  assert.equal(M.inserirFragmento(vazioNaLista.modelo, vazioNaLista.pos, vazioNaLista.pos, texto('b')).modelo[1].tipo, 'li');
});

// ---------------------------------------------------------------------------
// Marco 24: link como formato do trecho
// ---------------------------------------------------------------------------

test('Marco 24: o link é um formato do trecho; trechos vizinhos com o mesmo endereço viram um <a> só', () => {
  const m = doHtml('<p>Veja o <a href="https://gov.br/saude"><b>portal</b> da saúde</a> agora.</p>');
  assert.deepEqual(m[0].runs.map((r) => r.f.link || ''), ['', 'https://gov.br/saude', 'https://gov.br/saude', '']);
  assert.equal(html(m), '<p>Veja o <a href="https://gov.br/saude"><b>portal</b> da saúde</a> agora.</p>');
  assert.equal(M.temFormatacao(doHtml('<p><a href="https://a.com">x</a></p>')), true);
});

test('Marco 24: aplicar, trocar e remover o link pelo intervalo', () => {
  let m = doHtml('<p>um dois três</p>');
  m = M.aplicarFormato(m, 3, 7, { link: 'https://a.com' });
  assert.equal(html(m), '<p>um <a href="https://a.com">dois</a> três</p>');
  m = M.aplicarFormato(m, 3, 7, { link: 'https://b.com' });
  assert.equal(html(m), '<p>um <a href="https://b.com">dois</a> três</p>');
  m = M.aplicarFormato(m, 3, 7, { link: null });
  assert.equal(html(m), '<p>um dois três</p>');
});

test('Marco 24: intervaloDoLink acha o link inteiro em volta do cursor (e null fora dele)', () => {
  const m = doHtml('<p>Veja o <a href="https://gov.br/saude"><b>portal</b> da saúde</a> agora.</p>');
  const esperado = { ini: 7, fim: 22, link: 'https://gov.br/saude' };
  assert.deepEqual(M.intervaloDoLink(m, 7), esperado); // começo do link
  assert.deepEqual(M.intervaloDoLink(m, 10), esperado); // meio
  assert.deepEqual(M.intervaloDoLink(m, 22), esperado); // logo depois do fim
  assert.equal(M.intervaloDoLink(m, 2), null);
  assert.equal(M.intervaloDoLink(doHtml('<p>a</p><p><a href="https://a.com">b</a></p>'), 0), null);
  assert.deepEqual(M.intervaloDoLink(doHtml('<p>a</p><p><a href="https://a.com">b</a></p>'), 2), { ini: 2, fim: 3, link: 'https://a.com' });
});

test('Marco 24: digitar depois de um link (ou dar Enter) não estica o link', () => {
  const m = doHtml('<p><a href="https://a.com"><b>x</b></a></p>');
  assert.deepEqual(M.formatoNoCursor(m, 1), { b: true });
  assert.equal(M.resumirFormato(m, 0, 1).link, 'https://a.com');
});

test('Marco 24: colar do Google Docs mantém o link (e a cor que o Docs põe)', () => {
  const docs = '<meta charset="utf-8"><b id="docs-internal-guid-1"><p><a href="https://www.gov.br/saude" style="text-decoration:none"><span style="color:#1155cc;font-family:Arial;font-size:11pt;text-decoration:underline">portal</span></a></p></b>';
  const m = doHtml(docs, { padroesDoGoogleDocs: true });
  assert.equal(m[0].runs[0].f.link, 'https://www.gov.br/saude');
  assert.equal(m[0].runs[0].f.cor, '#1155cc');
});

// ---------------------------------------------------------------------------
// Marco 25: tabelas (cada célula é um bloco)
// ---------------------------------------------------------------------------

const TABELA = '<p>Antes</p><table><tr><th>A</th><th>B</th></tr><tr><td style="border:1px solid #000000"><b>x</b></td><td><p style="text-align:center">y<br>z</p></td></tr></table><p>Depois</p>';

test('Marco 25: ida e volta da tabela pelo html (cabeçalho, borda, alinhamento, quebra na célula)', () => {
  const m = doHtml(TABELA);
  assert.deepEqual(m.map((b) => [b.tipo, b.linha ?? '', b.coluna ?? '']), [['p', '', ''], ['celula', 0, 0], ['celula', 0, 1], ['celula', 1, 0], ['celula', 1, 1], ['p', '', '']]);
  assert.equal(m[1].cabecalho, true);
  assert.equal(m[3].borda, '#000000');
  assert.equal(m[4].alinhamento, 'center');
  assert.equal(html(m), TABELA);
  assert.equal(M.temFormatacao(doHtml('<table><tr><td>a</td></tr></table>')), true);
});

test('Marco 25: inserir tabela (borda preta, parágrafo depois se ficar no fim) e o cursor na primeira célula', () => {
  const r = M.inserirTabela(texto('um'), 1, 2, 2);
  assert.equal(html(r.modelo), '<p>um</p><table><tr><td style="border:1px solid #000000"></td><td style="border:1px solid #000000"></td></tr><tr><td style="border:1px solid #000000"></td><td style="border:1px solid #000000"></td></tr></table><p>&nbsp;</p>');
  assert.deepEqual(M.infoDaCelula(r.modelo, r.pos), { tabela: 1, linha: 0, coluna: 0, linhas: 2, colunas: 2 });
  // Limite: 30 x 10.
  const grande = M.inserirTabela(texto('um'), 1, 99, 99);
  assert.deepEqual([M.infoDaCelula(grande.modelo, grande.pos).linhas, M.infoDaCelula(grande.modelo, grande.pos).colunas], [F.LINHAS_MAXIMAS, F.COLUNAS_MAXIMAS]);
});

test('Marco 25: mais e menos linha e coluna, apagar a tabela', () => {
  let r = M.inserirTabela(texto('um'), 1, 2, 2);
  r = M.adicionarLinha(r.modelo, r.pos);
  assert.deepEqual(M.infoDaCelula(r.modelo, r.pos), { tabela: 1, linha: 1, coluna: 0, linhas: 3, colunas: 2 });
  r = M.adicionarColuna(r.modelo, r.pos);
  assert.deepEqual(M.infoDaCelula(r.modelo, r.pos), { tabela: 1, linha: 1, coluna: 1, linhas: 3, colunas: 3 });
  r = M.removerLinha(r.modelo, r.pos);
  r = M.removerColuna(r.modelo, r.pos);
  assert.deepEqual(M.infoDaCelula(r.modelo, r.pos), { tabela: 1, linha: 1, coluna: 1, linhas: 2, colunas: 2 });
  r = M.apagarTabela(r.modelo, r.pos);
  assert.equal(html(r.modelo), '<p>um</p><p>&nbsp;</p>');
  // A última linha leva a tabela junto.
  let s = M.inserirTabela(texto('um'), 1, 1, 2);
  s = M.removerLinha(s.modelo, s.pos);
  assert.equal(s.modelo.some(M.ehCelula), false);
});

test('Marco 25: Tab (próxima célula) e Shift+Tab; fora da tabela, null', () => {
  const m = doHtml(TABELA);
  const inicio = (i) => M.posicaoDe(m, i, 0);
  assert.equal(M.celulaVizinha(m, inicio(1), 1), inicio(2));
  assert.equal(M.celulaVizinha(m, inicio(3), -1), inicio(2));
  assert.equal(M.celulaVizinha(m, inicio(4), 1), null);
  assert.equal(M.celulaVizinha(m, inicio(1), -1), null);
  assert.equal(M.celulaVizinha(m, 0, 1), null);
});

test('Marco 25: Enter numa célula quebra a linha dentro dela; apagar através de células não junta nada', () => {
  const m = doHtml(TABELA);
  const q = M.quebrarBloco(m, M.posicaoDe(m, 3, 1));
  assert.equal(q.modelo.length, m.length);
  assert.equal(q.modelo[3].runs.map((r) => r.t).join(''), 'x\n');
  // Do meio de "Antes" até o meio de "Depois": as células ficam (vazias), os parágrafos não se juntam.
  const a = M.apagar(m, 2, M.posicaoDe(m, 5, 3));
  assert.deepEqual(a.map((b) => b.tipo), ['p', 'celula', 'celula', 'celula', 'celula', 'p']);
  assert.equal(M.modeloParaTexto(a), 'An\n\n\n\n\nois');
});

test('Marco 25: colar numa célula vira texto dela; colar tabela fora de tabela entra inteira, com número novo', () => {
  const m = doHtml(TABELA);
  const dentro = M.inserirFragmento(m, M.posicaoDe(m, 2, 1), M.posicaoDe(m, 2, 1), doHtml('<p>um</p><p>dois</p>'));
  assert.equal(dentro.modelo[2].runs.map((r) => r.t).join(''), 'Bum\ndois');
  const fora = M.inserirFragmento(m, 2, 2, doHtml('<table><tr><td>n</td></tr></table>'));
  const tabelas = new Set(fora.modelo.filter(M.ehCelula).map((b) => b.tabela));
  assert.equal(tabelas.size, 2);
  assert.match(html(fora.modelo), /^<p>An<\/p><table><tr><td>n<\/td><\/tr><\/table><p>tes<\/p><table>/);
});

test('Marco 25: lista não entra em célula', () => {
  const m = doHtml(TABELA);
  const l = M.alternarLista(m, 0, M.total(m), 'ul');
  assert.deepEqual(l.filter(M.ehCelula).length, 4);
  assert.ok(l.filter((b) => b.tipo === 'li').length >= 1);
});

// Correção de 09/12/2026: o recuo colado (text-indent do Google Docs, do Word e das páginas; mso-tab-count do Word)
// vira tabulação no começo do parágrafo, e texto com tabulação conta como formatado (só no html ela dá recuo, P19).
test('recuo colado: text-indent permanece medida de primeira linha', () => {
  const m = M.htmlParaModelo('<p style="text-indent:36pt">Primeiro</p><p style="text-indent: 1.25cm;margin:0">Segundo</p><p>Sem</p>');
  assert.deepEqual(m.map((b) => M.modeloParaTexto([b])), ['Primeiro', 'Segundo', 'Sem']);
  assert.equal(F.limparHtml('<p style="text-indent:72pt">x</p>').html, '<p style="text-indent:72pt">x</p>');
});

test('recuo colado: div com text-indent, recuo pequeno ou negativo', () => {
  assert.equal(M.modeloParaTexto(M.htmlParaModelo('<div style="text-indent:48px">Texto</div>')), '\tTexto');
  assert.equal(M.modeloParaTexto(M.htmlParaModelo('<p style="text-indent:2pt">a</p>')), 'a');
  assert.equal(M.modeloParaTexto(M.htmlParaModelo('<p style="margin-left:36pt;text-indent:-18pt">a</p>')), 'a');
});

test('recuo colado: a tabulação do Word (mso-tab-count) vira tabulação', () => {
  const html = "<p class=MsoNormal><span style='mso-tab-count:1'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span>Texto</p>";
  assert.equal(M.modeloParaTexto(M.htmlParaModelo(html)), '\tTexto');
});

test('texto com tabulação conta como formatado', () => {
  assert.equal(M.temFormatacao(M.textoParaModelo('\tRecuado')), true);
  assert.equal(M.temFormatacao(M.textoParaModelo('Sem recuo')), false);
});

test('vários Tab num parágrafo ainda sem texto: as tabulações ficam ao reler o editor', () => {
  let m = M.textoParaModelo('');
  for (let k = 0; k < 3; k += 1) {
    const lido = M.arvoreParaModelo(F.limparArvore(F.serializarArvore(M.modeloParaArvore(m, { editor: true }))).arvore);
    m = M.inserirTexto(lido, k, '\t').modelo;
  }
  assert.equal(M.modeloParaTexto(m), '\t\t\t');
  // O html "bonito" (quebra e recuo entre as tags) continua sem virar parágrafo.
  assert.deepEqual(M.htmlParaModelo('<p>\n\t\t</p>')[0].runs, []);
});

// Recuo do parágrafo inteiro (Aumentar/Diminuir recuo, ESPANSO-NOTAS P22).
test('recuo do parágrafo: lido do html, gravado como margin-left e contado como formatação', () => {
  const m = M.htmlParaModelo('<p style="margin-left:72pt">a</p><p>b</p>');
  assert.equal(m[0].recuo, 2);
  assert.equal(m[1].recuo, undefined);
  assert.equal(M.modeloParaHtml(m), '<p style="margin-left:72pt">a</p><p>b</p>');
  assert.equal(M.temFormatacao(M.htmlParaModelo('<p style="margin-left:36pt">a</p>')), true);
  // Junto com o alinhamento e a tabulação da primeira linha.
  const junto = M.htmlParaModelo('<p style="text-align:justify;margin-left:36pt">&#9;a</p>');
  assert.equal(M.modeloParaHtml(junto), '<p style="text-align:justify;margin-left:36pt">&#9;a</p>');
  // Colado do Google Docs (margin-left com outros estilos) e do Word (35,4 pt; recuo deslocado sem tabulação).
  assert.equal(M.htmlParaModelo('<p dir="ltr" style="line-height:1.38;margin-left:36pt;margin-top:0pt">a</p>')[0].recuo, 1);
  const word = M.htmlParaModelo('<p class=MsoNormal style=\'margin-left:70.8pt;text-indent:-18pt\'>a</p>');
  assert.equal(word[0].recuo, 2);
  assert.equal(M.modeloParaTexto(word), 'a');
});

test('recuo do parágrafo: o desenho do editor mostra o recuo e a releitura o devolve', () => {
  const m = M.htmlParaModelo('<p style="margin-left:108pt">a</p>');
  const arvore = M.modeloParaArvore(m, { editor: true });
  assert.equal(arvore[0].estilo['margin-left'], '108pt');
  const lido = M.arvoreParaModelo(F.limparArvore(F.serializarArvore(arvore)).arvore);
  assert.equal(lido[0].recuo, 3);
});

test('mudarRecuo: aumenta e diminui os parágrafos tocados, entre 0 e 8 níveis', () => {
  let m = M.textoParaModelo('um\ndois\ntres');
  m = M.mudarRecuo(m, 0, 4, 1); // "um" e "dois"
  assert.deepEqual(m.map((b) => b.recuo), [1, 1, undefined]);
  m = M.mudarRecuo(m, 0, 0, 1); // cursor parado em "um"
  assert.deepEqual(m.map((b) => b.recuo), [2, 1, undefined]);
  m = M.mudarRecuo(m, 3, 3, -1);
  assert.deepEqual(m.map((b) => b.recuo), [2, undefined, undefined]);
  for (let k = 0; k < 20; k += 1) m = M.mudarRecuo(m, 0, 0, 1);
  assert.equal(m[0].recuo, F.NIVEIS_DE_RECUO);
  for (let k = 0; k < 20; k += 1) m = M.mudarRecuo(m, 0, 0, -1);
  assert.equal(m[0].recuo, undefined);
  assert.equal(M.temFormatacao(m), false);
});

test('mudarRecuo: num item de lista muda o nível da sublista (até três níveis)', () => {
  let m = M.htmlParaModelo('<ul><li>a</li><li>b</li><li>c</li></ul>');
  m = M.mudarRecuo(m, 0, 0, 1); // o primeiro item não desce
  assert.deepEqual(m.map((b) => b.nivel), [0, 0, 0]);
  m = M.mudarRecuo(m, 2, 5, 1); // "b" e "c"
  assert.deepEqual(m.map((b) => b.nivel), [0, 1, 1]);
  m = M.mudarRecuo(m, 4, 4, 1);
  m = M.mudarRecuo(m, 4, 4, 1); // o terceiro nível é o último
  assert.deepEqual(m.map((b) => b.nivel), [0, 1, 2]);
  assert.equal(M.modeloParaHtml(m), '<ul><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li></ul>');
  assert.deepEqual(M.htmlParaModelo(M.modeloParaHtml(m)).map((b) => b.nivel), [0, 1, 2]);
  m = M.mudarRecuo(m, 0, 5, -1);
  assert.deepEqual(m.map((b) => b.nivel), [0, 0, 1]);
  assert.ok(m.every((b) => b.recuo === undefined));
});

test('mudarRecuo: célula de tabela não muda; Limpar e lista tiram o recuo do parágrafo', () => {
  const t = M.inserirTabela(M.textoParaModelo(''), 0, 1, 1);
  assert.deepEqual(M.mudarRecuo(t.modelo, t.pos, t.pos, 1), t.modelo);
  let m = M.mudarRecuo(M.textoParaModelo('um\ndois'), 0, 0, 1);
  assert.equal(M.limparFormatacao(m, 0, 0)[0].recuo, undefined);
  m = M.alternarLista(m, 0, 0, 'ul');
  assert.equal(m[0].tipo, 'li');
  assert.equal(m[0].recuo, undefined);
  // Enter num parágrafo com recuo: o parágrafo novo continua com o recuo.
  const r = M.quebrarBloco(M.mudarRecuo(M.textoParaModelo('ab'), 0, 0, 1), 1);
  assert.deepEqual(r.modelo.map((b) => b.recuo), [1, 1]);
});

// Fundo e bordas do parágrafo (ESPANSO-NOTAS P23).
const CAIXA_AZUL = 'border-top:1px solid #2e75b5;border-right:1px solid #2e75b5;border-bottom:1px solid #2e75b5;border-left:1px solid #2e75b5';
test('fundo e bordas: lidos do html, gravados de volta e contados como formatação', () => {
  const m = M.htmlParaModelo('<p style="background-color:#f2f2f2;border-top:1px solid #000000;border-bottom:1px solid #000000">a</p><p>b</p>');
  assert.equal(m[0].fundo, '#f2f2f2');
  assert.deepEqual(m[0].bordas, { cima: '#000000', baixo: '#000000' });
  assert.equal(m[1].fundo, undefined);
  assert.equal(m[1].bordas, undefined);
  assert.equal(html(m), '<p style="background-color:#f2f2f2;border-top:1px solid #000000;border-bottom:1px solid #000000">a</p><p>b</p>');
  assert.equal(M.temFormatacao(M.htmlParaModelo('<p style="background-color:#f2f2f2">a</p>')), true);
  assert.equal(M.temFormatacao(M.htmlParaModelo('<p style="border-left:1px solid #000000">a</p>')), true);
  // Colado do Word: fundo e linha de cima.
  const word = M.htmlParaModelo('<p class=MsoNormal style=\'background:#F2F2F2;border-top:solid windowtext 1.0pt\'>a</p>');
  assert.equal(word[0].fundo, '#f2f2f2');
  assert.deepEqual(word[0].bordas, { cima: '#000000' });
});

test('fundo e bordas: a linha em branco no meio da citação continua com o fundo', () => {
  const m = M.htmlParaModelo('<p style="background-color:#f2f2f2">a</p><p style="background-color:#f2f2f2">&nbsp;</p><p style="background-color:#f2f2f2">b</p>');
  assert.equal(m[1].fundo, '#f2f2f2');
  assert.equal(html(m), '<p style="background-color:#f2f2f2">a</p><p style="background-color:#f2f2f2">&nbsp;</p><p style="background-color:#f2f2f2">b</p>');
  // Linha em branco sem fundo continua como sempre.
  assert.equal(html(texto('a\n\nb')), '<p>a</p><p>&nbsp;</p><p>b</p>');
});

test('mudarFundo e mudarBordas: valem para os parágrafos tocados, mesmo com o cursor parado', () => {
  let m = texto('um\ndois\ntres');
  m = M.mudarFundo(m, 0, 4, '#FFF2CC'); // "um" e "dois"
  assert.deepEqual(m.map((b) => b.fundo), ['#fff2cc', '#fff2cc', undefined]);
  m = M.mudarFundo(m, 3, 3, null);
  assert.deepEqual(m.map((b) => b.fundo), ['#fff2cc', undefined, undefined]);
  m = M.mudarBordas(m, 0, 0, 'linhas', '#000000');
  assert.deepEqual(m[0].bordas, { cima: '#000000', baixo: '#000000' });
  m = M.mudarBordas(m, 0, 0, 'caixa', '#2e75b5');
  assert.equal(html(m).split('</p>')[0], `<p style="background-color:#fff2cc;${CAIXA_AZUL}">um`);
  m = M.mudarBordas(m, 0, 0, 'caixa'); // sem cor: preta
  assert.equal(m[0].bordas.cima, '#000000');
  m = M.mudarBordas(m, 0, 0, 'nenhuma');
  assert.equal(m[0].bordas, undefined);
  assert.equal(M.total(m), M.total(texto('um\ndois\ntres'))); // as posições não mudam
});

test('paragrafoNaPosicao: fundo, forma e cor da borda do parágrafo do cursor', () => {
  let m = M.mudarBordas(M.mudarFundo(texto('a\nb'), 0, 0, '#f2f2f2'), 0, 0, 'caixa', '#2e75b5');
  assert.deepEqual(M.paragrafoNaPosicao(m, 0), { fundo: '#f2f2f2', forma: 'caixa', corDaBorda: '#2e75b5' });
  assert.deepEqual(M.paragrafoNaPosicao(m, 2), { fundo: '', forma: '', corDaBorda: '' });
  m = M.mudarBordas(m, 0, 0, 'linhas', '#000000');
  assert.equal(M.paragrafoNaPosicao(m, 0).forma, 'linhas');
  const umLado = M.htmlParaModelo('<p style="border-bottom:1px solid #ff0000">a</p>');
  assert.deepEqual(M.paragrafoNaPosicao(umLado, 0), { fundo: '', forma: 'outra', corDaBorda: '#ff0000' });
  assert.deepEqual(M.paragrafoNaPosicao(M.htmlParaModelo('<ul><li>a</li></ul>'), 0), { fundo: '', forma: '', corDaBorda: '' });
});

test('fundo e bordas: item de lista e célula não mudam; Limpar e lista tiram; Enter continua', () => {
  const lista = M.htmlParaModelo('<ul><li>a</li></ul>');
  assert.deepEqual(M.mudarFundo(lista, 0, 0, '#f2f2f2'), lista);
  const t = M.inserirTabela(texto(''), 0, 1, 1);
  assert.deepEqual(M.mudarBordas(t.modelo, t.pos, t.pos, 'caixa', '#000000'), t.modelo);
  let m = M.mudarBordas(M.mudarFundo(texto('um\ndois'), 0, 0, '#f2f2f2'), 0, 0, 'linhas', '#000000');
  const limpo = M.limparFormatacao(m, 0, 0);
  assert.equal(limpo[0].fundo, undefined);
  assert.equal(limpo[0].bordas, undefined);
  const virouLista = M.alternarLista(m, 0, 0, 'ul');
  assert.equal(virouLista[0].tipo, 'li');
  assert.equal(virouLista[0].fundo, undefined);
  assert.equal(virouLista[0].bordas, undefined);
  // Enter num parágrafo com fundo e bordas: o novo continua igual (como no Google Docs).
  const r = M.quebrarBloco(m, 1);
  assert.deepEqual(r.modelo.map((b) => b.fundo), ['#f2f2f2', '#f2f2f2', undefined]);
  assert.deepEqual(r.modelo[1].bordas, { cima: '#000000', baixo: '#000000' });
});

test('fundo e bordas: o desenho do editor leva data-bordas e a releitura devolve tudo', () => {
  const m = M.htmlParaModelo(`<p style="background-color:#fff2cc;${CAIXA_AZUL}">a</p>`);
  const arvore = M.modeloParaArvore(m, { editor: true });
  assert.equal(arvore[0].estilo['background-color'], '#fff2cc');
  assert.equal(arvore[0].atributos['data-bordas'], 'cima:#2e75b5 direita:#2e75b5 baixo:#2e75b5 esquerda:#2e75b5');
  const lido = M.arvoreParaModelo(F.limparArvore(F.serializarArvore(arvore)).arvore);
  assert.equal(lido[0].fundo, '#fff2cc');
  assert.deepEqual(lido[0].bordas, { cima: '#2e75b5', direita: '#2e75b5', baixo: '#2e75b5', esquerda: '#2e75b5' });
});

// Sobrescrito (ESPANSO-NOTAS P24): formato liga/desliga do trecho, como o negrito.
test('sobrescrito: lido, gravado, alternado e contado como formatação', () => {
  const m = M.htmlParaModelo('<p>art. 7<sup>o</sup> e nota<b><sup>1</sup></b></p>');
  assert.deepEqual(m[0].runs, [{ t: 'art. 7', f: {} }, { t: 'o', f: { sup: true } }, { t: ' e nota', f: {} }, { t: '1', f: { b: true, sup: true } }]);
  assert.equal(html(m), '<p>art. 7<sup>o</sup> e nota<b><sup>1</sup></b></p>');
  assert.equal(M.temFormatacao(M.htmlParaModelo('<p>a<sup>1</sup></p>')), true);
  let t = texto('doutrina1');
  t = M.alternarFormato(t, 8, 9, 'sup');
  assert.equal(html(t), '<p>doutrina<sup>1</sup></p>');
  assert.equal(M.resumirFormato(t, 8, 9).sup, true);
  assert.equal(M.formatoNoCursor(t, 9).sup, true);
  t = M.alternarFormato(t, 8, 9, 'sup');
  assert.equal(html(t), '<p>doutrina1</p>');
  // Trechos vizinhos com e sem sobrescrito não se juntam; Limpar tira.
  const misto = M.aplicarFormato(texto('ab'), 1, 2, { sup: true });
  assert.equal(misto[0].runs.length, 2);
  assert.equal(html(M.limparFormatacao(misto, 0, 2)), '<p>ab</p>');
});
