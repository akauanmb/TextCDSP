'use strict';

// A lista do que um html pode ter (src/shared/formatacao.js, Marco 15). Função pura, só com texto em memória.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const F = require('../src/shared/formatacao');

const limpo = (html) => F.limparHtml(html).html;

// ---------------------------------------------------------------------------
// As listas
// ---------------------------------------------------------------------------

test('as listas da decisão: fontes, tamanhos, tags e estilos', () => {
  assert.deepEqual([...F.FONTES], ['Arial', 'Times New Roman', 'Calibri', 'Verdana', 'Courier New', 'Times', 'Georgia', 'Arial Unicode MS', 'Roboto']);
  assert.deepEqual([...F.TAMANHOS_PT], [10, 11, 12, 14, 16, 18]);
  assert.deepEqual([...F.TAGS_PERMITIDAS], ['p', 'h2', 'br', 'b', 'i', 'u', 's', 'sup', 'span', 'ol', 'ul', 'li', 'a', 'table', 'tr', 'td', 'th']); // h2: P25
  assert.deepEqual([...F.PROPRIEDADES_PERMITIDAS], ['color', 'background-color', 'font-family', 'font-size']);
});

// ---------------------------------------------------------------------------
// Tokenizador e entidades
// ---------------------------------------------------------------------------

test('analisarHtml: árvore de elementos e textos, com atributos e estilo', () => {
  const [p] = F.analisarHtml('<p class="x">Oi <span style="color: red; font-size:14pt">tudo</span> bem</p>');
  assert.equal(p.tag, 'p');
  assert.deepEqual(p.atributos, { class: 'x' });
  assert.deepEqual(p.filhos.map((n) => n.tipo), ['texto', 'elemento', 'texto']);
  assert.deepEqual(p.filhos[1].estilo, { color: 'red', 'font-size': '14pt' });
  assert.equal(p.filhos[1].filhos[0].valor, 'tudo');
});

test('analisarHtml: entidades nomeadas e numéricas viram o caractere', () => {
  const [p] = F.analisarHtml('<p>a &amp; b &lt;c&gt; &quot;d&quot; &#39;e&#39; &#x41;&#66; &nbsp;f &foo; &#0;</p>');
  assert.equal(p.filhos[0].valor, `a & b <c> "d" 'e' AB ${String.fromCharCode(160)}f &foo; &#0;`);
});

test('analisarHtml: tags e atributos em maiúsculas, aspas simples, sem aspas e sem valor', () => {
  const [p] = F.analisarHtml("<P ID=a CLASS='b c' hidden>x</P>");
  assert.equal(p.tag, 'p');
  assert.deepEqual(p.atributos, { id: 'a', class: 'b c', hidden: '' });
});

test('analisarHtml: um ">" dentro de um atributo entre aspas não fecha a tag', () => {
  const [span] = F.analisarHtml('<span title="a > b" style="color:#c00000">x</span>');
  assert.equal(span.atributos.title, 'a > b');
  assert.equal(span.filhos[0].valor, 'x');
});

test('analisarHtml: comentários, doctype e instruções somem; "<" solto é texto', () => {
  const nos = F.analisarHtml('<!DOCTYPE html><!-- nota --><?xml v?>a < b e 1<2<p>x</p>');
  assert.equal(nos[0].tipo, 'texto');
  assert.equal(nos[0].valor, 'a < b e 1<2');
  assert.equal(nos[1].tag, 'p');
});

test('analisarHtml: o conteúdo de script e style é texto cru (um "<" lá dentro não abre tag)', () => {
  const [s, p] = F.analisarHtml('<script>if (a<b) { x = "</p>"; }</script><p>fica</p>');
  assert.equal(s.tag, 'script');
  assert.equal(s.filhos.length, 1);
  assert.match(s.filhos[0].valor, /^if \(a<b\)/);
  assert.equal(p.tag, 'p');
});

test('analisarHtml: p dentro de p e li dentro de li fecham o anterior; sublista não', () => {
  assert.equal(limpo('<p>a<p>b'), '<p>a</p><p>b</p>');
  assert.equal(limpo('<ol><li>a<li>b</ol>'), '<ol><li>a</li><li>b</li></ol>');
  assert.equal(limpo('<ul><li>a<ul><li>x</li></ul></li><li>b</li></ul>'), '<ul><li>a<ul><li>x</li></ul></li><li>b</li></ul>');
});

test('analisarHtml: nunca lança erro com html malformado', () => {
  const ruins = ['<', '<p', '<p x="', '</', '</p', '<<<>>>', '<b><i></b></i>', '</p>sobra', '<p>aberto', '<!--', '<script>', '<style', '&', '&#', '', null, undefined, 123,
    '<a href="x" ', '<span style=>x</span>', '<b/>x', '<br/><br />'];
  for (const ruim of ruins) {
    assert.doesNotThrow(() => F.analisarHtml(ruim), String(ruim));
    assert.doesNotThrow(() => F.limparHtml(ruim), String(ruim));
    assert.doesNotThrow(() => F.conferirHtml(ruim), String(ruim));
  }
});

test('aninhamento muito fundo não estoura a pilha', () => {
  const fundo = '<b>'.repeat(50000) + 'x' + '</b>'.repeat(50000);
  assert.doesNotThrow(() => F.limparHtml(fundo));
  assert.match(limpo(fundo), /x/);
});

// ---------------------------------------------------------------------------
// limparHtml
// ---------------------------------------------------------------------------

test('limparHtml: o que já está na lista passa sem mudar', () => {
  const html = '<p><b>DOS PEDIDOS</b></p><p>o <i>ESTADO</i> <u>requer</u> <s>nada</s>:</p><ol><li>um</li><li>dois</li></ol><ul><li>a</li></ul><p>linha<br>outra</p>';
  assert.deepEqual(F.limparHtml(html), { html, removidos: [] });
});

test('limparHtml: cor, grifo, fonte e tamanho da lista ficam', () => {
  const html = '<span style="color:#c00000;background-color:#ffff00;font-family:\'Times New Roman\';font-size:14pt">x</span>';
  assert.equal(limpo(html), html);
});

