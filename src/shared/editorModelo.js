'use strict';

// O modelo do editor de texto formatado (Marco 16), sem DOM: é aqui que mora tudo que importa para o editor acertar,
// para poder ser testado em Node. O editor da janela (src/renderer/principal/editor.js) só lê o DOM para este modelo,
// aplica uma operação daqui e desenha o resultado de volta.
// O extrator do .docx do Text Blaze (scripts/extrair-docx-textblaze.js) usa o mesmo modelo para gerar o html.
// Escrito para rodar no Node e na janela (carregado por <script> depois de formatacao.js: window.CDSPEditorModelo).
//
// O modelo é uma lista de BLOCOS; cada bloco tem TRECHOS (runs) de texto com um formato:
//   bloco   { tipo: 'p' | 'li', lista?: 'ul' | 'ol', nivel?: 0 | 1 | 2, alinhamento?: 'left'|'center'|'right'|'justify',
//             recuo?: 1 a F.NIVEIS_DE_RECUO (só no 'p': o recuo do parágrafo inteiro, F.RECUO_PT por nível),
//             fundo?: '#rrggbb' (só no 'p': o fundo do parágrafo inteiro, ESPANSO-NOTAS P23),
//             bordas?: { cima?, direita?, baixo?, esquerda?: '#rrggbb' } (só no 'p': a cor da linha de cada lado), runs }
//   trecho  { t: texto (um "\n" dentro dele é uma quebra de linha do mesmo parágrafo), f: formato }
//   formato { b, i, u, s, sup (sobrescrito, ESPANSO-NOTAS P24): true; cor, fundo: '#rrggbb'; fonte: nome da lista FONTES; tamanho: número da lista TAMANHOS_PT;
//             link: endereço aceito por F.normalizarEndereco (Marco 24) }
// POSIÇÕES são números: os caracteres de todos os blocos em ordem, com 1 a mais entre um bloco e o seguinte (a "quebra
// de parágrafo"). 0 é o começo do primeiro bloco. Um intervalo [ini, fim) vai de uma posição a outra.

