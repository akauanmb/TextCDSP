'use strict';
// Páginas, preloads e persistência reais em perfil isolado; sem Espanso ou clipboard.
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs/promises'), path = require('node:path'), assert = require('node:assert/strict');
const B = require('../../src/main/biblioteca'), P = require('../../src/main/pastas');
const F = require('../../src/shared/favoritos');
const { montarListaDoPainel } = require('../../src/shared/painelRapido');
const { criarCaminhos } = require('../../src/main/caminhos');
const { criarAplicadorDeOficiais } = require('../../src/main/aplicacaoOficiais');
const raiz = path.resolve(__dirname, '../..'), saida = path.join(raiz, 'tmp/pastas-favoritas');
const dados = path.join(raiz, 'tmp/ensaio-pastas/dados-favoritos-' + process.pid);
app.setPath('userData', dados); app.setPath('sessionData', path.join(dados, 'sessao'));
app.on('window-all-closed', () => {});
const avaliar = (w, f, ...args) => w.webContents.executeJavaScript('(' + f.toString() + ')(...' + JSON.stringify(args) + ')');
async function esperar(w, f) {
  for (let i = 0; i < 150; i++) { if (await avaliar(w, f)) return; await new Promise(r => setTimeout(r, 20)); }
  throw Error('Estado não atingido: ' + f);
}
const clicar = (w, seletor) => avaliar(w, s => { const e = document.querySelector(s); if (!e) throw Error(s); e.click(); }, seletor);
const mudar = (w, id, valor) => avaliar(w, (id, valor) => {
  const temporaria = !!document.querySelector('#tela-filtros') && id.startsWith('filtro-');
  if (temporaria && !document.querySelector('#tela-filtros').open) document.querySelector('#abrir-filtros').click();
  const e = document.getElementById(id); e.value = valor; e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  if (temporaria) document.querySelector('#filtros-aplicar').click();
}, id, valor);

