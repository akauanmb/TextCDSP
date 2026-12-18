'use strict';

// Tela temporária. As escolhas em edição nunca alteram as condições aplicadas à lista.
(function () {
  const F = window.CDSPFiltrosBiblioteca;
  function criar({ obterItens, obterPastas, obterFavoritos, obterTexto, aoAplicar }) {
    const $ = id => document.getElementById(id), tela = $('tela-filtros');
    const campos = { tipo: $('filtro-tipo'), peca: $('filtro-peca'), pasta: $('filtro-pasta'), guia: $('filtro-guia') };
    let aplicados = F.normalizarCondicoes(), rascunho = null;
    const pastasExtras = () => obterPastas().map(p => p.pasta);
    function resumo() {
      const quantidade = F.contarCondicoes(aplicados);
      $('quantidade-filtros').textContent = quantidade ? String(quantidade) : '';
      $('quantidade-filtros').hidden = !quantidade;
      $('abrir-filtros').setAttribute('aria-label', quantidade ? `Filtros: ${quantidade} ${quantidade === 1 ? 'ativo' : 'ativos'}` : 'Filtros');
      $('abrir-filtros').setAttribute('aria-expanded', String(tela.open));
      $('limpar-filtros-rapido').hidden = !quantidade;
      const f = F.opcoes(obterItens());
      const nomes = [f.tipos.find(t => t.id === aplicados.tipo)?.nome, f.pecas.find(p => p.id === aplicados.peca)?.nome,
        aplicados.pasta.split('/').join(' › '), f.guias.find(g => g.id === aplicados.guia)?.nome].filter(Boolean);
      $('abrir-filtros').title = nomes.length ? 'Filtros ativos: ' + nomes.join(' · ') : 'Filtrar por tipo, peça, pasta e guia de origem';
    }
    function preencher(campo, opcoes, titulo, valor, favoritas = []) {
      const opcao = (nome, id) => { const e = document.createElement('option'); e.value = id; e.textContent = nome; return e; };
      const montarOpcao = o => opcao(`${o.nome} (${o.total})`, o.id);
      const destacadas = opcoes.filter(o => favoritas.includes(o.id));
      if (destacadas.length) {
        const grupo = (nome, lista) => { const g = document.createElement('optgroup'); g.label = nome; g.append(...lista.map(montarOpcao)); return g; };
        campo.replaceChildren(opcao(titulo, ''), grupo('Pastas favoritas', destacadas), grupo('Pastas', opcoes.filter(o => !favoritas.includes(o.id))));
      } else campo.replaceChildren(opcao(titulo, ''), ...opcoes.map(montarOpcao));
      campo.value = valor;
      campo.title = campo.selectedOptions[0]?.textContent || titulo;
    }
    function desenhar() {
      const valores = rascunho || aplicados, itens = obterItens();
      const avaliacao = F.avaliar(itens, { ...valores, texto: obterTexto() });
      const f = avaliacao.facetas;
      preencher(campos.tipo, f.tipos, 'Todos os tipos', valores.tipo);
      preencher(campos.peca, f.pecas.map(p => ({ ...p, nome: p.nome + (p.sugerida ? ' — sugerida' : '') })), 'Todas as peças', valores.peca);
      const pastas = [...new Set([...f.pastas.map(p => p.id), ...pastasExtras()])].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
      preencher(campos.pasta, pastas.map(id => ({ id, nome: id.split('/').join(' › '), total: f.pastas.find(p => p.id === id)?.total || 0 })), 'Todas as pastas', valores.pasta,
        obterFavoritos().filter(f => f.tipo === 'pasta').map(f => f.pasta));
      preencher(campos.guia, f.guias, 'Todas as guias', valores.guia);
      $('filtros-sugestao').hidden = !f.pecas.some(p => p.id === valores.peca && p.sugerida);
      const total = avaliacao.resultados.length;
      $('filtros-previa').textContent = `${total} ${total === 1 ? 'resultado' : 'resultados'} com esta seleção`;
      resumo();
    }
    function fechar(focar = true) {
      if (tela.open) tela.close();
      rascunho = null; resumo();
      if (focar) $('abrir-filtros').focus();
    }
    function aplicar() {
      if (!rascunho) return;
      aplicados = F.reconciliarCondicoes(obterItens(), rascunho, pastasExtras());
      fechar(false); aoAplicar(); $('busca').focus();
    }
    function limpar() {
      aplicados = F.normalizarCondicoes(); fechar(false); aoAplicar(); $('busca').focus();
    }
    function abrir() {
      if (tela.open) return;
      rascunho = { ...aplicados }; desenhar(); $('abrir-filtros').focus(); tela.showModal(); resumo();
      $('filtros-corpo').scrollTop = 0; campos.tipo.focus();
    }
    for (const [chave, campo] of Object.entries(campos)) campo.addEventListener('change', () => {
      if (!rascunho) return;
      rascunho[chave] = campo.value; desenhar();
    });
    $('filtros-aplicar').addEventListener('click', aplicar);
    $('filtros-limpar').addEventListener('click', limpar);
    $('limpar-filtros-rapido').addEventListener('click', limpar);
    $('filtros-cancelar').addEventListener('click', () => fechar());
    tela.addEventListener('cancel', evento => { evento.preventDefault(); fechar(); });
    tela.addEventListener('keydown', evento => {
      if (evento.key === 'Enter' && evento.ctrlKey) { evento.preventDefault(); aplicar(); }
    });
    return { abrir, cancelar: fechar, estaAberta: () => tela.open, valores: () => ({ ...aplicados }),
      quantidade: () => F.contarCondicoes(aplicados),
      definirPasta(pasta) { aplicados = { ...aplicados, pasta }; if (tela.open) desenhar(); else resumo(); },
      atualizar() {
        aplicados = F.reconciliarCondicoes(obterItens(), aplicados, pastasExtras());
        if (rascunho) rascunho = F.reconciliarCondicoes(obterItens(), rascunho, pastasExtras());
        if (tela.open) desenhar(); else resumo();
      } };
  }
  window.CDSPTelaFiltros = { criar };
})();
