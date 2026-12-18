'use strict';

// Processo principal do TextCDSP: ícone na bandeja controlando o motor (Espanso portable), aplicando os snippets
// oficiais que vêm no instalador (com os ajustes locais), procurando versão nova duas vezes por dia e abrindo a
// janela principal (Biblioteca e Configurações), que minimizada vira um ícone flutuante.

const fs = require('node:fs');
const path = require('node:path');
const { app, dialog, shell, Notification, net } = require('electron');
const { criarCaminhos } = require('./caminhos');
const { criarLog } = require('./log');
const configArquivo = require('./config');
const { criarMotor } = require('./motor');
const { criarAplicadorDeOficiais } = require('./aplicacaoOficiais');
const { criarAtualizador } = require('./atualizacao');
const { criarOrigemGithub } = require('./origemGithub');
const { criarBandeja } = require('./bandeja');
const { criarJanelaPrincipal } = require('./janelaPrincipal');
const { criarPerfil } = require('./perfil');
const { criarIconeFlutuante } = require('./iconeFlutuante');
const { criarPainelRapido } = require('./painelRapido');
const { criarAtalhoGlobal } = require('./atalhoGlobal');
const { criarJanelaPreenchimento } = require('./janelaPreenchimento');
const { criarCanalPreenchimento } = require('./canalPreenchimento');
const { criarFocador } = require('./focador');
const { nomeDoPipe, codigoDoAtalho, destinoDoPreenchimento } = require('../shared/ganchoPreenchimento');
const docsNativos = require('./docsNativos');
const { acaoDoAtalho } = require('../shared/atalhoGlobal');
const { carregarBiblioteca, prepararCopia, prepararInsercao, prepararCampos, alternarFavorito } = require('./biblioteca');
const { criarInseridor } = require('./inserir');
const areaTransferencia = require('./areaTransferencia');
const uso = require('./meuUso');
const { textoStatusOficiais, falhaPassageira } = require('../shared/statusOficiais');
const { deveVerificarAgora } = require('../shared/agendaAtualizacao');
const { ARGUMENTO_INICIO_WINDOWS, iniciadoPeloWindows } = require('../shared/inicioWindows');

const INTERVALO_VIGIA_MS = 30 * 1000;
// Procura automática por versão nova: a primeira um pouco depois de abrir (não atrasa a partida); depois o app confere
// a cada 30 min se já passaram as 12 horas (um temporizador de 12 h atrasaria com o computador em suspensão).
const ESPERA_PRIMEIRA_VERIFICACAO_MS = 2 * 60 * 1000;
const INTERVALO_CONFERIR_VERIFICACAO_MS = 30 * 60 * 1000;
// Se a aplicação dos snippets oficiais falhar, nova tentativa a cada 5 min (só enquanto estiver falhando).
const INTERVALO_NOVA_TENTATIVA_APLICACAO_MS = 5 * 60 * 1000;
const NOME_DA_ENTRADA_DE_INICIO = 'TextCDSP';
// Marco 26: o Espanso apaga o atalho (Backspaces no programa em foco) só DEPOIS de rodar o gancho. A tela dos campos
// espera isto, contado da chegada do aviso, antes de tomar o foco (ESPANSO-NOTAS, P21).
const ESPERA_PARA_O_ESPANSO_APAGAR_MS = 400;

// Os dados ficam em %APPDATA%\TextCDSP, também em desenvolvimento (sem isso viraria %APPDATA%\textcdsp).
app.setPath('userData', path.join(app.getPath('appData'), 'TextCDSP'));
// Necessário para as notificações do Windows. Em desenvolvimento, usa o executável do Electron.
app.setAppUserModelId(app.isPackaged ? 'textcdsp.cdsp' : process.execPath);

if (!app.requestSingleInstanceLock()) {
  // Já existe um TextCDSP rodando: este só encerra.
  app.quit();
} else {
  iniciarAplicativo();
}

