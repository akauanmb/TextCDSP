'use strict';

// Extrai os snippets de uma exportação do Text Blaze em .docx, COM a formatação original, para o JSON que o
// conversor (scripts/converter-textblaze.js) lê.
// Uso:  node scripts/extrair-docx-textblaze.js <arquivo.docx> <saida.json>
//
// O .docx tem, para cada snippet:
//   ========== INÍCIO DO SNIPPET ==========
//   Nome: ...   Atalho: ...   Pasta: ...   (uma linha em branco)   o texto   ========== FIM DO SNIPPET ==========
// Cada item da saída: { nome, atalho, pasta, conteudo, html?, avisos }
//   conteudo  o texto puro (parágrafos separados por \n), como o conversor sempre leu
//   html      o mesmo texto com a formatação, só com o que src/shared/formatacao.js permite. Só existe se o snippet tem
//             alguma formatação (negrito, cor, alinhamento, lista...). Os comandos do Text Blaze ({formtext: ...},
//             {formtoggle: ...}...) ficam como texto, no mesmo lugar, para o conversor trocar por variáveis.
//   avisos    o que não coube (tabela achatada em parágrafos, imagem, ...)
//
// Como a exportação vira formatação do TextCDSP (regras decididas em 30/11/2026):
//   - tamanho 9 pt é o padrão da exportação: vira "sem tamanho". Os demais vão para o tamanho da lista mais próximo.
//   - cores pretas e cinzas escuros (#1f1f1f, #00000a, #666666...) são o padrão do texto: viram "sem cor".
//   - só o marca-texto amarelo (e as outras cores de marca-texto do Word) vira grifo; o fundo cinza (#f2f0f0) é descartado.
//   - "Times" vira Times New Roman; fontes fora da lista (Arial Unicode MS, Century Gothic) são descartadas.
//   - justificado e centralizado viram text-align no parágrafo; recuos, tabelas e imagens não entram.
//   - linha em branco vira <p>&nbsp;</p> (P14: <p><br></p> NÃO gera linha em branco no Google Docs).
//   O html sai do modelo de src/shared/editorModelo.js, o mesmo do editor de atalhos pessoais.
//
// Sem dependência nova: o .docx é um zip, lido aqui com o zlib do Node.

const fs = require('node:fs');
const zlib = require('node:zlib');
const F = require('../src/shared/formatacao');
const Modelo = require('../src/shared/editorModelo');

// ---------------------------------------------------------------------------
// Zip (o mínimo para ler um .docx)
// ---------------------------------------------------------------------------

/** @returns {{ nomes: string[], ler: (nome: string) => Buffer|null }} */
function lerZip(buffer) {
  let i = buffer.length - 22;
  while (i >= 0 && buffer.readUInt32LE(i) !== 0x06054b50) i -= 1;
  if (i < 0) throw new Error('O arquivo não é um .docx (zip) válido.');
  const total = buffer.readUInt16LE(i + 10);
  let p = buffer.readUInt32LE(i + 16);
  const entradas = new Map();
  for (let n = 0; n < total; n += 1) {
    if (buffer.readUInt32LE(p) !== 0x02014b50) throw new Error('O diretório do zip está corrompido.');
    const metodo = buffer.readUInt16LE(p + 10);
    const tamanhoComprimido = buffer.readUInt32LE(p + 20);
    const tamanhoNome = buffer.readUInt16LE(p + 28);
    const tamanhoExtra = buffer.readUInt16LE(p + 30);
    const tamanhoComentario = buffer.readUInt16LE(p + 32);
    const deslocamento = buffer.readUInt32LE(p + 42);
    const nome = buffer.toString('utf8', p + 46, p + 46 + tamanhoNome);
    entradas.set(nome, { metodo, tamanhoComprimido, deslocamento });
    p += 46 + tamanhoNome + tamanhoExtra + tamanhoComentario;
  }
  return {
    nomes: [...entradas.keys()],
    ler(nome) {
      const e = entradas.get(nome);
      if (!e) return null;
      const l = e.deslocamento;
      if (buffer.readUInt32LE(l) !== 0x04034b50) throw new Error(`Entrada "${nome}" corrompida.`);
      const inicio = l + 30 + buffer.readUInt16LE(l + 26) + buffer.readUInt16LE(l + 28);
      const dados = buffer.subarray(inicio, inicio + e.tamanhoComprimido);
      if (e.metodo === 0) return Buffer.from(dados);
      if (e.metodo === 8) return zlib.inflateRawSync(dados);
      throw new Error(`Método de compressão ${e.metodo} não suportado em "${nome}".`);
    },
  };
}

