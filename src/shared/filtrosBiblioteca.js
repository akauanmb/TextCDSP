'use strict';

// Metadados e facetas de navegação. Nunca transforma o conteúdo a copiar/inserir.
(function (raiz, fabrica) {
  const ehNode = typeof module === 'object' && module.exports;
  const api = fabrica(ehNode ? require('./busca') : raiz.CDSPBusca, ehNode ? require('./classificacaoConteudo') : raiz.CDSPClassificacaoConteudo);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CDSPFiltrosBiblioteca = api;
})(typeof self !== 'undefined' ? self : this, function (B, C) {
  const TIPOS = [
    ['topicos', 'Tópicos'], ['prompts', 'Prompts'], ['triagem', 'Triagem'], ['oficios', 'Ofícios'],
    ['consultas', 'Consultas'], ['equipe', 'Equipe'], ['pessoal', 'Pessoal'], ['outros', 'Outros'],
  ];
  const PECAS = [
    ['Contestação', /\bcontestac(?:ao|oes)\b/],
    ['Reclamação constitucional', /\breclamac(?:ao|oes) constituciona(?:l|is)\b/],
    ['Impugnação ao cumprimento de sentença', /\bimpugnac(?:ao|oes)\b.{0,40}\bcump(?:rimento)?\b/],
    ['Agravo de instrumento', /\bagravos? de instrumento\b/],
    ['Agravo interno', /\bagravos? internos?\b/], ['Apelação', /\bapelac(?:ao|oes)\b/],
    ['Contrarrazões', /\bcontrarrazoes\b/], ['Embargos de declaração', /\bembargos? de declaracao\b/],
    ['Recurso inominado', /\brecursos? inominados?\b/], ['Mandado de segurança', /\bmandados? de seguranca\b/],
    ['Contraminuta', /\bcontraminutas?\b/],
  ];
  const SEM_PECA = ':sem-classificacao', SEM_GUIA = ':sem-guia';
  const comparar = (a, b) => a.localeCompare(b, 'pt-BR', { numeric: true });
  const unicos = snippets => [...new Map(snippets.map(s => [s.id, s])).values()];

  function tipoDoConteudo(s) {
    if (s.origem === 'pessoal') return 'pessoal';
    const caminho = B.normalizar(B.caminhoDaPasta(s));
    if (caminho === 'topicos' || caminho.startsWith('topicos/')) return 'topicos';
    const classificado = C.tipoDoSnippet(s);
    if (classificado) return classificado;
    if (/\bprompts?\b/.test(caminho)) return 'prompts';
    if (/\btriagem\b/.test(caminho)) return 'triagem';
    if (/\boficios?\b|\bcomunicacoes\b/.test(caminho)) return 'oficios';
    if (/\bsigtap\b|\btabelas?\b|\bconsultas?\b/.test(caminho)) return 'consultas';
    if (/\bassinaturas?\b|\bnomes\b|\bequipe\b/.test(caminho)) return 'equipe';
    return 'outros';
  }

  function metadadosDoSnippet(s, guiaOrigem = null) {
    if (s.filtros) return s.filtros;
    const guia = guiaOrigem && typeof guiaOrigem.id === 'string' && typeof guiaOrigem.nome === 'string'
      ? { id: guiaOrigem.id, nome: guiaOrigem.nome } : { id: SEM_GUIA, nome: 'Sem guia de origem' };
    const revisada = Array.isArray(s.pecasProcessuais);
    const contexto = B.normalizar([s.label, s.pasta, s.categoria, guia.nome === 'Sem guia de origem' ? '' : guia.nome].join(' '));
    const pecas = revisada ? [...new Set(s.pecasProcessuais.filter(p => typeof p === 'string' && p.trim()).map(p => p.trim()))]
      : PECAS.filter(([, padrao]) => padrao.test(contexto)).map(([nome]) => nome);
    return { tipo: tipoDoConteudo(s), pecas, classificacaoPeca: revisada ? 'revisada' : pecas.length ? 'sugerida' : 'sem', guia };
  }
  const metadados = s => s.filtros || metadadosDoSnippet(s);
  function corresponde(s, filtros = {}, ignorar = '') {
    const m = metadados(s);
    return (ignorar === 'tipo' || !filtros.tipo || m.tipo === filtros.tipo)
      && (ignorar === 'pasta' || B.pertenceAPasta(s, filtros.pasta))
      && (ignorar === 'guia' || !filtros.guia || m.guia.id === filtros.guia)
      && (ignorar === 'peca' || !filtros.peca || (filtros.peca === SEM_PECA ? !m.pecas.length
        : m.pecas.includes(filtros.peca) || (filtros.peca !== 'Uso geral' && m.pecas.includes('Uso geral'))));
  }
  function pesquisar(snippets, filtros = {}, favoritos = []) {
    // Uma identidade por resultado; todas as facetas precedem classificação e limite da interface.
    const selecionados = unicos(snippets).filter(s => corresponde(s, filtros));
    return B.pesquisarSnippets(selecionados, { texto: filtros.texto, favoritos });
  }

  function facetas(snippets, filtros = {}) {
    const todos = unicos(snippets);
    const correspondentes = B.pesquisarSnippets(todos, { texto: filtros.texto }).map(r => r.snippet);
    const tipos = TIPOS.filter(([id]) => todos.some(s => metadados(s).tipo === id)).map(([id, nome]) => ({ id, nome,
      total: correspondentes.filter(s => corresponde(s, filtros, 'tipo') && metadados(s).tipo === id).length }));
    const pecas = [...new Set(todos.flatMap(s => metadados(s).pecas))].sort(comparar);
    const opcoesPecas = [...pecas, SEM_PECA].map(id => {
      const relevantes = todos.filter(s => corresponde(s, { peca: id }));
      const sugerida = id !== SEM_PECA && relevantes.some(s => metadados(s).classificacaoPeca === 'sugerida');
      return { id, nome: id === SEM_PECA ? 'Sem classificação' : id, sugerida,
        total: correspondentes.filter(s => corresponde(s, filtros, 'peca') && corresponde(s, { peca: id })).length };
    });
    const guias = [...new Map(todos.map(s => { const g = metadados(s).guia; return [g.id, g]; })).values()]
      .sort((a, b) => comparar(a.nome, b.nome)).map(g => ({ ...g,
        total: correspondentes.filter(s => corresponde(s, filtros, 'guia') && metadados(s).guia.id === g.id).length }));
    const pastas = B.listarPastas(todos).map(id => ({ id,
      total: correspondentes.filter(s => corresponde(s, filtros, 'pasta') && B.pertenceAPasta(s, id)).length }));
    return { tipos, pecas: opcoesPecas, guias, pastas,
      totalTipos: correspondentes.filter(s => corresponde(s, filtros, 'tipo')).length };
  }
  const CHAVES_CONDICOES = ['tipo', 'peca', 'pasta', 'guia'];
  function normalizarCondicoes(valores = {}) {
    return Object.fromEntries(CHAVES_CONDICOES.map(chave => [chave, typeof valores[chave] === 'string' ? valores[chave].trim() : '']));
  }
  const contarCondicoes = valores => Object.values(normalizarCondicoes(valores)).filter(Boolean).length;
  // Disponibilidade vem do acervo completo, não das outras condições nem da consulta atual.
  function reconciliarCondicoes(snippets, valores, pastasExtras = []) {
    const estado = normalizarCondicoes(valores), f = facetas(snippets);
    const disponiveis = { tipo: f.tipos.map(t => t.id), peca: f.pecas.map(p => p.id),
      pasta: [...f.pastas.map(p => p.id), ...pastasExtras], guia: f.guias.map(g => g.id) };
    for (const chave of CHAVES_CONDICOES) if (!disponiveis[chave].includes(estado[chave])) estado[chave] = '';
    return estado;
  }
  return { TIPOS, PECAS: PECAS.map(([nome]) => nome), SEM_PECA, SEM_GUIA, tipoDoConteudo, metadadosDoSnippet, corresponde, pesquisar, facetas,
    normalizarCondicoes, contarCondicoes, reconciliarCondicoes };
});
