'use strict';

// Recupera nos snippets oficiais o recuo (tabulação no começo do parágrafo) da exportação do Text Blaze em JSON.
// A importação pelo .docx perdeu esses recuos (docs/PENDENCIAS.md; no Google Docs a tabulação dá o recuo de um Tab:
// docs/ESPANSO-NOTAS.md, P19).
// Uso:  node scripts/aplicar-recuos-textblaze.js "<Text Blaze Export.json>" [pasta] [--renomear mapa.json] [--gravar]
//       Sem --gravar, só mostra o que faria. Com --gravar, copia a pasta antes (snippets-oficiais-copia-<data>, fora do
//       git) e só grava se o conjunto inteiro continuar sem erro no validador.
//
// Como funciona: no campo `text` de cada snippet da exportação, cada linha que começa por tabulação é um parágrafo com
// recuo. O começo dessa linha (até o primeiro comando do Text Blaze, "{...}") é procurado no snippet oficial de mesmo
// atalho, no html e nos valores das opções; onde ele está no COMEÇO de um parágrafo (antes dele só há tags), entra
// &#9; (uma por tabulação) logo antes do texto. Nada mais muda. Snippets de texto simples (replace:) ficam de fora:
// em texto simples a tabulação não dá recuo no Google Docs (P19, caso ;re).

const fs = require('node:fs');
const path = require('node:path');
const { parseDocument } = require('yaml');
const { validarBiblioteca } = require('../src/shared/validador');
const { lerFonte } = require('../src/main/aplicacaoOficiais');
const F = require('../src/shared/formatacao');
const { normalizarAtalho } = require('./converter-textblaze');
const { camposDoMatch, OPCOES_YAML } = require('./aplicar-links-textblaze');

const TAMANHO_DO_COMECO = 60; // caracteres do começo do parágrafo usados na busca
const COMECO_MINIMO = 6; // começo curto demais (ex.: "a)") seria ambíguo: fica de fora
const TAB = '&#9;';

/**
 * Os parágrafos com recuo de cada snippet da exportação: Map atalho -> [{ tabs, comeco }], na ordem do texto.
 * `curtos`: parágrafos com recuo cujo começo é curto demais para achar com segurança.
 */
function recuosDaExportacao(exportacao, { renomear = {} } = {}) {
  const porAtalho = new Map();
  const curtos = [];
  for (const pasta of (exportacao && exportacao.folders) || []) {
    for (const s of pasta.snippets || []) {
      const original = String(s.shortcut || '');
      const renomeado = Object.prototype.hasOwnProperty.call(renomear, original) ? renomear[original] : original;
      const { trigger } = normalizarAtalho(renomeado);
      for (const linha of String(s.text || '').split('\n')) {
        const m = /^(\t+)(.*)$/.exec(linha);
        if (!m) continue;
        // "\t* item", "\t- item", "\t1. item": é assim que a exportação escreve um item de LISTA (no html, <li>), não
        // um parágrafo com recuo.
        if (/^\s*(?:[*\-•◦▪]|\d+[.)]|[a-z][.)])\s/i.test(m[2])) continue;
        const comeco = m[2].split('{')[0].replace(/\s+/g, ' ').trim().slice(0, TAMANHO_DO_COMECO).trim();
        if (comeco.length < COMECO_MINIMO) {
          curtos.push({ trigger, comeco: m[2].slice(0, 30) });
          continue;
        }
        if (!porAtalho.has(trigger)) porAtalho.set(trigger, []);
        porAtalho.get(trigger).push({ tabs: m[1].length, comeco });
      }
    }
  }
  return { porAtalho, curtos };
}

const escaparRegex = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TAGS_DE_TEXTO = /<\/?(?:span|b|i|u|s|a)\b[^>]*>$/i;
const INICIO_DE_PARAGRAFO = /(?:<p\b[^>]*>|<br\s*\/?>|<li\b[^>]*>|<\/p>|<\/li>)$/i;

/** O que vem antes de `i` em `fragmento`, sem as tags de texto (span, b, i...) que abrem logo antes. */
function antesSemTagsDeTexto(fragmento, i) {
  let antes = fragmento.slice(0, i);
  let m;
  while ((m = TAGS_DE_TEXTO.exec(antes)) !== null) antes = antes.slice(0, m.index);
  return antes;
}

/**
 * O texto visível de um pedaço de html (sem tags, com os nomes de caractere trocados e os espaços juntados num só),
 * com a posição no html de cada caractere: assim o começo de um parágrafo é achado mesmo com tags no meio dele
 * (uma palavra em vermelho, por exemplo).
 * @returns {{texto: string, posicoes: number[]}}
 */