(function (raiz, fabrica) {
  const F = typeof module === 'object' && module.exports ? require('./formatacao') : raiz.CDSPFormatacao;
  const api = fabrica(F);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CDSPEditorModelo = api;
})(typeof self !== 'undefined' ? self : this, function (F) {
  const CHAVES_LIGA_DESLIGA = Object.freeze(['b', 'i', 'u', 's', 'sup']);
  const CHAVES_DE_VALOR = Object.freeze(['cor', 'fundo', 'fonte', 'tamanho', 'link']);
  const NBSP = String.fromCharCode(160);
  // ESPANSO-NOTAS P23: os lados da borda do parágrafo, no modelo e no estilo.
  const LADOS = Object.freeze([['cima', 'border-top'], ['direita', 'border-right'], ['baixo', 'border-bottom'], ['esquerda', 'border-left']]);
  const FORMAS_DE_BORDA = Object.freeze({ linhas: ['cima', 'baixo'], caixa: ['cima', 'direita', 'baixo', 'esquerda'] });

  // ---------------------------------------------------------------------------
  // Formato, trechos e blocos
  // ---------------------------------------------------------------------------

  function formatoLimpo(f) {
    const r = {};
    for (const k of CHAVES_LIGA_DESLIGA) if (f && f[k]) r[k] = true;
    for (const k of CHAVES_DE_VALOR) if (f && f[k]) r[k] = f[k];
    // P25: metadados dos parágrafos de uma célula; nunca viram atributos HTML.
    for (const k of ['titulo2', 'quebraParagrafo']) if (f && f[k]) r[k] = true;
    if (f && f.paragrafo) r.paragrafo = { ...f.paragrafo };
    return r;
  }
  const chaveDoFormato = (f) => JSON.stringify([!!f.b, !!f.i, !!f.u, !!f.s, f.cor || '', f.fundo || '', f.fonte || '', f.tamanho || 0, f.link || '', !!f.sup, !!f.titulo2, !!f.quebraParagrafo, f.paragrafo || null]);
  const semFormato = (f) => chaveDoFormato(f) === chaveDoFormato({});

  const novoBloco = (extra = {}) => ({ tipo: 'p', runs: [], ...extra });
  // Marco 25: cada célula de tabela é um bloco { tipo: 'celula', tabela: id, linha, coluna, cabecalho?, borda?,
  // alinhamento?, runs }. As células de uma tabela ficam juntas, linha por linha; `tabela` (um número) separa duas
  // tabelas seguidas. Assim as posições (e a seleção, o desfazer...) continuam valendo: cada célula conta como um bloco.
  const ehCelula = (b) => Boolean(b && b.tipo === 'celula');
  const clonarBloco = (b) => ({ ...b, runs: b.runs.map((r) => ({ t: r.t, f: { ...r.f } })) });
  const clonar = (modelo) => modelo.map(clonarBloco);
  const comprimento = (b) => b.runs.reduce((n, r) => n + r.t.length, 0);
  const total = (modelo) => modelo.reduce((n, b, k) => n + comprimento(b) + (k > 0 ? 1 : 0), 0);
  const blocoEmBranco = (b) => b.runs.every((r) => r.t.trim() === '');
  const temBordas = (b) => Boolean(b && b.bordas && LADOS.some(([lado]) => b.bordas[lado]));

  // Junta trechos vizinhos de mesmo formato, tira os vazios e garante pelo menos um bloco.
  function normalizar(modelo) {
    const saida = modelo.map((b) => {
      const runs = [];
      for (const r of b.runs) {
        if (r.t === '' && !r.f.titulo2 && !r.f.paragrafo) continue;
        const ultimo = runs[runs.length - 1];
        if (ultimo && chaveDoFormato(ultimo.f) === chaveDoFormato(r.f)) ultimo.t += r.t;
        else runs.push({ t: r.t, f: formatoLimpo(r.f) });
      }
      return { ...b, runs };
    });
    return saida.length > 0 ? saida : [novoBloco()];
  }

  // Onde começa cada bloco.
  function inicios(modelo) {
    const lista = [];
    let n = 0;
    for (const b of modelo) {
      lista.push(n);
      n += comprimento(b) + 1;
    }
    return lista;
  }

  /** { i: índice do bloco, d: deslocamento dentro dele } de uma posição (limitada ao começo e ao fim do modelo). */
  function localizar(modelo, pos) {
    const comeco = inicios(modelo);
    const p = Math.max(0, pos);
    for (let i = 0; i < modelo.length; i += 1) {
      if (p <= comeco[i] + comprimento(modelo[i])) return { i, d: p - comeco[i] };
    }
    const ultimo = modelo.length - 1;
    return { i: ultimo, d: comprimento(modelo[ultimo]) };
  }

  const posicaoDe = (modelo, i, d) => inicios(modelo)[i] + d;

  function dividirTrechos(runs, d) {
    const esq = [];
    const dir = [];
    let n = 0;
    for (const r of runs) {
      const len = r.t.length;
      if (n + len <= d) esq.push(r);
      else if (n >= d) dir.push(r);
      else {
        esq.push({ t: r.t.slice(0, d - n), f: { ...r.f } });
        dir.push({ t: r.t.slice(d - n), f: { ...r.f } });
      }
      n += len;
    }
    return [esq, dir];
  }

  // ---------------------------------------------------------------------------
  // Texto
  // ---------------------------------------------------------------------------

  /** O texto puro: um bloco por linha. */
  const modeloParaTexto = (modelo) => modelo.map((b) => b.runs.map((r) => r.t).join('')).join('\n');

  /** Cada linha vira um parágrafo (uma linha vazia, um parágrafo em branco). */
  function textoParaModelo(texto) {
    const linhas = String(texto == null ? '' : texto).replace(/\r\n?/g, '\n').split('\n');
    return normalizar(linhas.map((linha) => novoBloco({ runs: linha === '' ? [] : [{ t: linha, f: {} }] })));
  }

  function temFormatacao(modelo) {
    if (modelo.some((b) => b.metricas)) return true;
    if (modelo.some((b) => b.titulo === 2)) return true;
    // A tabulação também conta: só no html ela dá recuo no Google Docs; em texto simples (replace:) não (ESPANSO-NOTAS P19).
    return modelo.some((b) => b.tipo === 'li' || ehCelula(b) || (b.alinhamento && b.alinhamento !== 'left') || b.recuo > 0 || Boolean(b.fundo) || temBordas(b) || b.runs.some((r) => !semFormato(r.f) || r.t.includes('	')));
  }

  // ---------------------------------------------------------------------------
  // Formatação de um intervalo
  // ---------------------------------------------------------------------------

  // Aplica `mudar(formato)` aos caracteres de [ini, fim) (a quebra entre blocos não conta).
  function mapearIntervalo(modelo, ini, fim, mudar) {
    const comeco = inicios(modelo);
    const saida = modelo.map((b, k) => {
      const a = Math.max(ini - comeco[k], 0);
      const z = Math.min(fim - comeco[k], comprimento(b));
      if (z <= a) return clonarBloco(b);
      const [antes, resto] = dividirTrechos(b.runs, a);
      const [meio, depois] = dividirTrechos(resto, z - a);
      return { ...b, runs: [...antes, ...meio.map((r) => ({ t: r.t, f: mudar({ ...r.f }) })), ...depois] };
    });
    return normalizar(saida);
  }

  /**
   * @param {object} mudanca  b, i, u, s, sup: true liga e false desliga; cor, fundo, fonte, tamanho: o valor, ou null
   *   para tirar. O que não aparece não muda.
   */
  function aplicarFormato(modelo, ini, fim, mudanca) {
    return mapearIntervalo(modelo, ini, fim, (f) => {
      for (const k of CHAVES_LIGA_DESLIGA) {
        if (mudanca[k] === undefined) continue;
        if (mudanca[k]) f[k] = true;
        else delete f[k];
      }
      for (const k of CHAVES_DE_VALOR) {
        if (mudanca[k] === undefined) continue;
        if (mudanca[k]) f[k] = mudanca[k];
        else delete f[k];
      }
      return f;
    });
  }

  // Trechos (com texto) dentro de [ini, fim).
  function trechosDoIntervalo(modelo, ini, fim) {
    const comeco = inicios(modelo);
    const achados = [];
    modelo.forEach((b, k) => {
      const a = Math.max(ini - comeco[k], 0);
      const z = Math.min(fim - comeco[k], comprimento(b));
      if (z <= a) return;
      const [, resto] = dividirTrechos(b.runs, a);
      const [meio] = dividirTrechos(resto, z - a);
      achados.push(...meio);
    });
    return achados;
  }

  /** Liga ou desliga b, i, u, s ou sup: desliga se TODO o texto do intervalo já tem; senão liga em todo ele. */
  function alternarFormato(modelo, ini, fim, chave) {
    const trechos = trechosDoIntervalo(modelo, ini, fim);
    if (trechos.length === 0) return modelo;
    return aplicarFormato(modelo, ini, fim, { [chave]: !trechos.every((r) => r.f[chave]) });
  }

  /**
   * O formato do intervalo, para os botões. b, i, u, s: true se TODO o texto tem. cor, fundo, fonte, tamanho: o valor
   * se for igual em todo o texto, '' se ninguém tem, null se for misto. Sem intervalo (cursor), vale o do caractere
   * antes do cursor (ou o primeiro do bloco).
   */
  function resumirFormato(modelo, ini, fim) {
    let trechos;
    if (fim > ini) {
      trechos = trechosDoIntervalo(modelo, ini, fim);
    } else {
      const { i, d } = localizar(modelo, ini);
      const runs = modelo[i].runs;
      trechos = runs.length === 0 ? [] : [d > 0 ? trechosDoIntervalo(modelo, ini - 1, ini)[0] || runs[0] : runs[0]];
    }
    const r = {};
    for (const k of CHAVES_LIGA_DESLIGA) r[k] = trechos.length > 0 && trechos.every((t) => t.f[k]);
    for (const k of CHAVES_DE_VALOR) {
      const valores = new Set(trechos.map((t) => t.f[k] || ''));
      r[k] = valores.size === 0 ? '' : valores.size === 1 ? [...valores][0] : null;
    }
    return r;
  }

  /** O formato do caractere antes do cursor (o que o próximo caractere digitado herda). */
  function formatoNoCursor(modelo, pos) {
    const f = resumirFormato(modelo, pos, pos);
    const r = {};
    for (const k of CHAVES_LIGA_DESLIGA) if (f[k]) r[k] = true;
    // O próximo caractere digitado (e a linha nova do Enter) não herda o link: digitar depois de um link não o estica.
    for (const k of CHAVES_DE_VALOR) if (f[k] && k !== 'link') r[k] = f[k];
    if (ehCelula(modelo[localizar(modelo, pos).i]) && tituloNaPosicao(modelo, pos) === 2) r.titulo2 = true;
    return r;
  }

  // Cada célula continua contando como um bloco para o cursor e o desfazer. Uma quebra marcada separa
  // parágrafos; um <br> não marcado continua dentro do mesmo parágrafo, inclusive dentro de um título.
  function paragrafosDaCelula(bloco) {
    const paragrafos = [{ runs: [], ini: 0 }];
    let pos = 0;
    for (const run of bloco.runs) {
      if (run.t === '' && (run.f.titulo2 || run.f.paragrafo)) paragrafos[paragrafos.length - 1].runs.push({ t: '', f: { ...run.f } });
      for (const parte of run.t.split(/(\n)/)) {
        if (!parte) continue;
        if (parte === '\n' && (run.f.quebraParagrafo || !bloco.paragrafos)) {
          paragrafos[paragrafos.length - 1].fim = pos;
          paragrafos.push({ runs: [], ini: pos + 1 });
        } else {
          const f = { ...run.f };
          delete f.quebraParagrafo;
          paragrafos[paragrafos.length - 1].runs.push({ t: parte, f });
        }
        pos += parte.length;
      }
    }
    paragrafos[paragrafos.length - 1].fim = pos;
    return paragrafos;
  }

  function tituloNaPosicao(modelo, pos) {
    const { i, d } = localizar(modelo, pos);
    const b = modelo[i];
    if (!ehCelula(b)) return b.titulo === 2 ? 2 : 0;
    const p = paragrafosDaCelula(b).find((p) => d >= p.ini && d <= p.fim);
    return p && p.runs.some((r) => r.f.titulo2) ? 2 : 0;
  }

  /** Texto normal (0) ou Título 2 nos parágrafos selecionados, inclusive dentro de células. */
  function mudarTitulo(modelo, ini, fim, nivel) {
    const comeco = inicios(modelo);
    return normalizar(modelo.map((b, k) => {
      const copia = clonarBloco(b);
      if (!tocaBloco(modelo, comeco, k, ini, fim) || (fim > ini && comeco[k] === fim)) return copia;
      if (!ehCelula(b)) {
        delete copia.titulo;
        if (nivel === 2) {
          copia.tipo = 'p';
          delete copia.lista;
          delete copia.nivel;
          copia.titulo = 2;
        }
        return copia;
      }
      if (nivel !== 2 && !b.paragrafos && !b.runs.some((r) => r.f.titulo2)) return copia;
      copia.paragrafos = true;
      copia.runs = [];
      paragrafosDaCelula(b).forEach((p, j) => {
        if (j > 0) copia.runs.push({ t: '\n', f: { quebraParagrafo: true } });
        const a = comeco[k] + p.ini, z = comeco[k] + p.fim;
        const toca = a <= fim && z >= ini && !(fim > ini && a === fim);
        if (toca && nivel === 2 && p.runs.length === 0) copia.runs.push({ t: '', f: { titulo2: true } });
        copia.runs.push(...p.runs.map((r) => {
          const f = { ...r.f };
          if (toca) { delete f.titulo2; if (nivel === 2) f.titulo2 = true; }
          return { t: r.t, f };
        }));
      });
      return copia;
    }));
  }

  /**
   * Marco 24: o link em que a posição está (os trechos vizinhos com o mesmo endereço em volta dela), para trocar ou
   * remover com o cursor parado nele. null se não houver link ali.
   * @returns {{ini: number, fim: number, link: string}|null}
   */
  function intervaloDoLink(modelo, pos) {
    const { i, d } = localizar(modelo, pos);
    const bloco = modelo[i];
    if (!bloco) return null;
    const comeco = inicios(modelo)[i];
    let p = 0;
    const trechos = bloco.runs.map((r) => {
      const t = { a: p, z: p + r.t.length, link: r.f.link || '' };
      p = t.z;
      return t;
    });
    // O caractere depois do cursor; se ele não for link, o de antes.
    let k = trechos.findIndex((t) => d >= t.a && d < t.z);
    if (k === -1 || !trechos[k].link) k = trechos.findIndex((t) => d > t.a && d <= t.z);
    if (k === -1 || !trechos[k].link) return null;
    const link = trechos[k].link;
    let a = k;
    let z = k;
    while (a > 0 && trechos[a - 1].link === link) a -= 1;
    while (z < trechos.length - 1 && trechos[z + 1].link === link) z += 1;
    return { ini: comeco + trechos[a].a, fim: comeco + trechos[z].z, link };
  }

  // O bloco k (de `comeco` = inicios(modelo)) é tocado pelo intervalo [ini, fim] (o cursor parado conta)?
  const tocaBloco = (modelo, comeco, k, ini, fim) => comeco[k] <= fim && comeco[k] + comprimento(modelo[k]) >= ini;

  /** Tira todo o formato do texto do intervalo e o alinhamento, o recuo, o fundo e as bordas dos blocos que ele toca. As listas ficam. */
  function limparFormatacao(modelo, ini, fim) {
    const comeco = inicios(modelo);
    const semTitulos = mudarTitulo(modelo, ini, fim, 0);
    const limpo = mapearIntervalo(semTitulos, ini, fim, (f) => f.quebraParagrafo ? { quebraParagrafo: true } : {});
    return limpo.map((b, k) => {
      if (!tocaBloco(modelo, comeco, k, ini, fim) || (!b.alinhamento && !b.recuo && !b.fundo && !b.bordas && !b.titulo && !b.metricas)) return b;
      const { alinhamento, recuo, fundo, bordas, titulo, metricas, ...resto } = b;
      return resto;
    });
  }

  // ---------------------------------------------------------------------------
  // Fundo e bordas do parágrafo (ESPANSO-NOTAS P23)
  // ---------------------------------------------------------------------------

  // Muda `mudar(bloco)` em cada parágrafo que o intervalo toca (item de lista e célula de tabela ficam como estão).
  function mudarParagrafos(modelo, ini, fim, mudar) {
    const comeco = inicios(modelo);
    return normalizar(modelo.map((b, k) => {
      const copia = clonarBloco(b);
      if (b.tipo !== 'p' || !tocaBloco(modelo, comeco, k, ini, fim)) return copia;
      return mudar(copia);
    }));
  }

  /** Põe (cor '#rrggbb') ou tira (null) o fundo dos parágrafos que o intervalo toca. As posições não mudam. */
  function mudarFundo(modelo, ini, fim, cor) {
    const valor = cor ? F.normalizarCor(cor) : null;
    return mudarParagrafos(modelo, ini, fim, (b) => {
      const { fundo, ...resto } = b;
      return valor ? { ...resto, fundo: valor } : resto;
    });
  }

  /**
   * As bordas dos parágrafos que o intervalo toca: forma 'linhas' (acima e abaixo), 'caixa' (os quatro lados) ou
   * 'nenhuma', numa cor '#rrggbb' (preta se faltar). As posições não mudam.
   */
  function mudarBordas(modelo, ini, fim, forma, cor) {
    const lados = FORMAS_DE_BORDA[forma] || [];
    const valor = F.normalizarCor(cor || '') || '#000000';
    return mudarParagrafos(modelo, ini, fim, (b) => {
      const { bordas, ...resto } = b;
      if (resto.metricas) {
        resto.metricas = { ...resto.metricas };
        for (const [, propriedade] of LADOS) delete resto.metricas[propriedade];
      }
      if (lados.length === 0) return resto;
      const novas = {};
      for (const lado of lados) novas[lado] = valor;
      return { ...resto, bordas: novas };
    });
  }

  /**
   * O fundo e as bordas do bloco da posição (para a barra do editor): { fundo: '#rrggbb' | '', forma: 'linhas' |
   * 'caixa' | 'outra' | '', corDaBorda: '#rrggbb' | '' }.
   */
  function paragrafoNaPosicao(modelo, pos) {
    const b = modelo[localizar(modelo, pos).i];
    const resumo = { fundo: '', forma: '', corDaBorda: '' };
    if (!b || b.tipo !== 'p') return resumo;
    resumo.fundo = b.fundo || '';
    if (!temBordas(b)) return resumo;
    const usados = LADOS.map(([lado]) => lado).filter((lado) => b.bordas[lado]);
    resumo.corDaBorda = b.bordas[usados[0]];
    const igual = (lista) => lista.length === usados.length && lista.every((l) => usados.includes(l));
    resumo.forma = igual(FORMAS_DE_BORDA.caixa) ? 'caixa' : igual(FORMAS_DE_BORDA.linhas) ? 'linhas' : 'outra';
    return resumo;
  }

  // O fundo e as bordas de um <p> limpo (estilo de formatacao.js) para o bloco.
  function fundoEBordasDoEstilo(estilo) {
    const r = {};
    if (!estilo) return r;
    const fundo = estilo['background-color'] ? F.normalizarCor(estilo['background-color']) : null;
    if (fundo) r.fundo = fundo;
    const bordas = {};
    for (const [lado, propriedade] of LADOS) {
      const cor = /#[0-9a-fA-F]{6}/.exec(estilo[propriedade] || '');
      if (cor) bordas[lado] = cor[0].toLowerCase();
    }
    if (Object.keys(bordas).length > 0) r.bordas = bordas;
    const metricas = {};
    for (const k of F.METRICAS_PARAGRAFO) if (estilo[k] !== undefined) metricas[k] = estilo[k];
    for (const [, k] of LADOS) if (estilo[k] && !estilo[k].startsWith('1px solid ')) metricas[k] = estilo[k];
    if (Object.keys(metricas).length) r.metricas = metricas;
    return r;
  }

  // O estilo de fundo e bordas de um bloco (o contrário de fundoEBordasDoEstilo).
  function estiloDeFundoEBordas(bloco) {
    const estilo = {};
    const fundo = bloco.fundo ? F.normalizarCor(bloco.fundo) : null;
    if (fundo) estilo['background-color'] = fundo;
    if (bloco.bordas) {
      for (const [lado, propriedade] of LADOS) {
        const cor = bloco.bordas[lado] ? F.normalizarCor(bloco.bordas[lado]) : null;
        if (cor) estilo[propriedade] = `1px solid ${cor}`;
      }
    }
    Object.assign(estilo, bloco.metricas || {});
    return estilo;
  }

  // ---------------------------------------------------------------------------
  // Recuo do parágrafo (Aumentar e Diminuir recuo)
  // ---------------------------------------------------------------------------

  // O nível mais fundo de uma sublista (0, 1 e 2: três níveis, verificado no Google Docs em ESPANSO-NOTAS P22).
  const NIVEL_MAXIMO_DA_LISTA = 2;

  /**
   * Aumenta (passo 1) ou diminui (passo -1) o recuo de cada bloco que o intervalo toca. Parágrafo: o recuo do parágrafo
   * inteiro, de 0 a F.NIVEIS_DE_RECUO. Item de lista: o nível da sublista, até um abaixo do item de cima (o primeiro
   * item de uma lista fica no nível 0) e até NIVEL_MAXIMO_DA_LISTA. Célula de tabela: nada muda. As posições não mudam.
   */
  function mudarRecuo(modelo, ini, fim, passo) {
    const comeco = inicios(modelo);
    const saida = [];
    modelo.forEach((b, k) => {
      const anterior = saida[k - 1];
      if (ehCelula(b) || !tocaBloco(modelo, comeco, k, ini, fim)) {
        saida.push(clonarBloco(b));
      } else if (b.tipo === 'li') {
        const atual = b.nivel || 0;
        const teto = anterior && anterior.tipo === 'li' ? Math.min(NIVEL_MAXIMO_DA_LISTA, (anterior.nivel || 0) + 1) : 0;
        // Aumentar nunca desce um item (o teto só barra a subida); diminuir para no nível 0.
        const nivel = passo > 0 ? Math.max(atual, Math.min(teto, atual + 1)) : Math.max(0, atual - 1);
        saida.push({ ...clonarBloco(b), nivel });
      } else {
        const { recuo, ...resto } = clonarBloco(b);
        if (b.metricas && b.metricas['margin-left'] !== undefined) {
          const atualPt = Number.parseFloat(b.metricas['margin-left']);
          const pt = Math.max(0, atualPt + passo * F.RECUO_PT);
          saida.push({ ...resto, recuo: pt / F.RECUO_PT, metricas: { ...b.metricas, 'margin-left': `${pt}pt` } });
          return;
        }
        const novo = Math.max(0, Math.min(F.NIVEIS_DE_RECUO, (recuo || 0) + passo));
        saida.push(novo > 0 ? { ...resto, recuo: novo } : resto);
      }
    });
    return normalizar(saida);
  }

  // ---------------------------------------------------------------------------
  // Listas
  // ---------------------------------------------------------------------------

  // As linhas de um bloco (separadas pelas quebras "\n" dentro dele). sep: o formato da quebra que fecha a linha.
  function linhasDoBloco(b) {
    const linhas = [{ runs: [], sep: {} }];
    for (const r of b.runs) {
      r.t.split('\n').forEach((parte, j) => {
        if (j > 0) {
          linhas[linhas.length - 1].sep = { ...r.f };
          linhas.push({ runs: [], sep: {} });
        }
        if (parte !== '') linhas[linhas.length - 1].runs.push({ t: parte, f: { ...r.f } });
      });
    }
    return linhas;
  }

  // Junta as linhas [de, ate) de volta num só bloco, com as quebras "\n" entre elas.
  function juntarLinhas(linhas, de, ate) {
    const runs = [];
    for (let j = de; j < ate; j += 1) {
      if (j > de) runs.push({ t: '\n', f: { ...linhas[j - 1].sep } });
      runs.push(...linhas[j].runs.map((r) => ({ t: r.t, f: { ...r.f } })));
    }
    return runs;
  }

  /**
   * Lista (ul ou ol) por LINHA: cada linha que o intervalo toca vira um item próprio, mesmo que seja uma quebra de
   * linha (Shift+Enter, ou <br> vindo do Text Blaze ou de uma colagem) dentro de um parágrafo ou de um item. As linhas
   * de antes continuam juntas, como eram. As de depois também: num parágrafo, continuam um parágrafo; num item, passam a
   * ser a continuação do último item novo (nunca um item à parte com número próprio). Se todas as linhas tocadas já são o começo de um item dessa
   * lista, os itens tocados voltam a ser parágrafos (inteiros). As posições não mudam: uma quebra "\n" e o salto entre
   * blocos contam 1 cada, então a seleção continua valendo.
   */
  function alternarLista(modelo, ini, fim, tag) {
    const comeco = inicios(modelo);
    const a = Math.min(ini, fim);
    const z = Math.max(ini, fim);
    const tocados = new Map(); // índice do bloco -> { linhas, primeira, ultima }
    modelo.forEach((b, k) => {
      if (ehCelula(b)) return; // Marco 25: lista não entra em célula de tabela
      if (!(comeco[k] <= z && comeco[k] + comprimento(b) >= a)) return;
      const linhas = linhasDoBloco(b);
      let n = comeco[k];
      let primeira = -1;
      let ultima = -1;
      linhas.forEach((linha, j) => {
        const tamanho = linha.runs.reduce((s, r) => s + r.t.length, 0);
        if (n <= z && n + tamanho >= a) {
          if (primeira < 0) primeira = j;
          ultima = j;
        }
        n += tamanho + 1;
      });
      tocados.set(k, { linhas, primeira, ultima });
    });
    if (tocados.size === 0) return modelo;

    // Uma linha que continua um item (depois de uma quebra) ainda não é um item: ela ganha o número dela.
    const todosJa = [...tocados].every(([k, t]) => modelo[k].tipo === 'li' && modelo[k].lista === tag && t.primeira === 0 && t.ultima === 0);
    if (todosJa) {
      return modelo.map((b, k) => {
        if (!tocados.has(k)) return b;
        const { lista, nivel, alinhamento, recuo, fundo, bordas, titulo, ...resto } = b;
        return { ...resto, tipo: 'p' };
      });
    }

    const saida = [];
    modelo.forEach((b, k) => {
      const t = tocados.get(k);
      if (!t) {
        saida.push(clonarBloco(b));
        return;
      }
      // O item de lista não tem recuo de parágrafo (o recuo dele é o nível da sublista), nem fundo ou bordas.
      const { lista, nivel, alinhamento, recuo, fundo, bordas, titulo, ...resto } = b;
      // A linha que continua um item de sublista fica no mesmo nível dele.
      const nivelDoItem = b.tipo === 'li' ? nivel || 0 : 0;
      if (t.primeira > 0) saida.push({ ...clonarBloco(b), runs: juntarLinhas(t.linhas, 0, t.primeira) });
      // Num item, as linhas de baixo continuam sendo a continuação (Shift+Enter) do último item novo, e não um item
      // à parte com o próprio número. Num parágrafo, elas continuam um parágrafo.
      const sobraNoItem = b.tipo === 'li' && t.ultima < t.linhas.length - 1;
      for (let j = t.primeira; j <= t.ultima; j += 1) {
        const ate = j === t.ultima && sobraNoItem ? t.linhas.length : j + 1;
        saida.push({ ...resto, tipo: 'li', lista: tag, nivel: nivelDoItem, runs: juntarLinhas(t.linhas, j, ate) });
      }
      if (t.ultima < t.linhas.length - 1 && !sobraNoItem) saida.push({ ...clonarBloco(b), runs: juntarLinhas(t.linhas, t.ultima + 1, t.linhas.length) });
    });
    return normalizar(saida);
  }

  // ---------------------------------------------------------------------------
  // Apagar e inserir
  // ---------------------------------------------------------------------------

  function apagar(modelo, ini, fim) {
    if (fim <= ini) return modelo;
    const a = localizar(modelo, ini);
    const z = localizar(modelo, fim);
    const [esquerda] = dividirTrechos(modelo[a.i].runs, a.d);
    const [, direita] = dividirTrechos(modelo[z.i].runs, z.d);
    // Marco 25: com célula de tabela no caminho, nada se junta: cada bloco perde só o pedaço que estava no intervalo,
    // as células do meio ficam vazias (a tabela continua inteira) e os parágrafos inteiros do meio saem.
    if (a.i !== z.i && modelo.slice(a.i, z.i + 1).some(ehCelula)) {
      const saida = [];
      modelo.forEach((b, k) => {
        if (k < a.i || k > z.i) saida.push(clonarBloco(b));
        else if (k === a.i) saida.push({ ...clonarBloco(b), runs: esquerda });
        else if (k === z.i) saida.push({ ...clonarBloco(b), runs: direita });
        else if (ehCelula(b)) saida.push({ ...clonarBloco(b), runs: [] });
      });
      return normalizar(saida);
    }
    const unido = { ...clonarBloco(modelo[a.i]), runs: [...esquerda, ...direita] };
    return normalizar([...modelo.slice(0, a.i).map(clonarBloco), unido, ...modelo.slice(z.i + 1).map(clonarBloco)]);
  }

  /** Insere texto (sem "\n" de parágrafo) com um formato. Devolve { modelo, pos } com o cursor depois do texto. */
  function inserirTexto(modelo, pos, texto, formato = {}) {
    if (texto === '') return { modelo, pos };
    const { i, d } = localizar(modelo, pos);
    const copia = clonar(modelo);
    const [antes, depois] = dividirTrechos(copia[i].runs, d);
    copia[i].runs = [...antes, { t: texto, f: formatoLimpo(formato) }, ...depois];
    return { modelo: normalizar(copia), pos: pos + texto.length };
  }

  /**
   * Troca o intervalo [ini, fim) pelos blocos de `fragmento` (o que foi colado). Um bloco só entra no meio do texto do
   * bloco em que está o cursor; vários blocos dividem esse bloco ao meio. Devolve { modelo, pos } com o cursor no fim.
   */
  function inserirFragmento(modelo, ini, fim, fragmento) {
    const base = apagar(modelo, ini, fim);
    const frag = fragmento.length > 0 ? fragmento : [novoBloco()];
    const { i, d } = localizar(base, ini);
    const alvo = base[i];
    const [esquerda, direita] = dividirTrechos(alvo.runs, d);
    const copiaDe = (b) => clonarBloco(b).runs;

    // Marco 25: colar DENTRO de uma célula: tudo vira texto da célula (cada bloco colado é uma linha dela).
    if (ehCelula(alvo)) {
      const colados = [];
      frag.forEach((b, k) => {
        if (k > 0) colados.push({ t: '\n', f: {} });
        colados.push(...copiaDe(b).map((r) => b.titulo === 2 ? { t: r.t, f: { ...r.f, titulo2: true } } : r));
      });
      const tamanho = colados.reduce((n, r) => n + r.t.length, 0);
      const copia = base.map(clonarBloco);
      const comTitulo = frag.some((b) => b.titulo === 2 || b.runs.some((r) => r.f.titulo2));
      if (comTitulo || alvo.paragrafos) {
        for (const r of colados) if (r.t === '\n' && Object.keys(r.f).length === 0) r.f.quebraParagrafo = true;
      }
      copia[i] = { ...clonarBloco(alvo), ...(comTitulo ? { paragrafos: true } : {}), runs: [...esquerda, ...colados, ...direita] };
      return { modelo: normalizar(copia), pos: ini + tamanho };
    }
    // Marco 25: colar uma tabela fora de uma tabela: os blocos colados entram inteiros entre as metades do bloco do
    // cursor (sem misturar texto com célula), com números de tabela novos, e sempre com um parágrafo depois da tabela.
    if (frag.some(ehCelula)) {
      const novos = renumerarTabelas(frag.map(clonarBloco), proximaTabela(base));
      const antes = esquerda.some((r) => r.t !== '') ? [{ ...clonarBloco(alvo), runs: esquerda }] : [];
      let depois = direita.some((r) => r.t !== '') ? [{ ...clonarBloco(alvo), runs: direita }] : [];
      const resto = base.slice(i + 1).map(clonarBloco);
      if (depois.length === 0 && ehCelula(novos[novos.length - 1]) && (resto.length === 0 || ehCelula(resto[0]))) depois = [novoBloco()];
      const resultado = normalizar([...base.slice(0, i).map(clonarBloco), ...antes, ...novos, ...depois, ...resto]);
      const ultimo = i + antes.length + novos.length - 1;
      return { modelo: resultado, pos: posicaoDe(resultado, ultimo, comprimento(resultado[ultimo])) };
    }

    if (frag.length === 1) {
      // Num bloco vazio, o bloco colado vale por inteiro (um item de lista colado numa linha vazia continua item de lista).
      const alvoVazio = alvo.runs.every((r) => r.t === '');
      const novo = alvoVazio && alvo.tipo !== 'li'
        ? clonarBloco(frag[0])
        : { ...clonarBloco(alvo), runs: [...esquerda, ...copiaDe(frag[0]), ...direita] };
      const resultado = normalizar([...base.slice(0, i).map(clonarBloco), novo, ...base.slice(i + 1).map(clonarBloco)]);
      return { modelo: resultado, pos: posicaoDe(resultado, i, comprimento(frag[0]) + d) };
    }

    const primeiro = frag[0];
    const ultimo = frag[frag.length - 1];
    const esquerdaVazia = esquerda.every((r) => r.t === '');
    const direitaVazia = direita.every((r) => r.t === '');
    // O começo do bloco do cursor está vazio: o primeiro bloco colado vale por inteiro (uma lista continua lista).
    const blocoEsquerdo = esquerdaVazia
      ? clonarBloco(primeiro)
      : { ...clonarBloco(alvo), runs: [...esquerda, ...copiaDe(primeiro)] };
    const meio = frag.slice(1, -1).map(clonarBloco);
    // O fim do bloco do cursor está vazio: o último bloco colado vale por inteiro e a sobra some.
    const blocoDireito = direitaVazia
      ? clonarBloco(ultimo)
      : { ...clonarBloco(alvo), runs: [...copiaDe(ultimo), ...direita] };
    const resultado = normalizar([
      ...base.slice(0, i).map(clonarBloco),
      blocoEsquerdo,
      ...meio,
      blocoDireito,
      ...base.slice(i + 1).map(clonarBloco),
    ]);
    const indiceFinal = i + 1 + meio.length;
    return { modelo: resultado, pos: posicaoDe(resultado, indiceFinal, comprimento(ultimo)) };
  }

  /** Os blocos de [ini, fim), com o formato (o que "Copiar" põe na área de transferência). O primeiro bloco mantém o tipo de onde a seleção começa. */
  function extrair(modelo, ini, fim) {
    if (fim <= ini) return [novoBloco()];
    const a = localizar(modelo, ini);
    const z = localizar(modelo, fim);
    const blocos = [];
    for (let k = a.i; k <= z.i; k += 1) {
      let runs = clonarBloco(modelo[k]).runs;
      if (k === z.i) runs = dividirTrechos(runs, z.d)[0];
      if (k === a.i) runs = dividirTrechos(runs, a.d)[1];
      blocos.push({ ...modelo[k], runs });
    }
    return normalizar(blocos);
  }

  /**
   * Enter: divide o bloco da posição em dois. Num item de lista vazio, o Enter tira o item da lista (volta a ser parágrafo).
   * Devolve { modelo, pos } com o cursor no começo do segundo bloco.
   */
  function quebrarBloco(modelo, pos) {
    const { i, d } = localizar(modelo, pos);
    const bloco = modelo[i];
    // Marco 25: numa célula, o Enter quebra a linha dentro dela (a célula não se divide).
    if (ehCelula(bloco)) return inserirTexto(modelo, pos, '\n', bloco.paragrafos ? { quebraParagrafo: true } : formatoNoCursor(modelo, pos));
    const copia = clonar(modelo);
    if (bloco.tipo === 'li' && comprimento(bloco) === 0) {
      const { lista, nivel, alinhamento, ...resto } = bloco;
      copia[i] = { ...resto, tipo: 'p', runs: [] };
      return { modelo: copia, pos: posicaoDe(copia, i, 0) };
    }
    const [esquerda, direita] = dividirTrechos(bloco.runs, d);
    const seguinte = { ...clonarBloco(bloco), runs: direita };
    if (direita.length === 0) delete seguinte.titulo;
    copia.splice(i, 1, { ...clonarBloco(bloco), runs: esquerda }, seguinte);
    const resultado = normalizar(copia);
    return { modelo: resultado, pos: posicaoDe(resultado, i + 1, 0) };
  }

  // ---------------------------------------------------------------------------
  // Marco 25: tabelas
  // ---------------------------------------------------------------------------

  /** O próximo número de tabela livre no modelo. */
  const proximaTabela = (modelo) => modelo.reduce((n, b) => (ehCelula(b) ? Math.max(n, Number(b.tabela) + 1) : n), 1);

  /** Dá números novos, a partir de `primeiro`, às tabelas de uma lista de blocos (cada tabela continua uma só). */
  function renumerarTabelas(blocos, primeiro) {
    let proximo = primeiro;
    let anterior = null; // o número antigo da tabela do bloco anterior (null se ele não é célula)
    let atual = null;
    return blocos.map((b) => {
      if (!ehCelula(b)) {
        anterior = null;
        return b;
      }
      if (anterior === null || anterior !== b.tabela) atual = proximo++;
      anterior = b.tabela;
      return { ...b, tabela: atual };
    });
  }

  /** As células da tabela do bloco i: { ini, fim } (índices de blocos, fim exclusivo) e a matriz de células. */
  function tabelaDoBloco(modelo, i) {
    if (!ehCelula(modelo[i])) return null;
    const id = modelo[i].tabela;
    let ini = i;
    let fim = i + 1;
    while (ini > 0 && ehCelula(modelo[ini - 1]) && modelo[ini - 1].tabela === id) ini -= 1;
    while (fim < modelo.length && ehCelula(modelo[fim]) && modelo[fim].tabela === id) fim += 1;
    const matriz = [];
    for (let k = ini; k < fim; k += 1) {
      const b = modelo[k];
      if (!matriz[b.linha]) matriz[b.linha] = [];
      matriz[b.linha][b.coluna] = b;
    }
    const linhas = matriz.filter(Boolean);
    const colunas = Math.max(...linhas.map((l) => l.length));
    return { id, ini, fim, matriz: linhas.map((l) => Array.from({ length: colunas }, (_, c) => l[c] || novoBloco({ tipo: 'celula' }))) };
  }

  // Os blocos de uma matriz de células, numerados de novo (linha e coluna) e com o número da tabela.
  const blocosDaMatriz = (matriz, id) => matriz.flatMap((linha, l) => linha.map((c, k) => ({ ...clonarBloco(c), tipo: 'celula', tabela: id, linha: l, coluna: k })));

  const celulaVazia = (modelo = {}) => {
    const c = novoBloco({ tipo: 'celula', alinhamento: '' });
    if (modelo.borda) c.borda = modelo.borda;
    return c;
  };

  /**
   * Onde o cursor está numa tabela: { tabela, linha, coluna, linhas, colunas } ou null fora de tabela.
   */
  function infoDaCelula(modelo, pos) {
    const { i } = localizar(modelo, pos);
    const t = tabelaDoBloco(modelo, i);
    if (!t) return null;
    return { tabela: t.id, linha: modelo[i].linha, coluna: modelo[i].coluna, linhas: t.matriz.length, colunas: t.matriz[0].length };
  }

  /**
   * Insere uma tabela linhas × colunas (no máximo F.LINHAS_MAXIMAS × F.COLUNAS_MAXIMAS) depois do bloco do cursor (numa
   * célula, depois da tabela dela), com borda fina preta por padrão, e um parágrafo depois se ela ficar no fim.
   * Devolve { modelo, pos } com o cursor na primeira célula.
   */
  function inserirTabela(modelo, pos, linhas, colunas, { borda = '#000000' } = {}) {
    const nl = Math.max(1, Math.min(F.LINHAS_MAXIMAS, Math.floor(Number(linhas) || 1)));
    const nc = Math.max(1, Math.min(F.COLUNAS_MAXIMAS, Math.floor(Number(colunas) || 1)));
    const { i } = localizar(modelo, pos);
    const t = tabelaDoBloco(modelo, i);
    const depoisDe = t ? t.fim - 1 : i;
    const matriz = Array.from({ length: nl }, () => Array.from({ length: nc }, () => celulaVazia({ borda })));
    const novos = blocosDaMatriz(matriz, proximaTabela(modelo));
    const resto = modelo.slice(depoisDe + 1).map(clonarBloco);
    const depois = resto.length === 0 || ehCelula(resto[0]) ? [novoBloco()] : [];
    const resultado = normalizar([...modelo.slice(0, depoisDe + 1).map(clonarBloco), ...novos, ...depois, ...resto]);
    return { modelo: resultado, pos: posicaoDe(resultado, depoisDe + 1, 0) };
  }

  // Troca a tabela do bloco do cursor pela matriz que `mudar(matriz, celula)` devolver (null = apagar a tabela). Devolve
  // { modelo, pos } com o cursor no começo da célula [linha, coluna] que `mudar` indicar em `destino`.
  function mudarTabela(modelo, pos, mudar) {
    const { i } = localizar(modelo, pos);
    const t = tabelaDoBloco(modelo, i);
    if (!t) return { modelo, pos };
    const celula = { linha: modelo[i].linha, coluna: modelo[i].coluna };
    const r = mudar(t.matriz.map((l) => l.map(clonarBloco)), celula);
    const antes = modelo.slice(0, t.ini).map(clonarBloco);
    const resto = modelo.slice(t.fim).map(clonarBloco);
    if (!r || !r.matriz || r.matriz.length === 0 || r.matriz[0].length === 0) {
      const sem = [...antes, ...resto];
      const resultado = normalizar(sem.length > 0 ? sem : [novoBloco()]);
      const alvo = Math.min(t.ini, resultado.length - 1);
      return { modelo: resultado, pos: posicaoDe(resultado, alvo, 0) };
    }
    const novos = blocosDaMatriz(r.matriz, t.id);
    const resultado = normalizar([...antes, ...novos, ...resto]);
    const l = Math.max(0, Math.min(r.destino.linha, r.matriz.length - 1));
    const c = Math.max(0, Math.min(r.destino.coluna, r.matriz[0].length - 1));
    return { modelo: resultado, pos: posicaoDe(resultado, t.ini + l * r.matriz[0].length + c, 0) };
  }

  /** Uma linha nova, abaixo (ou acima) da do cursor. Não passa de F.LINHAS_MAXIMAS. */
  const adicionarLinha = (modelo, pos, { acima = false } = {}) => mudarTabela(modelo, pos, (m, c) => {
    if (m.length >= F.LINHAS_MAXIMAS) return { matriz: m, destino: c };
    const onde = acima ? c.linha : c.linha + 1;
    m.splice(onde, 0, m[c.linha].map((x) => celulaVazia(x)));
    return { matriz: m, destino: { linha: onde, coluna: c.coluna } };
  });

  /** Tira a linha do cursor (a última linha leva a tabela junto). */
  const removerLinha = (modelo, pos) => mudarTabela(modelo, pos, (m, c) => {
    m.splice(c.linha, 1);
    return m.length === 0 ? null : { matriz: m, destino: { linha: Math.min(c.linha, m.length - 1), coluna: c.coluna } };
  });

  /** Uma coluna nova, à direita (ou à esquerda) da do cursor. Não passa de F.COLUNAS_MAXIMAS. */
  const adicionarColuna = (modelo, pos, { antes = false } = {}) => mudarTabela(modelo, pos, (m, c) => {
    if (m[0].length >= F.COLUNAS_MAXIMAS) return { matriz: m, destino: c };
    const onde = antes ? c.coluna : c.coluna + 1;
    for (const linha of m) {
      const vizinha = linha[c.coluna];
      const nova = celulaVazia(vizinha);
      if (vizinha.cabecalho) nova.cabecalho = true;
      linha.splice(onde, 0, nova);
    }
    return { matriz: m, destino: { linha: c.linha, coluna: onde } };
  });

  /** Tira a coluna do cursor (a última coluna leva a tabela junto). */
  const removerColuna = (modelo, pos) => mudarTabela(modelo, pos, (m, c) => {
    for (const linha of m) linha.splice(c.coluna, 1);
    return m[0].length === 0 ? null : { matriz: m, destino: { linha: c.linha, coluna: Math.min(c.coluna, m[0].length - 1) } };
  });

  /** Apaga a tabela inteira do cursor. */
  const apagarTabela = (modelo, pos) => mudarTabela(modelo, pos, () => null);

  /**
   * Tab e Shift+Tab: a posição do começo da próxima (passo 1) ou da anterior (passo -1) célula da mesma tabela, ou
   * null se não houver (fora de tabela, ou na primeira/última célula).
   */
  function celulaVizinha(modelo, pos, passo) {
    const { i } = localizar(modelo, pos);
    const t = tabelaDoBloco(modelo, i);
    if (!t) return null;
    const alvo = i + (passo < 0 ? -1 : 1);
    if (alvo < t.ini || alvo >= t.fim) return null;
    return posicaoDe(modelo, alvo, 0);
  }

  // ---------------------------------------------------------------------------
  // Árvore (o html limpo de formatacao.js) -> modelo
  // ---------------------------------------------------------------------------

  /**
   * @param {object[]} nos  os nós de F.limparArvore(html).arvore: só as tags e estilos da lista
   * @param {{padroesDoGoogleDocs?: boolean}} [opcoes]  tira o que o Docs põe em todo texto (preto, Arial, 11 pt)
   */
  function arvoreParaModelo(nos, { padroesDoGoogleDocs = false } = {}) {
    const blocos = [];
    let atual = null;
    let celulaAtual = null; // Marco 25: dentro de uma célula, tudo é texto dela (parágrafos e itens viram linhas)
    let proximaTabelaLida = 1;
    const abrir = (extra = {}) => {
      atual = novoBloco(extra);
      blocos.push(atual);
    };
    const texto = (t, f, recuo) => {
      if (t === '') return;
      // Espaços e quebras de linha entre dois blocos (o html "bonito" tem) não são um parágrafo. O recuo que a limpeza
      // gerou (text-indent ou tabulação do Word colados) é o começo de um parágrafo.
      if (!atual && t.trim() === '' && !recuo) return;
      if (!atual) abrir();
      atual.runs.push({ t, f: { ...f } });
    };

    function visitar(lista, f, contextoDeLista) {
      for (const no of lista) {
        if (no.tipo === 'texto') {
          // "&ldquo;" escrito como texto (gravado assim antes da tabela completa de nomes) volta a ser “ ao abrir.
          texto(F.repararEntidadesLiterais(no.valor).split(NBSP).join(' '), f, no.recuo);
          continue;
        }
        if (no.tipo !== 'elemento') continue;
        const tag = no.tag;
        if (tag === 'br') {
          // Um <br> solto entre dois blocos (o Google Docs manda assim a linha em branco) é um parágrafo vazio.
          // As quebras que a limpeza pôs entre blocos que a lista não tem (div, h1...) não são linha em branco.
          if (!atual && !no.gerado) {
            abrir();
            atual = null;
          } else {
            texto('\n', f);
          }
        } else if (tag === 'table' && !celulaAtual) {
          // Marco 25: cada td/th vira um bloco 'celula'; a borda é a cor da '1px solid #rrggbb' que a limpeza deixou.
          atual = null;
          const id = proximaTabelaLida++;
          let linha = 0;
          for (const tr of no.filhos || []) {
            if (tr.tipo !== 'elemento' || tr.tag !== 'tr') continue;
            let coluna = 0;
            for (const cel of tr.filhos || []) {
              if (cel.tipo !== 'elemento' || (cel.tag !== 'td' && cel.tag !== 'th')) continue;
              const borda = ((/#[0-9a-fA-F]{6}/.exec((cel.estilo && cel.estilo.border) || '') || [])[0] || '').toLowerCase();
              const temParagrafos = (nos) => nos.some((n) => n.tipo === 'elemento' && (n.tag === 'h2' || (n.tag === 'p' && Object.keys(n.estilo || {}).some((k) => k === 'background-color' || k.startsWith('border-') || F.METRICAS_PARAGRAFO.includes(k))) || temParagrafos(n.filhos || [])));
              const celulaEstilo = { ...(cel.estilo || {}) };
              if (celulaEstilo.border?.startsWith('1px solid ')) delete celulaEstilo.border;
              abrir({ tipo: 'celula', tabela: id, linha, coluna, alinhamento: '', ...(temParagrafos(cel.filhos || []) ? { paragrafos: true } : {}), ...(cel.tag === 'th' ? { cabecalho: true } : {}), ...(borda ? { borda } : {}), ...(Object.keys(celulaEstilo).length ? { estiloCelula: celulaEstilo } : {}) });
              celulaAtual = atual;
              visitar(cel.filhos, f, null);
              celulaAtual = null;
              atual = null;
              coluna += 1;
            }
            linha += 1;
          }
          atual = null;
        } else if (celulaAtual && (tag === 'p' || tag === 'h2' || tag === 'li')) {
          // Dentro da célula: um parágrafo ou item novo é uma linha nova dela; o primeiro alinhamento vale para a célula.
          if (celulaAtual.runs.length > 0) texto('\n', celulaAtual.paragrafos ? { quebraParagrafo: true } : f);
          if ((tag === 'p' || tag === 'h2') && no.estilo && no.estilo['text-align'] && !celulaAtual.alinhamento) celulaAtual.alinhamento = no.estilo['text-align'];
          const paragrafo = celulaAtual.paragrafos ? { alinhamento: (no.estilo && no.estilo['text-align']) || '', recuo: F.nivelDoRecuo(no.estilo && no.estilo['margin-left']), ...fundoEBordasDoEstilo(no.estilo) } : null;
          const formato = { ...f, ...(tag === 'h2' ? { titulo2: true } : {}), ...(paragrafo ? { paragrafo } : {}) };
          const antes = celulaAtual.runs.length;
          visitar(no.filhos, formato, contextoDeLista);
          if (celulaAtual.runs.length === antes && celulaAtual.paragrafos) celulaAtual.runs.push({ t: '', f: formato });
        } else if (celulaAtual && (tag === 'ul' || tag === 'ol' || tag === 'table')) {
          visitar(no.filhos, f, contextoDeLista);
        } else if (tag === 'p' || tag === 'h2') {
          const dentroDeItem = atual && atual.tipo === 'li';
          if (dentroDeItem) {
            // <li><p>texto</p></li> (como o Google Docs cola): o texto é do item; vários parágrafos viram linhas dele.
            if (atual.runs.length > 0) texto('\n', f);
            visitar(no.filhos, f, contextoDeLista);
          } else {
            atual = null;
            const recuo = F.nivelDoRecuo(no.estilo && no.estilo['margin-left']);
            abrir({ alinhamento: (no.estilo && no.estilo['text-align']) || '', ...(tag === 'h2' ? { titulo: 2 } : {}), ...(recuo > 0 ? { recuo } : {}), ...fundoEBordasDoEstilo(no.estilo) });
            visitar(no.filhos, f, contextoDeLista);
            atual = null;
          }
        } else if (tag === 'ul' || tag === 'ol') {
          atual = null;
          visitar(no.filhos, f, { tag, nivel: contextoDeLista ? contextoDeLista.nivel + 1 : 0 });
          atual = null;
        } else if (tag === 'li') {
          atual = null;
          abrir({ tipo: 'li', lista: contextoDeLista ? contextoDeLista.tag : 'ul', nivel: Math.min(contextoDeLista ? contextoDeLista.nivel : 0, NIVEL_MAXIMO_DA_LISTA) });
          visitar(no.filhos, f, contextoDeLista);
          atual = null;
        } else {
          const n = { ...f };
          if (tag === 'b') n.b = true;
          else if (tag === 'i') n.i = true;
          else if (tag === 'u') n.u = true;
          else if (tag === 's') n.s = true;
          else if (tag === 'sup') n.sup = true;
          else if (tag === 'a') {
            const link = no.atributos ? F.normalizarEndereco(no.atributos.href) : null;
            if (link) n.link = link;
          } else if (tag === 'span' && no.estilo) {
            if (no.estilo.color) n.cor = no.estilo.color;
            if (no.estilo['background-color']) n.fundo = no.estilo['background-color'];
            if (no.estilo['font-family']) n.fonte = no.estilo['font-family'];
            if (no.estilo['font-size']) n.tamanho = parseFloat(no.estilo['font-size']);
          }
          visitar(no.filhos, n, contextoDeLista);
        }
      }
    }
    visitar(nos, {}, null);

    return normalizar(blocos.map((b) => {
      let runs = b.runs.map((r) => {
        const f = { ...r.f };
        if (padroesDoGoogleDocs) {
          if (f.cor === '#000000') delete f.cor;
          if (f.fonte === 'Arial') delete f.fonte;
          if (f.tamanho === 11) delete f.tamanho;
        }
        return { t: r.t, f };
      });
      // Um <br> no fim do bloco é só o marcador do navegador para uma linha vazia, não uma quebra.
      const ultimo = runs[runs.length - 1];
      if (ultimo && ultimo.t.endsWith('\n')) runs = [...runs.slice(0, -1), { t: ultimo.t.slice(0, -1), f: ultimo.f }];
      // Só espaços em branco é parágrafo vazio, menos se forem tabulações na mesma linha: é o recuo que a pessoa está
      // digitando (sem isso, cada Tab num parágrafo ainda sem texto apagava o anterior).
      const conteudo = runs.map((r) => r.t).join('');
      if (conteudo.trim() === '' && !/^[ \t]*\t[ \t]*$/.test(conteudo) && !b.paragrafos) runs = [];
      return { ...b, runs };
    }));
  }

  const htmlParaModelo = (html, opcoes) => arvoreParaModelo(F.limparArvore(html).arvore, opcoes);

  // ---------------------------------------------------------------------------
  // Modelo -> árvore (e html)
  // ---------------------------------------------------------------------------

  const noTexto = (valor) => ({ tipo: 'texto', valor });
  const noElemento = (tag, filhos = [], estilo = {}) => ({ tipo: 'elemento', tag, atributos: {}, estilo, filhos });

  // Espaços que o html colapsaria (no começo do parágrafo e dois seguidos) viram espaço sem quebra. A tabulação fica
  // tabulação (o serializador a escreve como &#9;): no Google Docs ela dá o recuo de um Tab (ESPANSO-NOTAS P19).
  function protegerEspacos(texto, inicioDoParagrafo) {
    let t = texto;
    if (inicioDoParagrafo) t = t.replace(/^ +/, (e) => NBSP.repeat(e.length));
    return t.replace(/ {2,}/g, (e) => ` ${NBSP.repeat(e.length - 1)}`);
  }

  // Um trecho vira texto (e <br> nas quebras), dentro de span/b/i/u/s conforme o formato.
  // editor: o texto vai como está (a janela do editor mostra os espaços como são, com white-space: pre-wrap).
  function nosDoTrecho(run, inicioDoParagrafo, editor) {
    const folhas = [];
    run.t.split('\n').forEach((parte, k) => {
      if (k > 0) folhas.push(noElemento('br'));
      if (parte !== '') folhas.push(noTexto(editor ? parte : protegerEspacos(parte, inicioDoParagrafo && k === 0)));
    });
    let nos = folhas;
    const estilo = {};
    if (run.f.cor) estilo.color = run.f.cor;
    if (run.f.fundo) estilo['background-color'] = run.f.fundo;
    if (run.f.fonte) estilo['font-family'] = run.f.fonte;
    if (run.f.tamanho) estilo['font-size'] = `${run.f.tamanho}pt`;
    if (Object.keys(estilo).length > 0) nos = [noElemento('span', nos, estilo)];
    // O sobrescrito fica por dentro das outras marcas: <b><sup>1</sup></b>.
    for (const tag of ['sup', 's', 'u', 'i', 'b']) {
      if (run.f[tag]) nos = [noElemento(tag, nos)];
    }
    return nos;
  }

  function nosDoBloco(bloco, editor) {
    // O item de lista já tem o recuo da própria lista: espaços no começo do texto não viram espaço sem quebra.
    const runs = bloco.tipo === 'li' && !editor
      ? bloco.runs.map((r, k) => (k === 0 ? { ...r, t: r.t.replace(/^\s+/, '') } : r)).filter((r) => r.t !== '')
      : bloco.runs;
    const nos = [];
    // Marco 24: trechos vizinhos com o mesmo endereço ficam num <a> só, por fora das outras marcas.
    let link = null;
    runs.forEach((run, k) => {
      const endereco = run.f.link ? F.normalizarEndereco(run.f.link) : null;
      const folhas = nosDoTrecho(run, k === 0, editor);
      if (!endereco) {
        link = null;
        nos.push(...folhas);
      } else if (link && link.atributos.href === endereco) {
        link.filhos.push(...folhas);
      } else {
        link = { ...noElemento('a', folhas), atributos: { href: endereco } };
        nos.push(link);
      }
    });
    return nos;
  }

  // Itens de lista seguidos viram <ul>/<ol>, com sublistas pelo nível.
  function montarListas(itens, editor) {
    const raiz = [];
    const pilha = [];
    for (const item of itens) {
      const tag = item.lista === 'ol' ? 'ol' : 'ul';
      const nivel = Math.min(item.nivel || 0, pilha.length);
      while (pilha.length > nivel + 1) pilha.pop();
      if (pilha.length === nivel + 1 && pilha[nivel].tag !== tag) pilha.pop();
      while (pilha.length < nivel + 1) {
        const nova = noElemento(tag);
        if (pilha.length === 0) {
          raiz.push(nova);
        } else {
          const pai = pilha[pilha.length - 1].no;
          let ultimo = pai.filhos[pai.filhos.length - 1];
          if (!ultimo) {
            ultimo = noElemento('li');
            pai.filhos.push(ultimo);
          }
          ultimo.filhos.push(nova);
        }
        pilha.push({ no: nova, tag });
      }
      const li = noElemento('li', nosDoBloco(item, editor));
      if (editor) li.atributos['data-b'] = String(item.indice);
      pilha[nivel].no.filhos.push(li);
    }
    return raiz;
  }

  /**
   * A árvore (nós de formatacao.js) do modelo, já no formato canônico. Linha em branco é <p>&nbsp;</p> (ESPANSO-NOTAS P14).
   * Com { editor: true } a árvore é a que o editor desenha na janela: o texto como está (sem espaço sem quebra), o bloco
   * em branco sem nada dentro e cada <p> e <li> com o atributo data-b = o índice do bloco no modelo.
   */
  // Marco 25: as células seguidas de uma tabela viram <table><tr><td|th>; linhas curtas ganham células vazias.
  function montarTabela(celulas, editor) {
    const porLinha = [];
    for (const c of celulas) {
      const l = Number(c.linha) || 0;
      if (!porLinha[l]) porLinha[l] = [];
      porLinha[l].push(c);
    }
    const linhas = porLinha.filter(Boolean);
    const colunas = Math.max(...linhas.map((l) => l.length));
    const trs = linhas.map((linha) => {
      const tds = linha.map((c) => {
        let conteudo = nosDoBloco(c, editor);
        if (c.paragrafos || c.runs.some((r) => r.f.titulo2)) {
          conteudo = paragrafosDaCelula(c).map((p) => {
            const tag = p.runs.some((r) => r.f.titulo2) ? 'h2' : 'p';
            const formato = p.runs.find((r) => r.f.paragrafo)?.f.paragrafo;
            const alinhamento = formato ? formato.alinhamento : c.alinhamento;
            const estilo = { ...(alinhamento && alinhamento !== 'left' ? { 'text-align': alinhamento } : {}), ...estiloDeFundoEBordas(formato || {}) };
            if (formato?.recuo > 0 && formato.metricas?.['margin-left'] === undefined) estilo['margin-left'] = `${formato.recuo * F.RECUO_PT}pt`;
            const no = noElemento(tag, p.runs.some((r) => r.t !== '') ? nosDoBloco({ tipo: 'p', runs: p.runs }, editor) : editor ? [] : [noTexto(NBSP)], estilo);
            if (editor && formato?.bordas) no.atributos['data-bordas'] = LADOS.filter(([lado]) => formato.bordas[lado]).map(([lado]) => `${lado}:${formato.bordas[lado]}`).join(' ');
            if (editor && formato?.bordas) no.atributos['data-bordas-exatas'] = JSON.stringify(Object.fromEntries(LADOS.map(([, k]) => [k, estilo[k]]).filter(([, v]) => v)));
            return no;
          });
        } else if (c.alinhamento && c.alinhamento !== 'left') conteudo = [noElemento('p', conteudo, { 'text-align': c.alinhamento })];
        const estilo = { ...(c.borda ? { border: `1px solid ${c.borda}` } : {}), ...(c.estiloCelula || {}) };
        const td = noElemento(c.cabecalho ? 'th' : 'td', conteudo, estilo);
        if (editor) {
          td.atributos['data-b'] = String(c.indice);
          if (c.borda) td.atributos['data-borda'] = c.borda;
          if (c.estiloCelula) td.atributos['data-estilo-celula'] = JSON.stringify(c.estiloCelula);
        }
        return td;
      });
      while (tds.length < colunas) tds.push(noElemento('td'));
      return noElemento('tr', tds);
    });
    return noElemento('table', trs);
  }

  function modeloParaArvore(modelo, { editor = false } = {}) {
    const arvore = [];
    let itens = [];
    let celulas = [];
    const fecharLista = () => {
      if (itens.length > 0) arvore.push(...montarListas(itens, editor));
      itens = [];
    };
    const fecharTabela = () => {
      if (celulas.length > 0) arvore.push(montarTabela(celulas, editor));
      celulas = [];
    };
    modelo.forEach((bloco, indice) => {
      if (ehCelula(bloco)) {
        fecharLista();
        if (celulas.length > 0 && celulas[0].tabela !== bloco.tabela) fecharTabela();
        celulas.push({ ...bloco, indice });
        return;
      }
      fecharTabela();
      if (bloco.tipo === 'li') {
        itens.push({ ...bloco, indice });
        return;
      }
      fecharLista();
      const alinhado = bloco.alinhamento && bloco.alinhamento !== 'left';
      const estilo = alinhado ? { 'text-align': bloco.alinhamento } : {};
      const recuo = Math.min(F.NIVEIS_DE_RECUO, Math.max(0, Math.floor(Number(bloco.recuo) || 0)));
      if (recuo > 0) estilo['margin-left'] = `${recuo * F.RECUO_PT}pt`;
      // Fundo e bordas (P23): também na linha em branco, para uma citação com fundo continuar um bloco só.
      const fundoEBordas = estiloDeFundoEBordas(bloco);
      Object.assign(estilo, fundoEBordas);
      if (editor) {
        const p = noElemento(bloco.titulo === 2 ? 'h2' : 'p', nosDoBloco(bloco, true), estilo);
        p.atributos['data-b'] = String(indice);
        // O navegador desmembra as bordas em várias propriedades: a janela as relê de data-bordas.
        const bordas = LADOS.filter(([, propriedade]) => fundoEBordas[propriedade]).map(([lado]) => `${lado}:${bloco.bordas[lado].toLowerCase()}`);
        if (bordas.length > 0) p.atributos['data-bordas'] = bordas.join(' ');
        if (bordas.length > 0) p.atributos['data-bordas-exatas'] = JSON.stringify(Object.fromEntries(LADOS.map(([, k]) => [k, estilo[k]]).filter(([, v]) => v)));
        arvore.push(p);
      } else if (blocoEmBranco(bloco)) {
        arvore.push(noElemento(bloco.titulo === 2 ? 'h2' : 'p', [noTexto(NBSP)], fundoEBordas));
      } else {
        arvore.push(noElemento(bloco.titulo === 2 ? 'h2' : 'p', nosDoBloco(bloco), estilo));
      }
    });
    fecharLista();
    fecharTabela();
    return arvore;
  }

  const modeloParaHtml = (modelo) => F.serializarArvore(modeloParaArvore(modelo));

  return {
    normalizar,
    total,
    localizar,
    posicaoDe,
    comprimento,
    modeloParaTexto,
    textoParaModelo,
    temFormatacao,
    aplicarFormato,
    alternarFormato,
    resumirFormato,
    formatoNoCursor,
    intervaloDoLink,
    ehCelula,
    infoDaCelula,
    inserirTabela,
    adicionarLinha,
    removerLinha,
    adicionarColuna,
    removerColuna,
    apagarTabela,
    celulaVizinha,
    limparFormatacao,
    mudarRecuo,
    mudarFundo,
    mudarBordas,
    mudarTitulo,
    tituloNaPosicao,
    paragrafoNaPosicao,
    LADOS,
    alternarLista,
    apagar,
    inserirTexto,
    inserirFragmento,
    quebrarBloco,
    extrair,
    arvoreParaModelo,
    htmlParaModelo,
    modeloParaArvore,
    modeloParaHtml,
    blocoEmBranco,
    novoBloco,
  };
});
