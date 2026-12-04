'use strict';

// Marco 24: põe nos snippets oficiais os links da exportação do Text Blaze em JSON (o .docx não traz os links do
// jeito que o extrator lia antes; a exportação em JSON traz cada link como <a href> no campo html de cada snippet).
// Uso:  node scripts/aplicar-links-textblaze.js "<Text Blaze Export.json>" [pasta] [--renomear mapa.json] [--gravar]
//       pasta padrão: snippets-oficiais. --renomear: o mesmo mapa usado no converter-textblaze.js.
//       Sem --gravar, só mostra o que faria. Com --gravar, copia a pasta antes (snippets-oficiais-copia-<data>, fora do
//       git) e só grava se o conjunto inteiro continuar sem erro no validador.
//
// Como funciona: para cada link da exportação (texto e endereço), procura o MESMO texto no snippet oficial de mesmo
// atalho, no html e nos valores das opções (vars do tipo choice, que guardam pedaços de html), e envolve só esse
// trecho com <a href="...">. Nada mais no arquivo muda. Um link cujo texto não aparece inteiro num trecho de texto
// (cortado por uma tag, por exemplo metade em negrito), com endereço recusado (normalizarEndereco) ou sem texto
// (âncora vazia) fica de fora e aparece no relatório.

const fs = require('node:fs');
const path = require('node:path');
const { parseDocument } = require('yaml');
const { validarBiblioteca } = require('../src/shared/validador');
const { lerFonte } = require('../src/main/aplicacaoOficiais');
const F = require('../src/shared/formatacao');
const { normalizarAtalho } = require('./converter-textblaze');

const OPCOES_YAML = { lineWidth: 0, doubleQuotedAsJSON: true }; // as mesmas do converter-textblaze.js

/**
 * Os links de cada snippet da exportação: Map atalho (normalizado, já renomeado) -> [{ texto, href }], na ordem em que
 * aparecem. `problemas`: links que ficaram de fora (sem texto, endereço recusado).
 */
function linksDaExportacao(exportacao, { renomear = {} } = {}) {
  const porAtalho = new Map();
  const problemas = [];
  for (const pasta of (exportacao && exportacao.folders) || []) {
    for (const s of pasta.snippets || []) {
      if (typeof s.html !== 'string' || !/<a\b/i.test(s.html)) continue;
      const original = String(s.shortcut || '');
      const renomeado = Object.prototype.hasOwnProperty.call(renomear, original) ? renomear[original] : original;
      const { trigger } = normalizarAtalho(renomeado);
      for (const m of s.html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
        const bruto = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[1]);
        const href = bruto ? F.normalizarEndereco(F.decodificarEntidades(bruto[1] !== undefined ? bruto[1] : bruto[2])) : null;
        const texto = F.htmlParaTexto(m[2]).replace(/\s+/g, ' ').trim();
        if (texto === '') {
          problemas.push({ trigger, motivo: 'link sem texto (âncora vazia na exportação)', href: href || '' });
        } else if (!href) {
          problemas.push({ trigger, motivo: 'endereço que o TextCDSP não aceita', texto });
        } else {
          if (!porAtalho.has(trigger)) porAtalho.set(trigger, []);
          porAtalho.get(trigger).push({ texto, href });
        }
      }
    }
  }
  return { porAtalho, problemas };
}

const escaparRegex = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Envolve com <a href> a primeira ocorrência de `texto` em `fragmento` (um pedaço de html, que pode estar
 * desequilibrado) a partir de `desde`, desde que ela seja texto contínuo (fora de tag) e não esteja já num link.
 * Espaços do texto casam com espaço, quebra ou &nbsp;.
 * @returns {{fragmento: string, fim: number}|null}  fim: a posição logo depois do </a> inserido
 */
function envolverLink(fragmento, texto, href, desde = 0) {
  const pedacos = texto.split(/\s+/).filter(Boolean).map((p) => escaparRegex(F.serializarArvore([{ tipo: 'texto', valor: p }])));
  if (pedacos.length === 0) return null;
  const padrao = new RegExp(pedacos.join('(?:\\s|&nbsp;)+'), 'g');
  padrao.lastIndex = desde;
  let m;
  while ((m = padrao.exec(fragmento)) !== null) {
    const i = m.index;
    const antes = fragmento.slice(0, i);
    const dentroDeTag = antes.lastIndexOf('<') > antes.lastIndexOf('>');
    const abertos = (antes.match(/<a\b/gi) || []).length - (antes.match(/<\/a\s*>/gi) || []).length;
    if (!dentroDeTag && abertos <= 0) {
      const abre = `<a href="${F.serializarArvore([{ tipo: 'texto', valor: href }]).replace(/"/g, '&quot;')}">`;
      const novo = `${antes}${abre}${m[0]}</a>${fragmento.slice(i + m[0].length)}`;
      return { fragmento: novo, fim: i + abre.length + m[0].length + 4 };
    }
    padrao.lastIndex = i + 1;
  }
  return null;
}

// Os campos de um match que podem receber link: o html e o valor (id) de cada opção de cada var choice.
function camposDoMatch(item) {
  const campos = [];
  const html = item.get('html', true);
  if (html && typeof html.value === 'string') campos.push({ nome: 'html', no: html });
  const vars = item.get('vars');
  for (const v of (vars && vars.items) || []) {
    if (v.get('type') !== 'choice') continue;
    const valores = v.getIn(['params', 'values']);
    for (const valor of (valores && valores.items) || []) {
      const id = valor.get && valor.get('id', true);
      if (id && typeof id.value === 'string' && id.value !== '') campos.push({ nome: `opção de ${v.get('name')}`, no: id });
    }
  }
  return campos;
}

