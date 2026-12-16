'use strict';

// Painel rápido (Marco 20): a parte pura (src/shared/painelRapido.js).

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/shared/painelRapido');

const monitor = { x: 0, y: 0, width: 1920, height: 1040 };
const segundo = { x: 1920, y: 0, width: 1280, height: 984 };

test('limites: 3 itens visíveis por vez e no máximo 50 resultados', () => {
  assert.equal(P.ITENS_VISIVEIS, 3);
  assert.equal(P.LIMITE_RESULTADOS, 50);
});

test('posicaoDoPainel: canto inferior direito junto do do ícone', () => {
  const icone = { x: 1848, y: 968 }; // ícone de 48 px no canto
  assert.deepEqual(P.posicaoDoPainel(icone, [monitor], monitor, 48), { x: 1848 + 48 - P.LARGURA_PAINEL, y: 968 + 48 - P.ALTURA_PAINEL });
});

test('posicaoDoPainel: ícone no canto de cima à esquerda: o painel cabe inteiro na tela', () => {
  assert.deepEqual(P.posicaoDoPainel({ x: 0, y: 0 }, [monitor], monitor, 48), { x: 0, y: 0 });
});

test('posicaoDoPainel: no monitor do ícone (dois monitores), nunca atravessando para o outro', () => {
  const p = P.posicaoDoPainel({ x: 1930, y: 10 }, [monitor, segundo], monitor, 48);
  assert.ok(p.x >= segundo.x && p.x + P.LARGURA_PAINEL <= segundo.x + segundo.width, JSON.stringify(p));
  assert.ok(p.y >= 0 && p.y + P.ALTURA_PAINEL <= segundo.height, JSON.stringify(p));
});

test('posicaoDoPainel: sem posição do ícone, canto inferior direito do monitor principal', () => {
  const p = P.posicaoDoPainel(null, [monitor], monitor, 48);
  assert.equal(p.x + P.LARGURA_PAINEL, monitor.width - 24);
  assert.equal(p.y + P.ALTURA_PAINEL, monitor.height - 24);
});

const snippet = (id, trigger, extra = {}) => ({ id, trigger, label: `Nome ${trigger}`, origem: 'oficial', categoria: 'Aline', preview: 'texto', tipo: 'texto', formato: 'replace', campos: [], temVariaveis: false, ...extra });

test('filtro do painel é aplicado antes do limite e dos favoritos, inclusive sem texto', () => {
  const itens = [...Array.from({ length: 60 }, (_, n) => snippet('fora'+n, '/fora'+n)),
    snippet('a', '/aa', { categoria: 'Tópicos/Terapias/Atalhos' }), snippet('b', '/bb', { categoria: 'Tópicos/Terapias/ABA/Atalhos' })];
  const opcoes = { pasta: 'Tópicos/Terapias', favoritos: [itens[0], itens[61]] };
  assert.deepEqual(P.resultadosDaBusca(itens, 'texto', opcoes).map(s => s.id), ['b', 'a']);
  assert.deepEqual(P.resultadosDaBusca(itens, '', opcoes).map(s => s.id), ['b', 'a']);
});

test('montarListaDoPainel: itens enxutos, favoritos na ordem de favoritar, e se pode inserir', () => {
  const dados = {
    snippets: [snippet('a', '/a'), snippet('b', '/b', { favorito: true, tipo: 'formulario', campos: [{ nome: 'x' }] }), snippet('p', '/p', { origem: 'pessoal', favorito: true })],
    favoritos: ['p', 'b', 'sumiu'],
  };
  const r = P.montarListaDoPainel(dados);
  assert.deepEqual(r.favoritos.map((i) => i.id), ['p', 'b']);
  assert.equal(r.itens.find((i) => i.id === 'a').podeInserir, true);
  assert.equal(r.itens.find((i) => i.id === 'b').podeInserir, false, 'com campos que o TextCDSP não preenche, não insere: o painel copia');
  assert.equal(r.itens.find((i) => i.id === 'b').precisaPreencher, false);
  assert.equal(r.itens.find((i) => i.id === 'p').categoria, 'Pessoal');
  assert.deepEqual(Object.keys(r.itens[0]).sort(), ['categoria', 'comeco', 'comecoFormatado', 'favorito', 'id', 'label', 'podeInserir', 'precisaPreencher', 'preview', 'trigger']);
  // Marco 21: com campos preenchíveis, insere pelo formulário da janela completa.
  const comCampos = P.itemDoPainel(snippet('c', '/c', { tipo: 'formulario', formato: 'replace', campos: [{ nome: 'x' }], preenchivel: true, precisaPreencher: true }));
  assert.equal(comCampos.podeInserir, true);
  assert.equal(comCampos.precisaPreencher, true);
});