test('limparHtml: script, style, iframe, object e template saem COM o conteúdo; head também', () => {
  const entrada = '<p>a</p><script>alert(1)</script><style>p{color:red}</style><iframe src="x">dentro</iframe><object>o</object><template><b>t</b></template><head><title>tit</title></head><p>b</p>';
  const r = F.limparHtml(entrada);
  assert.equal(r.html, '<p>a</p><p>b</p>');
  for (const tag of ['script', 'style', 'iframe', 'object', 'template', 'head']) assert.ok(r.removidos.some((x) => x.includes(`<${tag}>`)), tag);
});

test('limparHtml: strong vira b e em vira i', () => {
  assert.equal(limpo('<strong>forte</strong> e <em>ênfase</em>'), '<b>forte</b> e <i>ênfase</i>');
});

test('limparHtml: tag desconhecida perde a tag e mantém o texto', () => {
  const r = F.limparHtml('<div><h1>Título</h1><a href="javascript:alert(1)">link</a><img src="x.png"><font color="red">f</font></div>');
  // <div> e <h1> não estão na lista, mas separam linhas: a quebra fica (o título vira negrito), a quebra do fim não.
  assert.equal(r.html, '<b>Título</b><br>linkf');
  // Marco 24: o <a> está na lista; sai porque o endereço (javascript:) não é aceito.
  assert.ok(r.removidos.includes('link com endereço que o TextCDSP não aceita') && r.removidos.includes('<img>'));
});

test('limparHtml: todo atributo sai, exceto o style do span e do p (onclick, href, class, id...)', () => {
  const r = F.limparHtml('<p onclick="x()" class="c" id="i" style="color:red"><b title="t" style="color:#ff0000">a</b> <span class="k" style="color:#ff0000" onmouseover="y()">b</span></p>');
  assert.equal(r.html, '<p><b>a</b> <span style="color:#ff0000">b</span></p>');
  // No <p> o style continua valendo, mas só para o alinhamento: a cor dele sai (e é registrada como estilo).
  for (const atributo of ['onclick', 'class', 'id', 'title', 'onmouseover']) assert.ok(r.removidos.includes(`atributo ${atributo}`), atributo);
  assert.ok(r.removidos.includes('atributo style'), 'o style do <b> sai');
  assert.ok(r.removidos.includes('estilo color'), 'a cor do <p> sai');
});

test('alinhamento do parágrafo: text-align no <p> (left, center, right, justify) fica; outros valores e outras tags não', () => {
  const alinha = (valor) => limpo(`<p style="text-align:${valor}">x</p>`);
  assert.equal(alinha('justify'), '<p style="text-align:justify">x</p>');
  assert.equal(alinha('center'), '<p style="text-align:center">x</p>');
  assert.equal(alinha('right'), '<p style="text-align:right">x</p>');
  assert.equal(alinha('left'), '<p style="text-align:left">x</p>');
  assert.equal(alinha('JUSTIFY'), '<p style="text-align:justify">x</p>');
  assert.equal(alinha('both'), '<p>x</p>');
  assert.equal(alinha('start'), '<p>x</p>');
  // margin-left (recuo do parágrafo, P22) fica, arredondado ao nível de 36 pt mais próximo (40 px = 30 pt: um nível).
  assert.equal(limpo('<p style="text-align:center;margin-left:40px;color:#ff0000">x</p>'), '<p style="text-align:center;margin-left:30pt">x</p>');
  // No <span> e em outras tags o alinhamento não vale.
  assert.equal(limpo('<span style="text-align:center">x</span>'), 'x');
  assert.equal(limpo('<li style="text-align:center">x</li>'), '<li>x</li>');
  assert.equal(limpo('<b style="text-align:center">x</b>'), '<b>x</b>');
});

test('alinhamento: o <p> alinhado convive com span de cor, e limpar o já limpo não muda', () => {
  const html = '<p style="text-align:justify"><b>Negrito</b> e <span style="color:#c00000;font-size:14pt">cor</span></p><p style="text-align:center">centro</p><p>&nbsp;</p>';
  assert.equal(limpo(html), html);
  assert.equal(limpo(limpo(html)), html);
});

test('conferirHtml: text-align no <p> com valor da lista passa; valor fora da lista, ou em outra tag, não', () => {
  assert.deepEqual(F.conferirHtml('<p style="text-align:justify">a</p><p style="text-align:center">b</p><p style="text-align:left">c</p><p style="text-align:right">d</p>'), []);
  assert.deepEqual(tipos('<p style="text-align:both">a</p>'), ['estilo']);
  assert.deepEqual(tipos('<p style="color:#ff0000">a</p>'), ['estilo']);
  assert.deepEqual(tipos('<span style="text-align:center">a</span>'), ['estilo']);
  assert.deepEqual(tipos('<li style="text-align:center">a</li>'), ['atributo']);
});

test('limparHtml: cores viram #rrggbb (rgb, rgba opaco, #rgb e nomes); transparente sai', () => {
  const caso = (valor) => limpo(`<span style="color:${valor}">x</span>`);
  assert.equal(caso('rgb(192, 0, 0)'), '<span style="color:#c00000">x</span>');
  assert.equal(caso('rgba(0,0,255,1)'), '<span style="color:#0000ff">x</span>');
  assert.equal(caso('#F00'), '<span style="color:#ff0000">x</span>');
  assert.equal(caso('#C00000'), '<span style="color:#c00000">x</span>');
  assert.equal(caso('Red'), '<span style="color:#ff0000">x</span>');
  assert.equal(caso('rgba(0,0,0,0)'), 'x');
  assert.equal(caso('transparent'), 'x');
  assert.equal(caso('rgb(300,0,0)'), 'x');
  assert.equal(caso('vermelhão'), 'x');
  assert.equal(caso('var(--x)'), 'x');
});

