'use strict';

// O extrator de snippets do .docx do Text Blaze (scripts/extrair-docx-textblaze.js), com .docx sintéticos montados aqui:
// os textos reais da CDSP não ficam no repositório.

const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { lerZip, lerFormatacao, lerRelacoes, extrairSnippets, ehNeutroEscuro } = require('../scripts/extrair-docx-textblaze');
const F = require('../src/shared/formatacao');

// ---------------------------------------------------------------------------
// Montagem de um .docx de mentira
// ---------------------------------------------------------------------------

// Zip mínimo: cada entrada [nome, conteudo, comprimir].
function zip(entradas) {
  const locais = [];
  const centrais = [];
  let deslocamento = 0;
  for (const [nome, conteudo, comprimir] of entradas) {
    const dados = Buffer.from(conteudo, 'utf8');
    const gravado = comprimir ? zlib.deflateRawSync(dados) : dados;
    const nomeBuf = Buffer.from(nome, 'utf8');
    const crc = zlib.crc32(dados);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(comprimir ? 8 : 0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(gravado.length, 18);
    local.writeUInt32LE(dados.length, 22);
    local.writeUInt16LE(nomeBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(comprimir ? 8 : 0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(gravado.length, 20);
    central.writeUInt32LE(dados.length, 24);
    central.writeUInt16LE(nomeBuf.length, 28);
    central.writeUInt32LE(deslocamento, 42);
    locais.push(local, nomeBuf, gravado);
    centrais.push(central, nomeBuf);
    deslocamento += 30 + nomeBuf.length + gravado.length;
  }
  const dirCentral = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(entradas.length, 8);
  fim.writeUInt16LE(entradas.length, 10);
  fim.writeUInt32LE(dirCentral.length, 12);
  fim.writeUInt32LE(deslocamento, 16);
  return Buffer.concat([...locais, dirCentral, fim]);
}

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Um run: r('texto', '<w:b/><w:sz w:val="28"/>')
const r = (texto, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(texto)}</w:t></w:r>`;
// Um parágrafo: p(runs, { jc, num: [numId, ilvl] })
const p = (conteudo = '', { jc, num } = {}) => {
  const pPr = `${jc ? `<w:jc w:val="${jc}"/>` : ''}${num ? `<w:numPr><w:ilvl w:val="${num[1]}"/><w:numId w:val="${num[0]}"/></w:numPr>` : ''}`;
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${typeof conteudo === 'string' && !conteudo.startsWith('<') ? (conteudo ? r(conteudo) : '') : conteudo}</w:p>`;
};

// Um snippet no formato da exportação.
const snippet = ({ nome = 'Teste', atalho = '/teste', pasta = 'Pasta A' } = {}, ...corpo) => [
  p(r('========== INÍCIO DO SNIPPET ==========')),
  p(`${r('Nome:', '<w:b/>')}${r(` ${nome}`)}`),
  p(`${r('Atalho:', '<w:b/>')}${r(` ${atalho}`)}`),
  p(`${r('Pasta:', '<w:b/>')}${r(` ${pasta}`)}`),
  p(''),
  ...corpo,
  p(r('========== FIM DO SNIPPET ==========')),
].join('');

const NUMERACAO = `<w:numbering>
  <w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum>
  <w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>`;

const docx = (...partes) => zip([
  ['word/document.xml', `<w:document><w:body>${partes.join('')}</w:body></w:document>`, true],
  ['word/numbering.xml', NUMERACAO, false],
]);
const um = (...corpo) => extrairSnippets(docx(snippet({}, ...corpo)))[0];

// ---------------------------------------------------------------------------
// Zip
// ---------------------------------------------------------------------------

test('lerZip: lê entradas guardadas e comprimidas, e devolve null para o que não existe', () => {
  const z = lerZip(zip([['a.txt', 'olá, mundo', false], ['pasta/b.xml', '<x>acentuação ç</x>'.repeat(50), true]]));
  assert.deepEqual(z.nomes, ['a.txt', 'pasta/b.xml']);
  assert.equal(z.ler('a.txt').toString('utf8'), 'olá, mundo');
  assert.equal(z.ler('pasta/b.xml').toString('utf8'), '<x>acentuação ç</x>'.repeat(50));
  assert.equal(z.ler('nao-existe'), null);
});

test('lerZip: arquivo que não é zip dá erro claro', () => {
  assert.throws(() => lerZip(Buffer.from('isto não é um docx')), /não é um \.docx/);
  assert.throws(() => extrairSnippets(zip([['outro.xml', '<a/>', false]])), /document\.xml/);
});

// ---------------------------------------------------------------------------
// Cabeçalho e texto
// ---------------------------------------------------------------------------

test('lê vários snippets: nome, atalho, pasta e o texto puro, sem html quando não há formatação', () => {
  const itens = extrairSnippets(docx(
    snippet({ nome: 'CONTAGEM - Hoje', atalho: '/contagemhoje', pasta: 'CDSP - Jurídico' }, p('Primeira linha.'), p(''), p('Segunda linha.')),
    snippet({ nome: 'Outro', atalho: '-ot', pasta: 'Pessoal' }, p('Só uma linha.')),
  ));
  assert.equal(itens.length, 2);
  assert.deepEqual([itens[0].nome, itens[0].atalho, itens[0].pasta], ['CONTAGEM - Hoje', '/contagemhoje', 'CDSP - Jurídico']);
  assert.equal(itens[0].conteudo, 'Primeira linha.\n\nSegunda linha.');
  assert.equal(itens[0].html, undefined);
  assert.deepEqual(itens[0].avisos, []);
  assert.equal(itens[1].conteudo, 'Só uma linha.');
});

test('linhas em branco no começo e no fim do texto saem; as do meio ficam', () => {
  const s = um(p(''), p('A'), p(''), p(''), p('B'), p(''));
  assert.equal(s.conteudo, 'A\n\n\nB');
});

test('o texto fora de INÍCIO/FIM (título e lista de pastas do documento) é ignorado', () => {
  const itens = extrairSnippets(docx(p('Snippets do TextBlaze'), p('CDSP - Jurídico (3)'), snippet({}, p('Corpo'))));
  assert.equal(itens.length, 1);
  assert.equal(itens[0].conteudo, 'Corpo');
});

// ---------------------------------------------------------------------------
// Formatação das letras
// ---------------------------------------------------------------------------

test('9 pt é o padrão da exportação: sem tamanho, e o texto continua simples', () => {
  const s = um(p(r('texto', '<w:sz w:val="18"/>')));
  assert.equal(s.html, undefined);
  assert.deepEqual(lerFormatacao('<w:sz w:val="18"/>'), {});
});

test('tamanhos: 12 e 14 ficam; os outros vão para o da lista mais próximo (24 vira 18)', () => {
  assert.equal(lerFormatacao('<w:sz w:val="24"/>').tamanho, 12);
  assert.equal(lerFormatacao('<w:sz w:val="28"/>').tamanho, 14);
  assert.equal(lerFormatacao('<w:sz w:val="32"/>').tamanho, 16);
  assert.equal(lerFormatacao('<w:sz w:val="48"/>').tamanho, 18);
  assert.equal(lerFormatacao('<w:sz w:val="20"/>').tamanho, 10);
});

test('cores: preto e cinzas escuros são o padrão (sem cor); as outras ficam em #rrggbb', () => {
  for (const neutra of ['000000', '00000a', '1a1a1a', '1f1f1f', '222222', '292a2e', '333333', '434343', '444746', '555555', '666666']) {
    assert.equal(ehNeutroEscuro(neutra), true, neutra);
    assert.equal(lerFormatacao(`<w:color w:val="${neutra}"/>`).cor, undefined, neutra);
  }
  for (const cor of ['e60000', 'ff0000', '000080', 'ff9900', '0066cc', '0000ee', 'FFFFFF']) {
    assert.equal(ehNeutroEscuro(cor.toLowerCase()), false, cor);
    assert.equal(lerFormatacao(`<w:color w:val="${cor}"/>`).cor, `#${cor.toLowerCase()}`, cor);
  }
});

test('grifo: só o marca-texto (highlight) vira fundo; o sombreamento cinza (shd) é descartado', () => {
  assert.equal(lerFormatacao('<w:highlight w:val="yellow"/>').fundo, '#ffff00');
  assert.equal(lerFormatacao('<w:highlight w:val="green"/>').fundo, '#00ff00');
  assert.equal(lerFormatacao('<w:shd w:val="clear" w:fill="f2f0f0"/>').fundo, undefined);
  assert.equal(lerFormatacao('<w:highlight w:val="none"/>').fundo, undefined);
});

test('fontes: Times vira Times New Roman; as da lista ficam; as de fora são descartadas', () => {
  const fonte = (nome) => lerFormatacao(`<w:rFonts w:ascii="${nome}"/>`).fonte;
  assert.equal(fonte('Times'), 'Times New Roman');
  assert.equal(fonte('Arial'), 'Arial');
  assert.equal(fonte('Calibri'), 'Calibri');
  assert.equal(fonte('Arial Unicode MS'), 'Arial Unicode MS');
  assert.equal(fonte('Century Gothic'), undefined);
});

test('negrito, itálico, sublinhado e tachado; "desligados" (val=0 ou none) não contam', () => {
  assert.deepEqual(lerFormatacao('<w:b/><w:i/><w:u w:val="single"/><w:strike/>'), { b: true, i: true, u: true, s: true });
  assert.deepEqual(lerFormatacao('<w:b w:val="0"/><w:i w:val="false"/><w:u w:val="none"/>'), {});
});

test('html de um run com tudo: span (cor, grifo, fonte, tamanho) dentro de b, i, u e s', () => {
  const s = um(p(r('Mirtazapina', '<w:b/><w:i/><w:u w:val="single"/><w:strike/><w:color w:val="FF0000"/><w:highlight w:val="yellow"/><w:rFonts w:ascii="Times"/><w:sz w:val="28"/>')));
  assert.equal(s.html, '<p><b><i><u><s><span style="color:#ff0000;background-color:#ffff00;font-family:\'Times New Roman\';font-size:14pt">Mirtazapina</span></s></u></i></b></p>');
});

test('runs vizinhos com a mesma formatação viram um só; formatação diferente separa', () => {
  const s = um(p(`${r('a', '<w:b/>')}${r('b', '<w:b/>')}${r('c')}${r(' d', '<w:i/>')}`));
  assert.equal(s.html, '<p><b>ab</b>c<i> d</i></p>');
});

test('o texto é escapado no html (& < >) e continua igual no texto puro', () => {
  const s = um(p(r('a & b < c > d', '<w:b/>')));
  assert.equal(s.html, '<p><b>a &amp; b &lt; c &gt; d</b></p>');
  assert.equal(s.conteudo, 'a & b < c > d');
});

// ---------------------------------------------------------------------------
// Parágrafos
// ---------------------------------------------------------------------------

test('alinhamento: justificado e centralizado viram text-align; à esquerda não muda nada', () => {
  const s = um(p('Justificado', { jc: 'both' }), p('Centro', { jc: 'center' }), p('Direita', { jc: 'right' }), p('Esquerda', { jc: 'left' }), p('Sem nada'));
  assert.equal(s.html, '<p style="text-align:justify">Justificado</p><p style="text-align:center">Centro</p><p style="text-align:right">Direita</p><p>Esquerda</p><p>Sem nada</p>');
});

test('um snippet só com alinhamento já é html; sem alinhamento nem formatação, não é', () => {
  assert.ok(um(p('x', { jc: 'both' })).html);
  assert.equal(um(p('x', { jc: 'left' })).html, undefined);
});

test('linha em branco vira <p>&nbsp;</p> (<p><br></p> não gera linha em branco no Google Docs, P14)', () => {
  const s = um(p('A', { jc: 'both' }), p(''), p('B', { jc: 'both' }));
  assert.equal(s.html, '<p style="text-align:justify">A</p><p>&nbsp;</p><p style="text-align:justify">B</p>');
});

test('quebra de linha dentro do parágrafo vira <br>; tab fica tabulação (&#9;, P19); espaços duplos e iniciais são protegidos', () => {
  const quebra = '<w:r><w:t>antes</w:t><w:br/><w:t>depois</w:t></w:r>';
  assert.equal(um(p(`<w:r><w:rPr><w:b/></w:rPr><w:t>a</w:t><w:br/><w:t>b</w:t></w:r>`)).html, '<p><b>a<br>b</b></p>');
  assert.equal(extrairSnippets(docx(snippet({}, p(quebra), p(r('x', '<w:b/>')))))[0].conteudo, 'antes\ndepois\nx');
  const tab = um(p(`${r('Recuo', '<w:b/>')}<w:r><w:tab/></w:r>${r('fim')}`));
  assert.equal(tab.html, '<p><b>Recuo</b>&#9;fim</p>');
  assert.equal(um(p(r('  dois e  duplo', '<w:b/>'))).html, '<p><b>&nbsp;&nbsp;dois e &nbsp;duplo</b></p>');
});

// ---------------------------------------------------------------------------
// Listas
// ---------------------------------------------------------------------------

test('lista com marcadores e lista numerada; item vizinho da mesma lista fica junto', () => {
  const s = um(p('Intro'), p('um', { num: [1, 0] }), p('dois', { num: [1, 0] }), p('Meio'), p('primeiro', { num: [2, 0] }), p('segundo', { num: [2, 0] }));
  assert.equal(s.html, '<p>Intro</p><ul><li>um</li><li>dois</li></ul><p>Meio</p><ol><li>primeiro</li><li>segundo</li></ol>');
  assert.equal(s.conteudo, 'Intro\num\ndois\nMeio\nprimeiro\nsegundo');
});

test('sublista pelo nível; um item de nível 1 sem pai abre a lista; numId 0 não é lista', () => {
  const s = um(p('pai', { num: [1, 0] }), p('filho a', { num: [1, 1] }), p('filho b', { num: [1, 1] }), p('outro pai', { num: [1, 0] }));
  assert.equal(s.html, '<ul><li>pai<ul><li>filho a</li><li>filho b</li></ul></li><li>outro pai</li></ul>');
  assert.equal(um(p('sem lista', { num: [0, 0] })).html, undefined);
});

test('item de lista não ganha espaço sem quebra no começo; um parágrafo em branco separa duas listas', () => {
  const s = um(p(' com espaço antes', { num: [1, 0] }), p(''), p('segunda lista', { num: [1, 0] }));
  assert.equal(s.html, '<ul><li>com espaço antes</li></ul><p>&nbsp;</p><ul><li>segunda lista</li></ul>');
});

// ---------------------------------------------------------------------------
// Comandos do Text Blaze
// ---------------------------------------------------------------------------

test('um comando dividido em vários runs sai inteiro, com a formatação do primeiro pedaço', () => {
  const s = um(p(`${r('Nome: '. concat(''), '<w:b/>')}${r('{formtext: na', '<w:color w:val="FF0000"/>')}${r('me=Parte}', '<w:i/>')}${r(' fim')}`));
  assert.match(s.html, /<span style="color:#ff0000">\{formtext: name=Parte\}<\/span>/);
  assert.equal(s.conteudo, 'Nome: {formtext: name=Parte} fim');
});

test('os marcadores {formtoggle}/{endformtoggle} ficam FORA de span/b/i (a opção ligada ou desligada fecha certo)', () => {
  const s = um(p(`${r('{formtoggle: name=A; default=no}texto da opção', '<w:b/><w:color w:val="FF0000"/>')}${r(' mais{endformtoggle}', '<w:i/>')}`, { jc: 'both' }));
  assert.equal(s.html, '<p style="text-align:justify">{formtoggle: name=A; default=no}<b><span style="color:#ff0000">texto da opção</span></b><i> mais</i>{endformtoggle}</p>');
  // Trocar tudo entre os marcadores por uma variável deixa html equilibrado nos dois casos.
  const ligado = s.html;
  const desligado = s.html.replace(/\{formtoggle[^}]*\}.*\{endformtoggle\}/, '');
  assert.equal(F.limparHtml(ligado.replace(/\{formtoggle[^}]*\}|\{endformtoggle\}/g, '')).html, ligado.replace(/\{formtoggle[^}]*\}|\{endformtoggle\}/g, ''));
  assert.equal(F.limparHtml(desligado).html, desligado);
});

