'use strict';

// Leitura da resposta do GitHub para o último Release (Marco 13). Função pura, só com objetos em memória.

const test = require('node:test');
const assert = require('node:assert/strict');
const { REPOSITORIO, URL_ULTIMO_RELEASE, lerRelease, escolherInstalador } = require('../src/shared/releaseGithub');

const BASE = `https://github.com/${REPOSITORIO}/releases/download/v0.2.0`;
const asset = (name, url = `${BASE}/${name}`, size = 1000) => ({ name, browser_download_url: url, size });
const release = (...assets) => ({ tag_name: 'v0.2.0', assets });

test('o repositório e a URL da API ficam num só lugar', () => {
  assert.equal(REPOSITORIO, 'akauanmb/TextCDSP');
  assert.equal(URL_ULTIMO_RELEASE, 'https://api.github.com/repos/akauanmb/TextCDSP/releases/latest');
});

test('release válido: acha o versao.json e os instaladores', () => {
  const r = lerRelease(release(asset('versao.json'), asset('TextCDSP-Setup-0.2.0.exe', undefined, 123456)));
  assert.equal(r.ok, true);
  assert.equal(r.tag, 'v0.2.0');
  assert.equal(r.urlVersaoJson, `${BASE}/versao.json`);
  assert.deepEqual(r.exes, [{ nome: 'TextCDSP-Setup-0.2.0.exe', url: `${BASE}/TextCDSP-Setup-0.2.0.exe`, tamanho: 123456 }]);
  assert.deepEqual(r.avisos, []);
});

test('release sem versao.json: erro com a mensagem combinada', () => {
  const r = lerRelease(release(asset('TextCDSP-Setup-0.2.0.exe')));
  assert.equal(r.ok, false);
  assert.equal(r.mensagem, 'O último Release não tem o arquivo versao.json.');
});

test('resposta que não é um Release (formato inesperado)', () => {
  for (const ruim of [null, 'texto', [], {}, { assets: 'x' }]) {
    const r = lerRelease(ruim);
    assert.equal(r.ok, false, JSON.stringify(ruim));
    assert.match(r.mensagem, /formato inesperado/);
  }
});

test('anexo com URL de outro host ou de outro repositório é ignorado, com aviso', () => {
  const r = lerRelease(release(
    asset('versao.json'),
    asset('TextCDSP-Setup-0.2.0.exe', 'https://exemplo.com/akauanmb/TextCDSP/releases/download/v0.2.0/TextCDSP-Setup-0.2.0.exe'),
    asset('Outro-Setup.exe', 'https://github.com/outra-pessoa/TextCDSP/releases/download/v1/Outro-Setup.exe'),
    asset('Malicioso.exe', 'http://github.com/akauanmb/TextCDSP/releases/download/v1/Malicioso.exe'),
  ));
  assert.equal(r.ok, true);
  assert.deepEqual(r.exes, []);
  assert.equal(r.avisos.length, 3);
});

test('URL do versao.json fora do repositório: é como se ele não existisse, e a mensagem diz que algo foi ignorado', () => {
  const r = lerRelease(release(asset('versao.json', 'https://exemplo.com/versao.json')));
  assert.equal(r.ok, false);
  assert.match(r.mensagem, /não tem o arquivo versao\.json/);
  assert.match(r.mensagem, /ignorados/);
});

test('truques na URL não passam: ".." para sair do repositório, usuário na URL, porta', () => {
  const truques = [
    `https://github.com/${REPOSITORIO}/releases/download/../../../outra/x.exe`,
    `https://github.com/${REPOSITORIO}/releases/download/v1/%2e%2e/%2e%2e/%2e%2e/outra/x.exe`,
    `https://github.com:444/${REPOSITORIO}/releases/download/v1/x.exe`,
    `https://usuario:senha@github.com/${REPOSITORIO}/releases/download/v1/x.exe`,
  ];
  for (const url of truques) {
    const r = lerRelease(release(asset('versao.json'), asset('x.exe', url)));
    assert.deepEqual(r.exes, [], url);
  }
});

test('anexos que não interessam (zip, blockmap) são ignorados sem aviso', () => {
  const r = lerRelease(release(asset('versao.json'), asset('codigo.zip'), asset('TextCDSP-Setup-0.2.0.exe.blockmap')));
  assert.equal(r.ok, true);
  assert.deepEqual(r.exes, []);
  assert.deepEqual(r.avisos, []);
});

test('escolherInstalador: acha o .exe de nome exatamente igual ao do versao.json', () => {
  const r = lerRelease(release(asset('versao.json'), asset('TextCDSP-Setup-0.2.0.exe'), asset('TextCDSP-Setup-0.1.0.exe')));
  const e = escolherInstalador(r, { arquivo: 'TextCDSP-Setup-0.2.0.exe' });
  assert.equal(e.ok, true);
  assert.equal(e.instalador.nome, 'TextCDSP-Setup-0.2.0.exe');
});

test('escolherInstalador: .exe com nome diferente do versao.json não serve', () => {
  const r = lerRelease(release(asset('versao.json'), asset('TextCDSP-Setup-0.2.1.exe')));
  const e = escolherInstalador(r, { arquivo: 'TextCDSP-Setup-0.2.0.exe' });
  assert.equal(e.ok, false);
  assert.match(e.mensagem, /TextCDSP-Setup-0\.2\.0\.exe/);
  assert.match(e.mensagem, /não está anexado/);
});
