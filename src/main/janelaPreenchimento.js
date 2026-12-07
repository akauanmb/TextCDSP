'use strict';

// Janela pequena "TextCDSP" (Marco 26): os campos de um atalho digitado em outro programa, quando a janela completa
// está à vista. Substitui o popup do Espanso (título "espanso" fixo no programa, ESPANSO-NOTAS P21), com moldura, o
// título e o ícone do TextCDSP.
//
// Comportamento:
//   - aparece com o foco (docs/WINDOWS-NOTAS.md, W9), na tela em que está o mouse, por cima de tudo;
//   - Inserir: some durante a colagem (minimizar devolve o foco ao programa da pessoa, W1) e não volta;
//   - Copiar, Cancelar, Esc e o X: some sem escrever nada (o Espanso já apagou o atalho, decisão 3 do Marco 26);
//   - uma janela só: um atalho novo, com ela aberta, troca os campos.
//
// Canais IPC (só da página desta janela):
//   preencher:inserir, preencher:copiar, preencher:cancelar
//   preencher:dados   (do processo principal para a página: os campos de prepararCampos)
// Não carrega conteúdo remoto, não navega, não abre outras janelas e nega qualquer permissão.

const { BrowserWindow, ipcMain, screen } = require('electron');

const LARGURA = 420;
const ALTURA = 360;
const ESPERA_DEPOIS_DE_MINIMIZAR_MS = 60;

/**
 * @param {object} p
 * @param {object} p.caminhos
 * @param {object} p.log
 * @param {(pedido: {id: string, respostas: object}) => Promise<object>} p.inserir  monta o texto e insere (a janela some)
 * @param {(pedido: {id: string, respostas: object}) => Promise<object>} p.copiar   monta o texto e copia
 * @param {(janela: object) => Promise<boolean>} [p.focarJanela]  o ajudante de foco (src/main/focador.js)
 */