test('outros comandos ({clipboard}, {time}) ficam dentro da formatação do lugar em que estavam', () => {
  const s = um(p(r('{clipboard}', '<w:b/>')), p(r('Hoje: {time: DD/MM/YYYY}', '<w:i/>')));
  assert.equal(s.html, '<p><b>{clipboard}</b></p><p><i>Hoje: {time: DD/MM/YYYY}</i></p>');
});

// ---------------------------------------------------------------------------
// O que não cabe
// ---------------------------------------------------------------------------

test('Marco 25: tabela vira tabela (sem aviso); imagem é descartada, com aviso', () => {
  const tabela = `<w:tbl><w:tr><w:tc>${p('Norma')}</w:tc><w:tc>${p('Artigo')}</w:tc></w:tr></w:tbl>`;
  const imagem = `<w:p><w:r><w:drawing><wp:inline/></w:drawing></w:r></w:p>`;
  const s = um(p('Antes'), tabela, imagem, p('Depois'));
  assert.match(s.conteudo, /Antes\nNorma\nArtigo/);
  // (o parágrafo da imagem descartada fica como linha em branco)
  assert.equal(s.html, '<p>Antes</p><table><tr><td>Norma</td><td>Artigo</td></tr></table><p>&nbsp;</p><p>Depois</p>');
  assert.deepEqual(s.avisos, ['imagem não coube e foi descartada']);
});

