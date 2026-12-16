'use strict';

// Busca instantânea da Biblioteca: sem diferenciar maiúsculas nem acentos.
// Escrito para rodar no Node (testes) e também na janela, que o carrega por <script>:
// no navegador, as funções ficam em window.CDSPBusca.

(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CDSPBusca = api;
})(typeof self !== 'undefined' ? self : this, function () {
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
  function combina(snippet, termos) {
    if (termos.length === 0) return true;
    const alvo = normalizar([snippet.trigger, snippet.label, snippet.preview, snippet.categoria].join('\n'));
    return termos.every((termo) => alvo.includes(termo));
  }

  /**
   * @param {object[]} snippets
   * @param {{texto?: string, pasta?: string}} filtro  texto/pasta vazios devolvem todos
   */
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

  function filtrarSnippets(snippets, { texto = '', pasta = '' } = {}) {
    const termos = normalizar(texto).split(/\s+/).filter(Boolean);
    return snippets.filter((s) => pertenceAPasta(s, pasta) && combina(s, termos));
  }

  return { normalizar, filtrarSnippets, caminhoDaPasta, pertenceAPasta, listarPastas, origemDoSnippet };
});
