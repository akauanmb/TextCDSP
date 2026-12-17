'use strict';
const fs = require('node:fs/promises'), path = require('node:path'), { performance } = require('node:perf_hooks');
const { lerFonte } = require('../../src/main/aplicacaoOficiais'), { validarBiblioteca } = require('../../src/shared/validador');
const F = require('../../src/shared/filtrosBiblioteca'), D = require('../../src/main/docsNativos');
async function executar() {
  const raiz = path.resolve(__dirname, '../..'), c = { docsNativos: path.join(raiz, 'docs-nativos') };
  const v = validarBiblioteca(await lerFonte(path.join(raiz, 'snippets-oficiais')));
  if (v.erros.length) throw Error('Biblioteca inválida');
  const snippets = v.snippets.map((s, i) => {
    const pasta = D.pastaBiblioteca(c, s), item = { ...s, id: String(i), ...(pasta ? { pasta, categoria: pasta + '/Atalhos' } : {}) };
    item.filtros = F.metadadosDoSnippet(item, D.origemBiblioteca(c, item)); return item;
  });
  const medidas = [];
  for (const filtros of [{}, { tipo: 'topicos', peca: 'Contestação' }, { texto: 'Minsterio Publico' }, { texto: 'minxstxrix publico' }]) {
    const amostras = []; let facetas, resultados;
    for (let i = 0; i < 3; i++) {
      const inicio = performance.now(); facetas = F.facetas(snippets, filtros); resultados = F.pesquisar(snippets, filtros);
      amostras.push(+(performance.now() - inicio).toFixed(2));
    }
    medidas.push({ filtros, resultados: resultados.length, amostrasMs: amostras });
  }
  const facetas = F.facetas(snippets);
  const relatorio = { snippets: snippets.length, guiasConhecidas: facetas.guias.filter(g => g.id !== F.SEM_GUIA).length,
    comPecaSugerida: snippets.filter(s => s.filtros.classificacaoPeca === 'sugerida').length,
    semClassificacao: snippets.filter(s => !s.filtros.pecas.length).length, tipos: facetas.tipos, medidas };
  const saida = path.join(raiz, 'tmp/filtros-combinados'); await fs.mkdir(saida, { recursive: true });
  await fs.writeFile(path.join(saida, 'desempenho.json'), JSON.stringify(relatorio, null, 2));
  console.log(JSON.stringify(relatorio, null, 2));
}
executar().catch(e => { console.error(e); process.exitCode = 1; });
