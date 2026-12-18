'use strict';
// Compara a mesma fonte oficial, em processo novo e sem perfil instalado.
// Grava somente métricas e hashes; nenhum texto do acervo é exportado.
const fs = require('node:fs/promises'), path = require('node:path'), crypto = require('node:crypto');
const { performance } = require('node:perf_hooks');
const B = require('../../src/main/biblioteca'), { criarCaminhos } = require('../../src/main/caminhos');
const raiz = path.resolve(__dirname, '../..'), etapa = process.argv[2] || 'depois';
const c = criarCaminhos({ empacotado: false, appPath: raiz, userData: path.join(raiz, 'tmp/ensaio-pastas/dados-benchmark-inexistente') });
c.oficialEmUso = c.snippetsEmbutidos;
const agora = new Date('2026-12-18T14:30:00Z');
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const medir = async tarefa => { const inicio = performance.now(); const valor = await tarefa(); return { valor, ms: +(performance.now() - inicio).toFixed(2) }; };
async function executar() {
  const cargasMs = []; let lista;
  for (let i = 0; i < 3; i++) { const r = await medir(() => B.carregarBiblioteca(c, { agora })); lista = r.valor; cargasMs.push(r.ms); }
  const bytesLista = Buffer.byteLength(JSON.stringify(lista));
  // Modo completo é apenas uma referência de compatibilidade para a auditoria.
  const completa = await B.carregarBiblioteca(c, { agora, detalhada: true });
  const hashes = completa.snippets.map(s => {
    const { previewCompleto, previewFormatado, textoOriginal, htmlOriginal, campos, ...leve } = s;
    return { id: s.id, lista: hash(leve), detalhes: hash({ previewCompleto, previewFormatado, textoOriginal, htmlOriginal, campos }) };
  });
  const amostras = [...new Set([completa.snippets.find(s => s.formato === 'html'), completa.snippets.find(s => s.tipo === 'data'),
    completa.snippets.find(s => s.formato === 'replace' && !s.temVariaveis), completa.snippets.at(-1)].filter(Boolean).map(s => s.id))];
  const detalhesMs = [], copiasMs = [], payloads = [];
  for (const id of amostras) {
    const detalhe = await medir(() => B.lerDetalhes ? B.lerDetalhes(c, { id }, agora) : completa.snippets.find(s => s.id === id));
    detalhesMs.push(detalhe.ms);
    const r = await medir(() => B.prepararCopia(c, { id, modo: 'texto' }, agora));
    copiasMs.push(r.ms); payloads.push({ id, hash: hash(r.valor) });
  }
  let fidelidade = null;
  const saida = path.join(raiz, 'tmp/catalogo'); await fs.mkdir(saida, { recursive: true });
  if (etapa !== 'antes') {
    const anterior = JSON.parse(await fs.readFile(path.join(saida, 'antes.json'), 'utf8'));
    fidelidade = { lista: hash(hashes.map(s => s.lista)) === hash(anterior.hashes.map(s => s.lista)),
      detalhes: hash(hashes) === hash(anterior.hashes), copias: hash(payloads) === hash(anterior.payloads) };
    if (!Object.values(fidelidade).every(Boolean)) throw Error('A comparação de fidelidade falhou: ' + JSON.stringify(fidelidade));
  }
  const resultado = { etapa, snippets: lista.snippets.length, cargasMs, bytesLista, detalhesMs, copiasMs,
    memoriaProcesso: process.memoryUsage(), fidelidade, hashes, payloads };
  await fs.writeFile(path.join(saida, etapa + '.json'), JSON.stringify(resultado, null, 2));
  const { hashes: _, payloads: __, ...resumo } = resultado; console.log(JSON.stringify(resumo, null, 2));
}
executar().catch(e => { console.error(e); process.exitCode = 1; });