test('limparHtml: font-size px vira pt (x 0,75) e preserva o tamanho exato', () => {
  const tam = (valor) => limpo(`<span style="font-size:${valor}">x</span>`);
  assert.equal(tam('16px'), '<span style="font-size:12pt">x</span>');
  assert.equal(tam('14pt'), '<span style="font-size:14pt">x</span>');
  assert.equal(tam('15px'), '<span style="font-size:11.25pt">x</span>'); // 11,25 pt
  assert.equal(tam('9pt'), '<span style="font-size:9pt">x</span>');
  assert.equal(tam('40pt'), '<span style="font-size:40pt">x</span>');
  assert.equal(tam('13pt'), '<span style="font-size:13pt">x</span>'); // empate: o menor
  assert.equal(tam('1.5em'), 'x');
  assert.equal(tam('large'), 'x');
  assert.equal(tam('120%'), 'x');
});

test('limparHtml: fonte fora da lista é removida; da lista fica com o nome canônico', () => {
  const fonte = (valor) => limpo(`<span style="font-family:${valor}">x</span>`);
  assert.equal(fonte('Comic Sans MS'), 'x');
  assert.equal(fonte("'Comic Sans MS', cursive"), 'x');
  assert.equal(fonte('arial'), '<span style="font-family:Arial">x</span>');
  assert.equal(fonte("'TIMES NEW ROMAN', serif"), '<span style="font-family:\'Times New Roman\'">x</span>');
  assert.equal(fonte("Georgia, 'Courier New', monospace"), '<span style="font-family:Georgia">x</span>');
});

test('limparHtml: outras propriedades saem e um span sem estilo some (o texto fica)', () => {
  const r = F.limparHtml('<span style="position:absolute;top:0;color:#ff0000">a</span><span style="position:fixed">b</span><span>c</span><span style="">d</span>');
  assert.equal(r.html, '<span style="color:#ff0000">a</span>bcd');
  assert.ok(r.removidos.includes('estilo position') && r.removidos.includes('estilo top'));
});

test('limparHtml: a ordem das propriedades é sempre a mesma', () => {
  assert.equal(
    limpo('<span style="font-size:12pt;font-family:Arial;background-color:#ffff00;color:#c00000">x</span>'),
    '<span style="color:#c00000;background-color:#ffff00;font-family:Arial;font-size:12pt">x</span>',
  );
});

test('limparHtml: {{variavel}} e {{form1.campo}} ficam intactos, dentro e fora de tags', () => {
  const html = '<p>{{data}} <b>{{form1.nome}}</b> <span style="color:#c00000">{{ form1.cnj }}</span></p>';
  assert.equal(limpo(html), html);
});

test('limparHtml: o texto é escapado na saída (& < > ")', () => {
  assert.equal(limpo('<p>a &amp; b &lt;c&gt; &quot;d&quot;</p>'), '<p>a &amp; b &lt;c&gt; &quot;d&quot;</p>');
  assert.equal(limpo('<p>1 < 2 & 3 > 2</p>'), '<p>1 &lt; 2 &amp; 3 &gt; 2</p>');
  // Texto que parece tag mas veio como entidade não vira tag.
  assert.equal(limpo('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
});

test('limparHtml: idempotente (limpar o já limpo não muda nada)', () => {
  const entradas = [
    '<p>a<p>b <strong>c</strong> <span style="color: rgb(1,2,3); font-size:16px; font-family: arial">d &amp; e</span></p><script>x</script>',
    '<ol><li>a<li>b</ol><ul><li><b>c</b></li></ul>x<br/>y',
    '<div><h1 onclick="x">T</h1> {{form1.campo}} &nbsp; &lt;a&gt;</div>',
    '<b><i></b></i>texto<<>',
  ];
  for (const entrada of entradas) {
    const primeira = F.limparHtml(entrada);
    const segunda = F.limparHtml(primeira.html);
    assert.equal(segunda.html, primeira.html, entrada);
    assert.deepEqual(segunda.removidos, [], entrada);
  }
});

test('limparHtml: html vazio ou sem texto vira ""', () => {
  assert.equal(limpo(''), '');
  assert.equal(limpo(null), '');
  assert.equal(limpo('<script>x</script>'), '');
});

// ---------------------------------------------------------------------------
// conferirHtml (o validador)
// ---------------------------------------------------------------------------

const tipos = (html) => F.conferirHtml(html).map((p) => p.tipo);

test('conferirHtml: html dentro da lista não tem problema', () => {
  assert.deepEqual(F.conferirHtml('<p><b>a</b> <span style="color:#c00000;background-color:#ffff00;font-family:\'Times New Roman\';font-size:14pt">b</span></p><ol><li>x</li></ol><ul><li>y</li></ul>{{form1.nome}}'), []);
  assert.deepEqual(F.conferirHtml('<span style="font-family:Courier New">x</span>'), []);
  assert.deepEqual(F.conferirHtml('texto puro sem tag'), []);
  assert.deepEqual(F.conferirHtml(''), []);
});

test('conferirHtml: tags fora da lista, com o nome da tag na mensagem', () => {
  assert.deepEqual(tipos('<script>x</script>'), ['tag']);
  assert.match(F.conferirHtml('<img src="x">')[0].mensagem, /<img>/);
  // Marco 24: <a> está na lista; o endereço "x" não é um endereço completo (atributo recusado).
  assert.deepEqual(tipos('<div>a</div><h1>b</h1><a href="x">c</a>'), ['tag', 'tag', 'atributo']);
  // strong e em não estão na lista: o validador pede b e i.
  assert.deepEqual(tipos('<strong>a</strong>'), ['tag']);
});

test('conferirHtml: atributos fora da lista (só style, e só no span)', () => {
  assert.deepEqual(tipos('<p onclick="x()">a</p>'), ['atributo']);
  assert.deepEqual(tipos('<b style="color:#ff0000">a</b>'), ['atributo']);
  assert.deepEqual(tipos('<span class="x" style="color:#ff0000">a</span>'), ['atributo']);
});

test('conferirHtml: estilos fora da lista e valores fora do padrão', () => {
  assert.match(F.conferirHtml('<span style="position:absolute">x</span>')[0].mensagem, /position/);
  assert.deepEqual(tipos('<span style="color:red">x</span>'), ['estilo']); // só #rrggbb
  assert.deepEqual(tipos('<span style="color:#f00">x</span>'), ['estilo']);
  assert.deepEqual(tipos('<span style="background-color:rgb(1,2,3)">x</span>'), ['estilo']);
  assert.deepEqual(tipos('<span style="font-family:Comic Sans MS">x</span>'), ['estilo']);
  assert.deepEqual(tipos('<span style="font-family:Arial, sans-serif">x</span>'), ['estilo']);
  assert.deepEqual(tipos('<span style="font-size:13pt">x</span>'), []);
  assert.deepEqual(tipos('<span style="font-size:16px">x</span>'), ['estilo']);
});

test('conferirHtml: cada problema aparece uma vez só', () => {
  assert.equal(F.conferirHtml('<div>a</div><div>b</div><div>c</div>').length, 1);
});

// ---------------------------------------------------------------------------
// serializarArvore e htmlParaTexto
// ---------------------------------------------------------------------------

test('serializarArvore: escapa o texto e o valor do atributo; br não fecha', () => {
  const arvore = [
    { tipo: 'elemento', tag: 'p', estilo: {}, filhos: [{ tipo: 'texto', valor: '1 < 2 & "x"' }, { tipo: 'elemento', tag: 'br', estilo: {}, filhos: [] }] },
    { tipo: 'elemento', tag: 'span', estilo: { 'font-family': 'Times New Roman', color: '#c00000' }, filhos: [{ tipo: 'texto', valor: 'y' }] },
  ];
  assert.equal(F.serializarArvore(arvore), '<p>1 &lt; 2 &amp; &quot;x&quot;<br></p><span style="color:#c00000;font-family:\'Times New Roman\'">y</span>');
  assert.equal(F.serializarArvore([]), '');
  assert.equal(F.serializarArvore(null), '');
});

test('htmlParaTexto: o mesmo comportamento de antes (mudou só de arquivo)', () => {
  assert.equal(F.htmlParaTexto('<p>a &amp; b</p><p>c<br>d</p><ol><li>x</li></ol>'), 'a & b\nc\nd\nx\n');
});

test('cortarArvore: corta depois de N caracteres de texto', () => {
  const { arvore } = F.limparArvore('<p>abcdef<b>ghij</b></p><p>kl</p>');
  assert.equal(F.serializarArvore(F.cortarArvore(arvore, 8)), '<p>abcdef<b>gh…</b></p>');
  assert.equal(F.serializarArvore(F.cortarArvore(arvore, 1000)), F.serializarArvore(arvore));
});

// ---------------------------------------------------------------------------
// Pureza e navegador
// ---------------------------------------------------------------------------

test('formatacao.js é puro: não importa nada e não usa DOM, fs nem Electron', () => {
  const codigo = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'shared', 'formatacao.js'), 'utf8');
  const semComentarios = codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.deepEqual([...semComentarios.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)], []);
  assert.doesNotMatch(semComentarios, /\b(document|window|innerHTML|DOMParser)\b/);
});

