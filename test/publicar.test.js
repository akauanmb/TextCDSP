'use strict';

// scripts/publicar.js: copia o instalador para <pasta-fonte>\_instalador\ e grava o versao.json.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { publicar, ErroPublicar } = require('../scripts/publicar');
const { lerVersaoJson } = require('../src/shared/versaoInstalador');

const sha = (conteudo) => crypto.createHash('sha256').update(conteudo).digest('hex');

// Um "projeto" falso (package.json e dist\) e uma pasta-fonte, ambos temporários.
function ambiente(t, { versao = '0.1.1', gerarExe = true, conteudoExe = 'instalador de mentira' } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'textcdsp-publicar-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const raiz = path.join(base, 'projeto');
  const pastaFonte = path.join(base, 'fonte');
  fs.mkdirSync(path.join(raiz, 'dist'), { recursive: true });
  fs.mkdirSync(pastaFonte, { recursive: true });
  fs.writeFileSync(path.join(raiz, 'package.json'), JSON.stringify({ name: 'textcdsp', version: versao }));
  if (gerarExe) fs.writeFileSync(path.join(raiz, 'dist', `TextCDSP-Setup-${versao}.exe`), conteudoExe);
  return { base, raiz, pastaFonte, pastaInstalador: path.join(pastaFonte, '_instalador') };
}

const lerPublicado = (pastaInstalador) => lerVersaoJson(fs.readFileSync(path.join(pastaInstalador, 'versao.json'), 'utf8'));

test('publica o .exe e o versao.json em _instalador, com sha256 e notas', async (t) => {
  const a = ambiente(t, { conteudoExe: 'conteudo-exe' });
  const r = await publicar({ pastaFonte: a.pastaFonte, raiz: a.raiz, notas: '  Corrige a busca. ' });

  assert.equal(r.versao, '0.1.1');
  assert.equal(r.arquivo, 'TextCDSP-Setup-0.1.1.exe');
  assert.equal(r.bytes, 'conteudo-exe'.length);
  assert.equal(fs.readFileSync(path.join(a.pastaInstalador, 'TextCDSP-Setup-0.1.1.exe'), 'utf8'), 'conteudo-exe');

  const lido = lerPublicado(a.pastaInstalador);
  assert.equal(lido.ok, true);
  assert.deepEqual(lido.info, { versao: '0.1.1', arquivo: 'TextCDSP-Setup-0.1.1.exe', notas: 'Corrige a busca.', sha256: sha('conteudo-exe') });
  // Sem temporários sobrando.
  assert.deepEqual(fs.readdirSync(a.pastaInstalador).sort(), ['TextCDSP-Setup-0.1.1.exe', 'versao.json']);
});

test('notas são opcionais', async (t) => {
  const a = ambiente(t);
  await publicar({ pastaFonte: a.pastaFonte, raiz: a.raiz });
  assert.equal(lerPublicado(a.pastaInstalador).info.notas, '');
});

test('recusa se o .exe da versão do package.json não existe, sem criar nada na pasta', async (t) => {
  const a = ambiente(t, { gerarExe: false });
  // Existe um .exe de OUTRA versão: não serve.
  fs.writeFileSync(path.join(a.raiz, 'dist', 'TextCDSP-Setup-0.1.0.exe'), 'outra versão');
  await assert.rejects(publicar({ pastaFonte: a.pastaFonte, raiz: a.raiz }), (erro) => {
    assert.ok(erro instanceof ErroPublicar);
    assert.match(erro.message, /0\.1\.1 não existe/);
    assert.match(erro.message, /npm run dist/);
    return true;
  });
  assert.equal(fs.existsSync(a.pastaInstalador), false);
});

test('uma pasta nova (dist\\release) é criada quando a pasta de cima existe; devolve os dois arquivos a anexar no Release', async (t) => {
  const a = ambiente(t, { versao: '0.2.0', conteudoExe: 'exe-0-2-0' });
  const pasta = path.join(a.raiz, 'dist', 'release');
  assert.equal(fs.existsSync(pasta), false);
  const r = await publicar({ pastaFonte: pasta, raiz: a.raiz, notas: 'Primeira com o botão Analisar' });
  assert.deepEqual(r.arquivos, [path.join(pasta, '_instalador', 'TextCDSP-Setup-0.2.0.exe'), path.join(pasta, '_instalador', 'versao.json')]);
  for (const arquivo of r.arquivos) assert.ok(fs.existsSync(arquivo), arquivo);
  assert.equal(lerPublicado(path.join(pasta, '_instalador')).info.sha256, sha('exe-0-2-0'));
});

