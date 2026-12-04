'use strict';

// Painel rápido (Marco 20), puro: a posição junto do ícone, a lista enxuta que a página recebe e os resultados da busca.
// Escrito para rodar no Node (processo principal e testes) e na janela do painel, que o carrega por <script> depois de
// busca.js e inserir.js: no navegador, as funções ficam em window.CDSPPainelRapido.

(function (raiz, fabrica) {
  const ehNode = typeof module === 'object' && module.exports;
  const api = fabrica(ehNode ? require('./busca') : raiz.CDSPBusca, ehNode ? require('./inserir') : raiz.CDSPInserir);
  if (ehNode) module.exports = api;
  else raiz.CDSPPainelRapido = api;
})(typeof self !== 'undefined' ? self : this, function (B, I) {
  const LARGURA_PAINEL = 360;
  const ALTURA_PAINEL = 470;
  // Favoritos e resultados mostram no máximo 3 linhas por vez (o resto, com rolagem dentro da área).
  const ITENS_VISIVEIS = 3;
  // Limite da busca, para a lista não ficar enorme ao digitar uma letra só.
  const LIMITE_RESULTADOS = 50;
  const TAMANHO_COMECO = 120;

  const ehNumero = (n) => typeof n === 'number' && Number.isFinite(n);
  const ehArea = (a) => a && ehNumero(a.x) && ehNumero(a.y) && ehNumero(a.width) && ehNumero(a.height) && a.width > 0 && a.height > 0;

  /**
   * Onde abrir o painel: com o canto inferior direito no do ícone (o ícone fica, por padrão, no canto inferior direito da
   * tela), e o painel inteiro dentro da área de trabalho do monitor do ícone. Sem a posição do ícone, no canto inferior
   * direito do monitor principal.
   * @param {{x: number, y: number}|null} icone  posição do ícone (canto superior esquerdo)
   * @param {object[]} areas  áreas de trabalho dos monitores
   * @param {object} areaPrimaria
   * @param {number} tamanhoIcone
   */
  function posicaoDoPainel(icone, areas, areaPrimaria, tamanhoIcone = 48, largura = LARGURA_PAINEL, altura = ALTURA_PAINEL) {
    const validas = (areas || []).filter(ehArea);
    const base = icone && ehNumero(icone.x) && ehNumero(icone.y)
      ? { x: icone.x + tamanhoIcone - largura, y: icone.y + tamanhoIcone - altura }
      : { x: areaPrimaria.x + areaPrimaria.width - largura - 24, y: areaPrimaria.y + areaPrimaria.height - altura - 24 };
    const cx = icone && ehNumero(icone.x) ? icone.x + tamanhoIcone / 2 : base.x + largura / 2;
    const cy = icone && ehNumero(icone.y) ? icone.y + tamanhoIcone / 2 : base.y + altura / 2;
    const dentro = (a) => cx >= a.x && cx <= a.x + a.width && cy >= a.y && cy <= a.y + a.height;
    const area = validas.find(dentro) || (ehArea(areaPrimaria) ? areaPrimaria : validas[0]);
    if (!area) return { x: Math.round(base.x), y: Math.round(base.y) };
    const x = Math.min(Math.max(base.x, area.x), Math.max(area.x, area.x + area.width - largura));
    const y = Math.min(Math.max(base.y, area.y), Math.max(area.y, area.y + area.height - altura));
    return { x: Math.round(x), y: Math.round(y) };
  }

  /** O que a página do painel precisa de cada snippet (sem o texto inteiro: só o começo, para mostrar e buscar). */
  function itemDoPainel(s) {
    const preview = String(s.preview || '');
    return {
      id: s.id,
      trigger: s.trigger,
      label: s.label || '',
      categoria: s.origem === 'pessoal' ? 'Pessoal' : s.categoria || '',
      preview,
      comeco: preview.length > TAMANHO_COMECO ? `${preview.slice(0, TAMANHO_COMECO - 1).trimEnd()}…` : preview,
      favorito: Boolean(s.favorito),
      podeInserir: I.podeInserir(s),
      // Marco 21: com campos, o Inserir abre a janela completa no formulário de preenchimento.
      precisaPreencher: Boolean(s.precisaPreencher),
    };
  }

  /**
   * A lista do painel a partir da lista da Biblioteca (carregarBiblioteca): os itens enxutos e os favoritos na ordem em
   * que foram favoritados.
   */
  function montarListaDoPainel(dadosDaBiblioteca) {
    const itens = (dadosDaBiblioteca.snippets || []).map(itemDoPainel);
    const porId = new Map(itens.map((i) => [i.id, i]));
    const favoritos = (dadosDaBiblioteca.favoritos || []).map((id) => porId.get(id)).filter(Boolean);
    return { itens, favoritos };
  }

  /**
   * Resultados da busca do painel: vazio sem texto (o painel mostra só os favoritos), e no máximo `limite`.
   * (04/12/2026) Os favoritos que combinam com a busca vêm primeiro, na ordem em que foram favoritados; depois os
   * demais, na ordem de sempre. Cada snippet aparece uma vez só. O limite vale depois de ordenar, para nunca cortar
   * um favorito.
   * @param {object[]} itens
   * @param {string} texto
   * @param {{favoritos?: object[], limite?: number}} [opcoes]  favoritos: a lista de montarListaDoPainel, na ordem
   */
  function resultadosDaBusca(itens, texto, { favoritos = [], limite = LIMITE_RESULTADOS } = {}) {
    if (String(texto || '').trim() === '') return [];
    const encontrados = B.filtrarSnippets(itens, { texto });
    const posicaoFavorito = new Map(favoritos.map((f, i) => [f.id, i]));
    const ehFavorito = (i) => posicaoFavorito.has(i.id) || i.favorito;
    const primeiro = encontrados
      .filter(ehFavorito)
      .sort((a, b) => (posicaoFavorito.get(a.id) ?? Infinity) - (posicaoFavorito.get(b.id) ?? Infinity));
    const resto = encontrados.filter((i) => !ehFavorito(i));
    const vistos = new Set();
    return [...primeiro, ...resto].filter((i) => !vistos.has(i.id) && vistos.add(i.id)).slice(0, limite);
  }

  return { LARGURA_PAINEL, ALTURA_PAINEL, ITENS_VISIVEIS, LIMITE_RESULTADOS, posicaoDoPainel, itemDoPainel, montarListaDoPainel, resultadosDaBusca };
});