test('Marco 25: borda da tabela, vários parágrafos numa célula, célula vazia e célula mesclada', () => {
  const bordas = '<w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:color="auto"/></w:tblBorders></w:tblPr>';
  const tabela = `<w:tbl>${bordas}<w:tr><w:tc>${p(r('Pedido', '<w:b/>'))}${p('linha dois')}</w:tc><w:tc>${p('')}</w:tc></w:tr>`
    + `<w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr>${p('junta')}</w:tc></w:tr></w:tbl>`;
  const s = um(p('Antes'), tabela);
  assert.equal(s.html, '<p>Antes</p><table><tr><td style="border:1px solid #000000"><b>Pedido</b><br>linha dois</td><td style="border:1px solid #000000"></td></tr>'
    + '<tr><td style="border:1px solid #000000">junta</td><td></td></tr></table>');
  assert.deepEqual(s.avisos, ['célula mesclada virou célula simples']);
  assert.deepEqual(F.conferirHtml(s.html), []);
});

test('Marco 25: tabela grande demais continua virando parágrafos, com aviso', () => {
  const linhas = Array.from({ length: F.LINHAS_MAXIMAS + 1 }, (_, k) => `<w:tr><w:tc>${p(`L${k}`)}</w:tc></w:tr>`).join('');
  const s = um(p('Antes'), `<w:tbl>${linhas}</w:tbl>`);
  assert.ok(!s.html || !s.html.includes('<table>'));
  assert.ok(s.avisos.some((a) => /tabela achatada/.test(a)));
});

