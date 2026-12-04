'use strict';

// Atalho de teclado global (Alt+Espaço) para abrir o painel rápido de qualquer programa.
// O Espanso deixou de registrar essa combinação (`search_shortcut: off`, docs/ESPANSO-NOTAS.md, P16); quem a registra
// agora é o TextCDSP. Se outro programa já a usa (PowerToys Run, um Espanso instalado...), o registro falha: fica só o
// aviso no log, e o painel continua abrindo pelo ícone.

const { globalShortcut } = require('electron');
const { ATALHO_PAINEL, ATALHO_PAINEL_TEXTO } = require('../shared/atalhoGlobal');

/**
 * @param {object} p
 * @param {object} p.log
 * @param {() => void} p.aoApertar  a pessoa apertou o atalho
 */
function criarAtalhoGlobal({ log, aoApertar }) {
  let registrado = false;

  function registrar() {
    if (registrado) return true;
    try {
      registrado = globalShortcut.register(ATALHO_PAINEL, () => {
        try {
          aoApertar();
        } catch (erro) {
          log.erro(`Falha ao abrir o painel rápido pelo ${ATALHO_PAINEL_TEXTO}`, erro);
        }
      });
    } catch (erro) {
      registrado = false;
      log.erro(`Não foi possível registrar o atalho ${ATALHO_PAINEL_TEXTO}`, erro);
      return false;
    }
    if (registrado) log.info(`Atalho ${ATALHO_PAINEL_TEXTO} registrado: abre o painel rápido`);
    else log.aviso(`${ATALHO_PAINEL_TEXTO} já está em uso por outro programa; o painel rápido continua abrindo pelo ícone`);
    return registrado;
  }

  function liberar() {
    if (!registrado) return;
    globalShortcut.unregister(ATALHO_PAINEL);
    registrado = false;
  }

  return { registrar, liberar, estaRegistrado: () => registrado };
}

module.exports = { criarAtalhoGlobal };