test('no navegador (sem module), o arquivo publica window.CDSPFormatacao', () => {
  const codigo = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'shared', 'formatacao.js'), 'utf8');
  const janela = {};
  vm.runInNewContext(codigo, { self: janela });
  assert.equal(typeof janela.CDSPFormatacao.limparHtml, 'function');
  assert.equal(janela.CDSPFormatacao.limparHtml('<b>x</b><script>y</script>').html, '<b>x</b>');
  assert.deepEqual([...janela.CDSPFormatacao.FONTES], [...F.FONTES]);
});

// ---------------------------------------------------------------------------
// Colar de fora (Google Docs e páginas da web): Marco 16
// ---------------------------------------------------------------------------

const HTML_DO_DOCS = '<meta charset=\'utf-8\'><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr" style="line-height:1.38;margin-top:0pt"><span style="font-size:11pt;font-family:Arial,sans-serif;color:#000000;background-color:transparent;font-weight:700;font-style:normal;text-decoration:none;vertical-align:baseline;white-space:pre-wrap;">Negrito</span><span style="font-size:11pt;font-family:Arial;color:#ff0000;background-color:#ffff00;font-weight:400;font-style:italic;text-decoration:underline"> vermelho grifado</span></p></b>';

test('colar do Google Docs: negrito, itálico e sublinhado que vêm como ESTILO viram b, i e u; o <b> externo "normal" some', () => {
  const r = limpo(HTML_DO_DOCS);
  assert.equal(r, '<p style="margin-top:0pt;line-height:1.38"><b><span style="color:#000000;font-family:Arial;font-size:11pt">Negrito</span></b><i><u><span style="color:#ff0000;background-color:#ffff00;font-family:Arial;font-size:11pt"> vermelho grifado</span></u></i></p>');
  assert.equal(limpo(r), r, 'limpar de novo não muda');
});

test('estilo de ênfase: font-weight (bold e 600 a 900), font-style, text-decoration (underline e line-through)', () => {
  assert.equal(limpo('<span style="font-weight:bold">a</span>'), '<b>a</b>');
  assert.equal(limpo('<span style="font-weight:600">a</span><span style="font-weight:900">b</span>'), '<b>a</b><b>b</b>');
  assert.equal(limpo('<span style="font-weight:500">a</span><span style="font-weight:normal">b</span>'), 'ab');
  assert.equal(limpo('<span style="font-style:italic">a</span>'), '<i>a</i>');
  assert.equal(limpo('<span style="text-decoration:underline">a</span>'), '<u>a</u>');
  assert.equal(limpo('<span style="text-decoration-line:line-through">a</span>'), '<s>a</s>');
  assert.equal(limpo('<span style="text-decoration:underline line-through;color:#ff0000">a</span>'), '<u><s><span style="color:#ff0000">a</span></s></u>');
});

