'use strict';

// Painel rápido (Marco 20): a janela, o preload e a página, conferidos pelo código (sem abrir o Electron).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.resolve(__dirname, '..');
const ler = (...partes) => fs.readFileSync(path.join(raiz, ...partes), 'utf8');
const canaisDe = (codigo, padrao) => [...codigo.matchAll(padrao)].map((m) => m[1]).sort();
const semComentarios = (codigo) => codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const principal = ler('src', 'main', 'painelRapido.js');
const preload = ler('src', 'preload', 'rapido.js');
const pagina = ler('src', 'renderer', 'rapido', 'index.html');
const script = ler('src', 'renderer', 'rapido', 'rapido.js');
const estilo = ler('src', 'renderer', 'rapido', 'estilo.css');

test('canais: só os nove do painel, todos conferindo a origem, e os mesmos no preload', () => {
  // rapido:campos no lugar de rapido:preencher: o formulário de um atalho com campos abre no próprio painel.
  // Marco 26: rapido:formulario-fechado (o formulário aberto pelo gancho terminou) e rapido:abrir-formulario.
  const canais = ['rapido:abrir-completo', 'rapido:campos', 'rapido:copiar', 'rapido:favoritar', 'rapido:favoritos-expandido', 'rapido:formulario-fechado', 'rapido:inserir', 'rapido:listar', 'rapido:recolher', 'rapido:resumos'];
  assert.deepEqual(canaisDe(principal, /ipcMain\.handle\('([^']+)'/g), canais);
  assert.equal(canaisDe(principal, /ipcMain\.on\('([^']+)'/g).length, 0);
  assert.equal((principal.match(/somenteDoPainel\(/g) || []).length, canais.length, 'cada canal passa por somenteDoPainel');
  assert.deepEqual(canaisDe(preload, /invoke\('([^']+)'/g), canais);
  assert.deepEqual(canaisDe(preload, /ipcRenderer\.on\('([^']+)'/g), ['rapido:abrir-formulario', 'rapido:mostrado', 'rapido:perfil-mudou']);
  assert.deepEqual(canaisDe(principal, /webContents\.send\('([^']+)'/g), ['rapido:abrir-formulario', 'rapido:mostrado', 'rapido:mostrado', 'rapido:perfil-mudou']);
});

test('janela: sem moldura, redimensionável, fora da barra de tarefas, sempre por cima e com o tamanho do módulo puro', () => {
  for (const trecho of ['frame: false', 'resizable: true', 'minWidth: 280', 'minHeight: 360', 'skipTaskbar: true', 'alwaysOnTop: true', 'width: LARGURA_PAINEL', 'height: ALTURA_PAINEL', 'preload: caminhos.preloadRapido']) {
    assert.ok(principal.includes(trecho), trecho);
  }
});

test('ao abrir de novo, preserva o tamanho escolhido e reposiciona o painel dentro da tela', () => {
  assert.match(principal, /const \[largura, altura\] = janela\.getSize\(\)/);
  assert.match(principal, /TAMANHO_ICONE, largura, altura\)/);
});

test('listas: favoritos e resultados mostram três itens por vez', () => {
  assert.match(estilo, /max-height: calc\(var\(--linha\) \* 3\)/);
});

test('tamanho mínimo: a busca não encolhe atrás do rodapé', () => {
  assert.match(estilo, /\.bloco\.busca\s*\{\s*flex: 0 0 auto;/);
  assert.match(estilo, /\.bloco\.favoritos \{ flex: 1 1 auto; min-height: 0;/);
  assert.match(principal, /minHeight: 360/);
});

test('com texto ou filtro de pasta, os favoritos somem e os resultados ocupam o espaço deles', () => {
  assert.match(script, /\$\('bloco-favoritos'\)\.hidden = ativo;/);
  assert.match(script, /document\.body\.classList\.toggle\('buscando', ativo\)/);
  assert.match(estilo, /body\.buscando #resultados \{ flex: 1 1 auto; min-height: 0; max-height: none; \}/);
  // os favoritos que combinam vêm primeiro: a busca recebe a lista dos favoritos
  assert.match(script, /F\.pesquisar\(itens, \{ \.\.\.condicoes, texto: \$\('busca'\)\.value \}, favoritos\.filter/);
});

test('painel mantém controles na tela temporária e não lista resultados sem consulta nem filtros aplicados', () => {
  assert.doesNotMatch(pagina, /filtros-combinados|comum\/filtrosBiblioteca\.(?:js|css)/);
  assert.match(pagina, /<dialog id="tela-filtros"/);
  assert.match(pagina, /id="quantidade-filtros" hidden/);
  assert.doesNotMatch(script, /CDSPControlesFiltros|filtrosUI/);
  assert.match(script, /if \(!buscando\(\)\) return \{ lista: \[\], total: 0 \};/);
});

test('clicar fora não fecha: nenhum tratador de "blur" esconde o painel', () => {
  assert.doesNotMatch(semComentarios(principal), /on\('blur'/);
});

test('inserir não fecha: o painel minimiza para devolver o foco, esconde, e volta com showInactive', () => {
  assert.match(principal, /propria\.minimize\(\)/);
  assert.match(principal, /propria\.showInactive\(\)/);
  // Marco 26 (W9): com o foco pedido, o teclado vai também para a página; recém-criado, só aparece no ready-to-show.
  assert.match(principal, /propria\.focus\(\);[\s\S]*?propria\.webContents\.focus\(\);/);
  assert.match(principal, /if \(nova\) propria\.once\('ready-to-show', exibir\);/);
  const index = ler('src', 'main', 'index.js');
  assert.match(index, /esconderJanela: \(\) => painelRapido\.esconderEAguardar\(\)/);
  assert.match(index, /painelRapido\.mostrar\(\{ focar: false \}\)/);
});

test('página: CSP sem conteúdo remoto, nada de innerHTML, e os ids que o script usa existem', () => {
  assert.match(pagina, /Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'self'; script-src 'self'"/);
  assert.doesNotMatch(script, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  const ids = [...pagina.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  for (const [, id] of semComentarios(script).matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(id), id);
  // (04/12/2026) busca em cima, favoritos embaixo
  assert.ok(pagina.indexOf('id="busca"') < pagina.indexOf('id="favoritos"'));
  // favoritos começam recolhidos
  assert.match(pagina, /id="favoritos" class="lista" role="listbox" aria-label="Favoritos" hidden/);
});

test('favoritar: só a estrela (☆ vazia, ★ amarela) em cada linha, e a janela completa relê a lista', () => {
  assert.match(script, /classe: `estrela\$\{item\.favorito \? ' favorito' : ''\}`/);
  assert.match(script, /item\.favorito \? '★' : '☆'/);
  assert.match(script, /api\.favoritar\(item\.tipo === 'pasta' \? \{ chave: item\.chave \} : \{ id: item\.id \}\)/);
  assert.match(estilo, /button\.estrela\.favorito \{ color: var\(--estrela\); \}/);
  assert.match(ler('src', 'main', 'index.js'), /favoritar: favoritarDoPainel/);
  assert.match(ler('src', 'main', 'index.js'), /janelaPrincipal\.notificarMudanca\(\)/);
});

test('janela completa: a estrela de favoritar fica em cada linha da lista e nos detalhes', () => {
  const js = ler('src', 'renderer', 'principal', 'biblioteca.js');
  assert.match(js, /botaoEstrela\(s, \{ tabindex: '-1' \}\)/);
  assert.match(js, /botaoEstrela\(s, \{ id: 'favoritar' \}\)/);
  assert.doesNotMatch(js, /Remover dos favoritos'|☆ Favoritar/);
});

test('cores: o azul da interface é o do ícone da CDSP', () => {
  assert.match(estilo, /--azul: #232c77;/);
  assert.match(ler('src', 'renderer', 'principal', 'estilo.css'), /--azul: #232c77;/);
});

test('Esc: fora do formulário recolhe o painel no ícone; no formulário, só volta para a lista', () => {
  const codigo = semComentarios(script);
  // 07/12/2026: o Esc fora do formulário recolhe o painel (antes, decisão 7 do Marco 20, não fazia nada). Ignora o Esc
  // que o formulário já tratou (defaultPrevented) e o que vem com o formulário aberto.
  assert.equal(codigo.split('Escape').length - 1, 1, 'um só tratador de Esc no painel');
  assert.match(codigo, /if \(e\.key !== 'Escape' \|\| e\.defaultPrevented \|\| preenchendo \|\| filtros\.estaAberta\(\)\) return;\s*e\.preventDefault\(\);\s*api\.recolher\(\)/);
  // Marco 26: o teclado do formulário está em src/renderer/comum/formularioCampos.js (o mesmo da janela pequena).
  const comum = semComentarios(ler('src', 'renderer', 'comum', 'formularioCampos.js'));
  assert.equal(comum.split('Escape').length - 1, 1);
  assert.ok(comum.indexOf("e.key === 'Escape'") < comum.indexOf('aoCancelar()'));
  assert.match(codigo, /tratarTeclas\(\$\('formulario'\), \$\('formulario-campos'\), \{ aoInserir: \(\) => enviarFormulario\('inserir'\), aoCancelar: fecharFormulario \}\)/);
  const fechar = codigo.slice(codigo.indexOf('function fecharFormulario'), codigo.indexOf('async function enviarFormulario'));
  assert.ok(!fechar.includes('recolher') && !fechar.includes('abrirCompleto'));
  assert.ok(pagina.indexOf('../comum/formularioCampos.js') < pagina.indexOf('rapido.js'));
});

test('atalho com campos: o formulário abre no próprio painel (rapido:campos) e as respostas vão no Inserir e no Copiar', () => {
  const codigo = semComentarios(script);
  for (const trecho of [
    'if (item.precisaPreencher) {',
    'await abrirFormulario(item);',
    'api.campos({ id: item.id })',
    'api.copiar({ id: p.item.id, respostas })',
    'api.inserir({ id: p.item.id, respostas })',
  ]) assert.ok(codigo.includes(trecho), trecho);
  assert.ok(!codigo.includes('api.preencher') && !codigo.includes('innerHTML'));
  for (const id of ['formulario', 'formulario-campos', 'formulario-inserir', 'formulario-copiar', 'formulario-voltar']) assert.ok(pagina.includes(`id="${id}"`), id);
  // No processo principal: as respostas só passam como objeto simples, e o texto é montado lá (prepararCampos/Insercao/Copia).
  for (const trecho of ['const comRespostas = (pedido) =>', 'return inserir(comRespostas(pedido));', 'return copiar(comRespostas(pedido));']) {
    assert.ok(principal.includes(trecho), trecho);
  }
  const index = ler('src', 'main', 'index.js');
  assert.ok(index.includes('campos: (pedido) => prepararCampos(caminhos, pedido)'));
  assert.ok(!index.includes('aoPreencher'));
});

test('janela completa: dois botões ("Minimizar para o painel" e "Minimizar para ícone"); o Esc vai para o painel', () => {
  const html = ler('src', 'renderer', 'principal', 'index.html');
  assert.match(html, /id="minimizar-painel" type="button">Minimizar para o painel</);
  assert.match(html, /id="minimizar" type="button">Minimizar para ícone</);
  const js = ler('src', 'renderer', 'principal', 'principal.js');
  assert.match(js, /const minimizar = \(\) => api\.minimizarParaPainel\(\)/);
});

test('janela completa (07/12/2026): depois do Inserir, ela volta com o foco (salvo se o pedido foi ignorado)', () => {
  const index = ler('src', 'main', 'index.js');
  // Volta logo depois do Ctrl+V (depoisDeColar), ou, se a colagem falhou, no fim do Inserir; um pedido ignorado não volta.
  assert.match(index, /if \(inseridor\.emAndamento\(\)\) return inseridor\.inserir\(pedido\);\s*voltarDepoisDeColar = true;/);
  assert.match(index, /depoisDeColar: \(\) => \{\s*if \(!voltarDepoisDeColar\) return;/);
  const voltar = index.slice(index.indexOf('function voltarParaJanelaCompleta'), index.indexOf('janelaPrincipal = criarJanelaPrincipal'));
  assert.match(voltar, /const janela = janelaPrincipal\.voltarDepoisDeInserir\(\);/);
  assert.match(voltar, /focador\.focar\(janela\)\.then\(/);
  // Durante a colagem, nem o painel nem o ícone aparecem no lugar da janela.
  const janela = ler('src', 'main', 'janelaPrincipal.js');
  const aguardar = janela.slice(janela.indexOf('function minimizarEAguardar'));
  assert.ok(aguardar.indexOf("destinoPedido = 'nenhum';") >= 0 && aguardar.indexOf("destinoPedido = 'nenhum';") < aguardar.indexOf('propria.minimize();'));
  assert.match(janela, /if \(destino !== 'nenhum'\) aoEsconder\(destino \|\| 'painel'\);/);
  // Esmaece antes de minimizar e volta invisível, esmaecendo de volta; abrir() sempre deixa a janela opaca.
  assert.match(aguardar, /esmaecer\(propria, 1, 0, DURACAO_ESMAECER_MS\)\.then\(/);
  assert.match(janela, /propria\.setOpacity\(0\);[\s\S]*?esmaecer\(propria, 0, 1, DURACAO_ESMAECER_MS\);/);
  assert.match(janela, /janela\.setOpacity\(1\); \/\/ nunca fica invisível/);
});

test('janela completa (07/12/2026): o Esc leva ao painel COM o foco; Shift+Esc vai direto ao ícone; o botão segue sem foco', () => {
  const js = ler('src', 'renderer', 'principal', 'principal.js');
  assert.match(js, /const minimizarPeloEsc = \(\) => api\.minimizarParaPainel\(\{ focar: true \}\)/);
  assert.match(js, /if \(evento\.shiftKey\) minimizarParaIcone\(\);\s*else minimizarPeloEsc\(\);/);
  assert.match(js, /\$\('minimizar-painel'\)\.addEventListener\('click', minimizar\)/);
  const biblioteca = ler('src', 'renderer', 'principal', 'biblioteca.js');
  assert.match(biblioteca, /if \(evento\.shiftKey\) window\.CDSPComum\.minimizarParaIcone\(\);\s*else if \(formulario\) cancelarFormulario\(\);/);
  const preloadPrincipal = ler('src', 'preload', 'principal.js');
  assert.match(preloadPrincipal, /invoke\('janela:minimizar-para-painel', \{ focar: Boolean\(opcoes && opcoes\.focar\) \}\)/);
  const janela = ler('src', 'main', 'janelaPrincipal.js');
  // Com foco: o painel aparece ANTES de a janela sumir, e sem minimizar (minimizar devolveria o foco ao documento).
  assert.match(janela, /if \(pedido && pedido\.focar === true\) trocarPeloPainelComFoco\(\);\s*else minimizar\('painel'\);/);
  assert.match(janela, /aoEsconder\('painel', \{ focar: true \}\);\s*janela\.hide\(\);/);
  assert.match(ler('src', 'main', 'index.js'), /painelRapido\.mostrar\(focar \? \{ focar: true, forcarFoco: true \} : \{ focar: false \}\)/);
});

test('ícone: o clique abre o painel com o cursor na busca; o menu tem "Busca rápida" e "Abrir TextCDSP"', () => {
  const icone = ler('src', 'main', 'iconeFlutuante.js');
  assert.match(icone, /label: 'Busca rápida', accelerator: ATALHO_PAINEL, registerAccelerator: false, click: \(\) => aoAbrir\(\)/);
  assert.match(icone, /label: 'Abrir TextCDSP', click: \(\) => aoAbrirCompleto\(\)/);
  assert.match(ler('src', 'main', 'index.js'), /painelRapido\.mostrar\(\{ focar: true \}\)/);
});

test('Marco 23: o começo formatado é montado por createElement e style.setProperty, conferindo tags e cores na página', () => {
  assert.ok(pagina.indexOf('shared/formatacao.js') > -1 && pagina.indexOf('shared/formatacao.js') < pagina.indexOf('rapido.js'));
  const codigo = semComentarios(script);
  assert.match(codigo, /document\.createElement\(no\.tag\)/);
  assert.match(codigo, /MARCAS_DO_RESUMO\.includes\(no\.tag\) \|\| no\.tag === 'span'/);
  assert.match(codigo, /normalizarCor\(no\.estilo\[propriedade\]\)/);
  assert.match(codigo, /e\.style\.setProperty\(propriedade, cor\)/);
  assert.doesNotMatch(codigo, /setAttribute\(\s*['"]style['"]/);
  assert.match(codigo, /comecoDoItem\(item\)/);
});

test('Marco 24: no painel o link é um span (não navega), com o endereço conferido no title', () => {
  const codigo = semComentarios(script);
  assert.match(codigo, /no\.tag === 'a'\) \{\s*const e = document\.createElement\('span'\);\s*e\.className = 'link';/);
  assert.match(codigo, /normalizarEndereco\(no\.href\)/);
  assert.doesNotMatch(codigo, /createElement\('a'\)/);
});
