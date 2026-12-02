'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { formatarDataHora, textoStatusOficiais, falhaPassageira } = require('../src/shared/statusOficiais');

// Data no horário local, para o teste não depender do fuso da máquina.
const quando = new Date(2026, 10, 26, 9, 5).toISOString();

test('formatarDataHora: dd/mm hh:mm com zeros à esquerda', () => {
  assert.equal(formatarDataHora(quando), '26/11 09:05');
  assert.equal(formatarDataHora(new Date(2026, 0, 3, 23, 59).toISOString()), '03/01 23:59');
});

test('formatarDataHora: ausente ou inválida devolve null', () => {
  assert.equal(formatarDataHora(null), null);
  assert.equal(formatarDataHora(undefined), null);
  assert.equal(formatarDataHora(''), null);
  assert.equal(formatarDataHora('não é data'), null);
});

test('texto: nenhum snippet oficial disponível', () => {
  assert.equal(textoStatusOficiais({ status: 'nao-configurado' }), 'Nenhum snippet oficial disponível');
  assert.equal(textoStatusOficiais({ status: 'nao-configurado', aplicadoEm: quando }), 'Nenhum snippet oficial disponível');
});

test('texto: snippets oficiais em uso, com data e hora', () => {
  assert.equal(textoStatusOficiais({ status: 'atualizado', aplicadoEm: quando }), 'Snippets oficiais em uso (aplicados em 26/11 09:05)');
  assert.equal(textoStatusOficiais({ status: 'atualizado' }), 'Snippets oficiais em uso');
});

test('texto: não foi possível ler os oficiais, usando a versão aplicada', () => {
  assert.equal(textoStatusOficiais({ status: 'offline', aplicadoEm: quando }), 'Não foi possível ler os snippets oficiais; usando a versão de 26/11 09:05');
});

test('texto: não foi possível ler os oficiais, sem nenhuma versão aplicada ainda', () => {
  assert.equal(textoStatusOficiais({ status: 'offline', aplicadoEm: null }), 'Não foi possível ler os snippets oficiais');
});

test('texto: oficiais novos não aplicados (sem jargão, dizendo que os atalhos continuam)', () => {
  assert.equal(textoStatusOficiais({ status: 'erro-na-fonte', aplicadoEm: quando }), 'Os snippets oficiais novos não foram aplicados; os atalhos continuam com a versão anterior');
});

test('texto: ainda sem resultado', () => {
  assert.equal(textoStatusOficiais({ status: 'pendente' }), 'Aplicando os snippets oficiais...');
  assert.equal(textoStatusOficiais({ status: undefined }), 'Aplicando os snippets oficiais...');
});

test('falhaPassageira: só o que pode se resolver tentando de novo (fonte ilegível, arquivo travado, falha inesperada)', () => {
  assert.equal(falhaPassageira({ status: 'offline' }), true);
  assert.equal(falhaPassageira({ status: 'erro-na-fonte', erros: [{ regra: 'aplicacao' }] }), true);
  assert.equal(falhaPassageira({ status: 'erro-na-fonte', erros: [{ regra: 'interno' }] }), true);
  // erro nos próprios snippets oficiais: sempre o mesmo resultado, não adianta tentar de novo
  assert.equal(falhaPassageira({ status: 'erro-na-fonte', erros: [{ regra: 'yaml' }] }), false);
  assert.equal(falhaPassageira({ status: 'erro-na-fonte', erros: [{ regra: 'aplicacao' }, { regra: 'trigger-duplicado' }] }), false);
  assert.equal(falhaPassageira({ status: 'erro-na-fonte', erros: [{ regra: 'fonte-vazia' }] }), false);
  assert.equal(falhaPassageira({ status: 'erro-na-fonte', erros: [] }), false);
  assert.equal(falhaPassageira({ status: 'atualizado' }), false);
  assert.equal(falhaPassageira(), false);
});