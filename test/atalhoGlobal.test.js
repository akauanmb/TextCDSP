'use strict';

// Atalho global Alt+Espaço: abre o painel rápido com o cursor na busca (docs/ESPANSO-NOTAS.md, P16).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ATALHO_PAINEL, ATALHO_PAINEL_TEXTO, acaoDoAtalho } = require('../src/shared/atalhoGlobal');

const raiz = path.resolve(__dirname, '..');
const ler = (...partes) => fs.readFileSync(path.join(raiz, ...partes), 'utf8');

test('a combinação é Alt+Espaço, no formato do Electron e no texto para a pessoa', () => {
  assert.equal(ATALHO_PAINEL, 'Alt+Space');
  assert.equal(ATALHO_PAINEL_TEXTO, 'Alt+Espaço');
});

test('o atalho abre o painel (também com ele já aberto: não liga e desliga)', () => {
  assert.equal(acaoDoAtalho(), 'mostrarPainel');
  assert.equal(acaoDoAtalho({ encerrando: false, instalando: false }), 'mostrarPainel');
});

test('durante o encerramento ou a instalação de uma versão nova, o atalho não faz nada', () => {
  assert.equal(acaoDoAtalho({ encerrando: true }), 'nada');
  assert.equal(acaoDoAtalho({ instalando: true }), 'nada');
});

test('processo principal: abre o painel com o foco na busca, registra depois do motor e libera ao sair', () => {
  const indice = ler('src', 'main', 'index.js');
  const modulo = ler('src', 'main', 'atalhoGlobal.js');
  assert.match(modulo, /globalShortcut\.register\(ATALHO_PAINEL,/);
  assert.match(modulo, /globalShortcut\.unregister\(ATALHO_PAINEL\)/);
  assert.match(modulo, /log\.aviso\(/, 'combinação ocupada por outro programa vai para o log, sem derrubar o app');
  assert.match(indice, /acaoDoAtalho\(\{ encerrando, instalando \}\)[\s\S]{0,200}painelRapido\.mostrar\(\{ focar: true \}\)/);
  assert.ok(indice.indexOf('await exclusivo(arrancar);') < indice.indexOf('atalhoGlobal.registrar();'), 'registra depois de o motor gravar o default.yml');
  assert.match(indice, /atalhoGlobal\.liberar\(\);/);
});

test('a página do painel põe o cursor na busca e seleciona o texto quando recebe focar (ou no 1º campo do formulário aberto)', () => {
  const script = ler('src', 'renderer', 'rapido', 'rapido.js');
  const trecho = script.slice(script.indexOf('if (!focar) return;'));
  assert.ok(trecho.startsWith('if (!focar) return;'));
  assert.ok(trecho.indexOf('focarFormulario();') < trecho.indexOf("$('busca').focus();"));
  assert.ok(trecho.indexOf("$('busca').focus();") < trecho.indexOf("$('busca').select();"));
});
