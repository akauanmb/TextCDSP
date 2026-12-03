'use strict';

// Quem abriu o TextCDSP? A entrada de início com o Windows (app.setLoginItemSettings, em src/main/index.js) passa
// ARGUMENTO_INICIO_WINDOWS. Sem ele, foi a pessoa (menu Iniciar, atalho) ou o instalador (primeira instalação ou
// atualização): nesses casos a janela principal abre. Com ele, o programa começa só no ícone flutuante.

const ARGUMENTO_INICIO_WINDOWS = '--inicio-windows';

function iniciadoPeloWindows(argv) {
  return Array.isArray(argv) && argv.includes(ARGUMENTO_INICIO_WINDOWS);
}

module.exports = { ARGUMENTO_INICIO_WINDOWS, iniciadoPeloWindows };
