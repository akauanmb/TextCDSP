'use strict';

// Painel rápido (Marco 20): a tela entre o ícone flutuante e a janela completa. Favoritos (recolhidos, expansíveis) em
// cima, busca embaixo; Inserir e Copiar sem abrir a janela completa.
//
// Comportamento (docs/MARCOS.md, Marcos 19 e 20, decisões 3 a 7):
//   - abre com o clique no ícone (com o cursor na busca) e ao minimizar a janela completa (sem tirar o foco do programa
//     em que a pessoa estava);
//   - clicar fora NÃO o fecha: ele fica parado na tela, por cima; o Esc também não o fecha;
//   - só o botão "Recolher" o transforma no ícone; "Abrir TextCDSP completo" abre a janela completa;
//   - inserir não o fecha: ele some só durante a colagem (para o Windows devolver o foco ao programa da pessoa) e volta
//     sem tirar o foco de lá.
//
// Canais IPC (só da página do próprio painel):
//   rapido:listar, rapido:inserir, rapido:copiar, rapido:favoritar, rapido:recolher, rapido:abrir-completo,
//   rapido:favoritos-expandido, rapido:campos (atalho com campos: o formulário de preenchimento abre no próprio painel)
//   rapido:formulario-fechado (Marco 26: o formulário aberto pelo gancho terminou)
//   rapido:mostrado   (do processo principal para a página: o painel apareceu; `focar` = pôr o cursor na busca)
//   rapido:abrir-formulario (do processo principal para a página, Marco 26: a pessoa digitou um atalho com campos)
// Não carrega conteúdo remoto, não navega, não abre outras janelas e nega qualquer permissão.

const { BrowserWindow, ipcMain, screen } = require('electron');
const { LARGURA_PAINEL, ALTURA_PAINEL, posicaoDoPainel, montarListaDoPainel } = require('../shared/painelRapido');
const { TAMANHO_ICONE } = require('../shared/posicaoIcone');
const { lerResumos } = require('./biblioteca');

// O mesmo princípio da janela completa (docs/WINDOWS-NOTAS.md, W1): só minimizar devolve o foco ao programa anterior;
// esconder sozinho não. Depois de minimizado, o painel é escondido e, terminada a colagem, volta com showInactive.
const ESPERA_DEPOIS_DE_MINIMIZAR_MS = 60;

/**
 * @param {object} p
 * @param {object} p.caminhos
 * @param {object} p.log
 * @param {() => ({x: number, y: number}|null)} p.obterPosicaoIcone
 * @param {() => Promise<object>} p.listar           a lista da Biblioteca (carregarBiblioteca)
 * @param {(pedido: {id: string}) => Promise<object>} p.inserir   monta o texto pelo id e insere (o painel some na colagem)
 * @param {(pedido: {id: string}) => Promise<object>} p.copiar    monta o texto pelo id e copia
 * @param {(pedido: {id?: string, chave?: string}) => Promise<object>} p.favoritar snippet pelo id, pasta pela chave
 * @param {() => boolean} p.obterFavoritosExpandidos
 * @param {(expandido: boolean) => void} p.definirFavoritosExpandidos
 * @param {() => void} p.aoRecolher        botão "Recolher": o ícone deve aparecer
 * @param {() => void} p.aoAbrirCompleto   "Abrir TextCDSP completo"
 * @param {(pedido: {id: string}) => Promise<object>} p.campos  os campos que o formulário pergunta (prepararCampos)
 * @param {() => void} [p.aoFecharFormulario]  Marco 26: o formulário aberto pelo gancho terminou
 * @param {(janela: object) => Promise<boolean>} [p.focarJanela]  Marco 26: o ajudante de foco (src/main/focador.js)
 */
