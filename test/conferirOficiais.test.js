'use strict';

// scripts/conferir-oficiais.js: nenhum instalador sai sem os snippets oficiais (pasta fora do git).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { conferirFonte, conferirEmpacotados, afterPack, ErroOficiais } = require('../scripts/conferir-oficiais');

const SNIPPET = 'matches:\n  - trigger: "/teste"\n    label: "Teste"\n    replace: "Texto de teste"\n';

function pastaTemporaria(t, arquivos = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'textcdsp-oficiais-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    fs.mkdirSync(path.dirname(path.join(pasta, nome)), { recursive: true });
    fs.writeFileSync(path.join(pasta, nome), conteudo, 'utf8');
  }
  return pasta;
}

test('conferirFonte: pasta válida passa e informa quantos snippets vão no instalador', async (t) => {
  const pasta = pastaTemporaria(t, { 'Geral.yml': SNIPPET });
  const r = await conferirFonte(pasta);
  assert.equal(r.arquivos, 1);
  assert.equal(r.snippets, 1);
});

test('conferirFonte: pasta que não existe (clone novo do repositório) interrompe o build', async (t) => {
  const pasta = path.join(pastaTemporaria(t), 'snippets-oficiais');
  await assert.rejects(conferirFonte(pasta), (e) => e instanceof ErroOficiais && /converter-textblaze/.test(e.message));
});

test('conferirFonte: pasta sem .yml interrompe o build', async (t) => {
  const pasta = pastaTemporaria(t, { 'leia-me.txt': 'nada', '_rascunho.yml': SNIPPET });
  await assert.rejects(conferirFonte(pasta), (e) => e instanceof ErroOficiais && /nenhum arquivo \.yml/.test(e.message));
});

test('conferirFonte: snippets com erro (o app recusaria o conjunto) interrompem o build', async (t) => {
  const pasta = pastaTemporaria(t, { 'Geral.yml': SNIPPET, 'Outro.yml': SNIPPET }); // atalho duplicado
  await assert.rejects(conferirFonte(pasta), (e) => e instanceof ErroOficiais && /erro/.test(e.message));
});

test('conferirEmpacotados: iguais passa; faltando, sobrando ou diferente interrompe', async (t) => {
  const fonte = pastaTemporaria(t, { 'A.yml': SNIPPET, 'B.yml': SNIPPET.replace('/teste', '/outro') });
  const igual = pastaTemporaria(t, { 'A.yml': SNIPPET, 'B.yml': SNIPPET.replace('/teste', '/outro') });
  assert.deepEqual(await conferirEmpacotados(fonte, igual), { arquivos: 2 });

  const faltando = pastaTemporaria(t, { 'A.yml': SNIPPET });
  await assert.rejects(conferirEmpacotados(fonte, faltando), /faltam no pacote: B\.yml/);

  const diferente = pastaTemporaria(t, { 'A.yml': SNIPPET, 'B.yml': SNIPPET });
  await assert.rejects(conferirEmpacotados(fonte, diferente), /conteúdo diferente/);

  await assert.rejects(conferirEmpacotados(fonte, path.join(fonte, 'nao-existe')), ErroOficiais);
});

test('afterPack: confere resources\\snippets-oficiais dentro do pacote montado', async (t) => {
  const projeto = pastaTemporaria(t, { 'snippets-oficiais/A.yml': SNIPPET });
  const saida = pastaTemporaria(t, { 'resources/snippets-oficiais/A.yml': SNIPPET });
  await afterPack({ packager: { projectDir: projeto }, appOutDir: saida });

  const semOficiais = pastaTemporaria(t, { 'resources/app.asar': '' });
  await assert.rejects(afterPack({ packager: { projectDir: projeto }, appOutDir: semOficiais }), ErroOficiais);
});
