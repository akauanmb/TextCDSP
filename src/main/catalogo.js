'use strict';

// Cache do catálogo por conjunto de caminhos. A cada leitura confere metadados
// dos arquivos, incluindo alterações externas; não depende apenas de fs.watch.
const fs = require('node:fs/promises'), path = require('node:path');
const { createHash } = require('node:crypto');
const catalogos = new Map();
let revisao = 0;
const CHAVES = ['oficialEmUso', 'oficial', 'pessoalYml', 'ajustesOficiais', 'estado', 'docsNativos', 'transacaoPastas'];
const chaveDe = c => JSON.stringify(CHAVES.map(k => c[k] || ''));

async function assinatura(c) {
  const partes = [];
  async function registrar(arquivo) {
    if (!arquivo) return;
    try {
      const s = await fs.stat(arquivo, { bigint: true });
      partes.push([arquivo, String(s.size), String(s.mtimeNs), String(s.ctimeNs), String(s.ino)]);
    } catch (e) {
      if (!['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(e.code)) throw e;
      partes.push([arquivo, e.code]);
    }
  }
  async function pasta(dir, nivel = 0) {
    if (!dir) return;
    let entradas;
    try { entradas = await fs.readdir(dir, { withFileTypes: true }); }
    catch (e) {
      if (['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(e.code)) { partes.push([dir, e.code]); return; }
      throw e;
    }
    partes.push([dir, 'pasta']);
    entradas.sort((a, b) => a.name.localeCompare(b.name));
    await Promise.all(entradas.map(async e => {
      if (e.isFile() && /\.yml$/i.test(e.name) && !e.name.startsWith('_')) await registrar(path.join(dir, e.name));
      else if (e.isDirectory() && !/^[_.]/.test(e.name) && nivel < 10) await pasta(path.join(dir, e.name), nivel + 1);
    }));
  }
  if (c.transacaoPastas) {
    try { await fs.access(c.transacaoPastas); throw Error('A Biblioteca está sendo atualizada. Tente novamente em instantes.'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  await Promise.all([pasta(c.oficialEmUso), pasta(c.oficial), ...['pessoalYml', 'ajustesOficiais', 'estado'].map(k => registrar(c[k])),
    registrar(c.docsNativos && path.join(c.docsNativos, 'indice.json'))]);
  partes.sort((a, b) => a[0].localeCompare(b[0]));
  return createHash('sha256').update(JSON.stringify(partes)).digest('hex');
}

function obterCatalogo(c, construir) {
  const chave = chaveDe(c);
  let entrada = catalogos.get(chave);
  if (!entrada) {
    entrada = {}; catalogos.set(chave, entrada);
    // Evita reter catálogos de perfis de teste ou checkouts antigos sem limite.
    if (catalogos.size > 4) {
      const antiga = [...catalogos].find(([k, v]) => k !== chave && !v.pendente);
      if (antiga) catalogos.delete(antiga[0]);
    }
  }
  if (entrada.pendente) return entrada.pendente;
  const executar = async () => {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const geracao = entrada.geracao || 0;
      const antes = await assinatura(c);
      if (entrada.assinatura === antes && entrada.dados) return entrada.dados;
      const dados = await construir();
      if (antes !== await assinatura(c) || geracao !== (entrada.geracao || 0)) continue;
      dados.versaoCatalogo = ++revisao;
      entrada.assinatura = antes; entrada.dados = dados;
      return dados;
    }
    throw Error('A Biblioteca mudou durante a leitura. Tente novamente.');
  };
  entrada.pendente = executar().finally(() => { entrada.pendente = null; });
  return entrada.pendente;
}

// Também usado após gravações locais, sem depender da resolução do relógio do disco.
function invalidarCatalogo(c) {
  const entrada = catalogos.get(chaveDe(c));
  if (entrada) { entrada.geracao = (entrada.geracao || 0) + 1; entrada.assinatura = null; entrada.dados = null; }
}
module.exports = { obterCatalogo, invalidarCatalogo };
