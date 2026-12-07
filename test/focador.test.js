'use strict';

// Marco 26 (W9): o ajudante de foco (src/main/focador.js).

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { criarFocador, numeroDaJanela, ARGUMENTOS_POWERSHELL, SCRIPT_POWERSHELL } = require('../src/main/focador');

const log = { info() {}, aviso() {}, erro() {} };

function janelaFalsa(valor) {
  return {
    getNativeWindowHandle: () => {
      const b = Buffer.alloc(8);
      b.writeBigUInt64LE(BigInt(valor));
      return b;
    },
  };
}

// Um powershell de mentira: responde "pronto" e depois "ok" para cada número recebido.
function executarFalso(recebidos, { responder = 'ok', ficaPronto = true } = {}) {
  return () => {
    const p = new EventEmitter();
    p.stdin = new PassThrough();
    p.stdout = new PassThrough();
    p.kill = () => p.emit('exit', null);
    p.stdin.setEncoding('utf8');
    p.stdin.on('data', (linha) => {
      recebidos.push(linha);
      p.stdout.write(`${responder}\r\n`);
    });
    if (ficaPronto) setImmediate(() => p.stdout.write('pronto\r\n'));
    return p;
  };
}

test('numeroDaJanela: lê o HWND de 8 bytes como dígitos; sem janela, null', () => {
  assert.equal(numeroDaJanela(janelaFalsa(132456)), '132456');
  assert.equal(numeroDaJanela(janelaFalsa(0)), null);
  assert.equal(numeroDaJanela({ getNativeWindowHandle: () => { throw new Error('destruída'); } }), null);
});

test('focar: manda só o número da janela e devolve a resposta do ajudante', async () => {
  const recebidos = [];
  const f = criarFocador({ log, executar: executarFalso(recebidos) });
  f.iniciar();
  assert.equal(await f.focar(janelaFalsa(4242)), true);
  assert.deepEqual(recebidos, ['4242\n']);
  f.parar();
});

test('focar: "falhou" vira false; sem resposta, false depois do tempo-limite (nunca trava)', async () => {
  const f1 = criarFocador({ log, executar: executarFalso([], { responder: 'falhou' }) });
  assert.equal(await f1.focar(janelaFalsa(1)), false);
  f1.parar();
  const f2 = criarFocador({ log, executar: executarFalso([], { ficaPronto: false }), tempoMaximoMs: 50 });
  assert.equal(await f2.focar(janelaFalsa(1)), false);
  f2.parar();
});

test('comando fixo: o script vai codificado e não lê nada além de dígitos da entrada', () => {
  const i = ARGUMENTOS_POWERSHELL.indexOf('-EncodedCommand');
  assert.ok(i > 0);
  assert.equal(Buffer.from(ARGUMENTOS_POWERSHELL[i + 1], 'base64').toString('utf16le'), SCRIPT_POWERSHELL);
  assert.match(SCRIPT_POWERSHELL, /\$linha -match '\^\[0-9\]\{1,20\}\$'/);
  assert.match(SCRIPT_POWERSHELL, /AttachThreadInput/);
  assert.doesNotMatch(SCRIPT_POWERSHELL, /Invoke-Expression|iex |Start-Process/);
});

test('powershell de verdade: compila, fica pronto e responde "falhou" para uma janela que não existe', { skip: process.platform !== 'win32' }, async () => {
  const f = criarFocador({ log, tempoMaximoMs: 20000 });
  f.iniciar();
  try {
    assert.equal(await f.focar(janelaFalsa(123456)), false);
  } finally {
    f.parar();
  }
});
