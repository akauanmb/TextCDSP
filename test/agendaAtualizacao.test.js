'use strict';

// Quando o programa procura sozinho uma versão nova (src/shared/agendaAtualizacao.js).

const test = require('node:test');
const assert = require('node:assert/strict');
const { INTERVALO_VERIFICACAO_AUTOMATICA_MS, deveVerificarAgora } = require('../src/shared/agendaAtualizacao');

const HORA = 60 * 60 * 1000;
const agora = new Date('2026-12-02T12:00:00.000Z');
const antes = (ms) => new Date(agora.getTime() - ms).toISOString();

test('o intervalo é de 12 horas (duas vezes por dia)', () => {
  assert.equal(INTERVALO_VERIFICACAO_AUTOMATICA_MS, 12 * HORA);
});

test('sem procura anterior, procura já', () => {
  assert.equal(deveVerificarAgora('', agora), true);
  assert.equal(deveVerificarAgora(undefined, agora), true);
  assert.equal(deveVerificarAgora(null, agora), true);
});

test('antes de 12 horas não procura; com 12 horas ou mais, procura', () => {
  assert.equal(deveVerificarAgora(antes(1 * HORA), agora), false);
  assert.equal(deveVerificarAgora(antes(12 * HORA - 1), agora), false);
  assert.equal(deveVerificarAgora(antes(12 * HORA), agora), true);
  assert.equal(deveVerificarAgora(antes(30 * HORA), agora), true);
});

test('hora guardada inválida ou no futuro (relógio voltou): procura', () => {
  assert.equal(deveVerificarAgora('ontem', agora), true);
  assert.equal(deveVerificarAgora(42, agora), true);
  assert.equal(deveVerificarAgora(new Date(agora.getTime() + HORA).toISOString(), agora), true);
});

test('aceita outro intervalo', () => {
  assert.equal(deveVerificarAgora(antes(2 * HORA), agora, HORA), true);
  assert.equal(deveVerificarAgora(antes(2 * HORA), agora, 3 * HORA), false);
});
