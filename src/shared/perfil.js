'use strict';

// Preferências de navegação; nunca altera fontes, atalhos, favoritos ou conteúdo.
(function (raiz, fabrica) {
  const api = fabrica(typeof module === 'object' && module.exports ? require('./busca') : raiz.CDSPBusca);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CDSPPerfil = api;
})(typeof self !== 'undefined' ? self : this, function (B) {
  const SETORES = [
    ['medicamentos', 'Medicamentos'], ['terapias', 'Terapias'], ['home-care', 'Home care'],
    ['internacao', 'Internação psiquiátrica'], ['tfd', 'TFD'], ['fora-sus', 'Fora do SUS'],
    ['procedimentos', 'Procedimentos'], ['saude-coletiva', 'Saúde Coletiva'], ['administrativo', 'Administrativo'],
  ];
  const FUNCOES = {
    Geral: [], 'Minutação': ['topicos', 'prompts'], Triagem: ['triagem', 'oficios'],
    'Correção': ['prompts', 'topicos'], Protocolo: ['oficios', 'triagem'],
    Administrativo: ['equipe', 'consultas'], Procurador: ['topicos', 'consultas'], 'Gestão': ['equipe', 'triagem'],
  };
  const PADRAO = () => ({ funcao: 'Geral', setores: [], lembrar: false });
  function validar(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v)
      && Object.hasOwn(FUNCOES, v.funcao) && typeof v.lembrar === 'boolean'
      && Array.isArray(v.setores) && v.setores.length <= SETORES.length
      && v.setores.every(s => SETORES.some(([id]) => id === s));
  }
  function normalizar(v) {
    if (!validar(v)) return PADRAO();
    return { funcao: v.funcao, setores: [...new Set(v.setores)], lembrar: v.lembrar };
  }
  function setorDoCaminho(caminho) {
    const partes = B.normalizar(String(caminho || '').replace(/\\/g, '/')).split('/');
    // Só a pasta temática principal define o setor. Um subtópico "fora do SUS"
    // dentro de Medicamentos continua pertencendo a Medicamentos.
    const base = partes[0] === 'topicos' ? partes[1] || '' : partes[0];
    if (/\bmedicamentos?\b/.test(base)) return 'medicamentos';
    if (/\bterapias?\b/.test(base)) return 'terapias';
    if (/\bhome\s*care\b/.test(base)) return 'home-care';
    if (/\binternacao\b.*\bpsiquiatrica\b/.test(base)) return 'internacao';
    if (/\btfd\b/.test(base)) return 'tfd';
    if (/\bfora do sus\b/.test(base)) return 'fora-sus';
    if (/\bprocedimentos?\b|\bsigtap\b/.test(base)) return 'procedimentos';
    if (/\bsaude coletiva\b/.test(base)) return 'saude-coletiva';
    if (/\badministrativ[oa]\b/.test(base)) return 'administrativo';
    return ''; // Uso comum ou sem vínculo conhecido: permanece disponível.
  }
  function corresponde(s, perfil) {
    const p = normalizar(perfil), setor = setorDoCaminho(B.caminhoDaPasta(s));
    return s.origem === 'pessoal' || !p.setores.length || !setor || p.setores.includes(setor);
  }
  const selecionar = (snippets, perfil) => snippets.filter(s => corresponde(s, perfil));
  const caminhoVisivel = (caminho, perfil) => corresponde({ categoria: caminho }, perfil);
  function resumo(perfil) {
    const p = normalizar(perfil);
    return p.funcao + ' · ' + (p.setores.length ? SETORES.filter(([id]) => p.setores.includes(id)).map(([, nome]) => nome).join(', ') : 'Toda a CDSP');
  }
  function priorizar(resultados, perfil) {
    const tipos = FUNCOES[normalizar(perfil).funcao];
    if (!tipos.length) return resultados;
    const prioridade = r => { const i = tipos.indexOf(r.snippet.filtros?.tipo); return i < 0 ? tipos.length : i; };
    const posicoes = new Map(resultados.map((r, i) => [r, i]));
    return [...resultados].sort((a, b) => Number(a.aproximada) - Number(b.aproximada)
      || a.alteracoes - b.alteracoes || a.prioridadeCampo - b.prioridadeCampo
      || Number(Boolean(b.snippet.favorito)) - Number(Boolean(a.snippet.favorito))
      || (a.snippet.favorito && b.snippet.favorito ? 0 : prioridade(a) - prioridade(b))
      || posicoes.get(a) - posicoes.get(b));
  }
  return { SETORES, FUNCOES, PADRAO, validar, normalizar, setorDoCaminho, corresponde, selecionar, caminhoVisivel, resumo, priorizar };
});
