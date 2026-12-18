'use strict';
// IPC e páginas reais, fonte fictícia e atrasos controlados nas respostas.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises'), path = require('node:path'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), zlib = require('node:zlib');
const { criarCaminhos } = require('../../src/main/caminhos'), B = require('../../src/main/biblioteca');
const raiz = path.resolve(__dirname, '../..'), saida = path.join(raiz, 'tmp/catalogo');
const pasta = path.join(raiz, 'tmp/ensaio-pastas/dados-catalogo-' + process.pid);
app.setPath('userData', pasta); app.setPath('sessionData', path.join(pasta, 'sessao')); app.on('window-all-closed', () => {});
const avaliar = (w, f, ...args) => w.webContents.executeJavaScript('(' + f.toString() + ')(...' + JSON.stringify(args) + ')');
async function esperar(w, f) { for (let n = 0; n < 200; n++) { try { if (await avaliar(w, f)) return; } catch {} await new Promise(r => setTimeout(r, 25)); } throw Error('Estado não atingido: ' + f); }
const clicar = (w, s) => avaliar(w, s => { const e = document.querySelector(s); if (!e) throw Error(s); e.click(); }, s);
const api = (w, m, p) => avaliar(w, (m, p) => window.textcdsp[m](p), m, p);
app.whenReady().then(async () => {
  let codigo = 0; const verificacoes = [], erros = [], copias = [], colagens = [], pedidos = [], resumos = [];
  let atrasar = false, soltar, rejeitar = false, terminouAntigo = false;
  try {
    await fs.mkdir(saida, { recursive: true });
    const c = criarCaminhos({ empacotado: false, appPath: raiz, userData: pasta });
    c.docsNativos = path.join(pasta, 'nativos');
    assert(c.docsNativos.startsWith(pasta + path.sep), 'Os recursos de teste devem ficar no perfil temporário');
    await fs.mkdir(c.oficialEmUso, { recursive: true }); await fs.mkdir(path.dirname(c.pessoalYml), { recursive: true });
    const html = '<h2 style="border-top:1px solid #000000;border-bottom:1px solid #000000"><span style="font-family:Times New Roman;font-size:12pt;background-color:#ffff00">Título A</span></h2><p style="margin-left:36pt;text-align:justify"><b>Corpo A</b></p>';
    const arquivo = 'Medicamentos.yml', destino = path.join(c.oficialEmUso, arquivo);
    const conteudo = 'matches:\n - trigger: ";aa"\n   label: Tópico A\n   html: ' + JSON.stringify(html)
      + '\n - trigger: ";bb"\n   label: Tópico B\n   html: \'<p><b>Corpo B</b> <span style="color:#c00000">vermelho</span></p>\'\n';
    await fs.writeFile(destino, conteudo); await fs.writeFile(c.pessoalYml, 'matches: []\n');
    await fs.mkdir(path.join(c.docsNativos, 'guias'), { recursive: true });
    const guia = 'a'.repeat(32), texto = 'Título A\nCorpo A\n';
    await fs.writeFile(path.join(c.docsNativos, 'indice.json'), JSON.stringify({ versao: 1, itens: [{ arquivo, trigger: ';aa', guia,
      htmlSha256: crypto.createHash('sha256').update(html).digest('hex'), inicio: 0, fim: texto.length, tituloPosicao: 0 }] }));
    const dados = { resolved: { dsl_spacers: texto, dsl_styleslices: [{ stsl_type: 'paragraph', stsl_styles: [{ ps_hd: 2, ps_ifl: 35.45 }] },
      { stsl_type: 'text', stsl_styles: [{ ts_ff: 'Times New Roman', ts_fs: 12 }] }], dsl_metastyleslices: [], dsl_entitypositionmap: {}, dsl_entitymap: {}, dsl_relateddocslices: {} } };
    await fs.writeFile(path.join(c.docsNativos, 'guias', guia + '.json.gz'), zlib.gzipSync(JSON.stringify({ dados, htmlPorTitulo: { 0: html }, extras: [] })));
    assert((await B.salvarPessoal(c, { operacao: 'criar', trigger: ';meu', label: 'Pessoal', html: '<p><b>Meu conteúdo</b></p>' })).ok);
    const lista = await B.carregarBiblioteca(c), a = lista.snippets.find(s => s.trigger === ';aa'), b = lista.snippets.find(s => s.trigger === ';bb'), pessoal = lista.snippets.find(s => s.trigger === ';meu');
    await B.alternarFavorito(c, { id: b.id });
    const golden = await B.prepararCopia(c, { id: a.id, modo: 'texto' }); assert(golden.docsNativo);
    const detalhesReais = B.lerDetalhes, resumosReais = B.lerResumos;
    B.lerDetalhes = async (...args) => {
      pedidos.push(args[1]); if (rejeitar && args[1].id === a.id) { rejeitar = false; return { ok: false, mensagem: 'Falha de teste' }; }
      const r = await detalhesReais(...args);
      if (atrasar && args[1].id === a.id) { atrasar = false; await new Promise(r => { soltar = r; }); terminouAntigo = true; }
      return r;
    };
    B.lerResumos = async (...args) => { resumos.push(args[1]); return resumosReais(...args); };
    const area = require('../../src/main/areaTransferencia'); area.lerTexto = async () => '';
    area.escreverFormatado = async p => copias.push(p); area.escreverTexto = async texto => copias.push({ texto });
    const log = { info() {}, aviso() {}, erro() {} };
    const ctrl = require('../../src/main/janelaPrincipal').criarJanelaPrincipal({ caminhos: c, log, obterConfig: () => ({}), salvarConfig: async () => ({ ok: true }),
      aplicador: {}, obterAplicadoEm: () => null, inserirTexto: async p => { colagens.push(p); return { ok: true }; } });
    const w = ctrl.abrir('biblioteca'); w.show = () => {}; w.focus = () => {}; w.webContents.setBackgroundThrottling(false);
    w.webContents.on('console-message', (_, ...args) => { const texto = args.join(' '); if (texto.includes('Uncaught')) erros.push(texto); });
    await esperar(w, () => !!document.querySelector('#lista [data-chave]'));
    const enviados = await api(w, 'listar');
    assert(enviados.snippets.every(s => !('previewFormatado' in s) && !('htmlOriginal' in s) && !('previewCompleto' in s)));
    assert.equal(pedidos.length, 0);
    verificacoes.push('Listagem inicial usa somente metadados e não solicita detalhes de itens não selecionados');
    await avaliar(w, id => window.CDSPBiblioteca.abrirDoUso(id), a.id);
    await esperar(w, () => !!document.querySelector('#texto-formatado h2'));
    assert.equal(pedidos.length, 1);
    assert.equal(await avaliar(w, () => document.querySelector('#texto-formatado h2 span').style.fontFamily), '"Times New Roman"');
    assert.equal(await avaliar(w, () => document.querySelector('#texto-formatado p').style.marginLeft), '36pt');
    await api(w, 'copiar', { id: a.id, modo: 'texto' }); await api(w, 'inserir', { id: a.id });
    assert.deepEqual(copias.at(-1), { texto: golden.texto, html: golden.html, docsNativo: golden.docsNativo });
    assert.deepEqual(colagens.at(-1).docsNativo, golden.docsNativo);
    verificacoes.push('Um único detalhe preserva Título 2, fonte, recuo, bordas e igualdade do HTML/payload nativo ao copiar e inserir');
    // Uma revisão nova limpa a prévia em cache e permite simular respostas fora de ordem.
    await fs.writeFile(destino, conteudo.replace('Tópico A', 'Tópico A atualizado'));
    await avaliar(w, id => window.CDSPBiblioteca.abrirDoUso(id), b.id); await esperar(w, () => document.querySelector('#texto-formatado')?.textContent.includes('Corpo B'));
    atrasar = true; await avaliar(w, id => window.CDSPBiblioteca.abrirDoUso(id), a.id);
    for (let i = 0; i < 200 && !soltar; i++) await new Promise(r => setTimeout(r, 10)); assert(soltar);
    await avaliar(w, id => window.CDSPBiblioteca.abrirDoUso(id), pessoal.id);
    await esperar(w, () => !!document.querySelector('#editar'));
    await clicar(w, '#editar'); assert.equal(await avaliar(w, () => document.querySelector('#campo-texto').textContent), 'Meu conteúdo');
    soltar(); for (let i = 0; i < 100 && !terminouAntigo; i++) await new Promise(r => setTimeout(r, 10));
    assert.equal(await avaliar(w, () => document.querySelector('#campo-trigger').value), ';meu');
    assert.equal(await avaliar(w, () => document.querySelector('#campo-texto').textContent), 'Meu conteúdo');
    verificacoes.push('Resposta atrasada de outro tópico não substitui a seleção nem o editor pessoal; HTML original chega sob demanda');
    await clicar(w, '#cancelar');
    await fs.writeFile(destino, conteudo.replace('Tópico A', 'Outra revisão'));
    rejeitar = true; await avaliar(w, id => window.CDSPBiblioteca.abrirDoUso(id), a.id);
    await esperar(w, () => document.querySelector('#painel').textContent.includes('Falha de teste'));
    await avaliar(w, () => [...document.querySelectorAll('#painel button')].find(b => b.textContent === 'Tentar novamente').click());
    await esperar(w, () => !!document.querySelector('#texto-formatado h2'));
    verificacoes.push('Falha ao buscar detalhes oferece nova tentativa e não reutiliza conteúdo de outra revisão');
    const rapido = require('../../src/main/painelRapido').criarPainelRapido({ caminhos: c, log, obterPosicaoIcone: () => null, listar: () => B.carregarBiblioteca(c),
      obterFavoritosExpandidos: () => true, definirFavoritosExpandidos() {}, aoRecolher() {}, aoAbrirCompleto() {} });
    rapido.preparar(); const painel = BrowserWindow.getAllWindows().find(p => p !== w); painel.webContents.setBackgroundThrottling(false);
    painel.webContents.on('console-message', (_, ...args) => { const texto = args.join(' '); if (texto.includes('Uncaught')) erros.push(texto); });
    await esperar(painel, () => !!document.querySelector('#favoritos .item-comeco b'));
    assert(resumos.length > 0); assert(resumos.every(p => p.ids.length <= 50));
    assert(await avaliar(painel, () => [...document.querySelectorAll('#favoritos .item-comeco span')].some(s => s.style.color === 'rgb(192, 0, 0)')));
    verificacoes.push('Painel solicita resumos apenas dos itens visíveis e mantém negrito/cor dos favoritos');
    const externa = new BrowserWindow({ show: false, webPreferences: { preload: c.preloadPrincipal, sandbox: true, contextIsolation: true } });
    await externa.loadFile(path.join(raiz, 'src/renderer/icone/index.html'));
    assert(await avaliar(externa, async () => { try { await window.textcdsp.lerDetalhes({ id: 'x' }); return false; } catch { return true; } }));
    externa.destroy(); verificacoes.push('Canal de detalhes recusa remetente de outra janela');
    await avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await fs.writeFile(path.join(saida, 'detalhes.png'), (await w.webContents.capturePage()).toPNG());
    await fs.writeFile(path.join(saida, 'painel.png'), (await painel.webContents.capturePage()).toPNG());
    assert.deepEqual(erros, []);
    const resultado = { ok: true, verificacoes, quantidadePedidosDetalhes: pedidos.length, quantidadePedidosResumos: resumos.length };
    await fs.writeFile(path.join(saida, 'interface.json'), JSON.stringify(resultado, null, 2)); console.log(JSON.stringify(resultado, null, 2));
  } catch (erro) { codigo = 1; console.error(erro); await fs.writeFile(path.join(saida, 'interface.json'), JSON.stringify({ ok: false, verificacoes, erro: String(erro.stack) }, null, 2)); }
  finally { BrowserWindow.getAllWindows().forEach(w => w.destroy()); app.exit(codigo); }
});
