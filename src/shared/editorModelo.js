'use strict';

// O modelo do editor de texto formatado (Marco 16), sem DOM: é aqui que mora tudo que importa para o editor acertar,
// para poder ser testado em Node. O editor da janela (src/renderer/principal/editor.js) só lê o DOM para este modelo,
// aplica uma operação daqui e desenha o resultado de volta.
// O extrator do .docx do Text Blaze (scripts/extrair-docx-textblaze.js) usa o mesmo modelo para gerar o html.
// Escrito para rodar no Node e na janela (carregado por <script> depois de formatacao.js: window.CDSPEditorModelo).
//
// O modelo é uma lista de BLOCOS; cada bloco tem TRECHOS (runs) de texto com um formato:
//   bloco   { tipo: 'p' | 'li', lista?: 'ul' | 'ol', nivel?: 0 | 1, alinhamento?: 'left'|'center'|'right'|'justify', runs }
//   trecho  { t: texto (um "\n" dentro dele é uma quebra de linha do mesmo parágrafo), f: formato }
//   formato { b, i, u, s: true; cor, fundo: '#rrggbb'; fonte: nome da lista FONTES; tamanho: número da lista TAMANHOS_PT;
//             link: endereço aceito por F.normalizarEndereco (Marco 24) }
// POSIÇÕES são números: os caracteres de todos os blocos em ordem, com 1 a mais entre um bloco e o seguinte (a "quebra
// de parágrafo"). 0 é o começo do primeiro bloco. Um intervalo [ini, fim) vai de uma posição a outra.

