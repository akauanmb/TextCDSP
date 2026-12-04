'use strict';

// Atalho de teclado global (Alt+Espaço): abre o painel rápido com o cursor na busca, de qualquer programa.
// Era a busca do próprio Espanso; o motor agora grava `search_shortcut: off` (docs/ESPANSO-NOTAS.md, P16).
// Puro: só decide o que fazer; quem registra o atalho é src/main/atalhoGlobal.js.

/** A combinação, no formato do Electron (globalShortcut). */
const ATALHO_PAINEL = 'Alt+Space';

/** A combinação como a pessoa a lê. */
const ATALHO_PAINEL_TEXTO = 'Alt+Espaço';

/**
 * O que fazer quando a pessoa aperta o atalho.
 * O atalho NÃO liga e desliga o painel: com ele já aberto, apenas devolve o cursor à busca (decisão 7 do Marco 20:
 * só o botão "Recolher" tira o painel da tela).
 * @param {{encerrando?: boolean, instalando?: boolean}} estado
 * @returns {'nada'|'mostrarPainel'}
 */
function acaoDoAtalho(estado = {}) {
  if (estado.encerrando || estado.instalando) return 'nada';
  return 'mostrarPainel';
}

module.exports = { ATALHO_PAINEL, ATALHO_PAINEL_TEXTO, acaoDoAtalho };
