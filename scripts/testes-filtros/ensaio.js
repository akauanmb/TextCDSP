'use strict';
// Páginas/preloads reais; acervo fictício; nenhuma colagem ou alteração do perfil instalado.
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs/promises'), path = require('node:path'), assert = require('node:assert/strict');
const F = require('../../src/shared/filtrosBiblioteca'), P = require('../../src/shared/painelRapido');
const raiz = path.resolve(__dirname, '../..'), saida = path.join(raiz, 'tmp/filtros-combinados');
const perfil = path.join(raiz, 'tmp/ensaio-pastas/dados-filtros-' + process.pid);
app.setPath('userData', perfil); app.setPath('sessionData', path.join(perfil, 'sessao')); app.on('window-all-closed', () => {});
function criar(id, label, pasta, guia, extra = {}) {
  const s = { id, trigger: ';' + id, arquivo: pasta + '/Atalhos.yml', categoria: pasta + '/Atalhos', pasta,
    origem: 'oficial', tipo: 'texto', formato: 'replace', label, preview: 'Ministério Público', previewCompleto: 'Ministério Público', campos: [], ...extra };
  s.filtros = F.metadadosDoSnippet(s, guia ? { id: guia, nome: guia === 'A' ? 'Origem A <img src=x onerror=alert(1)>' : 'Origem B' } : null); return s;
}
let snippets = [...Array.from({ length: 60 }, (_, n) => criar('fora' + n, 'Contestação Ministério Público', 'Aline', null)),
  criar('a', 'Contestação Ministério Público', 'Tópicos/Medicamentos/Canabidiol', 'A'),
  criar('a2', 'Contestação Ministério Público alternativa', 'Tópicos/Medicamentos/Canabidiol', 'B'),
  criar('b', 'Agravo interno Ministério Público', 'Tópicos/Medicamentos/Canabidiol', 'B'),
  criar('c', 'Contestação Ministério Público geral', 'Tópicos/Medicamentos', 'B'),
  criar('d', 'Sem peça definida', 'Tópicos/Terapias', 'B'), criar('p', 'Contestação Ministério Público', 'Prompts', null)];
let favoritos = ['fora0', 'a'], recolhimentos = 0; const acoes = [], erros = [], verificacoes = [];
const dados = () => ({ snippets: snippets.map(s => ({ ...s, favorito: favoritos.includes(s.id) })), favoritos, ordem: {}, prefixosTrigger: [';'] });
for (const canal of ['biblioteca:listar', 'rapido:listar']) ipcMain.handle(canal, () => canal === 'rapido:listar' ? { ...P.montarListaDoPainel(dados()), favoritosExpandidos: true } : dados());
ipcMain.handle('config:ler', () => ({})); ipcMain.handle('oficial:ajustes', () => ({ ajustes: [] })); ipcMain.handle('pastas:listar-removidas', () => ({ pastas: [] }));
ipcMain.handle('rapido:favoritos-expandido', () => ({ ok: true }));
ipcMain.handle('rapido:recolher', () => { recolhimentos++; return { ok: true }; });
ipcMain.handle('rapido:formulario-fechado', () => ({ ok: true }));
for (const canal of ['rapido:inserir', 'rapido:copiar', 'biblioteca:inserir', 'biblioteca:copiar']) ipcMain.handle(canal, (_, p) => { acoes.push(p); return { ok: true }; });
for (const canal of ['rapido:favoritar', 'favoritos:alternar']) ipcMain.handle(canal, (_, p) => {
  favoritos = favoritos.includes(p.id) ? favoritos.filter(id => id !== p.id) : [...favoritos, p.id]; return { ok: true, favorito: favoritos.includes(p.id) };
});
const avaliar = (w, f, ...args) => w.webContents.executeJavaScript('(' + f.toString() + ')(...' + JSON.stringify(args) + ')');
async function esperar(w, f) { for (let i = 0; i < 100; i++) { if (await avaliar(w, f)) return; await new Promise(r => setTimeout(r, 20)); } throw Error('Estado não atingido: ' + f); }
const mudar = (w, id, valor) => avaliar(w, (id, valor) => { const temporaria = !!document.querySelector('#tela-filtros') && id.startsWith('filtro-'); if(temporaria&&!document.querySelector('#tela-filtros').open)document.querySelector('#abrir-filtros').click(); const e = document.getElementById(id); e.value = valor; e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); if(temporaria)document.querySelector('#filtros-aplicar').click(); }, id, valor);
const clicar = (w, seletor) => avaliar(w, seletor => { const e = document.querySelector(seletor); if (!e) throw Error(seletor); e.click(); }, seletor);

