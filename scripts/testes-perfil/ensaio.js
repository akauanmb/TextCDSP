'use strict';
// Duas janelas e IPC reais, acervo fictício e dados isolados. Não inicia o Espanso.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises'), path = require('node:path'), assert = require('node:assert/strict');
const { criarCaminhos } = require('../../src/main/caminhos');
const { criarPerfil } = require('../../src/main/perfil');
const B = require('../../src/main/biblioteca');
const raiz = path.resolve(__dirname, '../..'), pasta = path.join(raiz, 'tmp/ensaio-pastas/dados-perfil-' + process.pid);
const saida = path.join(raiz, 'tmp/perfis');
app.setPath('userData', pasta); app.setPath('sessionData', path.join(pasta, 'sessao')); app.on('window-all-closed', () => {});
const avaliar = (w, f, ...args) => w.webContents.executeJavaScript('(' + f.toString() + ')(...' + JSON.stringify(args) + ')');
async function esperar(w, f) { for (let i = 0; i < 200; i++) { try { if (await avaliar(w, f)) return; } catch {} await new Promise(r => setTimeout(r, 25)); } throw Error('Estado não atingido: ' + f); }
const clicar = (w, s) => avaliar(w, s => { const e = document.querySelector(s); if (!e) throw Error(s); e.click(); }, s);
const mudar = (w, id, v) => avaliar(w, (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, id, v);
const api = (w, m, p) => avaliar(w, (m, p) => window.textcdsp[m](p), m, p);

app.whenReady().then(async () => {
  let codigo = 0, principal, painel; const verificacoes = [], erros = [];
  try {
    await fs.mkdir(saida, { recursive: true });
    const c = criarCaminhos({ empacotado: false, appPath: raiz, userData: pasta });
    await fs.mkdir(c.oficialEmUso, { recursive: true }); await fs.mkdir(path.dirname(c.pessoalYml), { recursive: true });
    const html = '<h2 style="border-top:1px solid #000000;border-bottom:1px solid #000000"><span style="font-family:Times New Roman;font-size:12pt">Título</span></h2><p style="margin-left:36pt;text-align:justify">Ministério Público</p>';
    for (const [nome, trigger] of [['Medicamentos', ';med'], ['Terapias', ';ter'], ['Procedimentos', ';proc'], ['Geral', ';geral']]) {
      await fs.writeFile(path.join(c.oficialEmUso, 'CDSP - ' + nome + '.yml'), 'matches:\n - trigger: ' + JSON.stringify(trigger) + '\n   label: Ministério Público ' + nome + '\n   html: ' + JSON.stringify(html) + '\n');
    }
    await fs.writeFile(c.pessoalYml, 'matches:\n - trigger: ";meu"\n   label: Meu pessoal\n   replace: Ministério Público pessoal\n');
    const lista = await B.carregarBiblioteca(c), proc = lista.snippets.find(s => s.trigger === ';proc');
    assert((await B.alternarFavorito(c, { id: proc.id })).ok);
    assert((await B.alternarFavorito(c, { chave: 'arquivo:CDSP - Procedimentos' })).ok);
    const favoritosAntes = await fs.readFile(c.favoritos, 'utf8');
    const golden = await B.prepararCopia(c, { id: proc.id, modo: 'texto' });
    const log = { info() {}, aviso() {}, erro() {} };
    let ctrl, rapido;
    const perfil = criarPerfil({ arquivo: c.perfil, log, aoMudar: () => rapido?.notificarPerfil() });
    ctrl = require('../../src/main/janelaPrincipal').criarJanelaPrincipal({ caminhos: c, log, perfil, obterConfig: () => ({}),
      salvarConfig: async () => ({ ok: true }), aplicador: {}, obterAplicadoEm: () => null });
    principal = ctrl.abrir('biblioteca'); principal.show = () => {}; principal.focus = () => {};
    rapido = require('../../src/main/painelRapido').criarPainelRapido({ caminhos: c, log, obterPerfil: () => perfil.ler().perfil,
      obterPosicaoIcone: () => null, listar: () => B.carregarBiblioteca(c), obterFavoritosExpandidos: () => true,
      definirFavoritosExpandidos() {}, aoRecolher() {}, aoAbrirCompleto() {}, inserir: async () => ({ ok: true }), copiar: async () => ({ ok: true }) });
    rapido.preparar(); painel = BrowserWindow.getAllWindows().find(w => w !== principal);
    for (const w of [principal, painel]) { w.webContents.setBackgroundThrottling(false); w.webContents.on('console-message', (_, ...args) => { const t = args.join(' '); if (t.includes('Uncaught')) erros.push(t); }); }
    await esperar(principal, () => document.querySelector('#perfil-resumo-menu').textContent.includes('Toda a CDSP'));
    await esperar(painel, () => document.querySelector('#total-favoritos').textContent === '2');
    await clicar(principal, '#menu-perfil');
    await esperar(principal, () => !document.querySelector('#secao-perfil').hidden);
    await clicar(principal, '[data-perfil-setor="medicamentos"]'); await clicar(principal, '[data-perfil-setor="terapias"]');
    await mudar(principal, 'perfil-funcao', 'Minutação'); await clicar(principal, '#perfil-lembrar'); await clicar(principal, '#perfil-aplicar');
    await esperar(principal, () => document.querySelector('#perfil-mensagem').textContent.startsWith('Perfil aplicado.'));
    assert.deepEqual(perfil.ler().perfil, { funcao: 'Minutação', setores: ['medicamentos', 'terapias'], lembrar: true });
    assert.deepEqual(criarPerfil({ arquivo: c.perfil }).ler().perfil, perfil.ler().perfil);
    verificacoes.push('Meu perfil seleciona múltiplos subsetores e função; lembrar restaura em nova instância');
    await esperar(principal, () => window.CDSPComum.secaoAtiva() === 'biblioteca');
    await mudar(principal, 'busca', 'Minsterio Publico');
    await esperar(principal, () => document.querySelector('#total-resultados').textContent === '4 resultados');
    assert(!await avaliar(principal, () => document.querySelector('#lista').textContent.includes(';proc')));
    await esperar(painel, () => !document.querySelector('#perfil-resumo-rapido').hidden);
    await mudar(painel, 'busca', 'Minsterio Publico');
    await esperar(painel, () => document.querySelectorAll('#resultados [role="option"]').length === 4);
    assert(!await avaliar(painel, () => document.querySelector('#resultados').textContent.includes(';proc')));
    verificacoes.push('Biblioteca e painel aplicam união de Medicamentos/Terapias, preservam comuns e pessoais e toleram erros');
    await mudar(principal, 'busca', ''); await clicar(principal, '#expandir-todos');
    assert(await avaliar(principal, () => document.querySelector('#lista').textContent.includes(';proc')));
    await avaliar(principal, () => {
      const ref = [...document.querySelectorAll('#lista [data-chave]')].find(e => e.dataset.chave.includes(':favoritos/') && e.dataset.chave.endsWith('arquivo:CDSP - Procedimentos'));
      if (!ref) throw Error('Referência da pasta favorita não encontrada'); ref.click();
    });
    await avaliar(principal, () => [...document.querySelectorAll('#painel button')].find(b => b.textContent === 'Abrir pasta de origem').click());
    await esperar(principal, () => !document.querySelector('#retorno-meu-uso').hidden);
    assert(await avaliar(principal, () => document.querySelector('#lista [data-chave="arquivo:CDSP - Procedimentos"]')));
    await clicar(principal, '#restaurar-busca-uso');
    assert(!await avaliar(principal, () => !!document.querySelector('#lista [data-chave="arquivo:CDSP - Procedimentos"]')));
    const aberto = await avaliar(principal, id => window.CDSPBiblioteca.abrirDoUso(id), proc.id);
    assert(aberto.ok);
    assert.equal(await avaliar(principal, () => document.querySelector('#lista [aria-selected="true"]').dataset.chave), 'snippet:' + proc.id);
    await clicar(principal, '#restaurar-busca-uso');
    verificacoes.push('Abrir origem de pasta favorita ou item de Meu uso fora do perfil preserva e restaura o contexto anterior');
    await mudar(painel, 'busca', '');
    assert(await avaliar(painel, () => document.querySelector('#favoritos').textContent.includes(';proc')));
    await clicar(painel, '#favoritos .item-pasta');
    await esperar(painel, () => document.querySelector('#resultados').textContent.includes(';proc'));
    assert.equal(await fs.readFile(c.favoritos, 'utf8'), favoritosAntes);
    assert.deepEqual(await B.prepararCopia(c, { id: proc.id, modo: 'texto' }), golden);
    verificacoes.push('Favoritos de snippet e pasta de outro setor permanecem acessíveis, na ordem original; HTML e cópia intactos');
    await clicar(painel, '#limpar-filtros-rapido');
    await mudar(painel, 'busca', 'Ministério Público');
    assert.equal(await avaliar(painel, () => document.querySelectorAll('#resultados [role="option"]').length), 4);
    await mudar(painel, 'busca', '');
    verificacoes.push('Limpar filtros encerra acesso à pasta favorita externa e retoma o escopo do perfil');
    await api(principal, 'salvarPerfil', { funcao: 'Geral', setores: [], lembrar: false });
    await esperar(painel, () => document.querySelector('#perfil-resumo-rapido').hidden);
    await clicar(principal, '#menu-perfil');
    await esperar(principal, () => document.querySelector('#perfil-todos').checked && !document.querySelector('#perfil-lembrar').checked);
    assert.deepEqual(criarPerfil({ arquivo: c.perfil }).ler().perfil, { funcao: 'Geral', setores: [], lembrar: false });
    await clicar(painel, '#todas-pastas');
    await mudar(painel, 'busca', 'Ministério Público');
    await esperar(painel, () => document.querySelectorAll('#resultados [role="option"]').length === 5);
    assert.equal((await api(principal, 'salvarPerfil', { funcao: 'Geral', setores: ['inválido'], lembrar: true })).ok, false);
    verificacoes.push('Toda a CDSP reabre acervo; desmarcar lembrar remove preferência anterior; pedido inválido recusado');
    await clicar(principal, '[data-perfil-setor="medicamentos"]'); await clicar(principal, '#perfil-aplicar');
    await esperar(principal, () => document.querySelector('#perfil-mensagem').textContent.includes('somente nesta sessão'));
    assert.deepEqual(perfil.ler().perfil.setores, ['medicamentos']);
    assert.deepEqual(criarPerfil({ arquivo: c.perfil }).ler().perfil.setores, []);
    await esperar(principal, () => window.CDSPComum.secaoAtiva() === 'biblioteca');
    verificacoes.push('Aplicar perfil com ou sem lembrar abre a Biblioteca automaticamente, com a seleção já aplicada');
    verificacoes.push('Seleção temporária funciona na sessão e não reaparece em nova instância');
    await clicar(principal, '#menu-perfil');
    await esperar(principal, () => document.querySelector('[data-perfil-setor="medicamentos"]').checked);
    await fs.mkdir(c.perfil + '.tmp');
    await clicar(principal, '#perfil-aplicar');
    await esperar(principal, () => document.querySelector('#perfil-mensagem').textContent.includes('Não foi possível salvar o perfil'));
    assert.equal(await avaliar(principal, () => window.CDSPComum.secaoAtiva()), 'perfil');
    await fs.rmdir(c.perfil + '.tmp');
    verificacoes.push('Falha ao salvar mantém Meu perfil aberto e preserva seleção e favoritos');
    await avaliar(principal, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await fs.writeFile(path.join(saida, 'meu-perfil.png'), (await principal.webContents.capturePage()).toPNG());
    await painel.webContents.executeJavaScript("document.querySelector('#busca').value = ''; document.querySelector('#busca').dispatchEvent(new Event('input'))");
    painel.setContentSize(280, 360);
    assert(await avaliar(painel, () => document.querySelector('footer').getBoundingClientRect().bottom <= innerHeight + 1));
    await fs.writeFile(path.join(saida, 'painel-280.png'), (await painel.webContents.capturePage()).toPNG());
    verificacoes.push('Resumo discreto do perfil conserva painel utilizável em 280 × 360');
    const externa = new BrowserWindow({ show: false, webPreferences: { preload: c.preloadPrincipal, sandbox: true, contextIsolation: true } });
    await externa.loadFile(path.join(raiz, 'src/renderer/icone/index.html'));
    assert(await avaliar(externa, async () => { try { await window.textcdsp.salvarPerfil({ funcao: 'Geral', setores: [], lembrar: false }); return false; } catch { return true; } }));
    externa.destroy(); verificacoes.push('IPC de alteração do perfil recusa outra janela');
    assert.deepEqual(erros, []);
    await fs.writeFile(path.join(saida, 'resultado.json'), JSON.stringify({ ok: true, verificacoes }, null, 2));
    console.log(JSON.stringify({ ok: true, verificacoes }, null, 2));
  } catch (erro) { codigo = 1; console.error(erro); await fs.writeFile(path.join(saida, 'resultado.json'), JSON.stringify({ ok: false, verificacoes, erro: String(erro.stack), erros }, null, 2)); }
  finally { BrowserWindow.getAllWindows().forEach(w => w.destroy()); app.exit(codigo); }
});
