'use strict';
// DOM real, acervo fictício, janelas ocultas e nenhum acesso ao perfil instalado.
const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path');
const P = require('../../src/shared/painelRapido');
const raiz = path.resolve(__dirname, '../..');
const dados = path.join(raiz, 'tmp/ensaio-pastas/dados-desempenho-interface-' + process.pid);
app.setPath('userData', dados); app.setPath('sessionData', path.join(dados, 'sessao')); app.on('window-all-closed', () => {});
let quantidade = 5000, perfil = { funcao: 'Geral', setores: [], lembrar: false }, leituras = 0;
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
const avaliar = async (w, f, ...args) => { try { return await w.webContents.executeJavaScript('(' + f.toString() + ')(...' + JSON.stringify(args) + ')'); } catch(e) { console.error('Ao avaliar:', f.toString(), args, verificacoes); throw e; } };
async function esperar(w, f) { for (let n = 0; n < 300; n++) { try { if (await avaliar(w, f)) return; } catch {} await new Promise(r => setTimeout(r, 20)); } throw Error('Estado não atingido: ' + f); }

const ordens = []; ipcMain.handle('ordem:mover', (_, pedido) => { ordens.push(pedido); return { ok: true }; });
const acoes = [], erros = [], verificacoes = [];
for (const acao of ['copiar', 'inserir']) {
  ipcMain.handle('biblioteca:' + acao, (_, pedido) => { acoes.push({ acao, ...pedido }); return { ok: true }; });
  ipcMain.handle('rapido:' + acao, (_, pedido) => { acoes.push({ acao, ...pedido }); return { ok: true }; });
}
ipcMain.handle('uso:listar', () => ({ recentes: [], maisUtilizados: catalogo().snippets.map(s => ({ ...s, podeInserir: true, total: 1, copias: 1, insercoes: 0, ultimoUso: Date.now() })) }));
function janela(tipo) {
  const w = new BrowserWindow({ show: false, width: tipo === 'rapido' ? 360 : 1100, height: tipo === 'rapido' ? 470 : 720,
    useContentSize: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, offscreen: true, preload: path.join(raiz, 'src/preload/' + tipo + '.js') } });
  w.webContents.on('console-message', (_, ...a) => { if (a.join(' ').includes('Uncaught')) erros.push(a.join(' ')); }); return w;
}
const quadro = w => avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const tecla = (w, seletor, key, extra = {}) => avaliar(w, (s, key, extra) => { const e = document.querySelector(s); e.focus(); e.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra })); }, seletor, key, extra);
const busca = (w, texto) => avaliar(w, texto => { const e = document.querySelector('#busca'); e.value = texto; e.dispatchEvent(new Event('input')); }, texto);
app.whenReady().then(async () => {
  let codigo = 0;
  try {
    const w = janela('principal'); await w.loadFile(path.join(raiz, 'src/renderer/principal/index.html'));
    await esperar(w, () => !!document.querySelector('#lista [data-chave]'));
    await avaliar(w, () => document.querySelector('#menu-biblioteca').click());
    await busca(w, 'competencia'); await quadro(w);
    assert.equal(await avaliar(w, () => document.querySelector('#lista').dataset.totalItens), '5000');
    assert((await avaliar(w, () => document.querySelectorAll('#lista [data-chave]').length)) < 30);
    verificacoes.push('5.000 resultados lógicos e menos de 30 linhas montadas');
    await tecla(w, '#lista', 'End'); await quadro(w);
    assert.equal(await avaliar(w, () => document.querySelector('#lista [aria-selected="true"]').getAttribute('aria-posinset')), '5000');
    assert(await avaliar(w, () => { const r = document.querySelector('#lista [aria-selected="true"]').getBoundingClientRect(), v = document.querySelector('#lista').getBoundingClientRect(); return r.bottom <= v.bottom + 2 && r.top >= v.top - 2; }));
    verificacoes.push('End monta e revela o último resultado sem depender do DOM anterior');
    const marcado = await avaliar(w, () => document.querySelector('#lista [aria-selected="true"]').dataset.chave.slice(8));
    await tecla(w, '#lista', 'Enter'); await esperar(w, () => document.querySelector('#painel').textContent.includes('copiado'));
    assert.equal(acoes.at(-1).id, marcado);
    await tecla(w, '#lista', 'Enter', { ctrlKey: true }); await new Promise(r => setTimeout(r, 80)); assert.equal(acoes.at(-1).id, marcado); assert.equal(acoes.at(-1).acao, 'inserir');
    verificacoes.push('Enter e Ctrl+Enter usam o ID original de um resultado fora da primeira janela');
    await tecla(w, '#lista', 'Home'); await tecla(w, '#lista', 'PageDown'); await quadro(w);
    assert.notEqual(await avaliar(w, () => document.querySelector('#lista [aria-selected="true"]').getAttribute('aria-posinset')), '1');
    await tecla(w, '#lista', 'PageUp'); await tecla(w, '#lista', 'Home');
    assert.equal(await avaliar(w, () => document.querySelector('#lista [aria-selected="true"]').getAttribute('aria-posinset')), '1');
    verificacoes.push('Home e PageUp/PageDown navegam pela coleção completa');
    const foco = await avaliar(w, async () => {
      const e = document.querySelector('#lista button.estrela'); e.focus(); const no = e.closest('[data-chave]');
      document.querySelector('#lista').scrollTop = 100000; document.querySelector('#lista').dispatchEvent(new Event('scroll'));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { mantido: document.activeElement === e && no.isConnected, quantidade: document.querySelectorAll('#lista [data-chave]').length };
    }); assert(foco.mantido); assert(foco.quantidade < 30);
    verificacoes.push('Botão focado fica preservado durante rolagem, com DOM limitado');
    await tecla(w, '#lista', 'End'); w.setContentSize(760, 500); await quadro(w);
    assert(await avaliar(w, () => !!document.getElementById(document.querySelector('#lista').getAttribute('aria-activedescendant'))));
    verificacoes.push('Redimensionamento mantém o descendente ativo acessível');

    await busca(w, ''); await avaliar(w, () => document.querySelector('#expandir-todos').click()); await tecla(w, '#lista', 'End'); await quadro(w);
    await tecla(w, '#lista', 'ArrowUp', { altKey: true }); await new Promise(r => setTimeout(r, 80));
    assert.equal(ordens.at(-1).filhos.length, 5000);
    verificacoes.push('Alt+seta reordena entre todos os irmãos, incluindo os não montados');
    const arraste = await avaliar(w, async () => {
      const raiz = document.querySelector('#lista'), origem = raiz.querySelector('[aria-selected="true"]');
      origem.querySelector('.alca').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      const dataTransfer = new DataTransfer(); origem.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }));
      const antes = raiz.scrollTop, caixa = raiz.getBoundingClientRect();
      origem.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer, clientY: caixa.top + 2 }));
      await new Promise(r => setTimeout(r, 120));
      const r = { preservado: origem.isConnected, rolou: raiz.scrollTop < antes };
      origem.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer })); return r;
    }); assert(arraste.preservado); assert(arraste.rolou);
    verificacoes.push('Arraste mantém a origem montada e rola nas bordas do visor');
    await avaliar(w, () => document.querySelector('#menu-meu-uso').click());
    await esperar(w, () => !document.querySelector('#secao-meu-uso').hidden);
    await avaliar(w, () => document.querySelector('#uso-frequentes').click()); await quadro(w);
    assert.equal(await avaliar(w, () => document.querySelector('#uso-lista').dataset.totalItens), '5000');
    assert((await avaliar(w, () => document.querySelectorAll('#uso-lista [data-uso-id]').length)) < 30);
    await avaliar(w, () => { const l = document.querySelector('#uso-lista'); l.scrollTop = l.scrollHeight; l.dispatchEvent(new Event('scroll')); }); await quadro(w);
    assert(await avaliar(w, () => !!document.querySelector('#uso-lista [data-uso-id="4999"]')));
    verificacoes.push('Mais utilizados virtualiza 5.000 itens e permite chegar ao último');
    const q = janela('rapido'); await q.loadFile(path.join(raiz, 'src/renderer/rapido/index.html'));
    await esperar(q, () => document.querySelector('#total-favoritos').textContent === '1'); await busca(q, 'competencia'); await quadro(q);
    assert.equal(await avaliar(q, () => document.querySelector('#resultados').dataset.totalItens), '50');
    assert((await avaliar(q, () => document.querySelectorAll('#resultados [data-id]').length)) < 20);
    await tecla(q, '#resultados', 'End'); await quadro(q);
    assert.equal(await avaliar(q, () => document.querySelector('#resultados [aria-selected="true"]').getAttribute('aria-posinset')), '50');
    verificacoes.push('Painel rápido preserva limite de 50, renderiza a janela visível e navega até o fim');
    await tecla(q, '#resultados', 'Home');
    for (let n = 0; n < 18; n++) {
      await avaliar(q, () => { const lista = document.querySelector('#resultados'); if (!lista.contains(document.activeElement) || document.activeElement === lista) lista.querySelector('button').focus(); });
      await avaliar(q, () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })));
      // A transição dentro da linha é nativa; esta amostra força a fronteira entre linhas.
      await avaliar(q, () => { const l = document.activeElement.closest('[data-id]'); if (l) l.querySelector('button:last-child').focus(); });
    }
    assert(await avaliar(q, () => Number(document.activeElement.closest('[data-id]').getAttribute('aria-posinset')) > 8));
    verificacoes.push('Tab atravessa a borda da janela virtual sem pular resultados');
    const anterior = await avaliar(q, () => Number(document.activeElement.closest('[data-id]').getAttribute('aria-posinset')));
    await avaliar(q, () => {
      document.activeElement.closest('[data-id]').querySelector('button').focus();
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    });
    assert.equal(await avaliar(q, () => Number(document.activeElement.closest('[data-id]').getAttribute('aria-posinset'))), anterior - 1);
    verificacoes.push('Shift+Tab retorna ao resultado anterior mantendo foco no botão');
    await busca(q, ''); await quadro(q); assert(await avaliar(q, () => document.querySelector('#favoritos').textContent.includes(';n0')));
    verificacoes.push('Limpar busca restaura o bloco de favoritos');
    assert.deepEqual(erros, []); verificacoes.push('Nenhuma exceção nas duas interfaces');
    await fs.mkdir(path.join(raiz, 'tmp/interface'), { recursive: true });
    await fs.writeFile(path.join(raiz, 'tmp/interface/ensaio.json'), JSON.stringify({ ok: true, verificacoes }, null, 2)); console.log(JSON.stringify({ ok: true, verificacoes }, null, 2));
  } catch (e) { codigo = 1; console.error(e); }
  finally { BrowserWindow.getAllWindows().forEach(w => w.destroy()); app.exit(codigo); }
});
