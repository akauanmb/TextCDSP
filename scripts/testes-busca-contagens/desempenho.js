'use strict';
// Mede somente busca/contagens em memória, separadamente do carregamento do catálogo.
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { performance } = require('node:perf_hooks');
const B = require('../../src/main/biblioteca'), F = require('../../src/shared/filtrosBiblioteca'), P = require('../../src/shared/perfil');
const { criarCaminhos } = require('../../src/main/caminhos');
const raiz = path.resolve(__dirname, '../..'), etapa = process.argv[2] || 'depois';
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function executar() {
  const c = criarCaminhos({ empacotado: false, appPath: raiz, userData: path.join(raiz, 'tmp/ensaio-pastas/dados-medicao-busca-inexistente') });
  c.oficialEmUso = c.snippetsEmbutidos;
  const { snippets } = await B.carregarBiblioteca(c), favoritos = snippets.slice(0, 3).map(s => s.id);
  const escopos = [snippets, P.selecionar(snippets, { funcao: 'Minutação', setores: ['medicamentos', 'terapias'], lembrar: false })];
  const casos = [{}, { texto: 'Ministerio Publico' }, { texto: 'Minsterio Publico' }, { texto: 'minxstxrix publico' },
    { tipo: 'topicos', peca: 'Contestação' }, { peca: 'Contestação', texto: 'Minsterio Publico' },
    { pasta: 'Tópicos/19. Tópicos de MEDICAMENTOS', texto: 'competencia' }, { guia: F.SEM_GUIA },
    { peca: F.SEM_PECA }, { tipo: 'prompts', peca: 'Inexistente' }];
  const medidas = [], verificacoes = [];
  for (let escopo = 0; escopo < escopos.length; escopo++) {
    const itens = escopos[escopo];
    for (let caso = 0; caso < casos.length; caso++) {
      const tempos = []; let facetas, resultados;
      for (let n = 0; n < 6; n++) {
        const inicio = performance.now();
        if (F.avaliar) ({ facetas, resultados } = F.avaliar(itens, casos[caso], favoritos));
        else { facetas = F.facetas(itens, casos[caso]); resultados = F.pesquisar(itens, casos[caso], favoritos); }
        tempos.push(+(performance.now() - inicio).toFixed(3));
      }
      medidas.push({ escopo, caso, primeiraMs: tempos[0], mediaRepeticoesMs: +(tempos.slice(1).reduce((a,b) => a+b, 0)/5).toFixed(3) });
      for (const listaFavoritos of [[], favoritos, [...favoritos].reverse()]) {
        const resultados = F.pesquisar(itens, casos[caso], listaFavoritos);
        verificacoes.push({ escopo, caso, favoritos: listaFavoritos.length ? listaFavoritos[0] : '',
          hash: hash({ facetas: F.facetas(itens, casos[caso]), resultados: resultados.map(({ snippet, ...r }) => ({ ...r, id: snippet.id })) }) });
      }
    }
  }
  const digitacao = ['M', 'Mi', 'Min', 'Mins', 'Minst', 'Minsterio', 'Minsterio P', 'Minsterio Publico'];
  const inicio = performance.now();
  for (const texto of digitacao) {
    if (F.avaliar) F.avaliar(snippets, { texto }, favoritos);
    else { F.facetas(snippets, { texto }); F.pesquisar(snippets, { texto }, favoritos); }
  }
  const digitacaoMs = +(performance.now()-inicio).toFixed(3);
  const saida = path.join(raiz, 'tmp/busca-contagens'); await fs.mkdir(saida, { recursive: true });
  if (etapa !== 'antes') {
    const antes = JSON.parse(await fs.readFile(path.join(saida, 'antes.json'), 'utf8'));
    if (hash(antes.verificacoes) !== hash(verificacoes)) throw Error('Resultados, ordem ou contagens divergiram da referência');
  }
  const relatorio = { etapa, snippets: snippets.length, medidas, digitacaoMs, verificacoes, equivalencia: etapa === 'antes' ? null : true };
  await fs.writeFile(path.join(saida, etapa + '.json'), JSON.stringify(relatorio, null, 2));
  console.log(JSON.stringify({ ...relatorio, verificacoes: verificacoes.length }, null, 2));
}
executar().catch(e => { console.error(e); process.exitCode = 1; });
