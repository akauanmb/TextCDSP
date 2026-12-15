'use strict';
// Confere o conjunto real pelo modelo do editor e pelo transporte de cópia.
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { lerFonte, calcularHash } = require('../src/main/aplicacaoOficiais');
const { validarBiblioteca } = require('../src/shared/validador');
const F = require('../src/shared/formatacao');
const M = require('../src/shared/editorModelo');
const { montarTextoParaCopia } = require('../src/shared/textoCopia');
const norm = (v) => String(v).normalize('NFC').replace(/\s+/g, ' ').trim();
function visivel(html) {
  const ler = (nos) => nos.map((n) => n.tipo === 'texto' ? n.valor :
    (['p', 'h2', 'li', 'br', 'td', 'th', 'tr'].includes(n.tag) ? ' ' : '') + ler(n.filhos || []) +
    (['p', 'h2', 'li', 'td', 'th', 'tr'].includes(n.tag) ? ' ' : '')).join('');
  return norm(ler(F.analisarHtml(html)));
}
function links(html) {
  const urls = new Set();
  const visitar = (nos) => nos.forEach((n) => { if (n.tag === 'a') urls.add(n.atributos.href); if (n.filhos) visitar(n.filhos); });
  visitar(F.analisarHtml(html));
  return [...urls].sort();
}
// Assinatura visual do título: estilos do parágrafo, da célula e de cada trecho.
// Assim uma comparação de texto não mascara a perda de grifo ou de linhas.
function aparenciaDoTitulo(html) {
  const ordenar = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  const estilo = (e, celula = false) => {
    const r = { ...(e || {}) }; if (r['text-align'] === 'left') delete r['text-align'];
    if (celula && r.border) { Object.assign(r, F.bordasDoParagrafo(r)); delete r.border; }
    return ordenar(r);
  };
  let achado;
  const procurar = (nos, celula = null) => nos.forEach((n) => {
    if (n.tag === 'h2' && !achado) achado = { no: n, celula };
    if (n.filhos) procurar(n.filhos, ['td', 'th'].includes(n.tag) ? n : celula);
  });
  procurar(F.analisarHtml(html));
  if (!achado) return null;
  const trechos = [];
  const visitar = (nos, formato = {}) => nos.forEach((n) => {
    if (n.tipo === 'texto' || n.tag === 'br') {
      const texto = n.tag === 'br' ? '\n' : n.valor.replace(/\u00a0/g, ' ');
      const f = ordenar(formato), anterior = trechos[trechos.length - 1];
      if (anterior && JSON.stringify(anterior.formato) === JSON.stringify(f)) anterior.texto += texto;
      else trechos.push({ texto, formato: f });
    } else {
      const f = { ...formato, ...(n.tag === 'span' ? n.estilo : {}) };
      if (['b', 'i', 'u', 's', 'sup'].includes(n.tag)) f[n.tag] = true;
      if (n.tag === 'a') f.href = n.atributos.href;
      visitar(n.filhos || [], f);
    }
  });
  visitar(achado.no.filhos);
  return { paragrafo: estilo(achado.no.estilo), celula: achado.celula ? estilo(achado.celula.estilo, true) : null, trechos };
}

async function conferir(pasta, relatorio) {
  const fontes = await lerFonte(pasta);
  const resultado = validarBiblioteca(fontes);
  assert.deepEqual(resultado.erros, []);
  const topicos = resultado.snippets.filter((s) => s.arquivo.startsWith('Tópicos/'));
  assert.equal(topicos.length, relatorio.resumo.topicos);
  const indice = new Map(relatorio.indice.map((i) => [i.trigger, i]));
  for (const s of topicos) {
    const item = indice.get(s.trigger);
    assert.ok(item, 'Atalho sem origem: ' + s.trigger);
    assert.equal(s.formato, 'html');
    const editado = M.modeloParaHtml(M.htmlParaModelo(s.saida));
    const copia = montarTextoParaCopia(s, new Date());
    assert.equal(norm(F.htmlParaTexto(s.saida)), item.texto, 'Texto diverge da extração: ' + s.trigger);
    for (const h of [s.saida, editado, copia.html]) {
      // O editor reúne links adjacentes: htmlParaTexto acrescenta o href em cada link,
      // mas essa anotação não faz parte do texto visível. Confira texto e endereços separadamente.
      assert.equal(visivel(h), visivel(s.saida), 'Texto mudou: ' + s.trigger);
      assert.deepEqual(links(h), links(s.saida), 'Link mudou: ' + s.trigger);
      assert.deepEqual(aparenciaDoTitulo(h), aparenciaDoTitulo(s.saida), 'Grifo, bordas ou texto formatado do título mudaram: ' + s.trigger);
      const headings = [];
      const texto = (n) => n.tipo === 'texto' ? n.valor : (n.filhos || []).map(texto).join('');
      const visitar = (nos) => nos.forEach((n) => { if (n.tag === 'h2') headings.push(norm(texto(n))); if (n.filhos) visitar(n.filhos); });
      visitar(F.analisarHtml(h));
      assert.deepEqual(headings, [norm(item.titulo)], 'Título mudou no editor/cópia: ' + s.trigger);
    }
  }
  if (relatorio.aplicado) {
    assert.equal(calcularHash(fontes), relatorio.hashPreparado);
    const local = path.resolve(__dirname, '..', relatorio.backup, 'biblioteca');
    const backup = await fs.stat(local).then(() => local, () => path.resolve(__dirname, '..', relatorio.backupVersionado || relatorio.backup, relatorio.backupVersionado ? '' : 'biblioteca'));
    const anteriores = await lerFonte(backup);
    assert.equal(calcularHash(anteriores), relatorio.hashAnterior, 'O backup não corresponde à biblioteca anterior.');
    const externos = (f) => f.filter((a) => !a.nome.startsWith('Tópicos/'));
    assert.deepEqual(externos(fontes), externos(anteriores), 'Oficiais fora de Tópicos foram alterados.');
  }
  return { topicosConferidos: topicos.length, titulosNoEditorENaCopia: true, aparenciaDosTitulosPreservada: true, textoPreservado: true, bibliotecaAplicada: relatorio.aplicado };
}
module.exports = { conferir, aparenciaDoTitulo };
if (require.main === module) {
  fs.readFile(path.resolve(process.argv[3] || 'output/reorganizacao-topicos/relatorio.json'), 'utf8')
    .then((r) => conferir(path.resolve(process.argv[2] || 'snippets-oficiais'), JSON.parse(r)))
    .then((r) => console.log(JSON.stringify(r)))
    .catch((e) => { console.error(e.stack); process.exitCode = 1; });
}