/** Já existe este link (mesmo endereço e mesmo texto) no campo? Para rodar o script duas vezes sem duplicar. */
function jaTemLink(fragmento, texto, href) {
  const endereco = F.serializarArvore([{ tipo: 'texto', valor: href }]);
  for (const m of fragmento.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    if (m[1].includes(endereco) && F.htmlParaTexto(m[2]).replace(/\s+/g, ' ').trim() === texto) return true;
  }
  return false;
}

/**
 * Aplica os links nos documentos YAML (parseDocument), em memória.
 * @param {{nome: string, documento: object}[]} arquivos
 * @returns {{aplicados: object[], naoAchados: object[], semSnippet: string[], alterados: Set<string>}}
 */
function aplicarLinks(arquivos, porAtalho) {
  const aplicados = [];
  const naoAchados = [];
  const alterados = new Set();
  const achados = new Set();
  for (const { nome, documento } of arquivos) {
    const matches = documento.get('matches');
    for (const item of (matches && matches.items) || []) {
      const trigger = item.get('trigger');
      const links = porAtalho.get(trigger);
      if (!links) continue;
      achados.add(trigger);
      const campos = camposDoMatch(item);
      const cursores = campos.map(() => 0);
      for (const link of links) {
        if (campos.some((c) => jaTemLink(c.no.value, link.texto, link.href))) {
          aplicados.push({ arquivo: nome, trigger, ...link, campo: '(já tinha)' });
          continue;
        }
        let feito = false;
        for (let k = 0; k < campos.length && !feito; k += 1) {
          const r = envolverLink(campos[k].no.value, link.texto, link.href, cursores[k]);
          if (!r) continue;
          campos[k].no.value = r.fragmento;
          cursores[k] = r.fim;
          alterados.add(nome);
          aplicados.push({ arquivo: nome, trigger, ...link, campo: campos[k].nome });
          feito = true;
        }
        if (!feito) naoAchados.push({ arquivo: nome, trigger, ...link });
      }
    }
  }
  const semSnippet = [...porAtalho.keys()].filter((t) => !achados.has(t));
  return { aplicados, naoAchados, semSnippet, alterados };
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
    console.error('Uso: node scripts/aplicar-links-textblaze.js "<Text Blaze Export.json>" [pasta] [--renomear mapa.json] [--gravar]');
    process.exit(2);
  }
  const pasta = pastaArg || 'snippets-oficiais';
  const renomear = arquivoRenomear ? JSON.parse(fs.readFileSync(arquivoRenomear, 'utf8').replace(/^﻿/, '')) : {};
  const exportacao = JSON.parse(fs.readFileSync(entrada, 'utf8').replace(/^﻿/, ''));

  const { porAtalho, problemas } = linksDaExportacao(exportacao, { renomear });
  const nomes = fs.readdirSync(pasta).filter((n) => /\.yml$/i.test(n) && !n.startsWith('_'));
  const arquivos = nomes.map((nome) => ({ nome, documento: parseDocument(fs.readFileSync(path.join(pasta, nome), 'utf8')) }));
  const r = aplicarLinks(arquivos, porAtalho);

  const totalLinks = [...porAtalho.values()].reduce((n, l) => n + l.length, 0);
  console.log(`${totalLinks} link(s) com texto e endereço válidos na exportação, em ${porAtalho.size} snippet(s).`);
  for (const a of r.aplicados) console.log(`  OK  ${a.trigger} [${a.campo}] "${a.texto.slice(0, 50)}" -> ${a.href.slice(0, 70)}`);
  for (const a of r.naoAchados) console.log(`  NÃO ACHADO  ${a.trigger}: "${a.texto.slice(0, 50)}" (o texto não aparece inteiro num trecho sem tag)`);
  for (const t of r.semSnippet) console.log(`  SEM SNIPPET  ${t}: o atalho não existe em ${pasta}`);
  for (const p of problemas) console.log(`  DE FORA  ${p.trigger}: ${p.motivo}${p.texto ? ` ("${p.texto.slice(0, 40)}")` : ''}`);

  // Valida o conjunto inteiro como ficaria (o mesmo validador da aplicação dos oficiais).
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
    console.log(`\nNada foi gravado (${r.alterados.size} arquivo(s) mudariam). Para gravar, rode de novo com --gravar.`);
    return;
  }
  if (r.alterados.size === 0) {
    console.log('\nNenhum arquivo precisa mudar.');
    return;
  }
  const copia = `${path.resolve(pasta)}-copia-${dataParaPasta()}`;
  fs.cpSync(pasta, copia, { recursive: true });
  for (const nome of r.alterados) fs.writeFileSync(path.join(pasta, nome), novos.get(nome), 'utf8');
  console.log(`\nGravado: ${r.alterados.size} arquivo(s). Cópia de antes em ${copia}`);
  console.log('Depois: confira no Espanso real (match list -t, docs/ESPANSO-NOTAS.md P12) e gere uma versão nova para os links chegarem às pessoas.');
}

module.exports = { linksDaExportacao, envolverLink, jaTemLink, aplicarLinks, camposDoMatch, OPCOES_YAML };

if (require.main === module) {
  principal().catch((erro) => {
    console.error(`Falha: ${erro.stack || erro}`);
    process.exit(2);
  });
}
