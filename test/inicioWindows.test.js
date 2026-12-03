'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ARGUMENTO_INICIO_WINDOWS, iniciadoPeloWindows } = require('../src/shared/inicioWindows');

test('o argumento é o que a entrada de início com o Windows grava', () => {
  assert.equal(ARGUMENTO_INICIO_WINDOWS, '--inicio-windows');
});

test('com o argumento: iniciado pelo Windows', () => {
  assert.equal(iniciadoPeloWindows(['C:\\TextCDSP\\TextCDSP.exe', '--inicio-windows']), true);
  assert.equal(iniciadoPeloWindows(['electron.exe', '.', '--inicio-windows', '--outro']), true);
});

test('sem o argumento: aberto pela pessoa ou pelo instalador', () => {
  assert.equal(iniciadoPeloWindows(['C:\\TextCDSP\\TextCDSP.exe']), false);
  assert.equal(iniciadoPeloWindows(['electron.exe', '.']), false);
  assert.equal(iniciadoPeloWindows([]), false);
});

test('só o argumento exato conta', () => {
  assert.equal(iniciadoPeloWindows(['TextCDSP.exe', '--inicio-windows=1']), false);
  assert.equal(iniciadoPeloWindows(['TextCDSP.exe', 'C:\\pasta\\--inicio-windows']), false);
});

test('argv ausente ou inválido não quebra', () => {
  assert.equal(iniciadoPeloWindows(undefined), false);
  assert.equal(iniciadoPeloWindows(null), false);
  assert.equal(iniciadoPeloWindows('--inicio-windows'), false);
});