test('tags b, i, u e s com estilo "normal" são desfeitas; sem estilo contrário continuam valendo', () => {
  assert.equal(limpo('<b style="font-weight:normal">a</b>'), 'a');
  assert.equal(limpo('<i style="font-style:normal">a</i>'), 'a');
  assert.equal(limpo('<u style="text-decoration:none">a</u>'), 'a');
  assert.equal(limpo('<b style="font-weight:700">a</b><b>b</b>'), '<b>a</b><b>b</b>');
  assert.equal(limpo('<strong style="font-weight:normal">a</strong>'), 'a');
});

test('páginas da web: div, h1..h6 e blockquote separam linhas; título vira negrito; tabela fica tabela (Marco 25)', () => {
  assert.equal(limpo('<div>a</div><div>b</div>'), 'a<br>b');
  assert.equal(limpo('antes<div>meio</div>depois'), 'antes<br>meio<br>depois');
  assert.equal(limpo('<h2>Título</h2><p>texto</p>'), '<h2>Título</h2><p>texto</p>');
  assert.equal(limpo('<table><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table>'), '<table><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table>');
  // tr e td soltos (fora de uma tabela) continuam virando texto.
  assert.equal(limpo('<tr><td>a</td><td>b</td></tr>'), 'a b ');
  assert.equal(limpo('<div><div>fundo</div></div>'), 'fundo');
});

test('a quebra que nós pomos entre blocos não vale no fim; o <br> que veio no html sempre fica', () => {
  assert.equal(limpo('<div>a</div>'), 'a');
  assert.equal(limpo('<p>a</p><br>'), '<p>a</p><br>');
  assert.equal(limpo('x<br>'), 'x<br>');
  const idempotente = limpo('<div>a</div><div>b</div><h1>c</h1>');
  assert.equal(limpo(idempotente), idempotente);
});

// ---------------------------------------------------------------------------
// Nomes de caractere (&ldquo; &sect; ...): relato de 01/12/2026, aspas viravam "&ldquo;" no texto
// ---------------------------------------------------------------------------

test('decodificarEntidades: os nomes do HTML 4 viram o caractere, diferenciando maiúsculas', () => {
  assert.equal(F.decodificarEntidades('&ldquo;a&rdquo; &lsquo;b&rsquo; &ndash; &mdash; &hellip;'), '“a” ‘b’ – — …');
  assert.equal(F.decodificarEntidades('&sect; 1&ordm; 2&ordf; 30&deg; &euro; &laquo;x&raquo; &bull;'), '§ 1º 2ª 30° € «x» •');
  assert.equal(F.decodificarEntidades('&Eacute; &eacute; &Ccedil; &ccedil; &atilde; &otilde;'), 'É é Ç ç ã õ');
  assert.equal(F.decodificarEntidades('&AMP; &NBSP;'), `& ${String.fromCharCode(160)}`);
  // nome que não existe fica como está
  assert.equal(F.decodificarEntidades('&xyz; &Ldquo;'), '&xyz; &Ldquo;');
});

test('htmlParaTexto (prévia e "Copiar texto"): decodifica nomes e códigos, não só os básicos', () => {
  assert.equal(F.htmlParaTexto('<p>&ldquo;tese&rdquo; &#8212; &sect; 2&ordm;</p>'), '“tese” — § 2º\n');
  assert.equal(F.htmlParaTexto('<p>a &amp;ldquo; b</p>'), 'a &ldquo; b\n'); // o texto tem mesmo "&ldquo;" escrito
});

test('limparHtml: o caractere colado sai como caractere, nunca como "&amp;ldquo;"', () => {
  assert.equal(F.limparHtml('<p>&ldquo;precedente&rdquo;</p>').html, '<p>“precedente”</p>');
});

test('repararEntidadesLiterais e repararHtml: consertam o que foi gravado com o defeito, sem mexer num & de verdade', () => {
  assert.equal(F.repararEntidadesLiterais('&ldquo;tese&rdquo; e Fulano & Cia &xyz;'), '“tese” e Fulano & Cia &xyz;');
  assert.equal(F.temEntidadeLiteral('&ldquo;tese&rdquo;'), true);
  assert.equal(F.temEntidadeLiteral('Fulano & Cia; R$ 15.000,00'), false);
  assert.equal(F.htmlTemEntidadeLiteral('<p>&amp;ldquo;tese&amp;rdquo;</p>'), true);
  assert.equal(F.htmlTemEntidadeLiteral('<p>&ldquo;tese&rdquo; Fulano &amp; Cia</p>'), false);
  assert.equal(F.repararHtml('<p><b>&amp;ldquo;tese&amp;rdquo;</b> {{campo}}</p>'), '<p><b>“tese”</b> {{campo}}</p>');
});
// ---------------------------------------------------------------------------
// Marco 24: links
// ---------------------------------------------------------------------------

test('Marco 24: normalizarEndereco aceita só http:// e https:// completos', () => {
  for (const ok of ['https://www.gov.br/saude', 'http://tjmt.jus.br', 'https://x.com/a?b=1&c=2#d', '  https://a.com  ']) {
    assert.equal(F.normalizarEndereco(ok), ok.trim(), ok);
  }
  for (const ruim of ['javascript:alert(1)', 'JAVASCRIPT:x', 'data:text/html,x', 'file:///C:/x', 'ftp://x.com', 'mailto:a@b.com',
    '/relativo', 'www.gov.br', 'https://', 'https://a .com', 'https://a.com/{{campo}}', 'https://user:senha@a.com', 'https://a.com/\u0007',
    `https://a.com/${'x'.repeat(F.TAMANHO_MAXIMO_ENDERECO)}`, '', null, undefined, 123]) {
    assert.equal(F.normalizarEndereco(ruim), null, String(ruim));
  }
});

test('Marco 24: limparHtml mantém o link válido (só o href) e tira o resto', () => {
  const r = F.limparHtml('<p>Veja <a href="https://www.gov.br/saude" target="_blank" style="color:red" onclick="x()"><b>o portal</b></a>.</p>');
  assert.equal(r.html, '<p>Veja <a href="https://www.gov.br/saude"><b>o portal</b></a>.</p>');
  assert.ok(r.removidos.includes('atributo target') && r.removidos.includes('atributo onclick'));
});