function criarPainelRapido({ caminhos, log, obterPerfil = () => null, obterPosicaoIcone, listar, inserir, copiar, favoritar, obterFavoritosExpandidos, definirFavoritosExpandidos, aoRecolher, aoAbrirCompleto, campos, aoFecharFormulario = () => {}, focarJanela = async () => false }) {
  let janela = null;
  let paginaPronta = false;
  let focarAoCarregar = false;
  let formularioAoCarregar = null; // Marco 26: os campos que a página recebe assim que estiver pronta

  const existe = () => janela && !janela.isDestroyed();

  // Só aceita chamadas vindas da página do próprio painel.
  const somenteDoPainel = (tratador) => async (evento, ...argumentos) => {
    if (!existe() || evento.sender !== janela.webContents) throw new Error('Chamada recusada: origem não autorizada.');
    return tratador(...argumentos);
  };
  const idValido = (pedido) => pedido && typeof pedido.id === 'string';
  // As respostas do formulário (preenchidas no painel): só um objeto simples passa; o processo principal confere cada
  // resposta de novo (validarRespostas) antes de montar o texto.
  const comRespostas = (pedido) => (pedido.respostas && typeof pedido.respostas === 'object' && !Array.isArray(pedido.respostas)
    ? { id: pedido.id, respostas: pedido.respostas }
    : { id: pedido.id });

  ipcMain.handle('rapido:listar', somenteDoPainel(async () => {
    const dados = await listar(), lista = montarListaDoPainel(dados);
    return { ...lista, versaoCatalogo: dados.versaoCatalogo, perfil: obterPerfil(), favoritosExpandidos: Boolean(obterFavoritosExpandidos()) };
  }));
  ipcMain.handle('rapido:resumos', somenteDoPainel(pedido => lerResumos(caminhos, pedido)));

  ipcMain.handle('rapido:inserir', somenteDoPainel(async (pedido) => {
    if (!idValido(pedido)) return { ok: false, mensagem: 'Algo deu errado. Tente de novo.' };
    return inserir(comRespostas(pedido));
  }));

  ipcMain.handle('rapido:copiar', somenteDoPainel(async (pedido) => {
    if (!idValido(pedido)) return { ok: false, mensagem: 'Algo deu errado. Tente de novo.' };
    return copiar(comRespostas(pedido));
  }));

  ipcMain.handle('rapido:favoritar', somenteDoPainel(async (pedido) => {
    if (pedido && typeof pedido.chave === 'string') return favoritar({ chave: pedido.chave });
    if (!idValido(pedido)) return { ok: false, mensagem: 'Algo deu errado. Tente de novo.' };
    return favoritar({ id: pedido.id });
  }));

  ipcMain.handle('rapido:recolher', somenteDoPainel(() => {
    esconder();
    aoRecolher();
    return { ok: true };
  }));

  ipcMain.handle('rapido:abrir-completo', somenteDoPainel(() => {
    esconder();
    aoAbrirCompleto();
    return { ok: true };
  }));

  // Atalho com campos: o formulário de preenchimento abre no próprio painel (os textos das opções ficam no processo
  // principal; o painel recebe rótulos, tipos e valores padrão).
  ipcMain.handle('rapido:campos', somenteDoPainel(async (pedido) => {
    if (!idValido(pedido)) return { ok: false, mensagem: 'Algo deu errado. Tente de novo.' };
    return campos({ id: pedido.id });
  }));

  ipcMain.handle('rapido:formulario-fechado', somenteDoPainel(() => {
    aoFecharFormulario();
    return { ok: true };
  }));

  ipcMain.handle('rapido:favoritos-expandido', somenteDoPainel((expandido) => {
    definirFavoritosExpandidos(expandido === true);
    return { ok: true };
  }));

  function criar() {
    paginaPronta = false;
    janela = new BrowserWindow({
      width: LARGURA_PAINEL,
      height: ALTURA_PAINEL,
      show: false,
      frame: false,
      // A pessoa pode ajustar o painel ao espaço de trabalho dela. A altura mínima é a do conteúdo com os favoritos
      // expandidos (três linhas visíveis), sem sobra embaixo: barra 36 + busca 47 + favoritos 200 + mensagem 18 +
      // rodapé 51 + bordas = 360 px (medido em 04/12/2026; mude junto se o estilo do painel mudar).
      resizable: true,
      minWidth: 280,
      minHeight: 360,
      maximizable: false,
      minimizable: true, // necessário para devolver o foco ao inserir (minimizar é o que o Windows respeita)
      fullscreenable: false,
      skipTaskbar: true, // fora da barra de tarefas e do Alt+Tab
      alwaysOnTop: true,
      title: 'TextCDSP',
      icon: caminhos.icone,
      webPreferences: {
        preload: caminhos.preloadRapido,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    const propria = janela;
    propria.setAlwaysOnTop(true, 'screen-saver');
    propria.removeMenu();
    propria.webContents.on('will-navigate', (evento) => evento.preventDefault());
    propria.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    propria.webContents.session.setPermissionRequestHandler((_conteudo, _permissao, responder) => responder(false));
    propria.webContents.once('did-finish-load', () => {
      paginaPronta = true;
      if (!propria.isDestroyed()) propria.webContents.send('rapido:mostrado', { focar: focarAoCarregar });
      enviarFormulario();
    });
    propria.on('closed', () => {
      if (janela === propria) {
        janela = null;
        paginaPronta = false;
      }
    });
    propria.loadFile(caminhos.paginaRapido).catch((erro) => log.erro('Não foi possível abrir o painel rápido', erro));
    return propria;
  }

  function posicionar() {
    const areas = screen.getAllDisplays().map((d) => d.workArea);
    // Depois de redimensionado, preserva o tamanho escolhido ao abrir o painel de novo.
    const [largura, altura] = janela.getSize();
    const { x, y } = posicaoDoPainel(obterPosicaoIcone(), areas, screen.getPrimaryDisplay().workArea, TAMANHO_ICONE, largura, altura);
    janela.setBounds({ x, y, width: largura, height: altura });
  }

  /**
   * Mostra o painel junto do ícone. `focar` = true (clique no ícone): pega o foco e põe o cursor na busca. false
   * (minimizar a janela completa, ou a volta depois de inserir): aparece sem tirar o foco do programa da pessoa.
   */
  function mostrar({ focar = false, forcarFoco = false } = {}) {
    const nova = !existe();
    if (nova) criar();
    posicionar();
    const propria = janela;
    const exibir = () => {
      if (propria.isDestroyed()) return;
      if (focar) {
        if (propria.isMinimized()) propria.restore();
        propria.show();
        propria.focus();
        // Marco 26 (W9): o foco do teclado vai também para a página.
        propria.webContents.focus();
        // Marco 26 (W9): aberto pelo atalho digitado, a pessoa está escrevendo em outro programa e o Windows recusa o
        // foco a quem só pede (show/focus/webContents.focus e minimizar/restaurar não bastaram). O ajudante de foco
        // (src/main/focador.js) traz o painel para a frente.
        if (forcarFoco) {
          focarJanela(propria).then(() => {
            if (propria.isDestroyed()) return;
            propria.focus();
            propria.webContents.focus();
          });
        }
      } else {
        // Sem restore(): no Windows ele ATIVA a janela e tiraria o foco do programa da pessoa (logo depois de inserir,
        // por exemplo). O showInactive mostra de novo, inclusive depois de minimizado, sem ativar (a confirmar no W6).
        propria.showInactive();
      }
    };
    // Painel recém-criado: só aparece depois do primeiro desenho da página (como na verificação W9). Mostrado antes de
    // carregar, ele ficava ativo sem o teclado chegar aos campos.
    if (nova) propria.once('ready-to-show', exibir);
    else exibir();
    focarAoCarregar = focar;
    if (paginaPronta) propria.webContents.send('rapido:mostrado', { focar });
  }

  function esconder() {
    if (existe() && janela.isVisible()) janela.hide();
  }

  /**
   * Marco 26: cria o painel escondido (a página já carregada) ao abrir o programa. Sem isso, o primeiro atalho com
   * campos esperava a janela nascer e a página carregar antes de pedir o foco, e o Windows não o dava (teste do usuário,
   * 07/12/2026: falhava só no primeiro atalho depois de abrir o programa).
   */
  function preparar() {
    if (!existe()) criar();
  }

  function enviarFormulario() {
    if (!formularioAoCarregar || !existe() || !paginaPronta) return;
    janela.webContents.send('rapido:abrir-formulario', formularioAoCarregar);
    formularioAoCarregar = null;
  }

  /**
   * Marco 26: a pessoa digitou um atalho com campos em outro programa. O painel aparece com o foco (docs/WINDOWS-NOTAS.md,
   * W9) e abre o formulário com estes campos (de prepararCampos: id, trigger, label, campos).
   */
  function abrirFormulario({ id, trigger, label, campos: lista }) {
    formularioAoCarregar = { id, trigger, label, campos: lista };
    mostrar({ focar: true, forcarFoco: true });
    enviarFormulario();
  }

  /**
   * Para inserir: minimiza (o Windows devolve o foco ao programa anterior), esconde e só então volta. Tempo máximo: 1 s.
   * Depois da colagem, quem chamou mostra o painel de novo com mostrar({ focar: false }).
   */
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
    if (existe()) janela.destroy();
    janela = null;
  }

  function notificarPerfil() { if (existe()) janela.webContents.send('rapido:perfil-mudou'); }
  return { notificarPerfil, mostrar, esconder, esconderEAguardar, abrirFormulario, preparar, destruir, estaVisivel: () => Boolean(existe() && janela.isVisible()) };
}

module.exports = { criarPainelRapido };
