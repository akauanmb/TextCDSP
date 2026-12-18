'use strict';

// Página do painel rápido (Marco 20). Só fala com o processo principal pelo objeto window.textcdspRapido (preload).
// Todo texto vindo de fora entra na página por textContent (nunca como HTML).
//
// Teclado: as setas andam pela lista (os resultados da busca; sem busca, os favoritos abertos), Enter insere no programa
// em que a pessoa estava (com campos, abre a janela completa no formulário; com um recurso que o TextCDSP não preenche,
// copia). O Esc recolhe o painel no ícone (mudança de 07/12/2026; antes, decisão 7 do Marco 20, ele não fazia nada);
// com o formulário de um atalho aberto, o Esc só fecha o formulário.

(function () {
  const api = window.textcdspRapido;
  const { origemDoSnippet } = window.CDSPBusca;
  const F = window.CDSPFiltrosBiblioteca;
  const { MARCAS_DO_RESUMO, ESTILOS_DO_RESUMO } = window.CDSPPainelRapido;
  const { MENSAGEM_NAO_INSERIVEL } = window.CDSPInserir;
  const { normalizarCor, normalizarEndereco } = window.CDSPFormatacao;
  const { valoresIniciais, montarCampos, focarPrimeiro, tratarTeclas, focarAoAtivar } = window.CDSPFormularioCampos;
  const $ = (id) => document.getElementById(id);

  let itens = [], todosItens = [], todasPastas = [], perfil = null, assinaturaDados = null, pastaFavoritaAberta = '';
  const P = window.CDSPPerfil;
  let versaoCatalogo, geracaoResumos = 0;
  const resumos = new Map(), resumosTentados = new Set();
  let favoritos = [];
  let pastas = [];
  let favoritosExpandidos = false;
  let selecionadoId = null;
  let ocupado = false;
  // Atalho com campos: o formulário aberto no painel. { item, campos, valores } ou null.
  let preenchendo = null;
  const filtros = window.CDSPTelaFiltros.criar({ obterItens: () => itens, obterPastas: () => pastas,
    obterFavoritos: () => favoritos, obterTexto: () => $('busca').value, aoAplicar: aoMudarCondicoes });

  function el(tag, atributos, ...filhos) {
    const e = document.createElement(tag);
    for (const [chave, valor] of Object.entries(atributos || {})) {
      if (valor === false || valor === null || valor === undefined) continue;
      if (chave === 'classe') e.className = valor;
      else if (chave === 'texto') e.textContent = valor;
      else if (chave === 'aoClicar') e.addEventListener('click', valor);
      else e.setAttribute(chave, valor === true ? '' : valor);
    }
    for (const filho of filhos.flat()) {
      if (filho === null || filho === undefined || filho === false) continue;
      e.append(typeof filho === 'object' ? filho : document.createTextNode(String(filho)));
    }
    return e;
  }

  function mensagem(texto, tipo) {
    const m = $('mensagem');
    m.textContent = texto || '';
    m.className = `mensagem ${tipo || ''}`.trim();
  }

  // Os favoritos desempatarão resultados da mesma qualidade de correspondência.
  const buscando = () => $('busca').value.trim() !== '' || filtros.quantidade() > 0;
  const consultarResultados = () => {
    if (!buscando()) return { lista: [], total: 0 };
    const condicoes = filtros.valores(), pasta = condicoes.pasta;
    const encontrados = P.priorizar(F.pesquisar(itens, { ...condicoes, texto: $('busca').value }, favoritos.filter(f => f.tipo !== 'pasta').map(f => f.id)), perfil)
      .map(({ snippet, ...correspondencia }) => ({ ...snippet, correspondencia }));
    const total = encontrados.length;
    if (!pasta || $('busca').value.trim() || condicoes.tipo || condicoes.peca || condicoes.guia) return { lista: encontrados.slice(0, 50), total };
    // Navegação abre um nível por vez; a busca continua incluindo todos os descendentes.
    const filhos = pastas.filter(p => p.pai === pasta);
    return { lista: [...filhos, ...encontrados.filter(s => !filhos.some(p => window.CDSPBusca.pertenceAPasta(s, p.pasta)))].slice(0, 50), total };
  };
  const resultados = () => consultarResultados().lista;
  // A lista que as setas percorrem: os resultados, ou, sem busca, os favoritos (se estiverem abertos).
  const listaAtiva = () => (buscando() ? resultados() : favoritosExpandidos ? favoritos : []);

  // ---------------------------------------------------------------------
  // Desenho
  // ---------------------------------------------------------------------

  // Marco 23: o começo de um snippet formatado, com negrito, itálico, sublinhado, tachado, cor e grifo. Monta elemento
  // por elemento (nunca como texto HTML), confere de novo as tags e as cores na página e aplica a cor pelo CSSOM
  // (elemento.style), que a Content-Security-Policy da janela permite.
  function montarResumo(nos, pai) {
    for (const no of nos || []) {
      if (!no || typeof no !== 'object') continue;
      if (no.tipo === 'texto') {
        pai.append(document.createTextNode(String(no.valor)));
      } else if (no.tipo === 'elemento' && no.tag === 'a') {
        // Marco 24: o link aparece, mas é um span (no painel, nada navega).
        const e = document.createElement('span');
        e.className = 'link';
        const endereco = normalizarEndereco(no.href);
        if (endereco) e.title = endereco;
        montarResumo(no.filhos, e);
        pai.append(e);
      } else if (no.tipo === 'elemento' && (MARCAS_DO_RESUMO.includes(no.tag) || no.tag === 'span')) {
        const e = document.createElement(no.tag);
        if (no.tag === 'span' && no.estilo && typeof no.estilo === 'object') {
          for (const propriedade of ESTILOS_DO_RESUMO) {
            const cor = typeof no.estilo[propriedade] === 'string' ? normalizarCor(no.estilo[propriedade]) : null;
            if (cor) e.style.setProperty(propriedade, cor);
          }
        }
        montarResumo(no.filhos, e);
        pai.append(e);
      }
    }
    return pai;
  }

  function comecoDoItem(item) {
    if (Array.isArray(item.comecoFormatado) && item.comecoFormatado.length > 0) {
      return montarResumo(item.comecoFormatado, el('div', { classe: 'item-comeco formatado', title: item.comeco }));
    }
    return el('div', { classe: 'item-comeco', texto: item.comeco });
  }

  function linha(item) {
    if (item.tipo === 'pasta') return el('li', { role: 'option', 'aria-selected': String(item.id === selecionadoId),
      'data-id': item.id, classe: 'item-pasta', title: item.pasta.split('/').join(' › '), aoClicar: () => abrirPasta(item.pasta) },
      el('div', { classe: 'item-texto' }, el('div', { classe: 'item-nome', texto: `▸ ${item.label}` }),
        el('div', { classe: 'item-caminho', texto: item.pasta.split('/').join(' › ') }),
        el('div', { classe: 'item-comeco', texto: `${item.total} snippet(s)` })),
      el('button', { type: 'button', classe: `estrela${item.favorito ? ' favorito' : ''}`,
        'aria-label': `${item.favorito ? 'Tirar dos favoritos' : 'Favoritar'}: ${item.label}`, 'aria-pressed': String(item.favorito),
        aoClicar: e => { e.stopPropagation(); favoritar(item); } }, item.favorito ? '★' : '☆'),
      el('button', { type: 'button', aoClicar: e => { e.stopPropagation(); abrirPasta(item.pasta); } }, 'Abrir'));
    const origem = origemDoSnippet(item);
    const li = el('li', {
      role: 'option',
      'aria-selected': item.id === selecionadoId ? 'true' : 'false',
      'data-id': item.id,
      title: item.label,
      aoClicar: () => {
        selecionadoId = item.id;
        atualizarSelecao();
      },
    },
    el('div', { classe: 'item-texto' },
      el('div', { classe: 'item-topo' },
        el('span', { classe: 'item-nome', texto: item.label }),
        el('span', { classe: 'item-trigger', texto: item.trigger })),
      el('div', { classe: 'item-origem', title: origem.caminho },
        el('span', { classe: `marcador-origem ${origem.tipo}`, texto: origem.rotulo }),
        el('span', { classe: 'item-caminho', texto: origem.caminho })),
      item.correspondencia?.aproximada ? el('span', { classe: 'correspondencia-aproximada', texto: 'Correspondência aproximada' }) : null,
      comecoDoItem(item)),
    el('div', { classe: 'item-acoes' },
      // Favoritar: só a estrela. Vazia (☆) quando não é favorito; amarela (★) quando é.
      el('button', {
        type: 'button',
        classe: `estrela${item.favorito ? ' favorito' : ''}`,
        'aria-pressed': item.favorito ? 'true' : 'false',
        'aria-label': item.favorito ? `Tirar ${item.trigger} dos favoritos` : `Favoritar ${item.trigger}`,
        title: item.favorito ? 'Tirar dos favoritos' : 'Favoritar',
        aoClicar: (e) => {
          e.stopPropagation();
          favoritar(item);
        },
      }, item.favorito ? '★' : '☆'),
      el('button', {
        type: 'button',
        classe: 'principal',
        disabled: !item.podeInserir,
        title: !item.podeInserir ? MENSAGEM_NAO_INSERIVEL : item.precisaPreencher ? 'Preencher os campos e inserir' : 'Inserir no programa em que você estava',
        aoClicar: (e) => {
          e.stopPropagation();
          inserir(item);
        },
      }, 'Inserir'),
      el('button', {
        type: 'button',
        title: 'Copiar o texto',
        aoClicar: (e) => {
          e.stopPropagation();
          copiar(item);
        },
      }, 'Copiar')));
    return li;
  }

  function solicitarResumosVisiveis() {
    if (!api.lerResumos) return;
    const visiveis = [...document.querySelectorAll('#resultados [data-id], #favoritos [data-id]')].filter(no => {
      const area = no.parentElement.getBoundingClientRect(), retangulo = no.getBoundingClientRect();
      return retangulo.height > 0 && retangulo.bottom > area.top && retangulo.top < area.bottom;
    });
    const ids = [...new Set(visiveis.map(no => no.dataset.id))].filter(id => {
      const item = todosItens.find(i => i.id === id);
      return item?.comecoFormatado === null && !resumosTentados.has(id);
    }).slice(0, 50);
    if (!ids.length) return;
    ids.forEach(id => resumosTentados.add(id));
    const geracao = geracaoResumos;
    api.lerResumos({ ids, ...(versaoCatalogo === undefined ? {} : { versaoCatalogo }) }).then(r => {
      if (geracao !== geracaoResumos) return;
      if (r.mudou) { carregar(); return; }
      if (!r.ok || (versaoCatalogo !== undefined && r.versaoCatalogo !== versaoCatalogo)) return;
      for (const resumo of r.resumos) {
        const item = todosItens.find(i => i.id === resumo.id); if (!item) continue;
        item.comecoFormatado = resumo.comecoFormatado; resumos.set(item.id, resumo.comecoFormatado);
        if (resumos.size > 100) resumos.delete(resumos.keys().next().value);
        for (const no of document.querySelectorAll('#resultados [data-id], #favoritos [data-id]')) {
          if (no.dataset.id === item.id) no.querySelector('.item-comeco')?.replaceWith(comecoDoItem(item));
        }
      }
    }).catch(() => {}); // A prévia em texto continua disponível; a próxima carga tenta novamente.
  }

  const listasVirtuais = new Map(['resultados', 'favoritos'].map(id => [id, window.CDSPListaVirtual.criar({
    raiz: $(id), chave: i => i.id, estimar: () => 84,
    assinar: i => JSON.stringify([i.tipo, i.label, i.trigger, i.categoria, i.comeco, i.podeInserir, i.precisaPreencher, Boolean(i.correspondencia?.aproximada)]),
    criarNo: linha, obterAtivo: () => selecionadoId,
    criarVazio: texto => el('li', { classe: 'vazio', role: 'presentation', texto }),
    aoRenderizar: solicitarResumosVisiveis,
    atualizarNo: (no, item, indice) => {
      const resumo = resumos.get(item.id);
      if (resumo && no._resumoFormatado !== resumo) { no.querySelector('.item-comeco')?.replaceWith(comecoDoItem({ ...item, comecoFormatado: resumo })); no._resumoFormatado = resumo; }
      no.setAttribute('aria-selected', String(item.id === selecionadoId)); no.setAttribute('aria-posinset', String(indice + 1));
      no.setAttribute('aria-setsize', $(id).dataset.totalItens);
      const estrela = no.querySelector('button.estrela');
      if (estrela) {
        if (estrela.textContent !== (item.favorito ? '★' : '☆')) estrela.textContent = item.favorito ? '★' : '☆';
        estrela.classList.toggle('favorito', Boolean(item.favorito)); estrela.setAttribute('aria-pressed', String(Boolean(item.favorito)));
        estrela.setAttribute('aria-label', `${item.favorito ? 'Tirar dos favoritos' : 'Favoritar'}: ${item.trigger || item.label}`);
      }
    } })]));
  const selecoesRenderizadas = new Map();
  function desenharLista(ul, lista, vazio) {
    listasVirtuais.get(ul.id).definir(lista, { garantir: selecoesRenderizadas.get(ul.id) !== selecionadoId ? selecionadoId : null, mensagemVazia: vazio });
    selecoesRenderizadas.set(ul.id, selecionadoId);
  }
  function atualizarSelecao() {
    for (const [id, lista] of listasVirtuais) { lista.atualizar(selecionadoId); selecoesRenderizadas.set(id, selecionadoId); }
  }

  function desenhar() {
    const pasta = pastas.find(p => p.pasta === filtros.valores().pasta);
    $('navegacao-pasta').hidden = !pasta;
    $('favoritar-pasta').textContent = pasta?.favorito ? '★' : '☆';
    $('favoritar-pasta').setAttribute('aria-pressed', String(Boolean(pasta?.favorito)));
    $('favoritar-pasta').setAttribute('aria-label', `${pasta?.favorito ? 'Tirar dos favoritos' : 'Favoritar pasta'}: ${pasta?.label || ''}`);
    $('favoritar-pasta').classList.toggle('favorito', Boolean(pasta?.favorito));
    $('alternar-favoritos').setAttribute('aria-expanded', favoritosExpandidos ? 'true' : 'false');
    $('seta-favoritos').textContent = favoritosExpandidos ? '▾' : '▸';
    $('total-favoritos').textContent = String(favoritos.length);
    $('favoritos').hidden = !favoritosExpandidos;
    $('bloco-favoritos').hidden = buscando();
    document.body.classList.toggle('buscando', buscando());
    const texto = $('busca').value.trim(), ativo = buscando(), consulta = consultarResultados(), encontrados = consulta.lista;
    // Com texto na busca, o bloco dos favoritos some e os resultados ocupam o espaço dele (classe "buscando").
    $('bloco-favoritos').hidden = ativo;
    document.body.classList.toggle('buscando', ativo);
    desenharLista($('resultados'), encontrados, ativo ? 'Nenhum snippet encontrado.' : '');
    desenharLista($('favoritos'), favoritos, 'Nenhum favorito. Busque um atalho e clique na estrela (☆) dele.');
    const total = consulta.total;
    $('total-resultados').textContent = ativo ? `${encontrados.length < total ? `${encontrados.length} de ` : ''}${total} ${total === 1 ? 'resultado' : 'resultados'}` : '';
    if (pasta && !texto && filtros.quantidade() === 1) $('total-resultados').textContent = `${total} snippet(s) nesta pasta e subpastas`;
    solicitarResumosVisiveis();
  }

  // ---------------------------------------------------------------------
  // Ações
  // ---------------------------------------------------------------------

  async function inserir(item) {
    if (ocupado) return;
    if (!item.podeInserir) {
      await copiar(item);
      return;
    }
    // Atalho com campos: o formulário de preenchimento abre aqui mesmo, no painel.
    if (item.precisaPreencher) {
      await abrirFormulario(item);
      return;
    }
    ocupado = true;
    mensagem('');
    try {
      // O painel some durante a colagem (o Windows devolve o foco ao seu programa) e volta em seguida.
      const r = await api.inserir({ id: item.id });
      if (r && r.ok) mensagem(`${item.trigger} inserido.`, 'ok');
      else mensagem((r && r.mensagem) || 'Não foi possível inserir. Use Copiar e cole com Ctrl+V.', 'erro');
    } catch {
      mensagem('Não foi possível inserir. Use Copiar e cole com Ctrl+V.', 'erro');
    } finally {
      ocupado = false;
    }
  }

  async function copiar(item) {
    if (ocupado) return;
    ocupado = true;
    try {
      const r = await api.copiar({ id: item.id });
      if (r && r.ok) mensagem(`Copiado: cole com Ctrl+V.${item.precisaPreencher || !item.podeInserir ? ' (Este atalho tem campos: preencha depois de colar, ou use Inserir.)' : ''}`, 'ok');
      else mensagem((r && r.mensagem) || 'Não foi possível copiar. Tente de novo.', 'erro');
    } catch {
      mensagem('Não foi possível copiar. Tente de novo.', 'erro');
    } finally {
      ocupado = false;
    }
  }

  // A estrela: favorita ou desfavorita e relê a lista (o item entra ou sai de "Favoritos").
  async function favoritar(item) {
    if (ocupado) return;
    ocupado = true;
    try {
      const r = await api.favoritar(item.tipo === 'pasta' ? { chave: item.chave } : { id: item.id });
      if (r && r.ok) mensagem(r.favorito ? `${item.trigger || item.label} adicionado aos favoritos.` : `${item.trigger || item.label} removido dos favoritos.`, 'ok');
      else mensagem((r && r.mensagem) || 'Não foi possível mudar os favoritos. Tente de novo.', 'erro');
    } catch {
      mensagem('Não foi possível mudar os favoritos. Tente de novo.', 'erro');
    } finally {
      ocupado = false;
    }
    await carregar();
  }

  // ---------------------------------------------------------------------
  // Formulário de preenchimento (atalho com campos), no próprio painel
  // ---------------------------------------------------------------------

  // Os campos vêm do processo principal (rótulos, tipos, valor padrão e os rótulos das opções; os textos das opções
  // ficam lá). Cada escolha começa na primeira opção; cada campo de texto, no valor padrão dele.
  async function abrirFormulario(item) {
    let r;
    try {
      r = await api.campos({ id: item.id });
    } catch {
      r = { ok: false, mensagem: 'Não foi possível abrir o formulário. Tente de novo.' };
    }
    if (!r || !r.ok) {
      mensagem((r && r.mensagem) || 'Não foi possível abrir o formulário.', 'erro');
      return;
    }
    comecarFormulario(item, r, false);
  }

  // `doGancho` (Marco 26): a pessoa digitou o atalho em outro programa e o formulário abriu sozinho. O Espanso já apagou
  // o atalho; Cancelar (ou Esc) não escreve nada e, se o painel foi aberto só para isso, ele volta a ser o ícone.
  function comecarFormulario(item, r, doGancho) {
    if (filtros.estaAberta()) filtros.cancelar(false);
    preenchendo = { item, trigger: r.trigger, label: r.label, campos: r.campos, valores: valoresIniciais(r.campos), doGancho };
    $('formulario-voltar').textContent = doGancho ? 'Cancelar' : 'Voltar';
    $('formulario-dica').textContent = doGancho ? 'Ctrl+Enter insere. Esc cancela.' : 'Ctrl+Enter insere. Esc volta para a lista.';
    mensagem('');
    desenharFormulario();
    focarFormulario();
  }

  function desenharFormulario() {
    const aberto = Boolean(preenchendo);
    $('formulario').hidden = !aberto;
    document.body.classList.toggle('preenchendo', aberto);
    if (!aberto) {
      $('formulario-campos').replaceChildren();
      return;
    }
    $('formulario-trigger').textContent = preenchendo.trigger;
    $('formulario-nome').textContent = preenchendo.label;
    montarCampos($('formulario-campos'), preenchendo.campos, preenchendo.valores);
  }

  function focarFormulario() {
    focarPrimeiro($('formulario-campos'));
  }

  // Fim de um formulário aberto pelo gancho: o processo principal decide se o painel continua (estava aberto) ou some.
  function avisarFimDoGancho(p) {
    if (p && p.doGancho) api.formularioFechado().catch(() => {});
  }

  function fecharFormulario() {
    const p = preenchendo;
    preenchendo = null;
    desenharFormulario();
    desenhar();
    $('busca').focus();
    avisarFimDoGancho(p);
  }

  // Manda só o id e as respostas: o texto é montado no processo principal, que confere as respostas de novo.
  async function enviarFormulario(modo) {
    const p = preenchendo;
    if (!p || ocupado) return;
    ocupado = true;
    mensagem('');
    const respostas = { ...p.valores };
    try {
      const r = modo === 'copiar' ? await api.copiar({ id: p.item.id, respostas }) : await api.inserir({ id: p.item.id, respostas });
      if (!r || !r.ok) {
        mensagem((r && r.mensagem) || (modo === 'copiar' ? 'Não foi possível copiar. Tente de novo.' : 'Não foi possível inserir. Use Copiar e cole com Ctrl+V.'), 'erro');
        return;
      }
      // Inserido ou copiado: o formulário fecha e o painel volta para a lista.
      if (preenchendo === p) {
        preenchendo = null;
        desenharFormulario();
        desenhar();
      }
      mensagem(modo === 'copiar' ? 'Copiado: cole com Ctrl+V.' : `${p.trigger} inserido.`, 'ok');
      avisarFimDoGancho(p);
    } catch {
      mensagem(modo === 'copiar' ? 'Não foi possível copiar. Tente de novo.' : 'Não foi possível inserir. Use Copiar e cole com Ctrl+V.', 'erro');
    } finally {
      ocupado = false;
    }
  }

  $('formulario-inserir').addEventListener('click', () => enviarFormulario('inserir'));
  $('formulario-copiar').addEventListener('click', () => enviarFormulario('copiar'));
  $('formulario-voltar').addEventListener('click', fecharFormulario);
  // No formulário, o Esc só volta para a lista (o painel continua aberto); Ctrl+Enter insere;
  // Enter num campo de uma linha vai para o próximo campo (no último, insere).
  tratarTeclas($('formulario'), $('formulario-campos'), { aoInserir: () => enviarFormulario('inserir'), aoCancelar: fecharFormulario });
  focarAoAtivar($('formulario-campos'), () => Boolean(preenchendo));

  // Marco 26: a pessoa digitou um atalho com campos em outro programa; o processo principal manda os campos.
  api.aoAbrirFormulario((dados) => {
    if (!dados || typeof dados.id !== 'string' || !Array.isArray(dados.campos)) return;
    comecarFormulario({ id: dados.id, trigger: String(dados.trigger || '') }, dados, true);
  });

  // Enter: insere o marcado (com campos, abre o formulário no painel; sem Inserir possível, copia).
  function agirNoMarcado() {
    const item = listaAtiva().find((i) => i.id === selecionadoId);
    if (item?.tipo === 'pasta') abrirPasta(item.pasta);
    else if (item) inserir(item);
  }

  function mover(passo) {
    const lista = listaAtiva();
    if (lista.length === 0) return;
    const atual = lista.findIndex((i) => i.id === selecionadoId);
    const novo = atual === -1 ? 0 : Math.min(Math.max(atual + passo, 0), lista.length - 1);
    selecionadoId = lista[novo].id;
    atualizarSelecao();
  }

  // ---------------------------------------------------------------------
  // Dados
  // ---------------------------------------------------------------------

  function atualizarEscopo() {
    itens = todosItens.filter(s => P.corresponde(s, perfil)
      || (pastaFavoritaAberta && window.CDSPBusca.pertenceAPasta(s, pastaFavoritaAberta)));
    pastas = todasPastas.filter(p => P.caminhoVisivel(p.pasta, perfil)
      || (pastaFavoritaAberta && (p.pasta === pastaFavoritaAberta || p.pasta.startsWith(pastaFavoritaAberta + '/')))
      || favoritos.some(f => f.tipo === 'pasta' && f.pasta === p.pasta));
  }
  const cargaPainel = window.CDSPCargaCompartilhada.criar({ ler: () => api.listar(), aplicar: aplicarDados });
  function carregar() { return cargaPainel.carregar().catch(() => mensagem('Não foi possível carregar os snippets. Abra o TextCDSP completo.', 'erro')); }
  function aplicarDados(dados) {
    const assinatura = JSON.stringify([dados.versaoCatalogo === undefined ? dados.itens : dados.versaoCatalogo, dados.favoritos,
      dados.pastas, dados.perfil, dados.favoritosExpandidos]);
    if (assinatura === assinaturaDados && favoritosExpandidos === (dados.favoritosExpandidos === true)) {
      for (const item of todosItens) if (item.resumoDinamico) { resumos.delete(item.id); resumosTentados.delete(item.id); }
      solicitarResumosVisiveis(); return;
    }
    assinaturaDados = assinatura;
    if (dados.versaoCatalogo !== versaoCatalogo) resumos.clear();
    versaoCatalogo = dados.versaoCatalogo; geracaoResumos++; resumosTentados.clear();
    todosItens = dados.itens || [];
    for (const item of todosItens) if (resumos.has(item.id) && !item.resumoDinamico) item.comecoFormatado = resumos.get(item.id);
    perfil = dados.perfil;
    favoritos = dados.favoritos || [];
    todasPastas = dados.pastas || [];
    atualizarEscopo();
    const resumo = P.resumo(perfil), padrao = P.normalizar(perfil);
    $('perfil-resumo-rapido').textContent = padrao.setores.length ? `${padrao.setores.length} setor(es)` : padrao.funcao;
    $('perfil-resumo-rapido').title = resumo;
    $('perfil-resumo-rapido').hidden = !padrao.setores.length && padrao.funcao === 'Geral';
    favoritosExpandidos = dados.favoritosExpandidos === true;
    filtros.atualizar();
    const lista = listaAtiva();
    if (!lista.some(i => i.id === selecionadoId)) selecionadoId = lista.length > 0 ? lista[0].id : null;
    desenhar();
  }

  // ---------------------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------------------

  $('busca').addEventListener('input', () => {
    const lista = listaAtiva();
    selecionadoId = lista.length > 0 ? lista[0].id : null;
    mensagem('');
    desenhar();
  });

  function abrirPasta(pasta) {
    if (!pasta) pastaFavoritaAberta = '';
    else if (favoritos.some(f => f.tipo === 'pasta' && f.pasta === pasta)) pastaFavoritaAberta = pasta;
    atualizarEscopo();
    filtros.definirPasta(pasta);
    aoMudarCondicoes();
  }
  function aoMudarCondicoes() {
    const pasta = filtros.valores().pasta;
    if (!pasta || (pastaFavoritaAberta && pasta !== pastaFavoritaAberta && !pasta.startsWith(pastaFavoritaAberta + '/'))) pastaFavoritaAberta = '';
    if (pasta && favoritos.some(f => f.tipo === 'pasta' && f.pasta === pasta)) pastaFavoritaAberta = pasta;
    atualizarEscopo();
    const lista = listaAtiva();
    selecionadoId = lista.length ? lista[0].id : null;
    mensagem('');
    desenhar();
  }
  for (const id of ['resultados', 'favoritos']) $(id).addEventListener('scroll', solicitarResumosVisiveis, { passive: true });
  $('abrir-filtros').addEventListener('click', () => { if (!preenchendo && !ocupado) filtros.abrir(); });
  $('todas-pastas').addEventListener('click', () => abrirPasta(''));
  $('voltar-pasta').addEventListener('click', () => abrirPasta(pastas.find(p => p.pasta === filtros.valores().pasta)?.pai || ''));
  $('favoritar-pasta').addEventListener('click', () => {
    const pasta = pastas.find(p => p.pasta === filtros.valores().pasta); if (pasta) favoritar(pasta);
  });

  function navegarLista(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      mover(e.key === 'ArrowDown' ? 1 : -1);
    } else if (['Home', 'End', 'PageDown', 'PageUp'].includes(e.key) && e.target.tagName !== 'INPUT') {
      e.preventDefault();
      const lista = listaAtiva(), atual = Math.max(0, lista.findIndex(i => i.id === selecionadoId));
      const visor = $(buscando() ? 'resultados' : 'favoritos'), passo = Math.max(1, Math.floor(visor.clientHeight / 84));
      const indice = e.key === 'Home' ? 0 : e.key === 'End' ? lista.length - 1 : Math.min(lista.length - 1, Math.max(0, atual + (e.key === 'PageDown' ? passo : -passo)));
      selecionadoId = lista[indice]?.id || null; atualizarSelecao();
    } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      agirNoMarcado();
    }
  }
  $('busca').addEventListener('keydown', navegarLista);
  for (const id of ['resultados', 'favoritos']) { $(id).tabIndex = 0; $(id).addEventListener('keydown', navegarLista); }

  $('alternar-favoritos').addEventListener('click', () => {
    favoritosExpandidos = !favoritosExpandidos;
    api.definirFavoritosExpandidos(favoritosExpandidos).catch(() => {});
    if (!buscando()) {
      const lista = listaAtiva();
      selecionadoId = lista.length > 0 ? lista[0].id : null;
    }
    desenhar();
  });

  $('recolher').addEventListener('click', () => api.recolher().catch(() => {}));

  // Esc fora do formulário: o painel vira o ícone, como o botão "Recolher" (07/12/2026). Dentro do formulário, o Esc já
  // foi tratado (fecha só o formulário, com preventDefault) e não chega aqui como pedido de recolher.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || preenchendo || filtros.estaAberta()) return;
    e.preventDefault();
    api.recolher().catch(() => {});
  });
  $('abrir-completo').addEventListener('click', () => api.abrirCompleto().catch(() => {}));

  // O painel apareceu: relê a lista (os favoritos podem ter mudado na janela completa) e, se foi pelo clique no ícone,
  // põe o cursor na busca.
  api.aoMostrar((focar) => {
    carregar().then(() => {
      if (!focar) return;
      if (filtros.estaAberta()) return;
      // Com o formulário de um atalho aberto, o cursor vai para o primeiro campo dele.
      if (preenchendo) {
        focarFormulario();
        return;
      }
      $('busca').focus();
      $('busca').select();
    });
  });

  api.aoMudarPerfil?.(() => {
    cargaPainel.invalidar();
    pastaFavoritaAberta = '';
    carregar();
  });
  carregar();
})();