test('recusa uma pasta cuja pasta de cima também não existe (caminho digitado errado), sem criar nada', async (t) => {
  const a = ambiente(t);
  const longe = path.join(a.base, 'nao-existe', 'release');
  await assert.rejects(publicar({ pastaFonte: longe, raiz: a.raiz }), /não existe e a pasta de cima também não/);
  assert.equal(fs.existsSync(path.join(a.base, 'nao-existe')), false);
});

test('recusa um caminho que é um arquivo, e não uma pasta', async (t) => {
  const a = ambiente(t);
  const arquivo = path.join(a.base, 'sou-um-arquivo');
  fs.writeFileSync(arquivo, 'x');
  await assert.rejects(publicar({ pastaFonte: arquivo, raiz: a.raiz }), /não é uma pasta/);
});

test('o script não usa a rede: só copia arquivos e calcula o sha256', () => {
  const codigo = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'publicar.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(codigo, /require\('(node:)?(http|https|net|dgram|dns|tls)'\)|\bfetch\(|net\.fetch|XMLHttpRequest|child_process/);
});

test('recusa versão inválida no package.json', async (t) => {
  const a = ambiente(t, { versao: 'abc', gerarExe: false });
  await assert.rejects(publicar({ pastaFonte: a.pastaFonte, raiz: a.raiz }), /não é válida/);
});

test('recusa notas grandes demais antes de copiar qualquer coisa', async (t) => {
  const a = ambiente(t);
  await assert.rejects(publicar({ pastaFonte: a.pastaFonte, raiz: a.raiz, notas: 'x'.repeat(501) }), /máximo é 500/);
  assert.equal(fs.existsSync(a.pastaInstalador), false);
});

test('não publica uma versão MENOR que a já anunciada na pasta', async (t) => {
  const novo = ambiente(t, { versao: '0.3.0' });
  await publicar({ pastaFonte: novo.pastaFonte, raiz: novo.raiz });
  // Outro projeto, na versão 0.2.0, tenta publicar na mesma pasta.
  const velho = ambiente(t, { versao: '0.2.0' });
  await assert.rejects(publicar({ pastaFonte: novo.pastaFonte, raiz: velho.raiz }), /já anuncia a versão 0\.3\.0/);
  assert.equal(lerPublicado(novo.pastaInstalador).info.versao, '0.3.0');
  assert.equal(fs.existsSync(path.join(novo.pastaInstalador, 'TextCDSP-Setup-0.2.0.exe')), false);
});

test('publicar uma versão maior substitui o versao.json; republicar a mesma versão troca o .exe', async (t) => {
  const a = ambiente(t, { versao: '0.1.1', conteudoExe: 'primeira' });
  await publicar({ pastaFonte: a.pastaFonte, raiz: a.raiz, notas: 'um' });

  fs.writeFileSync(path.join(a.raiz, 'dist', 'TextCDSP-Setup-0.1.1.exe'), 'refeito');
  await publicar({ pastaFonte: a.pastaFonte, raiz: a.raiz, notas: 'dois' });
  let lido = lerPublicado(a.pastaInstalador).info;
  assert.equal(lido.notas, 'dois');
  assert.equal(lido.sha256, sha('refeito'));

  fs.writeFileSync(path.join(a.raiz, 'package.json'), JSON.stringify({ name: 'textcdsp', version: '0.1.2' }));
  fs.writeFileSync(path.join(a.raiz, 'dist', 'TextCDSP-Setup-0.1.2.exe'), 'nova versão');
  await publicar({ pastaFonte: a.pastaFonte, raiz: a.raiz });
  lido = lerPublicado(a.pastaInstalador).info;
  assert.equal(lido.versao, '0.1.2');
  assert.equal(lido.arquivo, 'TextCDSP-Setup-0.1.2.exe');
});

test('um versao.json ilegível na pasta não impede a publicação (é substituído)', async (t) => {
  const a = ambiente(t);
  fs.mkdirSync(a.pastaInstalador, { recursive: true });
  fs.writeFileSync(path.join(a.pastaInstalador, 'versao.json'), '{ quebrado');
  await publicar({ pastaFonte: a.pastaFonte, raiz: a.raiz });
  assert.equal(lerPublicado(a.pastaInstalador).ok, true);
});

test('CLI: sem argumento sai com código 2 e mostra o uso', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'publicar.js')], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Uso: npm run publicar -- <pasta>/);
  assert.match(r.stderr, /dist\\release/);
});

