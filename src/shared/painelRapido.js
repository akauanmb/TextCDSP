'use strict';

// Painel rápido (Marco 20), puro: a posição junto do ícone, a lista enxuta que a página recebe e os resultados da busca.
// Escrito para rodar no Node (processo principal e testes) e na janela do painel, que o carrega por <script> depois de
// busca.js e inserir.js: no navegador, as funções ficam em window.CDSPPainelRapido.

(function (raiz, fabrica) {
  const ehNode = typeof module === 'object' && module.exports;
  const api = fabrica(ehNode ? require('./busca') : raiz.CDSPBusca, ehNode ? require('./inserir') : raiz.CDSPInserir, ehNode ? require('./arvore') : raiz.CDSPArvore);
  if (ehNode) module.exports = api;
  else raiz.CDSPPainelRapido = api;
})(typeof self !== 'undefined' ? self : this, function (B, I, A) {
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

  // ---------------------------------------------------------------------------
  // Marco 23: o começo do texto COM a formatação (snippets formatados)
  // ---------------------------------------------------------------------------

  // No resumo de uma linha só valem as marcas que não mudam a altura da linha: negrito, itálico, sublinhado, tachado,
  // cor e grifo. Fonte, tamanho e alinhamento ficam de fora; parágrafos, itens de lista e quebras viram um espaço.
  const MARCAS_DO_RESUMO = Object.freeze(['b', 'i', 'u', 's', 'sup']);
  const ESTILOS_DO_RESUMO = Object.freeze(['color', 'background-color']);

  /**
   * O começo de um snippet formatado numa linha só, a partir da árvore limpa da Biblioteca (previewFormatado).
   * Devolve nós { tipo: 'texto', valor } e { tipo: 'elemento', tag: b|i|u|s|span, estilo, filhos }, com no máximo
   * `maximo` caracteres (o corte termina em "…", como o `comeco`). Sem nenhuma marca que valha no resumo, devolve null
   * (a página mostra o `comeco` em texto puro).
   */
  function resumoFormatado(arvore, maximo = TAMANHO_COMECO) {
    if (!Array.isArray(arvore)) return null;
    let restante = maximo;
    let cortou = false;
    let espacoPendente = false; // um espaço que só entra se vier mais texto depois
    let algumTexto = false;
    let temMarca = false;

    function escrever(destino, texto) {
      for (const parte of String(texto).split(/(\s+)/)) {
        if (parte === '') continue;
        if (/^\s+$/.test(parte)) {
          if (algumTexto) espacoPendente = true;
          continue;
        }
        if (restante <= 0) {
          cortou = true;
          return;
        }
        let valor = (espacoPendente ? ' ' : '') + parte;
        espacoPendente = false;
        if (valor.length > restante) {
          valor = valor.slice(0, restante);
          cortou = true;
        }
        restante -= valor.length;
        algumTexto = true;
        const ultimo = destino[destino.length - 1];
        if (ultimo && ultimo.tipo === 'texto') ultimo.valor += valor;
        else destino.push({ tipo: 'texto', valor });
      }
    }

    function percorrer(nos, destino) {
      for (const no of nos || []) {
        if (cortou) return;
        if (!no || typeof no !== 'object') continue;
        if (no.tipo === 'texto') {
          escrever(destino, no.valor);
          continue;
        }
        if (no.tipo !== 'elemento') continue;
        const tag = no.tag;
        // Marco 25: tabela numa linha só: as células separadas por " | ", as linhas por espaço.
        if (tag === 'table' || tag === 'tr') {
          if (algumTexto) espacoPendente = true;
          const filhos = (no.filhos || []).filter((c) => c && c.tipo === 'elemento');
          filhos.forEach((c, k) => {
            if (tag === 'tr' && k > 0 && algumTexto) escrever(destino, ' | ');
            percorrer(tag === 'tr' ? c.filhos : [c], destino);
          });
          if (algumTexto) espacoPendente = true;
          continue;
        }
        if (tag === 'br' || tag === 'p' || tag === 'h2' || tag === 'li' || tag === 'ol' || tag === 'ul') {
          if (algumTexto) espacoPendente = true;
          percorrer(no.filhos, destino);
          if (algumTexto) espacoPendente = true;
          continue;
        }
        let elemento = null;
        if (MARCAS_DO_RESUMO.includes(tag)) {
          elemento = { tipo: 'elemento', tag, estilo: {}, filhos: [] };
        } else if (tag === 'a' && no.atributos && typeof no.atributos.href === 'string') {
          // Marco 24: o link (a página o mostra azul e sublinhado, sem navegar). O endereço vai em `href`.
          elemento = { tipo: 'elemento', tag: 'a', estilo: {}, href: no.atributos.href, filhos: [] };
        } else if (tag === 'span') {
          const estilo = {};
          for (const p of ESTILOS_DO_RESUMO) if (no.estilo && typeof no.estilo[p] === 'string') estilo[p] = no.estilo[p];
          if (Object.keys(estilo).length > 0) elemento = { tipo: 'elemento', tag: 'span', estilo, filhos: [] };
        }
        if (!elemento) {
          percorrer(no.filhos, destino); // tag sem efeito no resumo: só o texto de dentro
          continue;
        }
        // O espaço antes da marca fica fora dela (um sublinhado não começa num espaço).
        if (espacoPendente && restante > 0) {
          espacoPendente = false;
          restante -= 1;
          const ultimo = destino[destino.length - 1];
          if (ultimo && ultimo.tipo === 'texto') ultimo.valor += ' ';
          else destino.push({ tipo: 'texto', valor: ' ' });
        }
        percorrer(no.filhos, elemento.filhos);
        if (elemento.filhos.length > 0) {
          temMarca = true;
          destino.push(elemento);
        }
      }
    }

    const saida = [];
    percorrer(arvore, saida);
    if (!temMarca) return null;
    // Uma marca vazia no fim pode ter deixado um espaço sobrando.
    const fim = saida[saida.length - 1];
    if (fim && fim.tipo === 'texto') {
      fim.valor = fim.valor.trimEnd();
      if (fim.valor === '') saida.pop();
    }
    if (cortou) {
      // O "…" entra no fim do último texto (dentro da marca em que o corte caiu), tirando o espaço antes dele.
      const ultimoTexto = (nos) => {
        const ultimo = nos[nos.length - 1];
        if (!ultimo) return null;
        return ultimo.tipo === 'texto' ? ultimo : ultimoTexto(ultimo.filhos);
      };
      const t = ultimoTexto(saida);
      if (t) t.valor = `${t.valor.slice(0, Math.max(0, t.valor.length - 1)).trimEnd()}…`;
    }
    return saida;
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
      ...(s.filtros ? { filtros: s.filtros } : {}),
      ...(s.temVariaveis ? { resumoDinamico: true } : {}),
      comeco: preview.length > TAMANHO_COMECO ? `${preview.slice(0, TAMANHO_COMECO - 1).trimEnd()}…` : preview,
      // Marco 23: o mesmo começo com negrito, itálico, cor e grifo (null em texto simples ou sem essas marcas).
      comecoFormatado: s.formato === 'html' ? resumoFormatado(s.previewFormatado) : null,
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
    const pastas = [];
    (function percorrer(nos, pai = '') { for (const no of nos) {
      if (no.tipo === 'snippet') continue;
      const pasta = no.pessoal ? 'Pessoal' : no.caminho;
      pastas.push({ tipo: 'pasta', id: `pasta:${A.chaveDe(no)}`, chave: A.chaveDe(no), pasta, pai,
        label: no.nome, categoria: pasta, total: no.total, favorito: false });
      percorrer(no.filhos, pasta);
    } })(A.montarArvore(dadosDaBiblioteca.snippets || [], [], dadosDaBiblioteca.ordem, dadosDaBiblioteca.pastasOficiais));
    const porChave = new Map(pastas.map(p => [p.chave, p]));
    const favoritos = (dadosDaBiblioteca.favoritos || []).map(f => {
      if (f?.tipo !== 'pasta') return porId.get(f);
      const p = porChave.get(f.chave); if (p) p.favorito = true; return p;
    }).filter(Boolean);
    return { itens, favoritos, pastas };
  }

  /**
   * Sem texto nem pasta, mostra só os favoritos. O filtro inclui descendentes
   * e é aplicado antes da classificação e do limite de resultados.
   * Resultados exatos precedem aproximados. Dentro da mesma qualidade, os
   * favoritos vêm primeiro, na ordem de favoritar. Cada snippet aparece uma vez.
   * @param {object[]} itens
   * @param {string} texto
   * @param {{favoritos?: object[], limite?: number, pasta?: string}} [opcoes]  favoritos: a lista de montarListaDoPainel, na ordem
   */
  function resultadosDaBusca(itens, texto, { favoritos = [], limite = LIMITE_RESULTADOS, pasta = '' } = {}) {
    if (String(texto || '').trim() === '' && !pasta) return [];
    const encontrados = B.pesquisarSnippets(itens, { texto, pasta, favoritos: favoritos.map(f => f.id) });
    const vistos = new Set();
    return encontrados.filter(r => !vistos.has(r.snippet.id) && vistos.add(r.snippet.id)).slice(0, limite)
      .map(({ snippet, ...correspondencia }) => ({ ...snippet, correspondencia }));
  }

  return { LARGURA_PAINEL, ALTURA_PAINEL, ITENS_VISIVEIS, LIMITE_RESULTADOS, TAMANHO_COMECO, MARCAS_DO_RESUMO, ESTILOS_DO_RESUMO, posicaoDoPainel, resumoFormatado, itemDoPainel, montarListaDoPainel, resultadosDaBusca };
});
