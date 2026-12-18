'use strict';

// Janela principal do TextCDSP: Biblioteca, Meu uso e Configurações. Substitui as duas
// janelas separadas. Uma única janela: se já existir, só vem para a frente, na seção pedida.
//
// Canais IPC (só da própria janela; nada além disso existe):
//   biblioteca:listar, biblioteca:copiar, biblioteca:inserir, pessoal:salvar, pessoal:excluir, pessoal:abrir-arquivo
//   biblioteca:campos              (os campos que o Inserir pergunta, Marco 21)
//   ordem:mover, ordem:restaurar   (a ordem manual da Biblioteca, só neste computador, Marco 22)
//   biblioteca:corrigir-simbolos   ("Corrigir" das aspas gravadas como "&ldquo;")
//   favoritos:alternar             (favoritar e desfavoritar, Marco 19)
//   oficial:ler, oficial:salvar, oficial:remover, oficial:restaurar, oficial:ajustes   (ajustes locais, Marco 17)
//   config:ler, config:salvar, fonte:escolher, fonte:testar
//   atualizacao:analisar, atualizacao:instalar
//   janela:minimizar-para-icone, janela:minimizar-para-painel   (da página para o processo principal)
//   janela:secao                  (do processo principal para a página: abre numa seção)
//   janela:preencher              (do processo principal para a página: abre o formulário de um atalho, Marco 21)
//   biblioteca:mudou              (do processo principal para a página: a lista precisa ser relida)
//   uso:listar, uso:resumo, uso:limpar; uso:mudou (aviso para a página)
// Não carrega conteúdo remoto, não navega, não abre outras janelas e nega qualquer permissão.

const { BrowserWindow, ipcMain, shell, dialog } = require('electron');
const areaTransferencia = require('./areaTransferencia');
const { carregarBiblioteca, lerDetalhes, prepararCopia, prepararInsercao, prepararCampos, moverNaOrdem, restaurarOrdem, salvarPessoal, excluirPessoal, corrigirSimbolosPessoais, alternarFavorito } = require('./biblioteca');
const { lerOficial, salvarOficial, removerOficial, restaurarOficial, listarAjustes, corrigirSimbolosAjustes } = require('./oficiais');
const pastas = require('./pastas');
const uso = require('./meuUso');
const { criarPerfil } = require('./perfil');
const { montarListas } = require('../shared/meuUso');
const { podeInserir } = require('../shared/inserir');
const { limparFavoritos } = require('./biblioteca');

const LIMITE_PROBLEMAS = 200;
const SECOES = Object.freeze(['biblioteca', 'meu-uso', 'perfil', 'configuracoes']);

/**
 * @param {object} p
 * @param {object} p.caminhos
 * @param {object} p.log
 * @param {() => object} p.obterConfig                 configuração atual (usa `minimizarParaIcone`)
 * @param {(entrada: object) => Promise<object>} p.salvarConfig
 * @param {object} p.aplicador
 * @param {() => string|null} p.obterAplicadoEm
 * @param {(pedido: {texto: string, trigger: string, html?: string|null}) => Promise<object>} p.inserirTexto  o Inserir (src/main/inserir.js)
 * @param {string} [p.versaoApp]  versão instalada (app.getVersion()), mostrada em Configurações → Atualizações
 * @param {() => Promise<object>} [p.analisarAtualizacao]  consulta se há versão nova (o botão Analisar)
 * @param {() => Promise<void>} [p.instalarAtualizacao]    confirma e instala a versão nova (o botão Instalar)
 * @param {() => void} [p.aoMostrar]           a janela apareceu (o ícone flutuante deve sumir)
 * @param {(destino: "painel"|"icone", opcoes?: {focar?: boolean}) => void} [p.aoEsconder]  a janela foi escondida ao
 *   minimizar: o painel rápido ou o ícone deve aparecer (`focar`: o painel vem com o foco; só no Esc)
 * @param {() => void} [p.aoFechar]             a janela foi fechada (X)
 */
