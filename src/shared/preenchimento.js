'use strict';

// Inserir com campos (Marco 21), puro: a lista de campos que a janela pergunta e o texto final, montado com as
// respostas da pessoa. O snippet vem do validador (chave `preenchimento`, só no processo principal); a data de "hoje"
// e o texto da área de transferência vêm por parâmetro.
//
// O resultado tem de ser o mesmo que o Espanso daria ao digitar o atalho e preencher o formulário dele:
//   - o valor de um campo de formulário entra ESCAPADO num atalho html (ESPANSO-NOTAS P13), e cru num replace;
//   - o valor de uma escolha entra CRU (P14): num html, é um pedaço de html, que pode até fechar e abrir <p>;
//   - num html, a quebra de linha de um campo de várias linhas vira <br>;
//   - num html, o resultado inteiro passa por limparHtml: só a lista de formatacao.js chega ao documento.

const { formatarDataEspanso, somarSegundos } = require('./datas');
const { limparHtml } = require('./formatacao');
const { montarTextoParaCopia } = require('./textoCopia');

const PADRAO_VARIAVEL = /\{\{\s*([^{}\s]+?)\s*\}\}/g;
// Limite de um campo digitado (caracteres). Um parágrafo longo cabe com folga.
const TAMANHO_MAXIMO_CAMPO = 20000;
const MENSAGEM_RESPOSTAS = 'As respostas do formulário vieram incompletas. Feche o formulário e tente de novo.';

const escaparHtml = (texto) => String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const comLinhasUnix = (texto) => String(texto).replace(/\r\n|\r/g, '\n');

/** Precisa de formulário? (Só data e área de transferência não perguntam nada: o Inserir vai direto.) */
function precisaPreencher(snippet) {
  return Boolean(snippet && snippet.preenchimento && snippet.preenchimento.possivel && snippet.preenchimento.campos.length > 0);
}

/**
 * O que a janela recebe para montar o formulário: rótulos, tipos, valor padrão e os RÓTULOS das opções (a escolha
 * volta pela posição). Os textos das opções ficam no processo principal.
 */
function camposParaAJanela(snippet) {
  if (!snippet || !snippet.preenchimento || !snippet.preenchimento.possivel) return [];
  return snippet.preenchimento.campos.map((c) => {
    const campo = { chave: c.chave, tipo: c.tipo, rotulo: c.rotulo };
    if (c.tipo === 'escolha' || c.tipo === 'lista') campo.opcoes = c.opcoes.map((o) => o.rotulo);
    else campo.padrao = c.padrao || '';
    return campo;
  });
}

/**
 * Confere as respostas que vieram da janela: um texto para cada campo de texto e uma posição válida para cada escolha.
 * @returns {{ok: true, valores: Map<string, string>} | {ok: false, mensagem: string}}
 *   `valores`: chave do campo → o texto que entra no lugar de {{chave}} (ainda sem escape).
 */
function validarRespostas(snippet, respostas) {
  if (!snippet || !snippet.preenchimento || !snippet.preenchimento.possivel) return { ok: false, mensagem: MENSAGEM_RESPOSTAS };
  const campos = snippet.preenchimento.campos;
  if (campos.length > 0 && (respostas === null || typeof respostas !== 'object' || Array.isArray(respostas))) {
    return { ok: false, mensagem: MENSAGEM_RESPOSTAS };
  }
  const valores = new Map();
  for (const c of campos) {
    const resposta = Object.prototype.hasOwnProperty.call(respostas, c.chave) ? respostas[c.chave] : undefined;
    if (c.tipo === 'escolha' || c.tipo === 'lista') {
      if (!Number.isInteger(resposta) || resposta < 0 || resposta >= c.opcoes.length) return { ok: false, mensagem: MENSAGEM_RESPOSTAS };
      valores.set(c.chave, c.opcoes[resposta].valor);
    } else {
      if (typeof resposta !== 'string') return { ok: false, mensagem: MENSAGEM_RESPOSTAS };
      if (resposta.length > TAMANHO_MAXIMO_CAMPO) {
        return { ok: false, mensagem: `O campo "${c.rotulo}" passou do tamanho máximo (${TAMANHO_MAXIMO_CAMPO.toLocaleString('pt-BR')} caracteres).` };
      }
      valores.set(c.chave, comLinhasUnix(resposta));
    }
  }
  return { ok: true, valores };
}

/**
 * O texto final do atalho, com as respostas.
 * @param {object} snippet  do validador (formato, saida, datas, preenchimento)
 * @param {object} respostas  { chave: texto } e { chave: posição da opção }
 * @param {{agora: Date, areaDeTransferencia?: string}} contexto
 * @returns {{ok: true, texto: string, html: string|null} | {ok: false, mensagem: string}}
 */
function montarTextoPreenchido(snippet, respostas, { agora, areaDeTransferencia = '' } = {}) {
  const conferidas = validarRespostas(snippet, respostas || {});
  if (!conferidas.ok) return conferidas;
  const ehHtml = snippet.formato === 'html';
  const escolhas = new Set(snippet.preenchimento.campos.filter((c) => c.tipo === 'escolha').map((c) => c.chave));
  const datas = new Map((snippet.datas || []).map((d) => [d.nome, d]));
  const daAreaDeTransferencia = new Set(snippet.preenchimento.areaDeTransferencia);
  // Texto digitado (ou da área de transferência) num html: escapado, com as quebras de linha como <br>.
  const comoTexto = (valor) => (ehHtml ? escaparHtml(comLinhasUnix(valor)).replace(/\n/g, '<br>') : comLinhasUnix(valor));

  const montado = String(snippet.saida || '').replace(PADRAO_VARIAVEL, (trecho, citada) => {
    if (datas.has(citada)) {
      const d = datas.get(citada);
      return formatarDataEspanso(d.formato, somarSegundos(agora, d.offset));
    }
    if (daAreaDeTransferencia.has(citada)) return comoTexto(areaDeTransferencia || '');
    if (conferidas.valores.has(citada)) {
      const valor = conferidas.valores.get(citada);
      return escolhas.has(citada) ? valor : comoTexto(valor);
    }
    return trecho; // não acontece: o validador só marca como possível quando todas as citadas são conhecidas
  });

  if (!ehHtml) return { ok: true, texto: montado, html: null };
  const limpo = limparHtml(montado).html;
  return { ok: true, texto: montarTextoParaCopia({ formato: 'html', saida: limpo, datas: [] }, agora).texto, html: limpo };
}

module.exports = { TAMANHO_MAXIMO_CAMPO, MENSAGEM_RESPOSTAS, precisaPreencher, camposParaAJanela, validarRespostas, montarTextoPreenchido, escaparHtml };
