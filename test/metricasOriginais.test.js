'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/shared/formatacao');
const M = require('../src/shared/editorModelo');
test('recuos fracionários, primeira linha e espaçamentos sobrevivem sem virar tabulação', () => {
  const h='<p style="text-align:justify;margin-left:70.9pt;margin-right:-1.8pt;text-indent:35.45pt;margin-top:0pt;margin-bottom:4pt;line-height:1.38"><span style="font-family:\'Times New Roman\';font-size:13.5pt">Corpo</span></p>';
  assert.equal(F.limparHtml(h).html,h);
  assert.deepEqual(F.conferirHtml(h),[]);
  const m=M.htmlParaModelo(h);
  assert.equal(M.modeloParaHtml(m),h);
  assert.equal(M.modeloParaHtml(M.htmlParaModelo(M.modeloParaHtml(m))),h);
  assert.equal(M.modeloParaTexto(m),'Corpo');
  assert.ok(!M.modeloParaHtml(m).includes('&#9;'));
});
test('fontes da origem e tamanhos fora da barra não são substituídos', () => {
  const h='<p><span style="font-family:Roboto;font-size:11.5pt">Corpo</span><span style="font-family:Georgia;font-size:7pt">Nota</span></p>';
  assert.equal(F.limparHtml(h).html,h);
  assert.equal(M.modeloParaHtml(M.htmlParaModelo(h)),h);
});
test('espessura original das linhas é mantida no modelo e no desenho do editor', () => {
  const h='<h2 style="padding-top:1pt;padding-bottom:1pt;border-top:0.5pt solid #000000;border-bottom:0.5pt solid #000000">Título</h2>';
  assert.equal(F.limparHtml(h).html,h);
  const m=M.htmlParaModelo(h);
  assert.equal(M.modeloParaHtml(m),h);
  assert.equal(M.modeloParaArvore(m,{editor:true})[0].estilo['border-top'],'0.5pt solid #000000');
});
