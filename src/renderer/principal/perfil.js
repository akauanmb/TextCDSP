'use strict';
(function () {
  const { api, $, el, aoMudarSecao } = window.CDSPComum;
  const P = window.CDSPPerfil;
  let pronto = false, ocupado = false;
  $('perfil-funcao').replaceChildren(...Object.keys(P.FUNCOES).map(nome => el('option', { value: nome, texto: nome })));
  $('perfil-setores').replaceChildren(...P.SETORES.map(([id, nome]) => el('label', { classe: 'opcao' },
    el('input', { type: 'checkbox', value: id, 'data-perfil-setor': id }), ' ' + nome)));
  const caixas = () => [...document.querySelectorAll('[data-perfil-setor]')];
  $('perfil-todos').addEventListener('change', () => {
    if ($('perfil-todos').checked) caixas().forEach(c => { c.checked = false; });
    else if (!caixas().some(c => c.checked)) $('perfil-todos').checked = true;
  });
  caixas().forEach(c => c.addEventListener('change', () => { $('perfil-todos').checked = !caixas().some(c => c.checked); }));
  function mostrar(perfil) {
    const p = P.normalizar(perfil);
    $('perfil-funcao').value = p.funcao;
    caixas().forEach(c => { c.checked = p.setores.includes(c.value); });
    $('perfil-todos').checked = !p.setores.length;
    $('perfil-lembrar').checked = p.lembrar;
    $('perfil-resumo-menu').textContent = P.resumo(p);
    $('perfil-resumo-menu').title = P.resumo(p);
  }
  async function carregar() {
    try {
      const r = await api.lerPerfil(); mostrar(r.perfil); pronto = true;
      $('perfil-mensagem').textContent = r.erro || '';
    } catch { $('perfil-mensagem').textContent = 'Não foi possível carregar seu perfil. Tente abrir a seção novamente.'; }
  }
  $('perfil-form').addEventListener('submit', async evento => {
    evento.preventDefault(); if (!pronto || ocupado) return;
    ocupado = true; $('perfil-aplicar').disabled = true;
    try {
      const r = await api.salvarPerfil({ funcao: $('perfil-funcao').value,
        setores: caixas().filter(c => c.checked).map(c => c.value), lembrar: $('perfil-lembrar').checked });
      if (r.ok) mostrar(r.perfil);
      $('perfil-mensagem').textContent = r.ok ? 'Perfil aplicado.' + (r.perfil.lembrar ? ' A seleção será lembrada na próxima sessão.' : ' Válido somente nesta sessão.') : r.mensagem;
      if (r.ok) {
        try { await window.CDSPBiblioteca.abrirComPerfil(r.perfil); }
        catch { $('perfil-mensagem').textContent = 'Perfil salvo, mas não foi possível carregar a Biblioteca. Tente novamente.'; }
      }
    } catch { $('perfil-mensagem').textContent = 'Não foi possível aplicar o perfil. Tente novamente.'; }
    finally { ocupado = false; $('perfil-aplicar').disabled = false; }
  });
  aoMudarSecao(secao => { if (secao === 'perfil') carregar(); });
  carregar();
})();
