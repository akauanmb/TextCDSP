'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const C = require('../src/shared/classificacaoConteudo'), F = require('../src/shared/filtrosBiblioteca');
test('tipo da proposta exige arquivo e atalho original, sem mudar localização nem trigger', () => {
  const s = { arquivo: 'Aline.yml', trigger: '!8top', categoria: 'Aline' };
  const antes = JSON.stringify(s);
  assert.equal(C.tipoDoSnippet(s), 'prompts'); assert.equal(F.tipoDoConteudo(s), 'prompts');
  assert.equal(C.tipoDoSnippet({ ...s, arquivo: 'outra.yml' }), null);
  assert.equal(C.tipoDoSnippet({ ...s, trigger: ';anavoceadv' }), null, 'atalho proposto não substitui o original');
  assert.equal(JSON.stringify(s), antes);
});
test('edição local mantém classificação pelo original, mas pessoais não herdam classificação oficial', () => {
  const s = { arquivo: 'Aline.yml', trigger: ';novo', triggerOriginal: '!8top', categoria: 'Aline' };
  assert.equal(F.tipoDoConteudo(s), 'prompts');
  assert.equal(F.tipoDoConteudo({ ...s, origem: 'pessoal' }), 'pessoal');
});
test('classificação estática não exige APIs de Node no navegador', () => {
  const contexto = { self: {} }; vm.createContext(contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/shared/classificacaoConteudo.js'), 'utf8'), contexto);
  const s = { arquivo: 'Aline.yml', trigger: '!8top' };
  assert.equal(contexto.self.CDSPClassificacaoConteudo.tipoDoSnippet(s), C.tipoDoSnippet(s));
});
