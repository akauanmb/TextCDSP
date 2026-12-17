'use strict';

const { chaveDoSnippet, mesmaChave } = require('./favoritos');
const VERSAO = 1, LIMITE_RECENTES = 50;
const chaveValida = c => c && typeof c.arquivo === 'string' && c.arquivo && typeof c.trigger === 'string' && c.trigger;
const chave = c => ({ arquivo: c.arquivo, trigger: c.trigger });
const idDaChave = c => JSON.stringify([c.arquivo, c.trigger]);
const vazio = () => ({ itens: [], recentes: [] });
const total = i => i.copias + i.insercoes;
function lerUso(texto) {
  if (texto == null || String(texto).replace(/^\uFEFF/, '').trim() === '') return { dados: vazio(), erro: null };
  const invalido = () => ({ dados: vazio(), erro: 'O histórico de uso está danificado e não foi alterado.' });
  try {
    const o = JSON.parse(String(texto).replace(/^\uFEFF/, ''));
    if (o?.versao !== VERSAO || !Array.isArray(o.itens) || !Array.isArray(o.recentes)) return invalido();
    const dados = vazio(), vistos = new Set();
    for (const i of o.itens) {
      if (!chaveValida(i) || ![i.copias, i.insercoes].every(n => Number.isSafeInteger(n) && n >= 0)
        || !Number.isSafeInteger(total(i)) || typeof i.ultimoUso !== 'string' || !Number.isFinite(Date.parse(i.ultimoUso))
        || vistos.has(idDaChave(i))) return invalido();
      vistos.add(idDaChave(i));
      dados.itens.push({ ...chave(i), copias: i.copias, insercoes: i.insercoes, ultimoUso: i.ultimoUso });
    }
    for (const c of o.recentes) {
      if (!chaveValida(c) || !vistos.has(idDaChave(c))) return invalido();
      if (!dados.recentes.some(x => mesmaChave(x, c)) && dados.recentes.length < LIMITE_RECENTES) dados.recentes.push(chave(c));
    }
    return { dados, erro: null };
  } catch { return invalido(); }
}
function serializarUso(dados) {
  // Lista explícita: textos, valores preenchidos e conteúdo do clipboard nunca entram no arquivo.
  return JSON.stringify({ versao: VERSAO,
    itens: dados.itens.map(i => ({ ...chave(i), copias: i.copias, insercoes: i.insercoes, ultimoUso: i.ultimoUso })),
    recentes: dados.recentes.map(chave) }, null, 2) + '\n';
}
function registrar(dados, c, acao, agora = new Date()) {
  if (!chaveValida(c) || !['copiar', 'inserir'].includes(acao) || !Number.isFinite(agora.getTime())) throw Error('Registro de uso inválido.');
  const anterior = dados.itens.find(i => mesmaChave(i, c)) || { ...chave(c), copias: 0, insercoes: 0 };
  const novo = { ...anterior, ultimoUso: agora.toISOString() };
  const campo = acao === 'copiar' ? 'copias' : 'insercoes';
  if (total(novo) < Number.MAX_SAFE_INTEGER) novo[campo]++;
  return { itens: [...dados.itens.filter(i => !mesmaChave(i, c)), novo],
    recentes: [chave(c), ...dados.recentes.filter(i => !mesmaChave(i, c))].slice(0, LIMITE_RECENTES) };
}
function limparRecentes(dados) { return { ...dados, recentes: [] }; }
function zerarContagens(dados) { return { ...dados, itens: dados.itens.map(i => ({ ...i, copias: 0, insercoes: 0 })) }; }
function remover(dados, c) {
  return { itens: dados.itens.filter(i => !mesmaChave(i, c)), recentes: dados.recentes.filter(i => !mesmaChave(i, c)) };
}
function renomear(dados, arquivo, de, para) {
  const original = dados.itens.find(i => i.arquivo === arquivo && i.trigger === de);
  if (!original || de === para) return dados;
  const destino = { arquivo, trigger: para }, existente = dados.itens.find(i => mesmaChave(i, destino));
  const copias = Math.min(Number.MAX_SAFE_INTEGER, original.copias + (existente?.copias || 0));
  const novo = { ...original, ...destino, copias, insercoes: Math.min(Number.MAX_SAFE_INTEGER - copias, original.insercoes + (existente?.insercoes || 0)),
    ultimoUso: existente && Date.parse(existente.ultimoUso) > Date.parse(original.ultimoUso) ? existente.ultimoUso : original.ultimoUso };
  const itens = dados.itens.filter(i => !mesmaChave(i, original) && !mesmaChave(i, destino)); itens.push(novo);
  const recentes = [];
  for (const c of dados.recentes) {
    const atual = mesmaChave(c, original) ? destino : c;
    if (!recentes.some(x => mesmaChave(x, atual))) recentes.push(chave(atual));
  }
  return { itens, recentes };
}
function montarListas(dados, snippets) {
  const porChave = new Map(snippets.map(s => [idDaChave(chaveDoSnippet(s)), s]));
  const resolver = i => { if (!i) return null; const snippet = porChave.get(idDaChave(i)); return snippet ? { snippet, copias: i.copias, insercoes: i.insercoes, ultimoUso: i.ultimoUso, total: total(i) } : null; };
  const itens = new Map(dados.itens.map(i => [idDaChave(i), i]));
  return { recentes: dados.recentes.map(c => resolver(itens.get(idDaChave(c)))).filter(Boolean),
    maisUtilizados: dados.itens.filter(i => total(i) > 0).map(resolver).filter(Boolean).sort((a, b) => b.total - a.total
      || Date.parse(b.ultimoUso) - Date.parse(a.ultimoUso) || a.snippet.id.localeCompare(b.snippet.id, 'pt-BR')) };
}
module.exports = { VERSAO, LIMITE_RECENTES, vazio, lerUso, serializarUso, registrar, limparRecentes, zerarContagens, renomear, remover, montarListas };
