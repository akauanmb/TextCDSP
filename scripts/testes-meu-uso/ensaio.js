'use strict';
// Janela, IPC, preparo e persistência reais. Perfil isolado, clipboard/colagem simulados.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises'), path = require('node:path'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), zlib = require('node:zlib');
const { criarCaminhos } = require('../../src/main/caminhos');
const { criarAplicadorDeOficiais } = require('../../src/main/aplicacaoOficiais');
const B = require('../../src/main/biblioteca'), U = require('../../src/main/meuUso');
const area = require('../../src/main/areaTransferencia');
const raiz = path.resolve(__dirname, '../..'), saida = path.join(raiz, 'tmp/meu-uso');
const perfil = path.join(raiz, 'tmp/ensaio-pastas/dados-uso-' + process.pid);
app.setPath('userData', perfil); app.setPath('sessionData', path.join(perfil, 'sessao')); app.on('window-all-closed', () => {});
const avaliar = (w, f, ...args) => w.webContents.executeJavaScript('(' + f.toString() + ')(...' + JSON.stringify(args) + ')');
async function esperar(w, f) { for (let n = 0; n < 150; n++) { if (await avaliar(w, f)) return; await new Promise(r => setTimeout(r, 20)); } throw Error('Estado não atingido: ' + f); }
const clicar = (w, seletor) => avaliar(w, s => { const e = document.querySelector(s); if (!e) throw Error(s); e.click(); }, seletor);
const mudar = (w, id, valor) => avaliar(w, (id, valor) => { const e = document.getElementById(id); e.value = valor; e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }, id, valor);
const api = (w, metodo, pedido) => avaliar(w, (m, p) => window.textcdsp[m](p), metodo, pedido);

