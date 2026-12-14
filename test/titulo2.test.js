'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/shared/formatacao');
const M = require('../src/shared/editorModelo');
const { validarBiblioteca } = require('../src/shared/validador');
const { montarTextoParaCopia } = require('../src/shared/textoCopia');
const html = (m) => M.modeloParaHtml(m);
const modelo = (h) => M.htmlParaModelo(h);

test('Título 2: limpeza preserva o estilo sem aceitar atributos ou tags perigosos', () => {
  const h = '<h2 onclick="alert(1)" style="text-align:center;border-bottom:1px solid #000000"><span style="font-family:Times New Roman;font-size:12pt;color:#000080"><b>Título</b></span></h2><p>Corpo</p>';
  const limpo = F.limparHtml(h).html;
  assert.match(limpo, /^<h2 style=/);
  assert.ok(!limpo.includes('onclick'));
  assert.deepEqual(F.conferirHtml(limpo), []);
  assert.equal(F.limparHtml(limpo).html, limpo);
  assert.deepEqual(modelo(html(modelo(limpo))), modelo(limpo));
  assert.ok(F.conferirHtml('<h2><script>ruim</script></h2>').length);
  assert.ok(F.conferirHtml('<h1>Outro nível</h1>').length);
});

test('Título 2: fonte no próprio h2 vira span e fundo permanece de parágrafo, sem duplicar na releitura', () => {
  const h = '<h2 style="font-family:Arial;font-size:12pt;color:#000080;background-color:#eeeeee">Título</h2>';
  const limpo = F.limparHtml(h).html;
  assert.match(limpo, /^<h2 style="background-color:#eeeeee"><span/);
  assert.equal(F.limparHtml(limpo).html, limpo);
  assert.deepEqual(F.conferirHtml(limpo), []);
});

test('Título 2: aplicar e remover afeta os parágrafos selecionados, sem alterar o texto', () => {
  const m = modelo('<p>Um</p><p>Dois</p><p>Três</p>');
  const titulado = M.mudarTitulo(m, 0, 3, 2);
  assert.equal(html(titulado), '<h2>Um</h2><p>Dois</p><p>Três</p>');
  assert.equal(M.tituloNaPosicao(titulado, 1), 2);
  assert.equal(M.tituloNaPosicao(titulado, 3), 0);
  assert.equal(M.modeloParaTexto(titulado), M.modeloParaTexto(m));
  assert.equal(html(M.mudarTitulo(titulado, 0, 0, 0)), html(m));
  assert.ok(M.temFormatacao(modelo('<h2>Um</h2>')));
});

test('Título 2: editar, copiar e colar em bloco vazio preserva o nível e o corpo', () => {
  const m = modelo('<h2>ABC</h2><p>Corpo</p>');
  const editado = M.inserirTexto(m, 1, 'x', {}).modelo;
  assert.equal(html(editado), '<h2>AxBC</h2><p>Corpo</p>');
  const trecho = M.extrair(editado,0,M.total(editado));
  assert.equal(html(M.inserirFragmento(M.textoParaModelo(''),0,0,trecho).modelo),html(editado));
  assert.equal(html(M.quebrarBloco(modelo('<h2>ABC</h2>'),3).modelo),'<h2>ABC</h2><p>&nbsp;</p>');
  assert.equal(html(M.quebrarBloco(modelo('<h2>ABC</h2>'),1).modelo),'<h2>A</h2><h2>BC</h2>');
});

test('Título 2 na tabela: mantém títulos distintos, parágrafos comuns e br dentro do mesmo título', () => {
  const h='<table><tr><td style="border:1px solid #000000"><h2>A<br>B</h2><p>Corpo</p><h2>C</h2></td></tr></table>';
  const m=modelo(h);
  assert.equal(html(m),h);
  assert.equal(html(modelo(html(m))),h);
  assert.equal(M.tituloNaPosicao(m,1),2);
  assert.equal(M.tituloNaPosicao(m,4),0);
  const editado=M.inserirTexto(m,1,'x',M.formatoNoCursor(m,1)).modelo;
  assert.match(html(editado),/<h2>Ax<br>B<\/h2><p>Corpo<\/p>/);
  const outro=M.mudarTitulo(m,4,4,2);
  assert.match(html(outro),/<h2>Corpo<\/h2>/);
  assert.match(html(M.mudarTitulo(outro,4,4,0)),/<p>Corpo<\/p>/);
});

test('Título 2 na tabela: Enter ao fim não estende o título ao próximo parágrafo', () => {
  const m=modelo('<table><tr><td><h2>ABC</h2></td></tr></table>');
  const r=M.quebrarBloco(m,3);
  const digitado=M.inserirTexto(r.modelo,r.pos,'Corpo',M.formatoNoCursor(r.modelo,r.pos)).modelo;
  assert.equal(html(digitado),'<table><tr><td><h2>ABC</h2><p>Corpo</p></td></tr></table>');
});

test('Título 2 na tabela: escolha em célula vazia vale para a digitação seguinte', () => {
  const m=M.mudarTitulo(modelo('<table><tr><td></td></tr></table>'),0,0,2);
  assert.equal(M.tituloNaPosicao(m,0),2);
  const r=M.inserirTexto(m,0,'Título',M.formatoNoCursor(m,0));
  assert.equal(html(r.modelo),'<table><tr><td><h2>Título</h2></td></tr></table>');
});

test('Título 2: validador e cópia mantêm a marcação e as quebras de texto', () => {
  const conteudo='matches:\n  - trigger: ";tituloensaio"\n    label: "Ensaio"\n    html: "<h2>Título</h2><p>Corpo</p>"\n';
  const r=validarBiblioteca([{nome:'Ensaio.yml',conteudo}]);
  assert.deepEqual(r.erros,[]);
  const copia=montarTextoParaCopia(r.snippets[0],new Date('2026-12-14T12:00:00Z'));
  assert.equal(copia.html,'<h2>Título</h2><p>Corpo</p>');
  assert.equal(copia.texto,'Título\nCorpo');
});
