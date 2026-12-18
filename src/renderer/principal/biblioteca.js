'use strict';

// Seção Biblioteca da janela principal. Só fala com o processo principal pelo objeto window.textcdsp (preload).
// Todo texto vindo de fora entra na página por textContent (nunca como HTML).

(function () {
  const { api, $, el, irParaSecao, secaoAtiva } = window.CDSPComum;
  const { listarPastas, origemDoSnippet, pertenceAPasta } = window.CDSPBusca;
  const { montarArvore, linhasVisiveis, chavesDosAncestrais, chaveDe, chaveDeOrdem, caminhoDoSnippet, NOME_FAVORITOS, SEPARADOR, CHAVE_RAIZ } = window.CDSPArvore;
  const { podeInserir, MENSAGEM_NAO_INSERIVEL } = window.CDSPInserir;
  const { criarEditor } = window.CDSPEditor;
  const { TAGS_PERMITIDAS, PROPRIEDADES_PERMITIDAS, PROPRIEDADES_PARAGRAFO, normalizarCor, normalizarAlinhamento, normalizarRecuo, normalizarFonte, normalizarTamanho, normalizarEndereco, normalizarBorda, normalizarLadoDaBorda, LADOS_DA_BORDA } = window.CDSPFormatacao;

  const ROTULO_TIPO = {
    texto: 'Texto',
    formatado: 'Texto formatado',
    formulario: 'Formulário',
    escolha: 'Escolha',
    data: 'Data',
    misto: 'Misto',
  };
  const ROTULO_CAMPO = {
    texto: 'Texto curto',
    'texto-longo': 'Texto longo',
    lista: 'Lista de opções',
    escolha: 'Escolha de parágrafo',
  };

  // Texto formatado (Marco 15): monta a árvore que o processo principal já limpou, elemento por elemento. Nunca usa
  // innerHTML. Confere de novo na página (tags e estilos da lista) e aplica o estilo pelo CSSOM (elemento.style), que
  // a Content-Security-Policy da janela (style-src 'self', sem 'unsafe-inline') permite.
  function valorDeEstilo(propriedade, valor) {
    if (propriedade === 'text-align') return normalizarAlinhamento(valor);
    if (propriedade === 'margin-left') return normalizarRecuo(valor);
    // ESPANSO-NOTAS P23: cada lado da borda do parágrafo, sempre 1px solid #rrggbb.
    if (LADOS_DA_BORDA.includes(propriedade)) return normalizarLadoDaBorda(valor);
    if (propriedade === 'color' || propriedade === 'background-color') return normalizarCor(valor);
    if (propriedade === 'font-family') return normalizarFonte(valor);
    if (propriedade === 'font-size') {
      const pt = normalizarTamanho(valor);
      return pt ? `${pt}pt` : null;
    }
    return null;
  }

  function montarFormatado(nos, pai) {
    for (const no of nos || []) {
      if (!no || typeof no !== 'object') continue;
      if (no.tipo === 'texto') {
        pai.append(document.createTextNode(String(no.valor)));
      } else if (no.tipo === 'elemento' && no.tag === 'a') {
        // Marco 24: o link aparece (azul, sublinhado, endereço ao passar o mouse), mas na janela não abre nada:
        // é um span, não um <a> navegável.
        const e = document.createElement('span');
        e.className = 'link';
        const endereco = no.atributos ? normalizarEndereco(no.atributos.href) : null;
        if (endereco) e.title = endereco;
        montarFormatado(no.filhos, e);
        pai.append(e);
      } else if (no.tipo === 'elemento' && TAGS_PERMITIDAS.includes(no.tag)) {
        const e = document.createElement(no.tag);
        // Marco 25: a borda da célula, conferida de novo (sempre 1px solid #rrggbb).
        if ((no.tag === 'td' || no.tag === 'th') && no.estilo && typeof no.estilo.border === 'string') {
          const borda = normalizarBorda({ border: no.estilo.border });
          if (borda) e.style.setProperty('border', borda);
        }
        if ((no.tag === 'span' || no.tag === 'p' || no.tag === 'h2') && no.estilo && typeof no.estilo === 'object') {
          for (const propriedade of no.tag === 'p' || no.tag === 'h2' ? PROPRIEDADES_PARAGRAFO : PROPRIEDADES_PERMITIDAS) {
            const valor = typeof no.estilo[propriedade] === 'string' ? valorDeEstilo(propriedade, no.estilo[propriedade]) : null;
            if (valor) e.style.setProperty(propriedade, valor);
          }
        }
        montarFormatado(no.filhos, e);
        pai.append(e);
      }
    }
    return pai;
  }

  const detalhes = new Map();
  let detalheEmCarga = null, numeroDetalhe = 0, erroDetalhe = null;
  let dados = { snippets: [], favoritos: [], erroPessoal: null, atualizadoEmTexto: null, prefixosTrigger: [], exemploAtalho: '' };

  // Ajuda do campo Atalho. A lista de caracteres vem do processo principal (validador.js), que é a única fonte dela.
  function ajudaDoAtalho() {
    const lista = dados.prefixosTrigger.join(' ');
    const exemplo = dados.exemploAtalho ? ` Exemplo: ${dados.exemploAtalho}` : '';
    return `Comece com um destes caracteres: ${lista}, seguido de 2 a 30 letras minúsculas sem acento ou números.${exemplo}`;
  }
  // Árvore (Marco 10). Começa tudo fechado; o que a pessoa abre fica lembrado enquanto a janela existir,
  // inclusive quando a lista é relida por "biblioteca:mudou".
  let arvore = [];
  let linhas = []; // as linhas que aparecem na lista agora (árvore, ou resultados da busca)
  const abertos = new Set(); // chaves das pastas e arquivos abertos
  let modoBusca = false; // com texto na busca, a árvore vira uma lista plana dos resultados
  let cursor = null; // chave da linha marcada (pasta, arquivo ou snippet)
  let selecionadoId = null; // id do snippet marcado; null quando o cursor está numa pasta ou arquivo
  // origem: "pessoal" (padrão) ou "oficial" (ajuste local, Marco 17: id do snippet e o retrato inicial, para saber se nada mudou)
  let formulario = null; // { modo: "criar"|"editar", origem, id, triggerOriginal, valores, inicial, erros, arquivoInvalido }
  // Marco 21: o formulário de preenchimento do Inserir. valores: { chave: texto } e { chave: posição da opção }.
  let preenchendo = null; // { id, trigger, label, campos, valores }
  let confirmandoExclusao = false;
  let remocaoPasta = null;
  let removendoPasta = false;
  let confirmandoLimparFavoritos = false;
  let mensagem = { texto: '', tipo: '' };
  let consultaUso = null;
  let snippetsPerfil = [], arvoreCompleta = [], assinaturaArvore = null, assinaturaDados = null, assinaturaConteudo = null, assinaturaSetores = null;
  function montarArvorePerfil() {
    const assinatura = JSON.stringify([assinaturaConteudo, dados.favoritos, dados.ordem, dados.pastasOficiais, dados.perfil?.setores, Boolean(consultaUso)]);
    if (assinatura === assinaturaArvore) return;
    assinaturaArvore = assinatura;
    arvoreCompleta = montarArvore(dados.snippets, dados.favoritos || [], dados.ordem || {}, dados.pastasOficiais || []);
    if (consultaUso) { arvore = arvoreCompleta; return; }
    arvore = montarArvore(snippetsPerfil, dados.favoritos || [], dados.ordem || {},
      (dados.pastasOficiais || []).filter(p => window.CDSPPerfil.caminhoVisivel(p, dados.perfil))).filter(n => !n.favoritos);
    const favoritos = arvoreCompleta.find(n => n.favoritos);
    if (favoritos) arvore.unshift(favoritos);
  }
  const filtrosUI = window.CDSPControlesFiltros.criar({ raiz: $('filtros-combinados'), campoBusca: $('busca'),
    campoPasta: $('filtro-pasta'), obterSnippets: () => consultaUso ? dados.snippets : snippetsPerfil, obterFavoritos: () => dados.favoritos || [], aoMudar: aoMudarBusca });

  // Troca o conteúdo do painel. Aceita listas e ignora vazios (replaceChildren transformaria null em "null").
  function mostrarNoPainel(...nos) {
    $('painel').replaceChildren(...nos.flat().filter((no) => no !== null && no !== undefined && no !== false));
  }

  const selecionado = () => {
    const s = dados.snippets.find(s => s.id === selecionadoId);
    return s ? { ...detalhes.get(s.id), ...s } : null;
  };
  function solicitarDetalhes(s) {
    const versao = dados.versaoCatalogo, chave = s.id + ':' + versao;
    if (detalheEmCarga?.chave === chave || erroDetalhe?.chave === chave) return;
    const numero = ++numeroDetalhe;
    detalheEmCarga = { chave, numero };
    const atual = () => numero === numeroDetalhe && selecionadoId === s.id && dados.versaoCatalogo === versao;
    api.lerDetalhes({ id: s.id, ...(versao === undefined ? {} : { versaoCatalogo: versao }) }).then(async r => {
      if (!atual()) return;
      if (!r.ok) {
        if (r.mudou) { detalheEmCarga = null; await recarregar(); return; }
        throw Error(r.mensagem || 'Não foi possível carregar o texto.');
      }
      if (versao !== undefined && r.versaoCatalogo !== versao) return;
      detalhes.set(s.id, r.snippet);
      if (detalhes.size > 20) detalhes.delete(detalhes.keys().next().value);
      erroDetalhe = null;
      if (!formulario && !preenchendo) renderPainel();
    }).catch(erro => {
      if (!atual()) return;
      erroDetalhe = { chave, mensagem: erro.message || 'Não foi possível carregar o texto.' };
      if (!formulario && !preenchendo) renderPainel();
    }).finally(() => { if (detalheEmCarga?.numero === numero) detalheEmCarga = null; });
  }

  function definirMensagem(texto, tipo) {
    mensagem = { texto: texto || '', tipo: tipo || '' };
    const e = $('mensagem');
    if (e) {
      e.textContent = mensagem.texto;
      e.className = `mensagem ${mensagem.tipo}`;
    }
  }

  // ---------------------------------------------------------------------
  // Lista, filtro e rodapé
  // ---------------------------------------------------------------------

  const chaveDoSnippet = (id) => chaveDe({ tipo: 'snippet', caminho: id });
  const indiceDoCursor = () => linhas.findIndex((l) => l.chave === cursor);
  const linhaDoCursor = () => linhas.find((l) => l.chave === cursor) || null;

  // Uma linha da lista. Pastas e arquivos têm seta e o total de snippets; os snippets mostram atalho e nome.
  // Na busca (lista plana), cada resultado mostra também o caminho: "Medicamentos › contestacao".
  function criarItem(linha) {
    const { no, chave, nivel, aberto } = linha;
    const arrastavel = podeArrastar(linha);
    const comum = {
      role: 'treeitem',
      'aria-level': String(nivel + 1),
      'aria-selected': chave === cursor ? 'true' : 'false',
      'data-chave': chave,
      draggable: arrastavel ? 'true' : false,
      aoClicar: () => cliqueNaLinha(chave),
    };
    // A alça da ordem manual (Marco 22): segurar e arrastar. Pelo teclado, Alt+↑ e Alt+↓.
    const alca = arrastavel
      ? el('span', { classe: 'alca', 'aria-hidden': 'true', title: 'Segure e arraste para mudar a ordem (ou Alt+↑ e Alt+↓)', texto: '⠿', aoClicar: (e) => e.stopPropagation() })
      : null;
    if (no.tipo === 'snippet') {
      const s = no.snippet;
      const origem = origemDoSnippet(s);
      return el('li', { ...comum, classe: `item-snippet n${nivel}` },
        alca,
        el('div', { classe: 'item-texto' },
          el('span', { classe: 'item-nome', texto: s.label }),
          el('span', { classe: 'item-trigger', texto: s.trigger }),
          el('div', { classe: 'item-origem', title: origem.caminho },
            el('span', { classe: `marcador-origem ${origem.tipo}`, texto: origem.rotulo }),
            modoBusca ? el('span', { classe: 'item-caminho', texto: origem.caminho }) : null),
          linha.correspondencia?.aproximada ? el('span', { classe: 'correspondencia-aproximada', texto: 'Correspondência aproximada' }) : null),
        // Fora da ordem do Tab: pelo teclado, o Ctrl+D favorita o snippet marcado.
        botaoEstrela(s, { tabindex: '-1' }));
    }
    return el('li', { ...comum, 'aria-expanded': aberto ? 'true' : 'false', classe: `no no-${no.tipo} n${nivel}` },
      alca,
      el('span', { classe: 'seta', 'aria-hidden': 'true', texto: aberto ? '▾' : '▸' }),
      el('span', { classe: 'no-nome', texto: no.nome }),
      el('span', { classe: 'no-total', texto: String(no.total) }),
      no.favoritos ? null : botaoEstrela(no, { tabindex: '-1' }));
  }

  // Favoritar (Marco 19): só a estrela. Vazia (☆) quando não é favorito; amarela (★) quando é.
  // O clique não marca a linha nem abre os detalhes: só favorita ou desfavorita.
  function botaoEstrela(s, extras = {}) {
    const nome = s.trigger || s.nome;
    const acao = s.favorito ? `Tirar ${nome} dos favoritos` : `Favoritar ${nome}`;
    return el('button', {
      ...extras,
      type: 'button',
      classe: `estrela${s.favorito ? ' favorito' : ''}`,
      'aria-pressed': s.favorito ? 'true' : 'false',
      'aria-label': acao,
      title: `${acao} (Ctrl+D)`,
      aoClicar: (evento) => {
        evento.stopPropagation();
        alternarFavorito(s);
      },
    }, s.favorito ? '★' : '☆');
  }

  const listaVirtual = window.CDSPListaVirtual.criar({ raiz: $('lista'), chave: l => l.chave,
    estimar: l => l.no.tipo === 'snippet' ? 85 : 44,
    assinar: l => JSON.stringify([l.no.tipo, l.nivel, modoBusca, podeArrastar(l), l.no.nome, l.no.snippet?.label,
      l.no.snippet?.trigger, l.no.snippet?.categoria, l.no.snippet?.origem, Boolean(l.correspondencia?.aproximada)]),
    criarNo: criarItem, obterAtivo: () => cursor, obterFixos: () => arrastando ? [arrastando.chave] : [],
    criarVazio: texto => el('li', { classe: 'vazio-lista', role: 'presentation', texto }),
    atualizarNo: (no, l) => {
      const atributo = (k, v) => { if (no.getAttribute(k) !== String(v)) no.setAttribute(k, String(v)); };
      atributo('aria-selected', l.chave === cursor); atributo('aria-posinset', l.posicao); atributo('aria-setsize', l.tamanho);
      if (l.no.tipo !== 'snippet') atributo('aria-expanded', Boolean(l.aberto));
      const item = l.no.snippet || l.no, estrela = no.querySelector('button.estrela');
      if (estrela) {
        const nome = item.trigger || item.nome, acao = item.favorito ? `Tirar ${nome} dos favoritos` : `Favoritar ${nome}`;
        if (estrela.textContent !== (item.favorito ? '★' : '☆')) estrela.textContent = item.favorito ? '★' : '☆';
        estrela.classList.toggle('favorito', Boolean(item.favorito)); estrela.setAttribute('aria-pressed', String(Boolean(item.favorito)));
        estrela.setAttribute('aria-label', acao); estrela.title = acao + ' (Ctrl+D)';
      }
      const total = no.querySelector('.no-total'); if (total && total.textContent !== String(l.no.total)) total.textContent = String(l.no.total);
      const seta = no.querySelector('.seta'); if (seta) seta.textContent = l.aberto ? '▾' : '▸';
    } });
  let ultimoCursorRenderizado = null;
  function renderLista() {
    listaVirtual.definir(linhas, { garantir: cursor !== ultimoCursorRenderizado ? cursor : null,
      mensagemVazia: dados.snippets.length === 0 ? 'Nenhum snippet ainda.' : 'Nenhum snippet encontrado.' });
    ultimoCursorRenderizado = cursor;
  }

  function renderRodape() {
    const total = dados.snippets.length;
    const partes = [`${total} ${total === 1 ? 'snippet' : 'snippets'}`];
    if (dados.atualizadoEmTexto) partes.push(`atualizado em ${dados.atualizadoEmTexto}`);
    if (dados.erroOrdem) partes.push(dados.erroOrdem);
    $('rodape').textContent = partes.join(', ');
  }

  function renderFaixa() {
    const faixa = $('faixa-arquivo');
    faixa.hidden = !dados.erroPessoal;
    $('faixa-arquivo-texto').textContent = dados.erroPessoal ? dados.erroPessoal.mensagem : '';
    // Aspas e símbolos gravados como "&ldquo;" (defeito antigo ao colar): a pessoa decide corrigir.
    const n = dados.simbolosComDefeito || 0;
    $('faixa-simbolos').hidden = n === 0;
    $('faixa-simbolos-texto').textContent = n === 0 ? '' : `${n === 1 ? 'Um atalho seu tem' : `${n} atalhos seus têm`} aspas ou símbolos com defeito (aparece "&ldquo;" no lugar de “). Clique em Corrigir para consertar.`;
  }

  async function corrigirSimbolos() {
    const botao = $('faixa-simbolos-corrigir');
    botao.disabled = true;
    try {
      const r = await api.corrigirSimbolos();
      if (r.ok) definirMensagem(r.corrigidos === 1 ? 'Um atalho foi corrigido.' : `${r.corrigidos} atalhos foram corrigidos.`, '');
      else definirMensagem(r.mensagem || 'Não foi possível corrigir os atalhos.', 'erro');
      await recarregar();
    } catch {
      definirMensagem('Não foi possível corrigir os atalhos. Tente de novo.', 'erro');
    } finally {
      botao.disabled = false;
    }
  }

  // Monta as linhas visíveis: a árvore (só o que está aberto) ou, com texto na busca, os resultados em lista plana.
  function reconstruirLinhas() {
    document.querySelector('#secao-biblioteca .busca').hidden = Boolean(consultaUso);
    $('retorno-meu-uso').hidden = !consultaUso;
    const avaliacao = filtrosUI.atualizar();
    const texto = $('busca').value;
    const pasta = $('filtro-pasta').value;
    modoBusca = texto.trim() !== '' || pasta !== '' || filtrosUI.temExtras();
    // Na busca, a lista é plana: não há pastas para abrir ou fechar.
    $('expandir-todos').disabled = modoBusca;
    $('recolher-todos').disabled = modoBusca;
    if (modoBusca) {
      linhas = window.CDSPPerfil.priorizar(avaliacao.resultados, dados.perfil).map(({ snippet: s, ...correspondencia }) => {
        const no = { tipo: 'snippet', nome: s.trigger, caminho: s.id, snippet: s };
        return { no, chave: chaveDe(no), nivel: 0, paiChave: null, aberto: null, correspondencia };
      });
    } else {
      linhas = linhasVisiveis(arvore, (chave) => abertos.has(chave));
    }
    const totais = new Map(), posicoes = new Map();
    for (const l of linhas) totais.set(l.paiChave, (totais.get(l.paiChave) || 0) + 1);
    for (const l of linhas) { l.posicao = (posicoes.get(l.paiChave) || 0) + 1; posicoes.set(l.paiChave, l.posicao); l.tamanho = totais.get(l.paiChave); }
    $('total-resultados').textContent = modoBusca ? `${linhas.length} ${linhas.length === 1 ? 'resultado' : 'resultados'}` : '';
  }

  // Marca um snippet (ou nenhum). Trocar de snippet apaga a mensagem e a confirmação de exclusão do anterior.
  // `chave`: a linha marcada. Um favorito aparece em duas linhas (Favoritos e a pasta de origem), com o mesmo id.
  function marcarSnippet(id, chave) {
    if (id !== selecionadoId) {
      const anterior = dados.snippets.find(s => s.id === selecionadoId);
      if (anterior?.temVariaveis) detalhes.delete(anterior.id);
      numeroDetalhe++; detalheEmCarga = null; erroDetalhe = null;
      confirmandoExclusao = false;
      preenchendo = null;
      definirMensagem('');
    }
    selecionadoId = id;
    cursor = id ? chave || chaveDoSnippet(id) : null;
  }

  // Relê as linhas e acerta a marcação. Na busca, mantém o snippet marcado se ele ainda for um resultado;
  // senão, marca o primeiro resultado. Na árvore, não escolhe nada sozinho.
  function atualizarLista() {
    reconstruirLinhas();
    const chaveDoSelecionado = selecionadoId ? chaveDoSnippet(selecionadoId) : null;
    const visivel = (chave) => linhas.some((l) => l.chave === chave);
    if (modoBusca) {
      if (visivel(chaveDoSelecionado)) cursor = chaveDoSelecionado;
      else marcarSnippet(linhas.length > 0 ? linhas[0].no.snippet.id : null);
    } else if (selecionadoId && cursor && visivel(cursor)) {
      // O cursor continua onde estava (a linha do favorito ou a da pasta de origem).
    } else if (chaveDoSelecionado && visivel(chaveDoSelecionado)) {
      cursor = chaveDoSelecionado;
    } else if (cursor && !visivel(cursor)) {
      cursor = null;
    }
    renderLista();
    // Com um formulário aberto, a lista muda sem redesenhar o painel (não perde o que foi digitado nem o cursor).
    if (!formulario && !preenchendo) renderPainel();
  }

  // A busca mudou. Ao esvaziá-la, a árvore volta com as pastas do snippet marcado abertas, para ele continuar à vista.
  function aoMudarBusca() {
    if (modoBusca && $('busca').value.trim() === '' && !$('filtro-pasta').value && selecionadoId) {
      for (const chave of chavesDosAncestrais(arvore, selecionadoId)) abertos.add(chave);
    }
    atualizarLista();
  }

  // Leva o cursor a uma linha visível. Snippet: mostra os detalhes. Pasta ou arquivo: mostra o resumo.
  function irParaChave(chave) {
    remocaoPasta = null;
    confirmandoLimparFavoritos = false;
    const linha = linhas.find((l) => l.chave === chave);
    if (!linha) return;
    if (linha.no.tipo === 'snippet') {
      if (linha.no.snippet.id === selecionadoId && chave === cursor && !formulario) return;
      marcarSnippet(linha.no.snippet.id, chave);
    } else {
      marcarSnippet(null);
      cursor = chave;
    }
    formulario = null;
    preenchendo = null;
    confirmandoExclusao = false;
    renderLista();
    renderPainel();
  }

  function alternarAberto(chave, abrir) {
    const abrirDeFato = abrir === undefined ? !abertos.has(chave) : abrir;
    if (abrirDeFato) abertos.add(chave);
    else abertos.delete(chave);
    reconstruirLinhas();
  }

  function cliqueNaLinha(chave) {
    const linha = linhas.find((l) => l.chave === chave);
    if (!linha) return;
    if (linha.no.tipo === 'snippet') {
      irParaChave(chave);
      return;
    }
    alternarAberto(chave);
    // Com o formulário aberto, abrir ou fechar uma pasta só mexe na lista: não descarta o que foi digitado.
    if (formulario) renderLista();
    else irParaChave(chave);
  }

  // "Expandir todos" e "Recolher todos": abre ou fecha todas as pastas e arquivos da árvore (inclusive Favoritos e
  // Pessoal). Ao recolher, o cursor que estava dentro de uma pasta some da vista (o atalho continua marcado).
  function chavesDasPastas(nos, acumulado = []) {
    for (const no of nos) {
      if (no.tipo === 'snippet') continue;
      acumulado.push(chaveDe(no));
      chavesDasPastas(no.filhos, acumulado);
    }
    return acumulado;
  }

  function expandirOuRecolherTodos(abrir) {
    if (modoBusca) return;
    if (abrir) for (const chave of chavesDasPastas(arvore)) abertos.add(chave);
    else abertos.clear();
    atualizarLista();
  }

  // ---------------------------------------------------------------------
  // Ordem manual (Marco 22): arrastar pela alça, ou Alt+↑ e Alt+↓
  // ---------------------------------------------------------------------

  // Só entre vizinhos (a mesma pasta ou o mesmo arquivo). A pasta Favoritos fica sempre no topo; os favoritos dentro
  // dela se arrastam. Na busca, a lista é plana e não há ordem para mudar.
  function podeArrastar(linha) {
    return Boolean(linha) && !modoBusca && !linha.no.favoritos && !(linha.no.referencia && linha.paiChave !== 'pasta::favoritos');
  }
  const irmaos = (pai) => linhas.filter((l) => l.paiChave === pai && !l.no.favoritos);

  // A página manda a pasta e TODOS os filhos na ordem nova; o processo principal confere e grava.
  async function gravarOrdem(pai, nos) {
    try {
      const r = await api.moverOrdem({ pai: pai || CHAVE_RAIZ, filhos: nos.map(chaveDeOrdem) });
      if (!r.ok) definirMensagem(r.mensagem || 'Não foi possível mudar a ordem.', 'erro');
      await recarregar();
    } catch {
      definirMensagem('Não foi possível mudar a ordem. Tente de novo.', 'erro');
    }
  }

  // Põe a linha `chave` antes (ou depois) da linha `alvo`, se as duas forem vizinhas.
  function moverLinha(chave, alvo, depois) {
    const origem = linhas.find((l) => l.chave === chave);
    const destino = linhas.find((l) => l.chave === alvo);
    if (!podeArrastar(origem) || !podeArrastar(destino) || origem.paiChave !== destino.paiChave || chave === alvo) return;
    const antes = irmaos(origem.paiChave).map((l) => l.no);
    const nova = antes.filter((n) => n !== origem.no);
    nova.splice(nova.indexOf(destino.no) + (depois ? 1 : 0), 0, origem.no);
    if (nova.every((n, i) => n === antes[i])) return;
    gravarOrdem(origem.paiChave, nova);
  }

  function moverComTeclado(passo) {
    const linha = linhaDoCursor();
    if (!podeArrastar(linha)) return;
    const lista = irmaos(linha.paiChave);
    const vizinho = lista[lista.findIndex((l) => l.chave === linha.chave) + passo];
    if (vizinho) moverLinha(linha.chave, vizinho.chave, passo > 0);
  }

  // Arrastar só começa pela alça: o resto da linha continua clicável como sempre.
  let arrasteDaAlca = false;
  let arrastando = null; // { chave, pai }
  let quadroArraste = null, passoArraste = 0;
  function pararRolagemArraste() {
    passoArraste = 0; if (quadroArraste !== null) cancelAnimationFrame(quadroArraste); quadroArraste = null;
  }
  function rolarArraste() {
    quadroArraste = null;
    if (!arrastando || !passoArraste) return;
    $('lista').scrollTop += passoArraste; listaVirtual.atualizar();
    quadroArraste = requestAnimationFrame(rolarArraste);
  }
  const linhaDoEvento = (evento) => {
    const li = evento.target instanceof Element ? evento.target.closest('li[data-chave]') : null;
    return li ? { li, linha: linhas.find((l) => l.chave === li.dataset.chave) } : null;
  };
  function limparMarcas() {
    for (const li of $('lista').querySelectorAll('.soltar-antes, .soltar-depois, .arrastando')) li.classList.remove('soltar-antes', 'soltar-depois', 'arrastando');
  }

  $('lista').addEventListener('pointerdown', (e) => {
    arrasteDaAlca = e.target instanceof Element && Boolean(e.target.closest('.alca'));
  });
  document.addEventListener('pointerup', () => {
    arrasteDaAlca = false;
  });
  $('lista').addEventListener('dragstart', (e) => {
    const achado = linhaDoEvento(e);
    if (!arrasteDaAlca || !achado || !podeArrastar(achado.linha)) {
      e.preventDefault();
      return;
    }
    arrastando = { chave: achado.linha.chave, pai: achado.linha.paiChave };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', achado.linha.no.nome);
    achado.li.classList.add('arrastando');
  });
  $('lista').addEventListener('dragover', (e) => {
    if (arrastando) {
      const visor = $('lista').getBoundingClientRect();
      passoArraste = e.clientY < visor.top + 32 ? -12 : e.clientY > visor.bottom - 32 ? 12 : 0;
      if (passoArraste && quadroArraste === null) quadroArraste = requestAnimationFrame(rolarArraste);
    }
    const achado = linhaDoEvento(e);
    if (!arrastando || !achado || !achado.linha) return;
    const { li, linha } = achado;
    if (!podeArrastar(linha) || linha.paiChave !== arrastando.pai || linha.chave === arrastando.chave) return;
    e.preventDefault(); // aqui pode soltar
    e.dataTransfer.dropEffect = 'move';
    const caixa = li.getBoundingClientRect();
    const depois = e.clientY > caixa.top + caixa.height / 2;
    if (!li.classList.contains(depois ? 'soltar-depois' : 'soltar-antes')) {
      for (const outro of $('lista').querySelectorAll('.soltar-antes, .soltar-depois')) outro.classList.remove('soltar-antes', 'soltar-depois');
      li.classList.add(depois ? 'soltar-depois' : 'soltar-antes');
    }
  });
  $('lista').addEventListener('drop', (e) => {
    pararRolagemArraste();
    const achado = linhaDoEvento(e);
    if (!arrastando || !achado || !achado.linha) return;
    e.preventDefault();
    const depois = achado.li.classList.contains('soltar-depois');
    const { chave } = arrastando;
    arrastando = null;
    limparMarcas();
    moverLinha(chave, achado.linha.chave, depois);
  });
  $('lista').addEventListener('dragend', () => {
    pararRolagemArraste();
    arrastando = null;
    arrasteDaAlca = false;
    limparMarcas();
  });
  $('lista').addEventListener('dragleave', e => { if (!$('lista').contains(e.relatedTarget)) pararRolagemArraste(); });

  // Setas para cima e para baixo percorrem as linhas visíveis.
  function mover(passo) {
    if (linhas.length === 0) return;
    const indice = indiceDoCursor();
    const novo = indice === -1 ? 0 : Math.min(Math.max(indice + passo, 0), linhas.length - 1);
    irParaChave(linhas[novo].chave);
  }

  // Seta para a direita abre a pasta (ou arquivo). Seta para a esquerda fecha; se já estiver fechada, ou for um
  // snippet, volta para a pasta de cima. Não valem na busca, onde a lista é plana.
  function abrirOuFechar(direcao) {
    const linha = linhaDoCursor();
    if (modoBusca || !linha) return;
    const ehNo = linha.no.tipo !== 'snippet';
    if (direcao === 'direita') {
      if (ehNo && !linha.aberto) {
        alternarAberto(linha.chave, true);
        irParaChave(linha.chave);
      }
    } else if (ehNo && linha.aberto) {
      alternarAberto(linha.chave, false);
      irParaChave(linha.chave);
    } else if (linha.paiChave) {
      irParaChave(linha.paiChave);
    }
  }

  // Enter: copia o texto do snippet; numa pasta ou arquivo, abre ou fecha.
  function confirmarLinha() {
    const linha = linhaDoCursor();
    if (!linha) return;
    if (linha.no.tipo === 'snippet') copiar('texto');
    else {
      alternarAberto(linha.chave);
      irParaChave(linha.chave);
    }
  }

  // ---------------------------------------------------------------------
  // Painel de detalhes
  // ---------------------------------------------------------------------

  function tabelaDeCampos(campos) {
    return el('table', {},
      el('thead', {}, el('tr', {}, el('th', { texto: 'Campo' }), el('th', { texto: 'Tipo' }), el('th', { texto: 'Opções' }))),
      el('tbody', {}, campos.map((c) =>
        el('tr', {},
          el('td', { classe: 'nome-campo', texto: c.nome }),
          el('td', { texto: ROTULO_CAMPO[c.tipo] || c.tipo }),
          el('td', { texto: c.opcoes && c.opcoes.length > 0 ? c.opcoes.join(' | ') : '' })))));
  }

  function renderDetalhes(s) {
    if (!Object.hasOwn(s, 'previewCompleto')) {
      solicitarDetalhes(s);
      const falha = erroDetalhe?.chave === s.id + ':' + dados.versaoCatalogo ? erroDetalhe.mensagem : null;
      mostrarNoPainel(el('h2', { texto: s.label }),
        el('p', { classe: 'vazio-painel', role: 'status', texto: falha || 'Carregando texto…' }),
        falha ? el('button', { type: 'button', aoClicar: () => { erroDetalhe = null; renderPainel(); } }, 'Tentar novamente') : null);
      return;
    }
    const ehPessoal = s.origem === 'pessoal';
    // "Inserir" é o primeiro botão e o destacado. Só atalhos de texto simples podem ser inseridos; nos outros ele
    // aparece desabilitado, com a explicação (a mesma função podeInserir vale no processo principal).
    const insere = podeInserir(s);
    const acoes = [
      el('button', {
        id: 'inserir',
        type: 'button',
        classe: 'principal',
        disabled: !insere,
        title: insere ? false : MENSAGEM_NAO_INSERIVEL,
        'aria-describedby': insere ? false : 'inserir-explicacao',
        aoClicar: inserirSelecionado,
      }, 'Inserir'),
      el('button', { id: 'copiar-atalho', type: 'button', aoClicar: () => copiar('atalho') }, 'Copiar atalho'),
      el('button', { id: 'copiar-texto', type: 'button', aoClicar: () => copiar('texto') }, 'Copiar texto'),
    ];
    if (ehPessoal && s.editavel) {
      acoes.push(
        el('button', { id: 'editar', type: 'button', aoClicar: abrirEdicao }, 'Editar'),
        el('button', { id: 'excluir', type: 'button', classe: 'perigo', aoClicar: () => { confirmandoExclusao = true; renderPainel(); } }, 'Excluir'),
      );
    }
    // Oficiais (Marco 17): qualquer pessoa edita e remove, só neste computador.
    if (!ehPessoal) {
      if (s.editavel) acoes.push(el('button', { id: 'editar', type: 'button', aoClicar: abrirEdicaoOficial }, 'Editar'));
      acoes.push(el('button', { id: 'remover', type: 'button', classe: 'perigo', aoClicar: () => { confirmandoExclusao = true; renderPainel(); } }, 'Remover'));
      if (s.ajustado === 'editado') acoes.push(el('button', { id: 'restaurar-original', type: 'button', aoClicar: restaurarOriginal }, 'Restaurar original'));
    }

    const textoDaConfirmacao = ehPessoal
      ? `Excluir o atalho ${s.trigger}? Ele deixa de funcionar na hora.`
      : `Remover o atalho ${s.trigger} só deste computador? As outras pessoas continuam com ele. Você pode restaurá-lo em Configurações.`;
    const confirmacao = confirmandoExclusao
      ? el('div', { classe: 'confirmacao', role: 'alertdialog', 'aria-label': ehPessoal ? 'Confirmar exclusão' : 'Confirmar remoção' },
        el('p', { texto: textoDaConfirmacao }),
        el('div', { classe: 'acoes' },
          el('button', { id: 'confirmar-exclusao', type: 'button', classe: 'perigo-forte', aoClicar: ehPessoal ? excluir : removerOficialSelecionado }, ehPessoal ? 'Excluir' : 'Remover'),
          el('button', { id: 'cancelar-exclusao', type: 'button', aoClicar: () => { confirmandoExclusao = false; renderPainel(); } }, 'Cancelar')))
      : null;

    // Os avisos dos oficiais só aparecem quando há o que dizer: o oficial mudou depois da edição, ou o formato não se edita.
    const temAvisoOficial = !ehPessoal && (s.desatualizado || !s.editavel);
    const avisoOficial = !temAvisoOficial ? null : el('div', { id: 'aviso-oficial', classe: 'aviso-local' },
      s.desatualizado ? el('p', { id: 'aviso-desatualizado', texto: 'O texto oficial mudou depois da sua edição. O seu foi mantido; "Restaurar original" traz o texto novo.' }) : null,
      s.editavel ? null : el('p', { id: 'aviso-nao-editavel', texto: 'Este snippet usa um formato que não pode ser editado aqui. Você pode removê-lo só deste computador.' }));

    const avisoDoArquivo = ehPessoal && !s.editavel
      ? el('div', { classe: 'aviso-arquivo' },
        el('p', { texto: 'Este atalho foi criado direto no arquivo.' }),
        el('p', { texto: 'Para alterá-lo ou excluí-lo, edite o arquivo de atalhos pessoais.' }),
        el('button', { id: 'abrir-arquivo', type: 'button', aoClicar: abrirArquivo }, 'Abrir arquivo'))
      : null;

    mostrarNoPainel(
      el('div', { classe: 'titulo-snippet' },
        el('p', { classe: 'trigger-grande', texto: s.trigger }),
        botaoEstrela(s, { id: 'favoritar' })),
      el('h2', { texto: s.label }),
      el('div', { classe: 'etiquetas' },
        el('span', { classe: `etiqueta ${ehPessoal ? 'pessoal' : ''}`, texto: ehPessoal ? 'Pessoal' : s.ajustado === 'editado' ? 'Oficial (editado por você)' : 'Oficial' }),
        el('span', { classe: 'etiqueta', texto: ROTULO_TIPO[s.tipo] || s.tipo })),
      !ehPessoal ? el('p', { id: 'caminho-snippet', classe: 'caminho', texto: `Pasta: ${caminhoDoSnippet(s)}` }) : null,
      avisoOficial,
      s.campos.length > 0 ? [el('h3', { texto: 'Campos' }), tabelaDeCampos(s.campos)] : null,
      el('h3', { texto: 'Texto' }),
      s.previewFormatado
        ? montarFormatado(s.previewFormatado, el('div', { id: 'texto-formatado', classe: 'texto-formatado' }))
        : el('pre', { classe: 'texto', texto: s.previewCompleto }),
      confirmacao || el('div', { classe: 'acoes' }, acoes, el('span', { id: 'mensagem', classe: `mensagem ${mensagem.tipo}`, texto: mensagem.texto })),
      confirmacao ? null : el('p', { id: 'inserir-explicacao', classe: 'dica', texto: insere
        ? 'Enter copia o texto. Ctrl+Enter insere no programa em que você estava.'
        : `${MENSAGEM_NAO_INSERIVEL} Enter copia o texto.` }),
      avisoDoArquivo,
    );
  }

  // Resumo de uma pasta ou arquivo da árvore.
  function abrirOriginal(no) {
    function encontrar(lista, pais = []) {
      for (const n of lista) {
        if (n.favoritos) continue;
        if (chaveDe(n) === no.chaveOriginal) return { no: n, pais };
        const r = encontrar(n.filhos, [...pais, chaveDe(n)]); if (r) return r;
      }
    }
    let r = encontrar(arvore);
    if (!r) {
      r = encontrar(arvoreCompleta); if (!r) return;
      if (!consultaUso) consultaUso = { filtros: filtrosUI.valores(), id: selecionadoId, cursor, abertos: [...abertos] };
      montarArvorePerfil();
    }
    filtrosUI.limpar();
    for (const chave of r.pais) abertos.add(chave);
    abertos.add(chaveDe(r.no));
    cursor = chaveDe(r.no); selecionadoId = null;
    reconstruirLinhas(); renderLista(); renderPainel(); $('lista').focus();
  }

  function renderResumoDoNo(no) {
    const onde = no.pessoal ? 'Pessoal' : no.favoritos ? NOME_FAVORITOS : (no.caminhoOriginal || no.caminho).split('/').join(SEPARADOR);
    mostrarNoPainel(
      el('h2', { texto: no.nome }),
      el('p', { id: 'caminho-no', classe: 'caminho', texto: `${no.tipo === 'pasta' ? 'Pasta' : 'Arquivo'}: ${onde}` }),
      no.favoritos ? el('p', { classe: 'dica', texto: 'Pastas e snippets na ordem em que foram favoritados. As pastas acompanham o conteúdo da origem. Para tirar um favorito, clique na estrela amarela (ou marque-o e aperte Ctrl+D).' }) : null,
      no.favoritos ? confirmandoLimparFavoritos
        ? el('div', { classe: 'confirmacao', role: 'alertdialog', 'aria-label': 'Limpar favoritos' },
          el('p', { texto: 'Desmarcar todas as pastas e snippets favoritos? O conteúdo continuará nas pastas de origem.' }),
          el('button', { type: 'button', classe: 'perigo-forte', aoClicar: async () => {
            const r = await api.limparFavoritos();
            if (r.ok) { confirmandoLimparFavoritos = false; cursor = null; await recarregar(); }
            else definirMensagem(r.mensagem || 'Não foi possível limpar os favoritos.', 'erro');
          } }, 'Limpar favoritos'),
          el('button', { type: 'button', aoClicar: () => { confirmandoLimparFavoritos = false; renderPainel(); } }, 'Cancelar'))
        : el('button', { type: 'button', aoClicar: () => { confirmandoLimparFavoritos = true; renderPainel(); } }, 'Limpar favoritos') : null,
      el('p', { classe: 'dica', texto: `${no.total} ${no.favoritos ? 'favorito(s)' : no.total === 1 ? 'snippet' : 'snippets'}. Enter, ou as setas para a direita e para a esquerda, abrem e fecham.` }),
      no.referencia ? el('div', { classe: 'acoes' },
        el('button', { type: 'button', aoClicar: () => abrirOriginal(no) }, 'Abrir pasta de origem'),
        botaoEstrela(no)) : no.favoritos ? null : remocaoPasta?.chave === chaveDe(no)
        ? el('div', { classe: 'confirmacao', role: 'alertdialog', 'aria-label': 'Confirmar remoção da pasta' },
          el('p', { texto: `Remover “${remocaoPasta.caminho}”, incluindo ${remocaoPasta.subpastas} subpasta(s) e ${remocaoPasta.quantidade} snippet(s), só deste computador? Os atalhos deixarão de funcionar. Você poderá restaurar em Configurações.` }),
          el('button', { id: 'confirmar-remocao-pasta', type: 'button', classe: 'perigo-forte', disabled: removendoPasta, aoClicar: confirmarRemocaoPasta }, removendoPasta ? 'Removendo...' : 'Remover pasta'),
          el('button', { type: 'button', disabled: removendoPasta, aoClicar: () => { remocaoPasta = null; renderPainel(); } }, 'Cancelar'))
        : el('button', { id: 'remover-pasta', type: 'button', classe: 'perigo', aoClicar: async () => {
          const r = await api.prepararRemocaoPasta({ chave: chaveDe(no) });
          if (!r.ok) { definirMensagem(r.mensagem, 'erro'); return; }
          if (linhaDoCursor()?.chave !== r.chave) return;
          remocaoPasta = r; renderPainel(); $('confirmar-remocao-pasta').focus();
        } }, 'Remover pasta'),
      el('p', { id: 'mensagem', classe: `mensagem ${mensagem.tipo}`, role: 'status', texto: mensagem.texto }),
    );
  }

  async function confirmarRemocaoPasta() {
    if (!remocaoPasta || removendoPasta) return;
    removendoPasta = true; const pedido = remocaoPasta; renderPainel();
    try {
      const r = await api.removerPasta({ chave: pedido.chave, token: pedido.token });
      remocaoPasta = null;
      if (r.ok) {
        selecionadoId = null; cursor = null;
        definirMensagem(`Pasta “${r.nome}” removida. Você pode restaurá-la em Configurações.`, 'ok');
        await recarregar();
      } else { definirMensagem(r.mensagem || 'Não foi possível remover a pasta.', 'erro'); renderPainel(); }
    } catch { remocaoPasta = null; definirMensagem('Não foi possível remover a pasta. Confira a lista antes de tentar novamente.', 'erro'); renderPainel(); }
    finally { removendoPasta = false; }
  }

  function renderPainel() {
    if (formulario) return renderFormulario();
    if (preenchendo) return renderPreenchimento();
    const s = selecionado();
    const linha = !s ? linhaDoCursor() : null;
    if (linha && linha.no.tipo !== 'snippet') return renderResumoDoNo(linha.no);
    if (!s) {
      // Sem snippet marcado (por exemplo, logo depois de remover um), a mensagem da última ação aparece aqui.
      mostrarNoPainel(
        el('p', { classe: 'vazio-painel', texto: dados.snippets.length === 0 ? 'Nenhum snippet disponível ainda.' : 'Selecione um atalho na lista para ver os detalhes.' }),
        el('p', { id: 'mensagem', classe: `mensagem ${mensagem.tipo}`, role: 'status', texto: mensagem.texto }),
      );
      return undefined;
    }
    return renderDetalhes(s);
  }

  // ---------------------------------------------------------------------
  // Copiar
  // ---------------------------------------------------------------------

  // Insere o texto do snippet marcado no programa em que a pessoa estava. O processo principal minimiza esta janela,
  // espera o foco voltar e cola; o texto é montado lá, a partir do id. Falhas chegam por notificação do Windows.
  async function inserirSelecionado() {
    const s = selecionado();
    if (!s) return;
    if (!podeInserir(s)) {
      definirMensagem(MENSAGEM_NAO_INSERIVEL, 'erro');
      return;
    }
    // Com campos (Marco 21): primeiro o formulário; o Inserir dele manda as respostas.
    if (s.precisaPreencher) {
      await abrirPreenchimento(s);
      return;
    }
    try {
      const r = await api.inserir({ id: s.id });
      if (!r.ok) {
        definirMensagem(r.mensagem || 'Não foi possível inserir.', 'erro');
        await recarregar();
      }
    } catch {
      definirMensagem('Não foi possível inserir o texto. Tente "Copiar texto" e cole com Ctrl+V.', 'erro');
    }
  }

  // Favoritos (Marco 19): marca ou desmarca o snippet. Ele continua na pasta de origem; nada muda no Espanso.
  // Vale para a estrela da lista (qualquer snippet, marcado ou não), a dos detalhes e o Ctrl+D.
  async function alternarFavorito(s) {
    if (!s) return;
    try {
      const r = await api.alternarFavorito(s.tipo === 'pasta' || s.tipo === 'arquivo' ? { chave: s.chaveOriginal || chaveDe(s) } : { id: s.id });
      if (!r.ok) {
        definirMensagem(r.mensagem || 'Não foi possível mudar os favoritos.', 'erro');
        return;
      }
      definirMensagem(r.favorito ? `${s.trigger || s.nome} adicionado aos favoritos.` : `${s.trigger || s.nome} removido dos favoritos.`, '');
      await recarregar();
    } catch {
      definirMensagem('Não foi possível mudar os favoritos. Tente de novo.', 'erro');
    }
  }

  async function copiar(modo) {
    const s = selecionado();
    if (!s) return;
    try {
      const r = await api.copiar({ id: s.id, modo });
      if (r.ok) {
        definirMensagem(modo === 'atalho' ? 'Atalho copiado.' : r.comFormatacao ? 'Texto copiado, com formatação.' : 'Texto copiado.', '');
      } else {
        definirMensagem(r.mensagem || 'Não foi possível copiar.', 'erro');
        await recarregar();
      }
    } catch {
      definirMensagem('Não foi possível copiar. Tente de novo.', 'erro');
    }
  }

  // ---------------------------------------------------------------------
  // Preencher e inserir (Marco 21)
  // ---------------------------------------------------------------------

  // Pede os campos ao processo principal (os textos das opções ficam lá) e abre o formulário no lugar dos detalhes.
  // Cada escolha começa na primeira opção ("Não incluir", nos oficiais); cada campo de texto, no valor padrão dele.
  async function abrirPreenchimento(s) {
    let r;
    try {
      r = await api.lerCampos({ id: s.id });
    } catch {
      r = { ok: false, mensagem: 'Não foi possível abrir o formulário. Tente de novo.' };
    }
    if (!r.ok) {
      definirMensagem(r.mensagem || 'Não foi possível abrir o formulário.', 'erro');
      await recarregar();
      return;
    }
    const valores = {};
    for (const c of r.campos) valores[c.chave] = c.tipo === 'escolha' || c.tipo === 'lista' ? 0 : c.padrao || '';
    formulario = null;
    confirmandoExclusao = false;
    preenchendo = { id: s.id, trigger: r.trigger, label: r.label, campos: r.campos, valores };
    definirMensagem('');
    renderPainel();
    const primeiro = document.querySelector('#preenchimento [data-chave]');
    if (primeiro) primeiro.focus();
  }

  function controleDoCampo(c, id) {
    const p = preenchendo;
    if (c.tipo === 'escolha' || c.tipo === 'lista') {
      const lista = el('select', { id, 'data-chave': c.chave },
        c.opcoes.map((rotulo, i) => el('option', { value: String(i), texto: rotulo })));
      lista.value = String(p.valores[c.chave]);
      lista.addEventListener('change', () => { p.valores[c.chave] = Number(lista.value); });
      return lista;
    }
    const caixa = c.tipo === 'texto-longo'
      ? el('textarea', { id, 'data-chave': c.chave, rows: '5' })
      : el('input', { id, 'data-chave': c.chave, type: 'text', autocomplete: 'off' });
    caixa.value = p.valores[c.chave];
    caixa.addEventListener('input', () => { p.valores[c.chave] = caixa.value; });
    return caixa;
  }

  function renderPreenchimento() {
    const p = preenchendo;
    const escolhas = p.campos.filter((c) => c.tipo === 'escolha').length;
    mostrarNoPainel(
      el('p', { classe: 'trigger-grande', texto: p.trigger }),
      el('h2', { texto: p.label }),
      el('p', { classe: 'dica', texto: escolhas > 0
        ? 'Preencha os campos e escolha as opções. O texto é inserido no programa em que você estava.'
        : 'Preencha os campos. O texto é inserido no programa em que você estava.' }),
      el('div', { id: 'preenchimento' },
        p.campos.map((c, i) => campoDoFormulario(c.rotulo, `preencher-${i}`, controleDoCampo(c, `preencher-${i}`), null, null))),
      el('div', { classe: 'acoes' },
        el('button', { id: 'preencher-inserir', type: 'button', classe: 'principal', aoClicar: () => enviarPreenchimento('inserir') }, 'Inserir'),
        el('button', { id: 'preencher-copiar', type: 'button', aoClicar: () => enviarPreenchimento('copiar') }, 'Copiar texto'),
        el('button', { id: 'preencher-cancelar', type: 'button', aoClicar: cancelarPreenchimento }, 'Cancelar'),
        el('span', { id: 'mensagem', classe: `mensagem ${mensagem.tipo}`, texto: mensagem.texto })),
      el('p', { classe: 'dica', texto: 'Ctrl+Enter insere. Esc cancela.' }),
    );
  }

  function cancelarPreenchimento() {
    preenchendo = null;
    definirMensagem('');
    renderPainel();
  }

  // Manda só o id e as respostas: o texto é montado no processo principal, que confere as respostas de novo.
  async function enviarPreenchimento(modo) {
    const p = preenchendo;
    if (!p) return;
    const respostas = { ...p.valores };
    try {
      if (modo === 'copiar') {
        const r = await api.copiar({ id: p.id, modo: 'texto', respostas });
        if (r.ok) definirMensagem(r.comFormatacao ? 'Texto copiado, com formatação.' : 'Texto copiado.', '');
        else definirMensagem(r.mensagem || 'Não foi possível copiar.', 'erro');
        return;
      }
      const r = await api.inserir({ id: p.id, respostas });
      if (!r.ok) {
        definirMensagem(r.mensagem || 'Não foi possível inserir.', 'erro');
        return;
      }
      // A janela minimiza para colar; ao voltar, ela mostra os detalhes do atalho.
      if (preenchendo === p) {
        preenchendo = null;
        renderPainel();
      }
    } catch {
      definirMensagem(modo === 'copiar' ? 'Não foi possível copiar. Tente de novo.' : 'Não foi possível inserir o texto. Tente "Copiar texto" e cole com Ctrl+V.', 'erro');
    }
  }

  // O painel rápido pediu o formulário de um atalho (janela:preencher): marca o atalho na lista e abre o formulário.
  async function preencherPedido(id) {
    await cargaInicial;
    const s = dados.snippets.find((x) => x.id === id);
    if (!s) {
      definirMensagem('Este snippet não existe mais. A lista foi atualizada.', 'erro');
      return;
    }
    $('busca').value = '';
    $('filtro-pasta').value = '';
    $('filtro-pasta').title = 'Todas as pastas';
    for (const chave of chavesDosAncestrais(arvore, id)) abertos.add(chave);
    marcarSnippet(id);
    formulario = null;
    reconstruirLinhas();
    renderLista();
    await abrirPreenchimento(s);
  }

  async function abrirArquivo() {
    const r = await api.abrirArquivoPessoal();
    if (!r.ok) definirMensagem(r.mensagem, 'erro');
  }

  // ---------------------------------------------------------------------
  // Formulário de atalho pessoal
  // ---------------------------------------------------------------------

  function abrirNovo() {
    formulario = { modo: 'criar', triggerOriginal: null, valores: { trigger: '', label: '', texto: '', html: null }, erros: {}, arquivoInvalido: null };
    confirmandoExclusao = false;
    renderPainel();
    $('campo-trigger').focus();
  }

  function abrirEdicao() {
    const s = selecionado();
    if (!s || !s.editavel) return;
    formulario = { modo: 'editar', triggerOriginal: s.trigger, valores: { trigger: s.trigger, label: s.label, texto: s.textoOriginal || '', html: s.htmlOriginal || null }, erros: {}, arquivoInvalido: null };
    renderPainel();
    $('campo-trigger').focus();
  }

  // Editar um oficial (só neste computador): o texto vem do processo principal, que o lê do que está em uso.
  async function abrirEdicaoOficial() {
    const s = selecionado();
    if (!s || s.origem !== 'oficial' || !s.editavel) return;
    let r;
    try {
      r = await api.lerOficial({ id: s.id });
    } catch {
      r = { ok: false, mensagem: 'Não foi possível abrir o snippet para edição.' };
    }
    if (!r.ok) {
      definirMensagem(r.mensagem, 'erro');
      return;
    }
    formulario = {
      modo: 'editar',
      origem: 'oficial',
      id: s.id,
      triggerOriginal: s.trigger,
      valores: { trigger: r.trigger, label: r.label, texto: r.texto || '', html: r.html || null },
      inicial: null,
      erros: {},
      arquivoInvalido: null,
    };
    confirmandoExclusao = false;
    renderPainel();
    $('campo-trigger').focus();
  }

  async function removerOficialSelecionado() {
    const s = selecionado();
    if (!s || s.origem !== 'oficial') return;
    let r;
    try {
      r = await api.removerOficial({ id: s.id });
    } catch {
      r = { ok: false, mensagem: 'Não foi possível remover o snippet. Ele continua como estava.' };
    }
    confirmandoExclusao = false;
    if (r.ok) {
      selecionadoId = null;
      await recarregar();
      definirMensagem('Snippet removido só deste computador. Para trazê-lo de volta: Configurações, "Ajustes nos snippets oficiais".', '');
    } else {
      renderPainel();
      definirMensagem(r.mensagem || 'Não foi possível remover o snippet. Ele continua como estava.', 'erro');
    }
  }

  async function restaurarOriginal() {
    const s = selecionado();
    if (!s || s.origem !== 'oficial' || !s.ajustado) return;
    let r;
    try {
      r = await api.restaurarOficial({ arquivo: s.arquivo, trigger: s.triggerOriginal });
    } catch {
      r = { ok: false, mensagem: 'Não foi possível restaurar o snippet.' };
    }
    if (r.ok) {
      await recarregar({ selecionarTrigger: s.triggerOriginal, origem: 'oficial' });
      definirMensagem('Snippet restaurado ao oficial.', '');
    } else {
      definirMensagem(r.mensagem || 'Não foi possível restaurar o snippet.', 'erro');
    }
  }

  function campoDoFormulario(rotulo, id, controle, dica, erro) {
    return el('div', { classe: 'campo' },
      el('label', { for: id, texto: rotulo }),
      controle,
      dica ? el('p', { id: `${id}-dica`, classe: 'dica', texto: dica }) : null,
      erro ? el('p', { id: `${id}-erro`, classe: 'erro-campo', role: 'alert', texto: erro }) : null);
  }

  // O editor de texto formatado do formulário aberto (src/renderer/principal/editor.js).
  let editor = null;

  function renderFormulario() {
    if (editor) editor.destruir();
    const f = formulario;
    const erros = f.erros || {};
    const descricao = (id, temDica, temErro) => [temDica ? `${id}-dica` : null, temErro ? `${id}-erro` : null].filter(Boolean).join(' ') || false;

    const trigger = el('input', { id: 'campo-trigger', type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-invalid': erros.trigger ? 'true' : false, 'aria-describedby': descricao('campo-trigger', true, erros.trigger) });
    trigger.value = f.valores.trigger;
    const nome = el('input', { id: 'campo-label', type: 'text', autocomplete: 'off', 'aria-invalid': erros.label ? 'true' : false, 'aria-describedby': descricao('campo-label', true, erros.label) });
    nome.value = f.valores.label;
    const texto = el('div');
    editor = criarEditor(texto, { id: 'campo-texto', rotulo: 'Texto', descricao: descricao('campo-texto', true, erros.texto) || '' });
    if (f.valores.html) editor.definirHtml(f.valores.html);
    else editor.definirTexto(f.valores.texto);
    editor.marcarInvalido(Boolean(erros.texto));
    const oficial = f.origem === 'oficial';
    // O retrato do que foi aberto: salvar sem mudar nada não cria ajuste (e não depende de o html voltar idêntico).
    if (oficial && !f.inicial) f.inicial = retratoDoFormulario(f.valores.trigger, f.valores.label);

    const geral = [];
    if (erros.geral) geral.push(el('p', { texto: erros.geral }));
    if (f.arquivoInvalido) {
      geral.push(
        el('p', { texto: f.arquivoInvalido.mensagem }),
        el('button', { id: 'formulario-abrir-arquivo', type: 'button', aoClicar: abrirArquivo }, 'Abrir arquivo'));
    }

    mostrarNoPainel(
      el('h2', { texto: oficial ? 'Editar snippet oficial' : f.modo === 'criar' ? 'Novo atalho pessoal' : 'Editar atalho pessoal' }),
      oficial
        ? el('p', { id: 'aviso-oficial-form', classe: 'aviso-local', texto: 'Este snippet é oficial. Suas mudanças valem só neste computador e não afetam as outras pessoas. Para voltar ao original, use "Restaurar original".' })
        : el('p', { classe: 'dica', texto: 'Atalhos pessoais inserem um texto, simples ou formatado (negrito, cor, listas...), sem campos nem escolhas. Ficam só neste computador.' }),
      campoDoFormulario('Atalho', 'campo-trigger', trigger, ajudaDoAtalho(), erros.trigger),
      campoDoFormulario('Nome', 'campo-label', nome, 'Aparece na lista e na busca. Exemplo: Saudação', erros.label),
      campoDoFormulario('Texto', 'campo-texto', texto, oficial
        ? 'O texto que será inserido. Os trechos entre chaves duplas, como {{campo}}, são os campos do snippet: se você apagar um que ele usa, ou criar um que ele não tem, a alteração é recusada. Você pode colar do Google Docs: a formatação permitida fica e o resto é descartado.'
        : 'O texto que será inserido. Você pode colar do Google Docs ou de uma página: a formatação permitida fica e o resto (imagens, links, tabelas) é descartado. Não use "{{" nem "}}".', erros.texto),
      geral.length > 0 ? el('div', { classe: 'erro-geral', role: 'alert' }, geral) : null,
      el('div', { classe: 'acoes' },
        el('button', { id: 'salvar', type: 'button', classe: 'principal', aoClicar: salvarFormulario }, 'Salvar'),
        el('button', { id: 'cancelar', type: 'button', aoClicar: cancelarFormulario }, 'Cancelar')),
    );
  }

  // O que o formulário tem agora, para comparar com o que foi aberto.
  function retratoDoFormulario(trigger, label) {
    const formatado = editor.temFormatacao();
    return { trigger: String(trigger).trim(), label: String(label).trim(), formatado, conteudo: formatado ? editor.obterHtml() : editor.obterTexto() };
  }

  function cancelarFormulario() {
    if (editor) editor.destruir();
    editor = null;
    formulario = null;
    renderPainel();
  }

  async function salvarFormulario() {
    const f = formulario;
    // Sem nenhuma formatação, o atalho é gravado como texto simples (replace:); com formatação, como html:.
    const formatado = editor.temFormatacao();
    const valores = { trigger: $('campo-trigger').value, label: $('campo-label').value, texto: editor.obterTexto(), html: formatado ? editor.obterHtml() : null };
    const oficial = f.origem === 'oficial';
    // Oficial aberto e salvo sem mexer em nada: não chama o processo principal e não cria ajuste.
    if (oficial && f.inicial) {
      const agora = retratoDoFormulario(valores.trigger, valores.label);
      if (JSON.stringify(agora) === JSON.stringify(f.inicial)) {
        editor.destruir();
        editor = null;
        formulario = null;
        renderPainel();
        definirMensagem('Nada foi alterado.', '');
        return;
      }
    }
    const pedido = oficial
      ? { id: f.id, trigger: valores.trigger, label: valores.label, ...(formatado ? { html: valores.html } : { texto: valores.texto }) }
      : { operacao: f.modo, triggerOriginal: f.triggerOriginal, trigger: valores.trigger, label: valores.label, ...(formatado ? { html: valores.html } : { texto: valores.texto }) };
    // Enquanto grava, trava o formulário: o que fosse digitado agora seria perdido quando a resposta chegar.
    for (const id of ['salvar', 'cancelar', 'campo-trigger', 'campo-label']) $(id).disabled = true;
    editor.desativar(true);
    try {
      const r = oficial ? await api.salvarOficial(pedido) : await api.salvarPessoal(pedido);
      if (r.ok) {
        editor.destruir();
        editor = null;
        formulario = null;
        await recarregar({ selecionarTrigger: r.trigger, origem: oficial ? 'oficial' : 'pessoal' });
        definirMensagem(oficial ? (r.semMudanca ? 'Nada foi alterado.' : 'Alteração salva só neste computador.') : 'Atalho salvo.', '');
        return;
      }
      // Mantém o formulário aberto, com as mensagens ao lado dos campos.
      formulario = { ...f, valores, erros: r.erros || {}, arquivoInvalido: r.arquivoInvalido || null };
      renderFormulario();
      // Se o problema é o pessoal.yml, a faixa de aviso do topo também precisa aparecer.
      if (r.arquivoInvalido) recarregar().catch(() => {});
      const primeiro = ['trigger', 'label', 'texto'].find((c) => formulario.erros[c]);
      if (primeiro) $(`campo-${primeiro}`).focus();
    } catch {
      formulario = { ...f, valores, erros: { geral: 'Não foi possível salvar. Tente de novo.' }, arquivoInvalido: null };
      renderFormulario();
    }
  }

  async function excluir() {
    const s = selecionado();
    if (!s) return;
    const r = await api.excluirPessoal({ trigger: s.trigger });
    confirmandoExclusao = false;
    if (r.ok) {
      selecionadoId = null;
      await recarregar();
      definirMensagem('Atalho excluído.', '');
    } else {
      renderPainel();
      definirMensagem((r.arquivoInvalido && r.arquivoInvalido.mensagem) || (r.erros && r.erros.geral) || 'Não foi possível excluir.', 'erro');
      await recarregar();
    }
  }

  // ---------------------------------------------------------------------
  // Carga de dados
  // ---------------------------------------------------------------------

  const cargaBiblioteca = window.CDSPCargaCompartilhada.criar({ ler: () => api.listar(), aplicar: aplicarDados });
  function recarregar(pedido = {}) { return cargaBiblioteca.carregar(pedido); }
  function aplicarDados(novosDados, { selecionarTrigger, origem = 'pessoal' } = {}) {
    const anterior = selecionado();
    const conteudo = novosDados.versaoCatalogo === undefined ? JSON.stringify(novosDados.snippets) : novosDados.versaoCatalogo;
    const setores = JSON.stringify(novosDados.perfil?.setores || []);
    const assinatura = JSON.stringify([conteudo, novosDados.favoritos, novosDados.ordem, novosDados.pastasOficiais, novosDados.perfil,
      novosDados.erroPessoal, novosDados.erroOrdem, novosDados.simbolosComDefeito]);
    const mesmos = assinaturaDados === assinatura, mesmoConteudo = assinaturaConteudo === conteudo, mesmosSetores = assinaturaSetores === setores;
    assinaturaDados = assinatura; assinaturaConteudo = conteudo; assinaturaSetores = setores;
    if (mesmoConteudo) {
      const novos = new Map(novosDados.snippets.map(s => [s.id, s]));
      for (const s of dados.snippets) s.favorito = novos.get(s.id)?.favorito;
      novosDados = { ...novosDados, snippets: dados.snippets };
    } else { detalhes.clear(); numeroDetalhe++; detalheEmCarga = null; erroDetalhe = null; }
    for (const s of novosDados.snippets) if (s.temVariaveis) detalhes.delete(s.id);
    dados = novosDados;
    if (mesmos && !selecionarTrigger) { renderRodape(); if (anterior?.temVariaveis && !formulario && !preenchendo) { detalhes.delete(anterior.id); renderPainel(); } return; }
    if (!mesmoConteudo || !mesmosSetores) snippetsPerfil = window.CDSPPerfil.selecionar(dados.snippets, dados.perfil);
    const filtro = $('filtro-pasta'), pastaAnterior = filtro.value;
    if (!mesmoConteudo || !mesmosSetores) filtro.replaceChildren(el('option', { value: '', texto: 'Todas as pastas' }), ...listarPastas(snippetsPerfil).map(p => el('option', { value: p, texto: p.split('/').join(' › ') })));
    filtro.value = [...filtro.options].some(o => o.value === pastaAnterior) ? pastaAnterior : '';
    filtro.title = filtro.selectedOptions[0].textContent;
    filtrosUI.atualizar({ reconciliar: true });
    montarArvorePerfil();
    if (selecionarTrigger) {
      const novo = dados.snippets.find((s) => s.origem === origem && s.trigger === selecionarTrigger);
      if (novo) {
        if (!window.CDSPFiltrosBiblioteca.corresponde(novo, filtrosUI.valores())) filtrosUI.limpar();
        if (!pertenceAPasta(novo, filtro.value)) {
          filtro.value = '';
          filtro.title = 'Todas as pastas';
        }
        selecionadoId = novo.id;
        cursor = chaveDoSnippet(novo.id);
        // O atalho recém-salvo precisa estar à vista: abre a pasta dele (Pessoal, ou a do oficial).
        for (const chave of chavesDosAncestrais(arvore, novo.id)) abertos.add(chave);
      }
    } else if (anterior && !dados.snippets.some((s) => s.id === selecionadoId)) {
      // O id muda se a posição do atalho mudou; procura o mesmo atalho de novo.
      const mesmo = dados.snippets.find((s) => s.origem === anterior.origem && s.trigger === anterior.trigger);
      selecionadoId = mesmo ? mesmo.id : null;
      cursor = mesmo ? chaveDoSnippet(mesmo.id) : null;
    }
    renderFaixa();
    renderRodape();
    atualizarLista();
  }

  // ---------------------------------------------------------------------
  // Teclado
  // ---------------------------------------------------------------------

  document.addEventListener('keydown', (evento) => {
    const alvo = evento.target;
    const tag = alvo && alvo.tagName;

    // Ctrl+F vale em qualquer seção: leva para a Biblioteca e foca a busca.
    if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'f') {
      evento.preventDefault();
      irParaSecao('biblioteca');
      $('busca').focus();
      $('busca').select();
      return;
    }

    // As demais teclas só valem com a Biblioteca à vista (as Configurações têm campos próprios).
    if (secaoAtiva() !== 'biblioteca') return;

    // Esc: fecha o formulário ou a confirmação aberta; se não houver nada, vai ao painel rápido com o foco (Marco 11;
    // 07/12/2026). Shift+Esc: direto ao ícone, mesmo com algo aberto (nada se perde: a janela só fica escondida).
    if (evento.key === 'Escape') {
      evento.preventDefault();
      if (evento.shiftKey) window.CDSPComum.minimizarParaIcone();
      else if (formulario) cancelarFormulario();
      else if (preenchendo) cancelarPreenchimento();
      else if (confirmandoExclusao) {
        confirmandoExclusao = false;
        renderPainel();
      } else window.CDSPComum.minimizar();
      return;
    }

    // No formulário de preenchimento, Ctrl+Enter insere (também com o cursor num campo).
    if (preenchendo && evento.key === 'Enter' && (evento.ctrlKey || evento.metaKey)) {
      evento.preventDefault();
      enviarPreenchimento('inserir');
      return;
    }

    // Dentro do formulário e de outros campos, as teclas são do campo.
    const emCampo = (tag === 'INPUT' && alvo.id !== 'busca') || tag === 'TEXTAREA' || tag === 'SELECT';
    if (formulario || emCampo) return;
    // Com o formulário de preenchimento aberto, o Enter de um botão é do botão.
    if (preenchendo && tag === 'BUTTON') return;

    if (['Home', 'End', 'PageDown', 'PageUp'].includes(evento.key) && tag !== 'INPUT' && tag !== 'BUTTON') {
      evento.preventDefault();
      const salto = Math.max(1, Math.floor($('lista').clientHeight / 85));
      const atual = Math.max(0, indiceDoCursor());
      const i = evento.key === 'Home' ? 0 : evento.key === 'End' ? linhas.length - 1
        : Math.min(Math.max(atual + (evento.key === 'PageDown' ? salto : -salto), 0), linhas.length - 1);
      if (linhas[i]) irParaChave(linhas[i].chave);
    } else if ((evento.key === 'ArrowDown' || evento.key === 'ArrowUp') && evento.altKey) {
      // Alt+↑ e Alt+↓: sobe ou desce o item marcado entre os vizinhos (ordem manual, Marco 22).
      evento.preventDefault();
      moverComTeclado(evento.key === 'ArrowDown' ? 1 : -1);
    } else if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      mover(evento.key === 'ArrowDown' ? 1 : -1);
    } else if ((evento.key === 'ArrowRight' || evento.key === 'ArrowLeft') && !modoBusca) {
      // Com o foco na caixa de busca (vazia), as setas laterais também abrem e fecham as pastas.
      evento.preventDefault();
      abrirOuFechar(evento.key === 'ArrowRight' ? 'direita' : 'esquerda');
    } else if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'd') {
      // Ctrl+D favorita ou desfavorita o snippet marcado (Marco 19).
      evento.preventDefault();
      if (linhaDoCursor()?.no && !linhaDoCursor().no.favoritos) alternarFavorito(linhaDoCursor().no.tipo === 'snippet' ? linhaDoCursor().no.snippet : linhaDoCursor().no);
    } else if (evento.key === 'Enter' && (evento.ctrlKey || evento.metaKey)) {
      // Ctrl+Enter insere o snippet marcado; o Enter sozinho continua copiando o texto.
      evento.preventDefault();
      if (selecionado()) inserirSelecionado();
    } else if (evento.key === 'Enter' && tag !== 'BUTTON') {
      evento.preventDefault();
      confirmarLinha();
    }
  });

  // ---------------------------------------------------------------------
  // Início
  // ---------------------------------------------------------------------

  $('busca').addEventListener('input', aoMudarBusca);
  $('filtro-pasta').addEventListener('change', () => {
    $('filtro-pasta').title = $('filtro-pasta').selectedOptions[0].textContent;
    aoMudarBusca();
  });
  $('novo').addEventListener('click', abrirNovo);
  $('expandir-todos').addEventListener('click', () => expandirOuRecolherTodos(true));
  $('recolher-todos').addEventListener('click', () => expandirOuRecolherTodos(false));
  $('faixa-arquivo-abrir').addEventListener('click', abrirArquivo);
  $('faixa-simbolos-corrigir').addEventListener('click', () => corrigirSimbolos());
  api.aoMudar(() => {
    cargaBiblioteca.invalidar();
    recarregar().catch(() => {});
  });

  api.aoPreencher((id) => {
    preencherPedido(id).catch(() => definirMensagem('Não foi possível abrir o formulário. Tente de novo.', 'erro'));
  });

  const cargaInicial = recarregar()
    .then(() => $('busca').focus())
    .catch(() => {
      mostrarNoPainel(el('p', { classe: 'vazio-painel', texto: 'Não foi possível carregar a lista de snippets.' }));
    });

  function restaurarConsultaUso() {
    if (!consultaUso || formulario || preenchendo) return;
    const anterior = consultaUso; consultaUso = null;
    montarArvorePerfil();
    filtrosUI.definir(anterior.filtros);
    abertos.clear(); for (const c of anterior.abertos) abertos.add(c);
    selecionadoId = anterior.id; cursor = anterior.cursor;
    atualizarLista();
  }
  $('restaurar-busca-uso').addEventListener('click', () => { restaurarConsultaUso(); $('busca').focus(); });
  window.CDSPComum.aoMudarSecao(secao => { if (secao !== 'biblioteca') restaurarConsultaUso(); });
  window.CDSPBiblioteca = { abrirComPerfil: async perfilAplicado => {
    await cargaInicial;
    // A notificação pode ter terminado antes da resposta do salvamento.
    const normalizar = window.CDSPPerfil.normalizar;
    if (!perfilAplicado || JSON.stringify(normalizar(dados.perfil)) !== JSON.stringify(normalizar(perfilAplicado))) await recarregar();
    irParaSecao('biblioteca');
    if (!formulario && !preenchendo) $('busca').focus();
  }, abrirDoUso: async (id, preencher = false) => {
    await cargaInicial;
    const bloqueado = () => formulario || preenchendo;
    if (bloqueado()) return { ok: false, mensagem: 'Conclua ou cancele a edição aberta na Biblioteca antes de abrir outro tópico.' };
    await recarregar();
    if (bloqueado()) return { ok: false, mensagem: 'Há uma edição aberta na Biblioteca.' };
    const s = dados.snippets.find(x => x.id === id);
    if (!s) return { ok: false, mensagem: 'Este snippet não está disponível. Atualize a lista.' };
    if (!consultaUso) consultaUso = { filtros: filtrosUI.valores(), id: selecionadoId, cursor, abertos: [...abertos] };
    montarArvorePerfil();
    filtrosUI.limpar();
    for (const c of chavesDosAncestrais(arvore, id)) abertos.add(c);
    marcarSnippet(id); atualizarLista(); irParaSecao('biblioteca');
    listaVirtual.garantir(chaveDoSnippet(id));
    if (preencher) await abrirPreenchimento(s);
    else $('lista').focus();
    return { ok: true };
  } };
})();
