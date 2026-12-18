'use strict';
// Cada cenário roda em um processo novo, sem motor e sem dados do aplicativo instalado.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises'), path = require('node:path'), assert = require('node:assert/strict');
const { criarCaminhos } = require('../../src/main/caminhos');
const { criarPerfil } = require('../../src/main/perfil');
const raiz = path.resolve(__dirname, '../..'), caso = process.argv[2] || 'novo';
const dados = path.join(raiz, 'tmp/ensaio-pastas/dados-abertura-' + process.pid);
app.setPath('userData', dados); app.setPath('sessionData', path.join(dados, 'sessao')); app.on('window-all-closed', () => {});
const avaliar = (w, f) => w.webContents.executeJavaScript('(' + f.toString() + ')()');
async function esperar(w, secao) {
  for (let i = 0; i < 200; i++) {
    const atual = await avaliar(w, () => window.CDSPComum?.secaoAtiva());
    if (atual === secao) return;
    await new Promise(r => setTimeout(r, 25));
  }
  throw Error('Não abriu em ' + secao);
}
app.whenReady().then(async () => {
  let codigo = 0;
  try {
    const c = criarCaminhos({ empacotado: false, appPath: raiz, userData: dados });
    await fs.mkdir(c.dados, { recursive: true });
    if (caso !== 'novo') {
      const anterior = criarPerfil({ arquivo: c.perfil });
      assert(anterior.salvar({ funcao: 'Triagem', setores: ['terapias', 'medicamentos'], lembrar: true }).ok);
      if (caso === 'temporario') assert(anterior.salvar({ funcao: 'Minutação', setores: ['procedimentos'], lembrar: false }).ok);
      if (caso === 'corrompido') await fs.writeFile(c.perfil, '{inválido');
    }
    const perfil = criarPerfil({ arquivo: c.perfil });
    const { criarJanelaPrincipal } = require('../../src/main/janelaPrincipal');
    const ctrl = criarJanelaPrincipal({ caminhos: c, perfil, log: { info() {}, aviso() {}, erro() {} }, obterConfig: () => ({}),
      salvarConfig: async () => ({ ok: true }), aplicador: {}, obterAplicadoEm: () => null });
    const w = ctrl.abrir(); w.show = () => {}; w.focus = () => {}; w.webContents.setBackgroundThrottling(false);
    await new Promise(r => w.webContents.isLoading() ? w.webContents.once('did-finish-load', r) : r());
    await esperar(w, caso === 'lembrado' ? 'biblioteca' : 'perfil');
    assert(await avaliar(w, () => !!document.querySelector('#menu-perfil')));
    if (caso === 'lembrado') {
      assert.deepEqual(perfil.ler().perfil, { funcao: 'Triagem', setores: ['terapias', 'medicamentos'], lembrar: true });
    }
    await avaliar(w, () => document.querySelector('#menu-meu-uso').click());
    ctrl.abrir(); await esperar(w, 'meu-uso'); // Voltar à janela não reinicia a escolha.
    ctrl.abrir('configuracoes'); await esperar(w, 'configuracoes'); // Ações explícitas prevalecem.
    await fs.mkdir(path.join(raiz, 'tmp/perfis'), { recursive: true });
    const resultado = { ok: true, caso, inicial: caso === 'lembrado' ? 'biblioteca' : 'perfil', reabertura: 'meu-uso', explicita: 'configuracoes' };
    await fs.writeFile(path.join(raiz, 'tmp/perfis/abertura-' + caso + '.json'), JSON.stringify(resultado, null, 2));
    console.log(JSON.stringify(resultado));
  } catch (erro) { codigo = 1; console.error(erro); }
  finally { BrowserWindow.getAllWindows().forEach(w => w.destroy()); app.exit(codigo); }
});
