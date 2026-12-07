'use strict';

// Campos do formulário de preenchimento de um atalho (Marco 21), usados pelo painel rápido e pela janela pequena
// "TextCDSP" do Marco 26. Monta tudo elemento a elemento (nunca innerHTML); o texto entra por textContent e value.
//
// Os campos vêm do processo principal (camposParaAJanela): { chave, tipo: "texto"|"texto-longo"|"escolha"|"lista",
// rotulo, padrao?, opcoes? (só os rótulos) }. A escolha volta pela posição; o texto das opções fica no processo
// principal.

(function () {
  const ehEscolha = (c) => c.tipo === 'escolha' || c.tipo === 'lista';

  /** Os valores iniciais: cada escolha na primeira opção; cada campo de texto no valor padrão. */
  function valoresIniciais(campos) {
    const valores = {};
    for (const c of campos) valores[c.chave] = ehEscolha(c) ? 0 : c.padrao || '';
    return valores;
  }

  function controle(c, id, valores) {
    if (ehEscolha(c)) {
      const lista = document.createElement('select');
      lista.id = id;
      lista.dataset.chave = c.chave;
      c.opcoes.forEach((rotulo, i) => {
        const opcao = document.createElement('option');
        opcao.value = String(i);
        opcao.textContent = String(rotulo);
        lista.append(opcao);
      });
      lista.value = String(valores[c.chave]);
      lista.addEventListener('change', () => { valores[c.chave] = Number(lista.value); });
      return lista;
    }
    const caixa = document.createElement(c.tipo === 'texto-longo' ? 'textarea' : 'input');
    caixa.id = id;
    caixa.dataset.chave = c.chave;
    if (c.tipo === 'texto-longo') caixa.rows = 3;
    else {
      caixa.type = 'text';
      caixa.autocomplete = 'off';
      caixa.spellcheck = false;
    }
    caixa.value = valores[c.chave];
    caixa.addEventListener('input', () => { valores[c.chave] = caixa.value; });
    return caixa;
  }

  /** Desenha os campos dentro de `recipiente`; as mudanças vão direto para `valores`. */
  function montarCampos(recipiente, campos, valores) {
    recipiente.replaceChildren(...campos.map((c, i) => {
      const id = `campo-${i}`;
      const bloco = document.createElement('div');
      bloco.className = 'formulario-campo';
      const rotulo = document.createElement('label');
      rotulo.htmlFor = id;
      rotulo.textContent = String(c.rotulo);
      bloco.append(rotulo, controle(c, id, valores));
      return bloco;
    }));
  }

  /** Põe o cursor no primeiro campo. */
  function focarPrimeiro(recipiente) {
    const primeiro = recipiente.querySelector('[data-chave]');
    if (primeiro) primeiro.focus();
  }

  /**
   * Teclado do formulário: Esc cancela; Ctrl+Enter insere; Enter num campo de uma linha vai para o próximo (no último,
   * insere). Num texto longo, o Enter quebra a linha.
   */
  function tratarTeclas(formulario, recipiente, { aoInserir, aoCancelar }) {
    formulario.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        aoCancelar();
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        aoInserir();
      } else if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') {
        e.preventDefault();
        const controles = Array.from(recipiente.querySelectorAll('[data-chave]'));
        const proximo = controles[controles.indexOf(e.target) + 1];
        if (proximo) proximo.focus();
        else aoInserir();
      }
    });
  }

  /**
   * Marco 26 (W9): quando a janela ganha o foco com um formulário aberto e o cursor fora dos campos, ele vai para o
   * primeiro campo (a página pode ter pedido o foco antes de a janela estar ativa). Se a pessoa já estava num campo, fica.
   */
  function focarAoAtivar(recipiente, formularioAberto) {
    window.addEventListener('focus', () => {
      if (formularioAberto() && !recipiente.contains(document.activeElement)) focarPrimeiro(recipiente);
    });
  }

  window.CDSPFormularioCampos = { valoresIniciais, montarCampos, focarPrimeiro, tratarTeclas, focarAoAtivar };
})();
