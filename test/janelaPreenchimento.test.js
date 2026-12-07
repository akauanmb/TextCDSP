'use strict';

// Marco 26: a janela pequena "TextCDSP", o preload, a página e o código comum do formulário, conferidos pelo código
// (sem abrir o Electron).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.resolve(__dirname, '..');
const ler = (...partes) => fs.readFileSync(path.join(raiz, ...partes), 'utf8');
const canaisDe = (codigo, padrao) => [...codigo.matchAll(padrao)].map((m) => m[1]).sort();

const principal = ler('src', 'main', 'janelaPreenchimento.js');
const preload = ler('src', 'preload', 'preenchimento.js');
const pagina = ler('src', 'renderer', 'preenchimento', 'index.html');
const script = ler('src', 'renderer', 'preenchimento', 'preenchimento.js');
const comum = ler('src', 'renderer', 'comum', 'formularioCampos.js');
const index = ler('src', 'main', 'index.js');

test('canais: só os três da janela, todos conferindo a origem, e os mesmos no preload', () => {
  const canais = ['preencher:cancelar', 'preencher:copiar', 'preencher:inserir'];
  assert.deepEqual(canaisDe(principal, /ipcMain\.handle\('([^']+)'/g), canais);
  assert.equal(canaisDe(principal, /ipcMain\.on\('([^']+)'/g).length, 0);
  assert.equal((principal.match(/somenteDaJanela\(/g) || []).length, canais.length);
  assert.deepEqual(canaisDe(preload, /invoke\('([^']+)'/g), canais);
  assert.deepEqual(canaisDe(preload, /ipcRenderer\.on\('([^']+)'/g), ['preencher:dados']);
  assert.deepEqual(canaisDe(principal, /webContents\.send\('([^']+)'/g), ['preencher:dados']);
});

test('janela: com moldura, título TextCDSP, o ícone do programa, por cima e com a página e o preload certos', () => {
  for (const trecho of ["title: 'TextCDSP'", 'icon: caminhos.icone', 'alwaysOnTop: true', 'preload: caminhos.preloadPreenchimento', 'caminhos.paginaPreenchimento']) {
    assert.ok(principal.includes(trecho), trecho);
  }
  assert.doesNotMatch(principal, /frame: false/);
  assert.match(pagina, /<title>TextCDSP<\/title>/);
});

test('foco (W9): a janela nova só aparece no ready-to-show, e o teclado vai também para a página', () => {
  assert.match(principal, /if \(nova\) propria\.once\('ready-to-show', exibir\);/);
  assert.match(principal, /propria\.focus\(\);[\s\S]*?propria\.webContents\.focus\(\);/);
  assert.match(script, /focarAoAtivar\(\$\('formulario-campos'\), \(\) => Boolean\(atual\)\)/);
});

test('o X é Cancelar: a janela só some (e é destruída ao sair do app)', () => {
  assert.match(principal, /on\('close', \(evento\) => \{\s*if \(destruindo\) return;\s*evento\.preventDefault\(\);\s*propria\.hide\(\);/);
});

test('Inserir: a janela some durante a colagem (minimizar devolve o foco) e não volta', () => {
  assert.match(principal, /propria\.minimize\(\)/);
  assert.match(index, /esconderJanela: \(\) => janelaPreenchimento\.esconderEAguardar\(\)/);
});

test('página: Content-Security-Policy fechada, o código comum antes do da página, nada de innerHTML', () => {
  assert.match(pagina, /default-src 'none'; img-src 'self'; style-src 'self'; script-src 'self'/);
  assert.ok(pagina.indexOf('../comum/formularioCampos.js') < pagina.indexOf('preenchimento.js"'));
  const semComentarios = (codigo) => codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  for (const codigo of [script, comum]) {
    assert.doesNotMatch(semComentarios(codigo), /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  }
});

test('código comum: Esc cancela, Ctrl+Enter insere, Enter num campo de uma linha passa ao próximo', () => {
  assert.match(comum, /e\.key === 'Escape'[\s\S]*aoCancelar\(\)/);
  assert.match(comum, /e\.key === 'Enter' && \(e\.ctrlKey \|\| e\.metaKey\)[\s\S]*aoInserir\(\)/);
  assert.match(comum, /e\.target\.tagName === 'INPUT'/);
});

test('index.js: o canal abre antes do motor e para ao sair; a janela é destruída ao sair', () => {
  assert.ok(index.indexOf('await canalPreenchimento.iniciar();') < index.indexOf('await exclusivo(arrancar);'));
  // O primeiro atalho não espera janela nascer: as duas já ficam criadas, escondidas.
  assert.ok(index.indexOf('painelRapido.preparar();') < index.indexOf('await exclusivo(arrancar);'));
  assert.ok(index.indexOf('janelaPreenchimento.preparar();') < index.indexOf('await exclusivo(arrancar);'));
  // A tela pega o foco antes de ler a Biblioteca.
  const pedido = index.slice(index.indexOf('async function aoPedirPreenchimento'));
  assert.ok(pedido.indexOf('janelaPreenchimento.abrir(null);') < pedido.indexOf('await carregarBiblioteca('));
  assert.ok(pedido.indexOf('painelRapido.mostrar({ focar: true, forcarFoco: true });') < pedido.indexOf('await carregarBiblioteca('));
});

test('foco forçado (W9): o ajudante de foco, só quando aberto pelo atalho digitado', () => {
  assert.match(principal, /focarJanela\(propria\)\.then\(/);
  const painel = ler('src', 'main', 'painelRapido.js');
  assert.match(painel, /if \(forcarFoco\) \{\s*focarJanela\(propria\)\.then\(/);
  assert.match(painel, /mostrar\(\{ focar: true, forcarFoco: true \}\)/);
  assert.doesNotMatch(principal + painel, /propria\.minimize\(\);\s*propria\.restore\(\)/, 'minimizar/restaurar não resolvia e piscava');
  assert.equal((index.match(/focarJanela: \(janela\) => focador\.focar\(janela\)/g) || []).length, 2);
  assert.match(index, /focador\.iniciar\(\);/);
  assert.match(index, /focador\.parar\(\);/);
  // O clique no ícone e o Alt+Espaço continuam sem forçar.
  assert.doesNotMatch(index.slice(0, index.indexOf('async function aoPedirPreenchimento')), /forcarFoco/);
  assert.match(index, /canalPreenchimento\.parar\(\);/);
  assert.match(index, /if \(janelaPreenchimento\) janelaPreenchimento\.destruir\(\);/);
});
