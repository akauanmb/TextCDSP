'use strict';

// Acesso ao GitHub (Marco 13), com um fetch falso: nenhum teste usa a rede.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { criarOrigemGithub, MENSAGEM_SEM_CONEXAO, LIMITE_INSTALADOR_BYTES } = require('../src/main/origemGithub');
const { REPOSITORIO, URL_ULTIMO_RELEASE } = require('../src/shared/releaseGithub');
const { montarVersaoJson } = require('../src/shared/versaoInstalador');

const BASE = `https://github.com/${REPOSITORIO}/releases/download/v0.2.0`;
const URL_VERSAO = `${BASE}/versao.json`;
const URL_EXE = `${BASE}/TextCDSP-Setup-0.2.0.exe`;
const SHA = 'a'.repeat(64);

const jsonDoRelease = (tamanhoExe = 5) => ({
  tag_name: 'v0.2.0',
  assets: [
    { name: 'versao.json', browser_download_url: URL_VERSAO, size: 200 },
    { name: 'TextCDSP-Setup-0.2.0.exe', browser_download_url: URL_EXE, size: tamanhoExe },
  ],
});

// Fetch falso: um mapa de URL -> Response (ou função, ou erro a lançar).
function fetchFalso(rotas) {
  const chamadas = [];
  const buscar = async (url, opcoes) => {
    chamadas.push({ url, opcoes });
    const rota = rotas[url];
    if (rota === undefined) return new Response('não encontrado', { status: 404 });
    const valor = typeof rota === 'function' ? rota() : rota;
    if (valor instanceof Error) throw valor;
    return valor;
  };
  return { buscar, chamadas };
}

function origem(rotas, t) {
  const { buscar, chamadas } = fetchFalso(rotas);
  const registro = { aviso: [] };
  const log = { info() {}, aviso: (m) => registro.aviso.push(m), erro() {} };
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'textcdsp-origem-'));
  if (t) t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return { o: criarOrigemGithub({ buscar, log, versaoAtual: '0.1.0' }), chamadas, registro, pasta };
}

const resposta = (corpo, status = 200) => new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { status });

async function mensagemDoErro(promessa) {
  try {
    await promessa;
  } catch (erro) {
    return erro.mensagemUsuario;
  }
  assert.fail('deveria ter falhado');
  return '';
}

test('lerVersao: busca o Release, depois o versao.json, e devolve o texto', async () => {
  const texto = montarVersaoJson({ versao: '0.2.0', arquivo: 'TextCDSP-Setup-0.2.0.exe', notas: 'ok', sha256: SHA });
  const { o, chamadas } = origem({ [URL_ULTIMO_RELEASE]: () => resposta(jsonDoRelease()), [URL_VERSAO]: () => resposta(texto) });
  const leitura = await o.lerVersao();
  assert.equal(leitura.texto, texto);
  assert.deepEqual(chamadas.map((c) => c.url), [URL_ULTIMO_RELEASE, URL_VERSAO]);
  assert.equal(o.exigeSha256, true);
});

test('lerVersao: os cabeçalhos são só o Accept e o User-Agent com a versão do programa', async () => {
  const { o, chamadas } = origem({ [URL_ULTIMO_RELEASE]: () => resposta(jsonDoRelease()), [URL_VERSAO]: () => resposta('{}') });
  await o.lerVersao();
  assert.deepEqual(chamadas[0].opcoes.headers, { Accept: 'application/vnd.github+json', 'User-Agent': 'TextCDSP/0.1.0' });
  for (const c of chamadas) assert.deepEqual(Object.keys(c.opcoes.headers).sort(), ['Accept', 'User-Agent']);
});

test('lerVersao: confirmar acha o instalador anunciado, ou recusa se não estiver anexado', async () => {
  const { o } = origem({ [URL_ULTIMO_RELEASE]: () => resposta(jsonDoRelease(777)), [URL_VERSAO]: () => resposta('{}') });
  const leitura = await o.lerVersao();
  const bom = await leitura.confirmar({ arquivo: 'TextCDSP-Setup-0.2.0.exe' });
  assert.deepEqual(bom, { ok: true, extra: { urlInstalador: URL_EXE, tamanho: 777 } });
  const ruim = await leitura.confirmar({ arquivo: 'TextCDSP-Setup-9.9.9.exe' });
  assert.equal(ruim.ok, false);
  assert.match(ruim.mensagem, /não está anexado/);
});

test('lerVersao: 404 do Release = ainda não há versão publicada', async () => {
  const { o } = origem({ [URL_ULTIMO_RELEASE]: () => resposta({ message: 'Not Found' }, 404) });
  assert.equal(await mensagemDoErro(o.lerVersao()), 'Ainda não há nenhuma versão publicada.');
});

test('lerVersao: 403 e 429 = o GitHub limitou as consultas', async () => {
  for (const status of [403, 429]) {
    const { o } = origem({ [URL_ULTIMO_RELEASE]: () => resposta({}, status) });
    assert.equal(await mensagemDoErro(o.lerVersao()), 'O GitHub limitou as consultas deste computador. Tente de novo daqui a uma hora.', String(status));
  }
});

