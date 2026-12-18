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
  const indices = new WeakMap();
  // Inclui valores dos metadados e não só referências: edições no mesmo objeto
  // ou em arrays de peças também invalidam o índice. Favoritos só afetam a ordenação.
  function retrato(s) {
    return [s, s.id, s.arquivo, s.triggerOriginal, s.trigger, s.label, s.categoria, s.pasta, s.preview, s.origem, s.filtros,
      s.filtros?.tipo, s.filtros?.classificacaoPeca, s.filtros?.guia?.id, s.filtros?.guia?.nome,
      JSON.stringify(s.filtros?.pecas), JSON.stringify(s.pecasProcessuais)];
  }
  function obterIndice(snippets) {
    const fotos = snippets.map(retrato), anterior = indices.get(snippets);
    if (anterior && fotos.length === anterior.fotos.length
      && fotos.every((foto, i) => foto.every((v, j) => v === anterior.fotos[i][j]))) return anterior;
    const todos = unicos(snippets), entradas = todos.map(s => {
      const origem = metadados(s), partes = B.caminhoDaPasta(s).split('/').filter(Boolean);
      const m = { ...origem, pecas: [...origem.pecas], guia: { ...origem.guia } };
      return { s, m, pastas: partes.map((_, i) => partes.slice(0, i + 1).join('/')).filter(p => B.pertenceAPasta(s, p)) };
    });
    const tipos = TIPOS.filter(([id]) => entradas.some(e => e.m.tipo === id)).map(([id, nome]) => ({ id, nome }));
    const pecas = [...new Set(entradas.flatMap(e => e.m.pecas))].sort(comparar);
    const geralSugerida = entradas.some(e => e.m.pecas.includes('Uso geral') && e.m.classificacaoPeca === 'sugerida');
    const opcoesPecas = [...pecas, SEM_PECA].map(id => ({ id, nome: id === SEM_PECA ? 'Sem classificação' : id,
      sugerida: id !== SEM_PECA && (geralSugerida || entradas.some(e => e.m.pecas.includes(id) && e.m.classificacaoPeca === 'sugerida')) }));
    const guias = [...new Map(entradas.map(e => [e.m.guia.id, e.m.guia])).values()].sort((a, b) => comparar(a.nome, b.nome));
    const pastas = B.listarPastas(todos).map(id => ({ id }));
    const indice = { fotos, todos, entradas, opcoes: { tipos, pecas: opcoesPecas, guias, pastas }, consultas: new Map(), textos: new Map() };
    indices.set(snippets, indice); return indice;
  }
  const copiarOpcoes = o => Object.fromEntries(Object.entries(o).map(([k, lista]) => [k, lista.map(v => ({ ...v }))]));
  function opcoes(snippets) { return copiarOpcoes(obterIndice(snippets).opcoes); }
  function consultar(snippets, filtros) {
    const indice = obterIndice(snippets);
    const termos = [...new Set(B.normalizar(filtros.texto).split(/\s+/).filter(Boolean))];
    const chaveTexto = JSON.stringify(termos);
    const chave = JSON.stringify([chaveTexto, ...['tipo', 'peca', 'pasta', 'guia'].map(k => filtros[k] || '')]);
    let consulta = indice.consultas.get(chave);
    if (consulta) return { indice, consulta };
    let correspondencias = indice.textos.get(chaveTexto);
    if (!correspondencias) {
      correspondencias = B.corresponderSnippets(indice.todos, { texto: filtros.texto });
      if (indice.textos.size >= 8) indice.textos.delete(indice.textos.keys().next().value);
      indice.textos.set(chaveTexto, correspondencias);
    }
    const falhas = new Uint8Array(indice.todos.length), posicoes = new Int32Array(indice.todos.length);
    posicoes.fill(-1); let proxima = 0;
    indice.entradas.forEach(({ s, m }, i) => {
      const peca = !filtros.peca || (filtros.peca === SEM_PECA ? !m.pecas.length
        : m.pecas.includes(filtros.peca) || (filtros.peca !== 'Uso geral' && m.pecas.includes('Uso geral')));
      falhas[i] = (filtros.tipo && m.tipo !== filtros.tipo ? 1 : 0) | (!peca ? 2 : 0)
        | (!B.pertenceAPasta(s, filtros.pasta) ? 4 : 0) | (filtros.guia && m.guia.id !== filtros.guia ? 8 : 0);
      if (!falhas[i]) posicoes[i] = proxima++;
    });
    const tipos = new Map(), pecas = new Map(), pastas = new Map(), guias = new Map();
    const incrementar = (mapa, id) => mapa.set(id, (mapa.get(id) || 0) + 1);
    const pecasGerais = indice.opcoes.pecas.map(p => p.id).filter(id => id !== SEM_PECA);
    let totalTipos = 0; const resultados = [];
    for (const r of correspondencias) {
      const i = r.indice, { m, pastas: caminhos } = indice.entradas[i], falta = falhas[i];
      // Uma passagem acumula as facetas: cada contagem ignora só a própria condição.
      if (!(falta & ~1)) { incrementar(tipos, m.tipo); totalTipos++; }
      if (!(falta & ~2)) {
        if (!m.pecas.length) incrementar(pecas, SEM_PECA);
        else {
          const aplicaveis = m.pecas.includes('Uso geral') ? pecasGerais : new Set(m.pecas.filter(id => id !== SEM_PECA));
          for (const id of aplicaveis) incrementar(pecas, id);
        }
      }
      if (!(falta & ~4)) for (const id of caminhos) incrementar(pastas, id);
      if (!(falta & ~8)) incrementar(guias, m.guia.id);
      if (!falta) resultados.push({ ...r, indice: posicoes[i] });
    }
    const contagem = (lista, mapa) => lista.map(v => ({ ...v, total: mapa.get(v.id) || 0 }));
    consulta = { resultados, facetas: { tipos: contagem(indice.opcoes.tipos, tipos), pecas: contagem(indice.opcoes.pecas, pecas),
      guias: contagem(indice.opcoes.guias, guias), pastas: contagem(indice.opcoes.pastas, pastas), totalTipos }, ordens: new Map() };
    if (indice.consultas.size >= 12) indice.consultas.delete(indice.consultas.keys().next().value);
    indice.consultas.set(chave, consulta); return { indice, consulta };
  }
  function ordenar(indice, consulta, favoritos) {
    const chave = JSON.stringify([favoritos, indice.todos.map(s => Boolean(s.favorito))]);
    let resultados = consulta.ordens.get(chave);
    if (!resultados) {
      resultados = B.classificarCorrespondencias(consulta.resultados, favoritos);
      if (consulta.ordens.size >= 4) consulta.ordens.delete(consulta.ordens.keys().next().value);
      consulta.ordens.set(chave, resultados);
    }
    // As respostas são novas; um consumidor não modifica o cache dos demais.
    return resultados.map(r => ({ ...r }));
  }
  function pesquisar(snippets, filtros = {}, favoritos = []) {
    const { indice, consulta } = consultar(snippets, filtros);
    return ordenar(indice, consulta, favoritos);
  }
  function facetas(snippets, filtros = {}) {
    const { facetas: f } = consultar(snippets, filtros).consulta;
    return { ...copiarOpcoes({ tipos: f.tipos, pecas: f.pecas, guias: f.guias, pastas: f.pastas }), totalTipos: f.totalTipos };
  }
  function avaliar(snippets, filtros = {}, favoritos = []) {
    const { indice, consulta } = consultar(snippets, filtros), f = consulta.facetas;
    return { resultados: ordenar(indice, consulta, favoritos),
      facetas: { ...copiarOpcoes({ tipos: f.tipos, pecas: f.pecas, guias: f.guias, pastas: f.pastas }), totalTipos: f.totalTipos } };
  }
  const CHAVES_CONDICOES = ['tipo', 'peca', 'pasta', 'guia'];
  function normalizarCondicoes(valores = {}) {
    return Object.fromEntries(CHAVES_CONDICOES.map(chave => [chave, typeof valores[chave] === 'string' ? valores[chave].trim() : '']));
  }
  const contarCondicoes = valores => Object.values(normalizarCondicoes(valores)).filter(Boolean).length;
  // Disponibilidade vem do acervo completo, não das outras condições nem da consulta atual.
  function reconciliarCondicoes(snippets, valores, pastasExtras = []) {
    const estado = normalizarCondicoes(valores), f = opcoes(snippets);
    const disponiveis = { tipo: f.tipos.map(t => t.id), peca: f.pecas.map(p => p.id),
      pasta: [...f.pastas.map(p => p.id), ...pastasExtras], guia: f.guias.map(g => g.id) };
    for (const chave of CHAVES_CONDICOES) if (!disponiveis[chave].includes(estado[chave])) estado[chave] = '';
    return estado;
  }
  return { TIPOS, PECAS: PECAS.map(([nome]) => nome), SEM_PECA, SEM_GUIA, tipoDoConteudo, metadadosDoSnippet, corresponde, pesquisar, facetas, avaliar, opcoes,
    normalizarCondicoes, contarCondicoes, reconciliarCondicoes };
});