function criarJanelaPreenchimento({ caminhos, log, inserir, copiar, focarJanela = async () => false }) {
  let janela = null;
  let paginaPronta = false;
  let dadosAoCarregar = null;
  let destruindo = false;

  const existe = () => janela && !janela.isDestroyed();

  const somenteDaJanela = (tratador) => async (evento, ...argumentos) => {
    if (!existe() || evento.sender !== janela.webContents) throw new Error('Chamada recusada: origem não autorizada.');
    return tratador(...argumentos);
  };
  const pedidoValido = (pedido) => pedido && typeof pedido.id === 'string'
    && pedido.respostas && typeof pedido.respostas === 'object' && !Array.isArray(pedido.respostas);
  const MENSAGEM_ERRO = { ok: false, mensagem: 'Algo deu errado. Tente de novo.' };

  ipcMain.handle('preencher:inserir', somenteDaJanela(async (pedido) => {
    if (!pedidoValido(pedido)) return MENSAGEM_ERRO;
    return inserir({ id: pedido.id, respostas: pedido.respostas });
  }));

  ipcMain.handle('preencher:copiar', somenteDaJanela(async (pedido) => {
    if (!pedidoValido(pedido)) return MENSAGEM_ERRO;
    const r = await copiar({ id: pedido.id, respostas: pedido.respostas });
    if (r && r.ok) esconder();
    return r;
  }));

  ipcMain.handle('preencher:cancelar', somenteDaJanela(() => {
    esconder();
    return { ok: true };
  }));

  function criar() {
    paginaPronta = false;
    janela = new BrowserWindow({
      width: LARGURA,
      height: ALTURA,
      minWidth: 320,
      minHeight: 240,
      show: false,
      resizable: true,
      maximizable: false,
      minimizable: true, // necessário para devolver o foco ao inserir (minimizar é o que o Windows respeita)
      fullscreenable: false,
      alwaysOnTop: true,
      title: 'TextCDSP',
      icon: caminhos.icone,
      autoHideMenuBar: true,
      webPreferences: {
        preload: caminhos.preloadPreenchimento,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    const propria = janela;
    propria.removeMenu();
    propria.webContents.on('will-navigate', (evento) => evento.preventDefault());
    propria.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    propria.webContents.session.setPermissionRequestHandler((_conteudo, _permissao, responder) => responder(false));
    propria.webContents.once('did-finish-load', () => {
      paginaPronta = true;
      enviarDados();
    });
    // O X da janela é Cancelar: ela só some (fica pronta para o próximo atalho).
    propria.on('close', (evento) => {
      if (destruindo) return;
      evento.preventDefault();
      propria.hide();
    });
    propria.on('closed', () => {
      if (janela === propria) {
        janela = null;
        paginaPronta = false;
      }
    });
    propria.loadFile(caminhos.paginaPreenchimento).catch((erro) => log.erro('Não foi possível abrir a janela de preenchimento', erro));
    return propria;
  }

  function enviarDados() {
    if (!dadosAoCarregar || !existe() || !paginaPronta) return;
    janela.webContents.send('preencher:dados', dadosAoCarregar);
    dadosAoCarregar = null;
  }

  // No centro da tela em que está o mouse (onde a pessoa está trabalhando).
  function posicionar() {
    const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
    const [largura, altura] = janela.getSize();
    janela.setBounds({
      x: Math.round(area.x + (area.width - largura) / 2),
      y: Math.round(area.y + (area.height - altura) / 2),
      width: largura,
      height: altura,
    });
  }

  /**
   * Mostra a janela e pega o foco. Com `dados` (de prepararCampos: id, trigger, label, campos), mostra os campos; sem
   * eles (null), aparece na hora com "Abrindo o atalho..." e os campos chegam numa segunda chamada. Assim o foco é
   * pedido logo depois de a pessoa digitar, antes de ler a Biblioteca (o Windows recusa o foco se demorar).
   */
  function abrir(dados) {
    dadosAoCarregar = dados ? { id: dados.id, trigger: dados.trigger, label: dados.label, campos: dados.campos } : { carregando: true };
    const nova = !existe();
    if (nova) criar();
    const propria = janela;
    const exibir = () => {
      if (propria.isDestroyed()) return;
      posicionar();
      if (propria.isMinimized()) propria.restore();
      propria.setAlwaysOnTop(true, 'screen-saver');
      propria.show();
      propria.focus();
      propria.webContents.focus(); // o foco do teclado vai também para a página (W9)
      // A pessoa está escrevendo em outro programa e o Windows recusa o foco a quem só pede (W9): o ajudante de foco
      // (src/main/focador.js) traz a janela para a frente.
      focarJanela(propria).then(() => {
        if (propria.isDestroyed()) return;
        propria.focus();
        propria.webContents.focus();
      });
    };
    // Janela recém-criada: só aparece depois do primeiro desenho da página (como na verificação W9).
    if (nova) propria.once('ready-to-show', exibir);
    else exibir();
    enviarDados();
  }

  function esconder() {
    if (existe() && janela.isVisible()) janela.hide();
  }

  /**
   * Aparece na hora, com "Abrindo o atalho...", SEM tirar o foco do programa da pessoa: o Espanso ainda vai mandar os
   * Backspaces que apagam o atalho, e eles iriam para esta janela (teste do usuário, 07/12/2026). O foco vem depois,
   * com abrir(campos).
   */
  function mostrarSemFoco() {
    dadosAoCarregar = { carregando: true };
    if (!existe()) criar();
    const propria = janela;
    if (propria.isMinimized()) {
      enviarDados();
      return; // restore() ativaria a janela; ela aparece com o foco em abrir(campos)
    }
    posicionar();
    propria.setAlwaysOnTop(true, 'screen-saver');
    if (paginaPronta) propria.showInactive();
    enviarDados();
  }

  /** Cria a janela escondida (a página já carregada) ao abrir o programa: o primeiro atalho não espera ela nascer. */
  function preparar() {
    if (!existe()) criar();
  }

  /** Para inserir: minimiza (o Windows devolve o foco ao programa anterior) e esconde. Tempo máximo: 1 s. */
  function esconderEAguardar() {
    return new Promise((resolver) => {
      if (!existe() || !janela.isVisible() || janela.isMinimized()) {
        esconder();
        resolver();
        return;
      }
      const propria = janela;
      const limite = setTimeout(() => {
        if (!propria.isDestroyed()) propria.hide();
        resolver();
      }, 1000);
      propria.once('minimize', () => {
        setTimeout(() => {
          clearTimeout(limite);
          if (!propria.isDestroyed()) propria.hide();
          resolver();
        }, ESPERA_DEPOIS_DE_MINIMIZAR_MS);
      });
      propria.minimize();
    });
  }

  function destruir() {
    destruindo = true;
    if (existe()) janela.destroy();
    janela = null;
  }

  return { abrir, mostrarSemFoco, esconder, esconderEAguardar, preparar, destruir, estaVisivel: () => Boolean(existe() && janela.isVisible()) };
}

module.exports = { criarJanelaPreenchimento };
