'use strict';

// Favoritos de snippets e pastas, sem disco nem Electron.
//
// Um favorito é um ATALHO VISUAL para o mesmo snippet, nunca uma cópia: nada disto vai para os arquivos do Espanso
// (uma cópia criaria um segundo snippet com o mesmo atalho, e o validador recusaria o conjunto).
//
// Cada favorito é guardado pela CHAVE do snippet, que não muda quando a lista muda:
//   { arquivo, trigger }  arquivo = "Aline.yml" (oficial) ou "pessoal.yml"; trigger = o atalho ORIGINAL do oficial
//                          (o do oficial, mesmo que a pessoa o tenha trocado pela Biblioteca) ou o atalho do pessoal.
// A ordem da lista é a ordem em que foram favoritados. Um favorito cujo snippet não existe mais fica guardado, sem
// aparecer, e volta se o snippet voltar (como os ajustes órfãos do Marco 17).

const VERSAO = 2;
// v1 é lida sem alteração de ordem/identidade. Na primeira gravação, v2 acrescenta referências
// {tipo:'pasta', chave:'pasta:...'|'arquivo:...'}; referências ausentes continuam guardadas.

/** A chave de um snippet da Biblioteca ({ origem, arquivo, trigger, triggerOriginal }). */
function chaveDoSnippet(snippet) {
  const trigger = snippet.origem === 'pessoal' ? snippet.trigger : snippet.triggerOriginal || snippet.trigger;
  return { arquivo: snippet.arquivo, trigger };
}

const mesmaChave = (a, b) => a.tipo === 'pasta' || b.tipo === 'pasta'
  ? a.tipo === b.tipo && a.chave === b.chave : a.arquivo === b.arquivo && a.trigger === b.trigger;
const ehTexto = (v) => typeof v === 'string' && v !== '';
const copiarChave = f => f.tipo === 'pasta' ? { tipo: 'pasta', chave: f.chave } : { arquivo: f.arquivo, trigger: f.trigger };
const chaveDePastaValida = chave => typeof chave === 'string' && /^(pasta|arquivo):/.test(chave)
  && chave !== 'pasta::favoritos' && chave.slice(chave.indexOf(':') + 1).split('/').every(p => p && p !== '.' && p !== '..' && !p.includes('\\'));

/**
 * Lê o conteúdo do favoritos.json. Vazio ou ausente ('' ou null) = nenhum favorito.
 * @returns {{favoritos: {arquivo: string, trigger: string}[], invalido: boolean, mensagem: string}}
 */
function lerFavoritos(texto) {
  if (texto === null || texto === undefined || String(texto).replace(/^﻿/, '').trim() === '') return { favoritos: [], invalido: false, mensagem: '' };
  const invalido = (motivo) => ({ favoritos: [], invalido: true, mensagem: `O arquivo de favoritos está danificado e foi ignorado (${motivo}). Ele não foi apagado.` });
  let dados;
  try {
    dados = JSON.parse(String(texto).replace(/^﻿/, ''));
  } catch {
    return invalido('não é um JSON válido');
  }
  if (dados === null || typeof dados !== 'object' || Array.isArray(dados)) return invalido('o conteúdo precisa ser um objeto');
  if (![1, VERSAO].includes(dados.versao)) return invalido(`versão ${JSON.stringify(dados.versao)} desconhecida`);
  if (!Array.isArray(dados.favoritos)) return invalido('falta a lista "favoritos"');
  const favoritos = [];
  for (const f of dados.favoritos) {
    if (!f || typeof f !== 'object' || (f.tipo === 'pasta'
      ? dados.versao < 2 || !chaveDePastaValida(f.chave)
      : f.tipo !== undefined || !ehTexto(f.arquivo) || !ehTexto(f.trigger))) return invalido('um favorito sem arquivo, atalho ou pasta válida');
    // Repetido: fica o primeiro (a ordem é a de quando foi favoritado).
    if (!favoritos.some((x) => mesmaChave(x, f))) favoritos.push(copiarChave(f));
  }
  return { favoritos, invalido: false, mensagem: '' };
}

/** O texto do favoritos.json. */
function serializarFavoritos(favoritos) {
  return `${JSON.stringify({ versao: VERSAO, favoritos: favoritos.map(copiarChave) }, null, 2)}\n`;
}

/** Favorita (no fim da lista) ou desfavorita. Devolve { favoritos, favorito } (favorito = como ficou). */
function alternarFavorito(favoritos, chave) {
  if (favoritos.some((f) => mesmaChave(f, chave))) return { favoritos: favoritos.filter((f) => !mesmaChave(f, chave)), favorito: false };
  return { favoritos: [...favoritos, copiarChave(chave)], favorito: true };
}

/** Um atalho pessoal foi renomeado: o favorito vai junto, no mesmo lugar da ordem. */
function renomearFavorito(favoritos, arquivo, de, para) {
  return favoritos.map((f) => (f.arquivo === arquivo && f.trigger === de ? { arquivo, trigger: para } : f));
}

/** Tira um favorito (por exemplo, o atalho pessoal foi excluído). */
const removerFavorito = (favoritos, chave) => favoritos.filter((f) => !mesmaChave(f, chave));

/**
 * Os ids dos snippets favoritos, na ordem em que foram favoritados. Os que não existem mais ficam de fora (e
 * continuam guardados no arquivo).
 * @param {{arquivo: string, trigger: string}[]} favoritos
 * @param {object[]} snippets  os da Biblioteca ({ id, origem, arquivo, trigger, triggerOriginal })
 */
function idsDosFavoritos(favoritos, snippets) {
  const ids = [];
  for (const f of favoritos) {
    if (f.tipo === 'pasta') { ids.push(copiarChave(f)); continue; }
    const s = snippets.find((x) => mesmaChave(chaveDoSnippet(x), f));
    if (s && !ids.includes(s.id)) ids.push(s.id);
  }
  return ids;
}

module.exports = { VERSAO, chaveDoSnippet, mesmaChave, lerFavoritos, serializarFavoritos, alternarFavorito, renomearFavorito, removerFavorito, idsDosFavoritos };
