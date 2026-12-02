'use strict';

// Favoritos (Marco 19): leitura e gravação do favoritos.json (userData). Só neste computador: nunca vai para o
// Espanso, para o GitHub nem para outras pessoas, e as atualizações nunca o apagam. A lógica da lista está em
// src/shared/favoritos.js.
//
// Arquivo ausente = nenhum favorito. Arquivo danificado = nenhum favorito, e ele NUNCA é apagado nem sobrescrito por
// uma leitura; enquanto estiver danificado, favoritar não grava nada (a pessoa não perde a lista antiga sem saber).

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { lerFavoritos, serializarFavoritos } = require('../shared/favoritos');

/** @returns {{favoritos: object[], invalido: boolean, mensagem: string}} */
function lerFavoritosDoArquivo(caminhos) {
  let texto;
  try {
    texto = fs.readFileSync(caminhos.favoritos, 'utf8');
  } catch (erro) {
    if (erro.code === 'ENOENT') return { favoritos: [], invalido: false, mensagem: '' };
    return { favoritos: [], invalido: true, mensagem: `Não foi possível abrir o arquivo de favoritos (${erro.code || erro.message}).` };
  }
  return lerFavoritos(texto);
}

/** Grava de forma atômica (arquivo temporário e renomear) e guarda a versão anterior em .bak. */
async function gravarFavoritos(caminhos, favoritos) {
  const arquivo = caminhos.favoritos;
  await fsp.mkdir(path.dirname(arquivo), { recursive: true });
  try {
    await fsp.copyFile(arquivo, caminhos.favoritosBak);
  } catch (erro) {
    if (erro.code !== 'ENOENT') throw erro;
  }
  const temporario = `${arquivo}.tmp`;
  try {
    await fsp.writeFile(temporario, serializarFavoritos(favoritos), 'utf8');
    await fsp.rename(temporario, arquivo);
  } catch (erro) {
    await fsp.rm(temporario, { force: true }).catch(() => {});
    throw erro;
  }
}

// Uma alteração por vez: duas seguidas não podem ler a mesma lista e se sobrescrever.
let fila = Promise.resolve();
function emFila(tarefa) {
  const execucao = fila.then(tarefa, tarefa);
  fila = execucao.catch(() => {});
  return execucao;
}

/**
 * Lê, altera e grava a lista, numa operação só. `alterar(favoritos)` devolve a lista nova (ou a mesma, para não gravar).
 * @returns {Promise<{ok: true, favoritos: object[]} | {ok: false, mensagem: string}>}
 */
function alterarFavoritos(caminhos, alterar) {
  return emFila(async () => {
    const lido = lerFavoritosDoArquivo(caminhos);
    if (lido.invalido) return { ok: false, mensagem: lido.mensagem };
    const nova = alterar(lido.favoritos);
    if (nova !== lido.favoritos) await gravarFavoritos(caminhos, nova);
    return { ok: true, favoritos: nova };
  });
}

module.exports = { lerFavoritosDoArquivo, gravarFavoritos, alterarFavoritos };