// ---------------------------------------------------------------------------
// XML do Word
// ---------------------------------------------------------------------------

const decodificar = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// numId + nível -> "bullet", "decimal"...
function lerNumeracao(xml) {
  const abstratos = new Map();
  for (const m of xml.matchAll(/<w:abstractNum\s[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
    const niveis = new Map();
    for (const l of m[2].matchAll(/<w:lvl\s[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)) {
      niveis.set(Number(l[1]), (/<w:numFmt w:val="([^"]+)"/.exec(l[2]) || [])[1] || 'bullet');
    }
    abstratos.set(m[1], niveis);
  }
  const nums = new Map();
  for (const m of xml.matchAll(/<w:num\s[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g)) {
    const a = /<w:abstractNumId w:val="(\d+)"/.exec(m[2]);
    if (a) nums.set(m[1], a[1]);
  }
  return (numId, nivel) => {
    const niveis = abstratos.get(nums.get(String(numId)));
    return (niveis && niveis.get(nivel)) || 'bullet';
  };
}

const MARCA_TEXTO = Object.freeze({
  yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000',
  darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000',
  darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000000', white: '#ffffff',
});

// Preto e cinzas escuros são o padrão do texto na exportação, não uma cor escolhida.
function ehNeutroEscuro(hex) {
  const [r, g, b] = [0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16));
  return Math.max(r, g, b) <= 0x70 && Math.max(r, g, b) - Math.min(r, g, b) <= 0x10;
}

const ALIASES_DE_FONTE = Object.freeze({ times: 'Times New Roman' });

/** Formatação de um <w:r>, já traduzida para o que o TextCDSP aceita. */
function lerFormatacao(rPr) {
  const f = {};
  if (/<w:b\/>|<w:b w:val="(1|true)"/.test(rPr)) f.b = true;
  if (/<w:i\/>|<w:i w:val="(1|true)"/.test(rPr)) f.i = true;
  if (/<w:u w:val="(?!none)/.test(rPr) || /<w:u\/>/.test(rPr)) f.u = true;
  if (/<w:strike\/>|<w:strike w:val="(1|true)"/.test(rPr)) f.s = true;

  const cor = ((/<w:color w:val="([0-9A-Fa-f]{6})"/.exec(rPr) || [])[1] || '').toLowerCase();
  if (cor && !ehNeutroEscuro(cor)) f.cor = `#${cor}`;

  const marca = (/<w:highlight w:val="([^"]+)"/.exec(rPr) || [])[1];
  if (marca && MARCA_TEXTO[marca]) f.fundo = MARCA_TEXTO[marca];

  const nomeDaFonte = (/<w:rFonts w:ascii="([^"]+)"/.exec(rPr) || [])[1] || '';
  const fonte = ALIASES_DE_FONTE[nomeDaFonte.toLowerCase()] || F.normalizarFonte(nomeDaFonte);
  if (fonte) f.fonte = fonte;

  const pontos = Number((/<w:sz w:val="(\d+)"/.exec(rPr) || [])[1] || 0) / 2;
  if (pontos && pontos !== 9) {
    const tamanho = F.normalizarTamanho(`${pontos}pt`);
    if (tamanho) f.tamanho = tamanho;
  }
  return f;
}

const chaveDe = (f) => JSON.stringify([f.b, f.i, f.u, f.s, f.cor, f.fundo, f.fonte, f.tamanho, f.link]);
const temFormatacao = (f) => Boolean(f.b || f.i || f.u || f.s || f.cor || f.fundo || f.fonte || f.tamanho || f.link);

/**
 * Marco 24: os endereços dos links externos (word/_rels/document.xml.rels): Id -> Target, só os de TargetMode="External".
 * @returns {Map<string, string>}
 */
function lerRelacoes(xml) {
  const relacoes = new Map();
  for (const m of String(xml || '').matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
    const atributo = (nome) => {
      const a = new RegExp(`\\b${nome}="([^"]*)"`).exec(m[1]);
      return a ? decodificar(a[1]) : '';
    };
    if (atributo('TargetMode') === 'External' && atributo('Id')) relacoes.set(atributo('Id'), atributo('Target'));
  }
  return relacoes;
}

/**
 * Marco 24: os links de um parágrafo, como faixas do xml: [{ a, z, link }]. `link` é o endereço aceito por
 * F.normalizarEndereco, ou null (âncora interna, relação que não existe, endereço recusado), com o motivo em `avisos`.
 */
function lerLinks(xmlDoParagrafo, relacoes, avisos) {
  const faixas = [];
  for (const m of xmlDoParagrafo.matchAll(/<w:hyperlink\b([^>]*)>[\s\S]*?<\/w:hyperlink>/g)) {
    const id = (/\br:id="([^"]*)"/.exec(m[1]) || [])[1];
    const destino = id && relacoes ? relacoes.get(id) : undefined;
    const link = destino ? F.normalizarEndereco(destino) : null;
    if (!link && avisos) {
      if (!id) avisos.push('link para outra parte do documento (âncora) ficou como texto');
      else if (!destino) avisos.push('link sem endereço no arquivo ficou como texto');
      else avisos.push(`link com endereço que o TextCDSP não aceita ficou como texto (${destino.slice(0, 60)})`);
    }
    faixas.push({ a: m.index, z: m.index + m[0].length, link });
  }
  return faixas;
}

// Os "runs" de um parágrafo: [{ texto, f }]. Tab vira \t e quebra de linha dentro do parágrafo vira \n.
// Marco 24: com `relacoes`, os runs dentro de um <w:hyperlink> externo ganham f.link.
function lerRuns(xmlDoParagrafo, relacoes = null, avisos = null) {
  const runs = [];
  const links = relacoes ? lerLinks(xmlDoParagrafo, relacoes, avisos) : [];
  for (const r of xmlDoParagrafo.matchAll(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g)) {
    let texto = '';
    for (const t of r[0].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br(?:\s[^>]*)?\/>|<w:noBreakHyphen\/>/g)) {
      if (t[0].startsWith('<w:tab')) texto += '\t';
      else if (t[0].startsWith('<w:br')) texto += '\n';
      else if (t[0].startsWith('<w:noBreak')) texto += '-';
      else texto += decodificar(t[1] === undefined ? '' : t[1]);
    }
    if (texto === '') continue;
    const f = lerFormatacao((/<w:rPr>[\s\S]*?<\/w:rPr>/.exec(r[0]) || [''])[0]);
    const faixa = links.find((l) => r.index >= l.a && r.index < l.z);
    if (faixa && faixa.link) f.link = faixa.link;
    runs.push({ texto, f });
  }
  return runs;
}