test('todo html gerado passa na lista permitida (src/shared/formatacao.js)', () => {
  const s = um(
    p(`${r('Título ', '<w:b/><w:sz w:val="32"/>')}${r('vermelho', '<w:color w:val="E60000"/><w:highlight w:val="yellow"/>')}`, { jc: 'center' }),
    p('item', { num: [1, 0] }), p('sub', { num: [1, 1] }), p(''), p(r('Arial Unicode MS', '<w:rFonts w:ascii="Arial Unicode MS"/><w:b/>'), { jc: 'both' }),
    p(r('  recuo\t', '<w:u w:val="single"/><w:rFonts w:ascii="Times"/>')),
  );
  assert.deepEqual(F.conferirHtml(s.html), []);
  assert.equal(F.limparHtml(s.html).html, s.html, 'limpar o html gerado não muda nada');
});

// ---------------------------------------------------------------------------
// Marco 24: links do .docx (w:hyperlink + word/_rels/document.xml.rels)
// ---------------------------------------------------------------------------

const RELS = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
  <Relationship Id="rId8" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://www.gov.br/saude?a=1&amp;b=2" TargetMode="External"/>
  <Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="javascript:alert(1)" TargetMode="External"/>
</Relationships>`;
const docxComLinks = (...partes) => zip([
  ['word/document.xml', `<w:document><w:body>${partes.join('')}</w:body></w:document>`, true],
  ['word/numbering.xml', NUMERACAO, false],
  ['word/_rels/document.xml.rels', RELS, false],
]);

test('Marco 24: lerRelacoes lê só os links externos, com o endereço decodificado', () => {
  const rel = lerRelacoes(RELS);
  assert.equal(rel.get('rId8'), 'https://www.gov.br/saude?a=1&b=2');
  assert.equal(rel.has('rId1'), false);
});

test('Marco 24: o texto dentro de <w:hyperlink> externo vira link no html; âncora e endereço recusado ficam texto, com aviso', () => {
  const s = extrairSnippets(docxComLinks(snippet({},
    p(`${r('Veja o ')}<w:hyperlink r:id="rId8">${r('portal', '<w:b/>')}${r(' da saúde')}</w:hyperlink>${r('.')}`),
    p(`<w:hyperlink w:anchor="_Toc1">${r('ir ao índice')}</w:hyperlink> e <w:hyperlink r:id="rId9">${r('perigoso')}</w:hyperlink>`))))[0];
  assert.equal(s.html.split('</p>')[0], '<p>Veja o <a href="https://www.gov.br/saude?a=1&amp;b=2"><b>portal</b> da saúde</a>.');
  assert.ok(!s.html.includes('javascript'));
  assert.ok(s.html.includes('ir ao índice') && s.html.includes('perigoso'));
  assert.ok(s.avisos.some((a) => /âncora/.test(a)));
  assert.ok(s.avisos.some((a) => /não aceita/.test(a)));
  assert.deepEqual(F.conferirHtml(s.html), []);
});

test('Marco 24: um snippet só com link (sem outra formatação) sai como html', () => {
  const s = extrairSnippets(docxComLinks(snippet({}, p(`<w:hyperlink r:id="rId8">${r('portal')}</w:hyperlink>`))))[0];
  assert.equal(s.html, '<p><a href="https://www.gov.br/saude?a=1&amp;b=2">portal</a></p>');
});