test('Marco 24: link sem endereço, com endereço recusado ou dentro de outro link vira só o texto', () => {
  assert.equal(limpo('<a href="javascript:alert(1)">a</a> <a>b</a> <a href="https://a.com/{{x}}">c</a>'), 'a b c');
  assert.equal(limpo('<a href="https://a.com">x <a href="https://b.com">y</a></a>'), '<a href="https://a.com">x y</a>');
  assert.equal(limpo('<a href="https://a.com"></a>fim'), 'fim');
});

test('Marco 24: o endereço sai escapado (aspas e & não quebram o atributo)', () => {
  assert.equal(limpo('<a href="https://x.com/?a=1&amp;b=&quot;2&quot;">q</a>'), '<a href="https://x.com/?a=1&amp;b=&quot;2&quot;">q</a>');
  const arvore = [{ tipo: 'elemento', tag: 'a', atributos: { href: 'https://x.com/"><script>' }, estilo: {}, filhos: [{ tipo: 'texto', valor: 't' }] }];
  assert.equal(F.serializarArvore(arvore), '<a href="https://x.com/&quot;&gt;&lt;script&gt;">t</a>');
});

test('Marco 24: conferirHtml aceita o link válido e acusa o inválido', () => {
  assert.deepEqual(F.conferirHtml('<p><a href="https://www.gov.br">ok</a></p>'), []);
  assert.match(F.conferirHtml('<a href="javascript:x">a</a>')[0].mensagem, /endereço que o TextCDSP não aceita/);
  assert.match(F.conferirHtml('<a>a</a>')[0].mensagem, /sem endereço/);
  assert.match(F.conferirHtml('<a href="https://a.com" target="_blank">a</a>')[0].mensagem, /"target" em <a>/);
  assert.ok(F.conferirHtml('<a href="https://a.com"><a href="https://b.com">x</a></a>').some((p) => /dentro de outro link/.test(p.mensagem)));
});

test('Marco 24: em texto puro o link vira "texto (endereço)"; só o endereço se o texto já for ele', () => {
  assert.equal(F.htmlParaTexto('<p>Veja o <a href="https://gov.br/saude"><b>portal</b></a>.</p>'), 'Veja o portal (https://gov.br/saude).\n');
  assert.equal(F.htmlParaTexto('<a href="https://tjmt.jus.br">https://tjmt.jus.br</a>'), 'https://tjmt.jus.br');
  assert.equal(F.htmlParaTexto('<a href="https://tjmt.jus.br/">https://tjmt.jus.br</a>'), 'https://tjmt.jus.br/');
  assert.equal(F.htmlParaTexto('<a href="https://x.com/?a=1&amp;b=2">x &amp; y</a>'), 'x & y (https://x.com/?a=1&b=2)');
  assert.equal(F.htmlParaTexto('<a href="javascript:x">ruim</a>'), 'ruim');
});

// ---------------------------------------------------------------------------
// Marco 25: tabelas
// ---------------------------------------------------------------------------

test('Marco 25: a tabela sai sempre table > tr > td/th (sem thead/tbody), com borda fina de uma cor', () => {
  const r = F.limparHtml('<table border="1" style="width:100%"><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td style="border:2pt solid #000;vertical-align:top;width:30px">1</td><td>2</td></tr></tbody></table>');
  assert.equal(r.html, '<table><tr><th>A</th><th>B</th></tr><tr><td style="border:2pt solid #000000">1</td><td>2</td></tr></table>');
  assert.ok(r.removidos.includes('atributo border') && r.removidos.includes('atributo style') && r.removidos.includes('estilo width'));
  // Do Google Docs e do Word: a borda vem por lado.
  assert.equal(F.normalizarBorda({ 'border-left': 'solid #ff0000 1pt', 'border-top': 'solid #ff0000 1pt' }), '1pt solid #ff0000');
  assert.equal(F.normalizarBorda({ border: 'none' }), null);
  assert.equal(F.normalizarBorda({ border: '1px dashed #000000' }), '1px dashed #000000');
});

test('Marco 25: linhas curtas ganham células vazias; célula mesclada vira simples; formatação e lista dentro da célula ficam', () => {
  const r = F.limparHtml('<table><tr><td colspan="2"><b>a</b></td></tr><tr><td><ul><li>x</li></ul></td><td><p style="text-align:center">y</p></td></tr></table>');
  assert.equal(r.html, '<table><tr><td><b>a</b></td><td></td></tr><tr><td><ul><li>x</li></ul></td><td><p style="text-align:center">y</p></td></tr></table>');
  assert.ok(r.removidos.includes('célula mesclada (virou célula simples)'));
});

test('Marco 25: tabela dentro de tabela vira texto; acima de 30 x 10 vira parágrafos; tr e td soltos viram texto', () => {
  assert.equal(limpo('<table><tr><td>c<table><tr><td>x</td><td>y</td></tr></table></td></tr></table>'), '<table><tr><td>c<br>x&#9;y</td></tr></table>');
  const larga = `<table><tr>${Array.from({ length: F.COLUNAS_MAXIMAS + 1 }, (_, k) => `<td>${k}</td>`).join('')}</tr></table>`;
  assert.equal(limpo(larga), `<p>${Array.from({ length: F.COLUNAS_MAXIMAS + 1 }, (_, k) => k).join('&#9;')}</p>`);
  assert.equal(limpo('<td>solto</td>'), 'solto ');
});