// ---------------------------------------------------------------------------
// Parágrafos -> snippets
// ---------------------------------------------------------------------------

const MARCA_INICIO = 'INÍCIO DO SNIPPET';
const MARCA_FIM = 'FIM DO SNIPPET';
const PADRAO_COMANDO = /\{[A-Za-z_]+(?::[^}]*)?\}/g;

// Os marcadores de opção. O conversor troca tudo entre {formtoggle} e {endformtoggle} por uma variável; para o html
// continuar equilibrado com a opção ligada OU desligada, os dois marcadores ficam sempre FORA de qualquer <span>/<b>/...
const MARCADORES_DE_OPCAO = ['formtoggle', 'endformtoggle'];

/**
 * Um comando do Text Blaze pode estar dividido em vários runs com formatações diferentes. Para ele sair inteiro no
 * html, o comando todo ganha a formatação do primeiro caractere dele (assim o valor de um campo de formulário sai
 * com a formatação do lugar em que estava). Os marcadores de opção ficam sem formatação nenhuma.
 */
function unificarComandos(runs) {
  const texto = runs.map((r) => r.texto).join('');
  const formatos = [];
  for (const r of runs) for (let k = 0; k < r.texto.length; k += 1) formatos.push(r.f);
  for (const m of texto.matchAll(PADRAO_COMANDO)) {
    const nome = /^\{([A-Za-z_]+)/.exec(m[0])[1].toLowerCase();
    const formato = MARCADORES_DE_OPCAO.includes(nome) ? {} : formatos[m.index];
    for (let k = m.index; k < m.index + m[0].length; k += 1) formatos[k] = formato;
  }
  // Reagrupa: runs vizinhos com a mesma formatação viram um só.
  const saida = [];
  let inicio = 0;
  for (let k = 1; k <= texto.length; k += 1) {
    if (k === texto.length || chaveDe(formatos[k]) !== chaveDe(formatos[inicio])) {
      saida.push({ texto: texto.slice(inicio, k), f: formatos[inicio] });
      inicio = k;
    }
  }
  return saida.filter((r) => r.texto !== '');
}

const ALINHAMENTO_DO_WORD = Object.freeze({ both: 'justify', distribute: 'justify', center: 'center', right: 'right', end: 'right' });

/**
 * Lê todos os snippets de um .docx (Buffer).
 * @returns {{nome: string, atalho: string, pasta: string, conteudo: string, html?: string, avisos: string[]}[]}
 */
function extrairSnippets(buffer) {
  const zip = lerZip(buffer);
  const documento = zip.ler('word/document.xml');
  if (!documento) throw new Error('word/document.xml não existe no arquivo.');
  const xml = documento.toString('utf8');
  const numeracao = lerNumeracao((zip.ler('word/numbering.xml') || Buffer.alloc(0)).toString('utf8'));
  const relacoes = lerRelacoes((zip.ler('word/_rels/document.xml.rels') || Buffer.alloc(0)).toString('utf8'));

  // Marco 25: cada célula (<w:tc>) de cada tabela, com a posição no xml, para os parágrafos de dentro virarem células.
  // Tabela grande demais (F.LINHAS_MAXIMAS x F.COLUNAS_MAXIMAS) ou com tabela dentro continua virando parágrafos.
  const celulasDoDocumento = [];
  const tabelasAchatadas = [];
  let numeroDaTabela = 0;
  for (const t of xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)) {
    numeroDaTabela += 1;
    const linhas = [...t[0].matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)];
    const porLinha = linhas.map((tr) => [...tr[0].matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)].map((tc) => ({ tr, tc })));
    const colunas = Math.max(0, ...porLinha.map((l) => l.length));
    const aninhada = (t[0].match(/<w:tbl>/g) || []).length > 1;
    if (aninhada || linhas.length > F.LINHAS_MAXIMAS || colunas > F.COLUNAS_MAXIMAS) {
      tabelasAchatadas.push([t.index, t.index + t[0].length]);
      continue;
    }
    // Borda: a da tabela (w:tblBorders) ou a da célula (w:tcBorders), quando é linha simples; cor "auto" é preto.
    const corDaBorda = (xmlBorda) => {
      const m = /<w:(?:top|left|bottom|right|insideH|insideV)\b[^>]*w:val="single"[^>]*>/.exec(xmlBorda || '');
      if (!m) return '';
      const cor = (/w:color="([0-9A-Fa-f]{6})"/.exec(m[0]) || [])[1];
      return cor ? `#${cor.toLowerCase()}` : '#000000';
    };
    const bordaDaTabela = corDaBorda((/<w:tblBorders>[\s\S]*?<\/w:tblBorders>/.exec(t[0]) || [''])[0]);
    porLinha.forEach((linha, l) => linha.forEach(({ tr, tc }, c) => {
      const inicio = t.index + tr.index + tc.index;
      celulasDoDocumento.push({
        a: inicio,
        z: inicio + tc[0].length,
        tabela: numeroDaTabela,
        linha: l,
        coluna: c,
        mesclada: /<w:gridSpan\b|<w:vMerge\b/.test(tc[0]),
        borda: corDaBorda((/<w:tcBorders>[\s\S]*?<\/w:tcBorders>/.exec(tc[0]) || [''])[0]) || bordaDaTabela,
      });
    }));
  }
  const celulaDe = (posicao) => celulasDoDocumento.find((c) => posicao >= c.a && posicao < c.z) || null;
  const dentroDeTabelaAchatada = (posicao) => tabelasAchatadas.some(([a, b]) => posicao >= a && posicao < b);

  const snippets = [];
  let atual = null;
  let fase = '';
  for (const m of xml.matchAll(/<w:p(?:\s[^>]*)?(?:\/>|>[\s\S]*?<\/w:p>)/g)) {
    const p = m[0];
    const texto = lerRuns(p).map((r) => r.texto).join('');
    if (texto.includes(MARCA_INICIO)) {
      atual = { nome: '', atalho: '', pasta: '', paragrafos: [], avisos: [] };
      snippets.push(atual);
      fase = 'cabecalho';
      continue;
    }
    if (texto.includes(MARCA_FIM)) {
      atual = null;
      continue;
    }
    if (!atual) continue;

    if (fase === 'cabecalho') {
      const campo = /^(Nome|Atalho|Pasta):\s?(.*)$/s.exec(texto);
      if (campo) {
        atual[campo[1].toLowerCase()] = campo[2].trim();
        continue;
      }
      fase = 'corpo';
    }

    const pPr = (/<w:pPr>[\s\S]*?<\/w:pPr>/.exec(p) || [''])[0];
    const numId = (/<w:numId w:val="(\d+)"/.exec(pPr) || [])[1];
    const lista = numId && numId !== '0'
      ? { nivel: Number((/<w:ilvl w:val="(\d+)"/.exec(pPr) || [])[1] || 0), formato: numeracao(numId, Number((/<w:ilvl w:val="(\d+)"/.exec(pPr) || [])[1] || 0)) }
      : null;
    const alinhamento = ALINHAMENTO_DO_WORD[(/<w:jc w:val="([^"]+)"/.exec(pPr) || [])[1]] || '';
    if (/<w:drawing|<w:pict/.test(p)) atual.avisos.push('imagem não coube e foi descartada');
    const aviso = (texto) => { if (!atual.avisos.includes(texto)) atual.avisos.push(texto); };
    if (dentroDeTabelaAchatada(m.index)) aviso(`tabela achatada em parágrafos (maior que ${F.LINHAS_MAXIMAS} x ${F.COLUNAS_MAXIMAS}, ou com tabela dentro)`);
    const celula = celulaDe(m.index);
    if (celula && celula.mesclada) aviso('célula mesclada virou célula simples');
    const avisosDeLink = [];
    atual.paragrafos.push({ runs: unificarComandos(lerRuns(p, relacoes, avisosDeLink)), lista: celula ? null : lista, alinhamento, celula });
    for (const aviso of avisosDeLink) if (!atual.avisos.includes(aviso)) atual.avisos.push(aviso);
  }

  return snippets.map((s) => {
    // Sem linhas em branco no começo e no fim.
    const ehVazio = (p) => !p.lista && !p.celula && p.runs.every((r) => r.texto.trim() === '');
    while (s.paragrafos.length > 0 && ehVazio(s.paragrafos[0])) s.paragrafos.shift();
    while (s.paragrafos.length > 0 && ehVazio(s.paragrafos[s.paragrafos.length - 1])) s.paragrafos.pop();

    const conteudo = s.paragrafos.map((p) => p.runs.map((r) => r.texto).join('')).join('\n');
    const formatado = s.paragrafos.some((p) => p.lista || p.celula || p.alinhamento || p.runs.some((r) => temFormatacao(r.f)));
    const item = { nome: s.nome, atalho: s.atalho, pasta: s.pasta, conteudo, avisos: s.avisos };
    if (formatado) {
      // O mesmo modelo do editor de atalhos (src/shared/editorModelo.js) monta o html: blocos com trechos formatados.
      // Marco 25: os parágrafos de uma mesma célula viram um bloco 'celula' só (cada parágrafo é uma linha dela).
      const blocos = [];
      for (const p of s.paragrafos) {
        const runs = p.runs.map((r) => ({ t: r.texto, f: r.f }));
        if (p.celula) {
          const ultimo = blocos[blocos.length - 1];
          const mesma = ultimo && ultimo.tipo === 'celula' && ultimo.tabela === p.celula.tabela && ultimo.linha === p.celula.linha && ultimo.coluna === p.celula.coluna;
          if (mesma) {
            ultimo.runs.push({ t: '\n', f: {} }, ...runs);
          } else {
            blocos.push({ tipo: 'celula', tabela: p.celula.tabela, linha: p.celula.linha, coluna: p.celula.coluna, alinhamento: p.alinhamento, ...(p.celula.borda ? { borda: p.celula.borda } : {}), runs });
          }
          continue;
        }
        blocos.push({
          tipo: p.lista ? 'li' : 'p',
          ...(p.lista ? { lista: p.lista.formato === 'bullet' ? 'ul' : 'ol', nivel: p.lista.nivel } : {}),
          alinhamento: p.alinhamento,
          runs,
        });
      }
      item.html = Modelo.modeloParaHtml(blocos);
    }
    return item;
  });
}

// ---------------------------------------------------------------------------
// Programa
// ---------------------------------------------------------------------------

function principal() {
  const [entrada, saida] = process.argv.slice(2);
  if (!entrada || !saida) {
    console.error('Uso: node scripts/extrair-docx-textblaze.js <arquivo.docx> <saida.json>');
    process.exit(2);
  }
  const itens = extrairSnippets(fs.readFileSync(entrada));
  fs.writeFileSync(saida, `${JSON.stringify(itens, null, 1)}\n`, 'utf8');
  const comHtml = itens.filter((i) => i.html !== undefined);
  console.log(`${itens.length} snippets extraídos de ${entrada}`);
  console.log(`  ${comHtml.length} com formatação (html) e ${itens.length - comHtml.length} em texto simples`);
  const avisos = itens.filter((i) => i.avisos.length > 0);
  console.log(`  ${avisos.length} com avisos:`);
  for (const i of avisos) console.log(`    ${i.atalho} [${i.pasta}]: ${i.avisos.join('; ')}`);
  console.log(`Gravado em ${saida}`);
}

if (require.main === module) principal();

module.exports = { lerZip, lerNumeracao, lerFormatacao, lerRelacoes, extrairSnippets, ehNeutroEscuro };
