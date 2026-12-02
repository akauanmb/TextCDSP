'use strict';

// ajustes-oficiais.json (Marco 17): as edições e remoções que a pessoa fez nos snippets oficiais, SÓ neste computador.
// Fica em userData, nunca sobe para o GitHub nem para a pasta compartilhada, e nada o apaga ou sobrescreve: nem a
// aplicação dos oficiais, nem as atualizações do programa, nem a leitura de um arquivo inválido.
//
// Formato: { "versao": 1, "ajustes": [ {
//   "arquivo": "caminho/relativo.yml",          o arquivo oficial (o "nome" que o validador usa)
//   "trigger": "/original",                     o atalho que o oficial tem (não o novo)
//   "acao": "editar" | "remover",
//   "novo": { "trigger", "label", "replace" | "html" },   só em "editar"
//   "base": "<sha256>"                          impressão do match oficial no momento da edição
// } ] }
// No máximo um ajuste por (arquivo, trigger original).

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');

const VERSAO = 1;
const ehTextoNaoVazio = (v) => typeof v === 'string' && v.trim() !== '';

// Devolve o ajuste na forma canônica, ou { erro } com o motivo.
function normalizarAjuste(a, posicao) {
  const onde = `ajuste ${posicao + 1}`;
  if (a === null || typeof a !== 'object' || Array.isArray(a)) return { erro: `${onde}: precisa ser um objeto` };
  if (!ehTextoNaoVazio(a.arquivo)) return { erro: `${onde}: falta o arquivo` };
  if (!ehTextoNaoVazio(a.trigger)) return { erro: `${onde}: falta o atalho original` };
  if (a.acao !== 'editar' && a.acao !== 'remover') return { erro: `${onde}: a ação precisa ser "editar" ou "remover"` };
  if (a.base !== undefined && typeof a.base !== 'string') return { erro: `${onde}: "base" precisa ser um texto` };
  const saida = { arquivo: a.arquivo, trigger: a.trigger, acao: a.acao };
  if (a.acao === 'editar') {
    const n = a.novo;
    if (n === null || typeof n !== 'object' || Array.isArray(n)) return { erro: `${onde}: falta "novo"` };
    if (!ehTextoNaoVazio(n.trigger) || typeof n.label !== 'string') return { erro: `${onde}: "novo" precisa de atalho e nome` };
    const temReplace = typeof n.replace === 'string';
    const temHtml = typeof n.html === 'string';
    if (temReplace === temHtml) return { erro: `${onde}: "novo" precisa ter exatamente um de "replace" e "html"` };
    saida.novo = { trigger: n.trigger, label: n.label, ...(temHtml ? { html: n.html } : { replace: n.replace }) };
  }
  if (typeof a.base === 'string' && a.base !== '') saida.base = a.base;
  return { ajuste: saida };
}

/**
 * Lê o arquivo. Ausente = nenhum ajuste. Inválido = nenhum ajuste E `invalido: true` com a mensagem; o arquivo nunca
 * é apagado nem alterado por uma leitura. Síncrono: é pequeno e a aplicação dos oficiais o consulta a cada ciclo.
 * @returns {{ajustes: object[], invalido: boolean, mensagem: string}}
 */
function lerAjustes(arquivo) {
  let texto;
  try {
    texto = fs.readFileSync(arquivo, 'utf8');
  } catch (erro) {
    if (erro.code === 'ENOENT') return { ajustes: [], invalido: false, mensagem: '' };
    return { ajustes: [], invalido: true, mensagem: `Não foi possível abrir o arquivo com as suas edições nos snippets oficiais, e por isso elas não estão valendo. Feche e abra o TextCDSP; se continuar, avise o responsável pelo TextCDSP. (Detalhe técnico: ${erro.code || erro.message}.)` };
  }
  const invalido = (mensagem) => ({ ajustes: [], invalido: true, mensagem: `O arquivo com as suas edições nos snippets oficiais está danificado, e por isso elas não estão valendo. (Detalhe técnico: ${mensagem}.)` });
  if (texto.replace(/^\uFEFF/, '').trim() === '') return invalido('está vazio');
  let dados;
  try {
    dados = JSON.parse(texto.replace(/^\uFEFF/, ''));
  } catch (erro) {
    return invalido(`não é um JSON válido (${erro.message})`);
  }
  if (dados === null || typeof dados !== 'object' || Array.isArray(dados)) return invalido('o conteúdo precisa ser um objeto');
  if (dados.versao !== VERSAO) return invalido(`versão ${JSON.stringify(dados.versao)} desconhecida (esperada ${VERSAO}); atualize o TextCDSP`);
  if (!Array.isArray(dados.ajustes)) return invalido('falta a lista "ajustes"');
  const ajustes = [];
  const vistos = new Set();
  for (let k = 0; k < dados.ajustes.length; k += 1) {
    const r = normalizarAjuste(dados.ajustes[k], k);
    if (r.erro) return invalido(r.erro);
    const chave = `${r.ajuste.arquivo}\0${r.ajuste.trigger}`;
    if (vistos.has(chave)) return invalido(`${r.ajuste.arquivo}: o atalho ${r.ajuste.trigger} aparece mais de uma vez`);
    vistos.add(chave);
    ajustes.push(r.ajuste);
  }
  return { ajustes, invalido: false, mensagem: '' };
}

/**
 * Grava de forma atômica (arquivo temporário e renomear) e guarda a versão anterior em .bak (só a última).
 * Confere a lista antes de gravar: nunca grava um arquivo que ela mesma recusaria ao ler.
 */
async function gravarAjustes(caminhos, ajustes) {
  const lista = [];
  const vistos = new Set();
  for (let k = 0; k < ajustes.length; k += 1) {
    const r = normalizarAjuste(ajustes[k], k);
    if (r.erro) throw new Error(`Ajuste inválido: ${r.erro}`);
    const chave = `${r.ajuste.arquivo}\0${r.ajuste.trigger}`;
    if (vistos.has(chave)) throw new Error(`Ajuste repetido: ${r.ajuste.arquivo} ${r.ajuste.trigger}`);
    vistos.add(chave);
    lista.push(r.ajuste);
  }
  const arquivo = caminhos.ajustesOficiais;
  await fsp.mkdir(path.dirname(arquivo), { recursive: true });
  try {
    await fsp.copyFile(arquivo, caminhos.ajustesOficiaisBak);
  } catch (erro) {
    if (erro.code !== 'ENOENT') throw erro;
  }
  const temporario = `${arquivo}.tmp`;
  try {
    await fsp.writeFile(temporario, `${JSON.stringify({ versao: VERSAO, ajustes: lista }, null, 2)}\n`, 'utf8');
    await fsp.rename(temporario, arquivo);
  } catch (erro) {
    await fsp.rm(temporario, { force: true }).catch(() => {});
    throw erro;
  }
}

/** Impressão da lista de ajustes: entra no hash da aplicação dos oficiais (um ajuste novo precisa ser aplicado). "" se não há. */
function hashDosAjustes(ajustes) {
  if (!ajustes || ajustes.length === 0) return '';
  return crypto.createHash('sha256').update(JSON.stringify(ajustes)).digest('hex');
}

module.exports = { VERSAO, lerAjustes, gravarAjustes, hashDosAjustes, normalizarAjuste };
