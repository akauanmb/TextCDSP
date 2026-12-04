'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_YML } = require('../src/main/motor');

// docs/ESPANSO-NOTAS.md, P5 e P15.
test('default.yml desliga o ícone e as notificações do Espanso', () => {
  assert.match(DEFAULT_YML, /^show_icon: false$/m);
  assert.match(DEFAULT_YML, /^show_notifications: false$/m);
});

test('default.yml amplia o histórico do Backspace (o padrão do Espanso, 5, é pouco)', () => {
  const valor = Number(DEFAULT_YML.match(/^backspace_limit: (\d+)$/m)?.[1]);
  assert.equal(valor, 50);
});

// docs/ESPANSO-NOTAS.md, P16: o Espanso compara exatamente "off" (ou "OFF").
test('default.yml desliga a busca do Espanso (o Alt+Espaço passa a abrir o painel rápido)', () => {
  assert.match(DEFAULT_YML, /^search_shortcut: off$/m);
});
