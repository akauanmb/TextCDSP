'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/shared/formatacao');
const M = require('../src/shared/editorModelo');
const { validarBiblioteca } = require('../src/shared/validador');
const YAML = require('yaml');

test('fundo e bordas independentes da célula sobrevivem à limpeza, validação e editor', () => {
  const h = '<table><tr><td style="background-color:#f2f2f2;border-top:1px solid #000080;border-bottom:1px solid #000000"><h2><b>Título</b></h2></td></tr></table>';
  assert.equal(F.limparHtml(h).html, h);
  assert.deepEqual(F.conferirHtml(h), []);
  const out = M.modeloParaHtml(M.htmlParaModelo(h));
  assert.equal(out, h);
  assert.equal(M.modeloParaHtml(M.htmlParaModelo(out)), h);
  assert.deepEqual(validarBiblioteca([{ nome: 'Ensaio.yml', conteudo: YAML.stringify({ matches: [{ trigger: ';ensaio', label: 'Ensaio', html: h }] }) }]).erros, []);
  assert.ok(F.conferirHtml(h.replace('#f2f2f2', 'url(https://example.org)')).length);
});
test('título na célula mantém seu fundo e suas linhas sem aplicar o estilo ao corpo', () => {
  const h = '<table><tr><td><h2 style="text-align:center;background-color:#f2f2f2;border-top:1px solid #000000;border-bottom:1px solid #000000"><i>Título</i></h2><p>Corpo</p></td></tr></table>';
  const modelo = M.htmlParaModelo(h);
  assert.equal(M.modeloParaHtml(modelo), h);
  const editado = M.aplicarFormato(modelo, 1, 3, 'b', true);
  const out = M.modeloParaHtml(editado);
  assert.ok(out.includes('background-color:#f2f2f2;border-top:1px solid #000000;border-bottom:1px solid #000000'));
  assert.ok(out.includes('<p>Corpo</p>'));
  assert.equal(M.modeloParaHtml(M.htmlParaModelo(out)), out);
});
test('parágrafos vazios com fundo dentro de célula não perdem o fundo', () => {
  const h = '<table><tr><td><h2>Título</h2><p style="background-color:#ffff00">&nbsp;</p><p>Texto</p></td></tr></table>';
  const out = M.modeloParaHtml(M.htmlParaModelo(h));
  assert.ok(out.includes('<p style="background-color:#ffff00">&nbsp;</p>'));
});
