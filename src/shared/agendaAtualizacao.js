'use strict';

// Quando o programa procura sozinho uma versão nova no GitHub: duas vezes por dia (a cada 12 horas).
// A hora da última procura fica no config.json; assim, fechar e abrir o programa várias vezes não repete a consulta.
// Código puro (sem rede, sem disco, sem Electron): quem chama passa a hora de agora.

const INTERVALO_VERIFICACAO_AUTOMATICA_MS = 12 * 60 * 60 * 1000;

/**
 * @param {string} ultimaIso  hora da última procura automática (ISO), ou '' se nunca houve
 * @param {Date} [agora]
 * @param {number} [intervaloMs]
 * @returns {boolean} true se já passou o intervalo (ou se a hora guardada é inválida ou está no futuro)
 */
function deveVerificarAgora(ultimaIso, agora = new Date(), intervaloMs = INTERVALO_VERIFICACAO_AUTOMATICA_MS) {
  if (!ultimaIso || typeof ultimaIso !== 'string') return true;
  const ultima = Date.parse(ultimaIso);
  if (Number.isNaN(ultima)) return true;
  const passou = agora.getTime() - ultima;
  // Relógio do computador acertado para trás: a hora guardada ficou no futuro. Procura de novo, senão nunca mais procuraria.
  if (passou < 0) return true;
  return passou >= intervaloMs;
}

module.exports = { INTERVALO_VERIFICACAO_AUTOMATICA_MS, deveVerificarAgora };