test('lerVersao: outro status cita o código HTTP', async () => {
  const { o } = origem({ [URL_ULTIMO_RELEASE]: () => resposta({}, 502) });
  assert.match(await mensagemDoErro(o.lerVersao()), /HTTP 502/);
});

test('lerVersao: sem rede (o fetch lança) = mensagem de falta de conexão', async () => {
  const { o, registro } = origem({ [URL_ULTIMO_RELEASE]: () => new TypeError('fetch failed') });
  assert.equal(await mensagemDoErro(o.lerVersao()), MENSAGEM_SEM_CONEXAO);
  assert.equal(MENSAGEM_SEM_CONEXAO, 'Não foi possível falar com o GitHub. Confira a internet e tente de novo.');
  assert.equal(registro.aviso.length, 1);
});

test('lerVersao: resposta que não é JSON, ou Release sem versao.json', async () => {
  const a = origem({ [URL_ULTIMO_RELEASE]: () => resposta('<html>oops</html>') });
  assert.match(await mensagemDoErro(a.o.lerVersao()), /formato inesperado/);
  const b = origem({ [URL_ULTIMO_RELEASE]: () => resposta({ tag_name: 'v1', assets: [] }) });
  assert.equal(await mensagemDoErro(b.o.lerVersao()), 'O último Release não tem o arquivo versao.json.');
});

test('lerVersao: versao.json grande demais é recusado', async () => {
  const { o } = origem({ [URL_ULTIMO_RELEASE]: () => resposta(jsonDoRelease()), [URL_VERSAO]: () => resposta('x'.repeat(70 * 1024)) });
  assert.match(await mensagemDoErro(o.lerVersao()), /grande demais/);
});

test('obterInstalador: grava o arquivo baixado', async (t) => {
  const { o, pasta } = origem({ [URL_EXE]: () => resposta('12345') }, t);
  const destino = path.join(pasta, 'a.parcial');
  await o.obterInstalador({ urlInstalador: URL_EXE, tamanho: 5 }, destino);
  assert.equal(fs.readFileSync(destino, 'utf8'), '12345');
});

test('obterInstalador: tamanho diferente do anunciado é recusado', async (t) => {
  const { o, pasta } = origem({ [URL_EXE]: () => resposta('123') }, t);
  const mensagem = await mensagemDoErro(o.obterInstalador({ urlInstalador: URL_EXE, tamanho: 5 }, path.join(pasta, 'a.parcial')));
  assert.match(mensagem, /3 bytes.*5/);
});

test('obterInstalador: download maior que o limite é cancelado', async (t) => {
  const { o, pasta } = origem({ [URL_EXE]: () => resposta('12345') }, t);
  // O limite real é de 300 MB; aqui é o tamanho ANUNCIADO que já passa dele.
  const mensagem = await mensagemDoErro(o.obterInstalador({ urlInstalador: URL_EXE, tamanho: LIMITE_INSTALADOR_BYTES + 1 }, path.join(pasta, 'a.parcial')));
  assert.match(mensagem, /grande demais/);
});

test('obterInstalador: download que passa do limite no meio do caminho é cancelado', async (t) => {
  const bloco = Buffer.alloc(1024 * 1024);
  let enviados = 0;
  const corpo = new ReadableStream({
    pull(controle) {
      // Ultrapassa 300 MB sem nunca alocar tudo de uma vez.
      if (enviados > 301) return controle.close();
      enviados += 1;
      return controle.enqueue(bloco);
    },
  });
  const { o, pasta } = origem({ [URL_EXE]: () => new Response(corpo, { status: 200 }) }, t);
  const mensagem = await mensagemDoErro(o.obterInstalador({ urlInstalador: URL_EXE, tamanho: 0 }, path.join(pasta, 'a.parcial')));
  assert.match(mensagem, /tamanho máximo/);
  assert.ok(enviados < 305, 'o download parou perto do limite');
});

test('obterInstalador: 404 e falta de rede têm mensagens próprias', async (t) => {
  const a = origem({}, t);
  assert.equal(await mensagemDoErro(a.o.obterInstalador({ urlInstalador: URL_EXE, tamanho: 5 }, path.join(a.pasta, 'a.parcial'))), 'O instalador não foi encontrado no GitHub.');
  const b = origem({ [URL_EXE]: () => new TypeError('fetch failed') }, t);
  assert.equal(await mensagemDoErro(b.o.obterInstalador({ urlInstalador: URL_EXE, tamanho: 5 }, path.join(b.pasta, 'a.parcial'))), MENSAGEM_SEM_CONEXAO);
});

test('mensagemFalhaAoObter: usa o texto pronto do erro, ou a mensagem comum', () => {
  const { o } = origem({});
  assert.equal(o.mensagemFalhaAoObter({ mensagemUsuario: 'sem rede' }), 'Não foi possível baixar o instalador: sem rede');
  assert.equal(o.mensagemFalhaAoObter(new Error('boom')), 'Não foi possível baixar o instalador: boom');
});