app.whenReady().then(async () => {
  let codigo = 0; const janelas = [];
  try {
    await fs.mkdir(saida, { recursive: true });
    for (const tipo of ['rapido', 'principal']) {
      const w = new BrowserWindow({ show: false, width: tipo === 'rapido' ? 360 : 1100, height: tipo === 'rapido' ? 470 : 800, useContentSize: true,
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, preload: path.join(raiz, 'src/preload', tipo + '.js') } });
      janelas.push(w); w.webContents.on('console-message', (_, ...args) => { const t = args.join(' '); if (t.includes('Uncaught')) erros.push(t); });
      await w.loadFile(path.join(raiz, 'src/renderer', tipo, 'index.html'));
      if (tipo === 'rapido') await esperar(w, () => document.querySelector('#total-favoritos').textContent === '2');
      else await esperar(w, () => document.querySelector('#filtro-pasta').options.length > 1);
      await avaliar(w, () => {
        const original = window.CDSPBusca.corresponderSnippets;
        window.correspondenciasDoEnsaio = 0;
        window.CDSPBusca.corresponderSnippets = (...args) => { window.correspondenciasDoEnsaio++; return original(...args); };
      });
      await mudar(w, 'busca', 'Minsterio Publco');
      assert.equal(await avaliar(w, () => window.correspondenciasDoEnsaio), 1);
      await mudar(w, 'busca', 'Minsterio Publco');
      assert.equal(await avaliar(w, () => window.correspondenciasDoEnsaio), 1);
      await mudar(w, 'busca', '');
      verificacoes.push(tipo + ': correspondência textual calculada uma vez e reutilizada entre lista, contagens e redesenho');
      if (tipo === 'rapido') {
        await esperar(w, () => document.querySelector('#total-favoritos').textContent === '2');
        const contar = () => avaliar(w, () => document.querySelectorAll('#resultados [role="option"]').length);
        assert.equal(await contar(), 0);
        assert.equal(await avaliar(w, () => document.querySelector('#total-resultados').textContent), '');
        assert.equal(await avaliar(w, () => !!document.querySelector('#filtros-combinados, .card-filtro, #tela-filtros[open]')), false);
        assert.equal(await avaliar(w, () => document.querySelector('#favoritos').hidden), false);
        verificacoes.push('rapido: inicial vazio, favoritos no bloco próprio e ausência de cards/filtros avançados');
        await clicar(w, '#alternar-favoritos');
        assert.equal(await avaliar(w, () => document.querySelector('#favoritos').hidden), true);
        assert.equal(await contar(), 0);
        await mudar(w, 'busca', 'Ministerio Publico'); assert.equal(await avaliar(w, () => Number(document.querySelector('#resultados').dataset.totalItens)), 50); assert((await contar()) < 20);
        assert(await avaliar(w, () => document.querySelector('#total-resultados').textContent.startsWith('50 de ')));
        await mudar(w, 'busca', '   '); assert.equal(await contar(), 0);
        assert.equal(await avaliar(w, () => document.querySelector('#total-resultados').textContent), '');
        verificacoes.push('rapido: recolher favoritos não cria resultados; limpar consulta remove lista e contagem');
        await mudar(w, 'busca', ''); await mudar(w, 'filtro-pasta', 'Tópicos/Medicamentos/Canabidiol');
        assert.equal(await contar(), 3);
        await clicar(w, '#todas-pastas'); assert.equal(await contar(), 0);
        w.webContents.send('rapido:mostrado', { focar: false });
        await esperar(w, () => !document.querySelector('#favoritos').hidden);
        assert.equal(await contar(), 0);
        verificacoes.push('rapido: pasta explícita mostra conteúdo; Todas as pastas e recarga voltam ao estado vazio');
        for (const [largura, altura] of [[360, 470], [280, 360]]) {
          w.setContentSize(largura, altura);
          await mudar(w, 'busca', 'Minsterio Publico');
          assert(await avaliar(w, () => document.querySelector('footer').getBoundingClientRect().bottom <= innerHeight + 1));
          assert(await avaliar(w, () => document.querySelector('#resultados').getBoundingClientRect().height >= 60));
          assert(await avaliar(w, () => document.querySelector('#abrir-filtros').getBoundingClientRect().right <= innerWidth));
          await avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
          await fs.writeFile(path.join(saida, 'rapido-' + largura + '.png'), (await w.webContents.capturePage()).toPNG());
        }
        verificacoes.push('rapido: resultados e rodapé acessíveis em 360 × 470 e 280 × 360, sem controles cortados');
        w.setContentSize(360, 470); await mudar(w, 'busca', '');
        if (!await avaliar(w, () => document.querySelector('#favoritos').hidden)) await clicar(w, '#alternar-favoritos');
        await avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        await fs.writeFile(path.join(saida, 'rapido.png'), (await w.webContents.capturePage()).toPNG());
        assert.equal(await contar(), 0);
        verificacoes.push('rapido: retorno ao repouso não duplica favoritos nos resultados');

        const editar = valores => avaliar(w, valores => {
          for (const [chave, valor] of Object.entries(valores)) {
            const campo = document.getElementById('filtro-' + chave); campo.value = valor;
            campo.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }, valores);
        const selecao = { tipo: 'topicos', peca: 'Contestação', pasta: 'Tópicos/Medicamentos/Canabidiol', guia: 'A' };
        await clicar(w, '#abrir-filtros'); await editar(selecao);
        assert.equal(await contar(), 0);
        assert.equal(await avaliar(w, () => document.querySelector('#quantidade-filtros').hidden), true);
        assert.equal(await avaliar(w, () => document.querySelector('#filtros-previa').textContent), '1 resultado com esta seleção');
        await clicar(w, '#filtros-cancelar');
        assert.equal(await contar(), 0);
        await clicar(w, '#abrir-filtros');
        assert.equal(await avaliar(w, () => document.querySelector('#filtro-tipo').value), '');
        verificacoes.push('rapido: rascunho não altera resultados ou contador; Cancelar descarta escolhas');

        await editar(selecao); await clicar(w, '#filtros-aplicar');
        assert.equal(await contar(), 1);
        assert.equal(await avaliar(w, () => document.querySelector('#resultados [role="option"]').dataset.id), 'a');
        assert.equal(await avaliar(w, () => document.querySelector('#quantidade-filtros').textContent), '4');
        assert.equal(await avaliar(w, () => document.querySelector('#tela-filtros').open), false);
        assert.equal(await avaliar(w, () => document.querySelector('#limpar-filtros-rapido').hidden), false);
        assert.equal(await avaliar(w, () => document.activeElement.id), 'busca');
        verificacoes.push('rapido: Aplicar combina quatro filtros antes do limite e mostra somente contador e Limpar');

        await clicar(w, '#abrir-filtros'); await editar({ peca: 'Agravo interno' });
        assert.equal(await avaliar(w, () => document.querySelector('#filtros-previa').textContent), '0 resultados com esta seleção');
        assert.equal(await contar(), 1);
        await avaliar(w, () => document.querySelector('#filtros-cancelar').focus());
        w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Tab' });
        w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Tab' });
        await avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        assert(await avaliar(w, () => !!document.activeElement.closest('#tela-filtros')));
        w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
        w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
        await esperar(w, () => !document.querySelector('#tela-filtros').open);
        await avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        assert.equal(recolhimentos, 0); assert.equal(await contar(), 1);
        assert.equal(await avaliar(w, () => document.activeElement.id), 'abrir-filtros');
        verificacoes.push('rapido: Tab permanece na tela; Esc cancela sem recolher painel nem perder filtros aplicados');

        await mudar(w, 'busca', 'Minsterio Publico');
        await clicar(w, '#abrir-filtros'); await clicar(w, '#filtros-limpar');
        assert.equal(await avaliar(w, () => document.querySelector('#busca').value), 'Minsterio Publico');
        assert.equal(await avaliar(w, () => document.querySelector('#quantidade-filtros').hidden), true);
        assert.equal(await avaliar(w, () => Number(document.querySelector('#resultados').dataset.totalItens)), 50); assert((await contar()) < 20);
        await mudar(w, 'busca', ''); assert.equal(await contar(), 0);
        verificacoes.push('rapido: Limpar fecha a tela, remove condições e preserva texto da busca; consulta vazia volta ao repouso');

        await clicar(w, '#abrir-filtros'); await editar({ tipo: 'prompts', peca: 'Agravo interno', guia: 'A' });
        const antesAcoes = acoes.length;
        await avaliar(w, () => document.querySelector('#filtro-guia').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
        assert.equal(acoes.length, antesAcoes);
        assert.equal(await avaliar(w, () => document.querySelector('#tela-filtros').open), true);
        await avaliar(w, () => document.querySelector('#filtro-guia').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true })));
        assert.equal(await avaliar(w, () => document.querySelector('#tela-filtros').open), false);
        assert.equal(await contar(), 0);
        assert.equal(await avaliar(w, () => document.querySelector('#quantidade-filtros').textContent), '3');
        await clicar(w, '#limpar-filtros-rapido'); assert.equal(await contar(), 0);
        verificacoes.push('rapido: Enter no seletor não insere; Ctrl+Enter aplica; seleção sem resultados mantém contador e pode ser limpa');

        await clicar(w, '#abrir-filtros'); await editar(selecao); await clicar(w, '#filtros-aplicar');
        await mudar(w, 'busca', 'Minsterio Publico'); await clicar(w, '#abrir-filtros'); await editar({ tipo: 'prompts' });
        const corpus = snippets; snippets = snippets.filter(s => s.id !== 'a');
        w.webContents.send('rapido:mostrado', { focar: true });
        await esperar(w, () => ![...document.querySelector('#filtro-guia').options].some(o => o.value === 'A'));
        assert.equal(await avaliar(w, () => document.querySelector('#tela-filtros').open), true);
        assert.equal(await avaliar(w, () => document.querySelector('#filtro-tipo').value), 'prompts');
        assert.equal(await avaliar(w, () => document.querySelector('#quantidade-filtros').textContent), '3');
        await clicar(w, '#filtros-cancelar');
        assert.equal(await avaliar(w, () => document.querySelector('#resultados [role="option"]').dataset.id), 'a2');
        assert.equal(await avaliar(w, () => document.querySelector('#busca').value), 'Minsterio Publico');
        snippets = corpus; w.webContents.send('rapido:mostrado', { focar: false });
        await clicar(w, '#abrir-filtros');
        await esperar(w, () => !!document.querySelector('#filtro-guia option[value="A"]'));
        verificacoes.push('rapido: recarga reconcilia aplicados e rascunho separadamente, sem roubar foco ou manter guia ausente');

        await clicar(w, '#abrir-filtros'); await editar({ guia: 'A' });
        w.webContents.send('rapido:abrir-formulario', { id: 'a', trigger: ';a', label: 'Campos', campos: [] });
        await esperar(w, () => !document.querySelector('#formulario').hidden);
        assert.equal(await avaliar(w, () => document.querySelector('#tela-filtros').open), false);
        await clicar(w, '#formulario-voltar');
        assert.equal(await avaliar(w, () => document.querySelector('#quantidade-filtros').textContent), '3');
        verificacoes.push('rapido: formulário de atalho pode abrir durante edição de filtros, descartando só o rascunho');

        for (const [largura, altura] of [[360, 470], [280, 360]]) {
          w.setContentSize(largura, altura); await clicar(w, '#abrir-filtros'); await editar(selecao);
          assert(await avaliar(w, () => document.querySelector('#tela-filtros').getBoundingClientRect().right <= innerWidth));
          assert(await avaliar(w, () => document.querySelector('.filtros-acoes').getBoundingClientRect().bottom <= innerHeight));
          assert(await avaliar(w, () => document.querySelector('#filtros-aplicar').getBoundingClientRect().height >= 24));
          assert.equal(await avaliar(w, () => document.querySelectorAll('#tela-filtros img, #tela-filtros script').length), 0);
          await avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
          await fs.writeFile(path.join(saida, 'tela-filtros-' + largura + '.png'), (await w.webContents.capturePage()).toPNG());
          await clicar(w, '#filtros-aplicar');
          assert(await avaliar(w, () => document.querySelector('footer').getBoundingClientRect().bottom <= innerHeight + 1));
          assert(await avaliar(w, () => document.querySelector('#resultados').getBoundingClientRect().height >= 60));
          await avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
          await fs.writeFile(path.join(saida, 'filtros-aplicados-' + largura + '.png'), (await w.webContents.capturePage()).toPNG());
        }
        verificacoes.push('rapido: tela rolável e Aplicar/Limpar/Cancelar cabem nos dois tamanhos, sem reduzir a lista ao voltar');
        w.destroy(); continue;
      }
      await esperar(w, () => document.querySelector('[data-tipo-filtro="topicos"]'));
      const seletor = tipo === 'rapido' ? '#resultados [role="option"]' : '#lista .item-snippet';
      const ids = () => avaliar(w, s => [...document.querySelectorAll(s)].map(e => e.dataset.id || e.dataset.chave.replace(/^snippet:/, '')), seletor);
      assert.equal(await avaliar(w, () => document.querySelector('[data-tipo-filtro="topicos"]').textContent), 'Tópicos · 5');
      assert.equal(await avaliar(w, () => document.querySelector('[data-tipo-filtro="outros"]').textContent), 'Outros · 60');
      await clicar(w, '[data-tipo-filtro="topicos"]');
      await mudar(w, 'filtro-peca', 'Contestação'); await mudar(w, 'filtro-pasta', 'Tópicos/Medicamentos/Canabidiol');
      await mudar(w, 'filtro-guia', 'A'); await mudar(w, 'busca', 'Minsterio Publico');
      assert.deepEqual(await ids(), ['a']);
      assert.equal(await avaliar(w, () => document.querySelector('#total-resultados').textContent), '1 resultado');
      assert.equal(await avaliar(w, () => document.querySelectorAll('[data-remover-filtro]').length), 5);
      assert.equal(await avaliar(w, () => document.querySelector('#filtro-guia option[value="B"]').textContent), 'Origem B (1)');
      assert(await avaliar(w, () => document.querySelector('#filtro-peca').selectedOptions[0].textContent.includes('sugerida')));
      assert.equal(await avaliar(w, () => document.querySelectorAll('#filtros-combinados img, #filtros-combinados script').length), 0);
      verificacoes.push(tipo + ': cinco filtros combinados, contagens por identidade, sugestões identificadas e texto seguro');

      await avaliar(w, () => document.querySelector('#filtros-combinados').scrollTop = 0);
      await avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      await fs.writeFile(path.join(saida, tipo + '.png'), (await w.webContents.capturePage()).toPNG());
      const antes = acoes.length;
      await avaliar(w, () => document.querySelector('#filtro-guia').focus());
      await avaliar(w, () => { const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }); document.activeElement.dispatchEvent(e); if (e.defaultPrevented) throw Error('Seletor perdeu o teclado'); });
      assert.equal(acoes.length, antes);
      await avaliar(w, () => { const e = document.querySelector('#busca'); e.focus(); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
      for (let n = 0; n < 100 && acoes.length === antes; n++) await new Promise(r => setTimeout(r, 20));
      assert.equal(acoes.at(-1).id, 'a');
      verificacoes.push(tipo + ': teclado dos seletores preservado e ação usa ID original depois de filtrar');

      await clicar(w, '[data-remover-filtro="guia"]'); assert.deepEqual(await ids(), ['a', 'a2']);
      assert.equal(await avaliar(w, () => document.querySelector('#busca').value), 'Minsterio Publico');
      await clicar(w, '[data-remover-filtro="texto"]'); assert.deepEqual(await ids(), ['a', 'a2']);
      assert.equal(await avaliar(w, () => document.querySelector('#filtro-peca').value), 'Contestação');
      await mudar(w, 'filtro-guia', 'A'); await mudar(w, 'filtro-peca', 'Agravo interno');
      assert.deepEqual(await ids(), []);
      assert.equal(await avaliar(w, () => document.querySelector('#filtro-guia').value), 'A');
      assert.equal(await avaliar(w, () => document.querySelector('#filtro-peca').value), 'Agravo interno');
      await clicar(w, '[data-remover-filtro="peca"]'); assert.deepEqual(await ids(), ['a']);
      await clicar(w, '[data-limpar-filtros]');
      assert.equal(await avaliar(w, () => document.querySelectorAll('[data-remover-filtro]').length), 0);
      assert.equal(await avaliar(w, () => document.querySelector('#filtro-pasta').value), '');
      assert.equal(await avaliar(w, () => document.querySelector('[data-tipo-filtro=""]').getAttribute('aria-pressed')), 'true');
      verificacoes.push(tipo + ': remoção individual preserva outras condições, zero resultados não apaga escolhas e limpar restaura navegação');

      await mudar(w, 'filtro-peca', F.SEM_PECA); assert.deepEqual(await ids(), ['d']);
      await clicar(w, '[data-limpar-filtros]'); await clicar(w, '[data-tipo-filtro="topicos"]');
      await mudar(w, 'filtro-guia', 'A'); await mudar(w, 'busca', 'Minsterio Publico');
      const originais = snippets; snippets = snippets.filter(s => s.id !== 'a');
      w.webContents.send(tipo === 'rapido' ? 'rapido:mostrado' : 'biblioteca:mudou', { focar: false });
      await esperar(w, () => document.querySelector('#filtro-guia').value === '');
      assert.equal(await avaliar(w, () => document.querySelector('#busca').value), 'Minsterio Publico');
      assert.equal(await avaliar(w, () => document.querySelector('[data-tipo-filtro="topicos"]').getAttribute('aria-pressed')), 'true');
      snippets = originais; w.webContents.send(tipo === 'rapido' ? 'rapido:mostrado' : 'biblioteca:mudou', { focar: false });
      await esperar(w, () => document.querySelector('#filtro-guia option[value="A"]'));
      verificacoes.push(tipo + ': sem classificação disponível; recarga remove origem indisponível e preserva consulta e demais filtros');
      w.destroy();
    }
    assert.deepEqual(erros, []); assert.deepEqual(favoritos, ['fora0', 'a']);
    await fs.writeFile(path.join(saida, 'resultado.json'), JSON.stringify({ ok: true, verificacoes }, null, 2));
    console.log(JSON.stringify({ ok: true, verificacoes }, null, 2));
  } catch (e) { codigo = 1; console.error(e); }
  finally { for (const w of janelas) if (!w.isDestroyed()) w.destroy(); app.exit(codigo); }
});