test('Marco 25: conferirHtml aceita a tabela limpa e acusa o que sai da regra', () => {
  assert.deepEqual(F.conferirHtml('<table><tbody><tr><th>a</th><td style="border:1px solid #000000">b</td></tr></tbody></table>'), []);
  const mensagens = (h) => F.conferirHtml(h).map((p) => p.mensagem).join(' | ');
  assert.match(mensagens('<table><tr><td colspan="2">a</td></tr></table>'), /célula mesclada/);
  assert.match(mensagens('<table><tr><td style="border:2px dashed red">a</td></tr></table>'), /borda inválida/);
  assert.match(mensagens('<table><tr><td style="width:10px">a</td></tr></table>'), /estilo de célula/);
  assert.match(mensagens('<tr><td>a</td></tr>'), /linha de tabela fora de uma tabela/);
  assert.match(mensagens('<td>a</td>'), /célula de tabela fora de uma linha/);
  assert.match(mensagens('<table><tr><td><table><tr><td>x</td></tr></table></td></tr></table>'), /tabela dentro de outra/);
  const grande = `<table>${'<tr><td>x</td></tr>'.repeat(F.LINHAS_MAXIMAS + 1)}</table>`;
  assert.match(mensagens(grande), /mais de 30 linhas/);
});

test('Marco 25: em texto puro, uma linha por linha da tabela, células separadas por tabulação', () => {
  assert.equal(F.htmlParaTexto('<p>Antes</p><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>'), 'Antes\nA\tB\n1\t2\n');
});

// Recuo do parágrafo inteiro (Aumentar/Diminuir recuo, ESPANSO-NOTAS P22): margin-left só em múltiplos de 36 pt, até 8 níveis.
test('recuo do parágrafo: limpeza preserva medidas exatas', () => {
  assert.equal(limpo('<p style="margin-left:36pt">x</p>'), '<p style="margin-left:36pt">x</p>');
  assert.equal(limpo('<p style="margin-left:35.4pt">x</p>'), '<p style=\"margin-left:35.4pt\">x</p>'); // Word (1,25 cm)
  assert.equal(limpo('<p style="margin-left:1.27cm">x</p>'), '<p style="margin-left:36pt">x</p>');
  assert.equal(limpo('<p style="margin-left:96px">x</p>'), '<p style="margin-left:72pt">x</p>');
  assert.equal(limpo('<p style="margin-left:1000pt">x</p>'), '<p style=\"margin-left:1000pt\">x</p>');
  assert.equal(limpo('<p style="margin-left:10pt">x</p>'), '<p style=\"margin-left:10pt\">x</p>');
  assert.equal(limpo('<p style="margin-left:-36pt">x</p>'), '<p style=\"margin-left:-36pt\">x</p>');
  assert.equal(limpo('<p style="margin-left:auto">x</p>'), '<p>x</p>');
  // padding-left não dá recuo no Google Docs (P22): sai.
  assert.equal(limpo('<p style="padding-left:36pt">x</p>'), '<p style="padding-left:36pt">x</p>');
  // Só no <p>.
  assert.equal(limpo('<span style="margin-left:36pt">x</span>'), 'x');
  assert.equal(F.normalizarRecuo('72pt'), '72pt');
  assert.equal(F.nivelDoRecuo('108pt'), 3);
  assert.equal(F.nivelDoRecuo(''), 0);
});

test('recuo do parágrafo: a conferência aceita só os níveis gravados', () => {
  assert.deepEqual(F.conferirHtml('<p style="margin-left:36pt">x</p><p style="text-align:justify;margin-left:288pt">y</p>'), []);
  for (const valor of ['48px', '1.27cm', 'auto', 'NaNpt', '10001pt']) {
    assert.deepEqual(tipos(`<p style="margin-left:${valor}">x</p>`), ['estilo'], valor);
  }
  assert.deepEqual(tipos('<span style="margin-left:36pt">x</span>'), ['estilo']);
});

// Fundo e bordas do parágrafo (ESPANSO-NOTAS P23): background-color e border-top/-right/-bottom/-left no <p>.
const LINHA = '1px solid #000000';
test('fundo do parágrafo: fica no <p>, sempre #rrggbb; branco e transparente saem', () => {
  assert.equal(limpo('<p style="background-color:#F2F2F2">x</p>'), '<p style="background-color:#f2f2f2">x</p>');
  assert.equal(limpo('<p style="background-color:rgb(242, 242, 242)">x</p>'), '<p style="background-color:#f2f2f2">x</p>');
  // O Word cola a forma curta "background".
  assert.equal(limpo('<p class=MsoNormal style=\'background:#FFF2CC\'>x</p>'), '<p style="background-color:#fff2cc">x</p>');
  for (const valor of ['#ffffff', 'white', 'transparent', 'rgba(0, 0, 0, 0)']) {
    assert.equal(limpo(`<p style="background-color:${valor}">x</p>`), '<p>x</p>', valor);
  }
  assert.deepEqual(F.limparHtml('<p style="background-color:white">x</p>').removidos, []);
  // Junto com alinhamento e recuo, na ordem de sempre.
  assert.equal(limpo('<p style="background-color:#f2f2f2;margin-left:72pt;text-align:justify">x</p>'),
    '<p style="text-align:justify;margin-left:72pt;background-color:#f2f2f2">x</p>');
  // No span continua sendo grifo, na mesma ordem de antes (cor, grifo, fonte, tamanho).
  assert.equal(limpo('<span style="font-size:14pt;background-color:#ffff00;color:#ff0000">x</span>'),
    '<span style="color:#ff0000;background-color:#ffff00;font-size:14pt">x</span>');
});