app.whenReady().then(async () => {
  let codigo = 0; const verificacoes = [], erros = [], acoes = [], janelas = [];
  try {
    await fs.mkdir(saida, { recursive: true });
    const c = criarCaminhos({ empacotado: false, appPath: raiz, userData: dados });
    c.snippetsEmbutidos = path.join(dados, 'fonte'); c.docsNativos = path.join(dados, 'nativos');
    await fs.mkdir(path.join(c.snippetsEmbutidos, 'Tópicos/Terapias'), { recursive: true });
    await fs.mkdir(c.docsNativos, { recursive: true }); await fs.mkdir(path.dirname(c.pessoalYml), { recursive: true });
    const arquivo = 'Tópicos/Terapias/Atalhos.yml';
    await fs.writeFile(path.join(c.snippetsEmbutidos, arquivo), 'matches:\n - trigger: ";aba"\n   label: Ministério Público ABA\n   replace: Texto ABA\n - trigger: ";geral"\n   label: Ministério Público geral\n   replace: Texto geral\n');
    await fs.writeFile(c.pessoalYml, 'matches:\n - trigger: ";meu"\n   label: Meu favorito\n   replace: Meu texto\n');
    await fs.writeFile(c.favoritos, JSON.stringify({ versao: 1, favoritos: [{ arquivo: 'pessoal.yml', trigger: ';meu' }, { arquivo, trigger: ';aba' }] }));
    const itens = [';aba', ';geral'].map(trigger => ({ arquivo, trigger, pastaBiblioteca: trigger === ';aba' ? 'Tópicos/Terapias/ABA' : 'Tópicos/Terapias', guia: 'a'.repeat(32), htmlSha256: 'b'.repeat(64), inicio: 0, fim: 5, tituloPosicao: null }));
    await fs.writeFile(path.join(c.docsNativos, 'indice.json'), JSON.stringify({ versao: 1, itens, pastasBiblioteca: ['Tópicos/Terapias', 'Tópicos/Terapias/ABA', 'Tópicos/Terapias/Vazia'] }));
    const aplicador = criarAplicadorDeOficiais({ caminhos: c, obterConfig: () => ({}), log: { info() {}, erro() {}, aviso() {} } });
    assert.equal((await aplicador.aplicar()).status, 'atualizado');
    const deps = { reaplicar: () => aplicador.reaplicarAjustes(), executar: t => aplicador.alterarBiblioteca(t) };
    const notificar = () => { for (const w of janelas) w.webContents.send(w.tipo === 'rapido' ? 'rapido:mostrado' : 'biblioteca:mudou', { focar: false }); };
    ipcMain.handle('biblioteca:listar', () => B.carregarBiblioteca(c));
    ipcMain.handle('rapido:listar', async () => ({ ...montarListaDoPainel(await B.carregarBiblioteca(c)), favoritosExpandidos: true }));
    for (const canal of ['favoritos:alternar', 'rapido:favoritar']) ipcMain.handle(canal, async (_, p) => { const r = await B.alternarFavorito(c, p); if (r.ok) notificar(); return r; });
    ipcMain.handle('favoritos:limpar', async () => { const r = await B.limparFavoritos(c); notificar(); return r; });
    for (const canal of ['rapido:inserir', 'rapido:copiar', 'biblioteca:inserir', 'biblioteca:copiar']) ipcMain.handle(canal, (_, p) => { acoes.push({ canal, ...p }); return { ok: true }; });
    ipcMain.handle('config:ler', () => ({})); ipcMain.handle('oficial:ajustes', () => ({ ajustes: [] }));
    ipcMain.handle('pastas:listar-removidas', () => P.listarPastasRemovidas(c));
    ipcMain.handle('rapido:favoritos-expandido', () => ({ ok: true }));
    async function abrir(tipo) {
      const w = new BrowserWindow({ show: false, width: tipo === 'rapido' ? 360 : 1100, height: tipo === 'rapido' ? 470 : 780, useContentSize: true,
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, preload: path.join(raiz, 'src/preload', tipo + '.js') } });
      w.tipo = tipo; janelas.push(w);
      w.webContents.on('console-message', (_, ...args) => { const texto = args.join(' '); if (texto.includes('Uncaught')) erros.push(texto); });
      await w.loadFile(path.join(raiz, 'src/renderer', tipo, 'index.html')); return w;
    }
    const w = await abrir('principal');
    await esperar(w, () => document.querySelector('[data-chave="pasta:Tópicos"]'));
    await clicar(w, '[data-chave="pasta:Tópicos"]');
    await clicar(w, '[data-chave="pasta:Tópicos/Terapias"] .estrela');
    await esperar(w, () => document.querySelector('[data-chave="pasta:Tópicos/Terapias"] .estrela[aria-pressed="true"]'));
    const salvos = async () => F.lerFavoritos(await fs.readFile(c.favoritos, 'utf8')).favoritos;
    assert.deepEqual((await salvos()).slice(0, 2).map(f => f.trigger), [';meu', ';aba']);
    verificacoes.push('Migração v1 preserva favoritos e ordem; estrela da pasta grava referência v2');
    await clicar(w, '[data-chave="pasta::favoritos"]');
    const ref = '[data-chave="pasta::favoritos/pasta:Tópicos/Terapias"]';
    await clicar(w, ref);
    assert.equal(await avaliar(w, () => !!document.querySelector('#remover-pasta')), false);
    assert(await avaliar(w, () => [...document.querySelectorAll('#lista [data-chave]')].some(e => e.dataset.chave.includes(':favoritos/') && e.textContent.includes('Vazia'))));
    await clicar(w, ref + ' .estrela');
    await esperar(w, () => !document.querySelector('[data-chave="pasta::favoritos/pasta:Tópicos/Terapias"]'));
    await clicar(w, '[data-chave="pasta:Tópicos/Terapias"] .estrela');
    await esperar(w, () => document.querySelector('[data-chave="pasta::favoritos/pasta:Tópicos/Terapias"]'));
    await clicar(w, ref);
    await avaliar(w, () => [...document.querySelectorAll('button')].find(b => b.textContent === 'Abrir pasta de origem').click());
    assert.equal(await avaliar(w, () => document.querySelector('#lista [aria-selected="true"]').dataset.chave), 'pasta:Tópicos/Terapias');
    await avaliar(w, () => document.querySelector('#lista').dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, bubbles: true, cancelable: true })));
    await esperar(w, () => document.querySelector('[data-chave="pasta:Tópicos/Terapias"] .estrela[aria-pressed="false"]'));
    await avaliar(w, () => document.querySelector('#lista').dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, bubbles: true, cancelable: true })));
    await esperar(w, () => document.querySelector('[data-chave="pasta:Tópicos/Terapias"] .estrela[aria-pressed="true"]'));
    await clicar(w, '[data-chave="pasta:Tópicos/Terapias/ABA"] .estrela');
    await esperar(w, () => document.querySelector('[data-chave="pasta:Tópicos/Terapias/ABA"] .estrela[aria-pressed="true"]'));
    verificacoes.push('Favoritos expansíveis incluem subpastas e vazias; referência abre origem e não oferece remover original');

    const q = await abrir('rapido');
    await esperar(q, () => document.querySelectorAll('#favoritos [role="option"]').length === 4);
    await clicar(q, '#abrir-filtros');
    assert.equal(await avaliar(q, () => document.querySelectorAll('#filtro-pasta optgroup[label="Pastas favoritas"] option').length), 2);
    await clicar(q, '#filtros-cancelar');
    await clicar(q, '#favoritos [data-id="pasta:pasta:Tópicos/Terapias"]');
    await clicar(q, '#abrir-filtros');
    assert.equal(await avaliar(q, () => document.querySelector('#filtro-pasta').value), 'Tópicos/Terapias');
    await clicar(q, '#filtros-cancelar');
    assert.equal(await avaliar(q, () => document.querySelectorAll('#resultados .item-pasta').length), 2);
    assert.equal(await avaliar(q, () => [...document.querySelectorAll('#resultados .item-pasta button')].some(b => ['Inserir', 'Copiar'].includes(b.textContent))), false);
    await avaliar(q, () => document.querySelector('#busca').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
    await clicar(q, '#abrir-filtros');
    assert.equal(await avaliar(q, () => document.querySelector('#filtro-pasta').value), 'Tópicos/Terapias/ABA');
    await clicar(q, '#filtros-cancelar');
    assert.equal(acoes.length, 0);
    await avaliar(q, () => document.querySelector('#busca').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
    for (let i = 0; i < 100 && !acoes.length; i++) await new Promise(r => setTimeout(r, 20));
    const aba = (await B.carregarBiblioteca(c)).snippets.find(s => s.trigger === ';aba');
    assert.equal(acoes.at(-1).id, aba.id);
    verificacoes.push('Painel abre pastas e subpastas por clique/Enter; inserção usa somente ID do snippet original');
    await clicar(q, '#voltar-pasta');
    await mudar(q, 'busca', 'Minsterio Publico');
    assert.equal(await avaliar(q, () => document.querySelectorAll('#resultados [role="option"]').length), 2);
    await mudar(q, 'filtro-pasta', 'Tópicos/Terapias/ABA');
    assert.equal(await avaliar(q, () => document.querySelector('#busca').value), 'Minsterio Publico');
    assert.equal(await avaliar(q, () => document.querySelectorAll('#resultados [role="option"]').length), 1);
    await clicar(q, '#todas-pastas');
    assert.equal(await avaliar(q, () => document.querySelector('#busca').value), 'Minsterio Publico');
    verificacoes.push('Busca aproximada sem duplicação; pastas favoritas acessíveis no filtro e consulta preservada');
    await mudar(q, 'busca', ''); await mudar(q, 'filtro-pasta', 'Tópicos/Terapias/Vazia');
    assert.equal(await avaliar(q, () => document.querySelectorAll('#resultados [role="option"]').length), 0);
    await mudar(q, 'filtro-pasta', 'Tópicos/Terapias');
    await clicar(q, '#favoritar-pasta');
    await esperar(q, () => document.querySelector('#favoritar-pasta').getAttribute('aria-pressed') === 'false');
    assert.equal((await salvos()).length, 3);
    assert((await salvos()).some(f => f.chave === 'pasta:Tópicos/Terapias/ABA'));
    await clicar(q, '#favoritar-pasta');
    await esperar(q, () => document.querySelector('#favoritar-pasta').getAttribute('aria-pressed') === 'true');
    verificacoes.push('Pasta vazia navegável; desfavoritar pai mantém subpasta e snippets explícitos');

    const antes = await salvos();
    const previa = await P.prepararRemocao(c, { chave: 'pasta:Tópicos/Terapias' });
    assert((await P.removerPasta(c, { chave: previa.chave, token: previa.token }, deps)).ok); notificar();
    await esperar(q, () => document.querySelector('#quantidade-filtros').hidden);
    await esperar(q, () => document.querySelectorAll('#favoritos [role="option"]').length === 1);
    assert.deepEqual(await salvos(), antes);
    const removidas = await P.listarPastasRemovidas(c);
    assert((await P.restaurarPasta(c, { id: removidas.pastas[0].id }, deps)).ok); notificar();
    await esperar(q, () => document.querySelectorAll('#favoritos [role="option"]').length === 4);
    verificacoes.push('Remover oculta referências; restauração recupera estrutura e favoritos automaticamente');

    for (const [janela, nome] of [[w, 'biblioteca'], [q, 'painel']]) {
      await avaliar(janela, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      await fs.writeFile(path.join(saida, nome + '.png'), (await janela.webContents.capturePage()).toPNG());
    }
    q.setContentSize(280, 360); await mudar(q, 'filtro-pasta', 'Tópicos/Terapias');
    assert(await avaliar(q, () => document.querySelector('footer').getBoundingClientRect().bottom <= innerHeight + 1));
    assert(await avaliar(q, () => document.querySelector('#navegacao-pasta').getBoundingClientRect().right <= innerWidth));
    verificacoes.push('Navegação cabe no painel mínimo de 280 × 360');
    await B.limparFavoritos(c); notificar();
    await esperar(q, () => document.querySelectorAll('#favoritos [role="option"]').length === 0);
    assert.equal((await B.carregarBiblioteca(c)).snippets.length, 3);
    assert.deepEqual(erros, []); verificacoes.push('Limpar favoritos preserva originais; nenhuma exceção nas páginas');
    console.log(JSON.stringify({ ok: true, verificacoes }, null, 2));
    await fs.writeFile(path.join(saida, 'resultado.json'), JSON.stringify({ ok: true, verificacoes }, null, 2));
  } catch (e) { codigo = 1; console.error(e); }
  finally { for (const w of janelas) w.destroy(); app.exit(codigo); }
});
