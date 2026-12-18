'use strict';

// Único lugar que monta caminhos do TextCDSP. Nenhum outro módulo deve juntar caminhos por conta própria.
// Função pura (não importa Electron): quem chama passa os valores do `app`.
// Estrutura do motor conforme docs/ESPANSO-NOTAS.md (P1).

const path = require('node:path');

/**
 * @param {object} p
 * @param {boolean} p.empacotado     app.isPackaged
 * @param {string} [p.resourcesPath] process.resourcesPath (usado só empacotado)
 * @param {string} p.appPath         app.getAppPath() (em desenvolvimento, a raiz do projeto)
 * @param {string} p.userData        app.getPath('userData'), ou seja, %APPDATA%\TextCDSP
 */
function criarCaminhos({ empacotado, resourcesPath, appPath, userData }) {
  // Origem do motor: a pasta que contém VERSAO.txt e a subpasta espanso-portable.
  const origem = empacotado ? path.join(resourcesPath, 'espanso') : path.join(appPath, 'vendor', 'espanso');

  // Cópia do motor em uso, dentro dos dados do usuário.
  const engine = path.join(userData, 'engine');
  const raizMotor = path.join(engine, 'espanso-portable');
  const configMotor = path.join(raizMotor, '.espanso');
  const match = path.join(configMotor, 'match');
  const runtime = path.join(raizMotor, '.espanso-runtime');
  const cache = path.join(userData, 'cache');

  return {
    // Origem
    origem,
    origemVersao: path.join(origem, 'VERSAO.txt'),
    origemPortable: path.join(origem, 'espanso-portable'),

    // Snippets oficiais EMBUTIDOS no programa (pasta snippets-oficiais\, gerada pelo scripts/converter-textblaze.js).
    // É a fonte dos snippets oficiais quando não há pasta compartilhada configurada. Instalado: fora do app.asar.
    snippetsEmbutidos: empacotado ? path.join(resourcesPath, 'snippets-oficiais') : path.join(appPath, 'snippets-oficiais'),
    docsNativos: path.join(empacotado ? resourcesPath : appPath, 'docs-nativos'),

    // Dados do TextCDSP
    dados: userData,
    configJson: path.join(userData, 'config.json'),
    perfil: path.join(userData, 'perfil.json'),
    // Ajustes locais nos snippets oficiais (Marco 17): editados e removidos SÓ neste computador. Nunca sobem para o
    // GitHub nem para a pasta compartilhada, e a aplicação dos oficiais e as atualizações nunca o apagam.
    ajustesOficiais: path.join(userData, 'ajustes-oficiais.json'),
    ajustesOficiaisBak: path.join(userData, 'ajustes-oficiais.json.bak'),
    remocoesPastas: path.join(userData, 'pastas-removidas.json'),
    transacaoPastas: path.join(userData, 'pastas-transacao.json'),
    // Favoritos (Marco 19): só neste computador; nunca vão para o Espanso nem para outras pessoas.
    favoritos: path.join(userData, 'favoritos.json'),
    favoritosBak: path.join(userData, 'favoritos.json.bak'),
    uso: path.join(userData, 'meu-uso.json'),
    usoBak: path.join(userData, 'meu-uso.json.bak'),
    // Ordem manual da Biblioteca (Marco 22): só neste computador.
    ordem: path.join(userData, 'ordem.json'),
    ordemBak: path.join(userData, 'ordem.json.bak'),
    logs: path.join(userData, 'logs'),
    logApp: path.join(userData, 'logs', 'app.log'),

    // Cache da aplicação dos oficiais. As pastas "novo/antigo" servem à troca atômica e ficam FORA de
    // match\ (o Espanso carregaria qualquer .yml de subpastas de match\; ESPANSO-NOTAS, P6).
    cache,
    ultimaValida: path.join(cache, 'ultima-valida'),
    estado: path.join(cache, 'estado.json'),
    stagingOficial: path.join(cache, 'oficial.novo'),
    antigoOficial: path.join(cache, 'oficial.antigo'),
    stagingCache: path.join(cache, 'ultima-valida.novo'),
    antigoCache: path.join(cache, 'ultima-valida.antigo'),
    // Marco 26: o oficial em uso (com os ajustes locais) SEM o gancho do formulário. É o que a Biblioteca lê; o
    // match\oficial\ do Espanso tem o mesmo conteúdo, mas com o gancho nos atalhos com campos (ganchoPreenchimento.js).
    oficialEmUso: path.join(cache, 'oficial-em-uso'),
    stagingEmUso: path.join(cache, 'oficial-em-uso.novo'),
    antigoEmUso: path.join(cache, 'oficial-em-uso.antigo'),
    // Cópia local do instalador novo, conferida antes de executar (Marco 7). Apagada a cada inicialização.
    instalador: path.join(cache, 'instalador'),

    // Motor em uso
    engine,
    engineVersao: path.join(engine, 'VERSAO.txt'),
    raizMotor,
    exe: path.join(raizMotor, 'espansod.exe'),
    configMotor,
    configDefault: path.join(configMotor, 'config', 'default.yml'),
    match,
    baseYml: path.join(match, 'base.yml'),
    pessoalYml: path.join(match, 'pessoal.yml'),
    pessoalBak: path.join(match, 'pessoal.yml.bak'),
    oficial: path.join(match, 'oficial'),
    runtime,
    kvs: path.join(runtime, 'kvs'),
    logMotor: path.join(runtime, 'espanso.log'),

    // Arquivos do aplicativo
    icone: path.join(appPath, 'assets', 'icone.ico'),
    // Avisos de licença de terceiros (Espanso, GPL-3). Instalado: fora do app.asar, para abrir no Bloco de Notas.
    avisos: empacotado ? path.join(resourcesPath, 'THIRD_PARTY_NOTICES.txt') : path.join(appPath, 'THIRD_PARTY_NOTICES.txt'),
    // Janela principal (Biblioteca + Configurações, Marco 11)
    paginaPrincipal: path.join(appPath, 'src', 'renderer', 'principal', 'index.html'),
    preloadPrincipal: path.join(appPath, 'src', 'preload', 'principal.js'),
    // Ícone flutuante (Marco 11). A página mostra assets\icon128.png (o ícone do programa) em 48 px.
    paginaIcone: path.join(appPath, 'src', 'renderer', 'icone', 'index.html'),
    preloadIcone: path.join(appPath, 'src', 'preload', 'icone.js'),
    // Painel rápido (Marco 20): entre o ícone e a janela completa
    paginaRapido: path.join(appPath, 'src', 'renderer', 'rapido', 'index.html'),
    preloadRapido: path.join(appPath, 'src', 'preload', 'rapido.js'),
    // Janela pequena "TextCDSP" (Marco 26): os campos de um atalho digitado com a janela completa à vista
    paginaPreenchimento: path.join(appPath, 'src', 'renderer', 'preenchimento', 'index.html'),
    preloadPreenchimento: path.join(appPath, 'src', 'preload', 'preenchimento.js'),
  };
}

module.exports = { criarCaminhos };