test('itemDoPainel: o começo do texto é cortado (o texto inteiro não vai ao painel)', () => {
  const i = P.itemDoPainel(snippet('a', '/a', { preview: 'x'.repeat(300) }));
  assert.ok(i.comeco.length <= 120);
  assert.ok(i.comeco.endsWith('…'));
});

test('resultadosDaBusca: vazio sem texto; filtra sem acento nem maiúscula; no máximo 50', () => {
  const itens = P.montarListaDoPainel({ snippets: [snippet('a', '/cont', { label: 'Contestação' }), snippet('b', '/hoje')] }).itens;
  assert.deepEqual(P.resultadosDaBusca(itens, '   '), []);
  assert.deepEqual(P.resultadosDaBusca(itens, 'CONTESTACAO').map((i) => i.id), ['a']);
  const muitos = P.montarListaDoPainel({ snippets: Array.from({ length: 80 }, (_, k) => snippet(`s${k}`, `/s${k}`)) }).itens;
  assert.equal(P.resultadosDaBusca(muitos, 'texto').length, 50);
});

test('resultadosDaBusca: os favoritos que combinam vêm primeiro, na ordem dos favoritos, e sem repetir', () => {
  const lista = P.montarListaDoPainel({
    snippets: [
      snippet('a', '/contagemhoje', { label: 'Contagem hoje' }),
      snippet('b', '/contagemidade', { label: 'Contagem idade', favorito: true }),
      snippet('c', '/presidente', { label: 'Presidente', favorito: true }),
      snippet('d', '/contagemacao', { label: 'Contagem ação', favorito: true }),
      snippet('e', '/contagemfim', { label: 'Contagem fim' }),
    ],
    favoritos: ['d', 'c', 'b'],
  });
  const ids = P.resultadosDaBusca(lista.itens, 'contagem', { favoritos: lista.favoritos }).map((i) => i.id);
  // d e b são favoritos e combinam (na ordem dos favoritos); c é favorito mas não combina; a e e, na ordem de sempre.
  assert.deepEqual(ids, ['d', 'b', 'a', 'e']);
  assert.equal(new Set(ids).size, ids.length);
});

test('resultadosDaBusca: o limite não corta um favorito que combina', () => {
  const snippets = Array.from({ length: 80 }, (_, k) => snippet(`s${k}`, `/s${k}`));
  snippets.push(snippet('fav', '/ultimo', { favorito: true }));
  const lista = P.montarListaDoPainel({ snippets, favoritos: ['fav'] });
  const r = P.resultadosDaBusca(lista.itens, 'texto', { favoritos: lista.favoritos });
  assert.equal(r.length, 50);
  assert.equal(r[0].id, 'fav');
});

// ---------------------------------------------------------------------------
// Marco 23: o começo do texto com a formatação
// ---------------------------------------------------------------------------

const { limparArvore } = require('../src/shared/formatacao');
const arvoreDe = (html) => limparArvore(html).arvore;
// O texto do resumo, sem as marcas.
const textoDe = (nos) => (nos || []).map((n) => (n.tipo === 'texto' ? n.valor : textoDe(n.filhos))).join('');

test('resumoFormatado: mantém negrito, itálico, sublinhado, tachado, cor e grifo numa linha só', () => {
  const r = P.resumoFormatado(arvoreDe('<p><b>Excelentíssimo</b> Senhor <span style="color:#c00000;background-color:#ffff00">Juiz</span></p><p><i>de</i> <u>Direito</u> <s>da</s></p>'));
  assert.equal(textoDe(r), 'Excelentíssimo Senhor Juiz de Direito da');
  assert.deepEqual(r.filter((n) => n.tipo === 'elemento').map((n) => n.tag), ['b', 'span', 'i', 'u', 's']);
  assert.deepEqual(r.find((n) => n.tag === 'span').estilo, { color: '#c00000', 'background-color': '#ffff00' });
});

