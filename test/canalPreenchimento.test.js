'use strict';

// Marco 26: o canal (named pipe) que recebe o código do atalho digitado (src/main/canalPreenchimento.js).

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { criarCanalPreenchimento, LIMITE_PEDIDOS } = require('../src/main/canalPreenchimento');
const { nomeDoPipe, comandoDoGancho } = require('../src/shared/ganchoPreenchimento');

function registro() {
  const r = { info: [], aviso: [], erro: [] };
  return { r, log: { info: (m) => r.info.push(m), aviso: (m) => r.aviso.push(m), erro: (m) => r.erro.push(m) } };
}

const pipeDeTeste = () => nomeDoPipe(`teste-${crypto.randomUUID()}`);

function enviar(pipe, texto) {
  return new Promise((resolver, rejeitar) => {
    const c = net.connect(pipe, () => c.end(texto));
    c.on('close', resolver);
    c.on('error', rejeitar);
  });
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

test('receber: só um código válido chega a aoCodigo; o resto vai ao log, sem o conteúdo', () => {
  const { r, log } = registro();
  const recebidos = [];
  const canal = criarCanalPreenchimento({ pipe: pipeDeTeste(), log, aoCodigo: (c) => recebidos.push(c) });
  canal.receber('abcdef012345 \r\n');
  canal.receber('rm -rf tudo');
  assert.deepEqual(recebidos, ['abcdef012345']);
  assert.equal(r.aviso.length, 1);
  assert.doesNotMatch(r.aviso[0], /rm -rf/);
});

test('receber: no máximo LIMITE_PEDIDOS a cada 2 s', () => {
  const { r, log } = registro();
  let instante = 1000;
  const recebidos = [];
  const canal = criarCanalPreenchimento({ pipe: pipeDeTeste(), log, aoCodigo: (c) => recebidos.push(c), agora: () => instante });
  for (let i = 0; i < LIMITE_PEDIDOS + 2; i++) canal.receber('abcdef012345');
  assert.equal(recebidos.length, LIMITE_PEDIDOS);
  assert.equal(r.aviso.length, 2);
  instante += 2500;
  canal.receber('abcdef012345');
  assert.equal(recebidos.length, LIMITE_PEDIDOS + 1);
});

test('receber: um erro em aoCodigo vai ao log e não derruba o canal', () => {
  const { r, log } = registro();
  const canal = criarCanalPreenchimento({ pipe: pipeDeTeste(), log, aoCodigo: () => { throw new Error('x'); } });
  canal.receber('abcdef012345');
  assert.equal(r.erro.length, 1);
});

test('pipe de verdade: o código chega; grande demais é recusado', { skip: process.platform !== 'win32' }, async (t) => {
  const { r, log } = registro();
  const pipe = pipeDeTeste();
  const recebidos = [];
  const canal = criarCanalPreenchimento({ pipe, log, aoCodigo: (c) => recebidos.push(c) });
  t.after(() => canal.parar());
  assert.equal(await canal.iniciar(), true);
  await enviar(pipe, 'abcdef012345 \r\n');
  await enviar(pipe, 'x'.repeat(200)).catch(() => {});
  await esperar(50);
  assert.deepEqual(recebidos, ['abcdef012345']);
  assert.ok(r.aviso.some((m) => /grande demais/.test(m)));
});

test('pipe de verdade: o comando do gancho, rodado pelo cmd como o Espanso roda, entrega o código e sai com 0', { skip: process.platform !== 'win32' }, async (t) => {
  const { log } = registro();
  const pipe = pipeDeTeste();
  const recebidos = [];
  const canal = criarCanalPreenchimento({ pipe, log, aoCodigo: (c) => recebidos.push(c) });
  t.after(() => canal.parar());
  await canal.iniciar();
  // Código terminado em dígito: o espaço antes do ">" impede o cmd de ler "5>" como redirecionamento.
  const codigo = '0123456789a5';
  const saida = await new Promise((resolver) => {
    const p = spawn('cmd', ['/C', comandoDoGancho(codigo, pipe)], { windowsHide: true });
    let texto = '';
    p.stdout.on('data', (x) => { texto += x; });
    p.on('exit', (status) => resolver({ status, texto }));
  });
  await esperar(50);
  assert.deepEqual(saida, { status: 0, texto: '' });
  assert.deepEqual(recebidos, [codigo]);
});

test('pipe de verdade: com ninguém ouvindo, o comando do gancho sai com 0 e sem texto (o Espanso não escreve erro)', { skip: process.platform !== 'win32' }, async () => {
  const saida = await new Promise((resolver) => {
    const p = spawn('cmd', ['/C', comandoDoGancho('abcdef012345', pipeDeTeste())], { windowsHide: true });
    let texto = '';
    p.stdout.on('data', (x) => { texto += x; });
    p.on('exit', (status) => resolver({ status, texto }));
  });
  assert.deepEqual(saida, { status: 0, texto: '' });
});