test('bordas do parágrafo: cada lado preserva a espessura e normaliza a cor', () => {
  assert.equal(limpo(`<p style="border-top:${LINHA};border-bottom:${LINHA}">x</p>`), `<p style="border-top:${LINHA};border-bottom:${LINHA}">x</p>`);
  // Google Docs (0.75pt), cor em rgb e a forma curta border (os quatro lados).
  assert.equal(limpo('<p style="border-bottom:solid #2E75B5 0.75pt">x</p>'), '<p style="border-bottom:0.75pt solid #2e75b5">x</p>');
  assert.equal(limpo('<p style="border-top:2px solid rgb(255, 0, 0)">x</p>'), '<p style="border-top:2px solid #ff0000">x</p>');
  assert.equal(limpo('<p style="border:1px solid red">x</p>'),
    '<p style="border-top:1px solid #ff0000;border-right:1px solid #ff0000;border-bottom:1px solid #ff0000;border-left:1px solid #ff0000">x</p>');
  // O lado vale sobre o border; "none" tira o lado.
  assert.equal(limpo('<p style="border:1px solid #000000;border-left:none;border-right:1px solid #0000ff">x</p>'),
    `<p style="border-top:${LINHA};border-right:1px solid #0000ff;border-bottom:${LINHA}">x</p>`);
  // Word: windowtext (sem cor que se saiba ler) é preto; mso-* e padding saem.
  const word = F.limparHtml('<p class=MsoNormal style=\'border:none;border-top:solid windowtext 1.0pt;mso-border-top-alt:solid windowtext .5pt;padding:1.0pt 0cm 0cm 0cm\'>x</p>');
  assert.equal(word.html, '<p style="border-top:1pt solid #000000">x</p>');
  assert.ok(word.removidos.includes('estilo padding'));
  assert.ok(!word.removidos.some((r) => r.startsWith('border')));
  // Só a linha sólida e com espessura: tracejada, pontilhada e zero saem.
  for (const valor of ['0pt solid #000000', 'none', 'hidden']) {
    assert.equal(limpo(`<p style="border-top:${valor}">x</p>`), '<p>x</p>', valor);
  }
  assert.equal(limpo('<p style="border-top:1px dashed #000000">x</p>'), '<p style="border-top:1px dashed #000000">x</p>');
  // Só no <p>: no span e no li não existe.
  assert.equal(limpo(`<span style="border-top:${LINHA}">x</span>`), 'x');
  assert.equal(limpo(`<ul><li style="border-top:${LINHA}">x</li></ul>`), '<ul><li>x</li></ul>');
});

test('fundo e bordas: limpar o já limpo não muda nada; a conferência aceita só a forma gravada', () => {
  const gravado = `<p style="text-align:center;background-color:#fff2cc;border-top:1px solid #2e75b5;border-right:1px solid #2e75b5;border-bottom:1px solid #2e75b5;border-left:1px solid #2e75b5">x</p><p style="background-color:#f2f2f2">&nbsp;</p>`;
  assert.equal(limpo(gravado), gravado);
  assert.deepEqual(F.conferirHtml(gravado), []);
  for (const estilo of ['border-top:0px solid #000000', 'border-top:1px groove #000000', 'border-top:1px solid red', 'border:1px solid #000000', 'background-color:red', 'background:#f2f2f2', 'padding:4pt']) {
    assert.deepEqual(tipos(`<p style="${estilo}">x</p>`), ['estilo'], estilo);
  }
  assert.match(F.conferirHtml('<p style="background-color:red">x</p>')[0].mensagem, /fundo do parágrafo/);
  assert.match(F.conferirHtml('<span style="background-color:red">x</span>')[0].mensagem, /grifo/);
  assert.match(F.conferirHtml('<p style="border-top:2px groove #000000">x</p>')[0].mensagem, /borda de parágrafo/);
  assert.deepEqual(tipos(`<span style="border-top:${LINHA}">x</span>`), ['estilo']);
});

test('normalizarLadoDaBorda, bordasDoParagrafo e fundoDoParagrafo', () => {
  assert.equal(F.normalizarLadoDaBorda('solid #000 1pt'), '1pt solid #000000');
  assert.equal(F.normalizarLadoDaBorda('solid auto'), LINHA);
  assert.equal(F.normalizarLadoDaBorda('1px dashed #000000'), '1px dashed #000000');
  assert.equal(F.normalizarLadoDaBorda(undefined), null);
  assert.deepEqual(F.bordasDoParagrafo({ border: LINHA, 'border-bottom': 'none' }), { 'border-top': LINHA, 'border-right': LINHA, 'border-left': LINHA });
  assert.deepEqual(F.bordasDoParagrafo({}), {});
  assert.equal(F.fundoDoParagrafo({ background: '#F2F2F2' }), '#f2f2f2');
  assert.equal(F.fundoDoParagrafo({ 'background-color': '#ffffff' }), null);
  assert.equal(F.fundoDoParagrafo(null), null);
  assert.deepEqual([...F.LADOS_DA_BORDA], ['border-top', 'border-right', 'border-bottom', 'border-left']);
});

// Sobrescrito (ESPANSO-NOTAS P24): a tag sup; o vertical-align:super colado vira sup.
test('sobrescrito: sup fica; vertical-align:super vira sup; baseline e sub não', () => {
  assert.equal(limpo('<p>doutrina<sup>1</sup>, art. 7<sup>o</sup></p>'), '<p>doutrina<sup>1</sup>, art. 7<sup>o</sup></p>');
  // Google Docs e páginas: o estilo vira a tag (o tamanho que vier junto segue a regra de sempre).
  assert.equal(limpo('<span style="vertical-align:super">1</span>'), '<sup>1</sup>');
  assert.equal(limpo('<span style="vertical-align:super;color:#ff0000">1</span>'), '<sup><span style="color:#ff0000">1</span></sup>');
  assert.equal(limpo('<b><sup>1</sup></b>'), '<b><sup>1</sup></b>');
  // baseline (o Docs põe em todo texto) e sub não são sobrescrito; <sup style="vertical-align:baseline"> desfaz.
  assert.equal(limpo('<span style="vertical-align:baseline">x</span>'), 'x');
  assert.equal(limpo('<sup style="vertical-align:baseline">x</sup>'), 'x');
  assert.equal(limpo('<sub>2</sub>'), '2');
  // Atributos no sup saem.
  assert.equal(limpo('<sup class="x" style="font-size:8pt">1</sup>'), '<sup>1</sup>');
  // Conferência: sup vale; sub e estilo no sup não.
  assert.deepEqual(F.conferirHtml('<p>a<sup>1</sup></p>'), []);
  assert.deepEqual(tipos('<p>a<sub>1</sub></p>'), ['tag']);
  assert.deepEqual(tipos('<sup style="color:#ff0000">1</sup>'), ['atributo']);
  assert.match(F.conferirHtml('<img>')[0].mensagem, /sobrescrito/);
  assert.equal(F.htmlParaTexto('<p>doutrina<sup>1</sup></p>'), 'doutrina1\n');
});
