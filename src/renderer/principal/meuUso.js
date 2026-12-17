'use strict';

(function () {
  const { api, $, el, secaoAtiva, aoMudarSecao } = window.CDSPComum;
  const { pesquisarSnippets, origemDoSnippet } = window.CDSPBusca;
  let dados = { recentes: [], maisUtilizados: [] }, aba = 'recentes', ocupado = false, pedidoCarga = 0, limpeza = null;
  const data = valor => new Date(valor).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  function mensagem(texto) { $('uso-mensagem').textContent = texto || ''; }
  function render() {
    const lista = dados[aba] || [];
    // A busca reduz a lista, preservando sua ordem de recência/frequência.
    const correspondencias = new Map(pesquisarSnippets(lista, { texto: $('uso-busca').value }).map(r => [r.snippet.id, r]));
    const visiveis = lista.filter(i => correspondencias.has(i.id));
    $('uso-recentes').setAttribute('aria-selected', String(aba === 'recentes'));
    $('uso-frequentes').setAttribute('aria-selected', String(aba === 'maisUtilizados'));
    $('uso-recentes').tabIndex = aba === 'recentes' ? 0 : -1;
    $('uso-frequentes').tabIndex = aba === 'maisUtilizados' ? 0 : -1;
    $('uso-resultados').setAttribute('aria-labelledby', aba === 'recentes' ? 'uso-recentes' : 'uso-frequentes');
    $('uso-resumo').textContent = `${visiveis.length} ${visiveis.length === 1 ? 'item' : 'itens'}${aba === 'recentes' ? ' · Até 50 snippets distintos' : ''}`;
    const foco = document.activeElement.closest?.('[data-uso-id]');
    const focoId = foco?.dataset.usoId, focoAcao = document.activeElement.dataset?.acaoUso;
    $('uso-lista').replaceChildren(...visiveis.map(i => {
      const origem = origemDoSnippet(i);
      const botao = (nome, acao, principal = false) => el('button', { type: 'button', 'data-acao-uso': acao, classe: principal ? 'principal' : '', disabled: ocupado || (acao === 'inserir' && !i.podeInserir), aoClicar: () => agir(i, acao) }, nome);
      return el('li', { 'data-uso-id': i.id }, el('h2', { texto: i.label || i.trigger }),
        el('div', { classe: 'uso-origem' }, el('code', { texto: i.trigger }), el('span', { classe: `marcador-origem ${origem.tipo}`, texto: origem.rotulo }), el('span', { texto: origem.caminho })),
        el('p', { classe: 'uso-dados', texto: aba === 'recentes' ? 'Último uso: ' + data(i.ultimoUso) : i.total + (i.total === 1 ? ' uso' : ' usos') + ' · Último: ' + data(i.ultimoUso),
          title: `${i.copias} ${i.copias === 1 ? 'cópia' : 'cópias'}, ${i.insercoes} ${i.insercoes === 1 ? 'inserção' : 'inserções'}` }),
        correspondencias.get(i.id)?.aproximada ? el('span', { classe: 'correspondencia-aproximada', texto: 'Correspondência aproximada' }) : null,
        el('div', { classe: 'uso-acoes' }, botao(i.precisaPreencher ? 'Preencher e inserir' : 'Inserir', 'inserir', true), botao('Copiar', 'copiar'), botao('Abrir na Biblioteca', 'abrir')));
    }));
    if (!visiveis.length) $('uso-lista').append(el('li', { texto: $('uso-busca').value.trim() ? 'Nenhum item encontrado nesta lista.' : 'Nenhum uso registrado nesta lista.' }));
    if (focoId && focoAcao) [...$('uso-lista').querySelectorAll('[data-uso-id]')].find(n => n.dataset.usoId === focoId)?.querySelector(`[data-acao-uso="${focoAcao}"]`)?.focus();
  }
  async function carregar(preservarMensagem = false) {
    const pedido = ++pedidoCarga;
    try {
      const r = await api.listarUso(); if (pedido !== pedidoCarga) return;
      dados = r; if (r.erro || !preservarMensagem) mensagem(r.erro); render();
    } catch { mensagem('Não foi possível carregar Meu uso. Tente abrir a seção novamente.'); }
  }
  async function agir(item, acao) {
    if (ocupado) return;
    if (acao === 'abrir' || (acao === 'inserir' && item.precisaPreencher)) {
      const r = await window.CDSPBiblioteca.abrirDoUso(item.id, acao === 'inserir');
      if (!r.ok) mensagem(r.mensagem); return;
    }
    ocupado = true; render(); mensagem('');
    try {
      const r = acao === 'copiar' ? await api.copiar({ id: item.id, modo: 'texto' }) : await api.inserir({ id: item.id });
      mensagem(r.ok ? acao === 'copiar' ? 'Texto copiado.' : 'Texto inserido.' : r.mensagem || 'A ação não foi concluída.');
    } catch { mensagem('A ação não foi concluída. Tente novamente.'); }
    finally {
      ocupado = false; await carregar(true);
      [...$('uso-lista').querySelectorAll('[data-uso-id]')].find(n => n.dataset.usoId === item.id)?.querySelector(`[data-acao-uso="${acao}"]`)?.focus();
    }
  }
  function trocar(nova) { aba = nova; render(); }
  $('uso-recentes').addEventListener('click', () => trocar('recentes'));
  $('uso-frequentes').addEventListener('click', () => trocar('maisUtilizados'));
  for (const id of ['uso-recentes', 'uso-frequentes']) $(id).addEventListener('keydown', e => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault(); trocar(e.key === 'Home' ? 'recentes' : e.key === 'End' ? 'maisUtilizados' : aba === 'recentes' ? 'maisUtilizados' : 'recentes');
      $(aba === 'recentes' ? 'uso-recentes' : 'uso-frequentes').focus();
    }
  });
  $('uso-busca').addEventListener('input', render);

  async function carregarResumo() {
    try {
      const r = await api.resumoUso();
      $('uso-limpar-recentes').disabled = Boolean(r.erro) || !r.temRecentes;
      $('uso-zerar-contagens').disabled = Boolean(r.erro) || !r.temContagens;
      $('uso-config-mensagem').textContent = r.erro || '';
    } catch { $('uso-config-mensagem').textContent = 'Não foi possível ler o histórico de uso.'; }
  }
  function pedirLimpeza(tipo) {
    limpeza = tipo;
    $('uso-confirmar-texto').textContent = tipo === 'recentes' ? 'Limpar a lista de recentes? As quantidades serão mantidas.' : 'Zerar as quantidades de uso? A lista de recentes será mantida.';
    $('uso-confirmar').hidden = false; $('uso-confirmar-nao').focus();
  }
  $('uso-limpar-recentes').addEventListener('click', () => pedirLimpeza('recentes'));
  $('uso-zerar-contagens').addEventListener('click', () => pedirLimpeza('contagens'));
  $('uso-confirmar-nao').addEventListener('click', () => { $('uso-confirmar').hidden = true; $(limpeza === 'recentes' ? 'uso-limpar-recentes' : 'uso-zerar-contagens').focus(); limpeza = null; });
  $('uso-confirmar-sim').addEventListener('click', async () => {
    if (!limpeza) return;
    $('uso-confirmar-sim').disabled = true;
    try {
      const r = await api.limparUso({ tipo: limpeza });
      if (r.ok) { limpeza = null; $('uso-confirmar').hidden = true; await carregarResumo(); }
      else $('uso-config-mensagem').textContent = r.mensagem || 'Não foi possível limpar.';
    } catch { $('uso-config-mensagem').textContent = 'Não foi possível limpar.'; }
    finally { $('uso-confirmar-sim').disabled = false; }
  });
  api.aoMudarUso(() => {
    if (secaoAtiva() === 'meu-uso' && !ocupado) carregar();
    if (secaoAtiva() === 'configuracoes') carregarResumo();
  });
  api.aoMudar(() => { if (secaoAtiva() === 'meu-uso' && !ocupado) carregar(); });
  aoMudarSecao(secao => { if (secao === 'meu-uso') carregar(); if (secao === 'configuracoes') carregarResumo(); });
})();
