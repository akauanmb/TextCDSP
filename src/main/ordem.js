'use strict';

// Ordem manual da Biblioteca (Marco 22): leitura e gravação do ordem.json (userData). Só neste computador: nunca vai
// para o Espanso, para o GitHub nem para outras pessoas, e as atualizações nunca o apagam. A lógica está em
// src/shared/ordem.js (formato) e src/shared/arvore.js (aplicar a ordem).
//
// Arquivo ausente = ordem alfabética. Arquivo danificado = ordem alfabética, e ele NUNCA é apagado nem sobrescrito por
// uma leitura; enquanto estiver danificado, arrastar não grava nada (a pessoa não perde a ordem antiga sem saber).

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { lerOrdem, serializarOrdem } = require('../shared/ordem');

/** @returns {{ordem: Object<string, string[]>, invalido: boolean, mensagem: string}} */
function lerOrdemDoArquivo(caminhos) {
  if (!caminhos.ordem) return { ordem: {}, invalido: false, mensagem: '' };
  let texto;
  try {
    texto = fs.readFileSync(caminhos.ordem, 'utf8');
  } catch (erro) {
    if (erro.code === 'ENOENT') return { ordem: {}, invalido: false, mensagem: '' };
    return { ordem: {}, invalido: true, mensagem: `Não foi possível abrir o arquivo com a ordem da Biblioteca (${erro.code || erro.message}).` };
  }
  return lerOrdem(texto);
}

/** Grava de forma atômica (arquivo temporário e renomear) e guarda a versão anterior em .bak. */
async function gravarOrdem(caminhos, ordem) {
  const arquivo = caminhos.ordem;
  await fsp.mkdir(path.dirname(arquivo), { recursive: true });
  try {
    await fsp.copyFile(arquivo, caminhos.ordemBak);
  } catch (erro) {
    if (erro.code !== 'ENOENT') throw erro;
  }
  const temporario = `${arquivo}.tmp`;
  try {
    await fsp.writeFile(temporario, serializarOrdem(ordem), 'utf8');
    await fsp.rename(temporario, arquivo);
  } catch (erro) {
    await fsp.rm(temporario, { force: true }).catch(() => {});
    throw erro;
  }
}

// Uma alteração por vez: duas seguidas não podem ler a mesma ordem e se sobrescrever.
let fila = Promise.resolve();
function emFila(tarefa) {
  const execucao = fila.then(tarefa, tarefa);
  fila = execucao.catch(() => {});
  return execucao;
}

/**
 * Lê, altera e grava a ordem, numa operação só. `alterar(ordem)` devolve a ordem nova (ou a mesma, para não gravar).
 * @returns {Promise<{ok: true, ordem: object} | {ok: false, mensagem: string}>}
 */
function alterarOrdem(caminhos, alterar) {
  return emFila(async () => {
    const lido = lerOrdemDoArquivo(caminhos);
    if (lido.invalido) return { ok: false, mensagem: lido.mensagem };
    const nova = alterar(lido.ordem);
    if (nova !== lido.ordem) await gravarOrdem(caminhos, nova);
    return { ok: true, ordem: nova };
  });
}

module.exports = { lerOrdemDoArquivo, gravarOrdem, alterarOrdem };
