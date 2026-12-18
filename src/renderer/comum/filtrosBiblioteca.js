'use strict';

// Controles comuns às duas janelas. Somente navegação, sem acesso a IPC/conteúdo de inserção.
(function () {
  const F = window.CDSPFiltrosBiblioteca;
  const el = (tag, atributos = {}, ...filhos) => {
    const no = document.createElement(tag);
    for (const [chave, valor] of Object.entries(atributos)) {
      if (chave === 'texto') no.textContent = valor;
      else if (chave === 'classe') no.className = valor;
      else no.setAttribute(chave, valor);
    }
    no.append(...filhos); return no;
  };
  function criar({ raiz, campoBusca, campoPasta, obterSnippets, obterFavoritos = () => [], aoMudar, compacto = false }) {
    const estado = { tipo: '', peca: '', guia: '' };
    const cards = el('div', { classe: 'cards-filtros', role: 'group', 'aria-label': 'Tipo de conteúdo' });
    const avancados = el('details', { classe: 'filtros-avancados' });
    avancados.open = !compacto;
    const peca = el('select', { id: 'filtro-peca', 'aria-describedby': 'aviso-peca' });
    const guia = el('select', { id: 'filtro-guia' });
    const explicacao = el('span', { texto: ' Confira se este tópico se aplica à peça escolhida.' }); explicacao.hidden = true;
    const informacao = el('button', { type: 'button', texto: 'ⓘ', title: 'Sobre a classificação sugerida', 'aria-label': 'Sobre a classificação sugerida', 'aria-expanded': 'false' });
    informacao.addEventListener('click', () => { explicacao.hidden = !explicacao.hidden; informacao.setAttribute('aria-expanded', String(!explicacao.hidden)); });
    const aviso = el('p', { id: 'aviso-peca', classe: 'aviso-filtros', texto: 'Classificação sugerida ' }, informacao, explicacao);
    avancados.append(el('summary', { texto: 'Peça processual e guia de origem' }),
      el('label', { classe: 'filtro-pasta', for: 'filtro-peca', texto: 'Peça processual' }, peca),
      el('label', { classe: 'filtro-pasta', for: 'filtro-guia', texto: 'Guia de origem' }, guia), aviso);
    const ativos = el('div', { classe: 'filtros-ativos', role: 'group', 'aria-label': 'Filtros ativos' });
    raiz.classList.add('filtros-combinados'); raiz.append(...(compacto ? [cards, ativos, avancados] : [cards, avancados, ativos]));
    function valores() { return { ...estado, pasta: campoPasta.value, texto: campoBusca.value }; }
    const temExtras = () => Boolean(estado.tipo || estado.peca || estado.guia);
    function limpar() {
      estado.tipo = estado.peca = estado.guia = ''; campoPasta.value = ''; campoBusca.value = '';
    }
    function alterar(chave, valor) { estado[chave] = valor; aoMudar(); }
    peca.addEventListener('change', () => alterar('peca', peca.value));
    guia.addEventListener('change', () => alterar('guia', guia.value));
    function preencher(campo, opcoes, titulo, selecionado) {
      campo.replaceChildren(el('option', { value: '', texto: titulo }), ...opcoes.map(o => el('option', {
        value: o.id, texto: `${o.nome}${o.sugerida ? ' — sugerida' : ''} (${o.total})`, title: o.nome,
      })));
      campo.value = selecionado;
      campo.title = campo.selectedOptions[0]?.textContent || titulo;
    }
    function atualizar({ reconciliar = false } = {}) {
      const snippets = obterSnippets();
      if (reconciliar) {
        const disponiveis = F.opcoes(snippets);
        if (!disponiveis.tipos.some(t => t.id === estado.tipo)) estado.tipo = '';
        if (!disponiveis.pecas.some(t => t.id === estado.peca)) estado.peca = '';
        if (!disponiveis.guias.some(t => t.id === estado.guia)) estado.guia = '';
      }
      const avaliacao = F.avaliar(snippets, valores(), obterFavoritos());
      const facetas = avaliacao.facetas;
      const focado = cards.contains(document.activeElement) ? document.activeElement.dataset.tipoFiltro : null;
      cards.replaceChildren(...[{ id: '', nome: 'Todos', total: facetas.totalTipos }, ...facetas.tipos].map(t => {
        const b = el('button', { type: 'button', classe: `card-filtro ${t.id || 'todos'}`, 'data-tipo-filtro': t.id,
          'aria-pressed': String(estado.tipo === t.id), texto: `${t.nome} · ${t.total}` });
        b.addEventListener('click', () => alterar('tipo', estado.tipo === t.id ? '' : t.id)); return b;
      }));
      if (focado !== null) [...cards.children].find(c => c.dataset.tipoFiltro === focado)?.focus();
      preencher(peca, facetas.pecas, 'Todas as peças', estado.peca);
      preencher(guia, facetas.guias, 'Todas as guias', estado.guia);
      const contagens = new Map(facetas.pastas.map(p => [p.id, p.total]));
      for (const opcao of campoPasta.options) {
        if (!opcao.value) continue;
        if (!opcao.dataset.rotulo) opcao.dataset.rotulo = opcao.textContent;
        opcao.textContent = `${opcao.dataset.rotulo} (${contagens.get(opcao.value) || 0})`;
      }
      campoPasta.title = campoPasta.selectedOptions[0]?.textContent || 'Todas as subpastas';
      const filtro = valores();
      const nomes = { tipo: facetas.tipos.find(t => t.id === estado.tipo)?.nome,
        peca: facetas.pecas.find(t => t.id === estado.peca)?.nome,
        guia: facetas.guias.find(t => t.id === estado.guia)?.nome,
        pasta: campoPasta.value.split('/').join(' › '), texto: campoBusca.value.trim() };
      ativos.replaceChildren();
      for (const chave of ['tipo', 'peca', 'pasta', 'guia', 'texto']) {
        if (!filtro[chave] || !nomes[chave]) continue;
        const rotulo = { tipo: 'Tipo', peca: 'Peça', pasta: 'Subpasta', guia: 'Guia', texto: 'Busca' }[chave];
        const b = el('button', { type: 'button', classe: 'filtro-ativo', 'data-remover-filtro': chave,
          'aria-label': `Remover filtro ${rotulo}: ${nomes[chave]}`, title: nomes[chave], texto: `${rotulo}: ${nomes[chave]} ×` });
        b.addEventListener('click', () => {
          if (chave === 'pasta') campoPasta.value = '';
          else if (chave === 'texto') campoBusca.value = '';
          else estado[chave] = '';
          aoMudar(); campoBusca.focus();
        }); ativos.append(b);
      }
      if (ativos.children.length) {
        const b = el('button', { type: 'button', classe: 'limpar-filtros', texto: 'Limpar filtros', 'data-limpar-filtros': '' });
        b.addEventListener('click', () => { limpar(); aoMudar(); campoBusca.focus(); }); ativos.append(b);
      }
      aviso.hidden = !facetas.pecas.some(p => p.id === estado.peca && p.sugerida);
      return avaliacao;
    }
    function definir(valores) {
      for (const chave of ['tipo', 'peca', 'guia']) estado[chave] = valores[chave] || '';
      campoPasta.value = valores.pasta || ''; campoBusca.value = valores.texto || '';
      atualizar({ reconciliar: true });
    }
    return { valores, temExtras, limpar, atualizar, definir };
  }
  window.CDSPControlesFiltros = { criar };
})();