function iniciarAplicativo() {
  const caminhos = criarCaminhos({
    empacotado: app.isPackaged,
    resourcesPath: process.resourcesPath,
    appPath: app.getAppPath(),
    userData: app.getPath('userData'),
  });
  const log = criarLog(caminhos.logs);
  const motor = criarMotor({ caminhos, log });

  const perfil = criarPerfil({ arquivo: caminhos.perfil, log, aoMudar: () => {
    painelRapido?.notificarPerfil();
  } });
  let configuracao = configArquivo.ler(caminhos.configJson, log);
  let bandeja = null;
  let janelaPrincipal = null;
  let iconeFlutuante = null;
  let painelRapido = null;
  let janelaPreenchimento = null; // Marco 26: a janela pequena "TextCDSP", com a janela completa à vista
  // Marco 26: o formulário aberto pelo gancho no painel, quando o painel foi aberto só para isso ("icone" ou "bandeja"):
  // no fim, ele volta a ser o ícone ou some. null = nenhum, ou o painel já estava aberto.
  let origemDoFormulario = null;
  let ultimoAplicadoEm = null; // para avisar a Biblioteca só quando uma versão nova foi aplicada
  let estado = 'iniciando'; // "iniciando" | "ativo" | "pausado" | "erro"
  let bloqueadoPorOutroEspanso = false;
  let tentouReiniciar = false;
  let ocupado = false; // uma ação do motor por vez
  let encerrando = false;
  let vigia = null;
  let agendaAtualizacao = null;
  let novaTentativaAplicacao = null;
  let ultimoTextoDosOficiais = ''; // a última situação dos oficiais registrada no log (para não repetir a linha)
  let primeiraVerificacao = null;
  const notificacoesAbertas = new Set(); // evita que o Windows descarte a notificação antes do clique

  // -----------------------------------------------------------------------
  // Aplicação dos oficiais
  // -----------------------------------------------------------------------

  // Uma vez por problema (o aplicador só chama de novo se o problema mudar). É o único aviso na tela: o detalhe de
  // cada erro fica no log. Só promete "tenta de novo" quando tentar de novo pode resolver (falhaPassageira).
  function notificarErroNaFonte({ erros } = {}) {
    if (!Notification.isSupported()) {
      log.aviso('Notificações não suportadas neste computador; o erro nos snippets oficiais fica só no log');
      return;
    }
    const passageira = falhaPassageira({ status: 'erro-na-fonte', erros });
    const notificacao = new Notification({
      title: 'TextCDSP: os snippets oficiais novos não foram aplicados',
      body: passageira
        ? 'Seus atalhos continuam funcionando com a versão anterior. O programa tenta de novo sozinho em alguns minutos.'
        : 'Seus atalhos continuam funcionando com a versão anterior. Os snippets desta versão têm um problema: avise o responsável pelo TextCDSP.',
    });
    notificacoesAbertas.add(notificacao);
    notificacao.on('close', () => notificacoesAbertas.delete(notificacao));
    notificacao.on('failed', (_evento, erro) => {
      log.aviso(`O Windows não mostrou a notificação: ${erro}`);
      notificacoesAbertas.delete(notificacao);
    });
    notificacao.show();
  }

  // -----------------------------------------------------------------------
  // Nova versão do aplicativo (Marcos 7 e 13): o programa consulta o último Release do GitHub sozinho, duas vezes por
  // dia, e também quando a pessoa clica em "Analisar" (Configurações). Havendo versão nova, PERGUNTA se a pessoa quer
  // instalar; só então baixa, confere o sha256 e executa o instalador. Nunca instala sem a confirmação.
  // -----------------------------------------------------------------------

  let instalando = false; // uma instalação por vez
  let verificandoSozinho = false;

  const atualizador = criarAtualizador({
    caminhos,
    log,
    origem: criarOrigemGithub({ buscar: (...argumentos) => net.fetch(...argumentos), log, versaoAtual: app.getVersion() }),
    // [PASTA-COMPARTILHADA-DESATIVADA] Origem antiga, pela pasta compartilhada (importe criarOrigemPasta de ./atualizacao):
    // origem: criarOrigemPasta(() => configuracao.fonteSnippets),
    versaoAtual: app.getVersion(),
    aoMudar: (disponivel) => {
      if (bandeja) bandeja.atualizarVersaoDisponivel(disponivel ? disponivel.versao : null);
    },
  });

  // A janela principal, aberta (ou trazida para a frente) na seção pedida e já visível. Uma janela nova nasce escondida
  // e aparece quando a página carrega: espera isso (no máximo 3 s) para a pergunta não ficar presa a uma janela oculta.
  async function janelaPrincipalVisivel(secao) {
    const janela = janelaPrincipal.abrir(secao);
    if (janela && !janela.isDestroyed() && !janela.isVisible()) {
      await new Promise((pronto) => {
        janela.once('show', pronto);
        setTimeout(pronto, 3000);
      });
    }
    return janela && !janela.isDestroyed() ? janela : null;
  }

  let janelaDaPergunta = null; // a janela que tem a pergunta "Deseja instalar agora?" aberta (ou a instalação em andamento)

  // Confirma, copia e confere o instalador, executa-o e encerra o app (o instalador fecha e reabre o TextCDSP).
  // A pergunta fica PRESA à janela do TextCDSP, aberta em Configurações → Atualizações: assim ela não se esconde atrás de
  // outro programa (a procura automática pode achar a versão nova com a pessoa no Word). Pedir de novo com a pergunta
  // aberta (menu do ícone, botão Instalar) traz essa janela para a frente, em vez de não fazer nada.
  async function pedirInstalacao() {
    if (encerrando) return;
    if (instalando) {
      if (janelaDaPergunta && !janelaDaPergunta.isDestroyed()) {
        if (janelaDaPergunta.isMinimized()) janelaDaPergunta.restore();
        janelaDaPergunta.show();
        janelaDaPergunta.focus();
      }
      return;
    }
    const nova = atualizador.disponivel();
    if (!nova) {
      await dialog.showMessageBox({ type: 'info', title: 'TextCDSP', message: 'Você já está na versão mais recente.', buttons: ['OK'] });
      return;
    }
    instalando = true;
    try {
      const pai = await janelaPrincipalVisivel('configuracoes');
      janelaDaPergunta = pai;
      const opcoes = {
        type: 'question',
        title: 'TextCDSP',
        message: `Existe uma nova versão do TextCDSP (${nova.versao}). Deseja instalar agora?`,
        detail: [
          nova.notas,
          'O TextCDSP será fechado durante a instalação e abrirá de novo ao final. Os atalhos ficam parados nesse intervalo.',
          'Se escolher "Depois", o aviso volta na próxima verificação, e você pode instalar a qualquer hora pelo menu do ícone ou em Configurações → Atualizações.',
        ].filter(Boolean).join('\n\n'),
        buttons: ['Instalar agora', 'Depois'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      };
      const escolha = pai ? await dialog.showMessageBox(pai, opcoes) : await dialog.showMessageBox(opcoes);
      if (escolha.response !== 0) return;
      const preparo = await atualizador.prepararInstalacao();
      if (!preparo.ok) {
        dialog.showErrorBox('TextCDSP', preparo.mensagem);
        return;
      }
      const erro = await shell.openPath(preparo.caminho);
      if (erro) {
        log.erro(`Não foi possível executar o instalador (${preparo.caminho}): ${erro}`);
        dialog.showErrorBox('TextCDSP', 'A atualização foi baixada, mas não pôde ser iniciada. Feche o TextCDSP e tente de novo.');
        return;
      }
      log.info(`Instalador da versão ${preparo.versao} iniciado; encerrando o TextCDSP para a atualização`);
      app.quit();
    } finally {
      instalando = false;
      janelaDaPergunta = null;
    }
  }

  // Procura automática (duas vezes por dia). Só no programa instalado: em desenvolvimento não consulta a rede sozinho.
  // Falhas (sem internet, GitHub bloqueado) só vão para o log, uma vez por motivo (atualizacao.js); a tela não mostra
  // erro. A hora é guardada mesmo quando falha, para não insistir a cada 30 min numa rede que bloqueia o GitHub.
  async function verificarAtualizacaoSozinho() {
    if (!app.isPackaged || encerrando || instalando || verificandoSozinho) return;
    if (!deveVerificarAgora(configuracao.ultimaVerificacaoAtualizacao)) return;
    verificandoSozinho = true;
    try {
      configuracao = { ...configuracao, ultimaVerificacaoAtualizacao: new Date().toISOString() };
      try {
        configuracao = configArquivo.gravar(caminhos.configJson, configuracao);
      } catch (erro) {
        log.aviso('Não foi possível gravar a hora da verificação de versão no config.json', erro);
      }
      const resultado = await atualizador.verificar();
      if (resultado.situacao === 'disponivel') {
        log.info(`Verificação automática: versão ${resultado.versao} disponível; perguntando se a pessoa quer instalar`);
        await pedirInstalacao();
      }
    } finally {
      verificandoSozinho = false;
    }
  }
  const verificarAtualizacaoEmSegundoPlano = () => verificarAtualizacaoSozinho().catch((erro) => log.erro('Falha na verificação automática de versão', erro));

  const aplicador = criarAplicadorDeOficiais({
    caminhos,
    log,
    obterConfig: () => configuracao,
    aoErroNovo: notificarErroNaFonte,
    aoMudar: (resultado) => {
      // Só quando a situação muda: uma nova tentativa com o mesmo resultado não escreve outra linha no log.
      const texto = textoStatusOficiais(resultado);
      if (texto !== ultimoTextoDosOficiais) {
        ultimoTextoDosOficiais = texto;
        log.info(`Snippets oficiais: ${texto}`);
      }
      // Uma versão nova dos snippets oficiais foi aplicada: a Biblioteca aberta relê a lista.
      if (resultado.aplicadoEm !== ultimoAplicadoEm) {
        ultimoAplicadoEm = resultado.aplicadoEm;
        if (janelaPrincipal) janelaPrincipal.notificarMudanca();
      }
    },
  });
  ultimoAplicadoEm = aplicador.estadoAtual().aplicadoEm;

  // A aplicação dos oficiais roda ao abrir (aplica os oficiais de uma versão nova do programa) e quando a pessoa edita,
  // remove ou restaura um oficial. Não há aplicação periódica: os oficiais vêm no instalador e só mudam com ele.
  // A exceção é uma FALHA PASSAGEIRA (arquivo travado pelo antivírus, disco ocupado...): aí o programa tenta de novo
  // sozinho a cada 5 minutos, até dar certo (tentarDeNovoSeFalhou). Um erro nos próprios snippets oficiais não é
  // passageiro (daria sempre o mesmo resultado, até a próxima versão), então não há nova tentativa.
  const aplicarOficiaisEmSegundoPlano = () => aplicador.aplicar().catch((erro) => log.erro('Falha ao aplicar os snippets oficiais', erro));

  function tentarDeNovoSeFalhou() {
    const estadoAplicacao = aplicador.estadoAtual();
    if (encerrando || estadoAplicacao.aplicando || !falhaPassageira(estadoAplicacao)) return;
    // Sem linha nova no log a cada tentativa: aoMudar só registra quando a situação muda, e o aplicador registra
    // o erro uma vez por problema.
    aplicarOficiaisEmSegundoPlano();
  }

  // -----------------------------------------------------------------------
  // Configurações
  // -----------------------------------------------------------------------

  function aplicarInicioComWindows() {
    if (app.isPackaged) {
      // O nome fixo é o da entrada no registro do Windows; o desinstalador remove exatamente essa (build/installer.nsh).
      // O argumento diz ao programa que foi o Windows que o abriu: começa só no ícone flutuante, sem a janela.
      // Uma entrada antiga, sem o argumento, é regravada aqui na primeira abertura depois da atualização.
      app.setLoginItemSettings({
        openAtLogin: Boolean(configuracao.iniciarComWindows),
        name: NOME_DA_ENTRADA_DE_INICIO,
        args: [ARGUMENTO_INICIO_WINDOWS],
      });
    } else {
      // Em desenvolvimento isso registraria o electron.exe avulso para abrir com o Windows.
      log.info('Início com o Windows ignorado em desenvolvimento');
    }
  }

  // Chamada pela janela: valida, grava, aplica a configuração e aplica os oficiais de novo.
  async function salvarConfiguracao(entrada) {
    const { valor, erros } = configArquivo.validarEntrada(entrada);
    if (erros.length > 0) return { ok: false, erros };
    try {
      configuracao = configArquivo.gravar(caminhos.configJson, { ...configuracao, ...valor });
    } catch (erro) {
      log.erro('Não foi possível gravar o config.json', erro);
      return { ok: false, erros: ['Não foi possível salvar as configurações. Veja o log para detalhes.'] };
    }
    log.info('Configurações salvas');
    aplicarInicioComWindows();
    // Se já havia uma aplicação dos oficiais em andamento, ela pode ter lido a pasta antiga: roda outra com a nova.
    const jaEmAndamento = aplicador.estadoAtual().aplicando;
    await aplicador.aplicar();
    if (jaEmAndamento) await aplicador.aplicar();
    return { ok: true, config: configuracao };
  }

  // Só a posição do ícone flutuante: grava no config.json sem passar por salvarConfiguracao (não aplica os oficiais).
  function guardarPosicaoDoIcone(posicao) {
    configuracao = { ...configuracao, posicaoIcone: posicao };
    try {
      configuracao = configArquivo.gravar(caminhos.configJson, configuracao);
    } catch (erro) {
      log.aviso('Não foi possível gravar a posição do ícone flutuante no config.json', erro);
    }
  }

  // "Inserir" (Marco 12): cola o texto de um snippet no programa em que a pessoa estava. A janela é minimizada para
  // o Windows devolver o foco a esse programa (docs/WINDOWS-NOTAS.md, W1). Falhas chegam por notificação.
  function notificarFalhaAoInserir({ copiado }) {
    if (!Notification.isSupported()) return;
    const notificacao = new Notification({
      title: 'TextCDSP',
      body: copiado ? 'Não foi possível inserir, mas o texto foi copiado. Cole com Ctrl+V.' : 'Não foi possível inserir o texto. Tente "Copiar texto" na Biblioteca e cole com Ctrl+V.',
    });
    notificacoesAbertas.add(notificacao);
    notificacao.on('close', () => notificacoesAbertas.delete(notificacao));
    notificacao.on('failed', () => notificacoesAbertas.delete(notificacao));
    notificacao.show();
  }

  // A janela completa volta logo depois do Ctrl+V (07/12/2026), sem esperar a área de transferência ser restaurada.
  // ESPERA_ANTES_DE_VOLTAR_MS: margem para o programa da pessoa terminar de colar antes de perder o foco.
  const ESPERA_ANTES_DE_VOLTAR_MS = 120;
  let voltarDepoisDeColar = false;
  const inseridor = criarInseridor({
    log,
    area: areaTransferencia,
    esconderJanela: () => janelaPrincipal.minimizarEAguardar(),
    aoFalhar: notificarFalhaAoInserir,
    depoisDeColar: () => {
      if (!voltarDepoisDeColar) return;
      voltarDepoisDeColar = false;
      setTimeout(() => {
        if (!encerrando && !instalando) voltarParaJanelaCompleta();
      }, ESPERA_ANTES_DE_VOLTAR_MS);
    },
  });

  // Painel rápido (Marco 20): o Inserir dele usa um inseridor próprio, que esconde o PAINEL (e não a janela completa)
  // durante a colagem; terminada a colagem, o painel volta sem tirar o foco do programa da pessoa.
  const inseridorDoPainel = criarInseridor({
    log,
    area: areaTransferencia,
    esconderJanela: () => painelRapido.esconderEAguardar(),
    aoFalhar: notificarFalhaAoInserir,
  });
  const inseridorNativo = criarInseridor({
    log,area:areaTransferencia,esconderJanela:async()=>{},esperaAposEsconderMs:0,
    aoFalhar:notificarFalhaAoInserir,
  });

  function guardarFavoritosExpandidos(expandido) {
    configuracao = { ...configuracao, favoritosExpandidos: expandido };
    try {
      configuracao = configArquivo.gravar(caminhos.configJson, configuracao);
    } catch (erro) {
      log.aviso('Não foi possível gravar no config.json se os favoritos do painel ficam abertos', erro);
    }
  }

  // Copiar e Inserir do painel montam o texto AQUI, pelo id, como os da janela completa (src/main/biblioteca.js).
  async function copiarDoPainel(pedido) {
    // Com as respostas do formulário do painel, o texto sai preenchido (e a área de transferência só é lida antes).
    return uso.executarRegistrando({ caminhos, pedido: { ...pedido, modo: 'texto' }, acao: 'copiar', log, aoMudar: () => janelaPrincipal?.notificarUso(),
      preparar: aoPreparar => prepararCopia(caminhos, { ...pedido, modo: 'texto' }, undefined, { lerAreaDeTransferencia: () => areaTransferencia.lerTexto(), aoPreparar }),
      executar: async preparo => {
        if (preparo.html) await areaTransferencia.escreverFormatado({ texto: preparo.texto, html: preparo.html, ...(preparo.docsNativo ? {docsNativo:preparo.docsNativo} : {}) });
        else await areaTransferencia.escreverTexto(preparo.texto);
        return { ok: true };
      } });
  }

  // A estrela do painel: o mesmo favoritar da janela completa (Marco 19), achado pelo id. A janela relê a lista.
  async function favoritarDoPainel(pedido) {
    const resposta = await alternarFavorito(caminhos, pedido);
    if (resposta.ok) {
      log.info(`${resposta.favorito ? 'Favoritado' : 'Tirado dos favoritos'} pelo painel rápido: ${resposta.trigger}`);
      janelaPrincipal.notificarMudanca();
    }
    return resposta;
  }

  async function inserirDoPainel(pedido) {
    // Atalho só com data ou área de transferência: sem formulário, o texto é montado aqui (Marco 21).
    // Marco 26: o formulário aberto pelo gancho com o painel fechado não traz o painel de volta depois de inserir.
    const doGancho = origemDoFormulario !== null && Boolean(pedido.respostas);
    try {
      return await uso.executarRegistrando({ caminhos, pedido, acao: 'inserir', log, aoMudar: () => janelaPrincipal?.notificarUso(),
        preparar: aoPreparar => prepararInsercao(caminhos, pedido, undefined, { lerAreaDeTransferencia: () => areaTransferencia.lerTexto(), aoPreparar }),
        executar: preparo => inseridorDoPainel.inserir({ texto: preparo.texto, html: preparo.html, ...(preparo.docsNativo ? {docsNativo:preparo.docsNativo} : {}), trigger: preparo.trigger }) });
    } finally {
      // Inserir não fecha o painel (docs/MARCOS.md, decisão 7): ele volta, sem tirar o foco do programa da pessoa.
      if (doGancho) concluirFormularioDoGancho();
      else if (!encerrando) painelRapido.mostrar({ focar: false });
    }
  }

  // Marco 26: fim do formulário aberto pelo gancho no painel (inserido, copiado ou cancelado). Se o painel foi aberto
  // só para isso, volta a ser o ícone (ou some, se nem o ícone estava na tela); se já estava aberto, fica na lista.
  function concluirFormularioDoGancho() {
    const origem = origemDoFormulario;
    origemDoFormulario = null;
    if (origem === 'icone') {
      painelRapido.esconder();
      iconeFlutuante.mostrar();
    } else if (origem === 'bandeja') {
      painelRapido.esconder();
    }
  }

  // Marco 26: a pessoa digitou um atalho com campos em outro programa; o gancho mandou o código pelo pipe. O Espanso já
  // apagou o atalho. Os campos aparecem conforme a tela (decisão 2 do marco).
  async function inserirCodigoNativo(codigo) {
    if (encerrando || instalando) return true;
    const chegadaNativa=Date.now();
    const bibliotecaNativa=await carregarBiblioteca(caminhos,{aplicadoEm:aplicador.estadoAtual().aplicadoEm});
    const atalhoNativo=bibliotecaNativa.snippets.find(s=>s.origem==='oficial'&&codigoDoAtalho(s.arquivo,s.trigger)===codigo);
    if(atalhoNativo){
      const preparoNativo=await prepararInsercao(caminhos,{id:atalhoNativo.id});
        if(preparoNativo.ok && preparoNativo.docsNativo){
          if(encerrando||instalando)return true;
        const falta=ESPERA_PARA_O_ESPANSO_APAGAR_MS-(Date.now()-chegadaNativa);
        if(falta>0)await new Promise(r=>setTimeout(r,falta));
          await uso.executarRegistrando({ caminhos, pedido: { id: atalhoNativo.id }, acao: 'inserir', log,
            aoMudar: () => janelaPrincipal?.notificarUso(),
            preparar: async aoPreparar => { aoPreparar(atalhoNativo); return preparoNativo; },
            executar: preparo => inseridorNativo.inserir(preparo) });return true;
      }
    }
    return false;
  }
  async function aoPedirPreenchimento(codigo) {
    if(docsNativos.temCodigo(caminhos,codigo) && await inserirCodigoNativo(codigo))return;
    const destino = destinoDoPreenchimento({
      encerrando,
      instalando,
      janelaCompletaVisivel: Boolean(janelaPrincipal.obterJanela() && janelaPrincipal.obterJanela().isVisible() && !janelaPrincipal.obterJanela().isMinimized()),
      painelVisivel: painelRapido.estaVisivel(),
      iconeVisivel: iconeFlutuante.estaVisivel(),
    });
    if (destino === 'ignorar') {
      log.info('Atalho com campos digitado enquanto o TextCDSP fecha ou instala uma versão nova: ignorado');
      return;
    }
    // A tela aparece JÁ, mas SEM tirar o foco do documento: o Espanso roda o gancho e só DEPOIS manda os Backspaces
    // que apagam o atalho, para o programa em foco (teste do usuário, 07/12/2026: com o foco tomado na hora, o atalho
    // ficava no documento). O foco vem com os campos, passada a ESPERA_PARA_O_ESPANSO_APAGAR_MS.
    // Com o painel já aberto, a origem não muda (se ele foi aberto por outro atalho a partir do ícone, volta ao ícone).
    const chegada = Date.now();
    if (destino === 'janela') {
      janelaPreenchimento.mostrarSemFoco();
    } else {
      if (destino !== 'painel') origemDoFormulario = destino;
      iconeFlutuante.esconder();
      painelRapido.mostrar({ focar: false });
    }
    // Não deu para montar os campos: a tela que apareceu só para isso some (o painel volta a ser o ícone).
    const desistir = () => {
      if (destino === 'janela') janelaPreenchimento.esconder();
      else if (origemDoFormulario !== null) concluirFormularioDoGancho();
    };

    const biblioteca = await carregarBiblioteca(caminhos, { aplicadoEm: aplicador.estadoAtual().aplicadoEm });
    const snippet = biblioteca.snippets.find((s) => s.origem === 'oficial' && codigoDoAtalho(s.arquivo, s.trigger) === codigo);
    if (!snippet) {
      log.aviso('Atalho com campos digitado, mas ele não está mais na Biblioteca (os oficiais mudaram?)');
      desistir();
      return;
    }
    const campos = await prepararCampos(caminhos, { id: snippet.id });
    if (!campos.ok) {
      log.aviso(`Atalho com campos digitado (${snippet.trigger}), mas não foi possível montar o formulário: ${campos.mensagem || ''}`);
      desistir();
      return;
    }
    log.info(`Atalho com campos digitado: ${campos.trigger} (formulário: ${destino})`);
    const falta = ESPERA_PARA_O_ESPANSO_APAGAR_MS - (Date.now() - chegada);
    if (falta > 0) await new Promise((resolver) => setTimeout(resolver, falta));
    if (destino === 'janela') janelaPreenchimento.abrir(campos);
    else painelRapido.abrirFormulario(campos);
  }

  // Marco 26 (W9): o ajudante que traz o painel ou a janela pequena para a frente com o foco, quando a pessoa digita
  // um atalho com campos em outro programa (o Windows recusa o foco a quem só o pede).
  const focador = criarFocador({ log });

  painelRapido = criarPainelRapido({
    caminhos,
    log,
    obterPerfil: () => perfil.ler().perfil,
    obterPosicaoIcone: () => configuracao.posicaoIcone,
    listar: () => carregarBiblioteca(caminhos, { aplicadoEm: aplicador.estadoAtual().aplicadoEm }),
    inserir: inserirDoPainel,
    copiar: copiarDoPainel,
    favoritar: favoritarDoPainel,
    obterFavoritosExpandidos: () => configuracao.favoritosExpandidos,
    definirFavoritosExpandidos: guardarFavoritosExpandidos,
    aoRecolher: () => {
      origemDoFormulario = null;
      iconeFlutuante.mostrar();
    },
    aoAbrirCompleto: () => {
      origemDoFormulario = null;
      janelaPrincipal.abrir();
    },
    // Atalho com campos: o formulário de preenchimento abre no próprio painel.
    campos: (pedido) => prepararCampos(caminhos, pedido),
    // Marco 26: o formulário aberto pelo gancho terminou (inserido, copiado ou cancelado).
    aoFecharFormulario: () => {
      if (origemDoFormulario !== null) concluirFormularioDoGancho();
    },
    focarJanela: (janela) => focador.focar(janela),
  });

  // Marco 26: a janela pequena "TextCDSP" (atalho com campos digitado com a janela completa à vista). O Inserir dela
  // usa um inseridor próprio, que a esconde durante a colagem; o texto é montado aqui, pelo id, como no painel.
  const inseridorDaJanelaPequena = criarInseridor({
    log,
    area: areaTransferencia,
    esconderJanela: () => janelaPreenchimento.esconderEAguardar(),
    aoFalhar: notificarFalhaAoInserir,
  });

  janelaPreenchimento = criarJanelaPreenchimento({
    caminhos,
    log,
    inserir: async (pedido) => {
      return uso.executarRegistrando({ caminhos, pedido, acao: 'inserir', log, aoMudar: () => janelaPrincipal?.notificarUso(),
        preparar: aoPreparar => prepararInsercao(caminhos, pedido, undefined, { lerAreaDeTransferencia: () => areaTransferencia.lerTexto(), aoPreparar }),
        executar: preparo => inseridorDaJanelaPequena.inserir({ texto: preparo.texto, html: preparo.html, ...(preparo.docsNativo ? {docsNativo:preparo.docsNativo} : {}), trigger: preparo.trigger }) });
    },
    copiar: copiarDoPainel,
    focarJanela: (janela) => focador.focar(janela),
  });

  // Marco 26: o canal por onde o gancho avisa que a pessoa digitou um atalho com campos (named pipe, sem rede).
  const canalPreenchimento = criarCanalPreenchimento({
    pipe: nomeDoPipe(caminhos.dados),
    log,
    aoCodigo: (codigo) => aoPedirPreenchimento(codigo).catch((erro) => log.erro('Falha ao abrir o formulário de um atalho digitado', erro)),
  });

  // Uma só janela, com menu lateral: Biblioteca e Configurações. Minimizada, vira o painel rápido ou o ícone flutuante.
  // Depois do Inserir da janela completa: ela volta, na seção em que estava, com o foco.
  function voltarParaJanelaCompleta() {
    const janela = janelaPrincipal.voltarDepoisDeInserir();
    if (!janela) return;
    focador.focar(janela).then(() => {
      if (janela.isDestroyed()) return;
      janela.focus();
      janela.webContents.focus();
    });
  }

  janelaPrincipal = criarJanelaPrincipal({
    perfil,
    caminhos,
    log,
    obterConfig: () => configuracao,
    salvarConfig: salvarConfiguracao,
    aplicador,
    obterAplicadoEm: () => aplicador.estadoAtual().aplicadoEm,
    // 07/12/2026: depois do Inserir, a janela completa volta COM o foco. Ela se minimiza durante a colagem (é o que
    // devolve o foco ao documento, W1) e só volta quando o Ctrl+V já foi mandado e a área de transferência restaurada.
    // Como o documento está em foco nessa hora, o ajudante de foco a traz para a frente (W9).
    inserirTexto: async (pedido) => {
      // Pedido ignorado (já havia outra inserção em andamento): a janela não volta no meio da outra colagem.
      if (inseridor.emAndamento()) return inseridor.inserir(pedido);
      voltarDepoisDeColar = true;
      const resultado = await inseridor.inserir(pedido);
      // A colagem falhou (o aviso de "texto copiado" já saiu): a janela volta mesmo assim, aqui.
      if (voltarDepoisDeColar) {
        voltarDepoisDeColar = false;
        if (!encerrando && !instalando) voltarParaJanelaCompleta();
      }
      return resultado;
    },
    versaoApp: app.getVersion(),
    analisarAtualizacao: () => atualizador.verificar(),
    instalarAtualizacao: () => pedirInstalacao().catch((erro) => log.erro('Falha ao instalar a nova versão', erro)),
    // A janela completa à vista: o ícone e o painel rápido somem.
    aoMostrar: () => {
      iconeFlutuante.esconder();
      painelRapido.esconder();
    },
    // Minimizada: o painel rápido aparece SEM tirar o foco do programa da pessoa (o Inserir da janela depende disso),
    // ou o ícone, se foi o botão "Minimizar para ícone".
    aoEsconder: (destino, { focar = false } = {}) => {
      if (destino === 'icone') {
        painelRapido.esconder();
        iconeFlutuante.mostrar();
      } else {
        iconeFlutuante.esconder();
        // Esc na janela completa (07/12/2026): o painel vem com o foco, para um segundo Esc levá-lo ao ícone.
        painelRapido.mostrar(focar ? { focar: true, forcarFoco: true } : { focar: false });
      }
    },
    aoFechar: () => iconeFlutuante.esconder(), // fechar (X) não deixa o ícone: o app segue na bandeja
  });

  iconeFlutuante = criarIconeFlutuante({
    caminhos,
    log,
    obterPosicaoSalva: () => configuracao.posicaoIcone,
    aoPosicionar: guardarPosicaoDoIcone,
    // Clique no ícone: o painel rápido, com o cursor na busca (Marco 20).
    aoAbrir: () => {
      iconeFlutuante.esconder();
      painelRapido.mostrar({ focar: true });
    },
    aoAbrirCompleto: () => janelaPrincipal.abrir(), // na seção em que a janela estava
  });

  // Alt+Espaço, de qualquer programa: o painel rápido com o cursor na busca, como o clique no ícone. Com o painel já
  // aberto, só devolve o cursor à busca (não o fecha: decisão 7 do Marco 20). Registrado depois de o motor gravar o
  // default.yml com `search_shortcut: off` (P16).
  const atalhoGlobal = criarAtalhoGlobal({
    log,
    aoApertar: () => {
      if (acaoDoAtalho({ encerrando, instalando }) !== 'mostrarPainel') return;
      iconeFlutuante.esconder();
      painelRapido.mostrar({ focar: true });
    },
  });

  // -----------------------------------------------------------------------
  // Motor
  // -----------------------------------------------------------------------

  process.on('uncaughtException', (erro) => log.erro('Erro não tratado', erro));
  process.on('unhandledRejection', (erro) => log.erro('Promessa rejeitada sem tratamento', erro));

  // O app vive na bandeja: fechar a janela principal não encerra o aplicativo.
  app.on('window-all-closed', () => {});
  // Abrir o TextCDSP de novo (menu Iniciar) com ele já rodando: mostra a janela principal.
  app.on('second-instance', () => {
    log.info('Outra execução do TextCDSP foi bloqueada (já há uma aberta); mostrando a janela principal');
    janelaPrincipal.abrir();
  });

  function definirEstado(novo) {
    estado = novo;
    if (bandeja) bandeja.atualizar(novo);
  }

  // Executa `acao` se nenhuma outra ação do motor estiver em andamento.
  async function exclusivo(acao) {
    if (ocupado || encerrando) return;
    ocupado = true;
    try {
      await acao();
    } catch (erro) {
      log.erro('Falha em uma ação do motor', erro);
      definirEstado('erro');
    } finally {
      ocupado = false;
    }
  }

  function avisarOutroEspanso() {
    // Sem await: o aviso não deve segurar o resto do programa.
    dialog
      .showMessageBox({
        type: 'warning',
        title: 'TextCDSP',
        message: 'Já existe um Espanso em execução neste computador.',
        detail:
          'O TextCDSP traz o próprio Espanso e os dois não podem funcionar ao mesmo tempo. ' +
          'Feche ou desinstale o Espanso que já estava instalado e depois escolha "Retomar" no menu do ícone do TextCDSP.',
        buttons: ['OK'],
      })
      .catch((erro) => log.erro('Falha ao mostrar o aviso de outro Espanso', erro));
  }

  // Detecta outro Espanso e, se estiver livre, inicia o nosso.
  async function tentarIniciar() {
    if (await motor.detectarOutroEspanso()) {
      bloqueadoPorOutroEspanso = true;
      definirEstado('erro');
      log.erro('Há outro Espanso em execução; o motor do TextCDSP não foi iniciado');
      avisarOutroEspanso();
      return;
    }
    bloqueadoPorOutroEspanso = false;
    tentouReiniciar = false;
    definirEstado((await motor.iniciar()) === 'ativo' ? 'ativo' : 'erro');
  }

  async function arrancar() {
    await motor.encerrarOrfaos(); // antes do preparar(): um motor órfão trava a cópia dos arquivos
    motor.preparar();
    // Se match\oficial\ estiver vazia, volta a última versão válida antes de o motor iniciar.
    if (await aplicador.restaurarDoCache()) log.info('Snippets oficiais restaurados a partir do cache');
    await tentarIniciar();
  }

  const alternar = () =>
    exclusivo(async () => {
      if (estado === 'ativo') {
        await motor.parar();
        definirEstado('pausado');
        log.info('Motor pausado pelo usuário');
      } else {
        log.info('Motor retomado pelo usuário');
        await tentarIniciar();
      }
    });

  async function abrir(caminho, descricao) {
    const erro = await shell.openPath(caminho);
    if (erro) {
      log.erro(`Não foi possível abrir ${descricao} (${caminho}): ${erro}`);
      dialog.showErrorBox('TextCDSP', `Não foi possível abrir ${descricao}.\n\n${caminho}`);
    }
  }

  // Versão do Espanso em uso (a da pasta engine\; se ainda não existir, a que acompanha o app).
  function versaoDoEspanso() {
    for (const arquivo of [caminhos.engineVersao, caminhos.origemVersao]) {
      try {
        const texto = fs.readFileSync(arquivo, 'utf8').trim();
        if (texto) return texto;
      } catch {
        // tenta o próximo
      }
    }
    return 'desconhecida';
  }

  async function mostrarSobre() {
    const escolha = await dialog.showMessageBox({
      type: 'info',
      title: 'Sobre o TextCDSP',
      message: `TextCDSP ${app.getVersion()}`,
      detail:
        `Motor de expansão: Espanso ${versaoDoEspanso()}, usado sem modificações (licença GPL-3).\n\n` +
        'O TextCDSP usa programas de terceiros. Os avisos de licença e o endereço do código-fonte do Espanso estão no arquivo de avisos.',
      buttons: ['Abrir avisos de licença', 'Fechar'],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    });
    if (escolha.response === 0) await abrir(caminhos.avisos, 'o arquivo de avisos de licença');
  }

  // Verifica o motor a cada 30 s. Se caiu, tenta reiniciar uma vez; se não voltar, fica em "erro".
  async function vigiar() {
    if (ocupado || encerrando || estado === 'pausado' || estado === 'iniciando' || bloqueadoPorOutroEspanso) return;
    await exclusivo(async () => {
      if ((await motor.status()) === 'ativo') {
        tentouReiniciar = false;
        if (estado !== 'ativo') definirEstado('ativo');
        return;
      }
      if (tentouReiniciar) {
        definirEstado('erro');
        return;
      }
      tentouReiniciar = true;
      log.aviso('O motor parou sozinho; tentando reiniciar uma vez');
      if ((await motor.iniciar()) === 'ativo') {
        tentouReiniciar = false;
        definirEstado('ativo');
      } else {
        log.erro('O motor não voltou depois de uma tentativa de reinício');
        definirEstado('erro');
      }
    });
  }

  // Ao fechar o app, para o motor antes de sair.
  app.on('before-quit', (evento) => {
    if (encerrando) return;
    encerrando = true;
    evento.preventDefault();
    if (vigia) clearInterval(vigia);
    if (agendaAtualizacao) clearInterval(agendaAtualizacao);
    if (novaTentativaAplicacao) clearInterval(novaTentativaAplicacao);
    if (primeiraVerificacao) clearTimeout(primeiraVerificacao);
    log.info('Encerrando o TextCDSP');
    atalhoGlobal.liberar();
    canalPreenchimento.parar();
    focador.parar();
    motor
      .parar()
      .catch((erro) => log.erro('Falha ao parar o motor na saída', erro))
      .finally(() => {
        if (iconeFlutuante) iconeFlutuante.destruir();
        if (painelRapido) painelRapido.destruir();
        if (janelaPreenchimento) janelaPreenchimento.destruir();
        if (bandeja) bandeja.destruir();
        app.quit();
      });
  });

  app.whenReady().then(async () => {
    try { await require('./pastas').recuperarTransacao(caminhos); }
    catch (erro) {
      log.erro('Falha ao recuperar uma operação de pastas interrompida', erro);
      dialog.showErrorBox('Recuperação da Biblioteca', 'Não foi possível concluir a recuperação da Biblioteca. A cópia de recuperação continua guardada. O motor não será iniciado. Consulte os logs do TextCDSP.');
      app.quit(); return;
    }
    log.info(`TextCDSP ${app.getVersion()} iniciando (${app.isPackaged ? 'instalado' : 'desenvolvimento'}); dados em ${caminhos.dados}`);
    aplicarInicioComWindows();

    bandeja = criarBandeja({
      icone: caminhos.icone,
      log,
      aoAlternar: alternar,
      aoAbrirBiblioteca: () => janelaPrincipal.abrir('biblioteca'),
      aoAbrirConfiguracoes: () => janelaPrincipal.abrir('configuracoes'),
      aoAbrirPessoais: () => abrir(caminhos.pessoalYml, 'o arquivo de atalhos pessoais'),
      aoAbrirLogs: () => abrir(caminhos.logs, 'a pasta de logs'),
      aoAbrirSobre: () => mostrarSobre().catch((erro) => log.erro('Falha ao mostrar o Sobre', erro)),
      aoInstalarVersao: () => pedirInstalacao().catch((erro) => log.erro('Falha ao instalar a nova versão', erro)),
      aoSair: () => app.quit(),
    });
    atualizador.limparInstaladorLocal(); // sobra de uma atualização anterior
    const jaDisponivel = atualizador.disponivel();
    if (jaDisponivel) bandeja.atualizarVersaoDisponivel(jaDisponivel.versao);

    // [PASTA-COMPARTILHADA-DESATIVADA] (27/11/2026) Na primeira execução, sem pasta configurada, as Configurações
    // abriam sozinhas para a pessoa escolher a pasta. Os snippets oficiais agora vêm embutidos no programa e a opção
    // de pasta saiu da interface, então não há o que configurar. Para reativar, descomente (e veja
    // src/renderer/principal/configuracoes.js e index.html):
    // if (!configuracao.fonteSnippets) janelaPrincipal.abrir('configuracoes');

    // Aberto pelo Windows ao ligar o computador: só o ícone flutuante (ou só a bandeja, se a pessoa desligou o ícone
    // flutuante nas Configurações). Aberto pela pessoa ou pelo instalador (primeira instalação e atualização): a
    // janela principal. Antes de o motor subir, para aparecer logo; a Biblioteca se completa quando os oficiais chegam.
    if (iniciadoPeloWindows(process.argv)) {
      log.info('Iniciado com o Windows: sem a janela principal');
      if (configuracao.minimizarParaIcone) iconeFlutuante.mostrar();
    } else {
      janelaPrincipal.abrir(); // Meu perfil, ou Biblioteca quando há um perfil lembrado.
    }

    // Marco 26: o canal do formulário abre antes do motor, para o primeiro atalho com campos já encontrar quem ouça.
    await canalPreenchimento.iniciar();
    // O painel e a janela pequena já ficam criados (escondidos e com a página carregada): o primeiro atalho com campos
    // não espera nenhuma janela nascer para pedir o foco.
    painelRapido.preparar();
    janelaPreenchimento.preparar();
    focador.iniciar();
    await exclusivo(arrancar);
    atalhoGlobal.registrar();
    vigia = setInterval(() => vigiar().catch((erro) => log.erro('Falha na verificação periódica', erro)), INTERVALO_VIGIA_MS);

    // Aplica os oficiais depois de o motor iniciar (não atrasa a partida); o motor recarrega sozinho.
    aplicarOficiaisEmSegundoPlano();
    novaTentativaAplicacao = setInterval(tentarDeNovoSeFalhou, INTERVALO_NOVA_TENTATIVA_APLICACAO_MS);

    // Versão nova: procura sozinho, duas vezes por dia.
    if (app.isPackaged) {
      primeiraVerificacao = setTimeout(verificarAtualizacaoEmSegundoPlano, ESPERA_PRIMEIRA_VERIFICACAO_MS);
      agendaAtualizacao = setInterval(verificarAtualizacaoEmSegundoPlano, INTERVALO_CONFERIR_VERIFICACAO_MS);
    } else {
      log.info('Procura automática de versão nova desligada em desenvolvimento (o botão Analisar continua valendo)');
    }
  });
}