test('resumoFormatado: fonte, tamanho e alinhamento não entram (a linha não muda de altura)', () => {
  const r = P.resumoFormatado(arvoreDe('<p style="text-align:center"><span style="font-family:Arial;font-size:18pt;color:#0070c0">azul</span> e <b>negrito</b></p>'));
  assert.deepEqual(r[0], { tipo: 'elemento', tag: 'span', estilo: { color: '#0070c0' }, filhos: [{ tipo: 'texto', valor: 'azul' }] });
  assert.ok(!JSON.stringify(r).includes('font-'));
  assert.ok(!JSON.stringify(r).includes('text-align'));
});

test('resumoFormatado: parágrafos, listas, quebras e linhas em branco viram um espaço só; o espaço fica fora da marca', () => {
  const r = P.resumoFormatado(arvoreDe('<p>um</p><p>&nbsp;</p><p>dois<br>três</p><ol><li><u>quatro</u></li><li>cinco</li></ol>'));
  assert.equal(textoDe(r), 'um dois três quatro cinco');
  const u = r.find((n) => n.tag === 'u');
  assert.equal(textoDe([u]), 'quatro');
});

test('resumoFormatado: corta no tamanho do começo, termina em "…" e não deixa marca aberta', () => {
  const longo = `<p><b>${'palavra '.repeat(40)}</b></p>`;
  const r = P.resumoFormatado(arvoreDe(longo));
  const texto = textoDe(r);
  assert.equal(texto.length, P.TAMANHO_COMECO);
  assert.ok(texto.endsWith('…'));
  assert.equal(r[0].tag, 'b', 'o corte cai dentro do negrito e ele continua fechado na árvore');
  assert.equal(textoDe(P.resumoFormatado(arvoreDe('<p><b>Excelentíssimo</b> Senhor</p>'), 20)), 'Excelentíssimo Senh…');
});

test('resumoFormatado: sem marca que valha no resumo (ou árvore inválida), devolve null', () => {
  assert.equal(P.resumoFormatado(arvoreDe('<p>só texto <span style="font-size:14pt">grande</span></p>')), null);
  assert.equal(P.resumoFormatado(null), null);
  assert.equal(P.resumoFormatado(arvoreDe('<p><b> </b></p>')), null);
});

test('itemDoPainel: comecoFormatado só nos formatados (html); texto simples fica null', () => {
  const html = P.itemDoPainel(snippet('h', '/h', { formato: 'html', tipo: 'formatado', previewFormatado: arvoreDe('<p><b>Oi</b> você</p>') }));
  assert.equal(textoDe(html.comecoFormatado), 'Oi você');
  assert.equal(P.itemDoPainel(snippet('t', '/t')).comecoFormatado, null);
  // Um replace com previewFormatado por engano não vira formatado.
  assert.equal(P.itemDoPainel(snippet('x', '/x', { previewFormatado: arvoreDe('<b>x</b>') })).comecoFormatado, null);
});

test('Marco 24: o link entra no resumo (com o endereço), sem as outras marcas virarem link', () => {
  const r = P.resumoFormatado(arvoreDe('<p>Veja o <a href="https://gov.br/saude"><b>portal</b></a>.</p>'));
  assert.equal(textoDe(r), 'Veja o portal.');
  const a = r.find((n) => n.tag === 'a');
  assert.equal(a.href, 'https://gov.br/saude');
  assert.equal(a.filhos[0].tag, 'b');
});

test('Marco 25: tabela no resumo: células separadas por " | "', () => {
  const r = P.resumoFormatado(arvoreDe('<p><b>Pedidos</b></p><table><tr><th>Med</th><th>Qtd</th></tr><tr><td>Insulina</td><td>3</td></tr></table>'));
  assert.equal(textoDe(r), 'Pedidos Med | Qtd Insulina | 3');
});