function criarJanelaPrincipal({ caminhos, log, perfil = criarPerfil({ arquivo: caminhos.perfil, log }), obterConfig, salvarConfig, aplicador, obterAplicadoEm, inserirTexto = async () => ({ ok: false }), versaoApp = '', analisarAtualizacao = async () => ({ situacao: 'erro', mensagem: 'Indisponível.' }), instalarAtualizacao = async () => {}, aoMostrar = () => {}, aoEsconder = () => {}, aoFechar = () => {} }) {
  let janela = null;
  let paginaPronta = false;
  // Só define o destino da primeira abertura. Reabrir a janela na mesma sessão
  // preserva a navegação; pedidos explícitos (Configurações, formulário...) prevalecem.
  let ultimaSecao = perfil.ler().perfil.lembrar ? 'biblioteca' : 'perfil';

  const existe = () => janela && !janela.isDestroyed();

  // Só aceita chamadas vindas da nossa janela.
  const somenteDaJanela = (tratador) => async (evento, ...argumentos) => {
    if (!existe() || evento.sender !== janela.webContents) {
      throw new Error('Chamada recusada: origem não autorizada.');
    }
    return tratador(...argumentos);
  };

  // Avisa a página (se estiver aberta) de que a lista da Biblioteca precisa ser relida.
  function notificarMudanca() {
    if (existe()) janela.webContents.send('biblioteca:mudou');
  }
  function notificarUso() { if (existe()) janela.webContents.send('uso:mudou'); }

  ipcMain.handle('perfil:ler', somenteDaJanela(() => perfil.ler()));
  ipcMain.handle('perfil:salvar', somenteDaJanela(entrada => {
    const r = perfil.salvar(entrada);
    if (r.ok) notificarMudanca();
    return r;
  }));

  ipcMain.handle('uso:resumo', somenteDaJanela(() => uso.resumo(caminhos)));
  ipcMain.handle('uso:limpar', somenteDaJanela(async pedido => {
    const r = await uso.limpar(caminhos, pedido); if (r.ok) notificarUso(); return r;
  }));
  ipcMain.handle('uso:listar', somenteDaJanela(async () => {
    const lido = uso.ler(caminhos), biblioteca = await carregarBiblioteca(caminhos);
    const listas = montarListas(lido.dados, biblioteca.snippets);
    const enxugar = ({ snippet: s, ...registro }) => ({ ...registro, id: s.id, trigger: s.trigger, label: s.label,
      categoria: s.categoria, origem: s.origem, podeInserir: podeInserir(s), precisaPreencher: s.precisaPreencher });
    return { recentes: listas.recentes.map(enxugar), maisUtilizados: listas.maisUtilizados.map(enxugar), erro: lido.erro };
  }));

  // ---- Biblioteca ----

  ipcMain.handle('biblioteca:listar', somenteDaJanela(async () => ({ ...await carregarBiblioteca(caminhos, { aplicadoEm: obterAplicadoEm() }), perfil: perfil.ler().perfil })));

  ipcMain.handle('biblioteca:detalhes', somenteDaJanela(pedido => lerDetalhes(caminhos, pedido)));

  // A área de transferência é lida (para {{clipboard}}) antes de o texto novo ir para ela.
  const lerAreaDeTransferencia = () => areaTransferencia.lerTexto();

  ipcMain.handle('biblioteca:copiar', somenteDaJanela(async (pedido) => {
    return uso.executarRegistrando({ caminhos, pedido, acao: 'copiar', aoMudar: notificarUso, log,
      preparar: aoPreparar => prepararCopia(caminhos, pedido, undefined, { lerAreaDeTransferencia, aoPreparar }),
      executar: async preparo => {
        // Mantém exatamente os mesmos formatos de clipboard do preparo original.
        if (preparo.html) await areaTransferencia.escreverFormatado({ texto: preparo.texto, html: preparo.html, ...(preparo.docsNativo ? {docsNativo:preparo.docsNativo} : {}) });
        else await areaTransferencia.escreverTexto(preparo.texto);
        return { ok: true, comFormatacao: Boolean(preparo.html) };
      } });
  }));

  // Aguarda a inserção real: Meu uso só registra depois de ela terminar com sucesso.
  ipcMain.handle('biblioteca:inserir', somenteDaJanela(async (pedido) => {
    return uso.executarRegistrando({ caminhos, pedido, acao: 'inserir', aoMudar: notificarUso, log,
      preparar: aoPreparar => prepararInsercao(caminhos, pedido, undefined, { lerAreaDeTransferencia, aoPreparar }),
      executar: preparo => inserirTexto({ texto: preparo.texto, html: preparo.html, ...(preparo.docsNativo ? {docsNativo:preparo.docsNativo} : {}), trigger: preparo.trigger }) });
  }));

  // Os campos do formulário de preenchimento (Marco 21). As respostas voltam em biblioteca:inserir e biblioteca:copiar.
  ipcMain.handle('biblioteca:campos', somenteDaJanela((pedido) => prepararCampos(caminhos, pedido)));

  // Ordem manual (Marco 22): a pasta e os filhos na ordem nova; o processo principal confere que são os de agora.
  ipcMain.handle('ordem:mover', somenteDaJanela(async (pedido) => {
    const resposta = await moverNaOrdem(caminhos, pedido);
    if (resposta.ok) notificarMudanca();
    return resposta;
  }));

  ipcMain.handle('ordem:restaurar', somenteDaJanela(async () => {
    const resposta = await restaurarOrdem(caminhos);
    if (resposta.ok) {
      log.info('Ordem da Biblioteca de volta à alfabética');
      notificarMudanca();
    }
    return resposta;
  }));

  ipcMain.handle('pessoal:salvar', somenteDaJanela(async (entrada) => {
    const resposta = await salvarPessoal(caminhos, entrada);
    if (resposta.ok) {
      log.info(`Atalho pessoal salvo: ${resposta.trigger}`);
      notificarMudanca();
    }
    return resposta;
  }));

  ipcMain.handle('pessoal:excluir', somenteDaJanela(async (pedido) => {
    const resposta = await excluirPessoal(caminhos, pedido);
    if (resposta.ok) {
      log.info(`Atalho pessoal excluído: ${resposta.trigger}`);
      notificarMudanca();
    }
    return resposta;
  }));

  // ---- Ajustes locais nos snippets oficiais (Marco 17): só neste computador ----
  // O snippet é achado pelo id, nunca por um caminho vindo da página. Depois de cada alteração, o aplicador refaz
  // match\oficial\ com os ajustes (sem consultar a fonte) e a página relê a lista.
  const reaplicar = () => aplicador.reaplicarAjustes();
  const depsPastas = { reaplicar, executar: tarefa => aplicador.alterarBiblioteca(tarefa) };
  ipcMain.handle('pastas:preparar-remocao', somenteDaJanela(pedido => pastas.prepararRemocao(caminhos, pedido)));
  ipcMain.handle('pastas:listar-removidas', somenteDaJanela(() => pastas.listarPastasRemovidas(caminhos)));
  ipcMain.handle('pastas:remover', somenteDaJanela(async pedido => {
    const r = await pastas.removerPasta(caminhos, pedido, depsPastas);
    if (r.ok) notificarMudanca();
    return r;
  }));
  ipcMain.handle('pastas:restaurar', somenteDaJanela(async pedido => {
    const r = await pastas.restaurarPasta(caminhos, pedido, depsPastas);
    if (r.ok) notificarMudanca();
    return r;
  }));
  ipcMain.handle('pastas:restaurar-todas', somenteDaJanela(async () => {
    const r = await pastas.restaurarTodasPastas(caminhos, depsPastas);
    if (r.ok) notificarMudanca();
    return r;
  }));

  ipcMain.handle('oficial:ler', somenteDaJanela((pedido) => lerOficial(caminhos, pedido)));

  ipcMain.handle('oficial:salvar', somenteDaJanela(async (entrada) => {
    const resposta = await salvarOficial(caminhos, entrada, { reaplicar });
    if (resposta.ok && !resposta.semMudanca) {
      log.info(`Snippet oficial editado só neste computador: ${resposta.trigger}`);
      notificarMudanca();
    } else if (resposta.ok) {
      notificarMudanca();
    }
    return resposta;
  }));

  ipcMain.handle('oficial:remover', somenteDaJanela(async (pedido) => {
    const resposta = await removerOficial(caminhos, pedido, { reaplicar });
    if (resposta.ok) {
      log.info(`Snippet oficial removido só deste computador: ${resposta.trigger}`);
      notificarMudanca();
    }
    return resposta;
  }));

  ipcMain.handle('oficial:restaurar', somenteDaJanela(async (pedido) => {
    const resposta = await restaurarOficial(caminhos, pedido, depsPastas);
    if (resposta.ok) {
      log.info(`Ajustes locais restaurados ao oficial: ${resposta.restaurados}`);
      notificarMudanca();
    }
    return resposta;
  }));

  ipcMain.handle('oficial:ajustes', somenteDaJanela(() => listarAjustes(caminhos)));

  // Favoritos (Marco 19): o snippet é achado pelo id; nada muda nos arquivos do Espanso.
  ipcMain.handle('favoritos:alternar', somenteDaJanela(async (pedido) => {
    const resposta = await alternarFavorito(caminhos, pedido);
    if (resposta.ok) {
      log.info(`${resposta.favorito ? 'Favoritado' : 'Tirado dos favoritos'}: ${resposta.trigger}`);
      notificarMudanca();
    }
    return resposta;
  }));
  ipcMain.handle('favoritos:limpar', somenteDaJanela(async () => {
    const r = await limparFavoritos(caminhos);
    if (r.ok) notificarMudanca();
    return r;
  }));

  // "Corrigir" da Biblioteca: aspas e símbolos gravados como "&ldquo;" nos atalhos pessoais e nas edições dos oficiais.
  // Só roda com o clique da pessoa (o programa nunca altera o pessoal.yml sozinho).
  ipcMain.handle('biblioteca:corrigir-simbolos', somenteDaJanela(async () => {
    const pessoais = await corrigirSimbolosPessoais(caminhos);
    const ajustes = await corrigirSimbolosAjustes(caminhos, { reaplicar });
    const corrigidos = (pessoais.ok ? pessoais.corrigidos : 0) + (ajustes.ok ? ajustes.corrigidos : 0);
    log.info(`Aspas e símbolos corrigidos em ${corrigidos} atalho(s)`);
    if (corrigidos > 0) notificarMudanca();
    const falha = [pessoais, ajustes].find((r) => !r.ok);
    return falha ? { ok: false, corrigidos, mensagem: falha.mensagem } : { ok: true, corrigidos };
  }));

  ipcMain.handle('pessoal:abrir-arquivo', somenteDaJanela(async () => {
    const erro = await shell.openPath(caminhos.pessoalYml);
    if (erro) log.erro(`Não foi possível abrir o arquivo de atalhos pessoais: ${erro}`);
    return { ok: !erro, mensagem: erro ? 'Não foi possível abrir o arquivo no editor padrão.' : '' };
  }));

  // ---- Configurações ----

  ipcMain.handle('config:ler', somenteDaJanela(() => ({ ...obterConfig(), versaoApp })));

  ipcMain.handle('config:salvar', somenteDaJanela(async (entrada) => {
    const resposta = await salvarConfig(entrada);
    return resposta.ok ? { ok: true, config: resposta.config } : resposta;
  }));

  ipcMain.handle('fonte:escolher', somenteDaJanela(async () => {
    const escolha = await dialog.showOpenDialog(janela, { title: 'Escolher a pasta de snippets', properties: ['openDirectory'] });
    return escolha.canceled || escolha.filePaths.length === 0 ? null : escolha.filePaths[0];
  }));

  ipcMain.handle('fonte:testar', somenteDaJanela(async (pasta) => {
    const resultado = await aplicador.testar(typeof pasta === 'string' ? pasta : '');
    return { ...resultado, erros: resultado.erros.slice(0, LIMITE_PROBLEMAS), avisos: resultado.avisos.slice(0, LIMITE_PROBLEMAS) };
  }));

  // ---- Atualizações (Marco 13): só por clique da pessoa ----

  ipcMain.handle('atualizacao:analisar', somenteDaJanela(() => analisarAtualizacao()));

  ipcMain.handle('atualizacao:instalar', somenteDaJanela(async () => {
    await instalarAtualizacao();
  }));

  // ---- Janela ----

  // Minimizar (botão da barra de título, botões do menu lateral, Esc ou o Inserir). A janela é SEMPRE minimizada de
  // verdade primeiro: assim o Windows devolve o foco à janela em que a pessoa estava. O hide() sozinho não devolve
  // (o foco fica na janela escondida por cerca de 4 s; docs/WINDOWS-NOTAS.md, W1). Depois de minimizada, ela é
  // escondida e aparece o PAINEL RÁPIDO (Marco 20) ou o ícone flutuante (tratador do evento "minimize", mais abaixo):
  //   - os botões "Minimizar para o painel" e "Minimizar para ícone" pedem o destino e valem sempre;
  //   - o minimizar da barra de título, o Esc e o Inserir vão para o painel, se "minimizarParaIcone" estiver ligado;
  //     desligado, a janela fica minimizada na barra de tarefas, como antes.
  let destinoPedido = null; // "painel" | "icone" quando um botão pediu; null = o padrão

  function minimizar(destino = null) {
    destinoPedido = destino === 'painel' || destino === 'icone' ? destino : null;
    if (existe()) janela.minimize();
  }

  // Depois que a janela minimiza, o Windows leva um instante para ativar a janela anterior; esconder logo antes disso
  // não atrapalha (a janela minimizada não tem o foco), mas esperar um pouco evita disputa com a troca de ativação.
  const ESPERA_ANTES_DE_ESCONDER_MS = 40;

  // O esmaecer do Inserir (07/12/2026): a janela some e volta suave, sem as animações de minimizar e restaurar.
  const DURACAO_ESMAECER_MS = 100;
  const PASSOS_ESMAECER = 5;

  /** Muda a opacidade de `de` para `para` em PASSOS_ESMAECER passos. Sempre termina em `para`. */
  function esmaecer(alvo, de, para, duracaoMs) {
    return new Promise((resolver) => {
      let passo = 0;
      const proximo = () => {
        if (alvo.isDestroyed()) {
          resolver();
          return;
        }
        passo += 1;
        const fim = passo >= PASSOS_ESMAECER;
        alvo.setOpacity(fim ? para : de + ((para - de) * passo) / PASSOS_ESMAECER);
        if (fim) resolver();
        else setTimeout(proximo, duracaoMs / PASSOS_ESMAECER);
      };
      setTimeout(proximo, duracaoMs / PASSOS_ESMAECER);
    });
  }

  function esconderDepoisDeMinimizar() {
    const destino = destinoPedido;
    destinoPedido = null;
    if (!destino && !obterConfig().minimizarParaIcone) return;
    setTimeout(() => {
      if (!existe() || !janela.isMinimized()) return;
      janela.hide();
      // "nenhum" (o Inserir, 07/12/2026): a janela só sai da frente durante a colagem e volta em seguida; nem o painel
      // rápido nem o ícone aparecem nesse meio-tempo.
      if (destino !== 'nenhum') aoEsconder(destino || 'painel');
    }, ESPERA_ANTES_DE_ESCONDER_MS);
  }

  /**
   * Minimiza (e, com a opção ligada, esconde) e só devolve depois de o Windows ter tido tempo de passar o foco para a
   * janela anterior. Quem vai mandar teclas para outro programa (o Inserir) espera por isto. Tempo máximo: 1 s.
   */
  function minimizarEAguardar() {
    return new Promise((resolver) => {
      if (!existe() || janela.isMinimized() || !janela.isVisible()) {
        resolver();
        return;
      }
      const propria = janela;
      const limite = setTimeout(resolver, 1000);
      // O Inserir: a janela volta depois da colagem (index.js), então nada aparece no lugar dela.
      destinoPedido = 'nenhum';
      propria.once('minimize', () => {
        // O tratador permanente (que esconde a janela) já agendou o esconder; espera um pouco mais que ele.
        setTimeout(() => {
          clearTimeout(limite);
          resolver();
        }, ESPERA_ANTES_DE_ESCONDER_MS + 20);
      });
      // 07/12/2026: esmaece antes e minimiza já invisível, sem a animação de "encolher" do Windows.
      esmaecer(propria, 1, 0, DURACAO_ESMAECER_MS).then(() => {
        if (!propria.isDestroyed()) propria.minimize();
      });
    });
  }

  /**
   * Depois do Inserir (07/12/2026): a janela volta na seção em que estava, invisível durante o restaurar (sem a animação
   * de "crescer" do Windows) e esmaecendo de volta. Devolve a janela, para quem chamou garantir o foco.
   */
  function voltarDepoisDeInserir() {
    if (!existe()) return null;
    const propria = janela;
    propria.setOpacity(0);
    if (propria.isMinimized()) propria.restore();
    propria.show();
    propria.focus();
    esmaecer(propria, 0, 1, DURACAO_ESMAECER_MS);
    return propria;
  }

  ipcMain.handle('janela:minimizar-para-icone', somenteDaJanela(() => {
    minimizar('icone');
    return { ok: true };
  }));

  // Marco 20: o botão "Minimizar para o painel" e o Esc da janela.
  // 07/12/2026: o Esc pede `focar`: o painel aparece COM o foco (um segundo Esc o leva ao ícone) e a janela só é
  // escondida, sem minimizar (minimizar devolveria o foco ao programa anterior). O painel aparece antes de a janela
  // sumir, enquanto o TextCDSP ainda está na frente, para o Windows deixar o foco passar. O botão segue sem foco.
  ipcMain.handle('janela:minimizar-para-painel', somenteDaJanela((pedido) => {
    if (pedido && pedido.focar === true) trocarPeloPainelComFoco();
    else minimizar('painel');
    return { ok: true };
  }));

  function trocarPeloPainelComFoco() {
    if (!existe()) return;
    aoEsconder('painel', { focar: true });
    janela.hide();
  }

  // Pede à página que abra numa seção. Valores desconhecidos são ignorados.
  // Marco 21: abre a janela no formulário de preenchimento de um atalho (o Inserir do painel rápido, para atalhos com
  // campos). Numa janela nova, o pedido sai quando a página termina de carregar.
  let preencherAoCarregar = null;
  function abrirParaPreencher(id) {
    if (typeof id !== 'string') return;
    abrir('biblioteca');
    if (existe() && paginaPronta) janela.webContents.send('janela:preencher', id);
    else preencherAoCarregar = id;
  }

  function pedirSecao(secao) {
    if (!SECOES.includes(secao)) return;
    ultimaSecao = secao;
    if (existe() && paginaPronta) janela.webContents.send('janela:secao', secao);
  }

  /**
   * Abre a janela, ou traz a que já existe para a frente (nunca há duas). `secao` = "biblioteca" ou
   * "configuracoes"; sem ela, a janela fica na seção em que já estava (ou na última pedida, se for nova).
   */
  function abrir(secao) {
    if (existe()) {
      janela.setOpacity(1); // nunca fica invisível por um esmaecer do Inserir interrompido
      if (janela.isMinimized()) janela.restore();
      janela.show(); // o evento "show" esconde o ícone flutuante
      janela.focus();
      pedirSecao(secao);
      return janela;
    }

    if (SECOES.includes(secao)) ultimaSecao = secao;
    paginaPronta = false;
    janela = new BrowserWindow({
      width: 1100,
      height: 720,
      minWidth: 860,
      minHeight: 560,
      show: false,
      title: 'TextCDSP',
      icon: caminhos.icone,
      autoHideMenuBar: true,
      webPreferences: {
        preload: caminhos.preloadPrincipal,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    const propria = janela;
    propria.removeMenu();

    // Nada de conteúdo remoto: bloqueia navegação, novas janelas e pedidos de permissão.
    propria.webContents.on('will-navigate', (evento) => evento.preventDefault());
    propria.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    propria.webContents.session.setPermissionRequestHandler((_conteudo, _permissao, responder) => responder(false));

    propria.webContents.once('did-finish-load', () => {
      paginaPronta = true;
      if (!propria.isDestroyed()) propria.webContents.send('janela:secao', ultimaSecao);
      if (preencherAoCarregar && !propria.isDestroyed()) propria.webContents.send('janela:preencher', preencherAoCarregar);
      preencherAoCarregar = null;
    });
    propria.once('ready-to-show', () => !propria.isDestroyed() && propria.show());
    propria.on('show', () => aoMostrar());
    // Qualquer minimização (barra de título, botões, Esc, Inserir): a janela minimiza de verdade, o foco volta para a
    // janela anterior e ela é escondida em seguida, dando lugar ao painel rápido ou ao ícone (minimizar, acima).
    propria.on('minimize', () => esconderDepoisDeMinimizar());
    propria.on('closed', () => {
      if (janela === propria) {
        janela = null;
        paginaPronta = false;
      }
      aoFechar();
    });
    propria.loadFile(caminhos.paginaPrincipal).catch((erro) => log.erro('Não foi possível abrir a janela principal', erro));
    return propria;
  }

  return { abrir, abrirParaPreencher, minimizar, minimizarEAguardar, voltarDepoisDeInserir, notificarMudanca, notificarUso, obterJanela: () => (existe() ? janela : null), SECOES };
}

module.exports = { criarJanelaPrincipal, SECOES };