(function (raiz, fabrica) {
  const F = typeof module === 'object' && module.exports ? require('./formatacao') : raiz.CDSPFormatacao;
  const api = fabrica(F);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CDSPEditorModelo = api;
})(typeof self !== 'undefined' ? self : this, function (F) {
  const CHAVES_LIGA_DESLIGA = Object.freeze(['b', 'i', 'u', 's']);
  const CHAVES_DE_VALOR = Object.freeze(['cor', 'fundo', 'fonte', 'tamanho', 'link']);
  const NBSP = String.fromCharCode(160);

  // ---------------------------------------------------------------------------
  // Formato, trechos e blocos
  // ---------------------------------------------------------------------------

  function formatoLimpo(f) {
    const r = {};
    for (const k of CHAVES_LIGA_DESLIGA) if (f && f[k]) r[k] = true;
    for (const k of CHAVES_DE_VALOR) if (f && f[k]) r[k] = f[k];
    return r;
  }
  const chaveDoFormato = (f) => JSON.stringify([!!f.b, !!f.i, !!f.u, !!f.s, f.cor || '', f.fundo || '', f.fonte || '', f.tamanho || 0, f.link || '']);
  const semFormato = (f) => chaveDoFormato(f) === chaveDoFormato({});

  const novoBloco = (extra = {}) => ({ tipo: 'p', runs: [], ...extra });
  const clonarBloco = (b) => ({ ...b, runs: b.runs.map((r) => ({ t: r.t, f: { ...r.f } })) });
  const clonar = (modelo) => modelo.map(clonarBloco);
  const comprimento = (b) => b.runs.reduce((n, r) => n + r.t.length, 0);
  const total = (modelo) => modelo.reduce((n, b, k) => n + comprimento(b) + (k > 0 ? 1 : 0), 0);
  const blocoEmBranco = (b) => b.runs.every((r) => r.t.trim() === '');

  // Junta trechos vizinhos de mesmo formato, tira os vazios e garante pelo menos um bloco.
  function normalizar(modelo) {
    const saida = modelo.map((b) => {
      const runs = [];
      for (const r of b.runs) {
        if (r.t === '') continue;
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
    return modelo.some((b) => b.tipo === 'li' || (b.alinhamento && b.alinhamento !== 'left') || b.runs.some((r) => !semFormato(r.f)));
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
   * @param {object} mudanca  b, i, u, s: true liga e false desliga; cor, fundo, fonte, tamanho: o valor, ou null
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

  /** Liga ou desliga b, i, u ou s: desliga se TODO o texto do intervalo já tem; senão liga em todo ele. */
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
    return r;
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

  /** Tira todo o formato do texto do intervalo e o alinhamento dos blocos que ele toca. As listas ficam. */
  function limparFormatacao(modelo, ini, fim) {
    const comeco = inicios(modelo);
    const limpo = mapearIntervalo(modelo, ini, fim, () => ({}));
    return limpo.map((b, k) => {
      const toca = comeco[k] <= fim && comeco[k] + comprimento(modelo[k]) >= ini;
      if (!toca || !b.alinhamento) return b;
      const { alinhamento, ...resto } = b;
      return resto;
    });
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
        const { lista, nivel, alinhamento, ...resto } = b;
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
      const { lista, nivel, alinhamento, ...resto } = b;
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
    const copia = clonar(modelo);
    if (bloco.tipo === 'li' && comprimento(bloco) === 0) {
      const { lista, nivel, alinhamento, ...resto } = bloco;
      copia[i] = { ...resto, tipo: 'p', runs: [] };
      return { modelo: copia, pos: posicaoDe(copia, i, 0) };
    }
    const [esquerda, direita] = dividirTrechos(bloco.runs, d);
    copia.splice(i, 1, { ...clonarBloco(bloco), runs: esquerda }, { ...clonarBloco(bloco), runs: direita });
    const resultado = normalizar(copia);
    return { modelo: resultado, pos: posicaoDe(resultado, i + 1, 0) };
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
    const abrir = (extra = {}) => {
      atual = novoBloco(extra);
      blocos.push(atual);
    };
    const texto = (t, f) => {
      if (t === '') return;
      // Espaços e quebras de linha entre dois blocos (o html "bonito" tem) não são um parágrafo.
      if (!atual && t.trim() === '') return;
      if (!atual) abrir();
      atual.runs.push({ t, f: { ...f } });
    };

    function visitar(lista, f, contextoDeLista) {
      for (const no of lista) {
        if (no.tipo === 'texto') {
          // "&ldquo;" escrito como texto (gravado assim antes da tabela completa de nomes) volta a ser “ ao abrir.
          texto(F.repararEntidadesLiterais(no.valor).split(NBSP).join(' '), f);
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
        } else if (tag === 'p') {
          const dentroDeItem = atual && atual.tipo === 'li';
          if (dentroDeItem) {
            // <li><p>texto</p></li> (como o Google Docs cola): o texto é do item; vários parágrafos viram linhas dele.
            if (atual.runs.length > 0) texto('\n', f);
            visitar(no.filhos, f, contextoDeLista);
          } else {
            atual = null;
            abrir({ alinhamento: (no.estilo && no.estilo['text-align']) || '' });
            visitar(no.filhos, f, contextoDeLista);
            atual = null;
          }
        } else if (tag === 'ul' || tag === 'ol') {
          atual = null;
          visitar(no.filhos, f, { tag, nivel: contextoDeLista ? contextoDeLista.nivel + 1 : 0 });
          atual = null;
        } else if (tag === 'li') {
          atual = null;
          abrir({ tipo: 'li', lista: contextoDeLista ? contextoDeLista.tag : 'ul', nivel: Math.min(contextoDeLista ? contextoDeLista.nivel : 0, 1) });
          visitar(no.filhos, f, contextoDeLista);
          atual = null;
        } else {
          const n = { ...f };
          if (tag === 'b') n.b = true;
          else if (tag === 'i') n.i = true;
          else if (tag === 'u') n.u = true;
          else if (tag === 's') n.s = true;
          else if (tag === 'a') {
            const link = no.atributos ? F.normalizarEndereco(no.atributos.href) : null;
            if (link) n.link = link;
          } else if (tag === 'span' && no.estilo) {
            if (no.estilo.color) n.cor = no.estilo.color;
            if (no.estilo['background-color']) n.fundo = no.estilo['background-color'];
            if (no.estilo['font-family']) n.fonte = no.estilo['font-family'];
            if (no.estilo['font-size']) n.tamanho = parseInt(no.estilo['font-size'], 10);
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
      if (runs.every((r) => r.t.trim() === '')) runs = [];
      return { ...b, runs };
    }));
  }

  const htmlParaModelo = (html, opcoes) => arvoreParaModelo(F.limparArvore(html).arvore, opcoes);

  // ---------------------------------------------------------------------------
  // Modelo -> árvore (e html)
  // ---------------------------------------------------------------------------

  const noTexto = (valor) => ({ tipo: 'texto', valor });
  const noElemento = (tag, filhos = [], estilo = {}) => ({ tipo: 'elemento', tag, atributos: {}, estilo, filhos });

  // Espaços que o html colapsaria (no começo do parágrafo e dois seguidos) viram espaço sem quebra; tab vira 4.
  function protegerEspacos(texto, inicioDoParagrafo) {
    let t = texto.replace(/\t/g, NBSP.repeat(4));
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
    for (const tag of ['s', 'u', 'i', 'b']) {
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
  function modeloParaArvore(modelo, { editor = false } = {}) {
    const arvore = [];
    let itens = [];
    const fecharLista = () => {
      if (itens.length > 0) arvore.push(...montarListas(itens, editor));
      itens = [];
    };
    modelo.forEach((bloco, indice) => {
      if (bloco.tipo === 'li') {
        itens.push({ ...bloco, indice });
        return;
      }
      fecharLista();
      const alinhado = bloco.alinhamento && bloco.alinhamento !== 'left';
      const estilo = alinhado ? { 'text-align': bloco.alinhamento } : {};
      if (editor) {
        const p = noElemento('p', nosDoBloco(bloco, true), estilo);
        p.atributos['data-b'] = String(indice);
        arvore.push(p);
      } else if (blocoEmBranco(bloco)) {
        arvore.push(noElemento('p', [noTexto(NBSP)]));
      } else {
        arvore.push(noElemento('p', nosDoBloco(bloco), estilo));
      }
    });
    fecharLista();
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
    limparFormatacao,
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
