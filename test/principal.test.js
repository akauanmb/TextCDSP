'use strict';

// Estrutura da janela principal e do ícone flutuante (Marco 11): arquivos, ids da página, canais IPC e as regras
// de segurança do Electron. São verificações estáticas, sem abrir o Electron.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { criarCaminhos } = require('../src/main/caminhos');

const raiz = path.resolve(__dirname, '..');
const ler = (...partes) => fs.readFileSync(path.join(raiz, ...partes), 'utf8');
const caminhos = criarCaminhos({ empacotado: false, appPath: raiz, userData: path.join(raiz, 'dados-falsos') });
const renderer = (...partes) => path.join(raiz, 'src', 'renderer', ...partes);

// Só o código ATIVO: o que está comentado (como a opção de pasta compartilhada, desativada em 27/11/2026) não conta.
const semComentariosJs = (texto) => texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const semComentariosHtml = (texto) => texto.replace(/<!--[\s\S]*?-->/g, '');
const htmlPrincipalCru = ler('src', 'renderer', 'principal', 'index.html');
const htmlPrincipal = semComentariosHtml(htmlPrincipalCru);
const scriptsDaPagina = ['comum.js', 'editor.js', 'perfil.js', 'biblioteca.js', 'meuUso.js', 'configuracoes.js', 'principal.js'];

// ---------------------------------------------------------------------------
// Arquivos
// ---------------------------------------------------------------------------

test('caminhos: a janela principal e o ícone flutuante existem; as janelas antigas foram removidas', () => {
  for (const caminho of [caminhos.paginaPrincipal, caminhos.preloadPrincipal, caminhos.paginaIcone, caminhos.preloadIcone]) {
    assert.ok(fs.existsSync(caminho), caminho);
  }
  assert.ok(fs.existsSync(path.join(raiz, 'assets', 'icon128.png')));
  for (const antigo of ['paginaBiblioteca', 'preloadBiblioteca', 'paginaConfiguracoes', 'preloadConfiguracoes']) {
    assert.equal(antigo in caminhos, false, antigo);
  }
  for (const removido of [
    ['src', 'main', 'janelaBiblioteca.js'],
    ['src', 'main', 'janelaConfiguracoes.js'],
    ['src', 'preload', 'biblioteca.js'],
    ['src', 'preload', 'configuracoes.js'],
    ['src', 'renderer', 'biblioteca'],
    ['src', 'renderer', 'configuracoes'],
  ]) {
    assert.equal(fs.existsSync(path.join(raiz, ...removido)), false, removido.join('/'));
  }
});

test('a página principal carrega só arquivos que existem, na ordem certa (comum antes das seções)', () => {
  const caminhosDosScripts = [...htmlPrincipal.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  for (const origem of [...caminhosDosScripts, ...[...htmlPrincipal.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1])]) {
    assert.ok(fs.existsSync(renderer('principal', origem)), origem);
  }
  const ordem = caminhosDosScripts.map((s) => path.basename(s));
  assert.deepEqual(ordem, ['cargaCompartilhada.js', 'listaVirtual.js', 'listaVirtual.js', 'busca.js', 'classificacaoConteudo.js', 'filtrosBiblioteca.js', 'perfil.js', 'arvore.js', 'inserir.js', 'formatacao.js', 'editorModelo.js', 'comum.js', 'filtrosBiblioteca.js', ...scriptsDaPagina.slice(1)]);
});

test('a página do ícone carrega só arquivos que existem', () => {
  const html = ler('src', 'renderer', 'icone', 'index.html');
  for (const origem of [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1])) {
    assert.ok(fs.existsSync(renderer('icone', origem)), origem);
  }
});

// ---------------------------------------------------------------------------
// ids da página principal
// ---------------------------------------------------------------------------

