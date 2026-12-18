'use strict';

// Busca local literal e aproximada, sem diferenciar maiúsculas nem acentos.
// Escrito para rodar no Node (testes) e também na janela, que o carrega por <script>:
// no navegador, as funções ficam em window.CDSPBusca.

(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CDSPBusca = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const preparados = new WeakMap();
  const consultas = new WeakMap();
  // "Preliminar", "PRELIMINAR" e "preliminár" viram a mesma coisa.
  function normalizar(texto) {
    return String(texto == null ? '' : texto)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();
  }

  // Cada palavra digitada precisa aparecer em algum lugar do snippet (trigger, label, preview ou categoria).
  // A categoria é o caminho do arquivo ("Medicamentos/Recursos/agravo"), então buscar o nome de uma pasta
  // encontra os snippets dela.
  function preparar(snippet) {
    const fontes = [snippet.trigger, snippet.label, snippet.categoria, snippet.preview];
    const anterior = preparados.get(snippet);
    if (anterior && fontes.every((f, i) => f === anterior.fontes[i])) return anterior;
    const normalizados = fontes.map(normalizar);
    const entrada = {
      fontes, alvo: normalizados.join('\n'),
      // O código do atalho só participa da busca literal.
      campos: normalizados.slice(1).map(texto => ({ texto, palavras: null })),
    };
    preparados.set(snippet, entrada);
    return entrada;
  }

  function combina(entrada, termos) {
    return termos.every(termo => entrada.alvo.includes(termo));
  }

  function tolerancia(termo) {
    if (!/^\p{L}+$/u.test(termo) || termo.length < 4) return 0;
    return termo.length <= 6 ? 1 : termo.length <= 9 ? 2 : 3;
  }

  // Damerau-Levenshtein completo: cada inserção, exclusão, substituição ou
  // transposição de letras vizinhas custa uma alteração. Retorna limite + 1
  // quando um limite inferior já demonstra que a palavra está muito distante.
  function distanciaDeEdicao(a, b, limite = 3) {
    if (a === b) return 0;
    if (Math.abs(a.length - b.length) > limite) return limite + 1;
    const contagem = new Map();
    for (const c of a) contagem.set(c, (contagem.get(c) || 0) + 1);
    for (const c of b) contagem.set(c, (contagem.get(c) || 0) - 1);
    let faltam = 0, sobram = 0;
    for (const n of contagem.values()) { if (n > 0) faltam += n; else sobram -= n; }
    if (Math.max(faltam, sobram) > limite) return limite + 1;
    const largura = b.length + 2, infinito = a.length + b.length;
    const d = new Uint32Array((a.length + 2) * largura), ultima = new Map();
    d[0] = infinito;
    for (let i = 0; i <= a.length; i++) { d[(i + 1) * largura] = infinito; d[(i + 1) * largura + 1] = i; }
    for (let j = 0; j <= b.length; j++) { d[j + 1] = infinito; d[largura + j + 1] = j; }
    for (let i = 1; i <= a.length; i++) {
      let colunaIgual = 0;
      for (let j = 1; j <= b.length; j++) {
        const linhaAnterior = ultima.get(b[j - 1]) || 0, colunaAnterior = colunaIgual;
        const custo = a[i - 1] === b[j - 1] ? 0 : 1;
        if (!custo) colunaIgual = j;
        d[(i + 1) * largura + j + 1] = Math.min(
          d[i * largura + j] + custo,
          d[(i + 1) * largura + j] + 1,
          d[i * largura + j + 1] + 1,
          d[linhaAnterior * largura + colunaAnterior] + (i - linhaAnterior - 1) + 1 + (j - colunaAnterior - 1),
        );
      }
      ultima.set(a[i - 1], i);
    }
    return Math.min(limite + 1, d[(a.length + 1) * largura + b.length + 1]);
  }

  function avaliarAproximacao(entrada, termos, distancias) {
    let alteracoes = 0, prioridadeCampo = 0;
    for (const termo of termos) {
      if (entrada.alvo.includes(termo)) continue;
      const limite = tolerancia(termo);
      if (!limite) return null;
      if (!distancias.has(termo)) distancias.set(termo, new Map());
      const conhecidas = distancias.get(termo);
      let melhor = limite + 1, campoMelhor = Infinity;
      for (let campo = 0; campo < entrada.campos.length; campo++) {
        const c = entrada.campos[campo];
        if (!c.palavras) {
          c.palavras = new Map();
          for (const palavra of new Set(c.texto.match(/\p{L}+/gu) || [])) {
            if (!c.palavras.has(palavra.length)) c.palavras.set(palavra.length, []);
            c.palavras.get(palavra.length).push(palavra);
          }
        }
        for (let n = Math.max(4, termo.length - limite); n <= termo.length + limite; n++) {
          for (const palavra of c.palavras.get(n) || []) {
            if (!conhecidas.has(palavra)) conhecidas.set(palavra, distanciaDeEdicao(termo, palavra, limite));
            const distancia = conhecidas.get(palavra);
            if (distancia < melhor) { melhor = distancia; campoMelhor = campo; }
          }
        }
      }
      if (melhor > limite) return null;
      alteracoes += melhor; prioridadeCampo += campoMelhor;
    }
    return { aproximada: true, alteracoes, prioridadeCampo };
  }

  /** Correspondências neutras, sem ordenar por favoritos ou filtrar pastas.
   * A qualidade é calculada uma vez por texto e pode atender várias facetas.
   * O cache detecta mudanças nos campos, inclusive edições no mesmo objeto.
   */
  function corresponderSnippets(snippets, { texto = '' } = {}) {
    const termos = [...new Set(normalizar(texto).split(/\s+/).filter(Boolean))];
    const entradas = snippets.map(preparar);
    let cache = consultas.get(snippets);
    if (!cache || cache.entradas.length !== entradas.length || entradas.some((e, i) => e !== cache.entradas[i])) {
      cache = { entradas, resultados: new Map() }; consultas.set(snippets, cache);
    }
    const chave = JSON.stringify(termos);
    let encontrados = cache.resultados.get(chave);
    if (!encontrados) {
      const distancias = new Map(); encontrados = [];
      for (let i = 0; i < entradas.length; i++) {
        const correspondencia = combina(entradas[i], termos)
          ? { aproximada: false, alteracoes: 0, prioridadeCampo: 0 }
          : avaliarAproximacao(entradas[i], termos, distancias);
        if (correspondencia) encontrados.push({ indice: i, ...correspondencia });
      }
      if (cache.resultados.size >= 8) cache.resultados.delete(cache.resultados.keys().next().value);
      cache.resultados.set(chave, encontrados);
    }
    return encontrados.map(r => ({ ...r, snippet: snippets[r.indice] }));
  }

  // Exatos, menos alterações, campo, favoritos e ordem original. Alterar estrelas
  // não repete a correspondência aproximada.
  function classificarCorrespondencias(resultados, favoritos = []) {
    const posicoes = new Map(favoritos.map((id, i) => [id, i]));
    const posicaoFavorito = s => posicoes.get(s.id) ?? (s.favorito ? favoritos.length : Infinity);
    return [...resultados].sort((a, b) =>
      Number(a.aproximada) - Number(b.aproximada) || a.alteracoes - b.alteracoes || a.prioridadeCampo - b.prioridadeCampo ||
      posicaoFavorito(a.snippet) - posicaoFavorito(b.snippet) || a.indice - b.indice);
  }

  function pesquisarSnippets(snippets, { texto = '', pasta = '', favoritos = [] } = {}) {
    const indices = new Int32Array(snippets.length); indices.fill(-1);
    let proximo = 0;
    snippets.forEach((s, i) => { if (pertenceAPasta(s, pasta)) indices[i] = proximo++; });
    const resultados = corresponderSnippets(snippets, { texto }).filter(r => indices[r.indice] !== -1)
      .map(r => ({ ...r, indice: indices[r.indice] }));
    return classificarCorrespondencias(resultados, favoritos);
  }

  function caminhoDaPasta(snippet) {
    if (snippet.origem === 'pessoal') return 'Pessoal';
    const categoria = String(snippet.categoria || snippet.pasta || '');
    return categoria.startsWith('Tópicos/') ? categoria.replace(/\/Atalhos?$/i, '') : categoria;
  }

  function pertenceAPasta(snippet, pasta) {
    const caminho = caminhoDaPasta(snippet);
    return !pasta || caminho === pasta || caminho.startsWith(pasta + '/');
  }

  function listarPastas(snippets) {
    const pastas = new Set();
    for (const s of snippets) {
      const partes = caminhoDaPasta(s).split('/').filter(Boolean);
      for (let i = 1; i <= partes.length; i++) pastas.add(partes.slice(0, i).join('/'));
    }
    return [...pastas].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  }

  function origemDoSnippet(snippet) {
    const caminho = caminhoDaPasta(snippet);
    const partes = caminho.split('/');
    const nomes = partes.map(normalizar);
    const tipo = nomes[0] === 'topicos' ? 'topicos' : nomes.some(n => /\bprompts?\b/.test(n)) ? 'prompts' : 'neutro';
    const rotulo = tipo === 'topicos' ? 'Tópicos' : tipo === 'prompts' ? 'Prompts' : partes[0] || 'Sem pasta';
    return { tipo, rotulo, caminho: caminho.split('/').join(' › ') };
  }

  // Filtro literal mantido para consumidores que precisam da seleção exata.
  // As interfaces usam pesquisarSnippets, que também informa as aproximações.
  function filtrarSnippets(snippets, { texto = '', pasta = '' } = {}) {
    const termos = normalizar(texto).split(/\s+/).filter(Boolean);
    return snippets.filter((s) => pertenceAPasta(s, pasta) && combina(preparar(s), termos));
  }

  return { normalizar, filtrarSnippets, pesquisarSnippets, corresponderSnippets, classificarCorrespondencias, distanciaDeEdicao, caminhoDaPasta, pertenceAPasta, listarPastas, origemDoSnippet };
});
