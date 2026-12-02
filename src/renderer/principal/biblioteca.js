'use strict';

// Seção Biblioteca da janela principal. Só fala com o processo principal pelo objeto window.textcdsp (preload).
// Todo texto vindo de fora entra na página por textContent (nunca como HTML).

(function () {
  const { api, $, el, irParaSecao, secaoAtiva } = window.CDSPComum;
  const { filtrarSnippets } = window.CDSPBusca;
  const { montarArvore, linhasVisiveis, chavesDosAncestrais, chaveDe, caminhoDoSnippet, NOME_FAVORITOS, SEPARADOR } = window.CDSPArvore;
  const { podeInserir, MENSAGEM_NAO_INSERIVEL } = window.CDSPInserir;
  const { criarEditor } = window.CDSPEditor;
  const { TAGS_PERMITIDAS, PROPRIEDADES_PERMITIDAS, PROPRIEDADES_PARAGRAFO, normalizarCor, normalizarAlinhamento, normalizarFonte, normalizarTamanho } = window.CDSPFormatacao;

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
      } else if (no.tipo === 'elemento' && TAGS_PERMITIDAS.includes(no.tag)) {
        const e = document.createElement(no.tag);
        if ((no.tag === 'span' || no.tag === 'p') && no.estilo && typeof no.estilo === 'object') {
          for (const propriedade of no.tag === 'p' ? PROPRIEDADES_PARAGRAFO : PROPRIEDADES_PERMITIDAS) {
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
  let confirmandoExclusao = false;
  let mensagem = { texto: '', tipo: '' };

  // Troca o conteúdo do painel. Aceita listas e ignora vazios (replaceChildren transformaria null em "null").
  function mostrarNoPainel(...nos) {
    $('painel').replaceChildren(...nos.flat().filter((no) => no !== null && no !== undefined && no !== false));
  }

  const selecionado = () => dados.snippets.find((s) => s.id === selecionadoId) || null;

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
    const comum = {
      role: 'treeitem',
      'aria-level': String(nivel + 1),
      'aria-selected': chave === cursor ? 'true' : 'false',
      'data-chave': chave,
      aoClicar: () => cliqueNaLinha(chave),
    };
    if (no.tipo === 'snippet') {
      const s = no.snippet;
      return el('li', { ...comum, classe: `n${nivel}` },
        el('span', { classe: 'item-trigger' }, s.trigger,
          s.favorito ? el('span', { classe: 'item-favorito', title: 'Favorito', 'aria-label': 'Favorito', texto: '★' }) : null),
        el('span', { classe: 'item-nome', texto: s.label }),
        modoBusca ? el('span', { classe: 'item-categoria', texto: caminhoDoSnippet(s) }) : null);
    }
    return el('li', { ...comum, 'aria-expanded': aberto ? 'true' : 'false', classe: `no no-${no.tipo} n${nivel}` },
      el('span', { classe: 'seta', 'aria-hidden': 'true', texto: aberto ? '▾' : '▸' }),
      el('span', { classe: 'no-nome', texto: no.nome }),
      el('span', { classe: 'no-total', texto: String(no.total) }));
  }

  function renderLista() {
    const lista = $('lista');
    lista.replaceChildren();
    if (linhas.length === 0) {
      lista.append(el('li', { classe: 'vazio-lista', role: 'presentation', texto: dados.snippets.length === 0 ? 'Nenhum snippet ainda.' : 'Nenhum snippet encontrado.' }));
      return;
    }
    for (const linha of linhas) lista.append(criarItem(linha));
    const atual = lista.querySelector('[aria-selected="true"]');
    if (atual) atual.scrollIntoView({ block: 'nearest' });
  }

  function renderRodape() {
    const total = dados.snippets.length;
    const partes = [`${total} ${total === 1 ? 'snippet' : 'snippets'}`];
    if (dados.atualizadoEmTexto) partes.push(`atualizado em ${dados.atualizadoEmTexto}`);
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
    const texto = $('busca').value;
    modoBusca = texto.trim() !== '';
    if (modoBusca) {
      linhas = filtrarSnippets(dados.snippets, { texto }).map((s) => {
        const no = { tipo: 'snippet', nome: s.trigger, caminho: s.id, snippet: s };
        return { no, chave: chaveDe(no), nivel: 0, paiChave: null, aberto: null };
      });
    } else {
      linhas = linhasVisiveis(arvore, (chave) => abertos.has(chave));
    }
  }

  // Marca um snippet (ou nenhum). Trocar de snippet apaga a mensagem e a confirmação de exclusão do anterior.
  // `chave`: a linha marcada. Um favorito aparece em duas linhas (Favoritos e a pasta de origem), com o mesmo id.
  function marcarSnippet(id, chave) {
    if (id !== selecionadoId) {
      confirmandoExclusao = false;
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
    if (!formulario) renderPainel();
  }

  // A busca mudou. Ao esvaziá-la, a árvore volta com as pastas do snippet marcado abertas, para ele continuar à vista.
  function aoMudarBusca() {
    if (modoBusca && $('busca').value.trim() === '' && selecionadoId) {
      for (const chave of chavesDosAncestrais(arvore, selecionadoId)) abertos.add(chave);
    }
    atualizarLista();
  }

  // Leva o cursor a uma linha visível. Snippet: mostra os detalhes. Pasta ou arquivo: mostra o resumo.
  function irParaChave(chave) {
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
      el('button', {
        id: 'favoritar',
        type: 'button',
        'aria-pressed': s.favorito ? 'true' : 'false',
        title: 'Ctrl+D',
        aoClicar: alternarFavoritoSelecionado,
      }, s.favorito ? '★ Remover dos favoritos' : '☆ Favoritar'),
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
      el('p', { classe: 'trigger-grande', texto: s.trigger }),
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
  function renderResumoDoNo(no) {
    const onde = no.pessoal ? 'Pessoal' : no.favoritos ? NOME_FAVORITOS : no.caminho.split('/').join(SEPARADOR);
    mostrarNoPainel(
      el('h2', { texto: no.nome }),
      el('p', { id: 'caminho-no', classe: 'caminho', texto: `${no.tipo === 'pasta' ? 'Pasta' : 'Arquivo'}: ${onde}` }),
      no.favoritos ? el('p', { classe: 'dica', texto: 'Os seus favoritos, na ordem em que foram marcados. Cada um continua também na pasta de origem. Para tirar um, abra-o e clique em "Remover dos favoritos" (ou Ctrl+D).' }) : null,
      el('p', { classe: 'dica', texto: `${no.total} ${no.total === 1 ? 'snippet' : 'snippets'}. Enter, ou as setas para a direita e para a esquerda, abrem e fecham.` }),
    );
  }

  function renderPainel() {
    if (formulario) return renderFormulario();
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
  async function alternarFavoritoSelecionado() {
    const s = selecionado();
    if (!s) return;
    try {
      const r = await api.alternarFavorito({ id: s.id });
      if (!r.ok) {
        definirMensagem(r.mensagem || 'Não foi possível mudar os favoritos.', 'erro');
        return;
      }
      definirMensagem(r.favorito ? 'Adicionado aos favoritos.' : 'Removido dos favoritos.', '');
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

  async function recarregar({ selecionarTrigger, origem = 'pessoal' } = {}) {
    const anterior = selecionado();
    dados = await api.listar();
    arvore = montarArvore(dados.snippets, dados.favoritos || []);
    if (selecionarTrigger) {
      const novo = dados.snippets.find((s) => s.origem === origem && s.trigger === selecionarTrigger);
      if (novo) {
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

    // Esc: fecha o formulário ou a confirmação aberta; se não houver nada, minimiza a janela (Marco 11).
    if (evento.key === 'Escape') {
      evento.preventDefault();
      if (formulario) cancelarFormulario();
      else if (confirmandoExclusao) {
        confirmandoExclusao = false;
        renderPainel();
      } else window.CDSPComum.minimizar();
      return;
    }

    // Dentro do formulário e de outros campos, as teclas são do campo.
    const emCampo = (tag === 'INPUT' && alvo.id !== 'busca') || tag === 'TEXTAREA' || tag === 'SELECT';
    if (formulario || emCampo) return;

    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      mover(evento.key === 'ArrowDown' ? 1 : -1);
    } else if ((evento.key === 'ArrowRight' || evento.key === 'ArrowLeft') && !modoBusca) {
      // Com o foco na caixa de busca (vazia), as setas laterais também abrem e fecham as pastas.
      evento.preventDefault();
      abrirOuFechar(evento.key === 'ArrowRight' ? 'direita' : 'esquerda');
    } else if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'd') {
      // Ctrl+D favorita ou desfavorita o snippet marcado (Marco 19).
      evento.preventDefault();
      if (selecionado()) alternarFavoritoSelecionado();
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
  $('novo').addEventListener('click', abrirNovo);
  $('faixa-arquivo-abrir').addEventListener('click', abrirArquivo);
  $('faixa-simbolos-corrigir').addEventListener('click', () => corrigirSimbolos());
  api.aoMudar(() => {
    recarregar().catch(() => {});
  });

  recarregar()
    .then(() => $('busca').focus())
    .catch(() => {
      mostrarNoPainel(el('p', { classe: 'vazio-painel', texto: 'Não foi possível carregar a lista de snippets.' }));
    });
})();
