'use strict';

// Página da janela pequena "TextCDSP" (Marco 26). Só fala com o processo principal pelo objeto
// window.textcdspPreencher (preload). Todo texto vindo de fora entra por textContent e value (nunca como HTML).

(function () {
  const api = window.textcdspPreencher;
  const { valoresIniciais, montarCampos, focarPrimeiro, tratarTeclas, focarAoAtivar } = window.CDSPFormularioCampos;
  const $ = (id) => document.getElementById(id);

  // O atalho aberto: { id, trigger, label, campos, valores } ou null.
  let atual = null;
  let ocupado = false;

  function mensagem(texto, tipo) {
    $('mensagem').textContent = texto || '';
    $('mensagem').className = `mensagem ${tipo || ''}`.trim();
  }

  function ocupar(sim) {
    ocupado = sim;
    for (const id of ['formulario-inserir', 'formulario-copiar', 'formulario-cancelar']) $(id).disabled = sim;
  }

  function abrir(dados) {
    // A janela aparece assim que a pessoa digita o atalho; os campos chegam logo depois.
    if (dados && dados.carregando === true) {
      atual = null;
      document.title = 'TextCDSP';
      $('formulario-trigger').textContent = '';
      $('formulario-nome').textContent = '';
      $('formulario-campos').replaceChildren();
      mensagem('Abrindo o atalho...');
      $('formulario-inserir').disabled = true;
      $('formulario-copiar').disabled = true;
      return;
    }
    if (!dados || typeof dados.id !== 'string' || !Array.isArray(dados.campos)) return;
    atual = { id: dados.id, trigger: String(dados.trigger || ''), label: String(dados.label || ''), campos: dados.campos, valores: valoresIniciais(dados.campos) };
    document.title = atual.trigger ? `TextCDSP - ${atual.trigger}` : 'TextCDSP';
    $('formulario-trigger').textContent = atual.trigger;
    $('formulario-nome').textContent = atual.label;
    montarCampos($('formulario-campos'), atual.campos, atual.valores);
    mensagem('');
    ocupar(false);
    focarPrimeiro($('formulario-campos'));
  }

  // Manda só o id e as respostas: o texto é montado no processo principal, que confere as respostas de novo.
  async function enviar(modo) {
    const a = atual;
    if (!a || ocupado) return;
    ocupar(true);
    mensagem('');
    const pedido = { id: a.id, respostas: { ...a.valores } };
    const falha = modo === 'copiar' ? 'Não foi possível copiar. Tente de novo.' : 'Não foi possível inserir. Use Copiar e cole com Ctrl+V.';
    try {
      const r = modo === 'copiar' ? await api.copiar(pedido) : await api.inserir(pedido);
      if (!r || !r.ok) mensagem((r && r.mensagem) || falha, 'erro');
      else if (atual === a) atual = null; // a janela já sumiu (o processo principal a esconde)
    } catch {
      mensagem(falha, 'erro');
    } finally {
      ocupar(false);
    }
  }

  function cancelar() {
    if (ocupado) return;
    atual = null;
    api.cancelar().catch(() => {});
  }

  $('formulario-inserir').addEventListener('click', () => enviar('inserir'));
  $('formulario-copiar').addEventListener('click', () => enviar('copiar'));
  $('formulario-cancelar').addEventListener('click', cancelar);
  tratarTeclas($('formulario'), $('formulario-campos'), { aoInserir: () => enviar('inserir'), aoCancelar: cancelar });
  focarAoAtivar($('formulario-campos'), () => Boolean(atual));

  api.aoReceber(abrir);
})();
