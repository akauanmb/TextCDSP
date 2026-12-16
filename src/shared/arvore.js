'use strict';

// Árvore da Biblioteca (Marco 10): organiza os snippets em pastas e arquivos.
// Escrito para rodar no Node (testes) e também na janela, que o carrega por <script>:
// no navegador, as funções ficam em window.CDSPArvore. Função pura: só trabalha com dados em memória.
//
// Entrada: a lista de snippets da Biblioteca ({ id, trigger, origem, pasta, categoria, ... }).
//   - oficiais: `pasta` = "Medicamentos/Recursos" (ou "" na raiz) e `categoria` = "Medicamentos/Recursos/agravo"
//   - pessoais (origem "pessoal"): ficam todos na pasta "Pessoal", sem nível de arquivo.
// Saída: nós { tipo, nome, caminho, filhos, total }, com tipo:
//   "pasta"    filhos = pastas, arquivos (ou, na pasta "Pessoal", snippets)
//   "arquivo"  filhos = snippets
//   "snippet"  folha: { tipo, nome (o atalho), caminho (o id), snippet, total: 1 }

(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CDSPArvore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const NOME_PESSOAL = 'Pessoal';
  const SEPARADOR = ' › ';
  // Caminho interno da pasta Pessoal. Não é um nome de pasta possível: ela nunca se confunde com uma pasta
  // oficial que tenha o mesmo nome.
  const CAMINHO_PESSOAL = ':pessoal';
  // Pasta "Favoritos" (Marco 19), no topo. Cada item dela é uma SEGUNDA folha do mesmo snippet, com caminho próprio
  // (":favoritos/<id>"), para a seleção e as setas não confundirem as duas aparições.
  const NOME_FAVORITOS = 'Favoritos';
  const CAMINHO_FAVORITOS = ':favoritos';
  // Ordem manual (Marco 22, src/shared/ordem.js): a chave da raiz, para a ordem das pastas do primeiro nível.
  const CHAVE_RAIZ = ':raiz';

  const comparar = (a, b) => String(a).localeCompare(String(b), 'pt-BR');
  const ultimoNome = (caminho) => caminho.slice(caminho.lastIndexOf('/') + 1);

  /** "Medicamentos › contestacao" (oficial) ou "Pessoal". Usado na busca e nos detalhes. */
  function caminhoDoSnippet(snippet) {
    if (snippet.origem === 'pessoal') return NOME_PESSOAL;
    const categoria = String(snippet.categoria || '');
    return (categoria.startsWith('Tópicos/') ? categoria.replace(/\/Atalhos?$/i, '') : categoria).split('/').join(SEPARADOR);
  }

  /** Identifica um nó entre os outros: pasta e arquivo podem ter o mesmo caminho ("Medicamentos"). */
  const chaveDe = (no) => `${no.tipo}:${no.caminho}`;

  /**
   * A chave de um item na ordem manual (Marco 22). Pasta e arquivo: a mesma de chaveDe. Atalho: o arquivo e o atalho
   * ORIGINAL (o do oficial, mesmo que a pessoa o tenha trocado), como nos favoritos; o id muda quando a lista muda.
   */
  function chaveDeOrdem(no) {
    if (no.chaveOriginal && no.tipo !== 'snippet') return no.chaveOriginal;
    if (no.tipo !== 'snippet') return chaveDe(no);
    const s = no.snippet;
    const trigger = s.origem === 'pessoal' ? s.trigger : s.triggerOriginal || s.trigger;
    return `snippet:${s.arquivo}::${trigger}`;
  }

  /**
   * Aplica a ordem guardada de uma pasta: os itens guardados primeiro, na ordem guardada; os outros (um atalho novo de
   * uma atualização, por exemplo) depois, na ordem em que já estavam (a alfabética). Altera a lista recebida.
   */
  function aplicarOrdem(filhos, chaves) {
    if (!Array.isArray(chaves) || chaves.length === 0) return filhos;
    const posicao = new Map(chaves.map((c, i) => [c, i]));
    const original = new Map(filhos.map((f, i) => [f, i]));
    const lugar = (f) => (posicao.has(chaveDeOrdem(f)) ? posicao.get(chaveDeOrdem(f)) : Infinity);
    filhos.sort((a, b) => lugar(a) - lugar(b) || original.get(a) - original.get(b));
    return filhos;
  }

  function folha(snippet) {
    return { tipo: 'snippet', nome: snippet.trigger, caminho: snippet.id, snippet, filhos: [], total: 1 };
  }

  // Pastas antes dos arquivos, cada grupo em ordem pt-BR; atalhos em ordem de atalho. Depois, a ordem manual da pasta,
  // se houver (Marco 22). Calcula os totais.
  function ordenarEContar(no, ordem, chave) {
    if (no.tipo === 'snippet') return no.total;
    no.filhos.sort((a, b) => {
      const peso = (n) => (n.tipo === 'pasta' ? 0 : n.tipo === 'arquivo' ? 1 : 2);
      return peso(a) - peso(b) || comparar(a.nome, b.nome) || comparar(a.caminho, b.caminho);
    });
    if (chave) aplicarOrdem(no.filhos, ordem[chave]);
    no.total = no.filhos.reduce((soma, filho) => soma + ordenarEContar(filho, ordem, chaveDe(filho)), 0);
    return no.total;
  }

  /**
   * @param {object[]} snippets
   * @param {string[]} [idsFavoritos]  ids dos favoritos, na ordem em que foram favoritados
   * @param {Object<string, string[]>} [ordem]  a ordem manual (Marco 22): chave da pasta → chaves dos filhos
   * @returns {object[]} nós do primeiro nível: "Favoritos" (se houver, sempre no topo), pastas, arquivos da raiz e
   *   "Pessoal" (por último, se a ordem manual não disser outra coisa)
   */
  function montarArvore(snippets, idsFavoritos = [], ordem = {}, pastasOficiais = []) {
    const ordemValida = ordem && typeof ordem === 'object' ? ordem : {};
    const topo = { filhos: [] };
    const pastas = new Map(); // caminho da pasta -> nó
    const arquivos = new Map(); // categoria -> nó
    const pessoais = [];

    function pastaNo(caminho) {
      if (caminho === '') return topo;
      if (pastas.has(caminho)) return pastas.get(caminho);
      const pai = pastaNo(caminho.includes('/') ? caminho.slice(0, caminho.lastIndexOf('/')) : '');
      const no = { tipo: 'pasta', nome: ultimoNome(caminho), caminho, filhos: [], total: 0 };
      pai.filhos.push(no);
      pastas.set(caminho, no);
      return no;
    }

    for (const caminho of pastasOficiais || []) if (typeof caminho === 'string' && caminho.startsWith('Tópicos/') && !caminho.split('/').some(p => !p || p === '.' || p === '..')) pastaNo(caminho);
    for (const s of snippets || []) {
      if (s.origem === 'pessoal') {
        pessoais.push(folha(s));
        continue;
      }
      // Atalhos.yml é o armazenamento do grupo, não uma pasta adicional da Biblioteca.
      if ((s.pasta === 'Tópicos' || String(s.pasta || '').startsWith('Tópicos/')) && /^Atalhos?$/i.test(ultimoNome(s.categoria))) {
        pastaNo(s.pasta).filhos.push(folha(s));
        continue;
      }
      let arquivo = arquivos.get(s.categoria);
      if (!arquivo) {
        arquivo = { tipo: 'arquivo', nome: ultimoNome(s.categoria), caminho: s.categoria, filhos: [], total: 0 };
        arquivos.set(s.categoria, arquivo);
        pastaNo(s.pasta || '').filhos.push(arquivo);
      }
      arquivo.filhos.push(folha(s));
    }

    ordenarEContar(topo, ordemValida, null);
    const nos = topo.filhos;
    if (pessoais.length > 0) {
      const pessoal = { tipo: 'pasta', nome: NOME_PESSOAL, caminho: CAMINHO_PESSOAL, pessoal: true, filhos: pessoais, total: 0 };
      ordenarEContar(pessoal, ordemValida, chaveDe(pessoal));
      nos.push(pessoal);
    }
    aplicarOrdem(nos, ordemValida[CHAVE_RAIZ]);
    // Favoritos: na ordem em que foram favoritados (sem reordenar), escondida quando vazia.
    const porId = new Map((snippets || []).map((s) => [s.id, s]));
    const porChave = new Map();
    (function indexar(lista) { for (const no of lista) {
      if (no.tipo !== 'snippet') { porChave.set(chaveDe(no), no); indexar(no.filhos); }
    } })(nos);
    const marcadas = new Set((idsFavoritos || []).filter(f => f?.tipo === 'pasta').map(f => f.chave));
    for (const [chave, no] of porChave) if (marcadas.has(chave)) no.favorito = true;
    function referencia(no, prefixo) {
      return { ...no, referencia: true, chaveOriginal: chaveDe(no), caminhoOriginal: no.caminho,
        caminho: `${prefixo}/${chaveDe(no)}`, filhos: no.filhos.map(f => referencia(f, `${prefixo}/${chaveDe(no)}`)) };
    }
    const favoritos = (idsFavoritos || []).map(f => {
      if (f?.tipo === 'pasta') return porChave.has(f.chave) ? referencia(porChave.get(f.chave), CAMINHO_FAVORITOS) : null;
      return porId.has(f) ? { ...folha(porId.get(f)), caminho: `${CAMINHO_FAVORITOS}/${f}`, favorito: true } : null;
    }).filter(Boolean);
    if (favoritos.length > 0) {
      nos.unshift({ tipo: 'pasta', nome: NOME_FAVORITOS, caminho: CAMINHO_FAVORITOS, favoritos: true, filhos: favoritos, total: favoritos.length });
    }
    return nos;
  }

  /**
   * Linhas que aparecem na lista, em ordem: um nó só mostra os filhos quando está aberto.
   * @param {object[]} nos  resultado de montarArvore
   * @param {(chave: string) => boolean} estaAberto
   * @returns {{no: object, chave: string, nivel: number, paiChave: string|null, aberto: boolean|null}[]}
   *   `aberto` é null nas folhas (snippets)
   */
  function linhasVisiveis(nos, estaAberto) {
    const linhas = [];
    (function percorrer(lista, nivel, paiChave) {
      for (const no of lista) {
        const chave = chaveDe(no);
        const ehFolha = no.tipo === 'snippet';
        const aberto = ehFolha ? null : Boolean(estaAberto(chave));
        linhas.push({ no, chave, nivel, paiChave, aberto });
        if (aberto) percorrer(no.filhos, nivel + 1, chave);
      }
    })(nos, 0, null);
    return linhas;
  }

  /**
   * Chaves das pastas e arquivos que contêm o snippet (para abri-los ao mostrar o snippet escolhido). Sempre a pasta de
   * ORIGEM: a pasta "Favoritos" não entra (o snippet também está lá, mas o lugar dele é a pasta de origem).
   */
  function chavesDosAncestrais(nos, idDoSnippet) {
    let achado = null;
    (function procurar(lista, caminho) {
      for (const no of lista) {
        if (achado) return;
        if (no.favoritos) continue;
        if (no.tipo === 'snippet') {
          if (no.caminho === idDoSnippet) achado = caminho;
        } else {
          procurar(no.filhos, [...caminho, chaveDe(no)]);
        }
      }
    })(nos, []);
    return achado || [];
  }

  return { montarArvore, linhasVisiveis, chavesDosAncestrais, chaveDe, chaveDeOrdem, aplicarOrdem, caminhoDoSnippet, NOME_PESSOAL, NOME_FAVORITOS, SEPARADOR, CHAVE_RAIZ };
});
