'use strict';

// ajustes-oficiais.json (src/main/ajustes.js): leitura estrita, gravação atômica e nunca apagar nem sobrescrever.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { VERSAO, lerAjustes, gravarAjustes, hashDosAjustes } = require('../src/main/ajustes');
const { criarCaminhos } = require('../src/main/caminhos');

const raiz = path.resolve(__dirname, '..');

function ambiente(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'textcdsp-ajustes-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const caminhos = criarCaminhos({ empacotado: false, appPath: raiz, userData: path.join(base, 'dados') });
  return { caminhos, base };
}

const editar = { arquivo: 'Geral.yml', trigger: '/aa', acao: 'editar', novo: { trigger: '/aa', label: 'Nome', replace: 'texto' }, base: 'abc' };
const remover = { arquivo: 'Pasta/Outro.yml', trigger: '/zz', acao: 'remover' };
const escrever = (caminhos, conteudo) => {
  fs.mkdirSync(path.dirname(caminhos.ajustesOficiais), { recursive: true });
  fs.writeFileSync(caminhos.ajustesOficiais, conteudo);
};

test('o arquivo fica em userData (dados do usuário), ao lado do config.json', (t) => {
  const { caminhos } = ambiente(t);
  assert.equal(path.dirname(caminhos.ajustesOficiais), path.dirname(caminhos.configJson));
  assert.equal(path.basename(caminhos.ajustesOficiais), 'ajustes-oficiais.json');
  assert.equal(path.basename(caminhos.ajustesOficiaisBak), 'ajustes-oficiais.json.bak');
});

test('arquivo ausente = nenhum ajuste, sem erro e sem criar o arquivo', (t) => {
  const { caminhos } = ambiente(t);
  assert.deepEqual(lerAjustes(caminhos.ajustesOficiais), { ajustes: [], invalido: false, mensagem: '' });
  assert.equal(fs.existsSync(caminhos.ajustesOficiais), false);
});

test('gravar e ler de volta: a lista volta igual, na ordem', async (t) => {
  const { caminhos } = ambiente(t);
  await gravarAjustes(caminhos, [editar, remover]);
  const r = lerAjustes(caminhos.ajustesOficiais);
  assert.equal(r.invalido, false);
  assert.deepEqual(r.ajustes, [editar, remover]);
  assert.equal(JSON.parse(fs.readFileSync(caminhos.ajustesOficiais, 'utf8')).versao, VERSAO);
});

test('gravar é atômico: não sobra arquivo temporário, e a versão anterior vai para o .bak', async (t) => {
  const { caminhos } = ambiente(t);
  await gravarAjustes(caminhos, [editar]);
  assert.equal(fs.existsSync(`${caminhos.ajustesOficiais}.tmp`), false);
  assert.equal(fs.existsSync(caminhos.ajustesOficiaisBak), false, 'a primeira gravação não tem anterior');
  await gravarAjustes(caminhos, [editar, remover]);
  assert.deepEqual(lerAjustes(caminhos.ajustesOficiaisBak).ajustes, [editar]);
  assert.deepEqual(lerAjustes(caminhos.ajustesOficiais).ajustes, [editar, remover]);
  await gravarAjustes(caminhos, []);
  assert.deepEqual(lerAjustes(caminhos.ajustesOficiaisBak).ajustes, [editar, remover], 'só a última cópia');
  assert.deepEqual(lerAjustes(caminhos.ajustesOficiais), { ajustes: [], invalido: false, mensagem: '' });
});

test('tolera BOM (o Bloco de Notas grava)', (t) => {
  const { caminhos } = ambiente(t);
  escrever(caminhos, `﻿${JSON.stringify({ versao: 1, ajustes: [remover] })}`);
  assert.deepEqual(lerAjustes(caminhos.ajustesOficiais).ajustes, [remover]);
});

test('arquivo inválido: nenhum ajuste, mensagem clara, e o arquivo NÃO é apagado nem alterado pela leitura', (t) => {
  const { caminhos } = ambiente(t);
  const casos = {
    'JSON quebrado': '{ "versao": 1, "ajustes": [',
    vazio: '   \n',
    'não é objeto': '[1, 2]',
    'versão desconhecida': JSON.stringify({ versao: 2, ajustes: [] }),
    'sem lista': JSON.stringify({ versao: 1 }),
    'ação inválida': JSON.stringify({ versao: 1, ajustes: [{ arquivo: 'a.yml', trigger: '/a', acao: 'apagar' }] }),
    'editar sem novo': JSON.stringify({ versao: 1, ajustes: [{ arquivo: 'a.yml', trigger: '/a', acao: 'editar' }] }),
    'novo com replace e html': JSON.stringify({ versao: 1, ajustes: [{ arquivo: 'a.yml', trigger: '/a', acao: 'editar', novo: { trigger: '/a', label: 'x', replace: 'a', html: '<p>a</p>' } }] }),
    'novo sem texto': JSON.stringify({ versao: 1, ajustes: [{ arquivo: 'a.yml', trigger: '/a', acao: 'editar', novo: { trigger: '/a', label: 'x' } }] }),
    'sem arquivo': JSON.stringify({ versao: 1, ajustes: [{ trigger: '/a', acao: 'remover' }] }),
    repetido: JSON.stringify({ versao: 1, ajustes: [remover, remover] }),
  };
  for (const [nome, conteudo] of Object.entries(casos)) {
    escrever(caminhos, conteudo);
    const r = lerAjustes(caminhos.ajustesOficiais);
    assert.equal(r.invalido, true, nome);
    assert.deepEqual(r.ajustes, [], nome);
    assert.match(r.mensagem, /^O arquivo com as suas edições nos snippets oficiais está danificado, e por isso elas não estão valendo\. \(Detalhe técnico: /, nome);
    assert.equal(fs.readFileSync(caminhos.ajustesOficiais, 'utf8'), conteudo, `${nome}: arquivo intacto`);
  }
});

test('gravar recusa uma lista inválida e não toca no arquivo', async (t) => {
  const { caminhos } = ambiente(t);
  await gravarAjustes(caminhos, [editar]);
  const antes = fs.readFileSync(caminhos.ajustesOficiais, 'utf8');
  await assert.rejects(() => gravarAjustes(caminhos, [{ arquivo: 'a.yml', trigger: '/a', acao: 'editar' }]), /Ajuste inválido/);
  await assert.rejects(() => gravarAjustes(caminhos, [remover, remover]), /repetido/);
  assert.equal(fs.readFileSync(caminhos.ajustesOficiais, 'utf8'), antes);
});

test('o arquivo guarda só o que é do ajuste (sem chaves a mais)', async (t) => {
  const { caminhos } = ambiente(t);
  await gravarAjustes(caminhos, [{ ...editar, intruso: 1, novo: { ...editar.novo, outro: 2 } }]);
  assert.deepEqual(JSON.parse(fs.readFileSync(caminhos.ajustesOficiais, 'utf8')).ajustes, [editar]);
});

test('hashDosAjustes: vazio para nenhum ajuste; muda quando a lista muda', () => {
  assert.equal(hashDosAjustes([]), '');
  assert.equal(hashDosAjustes([editar]), hashDosAjustes([{ ...editar }]));
  assert.notEqual(hashDosAjustes([editar]), hashDosAjustes([editar, remover]));
  assert.notEqual(hashDosAjustes([editar]), hashDosAjustes([{ ...editar, novo: { ...editar.novo, replace: 'outro' } }]));
});
