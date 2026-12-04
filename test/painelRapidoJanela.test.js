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

test('canais: só os oito do painel, todos conferindo a origem, e os mesmos no preload', () => {
  const canais = ['rapido:abrir-completo', 'rapido:copiar', 'rapido:favoritar', 'rapido:favoritos-expandido', 'rapido:inserir', 'rapido:listar', 'rapido:preencher', 'rapido:recolher'];
  assert.deepEqual(canaisDe(principal, /ipcMain\.handle\('([^']+)'/g), canais);
  assert.equal(canaisDe(principal, /ipcMain\.on\('([^']+)'/g).length, 0);
  assert.equal((principal.match(/somenteDoPainel\(/g) || []).length, canais.length, 'cada canal passa por somenteDoPainel');
  assert.deepEqual(canaisDe(preload, /invoke\('([^']+)'/g), canais);
  assert.deepEqual(canaisDe(preload, /ipcRenderer\.on\('([^']+)'/g), ['rapido:mostrado']);
  assert.deepEqual(canaisDe(principal, /webContents\.send\('([^']+)'/g), ['rapido:mostrado', 'rapido:mostrado']);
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
  assert.match(estilo, /\.bloco\.favoritos \{ flex: 1 0 auto; \}/);
  assert.match(principal, /minHeight: 360/);
});

test('com texto na busca, os favoritos somem e os resultados ocupam o espaço deles', () => {
  assert.match(script, /\$\('bloco-favoritos'\)\.hidden = texto !== '';/);
  assert.match(script, /document\.body\.classList\.toggle\('buscando', texto !== ''\)/);
  assert.match(estilo, /body\.buscando #resultados \{ flex: 1 1 auto; min-height: 0; max-height: none; \}/);
  // os favoritos que combinam vêm primeiro: a busca recebe a lista dos favoritos
  assert.match(script, /resultadosDaBusca\(itens, \$\('busca'\)\.value, \{ favoritos \}\)/);
});

test('clicar fora não fecha: nenhum tratador de "blur" esconde o painel', () => {
  assert.doesNotMatch(semComentarios(principal), /on\('blur'/);
});

test('inserir não fecha: o painel minimiza para devolver o foco, esconde, e volta com showInactive', () => {
  assert.match(principal, /propria\.minimize\(\)/);
  assert.match(principal, /janela\.showInactive\(\)/);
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
  assert.match(script, /api\.favoritar\(\{ id: item\.id \}\)/);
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

test('Esc: o painel não trata o Esc (ele não recolhe nem fecha o painel)', () => {
  assert.doesNotMatch(semComentarios(script), /Escape/);
});

test('janela completa: dois botões ("Minimizar para o painel" e "Minimizar para ícone"); o Esc vai para o painel', () => {
  const html = ler('src', 'renderer', 'principal', 'index.html');
  assert.match(html, /id="minimizar-painel" type="button">Minimizar para o painel</);
  assert.match(html, /id="minimizar" type="button">Minimizar para ícone</);
  const js = ler('src', 'renderer', 'principal', 'principal.js');
  assert.match(js, /const minimizar = \(\) => api\.minimizarParaPainel\(\)/);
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
