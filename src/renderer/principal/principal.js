'use strict';

// Menu lateral e comportamento da janela como um todo: troca de seção, "Minimizar para o painel" e "Minimizar para
// ícone" (Marco 20) e as teclas que valem em qualquer seção.

(function () {
  const { api, $, SECOES, irParaSecao, secaoAtiva } = window.CDSPComum;

  // ---- Menu ----
  for (const secao of SECOES) $(`menu-${secao}`).addEventListener('click', () => irParaSecao(secao));

  // O processo principal pede para abrir numa seção (menu da bandeja, notificação, primeira execução...).
  api.aoAbrirSecao((secao) => irParaSecao(secao));

  // ---- Minimizar ----
  // Dois destinos (Marco 20): o painel rápido (também o do Esc e o do minimizar da barra de título) ou o ícone.
  const minimizar = () => api.minimizarParaPainel().catch(() => {});
  const minimizarParaIcone = () => api.minimizarParaIcone().catch(() => {});
  $('minimizar-painel').addEventListener('click', minimizar);
  $('minimizar').addEventListener('click', minimizarParaIcone);

  // Esc leva ao painel COM o foco, para um segundo Esc levá-lo ao ícone; Shift+Esc vai direto ao ícone (07/12/2026).
  // Na Biblioteca, o Esc primeiro fecha o formulário ou a confirmação que estiver aberta (biblioteca.js cuida disso e
  // chama estas funções quando não há nada a fechar; o Shift+Esc vai ao ícone mesmo com algo aberto).
  const minimizarPeloEsc = () => api.minimizarParaPainel({ focar: true }).catch(() => {});
  window.CDSPComum.minimizar = minimizarPeloEsc;
  window.CDSPComum.minimizarParaIcone = minimizarParaIcone;
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && secaoAtiva() !== 'biblioteca') {
      evento.preventDefault();
      if (evento.shiftKey) minimizarParaIcone();
      else minimizarPeloEsc();
    }
  });

  // Começa na Biblioteca; o processo principal manda a seção certa assim que a página carrega.
  irParaSecao('biblioteca');
})();