const idsDoHtml = [...htmlPrincipal.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const idsCriadosPelosScripts = (nome) => [...semComentariosJs(ler('src', 'renderer', 'principal', nome)).matchAll(/\bid: '([^']+)'/g)].map((m) => m[1]);

test('ids do HTML: sem repetição', () => {
  assert.deepEqual(idsDoHtml.filter((id, i) => idsDoHtml.indexOf(id) !== i), []);
});

test('ids: nenhum id criado por script repete um id do HTML (as duas seções vivem na mesma página)', () => {
  const criados = scriptsDaPagina.flatMap(idsCriadosPelosScripts);
  assert.deepEqual(criados.filter((id) => idsDoHtml.includes(id)), []);
  // E dois scripts diferentes não criam o mesmo id.
  const repetidos = criados.filter((id, i) => criados.indexOf(id) !== i);
  assert.deepEqual([...new Set(repetidos)].filter((id) => scriptsDaPagina.filter((n) => idsCriadosPelosScripts(n).includes(id)).length > 1), []);
});

test('ids: tudo que os scripts buscam com $("id") existe no HTML ou é criado por algum script', () => {
  const criados = scriptsDaPagina.flatMap(idsCriadosPelosScripts);
  for (const nome of scriptsDaPagina) {
    const codigo = semComentariosJs(ler('src', 'renderer', 'principal', nome));
    for (const [, id] of codigo.matchAll(/\$\('([^']+)'\)/g)) {
      assert.ok(idsDoHtml.includes(id) || criados.includes(id), `${nome}: $('${id}')`);
    }
  }
});

test('ids: as duas seções, o menu e o botão de minimizar estão no HTML', () => {
  for (const id of ['secao-biblioteca', 'secao-configuracoes', 'menu-biblioteca', 'menu-configuracoes', 'minimizar', 'config-salvar', 'config-mensagem', 'minimizar-icone']) {
    assert.ok(idsDoHtml.includes(id), id);
  }
  // Sobras da antiga sincronização periódica (hoje "aplicação dos oficiais"): os oficiais vêm no instalador, então não há intervalo, "Sincronizar agora" nem
  // o texto de sincronização no rodapé do menu.
  for (const id of ['status-sync', 'intervalo', 'sincronizar', 'ultima-verificacao']) assert.ok(!idsDoHtml.includes(id), id);
  // A seção Configurações começa escondida; a Biblioteca, à vista.
  assert.match(htmlPrincipal, /id="secao-configuracoes" class="secao" hidden/);
  assert.doesNotMatch(htmlPrincipal, /id="secao-biblioteca"[^>]*hidden/);
});

// ---------------------------------------------------------------------------
// Canais IPC: só os que o marco define
// ---------------------------------------------------------------------------

const canaisDe = (codigo, padrao) => [...codigo.matchAll(padrao)].map((m) => m[1]).sort();

test('janelaPrincipal.js: só os canais da Biblioteca, das Configurações e da janela', () => {
  const codigo = ler('src', 'main', 'janelaPrincipal.js');
  assert.deepEqual(canaisDe(codigo, /ipcMain\.handle\('([^']+)'/g), [
    'atualizacao:analisar', 'atualizacao:instalar',
    'biblioteca:campos', 'biblioteca:copiar', 'biblioteca:corrigir-simbolos', 'biblioteca:detalhes', 'biblioteca:inserir', 'biblioteca:listar', 'config:ler', 'config:salvar', 'favoritos:alternar', 'favoritos:limpar', 'fonte:escolher', 'fonte:testar',
    'janela:minimizar-para-icone', 'janela:minimizar-para-painel', 'oficial:ajustes', 'oficial:ler', 'oficial:remover', 'oficial:restaurar', 'oficial:salvar', 'ordem:mover', 'ordem:restaurar',
    'pastas:listar-removidas', 'pastas:preparar-remocao', 'pastas:remover', 'pastas:restaurar', 'pastas:restaurar-todas',
    'perfil:ler', 'perfil:salvar',
    'pessoal:abrir-arquivo', 'pessoal:excluir', 'pessoal:salvar',
    'uso:limpar', 'uso:listar', 'uso:resumo',
  ]);
  assert.equal(canaisDe(codigo, /ipcMain\.on\('([^']+)'/g).length, 0);
  // Os avisos do processo principal para a página.
  assert.deepEqual(canaisDe(codigo, /webContents\.send\('([^']+)'/g), ['biblioteca:mudou', 'janela:preencher', 'janela:preencher', 'janela:secao', 'janela:secao', 'uso:mudou']);
});

test('preload da janela principal: um canal por função, e os mesmos do processo principal', () => {
  const codigo = ler('src', 'preload', 'principal.js');
  assert.deepEqual(canaisDe(codigo, /invoke\('([^']+)'/g), canaisDe(ler('src', 'main', 'janelaPrincipal.js'), /ipcMain\.handle\('([^']+)'/g));
  assert.deepEqual(canaisDe(codigo, /ipcRenderer\.on\('([^']+)'/g), ['biblioteca:mudou', 'janela:preencher', 'janela:secao', 'uso:mudou']);
});

test('ícone flutuante: só icone:mover, icone:abrir e icone:menu, no processo principal e no preload', () => {
  const principal = ler('src', 'main', 'iconeFlutuante.js');
  const preload = ler('src', 'preload', 'icone.js');
  assert.deepEqual(canaisDe(principal, /ipcMain\.on\('([^']+)'/g), ['icone:abrir', 'icone:menu', 'icone:mover']);
  assert.equal(canaisDe(principal, /ipcMain\.handle\('([^']+)'/g).length, 0);
  assert.deepEqual(canaisDe(preload, /\.send\('([^']+)'/g), ['icone:abrir', 'icone:menu', 'icone:mover']);
  // Cada tratador confere que a mensagem veio da janela do ícone.
  assert.equal((principal.match(/doIcone\(evento\)/g) || []).length, 3);
});

test('o Inserir: canal só da janela principal; o texto sai do processo principal, nunca da página', () => {
  const codigo = ler('src', 'main', 'janelaPrincipal.js');
  assert.match(codigo, /ipcMain\.handle\('biblioteca:inserir', somenteDaJanela\(/);
  // O tratador usa o id para montar o texto (prepararInsercao) e só passa adiante o que ela devolveu.
  const trecho = codigo.slice(codigo.indexOf("'biblioteca:inserir'"), codigo.indexOf("'pessoal:salvar'"));
  assert.match(trecho, /prepararInsercao\(caminhos, pedido, undefined, \{ lerAreaDeTransferencia, aoPreparar \}\)/);
  assert.match(trecho, /inserirTexto\(\{ texto: preparo\.texto, html: preparo\.html, .*trigger: preparo\.trigger \}\)/);
  assert.match(trecho, /docsNativo:preparo\.docsNativo/);
  assert.doesNotMatch(trecho, /pedido\.docsNativo/);
  assert.doesNotMatch(trecho, /pedido\.texto/);
  // A página manda só { id } (e, num atalho com campos, as respostas: Marco 21).
  assert.match(ler('src', 'preload', 'principal.js'), /inserir: \(pedido\) => ipcRenderer\.invoke\('biblioteca:inserir', pedido\)/);
  assert.match(ler('src', 'renderer', 'principal', 'biblioteca.js'), /api\.inserir\(\{ id: s\.id \}\)/);
});

test('janelaPrincipal.js: cada tratador confere a origem (somenteDaJanela)', () => {
  const codigo = ler('src', 'main', 'janelaPrincipal.js');
  const total = (codigo.match(/ipcMain\.handle\(/g) || []).length;
  assert.equal((codigo.match(/ipcMain\.handle\('[^']+', somenteDaJanela\(/g) || []).length, total);
});

// ---------------------------------------------------------------------------
// Segurança: todas as BrowserWindow do projeto
// ---------------------------------------------------------------------------

function arquivosJs(pasta) {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) =>
    (e.isDirectory() ? arquivosJs(path.join(pasta, e.name)) : /\.js$/.test(e.name) ? [path.join(pasta, e.name)] : []));
}

test('toda BrowserWindow tem contextIsolation true, nodeIntegration false e sandbox true', () => {
  const comJanela = arquivosJs(path.join(raiz, 'src', 'main')).filter((f) => fs.readFileSync(f, 'utf8').includes('new BrowserWindow('));
  assert.deepEqual(comJanela.map((f) => path.basename(f)).sort(), ['iconeFlutuante.js', 'janelaPreenchimento.js', 'janelaPrincipal.js', 'painelRapido.js']);
  for (const arquivo of comJanela) {
    const codigo = fs.readFileSync(arquivo, 'utf8');
    const janelas = (codigo.match(/new BrowserWindow\(/g) || []).length;
    const nome = path.basename(arquivo);
    assert.equal((codigo.match(/contextIsolation: true/g) || []).length, janelas, `${nome}: contextIsolation`);
    assert.equal((codigo.match(/nodeIntegration: false/g) || []).length, janelas, `${nome}: nodeIntegration`);
    assert.equal((codigo.match(/sandbox: true/g) || []).length, janelas, `${nome}: sandbox`);
    // Nada de conteúdo remoto: sem navegação, sem novas janelas, sem permissões.
    assert.equal((codigo.match(/will-navigate', \(evento\) => evento\.preventDefault\(\)/g) || []).length, janelas, `${nome}: will-navigate`);
    assert.equal((codigo.match(/setWindowOpenHandler\(\(\) => \(\{ action: 'deny' \}\)\)/g) || []).length, janelas, `${nome}: window.open`);
    assert.equal((codigo.match(/setPermissionRequestHandler\(\(_conteudo, _permissao, responder\) => responder\(false\)\)/g) || []).length, janelas, `${nome}: permissões`);
    assert.doesNotMatch(codigo, /nodeIntegration: true|contextIsolation: false|sandbox: false|webSecurity: false/);
  }
});

test('o ícone flutuante: 48x48, sem moldura, transparente, sempre por cima, fora da barra de tarefas e sem foco', () => {
  const codigo = ler('src', 'main', 'iconeFlutuante.js');
  for (const trecho of ['frame: false', 'transparent: true', 'resizable: false', 'alwaysOnTop: true', 'skipTaskbar: true', 'focusable: false', 'showInactive()']) {
    assert.ok(codigo.includes(trecho), trecho);
  }
  assert.ok(codigo.includes('width: TAMANHO_ICONE') && codigo.includes('height: TAMANHO_ICONE'));
  assert.doesNotMatch(codigo, /\.focus\(\)/); // nunca pede o foco
});

test('janela principal: título, tamanhos e a página certa', () => {
  const codigo = ler('src', 'main', 'janelaPrincipal.js');
  for (const trecho of ["title: 'TextCDSP'", 'width: 1100', 'height: 720', 'minWidth: 860', 'minHeight: 560', 'caminhos.preloadPrincipal', 'caminhos.paginaPrincipal']) {
    assert.ok(codigo.includes(trecho), trecho);
  }
});

test('o ícone usa pointer events e não -webkit-app-region (que engole o clique)', () => {
  const dir = path.join(raiz, 'src', 'renderer', 'icone');
  // Sem os comentários (que explicam justamente por que não se usa app-region).
  const semComentarios = (texto) => texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
  const tudo = fs.readdirSync(dir).map((n) => semComentarios(fs.readFileSync(path.join(dir, n), 'utf8'))).join('\n');
  assert.match(tudo, /setPointerCapture/);
  assert.match(tudo, /pointerdown/);
  assert.match(tudo, /pointermove/);
  assert.match(tudo, /pointerup/);
  assert.doesNotMatch(tudo, /app-region/);
});

test('as páginas têm Content-Security-Policy e nenhuma carrega conteúdo remoto', () => {
  const pastas = [path.join(raiz, 'src', 'renderer', 'principal'), path.join(raiz, 'src', 'renderer', 'icone')];
  for (const pasta of pastas) {
    const html = fs.readFileSync(path.join(pasta, 'index.html'), 'utf8');
    assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
    for (const nome of fs.readdirSync(pasta)) {
      // Nenhum endereço de site. (Marco 24: "https://" sozinho, como dica do campo de link, não é um endereço.)
      assert.doesNotMatch(fs.readFileSync(path.join(pasta, nome), 'utf8'), /https?:\/\/[a-z0-9]/i, nome);
    }
  }
});

// ---------------------------------------------------------------------------
// Pasta compartilhada: desativada na interface, código mantido (27/11/2026)
// ---------------------------------------------------------------------------

const TAG = '[PASTA-COMPARTILHADA-DESATIVADA]';
const jsConfiguracoes = ler('src', 'renderer', 'principal', 'configuracoes.js');

test('pasta compartilhada: a opção NÃO aparece na interface (nenhum dos elementos está no HTML ativo)', () => {
  for (const id of ['fonte', 'escolher', 'testar', 'resultado-teste', 'titulo-pasta']) {
    assert.ok(!idsDoHtml.includes(id), `#${id} ainda está ativo no HTML`);
  }
  assert.doesNotMatch(htmlPrincipal, /Pasta de snippets oficiais|Escolher\.\.\.|Testar/);
  // O resto das Configurações continua: opções, salvar e situação.
  for (const id of ['iniciar-windows', 'minimizar-icone', 'config-salvar', 'versao-instalada', 'analisar']) {
    assert.ok(idsDoHtml.includes(id), id);
  }
});

test('pasta compartilhada: o cartão continua no HTML, só comentado e marcado (para reativar depois)', () => {
  assert.ok(htmlPrincipalCru.includes(TAG));
  const comentarios = [...htmlPrincipalCru.matchAll(/<!--([\s\S]*?)-->/g)].map((m) => m[1]);
  const doCartao = comentarios.find((c) => c.includes(TAG));
  assert.ok(doCartao, 'um comentário HTML com a marca');
  for (const trecho of ['id="fonte"', 'id="escolher"', 'id="testar"', 'id="resultado-teste"', 'Pasta de snippets oficiais', 'aria-labelledby="titulo-pasta"']) {
    assert.ok(doCartao.includes(trecho), trecho);
  }
});

test('pasta compartilhada: o código da página não a usa mais, mas o código dela continua lá, comentado e marcado', () => {
  const ativo = semComentariosJs(jsConfiguracoes);
  for (const usado of ["$('fonte')", "$('escolher')", "$('testar')", 'escolherFonte', 'testarFonte', 'fonteSnippets', 'mostrarTeste', 'resultado-teste']) {
    assert.ok(!ativo.includes(usado), `"${usado}" ainda está no código ativo`);
  }
  // Tudo que foi desativado continua no arquivo, para o caso de a escolha ser revogada.
  for (const guardado of ["fonte: $('fonte')", "escolher: $('escolher')", "testar: $('testar')", 'api.escolherFonte()', 'api.testarFonte(', 'fonteSnippets: campos.fonte.value', 'function mostrarTeste(', "campos.fonte.value = config.fonteSnippets"]) {
    assert.ok(jsConfiguracoes.includes(guardado), `"${guardado}" foi apagado em vez de comentado`);
  }
  assert.ok((jsConfiguracoes.match(/\[PASTA-COMPARTILHADA-DESATIVADA\]/g) || []).length >= 6);
});

test('pasta compartilhada: salvar as Configurações não manda mais a pasta, e a pasta já configurada não é apagada', () => {
  const ativo = semComentariosJs(jsConfiguracoes);
  const salvar = ativo.slice(ativo.indexOf('api.salvarConfig({'), ativo.indexOf('});', ativo.indexOf('api.salvarConfig({')));
  assert.ok(!salvar.includes('fonteSnippets'));
  for (const chave of ['iniciarComWindows', 'minimizarParaIcone']) assert.ok(salvar.includes(chave), chave);
  assert.ok(!salvar.includes('intervaloSyncMin'), 'o intervalo da antiga sincronização saiu da tela');
  assert.ok(!salvar.includes('modoAdmin'), 'o modo administrador saiu da tela (Marco 17)');
});

test('pasta compartilhada: a lógica de fundo continua ativa (canais IPC, preload, aplicação dos oficiais e config)', () => {
  assert.match(ler('src', 'main', 'janelaPrincipal.js'), /ipcMain\.handle\('fonte:escolher'/);
  assert.match(ler('src', 'main', 'janelaPrincipal.js'), /ipcMain\.handle\('fonte:testar'/);
  assert.match(ler('src', 'preload', 'principal.js'), /escolherFonte: \(\) => ipcRenderer\.invoke\('fonte:escolher'\)/);
  assert.match(ler('src', 'preload', 'principal.js'), /testarFonte: \(pasta\) => ipcRenderer\.invoke\('fonte:testar', pasta\)/);
  assert.match(ler('src', 'main', 'aplicacaoOficiais.js'), /const configurada = String\(obterConfig\(\)\.fonteSnippets/);
  assert.match(ler('src', 'main', 'config.js'), /fonteSnippets: ''/);
});

test('pasta compartilhada: a primeira execução não abre mais as Configurações; o código está comentado e marcado', () => {
  const index = ler('src', 'main', 'index.js');
  assert.ok(index.includes(TAG));
  const ativo = semComentariosJs(index);
  assert.doesNotMatch(ativo, /if \(!configuracao\.fonteSnippets\)/);
  assert.match(index, /\/\/ if \(!configuracao\.fonteSnippets\) janelaPrincipal\.abrir\('configuracoes'\);/);
  // A notificação de erro nos oficiais não leva mais às Configurações: o cartão "Situação" saiu e o detalhe fica no log.
  assert.doesNotMatch(ativo, /janelaPrincipal\.abrir\('configuracoes'\)\)/);
});

// ---------------------------------------------------------------------------
// Texto formatado (Marco 15): a janela nunca monta texto de snippet como HTML
// ---------------------------------------------------------------------------

const arquivosDoRenderer = () => ['principal', 'icone'].flatMap((pasta) => {
  const dir = path.join(raiz, 'src', 'renderer', pasta);
  return fs.readdirSync(dir).filter((n) => /\.(js|html)$/.test(n)).map((n) => ({ nome: `${pasta}/${n}`, codigo: semComentariosJs(fs.readFileSync(path.join(dir, n), 'utf8')) }));
});

test('Marco 15: nenhum arquivo de src/renderer usa innerHTML, outerHTML, insertAdjacentHTML nem document.write', () => {
  for (const { nome, codigo } of arquivosDoRenderer().filter((a) => a.nome.endsWith('.js'))) {
    assert.doesNotMatch(codigo, /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser|createContextualFragment)\b/, nome);
  }
  // O mesmo vale para a lista de formatação, que a janela também carrega.
  assert.doesNotMatch(semComentariosJs(ler('src', 'shared', 'formatacao.js')), /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser)\b/);
});

test('Marco 15: a Content-Security-Policy continua sem unsafe-inline (estilos só pelo CSSOM)', () => {
  for (const pasta of ['principal', 'icone']) {
    const html = ler('src', 'renderer', pasta, 'index.html');
    const politica = /Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
    assert.doesNotMatch(politica, /unsafe-inline|unsafe-eval/, pasta);
    assert.match(politica, /style-src 'self'/, pasta);
  }
});

test('Marco 15: a prévia formatada é montada por createElement, textContent e style.setProperty (nunca por atributo style)', () => {
  const codigo = semComentariosJs(ler('src', 'renderer', 'principal', 'biblioteca.js'));
  assert.match(codigo, /document\.createElement\(no\.tag\)/);
  assert.match(codigo, /createTextNode\(/);
  assert.match(codigo, /\.style\.setProperty\(/);
  assert.doesNotMatch(codigo, /setAttribute\(\s*['"]style['"]/);
  // Confere de novo na página: só tags e estilos da lista, pelas funções de formatacao.js.
  assert.match(codigo, /TAGS_PERMITIDAS\.includes\(no\.tag\)/);
  assert.match(codigo, /normalizarCor\(valor\)/);
});

test('Marco 15: a janela carrega formatacao.js antes de comum.js, e o preload não ganhou canais por causa dela', () => {
  const html = ler('src', 'renderer', 'principal', 'index.html');
  assert.ok(html.indexOf('shared/formatacao.js') > -1);
  assert.ok(html.indexOf('shared/formatacao.js') < html.indexOf('src="comum.js"'));
});

// ---------------------------------------------------------------------------
// Marco 16: editor de texto formatado
// ---------------------------------------------------------------------------

test('Marco 16: o editor está carregado na página (modelo antes de comum.js, editor.js antes de biblioteca.js)', () => {
  const html = ler('src', 'renderer', 'principal', 'index.html');
  assert.ok(html.indexOf('shared/formatacao.js') < html.indexOf('shared/editorModelo.js'));
  assert.ok(html.indexOf('shared/editorModelo.js') < html.indexOf('src="comum.js"'));
  assert.ok(html.indexOf('src="comum.js"') < html.indexOf('src="editor.js"'));
  assert.ok(html.indexOf('src="editor.js"') < html.indexOf('src="biblioteca.js"'));
  assert.match(ler('src', 'renderer', 'principal', 'editor.js'), /window\.CDSPEditor = \{ criarEditor/);
});

test('Marco 16: o editor oferece a API combinada e todos os botões, cada um com nome para leitores de tela', () => {
  const codigo = semComentariosJs(ler('src', 'renderer', 'principal', 'editor.js'));
  for (const metodo of ['obterHtml', 'obterTexto', 'definirHtml', 'definirTexto', 'estaVazio', 'aoMudar']) {
    assert.match(codigo, new RegExp(`\\b${metodo}\\b`), metodo);
  }
  for (const titulo of ['Negrito', 'Itálico', 'Sublinhado', 'Cor do texto', 'Grifo', 'Fonte', 'Tamanho da letra', 'Lista numerada', 'Lista com marcadores', 'Limpar formatação']) {
    assert.ok(codigo.includes(titulo), titulo);
  }
  assert.match(codigo, /'aria-label': titulo/);
  assert.match(codigo, /role: 'toolbar'/);
});

test('Marco 16: nenhum arquivo do renderer usa execCommand (o editor aplica estilo pelo CSSOM, que a CSP permite)', () => {
  for (const { nome, codigo } of arquivosDoRenderer().filter((a) => a.nome.endsWith('.js'))) {
    assert.doesNotMatch(codigo, /\bexecCommand\b/, nome);
  }
});

test('Marco 16: o editor só monta elementos (createElement, setProperty), nunca html; a saída passa por limparHtml', () => {
  const codigo = semComentariosJs(ler('src', 'renderer', 'principal', 'editor.js'));
  assert.doesNotMatch(codigo, /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser|createContextualFragment)\b/);
  assert.doesNotMatch(codigo, /\.setAttribute\('style'/);
  assert.match(codigo, /style\.setProperty/);
  assert.match(codigo, /obterHtml: \(\) => F\.limparHtml\(/);
  // o texto colado entra pelo modelo (limparArvore), nunca direto
  assert.match(codigo, /M\.htmlParaModelo\(html/);
});

test('Marco 16: o formulário de atalho pessoal usa o editor, e sem formatação grava texto simples', () => {
  const codigo = semComentariosJs(ler('src', 'renderer', 'principal', 'biblioteca.js'));
  assert.match(codigo, /criarEditor\(/);
  // O formulário de atalho (renderFormulario) não tem textarea: o texto vai no editor. (O de preenchimento, Marco 21, tem.)
  const formularioDeAtalho = codigo.slice(codigo.indexOf('function renderFormulario'), codigo.indexOf('function retratoDoFormulario'));
  assert.ok(formularioDeAtalho.length > 0);
  assert.doesNotMatch(formularioDeAtalho, /createElement\('textarea'|el\('textarea'/);
  assert.match(codigo, /editor\.temFormatacao\(\)/);
  assert.match(codigo, /formatado \? \{ html: valores\.html \} : \{ texto: valores\.texto \}/);
});

test('Marco 16: a janela não ganhou canais por causa do editor; o texto de ajuda não diz mais "texto simples" para os pessoais', () => {
  assert.doesNotMatch(ler('src', 'preload', 'principal.js'), /editor/i);
  const codigo = ler('src', 'renderer', 'principal', 'biblioteca.js');
  assert.doesNotMatch(codigo, /sem campos, escolhas ou formatação/);
});

// ---------------------------------------------------------------------------
// Marco 17: ajustes locais nos snippets oficiais
// ---------------------------------------------------------------------------

test('Marco 17: o "Modo administrador" e a frase "ainda não tem efeito" saíram da tela; a chave modoAdmin continua aceita no config', () => {
  assert.doesNotMatch(htmlPrincipal, /modo-admin|Modo administrador|ainda não tem efeito/);
  assert.doesNotMatch(semComentariosJs(ler('src', 'renderer', 'principal', 'configuracoes.js')), /modoAdmin|modo-admin/);
  // O config.json antigo, com modoAdmin, continua válido (a chave é lida e ignorada).
  assert.match(ler('src', 'main', 'config.js'), /modoAdmin/);
});

test('Marco 17: a seção "Ajustes nos snippets oficiais" está nas Configurações, com ids novos (sem os proibidos da pasta compartilhada)', () => {
  for (const id of ['titulo-ajustes', 'ajustes-resumo', 'ajustes-aviso', 'ajustes-lista', 'restaurar-todos', 'ajustes-confirmar', 'restaurar-todos-confirmar', 'restaurar-todos-cancelar', 'ajustes-mensagem']) {
    assert.ok(idsDoHtml.includes(id), id);
  }
  for (const proibido of ['fonte', 'escolher', 'testar', 'resultado-teste']) assert.ok(!idsDoHtml.includes(proibido), proibido);
  assert.match(htmlPrincipal, /Ajustes nos snippets oficiais/);
  assert.match(htmlPrincipal, /Valem só neste computador/);
  // O botão de restaurar tudo pede confirmação (o diálogo começa escondido).
  assert.match(htmlPrincipal, /id="ajustes-confirmar"[^>]*hidden/);
});

test('Marco 17: a Biblioteca oferece Editar e Remover nos oficiais, avisa que vale só neste computador e confirma a remoção', () => {
  const codigo = semComentariosJs(ler('src', 'renderer', 'principal', 'biblioteca.js'));
  assert.match(codigo, /abrirEdicaoOficial/);
  assert.match(codigo, /removerOficialSelecionado/);
  assert.match(codigo, /restaurarOriginal/);
  // O aviso fixo "Este snippet é oficial..." NÃO aparece no painel de todo oficial; só no formulário de edição.
  const frase = 'Este snippet é oficial. Suas mudanças valem só neste computador e não afetam as outras pessoas.';
  assert.equal(codigo.split(frase).length - 1, 1, 'a frase existe uma vez só (no formulário de edição)');
  assert.ok(codigo.indexOf(frase) > codigo.indexOf('function renderFormulario'), 'a frase está no formulário, não nos detalhes');
  assert.match(codigo, /const temAvisoOficial = !ehPessoal && \(s\.desatualizado \|\| !s\.editavel\)/);
  assert.match(codigo, /só deste computador\? As outras pessoas continuam com ele\. Você pode restaurá-lo em Configurações\./);
  assert.match(codigo, /Oficial \(editado por você\)/);
  assert.match(codigo, /O texto oficial mudou depois da sua edição/);
  // A página manda só o id (e o conteúdo): nunca arquivo nem caminho.
  assert.match(codigo, /api\.lerOficial\(\{ id: s\.id \}\)/);
  assert.match(codigo, /api\.removerOficial\(\{ id: s\.id \}\)/);
  assert.match(codigo, /\{ id: f\.id, trigger: valores\.trigger, label: valores\.label,/);
  assert.doesNotMatch(codigo, /salvarOficial\([^)]*(arquivo|caminho)/);
});

test('Marco 17: os canais oficial:* são só da janela (somenteDaJanela) e o processo principal acha o snippet pelo id', () => {
  const codigo = ler('src', 'main', 'janelaPrincipal.js');
  for (const canal of ['oficial:ler', 'oficial:salvar', 'oficial:remover', 'oficial:restaurar', 'oficial:ajustes']) {
    assert.match(codigo, new RegExp(`ipcMain\\.handle\\('${canal}', somenteDaJanela\\(`), canal);
  }
  const preload = ler('src', 'preload', 'principal.js');
  for (const metodo of ['lerOficial', 'salvarOficial', 'removerOficial', 'restaurarOficial', 'listarAjustes']) assert.match(preload, new RegExp(metodo), metodo);
  // Depois de cada alteração, a lista é reaplicada sem consultar a fonte.
  assert.match(codigo, /const reaplicar = \(\) => aplicador\.reaplicarAjustes\(\)/);
});

test('Marco 17: os ajustes locais nunca vão para a rede nem para a pasta compartilhada (os módulos não importam rede)', () => {
  for (const arquivo of [['src', 'main', 'ajustes.js'], ['src', 'main', 'oficiais.js'], ['src', 'shared', 'oficiais.js']]) {
    const codigo = semComentariosJs(ler(...arquivo));
    assert.doesNotMatch(codigo, /require\('(node:)?(http|https|net|dgram|dns|tls)'\)|net\.fetch|\bfetch\(|fonteSnippets/, arquivo.join('/'));
  }
  // Só o oficial.js e o ajustes.js escrevem, e só em userData (caminhos.ajustesOficiais).
  assert.doesNotMatch(semComentariosJs(ler('src', 'main', 'oficiais.js')), /writeFile|rename\(|copyFile/);
  assert.match(semComentariosJs(ler('src', 'main', 'ajustes.js')), /caminhos\.ajustesOficiais/);
});

test('Configurações: o cartão "Situação" saiu por completo (HTML, JS da janela, consulta periódica e canal sync:estado)', () => {
  for (const id of ['titulo-situacao', 'status-texto', 'ultima-atualizacao', 'total-snippets', 'status-mensagem', 'problemas', 'lista-erros', 'lista-avisos']) {
    assert.ok(!idsDoHtml.includes(id), id);
  }
  assert.doesNotMatch(htmlPrincipal, />Situação</);
  assert.doesNotMatch(semComentariosJs(jsConfiguracoes), /mostrarEstado|aoEstado/);
  assert.doesNotMatch(ler('src', 'renderer', 'principal', 'principal.js'), /estadoAplicacao|setInterval/);
  assert.doesNotMatch(ler('src', 'preload', 'principal.js'), /sync:estado/);
});
test('janela: o ícone da CDSP depois do nome; Expandir e Recolher todos acima da lista; Novo atalho pessoal abaixo dela', () => {
  const html = ler('src', 'renderer', 'principal', 'index.html');
  assert.match(html, /<p class="marca">TextCDSP <img class="marca-icone" src="\.\.\/\.\.\/\.\.\/assets\/icon48\.png"/);
  assert.ok(html.indexOf('id="expandir-todos"') < html.indexOf('id="lista"'));
  assert.ok(html.indexOf('id="recolher-todos"') < html.indexOf('id="lista"'));
  assert.ok(html.indexOf('id="novo"') > html.indexOf('id="lista"'));
  assert.match(ler('src', 'renderer', 'rapido', 'index.html'), /<span class="marca">TextCDSP <img class="marca-icone" src="\.\.\/\.\.\/\.\.\/assets\/icon48\.png"/);
  const js = ler('src', 'renderer', 'principal', 'biblioteca.js');
  assert.match(js, /\$\('expandir-todos'\)\.addEventListener\('click', \(\) => expandirOuRecolherTodos\(true\)\)/);
  assert.match(js, /\$\('recolher-todos'\)\.addEventListener\('click', \(\) => expandirOuRecolherTodos\(false\)\)/);
});

// ---------------------------------------------------------------------------
// Marco 24: links na prévia e no editor
// ---------------------------------------------------------------------------

test('Marco 24: na prévia da Biblioteca e no editor, o link é um span (nada navega na janela)', () => {
  const biblioteca = semComentariosJs(ler('src', 'renderer', 'principal', 'biblioteca.js'));
  assert.match(biblioteca, /no\.tag === 'a'\) \{[\s\S]{0,200}document\.createElement\('span'\);\s*e\.className = 'link';/);
  assert.match(biblioteca, /normalizarEndereco\(no\.atributos\.href\)/);
  const editor = semComentariosJs(ler('src', 'renderer', 'principal', 'editor.js'));
  assert.match(editor, /link\.className = 'editor-link';/);
  assert.match(editor, /setAttribute\('data-href', endereco\)/);
  assert.match(editor, /getAttribute\('data-href'\)/);
  for (const codigo of [biblioteca, editor]) {
    assert.doesNotMatch(codigo, /createElement\('a'\)/);
    assert.doesNotMatch(codigo, /\bprompt\(/);
    assert.doesNotMatch(codigo, /openExternal|window\.open\(/);
  }
});

test('Marco 24: o editor tem o botão Link (Ctrl+K) com a caixa do endereço, que confere o endereço antes de aplicar', () => {
  const editor = semComentariosJs(ler('src', 'renderer', 'principal', 'editor.js'));
  assert.match(editor, /criarBotao\('link', 'Link'/);
  assert.match(editor, /comando === 'k'/);
  assert.match(editor, /const endereco = F\.normalizarEndereco\(campoLink\.value\);/);
  assert.match(editor, /M\.aplicarFormato\(modelo, ini, fim, \{ link: endereco \}\)/);
  assert.match(editor, /M\.aplicarFormato\(modelo, ini, fim, \{ link: null \}\)/);
  assert.match(editor, /M\.intervaloDoLink\(modelo, ini\)/);
});

test('Marco 25: o editor tem Tabela, a barra de tabela, Tab entre células e lê a borda por data-borda', () => {
  const editor = semComentariosJs(ler('src', 'renderer', 'principal', 'editor.js'));
  assert.match(editor, /criarBotao\('tabela', 'Tabela'/);
  for (const acao of ['adicionarLinha', 'removerLinha', 'adicionarColuna', 'removerColuna', 'apagarTabela']) assert.match(editor, new RegExp(`M\\.${acao}\\(`));
  assert.match(editor, /e\.key === 'Tab'/);
  assert.match(editor, /getAttribute\('data-borda'\)/);
  assert.match(editor, /closest\('\[data-b\]'\)/);
  const biblioteca = semComentariosJs(ler('src', 'renderer', 'principal', 'biblioteca.js'));
  assert.match(biblioteca, /normalizarBorda\(\{ border: no\.estilo\.border \}\)/);
});