function textoVisivel(fragmento) {
  let texto = '';
  const posicoes = [];
  const n = fragmento.length;
  let i = 0;
  const por = (c, onde) => {
    const espaco = /\s/.test(c);
    if (espaco && (texto === '' || texto.endsWith(' '))) return;
    texto += espaco ? ' ' : c;
    posicoes.push(onde);
  };
  while (i < n) {
    const c = fragmento[i];
    if (c === '<') {
      const fim = fragmento.indexOf('>', i);
      if (fim === -1) break;
      i = fim + 1;
      continue;
    }
    if (c === '&') {
      const m = /^&(?:#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]*);/.exec(fragmento.slice(i, i + 12));
      if (m) {
        for (const d of F.decodificarEntidades(m[0])) por(d, i);
        i += m[0].length;
        continue;
      }
    }
    por(c, i);
    i += 1;
  }
  return { texto, posicoes };
}

/**
 * Põe `tabs` tabulações (&#9;) logo antes da primeira ocorrência de `comeco` que esteja no começo de um parágrafo, a
 * partir da posição `desde` do html. Se a ocorrência já tem a tabulação, devolve { jaTinha: true }.
 * @returns {{fragmento: string, fim: number, jaTinha?: boolean}|null}
 */
function recuarParagrafo(fragmento, comeco, tabs, desde = 0) {
  const alvo = comeco.replace(/\s+/g, ' ').trim();
  if (alvo === '') return null;
  const { texto, posicoes } = textoVisivel(fragmento);
  let t = texto.indexOf(alvo);
  while (t !== -1) {
    const i = posicoes[t];
    if (i >= desde) {
      const antesDireto = fragmento.slice(0, i);
      const fimDoAlvo = (posicoes[t + alvo.length - 1] || i) + 1;
      if (antesDireto.endsWith(TAB)) return { fragmento, fim: fimDoAlvo, jaTinha: true };
      const antes = antesSemTagsDeTexto(fragmento, i);
      if (antes === '' || INICIO_DE_PARAGRAFO.test(antes)) {
        const insercao = TAB.repeat(tabs);
        return { fragmento: `${antesDireto}${insercao}${fragmento.slice(i)}`, fim: fimDoAlvo + insercao.length };
      }
    }
    t = texto.indexOf(alvo, t + 1);
  }
  return null;
}

/**
 * Aplica os recuos nos documentos YAML (parseDocument), em memória.
 * @returns {{aplicados: number, jaTinham: number, naoAchados: object[], textoSimples: string[], semSnippet: string[], alterados: Set<string>, porSnippet: Map<string, number>}}
 */
function aplicarRecuos(arquivos, porAtalho) {
  let aplicados = 0;
  let jaTinham = 0;
  const naoAchados = [];
  const textoSimples = [];
  const alterados = new Set();
  const achados = new Set();
  const porSnippet = new Map();
  for (const { nome, documento } of arquivos) {
    const matches = documento.get('matches');
    for (const item of (matches && matches.items) || []) {
      const trigger = item.get('trigger');
      const recuos = porAtalho.get(trigger);
      if (!recuos) continue;
      achados.add(trigger);
      if (!item.get('html')) {
        textoSimples.push(trigger);
        continue;
      }
      const campos = camposDoMatch(item);
      const cursores = campos.map(() => 0);
      for (const recuo of recuos) {
        let feito = false;
        for (let k = 0; k < campos.length && !feito; k += 1) {
          const r = recuarParagrafo(campos[k].no.value, recuo.comeco, recuo.tabs, cursores[k]);
          if (!r) continue;
          cursores[k] = r.fim;
          feito = true;
          if (r.jaTinha) {
            jaTinham += 1;
          } else {
            campos[k].no.value = r.fragmento;
            alterados.add(nome);
            aplicados += 1;
            porSnippet.set(trigger, (porSnippet.get(trigger) || 0) + 1);
          }
        }
        if (!feito) naoAchados.push({ arquivo: nome, trigger, comeco: recuo.comeco });
      }
    }
  }
  const semSnippet = [...porAtalho.keys()].filter((t) => !achados.has(t));
  return { aplicados, jaTinham, naoAchados, textoSimples, semSnippet, alterados, porSnippet };
}

function dataParaPasta(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
}

async function principal() {
  const argumentos = process.argv.slice(2);
  const gravar = argumentos.includes('--gravar');
  const posRenomear = argumentos.indexOf('--renomear');
  const arquivoRenomear = posRenomear >= 0 ? argumentos[posRenomear + 1] : null;
  const livres = argumentos.filter((a, k) => a !== '--gravar' && a !== '--renomear' && !(posRenomear >= 0 && k === posRenomear + 1));
  const [entrada, pastaArg] = livres;
  if (!entrada) {
    console.error('Uso: node scripts/aplicar-recuos-textblaze.js "<Text Blaze Export.json>" [pasta] [--renomear mapa.json] [--gravar]');
    process.exit(2);
  }
  const pasta = pastaArg || 'snippets-oficiais';
  const renomear = arquivoRenomear ? JSON.parse(fs.readFileSync(arquivoRenomear, 'utf8').replace(/^﻿/, '')) : {};
  const exportacao = JSON.parse(fs.readFileSync(entrada, 'utf8').replace(/^﻿/, ''));

  const { porAtalho, curtos } = recuosDaExportacao(exportacao, { renomear });
  const nomes = fs.readdirSync(pasta).filter((n) => /\.yml$/i.test(n) && !n.startsWith('_'));
  const arquivos = nomes.map((nome) => ({ nome, documento: parseDocument(fs.readFileSync(path.join(pasta, nome), 'utf8')) }));
  const r = aplicarRecuos(arquivos, porAtalho);

  const total = [...porAtalho.values()].reduce((n, l) => n + l.length, 0);
  console.log(`${total} parágrafo(s) com recuo na exportação, em ${porAtalho.size} snippet(s).`);
  for (const [trigger, n] of r.porSnippet) console.log(`  OK  ${trigger}: ${n} recuo(s)`);
  if (r.jaTinham) console.log(`  JÁ TINHAM  ${r.jaTinham} parágrafo(s)`);
  for (const a of r.naoAchados) console.log(`  NÃO ACHADO  ${a.trigger}: "${a.comeco.slice(0, 50)}"`);
  for (const t of r.textoSimples) console.log(`  TEXTO SIMPLES  ${t}: fica sem recuo (em texto simples a tabulação não dá recuo, P19)`);
  console.log(`  SEM SNIPPET  ${r.semSnippet.length} atalho(s) da exportação não existem em ${pasta}${r.semSnippet.length ? ` (${r.semSnippet.slice(0, 6).join(', ')}${r.semSnippet.length > 6 ? '...' : ''})` : ''}`);
  if (curtos.length) console.log(`  DE FORA  ${curtos.length} parágrafo(s) com começo curto demais para achar com segurança`);

  const novos = new Map(arquivos.map(({ nome, documento }) => [nome, documento.toString(OPCOES_YAML)]));
  const atuais = await lerFonte(pasta);
  const conjunto = atuais.map((a) => (novos.has(a.nome) ? { nome: a.nome, conteudo: novos.get(a.nome) } : a));
  const antes = validarBiblioteca(atuais);
  const depois = validarBiblioteca(conjunto);
  console.log(`Validador: antes ${antes.snippets.length} snippets e ${antes.erros.length} erro(s); depois ${depois.snippets.length} snippets e ${depois.erros.length} erro(s).`);
  if (depois.erros.length > 0 || depois.snippets.length !== antes.snippets.length) {
    for (const e of depois.erros.slice(0, 10)) console.log(`  ERRO ${e.arquivo}:${e.linha || ''} [${e.regra}] ${e.mensagem}`);
    console.error('Nada foi gravado: o resultado teria erro ou mudaria o número de snippets.');
    process.exit(1);
  }
  if (!gravar) {
    console.log(`\nNada foi gravado (${r.alterados.size} arquivo(s) mudariam, ${r.aplicados} recuo(s)). Para gravar, rode de novo com --gravar.`);
    return;
  }
  if (r.alterados.size === 0) {
    console.log('\nNenhum arquivo precisa mudar.');
    return;
  }
  const copia = `${path.resolve(pasta)}-copia-${dataParaPasta()}`;
  fs.cpSync(pasta, copia, { recursive: true });
  for (const nome of r.alterados) fs.writeFileSync(path.join(pasta, nome), novos.get(nome), 'utf8');
  console.log(`\nGravado: ${r.alterados.size} arquivo(s), ${r.aplicados} recuo(s). Cópia de antes em ${copia}`);
}

module.exports = { recuosDaExportacao, recuarParagrafo, aplicarRecuos };

if (require.main === module) {
  principal().catch((erro) => {
    console.error(`Falha: ${erro.stack || erro}`);
    process.exit(2);
  });
}
