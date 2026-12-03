'use strict';

// Ordem manual da Biblioteca (Marco 22), sem disco nem Electron: o formato do ordem.json e as operações sobre ele.
//
// A ordem é SÓ DESTE COMPUTADOR: fica em userData, nunca vai para os arquivos do Espanso (a ordem não muda os atalhos),
// para o GitHub ou para outras pessoas, e as atualizações nunca a apagam.
//
// Formato: { versao: 1, ordem: { "<chave da pasta>": ["<chave do filho>", ...] } }
//   pasta da raiz   ":raiz" (CHAVE_RAIZ, de src/shared/arvore.js)
//   pasta/arquivo   "pasta:Medicamentos/Recursos", "arquivo:Medicamentos/Recursos/agravo", "pasta::pessoal"
//   atalho          "snippet:<arquivo>::<atalho original>" (a mesma chave dos favoritos: não muda se a pessoa trocar o
//                   atalho de um oficial)
// A ordem da pasta Favoritos não fica aqui: é a ordem do favoritos.json.
// Quem aplica a ordem é a árvore (aplicarOrdem, em src/shared/arvore.js): os itens guardados primeiro, na ordem
// guardada; os que não estão na lista (um atalho novo de uma atualização) no fim, em ordem alfabética. Uma chave que
// não existe mais fica guardada e volta a valer se o item voltar.

const VERSAO = 1;
// Limites de segurança contra um arquivo editado à mão ou um pedido estranho da página.
const MAXIMO_DE_FILHOS = 5000;
const TAMANHO_MAXIMO_DA_CHAVE = 1000;

const ehChave = (v) => typeof v === 'string' && v !== '' && v.length <= TAMANHO_MAXIMO_DA_CHAVE;

/**
 * Lê o conteúdo do ordem.json. Vazio ou ausente ('' ou null) = ordem alfabética em tudo.
 * @returns {{ordem: Object<string, string[]>, invalido: boolean, mensagem: string}}
 */
function lerOrdem(texto) {
  if (texto === null || texto === undefined || String(texto).replace(/^﻿/, '').trim() === '') return { ordem: {}, invalido: false, mensagem: '' };
  const invalido = (motivo) => ({ ordem: {}, invalido: true, mensagem: `O arquivo com a ordem da Biblioteca está danificado e foi ignorado (${motivo}). Ele não foi apagado.` });
  let dados;
  try {
    dados = JSON.parse(String(texto).replace(/^﻿/, ''));
  } catch {
    return invalido('não é um JSON válido');
  }
  if (dados === null || typeof dados !== 'object' || Array.isArray(dados)) return invalido('o conteúdo precisa ser um objeto');
  if (dados.versao !== VERSAO) return invalido(`versão ${JSON.stringify(dados.versao)} desconhecida`);
  if (dados.ordem === null || typeof dados.ordem !== 'object' || Array.isArray(dados.ordem)) return invalido('falta o bloco "ordem"');
  const ordem = {};
  for (const [pai, filhos] of Object.entries(dados.ordem)) {
    if (!ehChave(pai) || !Array.isArray(filhos) || filhos.length > MAXIMO_DE_FILHOS || !filhos.every(ehChave)) return invalido('uma pasta com a lista no formato errado');
    ordem[pai] = [...new Set(filhos)];
  }
  return { ordem, invalido: false, mensagem: '' };
}

/** O texto do ordem.json. */
function serializarOrdem(ordem) {
  return `${JSON.stringify({ versao: VERSAO, ordem }, null, 2)}\n`;
}

/**
 * Os filhos que a página mandou são exatamente os de agora (os mesmos, sem repetição e sem nenhum a mais)?
 * @param {string[]} atuais   as chaves dos filhos da pasta, como estão agora
 * @param {unknown} novos     o que veio da página
 */
function mesmosFilhos(atuais, novos) {
  if (!Array.isArray(novos) || novos.length !== atuais.length || !novos.every(ehChave)) return false;
  const conjunto = new Set(novos);
  return conjunto.size === novos.length && atuais.every((c) => conjunto.has(c));
}

/** A ordem nova de uma pasta (devolve um objeto novo; não altera o recebido). */
function definirOrdemDaPasta(ordem, pai, filhos) {
  return { ...ordem, [pai]: [...filhos] };
}

/** Um atalho pessoal renomeado: ele continua no mesmo lugar da ordem. */
function renomearNaOrdem(ordem, de, para) {
  const nova = {};
  for (const [pai, filhos] of Object.entries(ordem)) nova[pai] = filhos.map((c) => (c === de ? para : c));
  return nova;
}

module.exports = { VERSAO, MAXIMO_DE_FILHOS, lerOrdem, serializarOrdem, mesmosFilhos, definirOrdemDaPasta, renomearNaOrdem };
