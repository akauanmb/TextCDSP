'use strict';
// DOM real, acervo fictício, janelas ocultas e nenhum acesso ao perfil instalado.
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs/promises'), path = require('node:path');
const P = require('../../src/shared/painelRapido');
const raiz = path.resolve(__dirname, '../..'), etapa = process.argv[2] || 'depois';
const dados = path.join(raiz, 'tmp/ensaio-pastas/dados-desempenho-interface-' + process.pid);
app.setPath('userData', dados); app.setPath('sessionData', path.join(dados, 'sessao')); app.on('window-all-closed', () => {});
let quantidade = 1000, perfil = { funcao: 'Geral', setores: [], lembrar: false }, leituras = 0;
const catalogo = () => ({ versaoCatalogo: quantidade, perfil, prefixosTrigger: [';'], favoritos: ['0'], ordem: {}, snippets: Array.from({ length: quantidade }, (_, n) => ({
  id: String(n), trigger: ';n' + n, label: 'Competência — tópico de conferência ' + n, categoria: 'Tópicos/Medicamentos/Atalhos', pasta: 'Tópicos/Medicamentos', arquivo: 'Tópicos/Medicamentos.yml',
  origem: 'oficial', tipo: 'texto', formato: 'replace', editavel: true, preenchivel: true, favorito: n === 0, campos: [],
  preview: 'Texto fictício de competência', previewCompleto: 'Texto fictício de competência', filtros: { tipo: 'topicos', pecas: [], classificacaoPeca: 'sem', guia: { id: ':sem-guia', nome: 'Sem guia' } },
})) });
ipcMain.handle('biblioteca:listar', async () => { leituras++; await new Promise(r => setTimeout(r, 25)); return catalogo(); });
ipcMain.handle('rapido:listar', () => ({ ...P.montarListaDoPainel(catalogo()), favoritosExpandidos: true }));
ipcMain.handle('perfil:ler', () => ({ perfil }));
ipcMain.handle('perfil:salvar', (evento, novo) => { perfil = novo; evento.sender.send('biblioteca:mudou'); return { ok: true, perfil }; });
for (const canal of ['config:ler', 'oficial:ajustes', 'pastas:listar-removidas']) ipcMain.handle(canal, () => ({}));
ipcMain.handle('rapido:resumos', () => ({ ok: true, resumos: [] }));
ipcMain.handle('rapido:favoritos-expandido', () => ({ ok: true }));
const avaliar = (w, f, ...args) => w.webContents.executeJavaScript('(' + f.toString() + ')(...' + JSON.stringify(args) + ')');
async function esperar(w, f) { for (let n = 0; n < 300; n++) { try { if (await avaliar(w, f)) return; } catch {} await new Promise(r => setTimeout(r, 20)); } throw Error('Estado não atingido: ' + f); }
app.whenReady().then(async () => {
  let codigo = 0; const medidas = [];
  try {
    for (const tamanho of [1000, 5000]) {
      quantidade = tamanho; const w = new BrowserWindow({ show: false, width: 1100, height: 720, useContentSize: true,
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, offscreen: true, preload: path.join(raiz, 'src/preload/principal.js') } });
      await w.loadFile(path.join(raiz, 'src/renderer/principal/index.html'));
      await esperar(w, () => !!document.querySelector('#lista [data-chave]'));
      const render = await avaliar(w, async () => {
        const tempos = [], quadro = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        for (const texto of ['competência', 'competencia', 'COMPETENCIA']) {
          const inicio = performance.now(), e = document.querySelector('#busca'); e.value = texto; e.dispatchEvent(new Event('input')); void document.querySelector('#lista').scrollHeight; tempos.push(+(performance.now()-inicio).toFixed(2)); await quadro();
        }
        const lista = document.querySelector('#lista'), primeiro = lista.querySelector('[data-chave]'); let adicionadas = 0;
        const observador = new MutationObserver(m => { for (const evento of m) for (const no of evento.addedNodes) if (no.nodeType === 1 && no.hasAttribute('data-chave')) adicionadas++; });
        observador.observe(lista, { childList: true });
        let acumulado = 0;
        for (let n = 0; n < 5; n++) { const inicio = performance.now(); document.querySelector('#busca').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })); void lista.scrollHeight; acumulado += performance.now()-inicio; await quadro(); }
        const tecladoMs = +acumulado.toFixed(2); observador.disconnect();
        const mantida = primeiro === lista.querySelector('[data-chave="' + primeiro.dataset.chave + '"]');
        const nos = lista.querySelectorAll('[data-chave]').length;
        lista.scrollTop = lista.scrollHeight; lista.dispatchEvent(new Event('scroll')); await quadro();
        return { renderMs: tempos, tecladoCincoMovimentosMs: tecladoMs, linhasAdicionadasAoMover: adicionadas, primeiraLinhaMantida: mantida, nosDOM: nos,
          nosDOMAposRolar: lista.querySelectorAll('[data-chave]').length, totalResultados: document.querySelector('#total-resultados').textContent };
      });
      await avaliar(w, () => document.querySelector('#menu-perfil').click());
      await esperar(w, () => document.querySelector('#perfil-funcao').options.length > 1);
      const antes = leituras;
      await avaliar(w, () => { document.querySelector('#perfil-funcao').value = 'Minutação'; document.querySelector('#perfil-aplicar').click(); });
      await esperar(w, () => !document.querySelector('#secao-biblioteca').hidden);
      medidas.push({ quantidade: tamanho, ...render, leiturasAoAplicarPerfil: leituras - antes }); w.destroy();
    }
    const resultado = { etapa, medidas, metodo: 'Três buscas e cinco movimentos por teclado por tamanho; mede JS/DOM com layout forçado, sem somar a espera pelos quadros. Dados fictícios, mesmo tamanho de janela.' };
    await fs.mkdir(path.join(raiz, 'tmp/interface'), { recursive: true }); await fs.writeFile(path.join(raiz, 'tmp/interface', etapa + '.json'), JSON.stringify(resultado, null, 2));
    console.log(JSON.stringify(resultado, null, 2));
  } catch (erro) { codigo = 1; console.error(erro); }
  finally { BrowserWindow.getAllWindows().forEach(w => w.destroy()); app.exit(codigo); }
});