// Roda o comando de verdade, numa cópia do projeto (package.json, dist\ e os três arquivos de que o script precisa).
function projetoCopiado(t, { versao = '0.2.0' } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'textcdsp-publicar-cli-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const real = path.resolve(__dirname, '..');
  for (const arquivo of ['scripts/publicar.js', 'src/shared/semver.js', 'src/shared/versaoInstalador.js']) {
    fs.mkdirSync(path.dirname(path.join(base, arquivo)), { recursive: true });
    fs.copyFileSync(path.join(real, arquivo), path.join(base, arquivo));
  }
  fs.writeFileSync(path.join(base, 'package.json'), JSON.stringify({ name: 'textcdsp', version: versao }));
  fs.mkdirSync(path.join(base, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(base, 'dist', `TextCDSP-Setup-${versao}.exe`), `exe ${versao}`);
  return base;
}

test('CLI: npm run publicar -- dist\\release grava os dois arquivos e diz como criar o Release no GitHub', (t) => {
  const base = projetoCopiado(t);
  const r = spawnSync(process.execPath, [path.join(base, 'scripts', 'publicar.js'), path.join('dist', 'release')], { cwd: base, encoding: 'utf8', input: 'Primeira versão com o Analisar\n' });
  assert.equal(r.status, 0, r.stderr);
  const pasta = path.join(base, 'dist', 'release', '_instalador');
  assert.deepEqual(fs.readdirSync(pasta).sort(), ['TextCDSP-Setup-0.2.0.exe', 'versao.json']);
  assert.equal(lerPublicado(pasta).info.notas, 'Primeira versão com o Analisar');
  // A mensagem final: o que fazer no GitHub, com a tag, os DOIS arquivos e o aviso de que não usa a internet.
  assert.match(r.stdout, /Release v0\.2\.0/);
  assert.match(r.stdout, /github\.com\/akauanmb\/TextCDSP\/releases/);
  assert.match(r.stdout, /Draft a new release/);
  assert.match(r.stdout, /Choose a tag", digite v0\.2\.0/);
  assert.ok(r.stdout.includes(path.join(pasta, 'TextCDSP-Setup-0.2.0.exe')));
  assert.ok(r.stdout.includes(path.join(pasta, 'versao.json')));
  assert.match(r.stdout, /não usa a internet/);
  assert.doesNotMatch(r.stdout, /próxima sincronização|pasta compartilhada/);
});

test('CLI: ao publicar a versão seguinte na mesma pasta, o aviso lista só os arquivos da versão nova', (t) => {
  const base = projetoCopiado(t, { versao: '0.2.0' });
  const rodar = () => spawnSync(process.execPath, [path.join(base, 'scripts', 'publicar.js'), path.join('dist', 'release')], { cwd: base, encoding: 'utf8', input: '\n' });
  assert.equal(rodar().status, 0);
  fs.writeFileSync(path.join(base, 'package.json'), JSON.stringify({ name: 'textcdsp', version: '0.2.1' }));
  fs.writeFileSync(path.join(base, 'dist', 'TextCDSP-Setup-0.2.1.exe'), 'exe 0.2.1');
  const r = rodar();
  assert.equal(r.status, 0, r.stderr);
  const pasta = path.join(base, 'dist', 'release', '_instalador');
  assert.ok(r.stdout.includes(path.join(pasta, 'TextCDSP-Setup-0.2.1.exe')));
  assert.ok(!r.stdout.includes('TextCDSP-Setup-0.2.0.exe'), 'o .exe antigo, que ficou na pasta, não é anunciado para anexar');
  assert.equal(lerPublicado(pasta).info.versao, '0.2.1');
});

test('CLI: com o .exe da versão ausente, sai com código 1 sem pedir as notas', () => {
  // Usa o projeto real: dist\ não é versionado, então a versão atual não tem instalador num clone novo.
  const raizReal = path.resolve(__dirname, '..');
  const versao = JSON.parse(fs.readFileSync(path.join(raizReal, 'package.json'), 'utf8')).version;
  if (fs.existsSync(path.join(raizReal, 'dist', `TextCDSP-Setup-${versao}.exe`))) return; // já há instalador gerado: o caso não se aplica
  const r = spawnSync(process.execPath, [path.join(raizReal, 'scripts', 'publicar.js'), os.tmpdir()], { encoding: 'utf8', input: '' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /não existe/);
  assert.doesNotMatch(r.stdout, /Notas desta versão/);
});