app.whenReady().then(async () => {
  let codigo = 0, w, externa; const verificacoes = [], erros = [], colagens = [], copias = [];
  let respostaInserir = { ok: true }, aguardarInsercao = false, concluirInsercao;
  try {
    await fs.mkdir(saida, { recursive: true });
    const c = criarCaminhos({ empacotado: false, appPath: raiz, userData: perfil });
    c.snippetsEmbutidos = path.join(perfil, 'fonte'); c.docsNativos = path.join(perfil, 'nativos');
    await fs.mkdir(path.join(c.snippetsEmbutidos, 'Tópicos/Assuntos'), { recursive: true });
    await fs.mkdir(path.join(c.docsNativos, 'guias'), { recursive: true }); await fs.mkdir(path.dirname(c.pessoalYml), { recursive: true });
    await fs.writeFile(c.pessoalYml, 'matches: []\n');
    const arquivo = 'Tópicos/Assuntos/Atalhos.yml', guia = 'a'.repeat(32);
    const html = '<h2 style="border-top:1px solid #000000;border-bottom:1px solid #000000"><span style="font-family:Times New Roman;font-size:12pt">Título</span></h2><p style="margin-left:36pt;text-align:justify">Corpo</p>';
    const yml = 'matches:\n - trigger: ";aa"\n   label: Ministério Público — Contestação\n   html: ' + JSON.stringify(html)
      + '\n - trigger: ";bb"\n   label: Agravo de instrumento\n   replace: Texto B\n - trigger: ";campos"\n   label: Saudação com campos\n   replace: "Olá {{f.nome}}"\n   vars:\n    - name: f\n      type: form\n      params:\n        layout: "Nome: [[nome]]"\n';
    await fs.writeFile(path.join(c.snippetsEmbutidos, arquivo), yml);
    await fs.writeFile(path.join(c.docsNativos, 'indice.json'), JSON.stringify({ versao: 1, pastasBiblioteca: ['Tópicos/Assuntos'], itens: [{ arquivo, trigger: ';aa', guia,
      htmlSha256: crypto.createHash('sha256').update(html).digest('hex'), inicio: 0, fim: 13, tituloPosicao: 6, nome: 'Documento — Guia 1', origem: 'https://docs.google.com/document/d/exemplo/edit?tab=t.0', pastaBiblioteca: 'Tópicos/Assuntos' }] }));
    const dados = { resolved: { dsl_spacers: 'Título\nCorpo\n', dsl_styleslices: [{ stsl_type: 'paragraph', stsl_styles: [null, null, null, null, null, null, { ps_hd: 2, ps_ifl: 35.45 }] },
      { stsl_type: 'text', stsl_styles: [{ ts_ff: 'Times New Roman', ts_fs: 12 }] }], dsl_metastyleslices: [], dsl_entitypositionmap: {}, dsl_entitymap: {}, dsl_relateddocslices: {} } };
    await fs.writeFile(path.join(c.docsNativos, 'guias', guia + '.json.gz'), zlib.gzipSync(JSON.stringify({ dados, htmlPorTitulo: { 6: html }, extras: [] })));
    const log = { info() {}, aviso() {}, erro() {} };
    const aplicador = criarAplicadorDeOficiais({ caminhos: c, obterConfig: () => ({}), log });
    const aplicado = await aplicador.aplicar(); assert.equal(aplicado.status, 'atualizado', JSON.stringify(aplicado));
    assert((await B.salvarPessoal(c, { operacao: 'criar', trigger: ';meu', label: 'Meu pessoal', texto: 'Texto pessoal' })).ok);
    const catalogo = await B.carregarBiblioteca(c), porTrigger = t => catalogo.snippets.find(s => s.trigger === t);
    const a = porTrigger(';aa'), b = porTrigger(';bb'), campos = porTrigger(';campos'), pessoal = porTrigger(';meu');
    const golden = await B.prepararCopia(c, { id: a.id, modo: 'texto' });
    area.escreverTexto = async texto => { copias.push({ texto }); };
    area.escreverFormatado = async entrada => { copias.push(entrada); };
    area.lerTexto = async () => '';
    const { criarJanelaPrincipal } = require('../../src/main/janelaPrincipal');
    const controller = criarJanelaPrincipal({ caminhos: c, log, aplicador, obterConfig: () => ({}), salvarConfig: async () => ({ ok: true }), obterAplicadoEm: () => null,
      inserirTexto: async entrada => { colagens.push(entrada); return aguardarInsercao ? new Promise(r => { concluirInsercao = r; }) : respostaInserir; } });
    w = controller.abrir('biblioteca'); w.show = () => {}; w.focus = () => {}; w.webContents.setBackgroundThrottling(false);
    w.webContents.on('console-message', (_, ...args) => { const t = args.join(' '); if (t.includes('Uncaught')) erros.push(t); });
    await esperar(w, () => !!document.querySelector('[data-chave="pasta:Tópicos"]'));
    await clicar(w, '#menu-meu-uso'); await esperar(w, () => document.querySelector('#uso-resumo').textContent.startsWith('0 itens'));
    assert.equal(await avaliar(w, () => document.querySelectorAll('#uso-lista [data-uso-id]').length), 0);
    verificacoes.push('Menu Meu uso abre listas vazias em seção própria, sem controles adicionais na Biblioteca');

    await api(w, 'copiar', { id: a.id, modo: 'atalho' });
    await api(w, 'alternarFavorito', { id: a.id });
    assert.equal((await api(w, 'listarUso')).recentes.length, 0);
    await api(w, 'copiar', { id: a.id, modo: 'texto' });
    assert.deepEqual(copias.at(-1), { texto: golden.texto, html: golden.html, docsNativo: golden.docsNativo });
    assert.equal((await api(w, 'listarUso')).maisUtilizados[0].total, 1);
    verificacoes.push('Copiar atalho e favoritar não contam; copiar conteúdo preserva HTML e payload nativo e conta uma vez');

    respostaInserir = { ok: false }; assert.equal((await api(w, 'inserir', { id: a.id })).ok, false);
    assert.equal((await api(w, 'listarUso')).maisUtilizados[0].total, 1);
    aguardarInsercao = true;
    await avaliar(w, id => { window.insercaoPendente = window.textcdsp.inserir({ id }); return true; }, a.id);
    for (let n = 0; n < 100 && !concluirInsercao; n++) await new Promise(r => setTimeout(r, 20));
    assert(concluirInsercao); assert.equal((await api(w, 'listarUso')).maisUtilizados[0].total, 1);
    concluirInsercao({ ok: true }); assert((await avaliar(w, () => window.insercaoPendente)).ok);
    aguardarInsercao = false; respostaInserir = { ok: true };
    assert.equal((await api(w, 'listarUso')).maisUtilizados[0].total, 2);
    assert.deepEqual(colagens.at(-1).docsNativo, golden.docsNativo);
    verificacoes.push('Inserção da janela aguarda conclusão real; falha não conta; sucesso conserva formatação nativa');

    await api(w, 'copiar', { id: a.id, modo: 'texto' }); await api(w, 'copiar', { id: b.id, modo: 'texto' });
    await esperar(w, () => document.querySelector('#uso-lista [data-uso-id] code')?.textContent === ';bb');
    await clicar(w, '#uso-frequentes');
    assert.equal(await avaliar(w, () => document.querySelector('#uso-lista [data-uso-id] code').textContent), ';aa');
    await avaliar(w, () => document.querySelector('#uso-frequentes').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })));
    assert.equal(await avaliar(w, () => document.activeElement.id), 'uso-recentes');
    await avaliar(w, () => document.querySelector('#uso-recentes').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })));
    assert.equal(await avaliar(w, () => document.activeElement.id), 'uso-frequentes');
    await mudar(w, 'uso-busca', 'Minsterio Publico');
    assert.equal(await avaliar(w, () => document.querySelectorAll('#uso-lista [data-uso-id]').length), 1);
    assert(await avaliar(w, () => document.querySelector('#uso-lista .correspondencia-aproximada')));
    await clicar(w, '#uso-lista [data-acao-uso="copiar"]');
    await esperar(w, () => document.querySelector('#uso-mensagem').textContent === 'Texto copiado.');
    assert.equal((await api(w, 'listarUso')).maisUtilizados.find(i => i.id === a.id).total, 4);
    await clicar(w, '#uso-lista [data-acao-uso="inserir"]');
    await esperar(w, () => document.querySelector('#uso-mensagem').textContent === 'Texto inserido.');
    assert.equal((await api(w, 'listarUso')).maisUtilizados.find(i => i.id === a.id).total, 5);
    assert.equal(await avaliar(w, () => document.querySelector('#uso-busca').value), 'Minsterio Publico');
    verificacoes.push('Ações de Copiar/Inserir da própria seção atualizam uso e preservam a busca local');
    await mudar(w, 'uso-busca', '');
    verificacoes.push('Recentes ordena pelo último uso; Mais utilizados por frequência; busca local tolera digitação e mantém as listas');

    await clicar(w, '#menu-biblioteca'); await mudar(w, 'busca', 'consulta anterior inexistente');
    await avaliar(w, () => document.querySelector('[data-tipo-filtro="topicos"]').click());
    await clicar(w, '#menu-meu-uso');
    await avaliar(w, id => [...document.querySelectorAll('#uso-lista [data-uso-id]')].find(n => n.dataset.usoId === id).querySelector('[data-acao-uso="abrir"]').click(), a.id);
    await esperar(w, () => !document.querySelector('#retorno-meu-uso').hidden);
    assert.equal(await avaliar(w, () => document.querySelector('#lista [aria-selected="true"]').dataset.chave), 'snippet:' + a.id);
    await clicar(w, '#restaurar-busca-uso');
    assert.equal(await avaliar(w, () => document.querySelector('#busca').value), 'consulta anterior inexistente');
    assert.equal(await avaliar(w, () => document.querySelector('[data-tipo-filtro="topicos"]').getAttribute('aria-pressed')), 'true');
    await clicar(w, '#novo'); await mudar(w, 'campo-trigger', ';rascunho');
    await clicar(w, '#menu-meu-uso');
    await avaliar(w, () => document.querySelector('#uso-lista [data-acao-uso="abrir"]').click());
    await esperar(w, () => document.querySelector('#uso-mensagem').textContent.includes('edição aberta'));
    await clicar(w, '#menu-biblioteca'); assert.equal(await avaliar(w, () => document.querySelector('#campo-trigger').value), ';rascunho');
    await clicar(w, '#cancelar');
    verificacoes.push('Abrir na Biblioteca preserva filtros anteriores e não descarta um rascunho de edição aberto');

    const formulario = await B.prepararCampos(c, { id: campos.id });
    const respostas = Object.fromEntries(formulario.campos.map(f => [f.chave, 'Pessoa reservada']));
    assert((await api(w, 'copiar', { id: campos.id, modo: 'texto', respostas })).ok);
    await clicar(w, '#menu-meu-uso');
    await esperar(w, () => [...document.querySelectorAll('#uso-lista code')].some(e => e.textContent === ';campos'));
    await avaliar(w, id => [...document.querySelectorAll('#uso-lista [data-uso-id]')].find(n => n.dataset.usoId === id).querySelector('[data-acao-uso="inserir"]').click(), campos.id);
    await esperar(w, () => !!document.querySelector('#preencher-inserir'));
    await clicar(w, '#preencher-cancelar');
    assert.equal((await api(w, 'listarUso')).maisUtilizados.find(i => i.id === campos.id).total, 1);
    await clicar(w, '#menu-meu-uso');
    await avaliar(w, id => [...document.querySelectorAll('#uso-lista [data-uso-id]')].find(n => n.dataset.usoId === id).querySelector('[data-acao-uso="inserir"]').click(), campos.id);
    await esperar(w, () => !!document.querySelector('#preencher-inserir'));
    await avaliar(w, () => { const e = document.querySelector('#preenchimento [data-chave]'); e.value = 'Pessoa reservada'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await clicar(w, '#preencher-inserir'); await esperar(w, () => !document.querySelector('#preencher-inserir'));
    assert.equal((await api(w, 'listarUso')).maisUtilizados.find(i => i.id === campos.id).total, 2);
    assert.doesNotMatch(await fs.readFile(c.uso, 'utf8'), /Pessoa reservada|Título|Corpo|Times New Roman/);
    verificacoes.push('Preencher e inserir reutiliza o formulário real; cancelar não conta e respostas ficam fora do histórico');

    await api(w, 'copiar', { id: pessoal.id, modo: 'texto' });
    assert((await api(w, 'salvarPessoal', { operacao: 'editar', triggerOriginal: ';meu', trigger: ';novo', label: 'Pessoal renomeado', texto: 'Outro texto' })).ok);
    assert((await api(w, 'listarUso')).recentes.some(i => i.trigger === ';novo' && i.total === 1));
    const antes = JSON.stringify(U.ler(c).dados);
    const previa = await api(w, 'prepararRemocaoPasta', { chave: 'pasta:Tópicos/Assuntos' });
    assert((await api(w, 'removerPasta', { chave: previa.chave, token: previa.token })).ok);
    const ocultos = await api(w, 'listarUso'); assert.deepEqual(ocultos.recentes.map(i => i.trigger), [';novo']);
    assert.equal(JSON.stringify(U.ler(c).dados), antes);
    const removidas = await api(w, 'listarPastasRemovidas');
    assert((await api(w, 'restaurarPasta', { id: removidas.pastas[0].id })).ok);
    assert.equal((await api(w, 'listarUso')).recentes.length, 4);
    verificacoes.push('Pessoal renomeado mantém histórico; remover pasta oculta oficiais e restaurar recupera suas quantidades');

    await clicar(w, '#menu-meu-uso'); await clicar(w, '#uso-recentes');
    await esperar(w, () => document.querySelectorAll('#uso-lista [data-uso-id]').length === 4);
    await avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await fs.writeFile(path.join(saida, 'recentes.png'), (await w.webContents.capturePage()).toPNG());
    await clicar(w, '#uso-frequentes');
    await avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await fs.writeFile(path.join(saida, 'mais-utilizados.png'), (await w.webContents.capturePage()).toPNG());
    w.setContentSize(860, 560); await avaliar(w, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert(await avaliar(w, () => document.querySelector('#uso-busca').getBoundingClientRect().right <= innerWidth));

    await clicar(w, '#menu-configuracoes'); await esperar(w, () => !document.querySelector('#uso-limpar-recentes').disabled);
    await clicar(w, '#uso-limpar-recentes'); await clicar(w, '#uso-confirmar-nao');
    assert.equal((await api(w, 'listarUso')).recentes.length, 4);
    await clicar(w, '#uso-limpar-recentes'); await clicar(w, '#uso-confirmar-sim');
    await esperar(w, () => document.querySelector('#uso-confirmar').hidden);
    const limpos = await api(w, 'listarUso'); assert.equal(limpos.recentes.length, 0); assert.equal(limpos.maisUtilizados.length, 4);
    await api(w, 'copiar', { id: a.id, modo: 'texto' });
    await clicar(w, '#uso-zerar-contagens'); await clicar(w, '#uso-confirmar-sim');
    await esperar(w, () => document.querySelector('#uso-confirmar').hidden);
    const zerados = await api(w, 'listarUso'); assert.equal(zerados.recentes.length, 1); assert.equal(zerados.maisUtilizados.length, 0);
    assert((await B.carregarBiblioteca(c)).snippets.find(s => s.trigger === ';aa').favorito);
    verificacoes.push('Configurações cancela ou limpa listas independentemente, preservando snippets e favoritos');

    externa = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, preload: c.preloadPrincipal } });
    await externa.loadURL('about:blank');
    const negado = await avaliar(externa, () => window.textcdsp.listarUso().then(() => false, e => e.message));
    assert.match(negado, /origem não autorizada/); externa.destroy();
    assert.deepEqual(erros, []);
    verificacoes.push('IPC de Meu uso recusa outra janela; nenhuma exceção nas páginas');
    await fs.writeFile(path.join(saida, 'resultado.json'), JSON.stringify({ ok: true, verificacoes }, null, 2));
    console.log(JSON.stringify({ ok: true, verificacoes }, null, 2));
  } catch (e) { codigo = 1; console.error(e); }
  finally { if (externa && !externa.isDestroyed()) externa.destroy(); if (w && !w.isDestroyed()) w.destroy(); app.exit(codigo); }
});
