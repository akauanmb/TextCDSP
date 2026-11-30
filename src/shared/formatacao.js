'use strict';

// Formatação permitida nos snippets de texto formatado (Marco 15): a ÚNICA lista do que pode aparecer num `html:`,
// aplicada pelo validador, pela prévia da Biblioteca, pelo "Inserir" e (Marco 16) pelo editor.
// Função pura: sem DOM, sem fs, sem Electron, sem rede. Nunca lança erro com HTML malformado.
// Escrito para rodar no Node (validador e testes) e também na janela, que o carrega por <script>: no navegador, as
// funções ficam em window.CDSPFormatacao (mesmo padrão de src/shared/inserir.js).
//
// O que vale (decisão 4 de "Marcos 14 a 17" em docs/PLANO.md; verificado no Google Docs, ESPANSO-NOTAS P13):
//   tags      p br b i u s span ol ul li   (strong vira b e em vira i ao limpar)
//   atributo  só `style`, e só no span e no p
//   estilos   no span: color e background-color (grifo), sempre #rrggbb; font-family só da lista FONTES; font-size
//             só da lista TAMANHOS_PT, em pt
//             no p: text-align (left, center, right ou justify), verificado em ESPANSO-NOTAS P14

(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CDSPFormatacao = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const FONTES = Object.freeze(['Arial', 'Times New Roman', 'Calibri', 'Verdana', 'Courier New']);
  const TAMANHOS_PT = Object.freeze([10, 11, 12, 14, 16, 18]);
  const TAGS_PERMITIDAS = Object.freeze(['p', 'br', 'b', 'i', 'u', 's', 'span', 'ol', 'ul', 'li']);
  // Estilos do <span> (texto) e do <p> (parágrafo).
  const PROPRIEDADES_PERMITIDAS = Object.freeze(['color', 'background-color', 'font-family', 'font-size']);
  const PROPRIEDADES_PARAGRAFO = Object.freeze(['text-align']);
  const ALINHAMENTOS = Object.freeze(['left', 'center', 'right', 'justify']);
  // Ordem em que os estilos são gravados (sempre a mesma, para limpar o já limpo não mudar nada).
  const ORDEM_DOS_ESTILOS = Object.freeze([...PROPRIEDADES_PARAGRAFO, ...PROPRIEDADES_PERMITIDAS]);
  const propriedadesDe = (tag) => (tag === 'p' ? PROPRIEDADES_PARAGRAFO : tag === 'span' ? PROPRIEDADES_PERMITIDAS : []);

  // Saem COM o conteúdo (nunca viram texto).
  const REMOVER_COM_CONTEUDO = Object.freeze(['script', 'style', 'iframe', 'object', 'template', 'head', 'noscript', 'embed', 'svg', 'math']);
  // O conteúdo destas tags é texto cru até a tag de fechamento (o `<` dentro delas não abre tag).
  const TEXTO_CRU = Object.freeze(['script', 'style']);
  const SEM_FECHAMENTO = Object.freeze(['br', 'hr', 'img', 'input', 'meta', 'link', 'area', 'base', 'col', 'embed', 'source', 'track', 'wbr']);
  const PROFUNDIDADE_MAXIMA = 200;

  const CORES_NOMEADAS = Object.freeze({
    black: '#000000', silver: '#c0c0c0', gray: '#808080', grey: '#808080', white: '#ffffff', maroon: '#800000',
    red: '#ff0000', purple: '#800080', fuchsia: '#ff00ff', magenta: '#ff00ff', green: '#008000', lime: '#00ff00',
    olive: '#808000', yellow: '#ffff00', navy: '#000080', blue: '#0000ff', teal: '#008080', aqua: '#00ffff',
    cyan: '#00ffff', orange: '#ffa500',
  });

  const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: String.fromCharCode(160) };

  // ---------------------------------------------------------------------------
  // Entidades e texto
  // ---------------------------------------------------------------------------

  function decodificarEntidades(texto) {
    return String(texto).replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]+));/g, (todo, dec, hex, nome) => {
      if (nome) return Object.prototype.hasOwnProperty.call(ENTIDADES, nome.toLowerCase()) ? ENTIDADES[nome.toLowerCase()] : todo;
      const codigo = dec !== undefined ? Number(dec) : parseInt(hex, 16);
      if (!Number.isInteger(codigo) || codigo < 1 || codigo > 0x10ffff || (codigo >= 0xd800 && codigo <= 0xdfff)) return todo;
      try {
        return String.fromCodePoint(codigo);
      } catch {
        return todo;
      }
    });
  }

  function escaparTexto(texto) {
    return String(texto)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .split(String.fromCharCode(160)).join('&nbsp;');
  }

  function escaparAtributo(valor) {
    return String(valor).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Texto puro de um html (as quebras de </p>, </li> e <br> viram linha). Usado na prévia e na cópia.
  function htmlParaTexto(html) {
    return String(html)
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(p|li|div|h[1-6]|tr)\s*>/gi, '\n')
      // Sublista logo depois do texto de um item (<li>texto<ul>...): o texto do item termina ali.
      .replace(/([^\n])[ \t]*<\s*(ul|ol)[\s>]/gi, (todo, antes, tag) => `${antes}\n<${tag}>`)
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&amp;/gi, '&');
  }

  // ---------------------------------------------------------------------------
  // Análise: texto -> árvore
  // ---------------------------------------------------------------------------

  const ehLetra = (c) => c !== undefined && /[A-Za-z]/.test(c);
  const ehEspaco = (c) => c !== undefined && /\s/.test(c);

  // Lê as propriedades de um atributo style ("color: red; font-size:14pt") para { color: 'red', ... }.
  function lerEstilo(texto) {
    const estilo = {};
    for (const parte of String(texto).split(';')) {
      const i = parte.indexOf(':');
      if (i === -1) continue;
      const nome = parte.slice(0, i).trim().toLowerCase();
      const valor = parte.slice(i + 1).trim();
      if (nome && valor) estilo[nome] = valor;
    }
    return estilo;
  }

  // Lê "nome", "nome=valor", nome="valor" ou nome='valor' a partir de `i` (logo depois do nome da tag).
  // Devolve { atributos, fim, autoFechada } com `fim` logo depois do ">", ou null se a tag não termina.
  function lerAtributos(html, i) {
    const atributos = {};
    let autoFechada = false;
    const n = html.length;
    while (i < n) {
      while (i < n && ehEspaco(html[i])) i += 1;
      if (i >= n) return null;
      if (html[i] === '>') return { atributos, fim: i + 1, autoFechada };
      if (html[i] === '/') {
        autoFechada = true;
        i += 1;
        continue;
      }
      let inicio = i;
      while (i < n && !ehEspaco(html[i]) && html[i] !== '=' && html[i] !== '>' && html[i] !== '/') i += 1;
      const nome = html.slice(inicio, i).toLowerCase();
      while (i < n && ehEspaco(html[i])) i += 1;
      let valor = '';
      if (html[i] === '=') {
        i += 1;
        while (i < n && ehEspaco(html[i])) i += 1;
        if (html[i] === '"' || html[i] === "'") {
          const aspas = html[i];
          const fechamento = html.indexOf(aspas, i + 1);
          if (fechamento === -1) return null;
          valor = html.slice(i + 1, fechamento);
          i = fechamento + 1;
        } else {
          inicio = i;
          while (i < n && !ehEspaco(html[i]) && html[i] !== '>') i += 1;
          valor = html.slice(inicio, i);
        }
      }
      if (nome && !Object.prototype.hasOwnProperty.call(atributos, nome)) atributos[nome] = decodificarEntidades(valor);
      autoFechada = false;
    }
    return null;
  }

  /**
   * Converte um html em árvore. Nós: { tipo: 'texto', valor } e
   * { tipo: 'elemento', tag, atributos: {nome: valor}, estilo: {propriedade: valor}, filhos: [] }.
   * Devolve a lista de nós da raiz. Nunca lança erro: HTML malformado vira a melhor árvore possível.
   */
  function analisarHtml(html) {
    const texto = String(html == null ? '' : html);
    const raiz = [];
    const pilha = []; // elementos abertos
    const n = texto.length;
    let i = 0;
    let bufferTexto = '';

    const destino = () => (pilha.length > 0 ? pilha[pilha.length - 1].filhos : raiz);
    const soltarTexto = () => {
      if (bufferTexto === '') return;
      destino().push({ tipo: 'texto', valor: decodificarEntidades(bufferTexto) });
      bufferTexto = '';
    };
    // Um <p> dentro de <p>, ou <li> dentro de <li> (fora de uma sublista), fecha o anterior.
    const fecharIrmaoAberto = (tag) => {
      const paradas = tag === 'li' ? ['ol', 'ul'] : ['li', 'ol', 'ul'];
      for (let k = pilha.length - 1; k >= 0; k -= 1) {
        if (pilha[k].tag === tag) {
          pilha.length = k;
          return;
        }
        if (paradas.includes(pilha[k].tag)) return;
      }
    };

    while (i < n) {
      const c = texto[i];
      if (c !== '<') {
        const proximo = texto.indexOf('<', i);
        const fim = proximo === -1 ? n : proximo;
        bufferTexto += texto.slice(i, fim);
        i = fim;
        continue;
      }
      const seguinte = texto[i + 1];

      // Comentário, doctype e instruções: descartados.
      if (texto.startsWith('<!--', i)) {
        const fim = texto.indexOf('-->', i + 4);
        i = fim === -1 ? n : fim + 3;
        continue;
      }
      if (seguinte === '!' || seguinte === '?') {
        const fim = texto.indexOf('>', i + 2);
        i = fim === -1 ? n : fim + 1;
        continue;
      }

      // Tag de fechamento.
      if (seguinte === '/' && ehLetra(texto[i + 2])) {
        let j = i + 2;
        while (j < n && !ehEspaco(texto[j]) && texto[j] !== '>' && texto[j] !== '/') j += 1;
        const tag = texto.slice(i + 2, j).toLowerCase();
        const fim = texto.indexOf('>', j);
        if (fim === -1) {
          bufferTexto += texto.slice(i);
          i = n;
          continue;
        }
        soltarTexto();
        for (let k = pilha.length - 1; k >= 0; k -= 1) {
          if (pilha[k].tag === tag) {
            pilha.length = k;
            break;
          }
        }
        i = fim + 1;
        continue;
      }

      // Tag de abertura.
      if (ehLetra(seguinte)) {
        let j = i + 1;
        while (j < n && !ehEspaco(texto[j]) && texto[j] !== '>' && texto[j] !== '/') j += 1;
        const tag = texto.slice(i + 1, j).toLowerCase();
        const lida = lerAtributos(texto, j);
        if (!lida) {
          // Tag que nunca termina: o resto é texto.
          bufferTexto += texto.slice(i);
          i = n;
          continue;
        }
        soltarTexto();
        i = lida.fim;

        if (TEXTO_CRU.includes(tag)) {
          // Conteúdo cru até </tag> (ou até o fim do texto).
          const fechamento = new RegExp(`</${tag}[\\s>/]`, 'i');
          const resto = texto.slice(i);
          const achou = resto.search(fechamento);
          const conteudo = achou === -1 ? resto : resto.slice(0, achou);
          const filhos = conteudo === '' ? [] : [{ tipo: 'texto', valor: conteudo }];
          destino().push({ tipo: 'elemento', tag, atributos: lida.atributos, estilo: {}, filhos });
          if (achou === -1) {
            i = n;
          } else {
            const fim = texto.indexOf('>', i + achou);
            i = fim === -1 ? n : fim + 1;
          }
          continue;
        }

        if (tag === 'p' || tag === 'li') fecharIrmaoAberto(tag);
        const elemento = {
          tipo: 'elemento',
          tag,
          atributos: lida.atributos,
          estilo: typeof lida.atributos.style === 'string' ? lerEstilo(lida.atributos.style) : {},
          filhos: [],
        };
        destino().push(elemento);
        // Sem fechamento (br...), auto-fechada (<b/>) ou fundo demais: não vira pai de ninguém.
        if (!SEM_FECHAMENTO.includes(tag) && !lida.autoFechada && pilha.length < PROFUNDIDADE_MAXIMA) pilha.push(elemento);
        continue;
      }

      // Um "<" solto é só texto.
      bufferTexto += '<';
      i += 1;
    }
    soltarTexto();
    return raiz;
  }

  // ---------------------------------------------------------------------------
  // Valores de estilo
  // ---------------------------------------------------------------------------

  const hex2 = (n) => n.toString(16).padStart(2, '0');

  /** '#rrggbb' (minúsculo) ou null se não for uma cor opaca que se saiba converter. */
  function normalizarCor(valor) {
    const v = String(valor).trim().toLowerCase();
    let m = /^#([0-9a-f]{6})$/.exec(v);
    if (m) return `#${m[1]}`;
    m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
    if (m) return `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
    m = /^rgba?\(\s*(\d{1,3}(?:\.\d+)?)\s*[, ]\s*(\d{1,3}(?:\.\d+)?)\s*[, ]\s*(\d{1,3}(?:\.\d+)?)\s*(?:[,/]\s*(\d*\.?\d+%?)\s*)?\)$/.exec(v);
    if (m) {
      if (m[4] !== undefined) {
        const alfa = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
        if (!(alfa >= 1)) return null; // transparente (ou quase): não é uma cor de verdade
      }
      const canais = [m[1], m[2], m[3]].map((x) => Math.round(parseFloat(x)));
      if (canais.some((x) => x < 0 || x > 255)) return null;
      return `#${canais.map(hex2).join('')}`;
    }
    return Object.prototype.hasOwnProperty.call(CORES_NOMEADAS, v) ? CORES_NOMEADAS[v] : null;
  }

  const semAspas = (nome) => nome.trim().replace(/^(['"])(.*)\1$/, '$2').trim();

  /** Primeira fonte da lista FONTES que aparece em "A, 'B', C" (sem diferenciar maiúsculas), com o nome canônico. */
  function normalizarFonte(valor) {
    for (const nome of String(valor).split(',')) {
      const achada = FONTES.find((f) => f.toLowerCase() === semAspas(nome).toLowerCase());
      if (achada) return achada;
    }
    return null;
  }

  /** Tamanho em pt, da lista TAMANHOS_PT mais próximo do valor (pt ou px). null para outras unidades. */
  function normalizarTamanho(valor) {
    const m = /^(\d+(?:\.\d+)?)\s*(pt|px)$/i.exec(String(valor).trim());
    if (!m) return null;
    const pontos = m[2].toLowerCase() === 'px' ? parseFloat(m[1]) * 0.75 : parseFloat(m[1]);
    if (!(pontos > 0)) return null;
    let melhor = TAMANHOS_PT[0];
    for (const t of TAMANHOS_PT) if (Math.abs(t - pontos) < Math.abs(melhor - pontos)) melhor = t;
    return melhor;
  }

  /** 'left', 'center', 'right' ou 'justify'; null para qualquer outro valor. */
  function normalizarAlinhamento(valor) {
    const v = String(valor).trim().toLowerCase();
    return ALINHAMENTOS.includes(v) ? v : null;
  }

  // Estilo limpo, na ordem canônica. `tag` diz quais estilos valem (p: alinhamento; span: texto). `removidos` recebe o que saiu.
  function limparEstilo(estilo, tag, removidos) {
    const limpo = {};
    if (tag === 'p') {
      const alinhamento = estilo['text-align'] !== undefined ? normalizarAlinhamento(estilo['text-align']) : null;
      if (alinhamento) limpo['text-align'] = alinhamento;
      for (const [nome, valor] of Object.entries(estilo)) {
        if (!PROPRIEDADES_PARAGRAFO.includes(nome)) removidos.push(`estilo ${nome}`);
        else if (limpo[nome] === undefined) removidos.push(`${nome}: ${valor}`);
      }
      return limpo;
    }
    const cor =estilo.color !== undefined ? normalizarCor(estilo.color) : null;
    if (cor) limpo.color = cor;
    const fundo = estilo['background-color'] !== undefined ? normalizarCor(estilo['background-color']) : null;
    if (fundo) limpo['background-color'] = fundo;
    const fonte = estilo['font-family'] !== undefined ? normalizarFonte(estilo['font-family']) : null;
    if (fonte) limpo['font-family'] = fonte;
    const tamanho = estilo['font-size'] !== undefined ? normalizarTamanho(estilo['font-size']) : null;
    if (tamanho) limpo['font-size'] = `${tamanho}pt`;
    for (const [nome, valor] of Object.entries(estilo)) {
      if (!PROPRIEDADES_PERMITIDAS.includes(nome)) removidos.push(`estilo ${nome}`);
      else if (limpo[nome] === undefined) removidos.push(`${nome}: ${valor}`);
    }
    return limpo;
  }

  // ---------------------------------------------------------------------------
  // Limpeza: árvore -> árvore permitida
  // ---------------------------------------------------------------------------

  // Negrito, itálico, sublinhado e tachado vindos de ESTILO, como o Google Docs cola (<span style="font-weight:700">).
  // true = ligado; false = "normal" dito de forma explícita (o Docs embrulha tudo num <b style="font-weight:normal">).
  function enfaseDoEstilo(estilo) {
    const r = {};
    const peso = String(estilo['font-weight'] || '').trim().toLowerCase();
    if (peso !== '') r.b = /^(bold|bolder|[6-9]00)$/.test(peso);
    const italico = String(estilo['font-style'] || '').trim().toLowerCase();
    if (italico !== '') r.i = /^(italic|oblique)/.test(italico);
    const decoracao = `${estilo['text-decoration'] || ''} ${estilo['text-decoration-line'] || ''}`.trim().toLowerCase();
    if (decoracao !== '') {
      r.u = decoracao.includes('underline');
      r.s = decoracao.includes('line-through');
    }
    return r;
  }

  // Tags que a lista não tem, mas que separam linhas: o texto de uma não pode colar no da outra.
  const BLOCOS_COMO_QUEBRA = Object.freeze(['div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'section', 'article', 'header', 'footer', 'pre', 'tr', 'dd', 'dt', 'address', 'main', 'aside', 'nav', 'figure', 'figcaption']);
  const ehTitulo = (tag) => /^h[1-6]$/.test(tag);

  const novoElemento = (tag, filhos = [], estilo = {}) => ({ tipo: 'elemento', tag, atributos: {}, estilo, filhos });

  function limparNos(nos, removidos) {
    const saida = [];
    // Quebra feita por nós, entre blocos que a lista não tem (o <br> do html original nunca leva essa marca).
    const quebra = () => ({ ...novoElemento('br'), gerado: true });
    const terminaEmBloco = () => {
      const ultimo = saida[saida.length - 1];
      return !ultimo || (ultimo.tipo === 'elemento' && ['br', 'p', 'ul', 'ol'].includes(ultimo.tag));
    };
    for (const no of nos) {
      if (no.tipo === 'texto') {
        saida.push({ tipo: 'texto', valor: no.valor });
        continue;
      }
      let tag = no.tag;
      if (REMOVER_COM_CONTEUDO.includes(tag)) {
        removidos.push(`<${tag}> e o conteúdo`);
        continue;
      }
      if (tag === 'strong') tag = 'b';
      else if (tag === 'em') tag = 'i';

      const filhos = limparNos(no.filhos, removidos);
      if (BLOCOS_COMO_QUEBRA.includes(tag)) {
        removidos.push(`<${no.tag}>`);
        if (!terminaEmBloco()) saida.push(quebra());
        saida.push(...(ehTitulo(tag) ? [novoElemento('b', filhos)] : filhos));
        saida.push(quebra());
        continue;
      }
      if (tag === 'td' || tag === 'th') {
        removidos.push(`<${no.tag}>`);
        saida.push(...filhos, { tipo: 'texto', valor: ' ' });
        continue;
      }
      if (!TAGS_PERMITIDAS.includes(tag)) {
        removidos.push(`<${no.tag}>`);
        saida.push(...filhos);
        continue;
      }
      for (const atributo of Object.keys(no.atributos)) {
        if (atributo !== 'style' || (tag !== 'span' && tag !== 'p')) removidos.push(`atributo ${atributo}`);
      }
      const enfase = enfaseDoEstilo(no.estilo);
      // <b style="font-weight:normal">, <i style="font-style:normal">...: a tag diz uma coisa e o estilo desfaz.
      if (['b', 'i', 'u', 's'].includes(tag) && enfase[tag] === false) {
        saida.push(...filhos);
        continue;
      }
      if (tag === 'span') {
        const estilo = limparEstilo(no.estilo, tag, removidos);
        let embrulhados = Object.keys(estilo).length === 0 ? filhos : [novoElemento('span', filhos, estilo)];
        for (const marca of ['s', 'u', 'i', 'b']) {
          if (enfase[marca] === true) embrulhados = [novoElemento(marca, embrulhados)];
        }
        saida.push(...embrulhados);
        continue;
      }
      if (tag === 'p') {
        saida.push(novoElemento('p', filhos, limparEstilo(no.estilo, tag, removidos)));
        continue;
      }
      saida.push(novoElemento(tag, SEM_FECHAMENTO.includes(tag) ? [] : filhos));
    }
    return saida;
  }

  // ---------------------------------------------------------------------------
  // Serialização: árvore -> texto
  // ---------------------------------------------------------------------------

  function serializarEstilo(estilo) {
    const partes = [];
    for (const nome of ORDEM_DOS_ESTILOS) {
      if (estilo[nome] === undefined) continue;
      const valor = nome === 'font-family' && /\s/.test(estilo[nome]) ? `'${estilo[nome]}'` : estilo[nome];
      partes.push(`${nome}:${valor}`);
    }
    return partes.join(';');
  }

  /** Html de um nó ou de uma lista de nós. O texto sai escapado (& < > "). */
  function serializarArvore(arvore) {
    const nos = Array.isArray(arvore) ? arvore : [arvore];
    let html = '';
    for (const no of nos) {
      if (!no) continue;
      if (no.tipo === 'texto') {
        html += escaparTexto(no.valor);
        continue;
      }
      if (no.tipo !== 'elemento') continue;
      const estilo = no.estilo ? serializarEstilo(no.estilo) : '';
      const atributo = estilo ? ` style="${escaparAtributo(estilo)}"` : '';
      if (SEM_FECHAMENTO.includes(no.tag)) {
        html += `<${no.tag}${atributo}>`;
      } else {
        html += `<${no.tag}${atributo}>${serializarArvore(no.filhos || [])}</${no.tag}>`;
      }
    }
    return html;
  }

  /**
   * Como limparHtml, mas devolve a árvore (nós de analisarHtml) em vez do texto: é o que a prévia da Biblioteca monta.
   * @returns {{arvore: object[], removidos: string[]}}
   */
  function limparArvore(html) {
    const removidos = [];
    try {
      const arvore = limparNos(analisarHtml(html), removidos);
      // As quebras que nós pusemos entre blocos (div, h1...) não valem no fim do texto.
      while (arvore.length > 0 && arvore[arvore.length - 1].tag === 'br' && arvore[arvore.length - 1].gerado) arvore.pop();
      return { arvore, removidos: [...new Set(removidos)] };
    } catch {
      // Defesa: nada disso deveria acontecer, mas a limpeza nunca pode derrubar quem a chamou.
      return { arvore: [{ tipo: 'texto', valor: htmlParaTexto(html) }], removidos: ['html inválido: ficou só o texto'] };
    }
  }

  /**
   * Deixa só o que a lista permite. Texto e {{variáveis}} ficam intactos.
   * @returns {{html: string, removidos: string[]}}  `removidos`: o que saiu, sem repetições
   */
  function limparHtml(html) {
    const { arvore, removidos } = limparArvore(html);
    return { html: serializarArvore(arvore), removidos };
  }

  /** Corta a árvore depois de `maximo` caracteres de texto (limite de segurança da prévia). */
  function cortarArvore(nos, maximo) {
    let restante = maximo;
    function cortar(lista) {
      const saida = [];
      for (const no of lista) {
        if (restante <= 0) break;
        if (no.tipo === 'texto') {
          const valor = no.valor.length > restante ? `${no.valor.slice(0, restante)}…` : no.valor;
          restante -= no.valor.length;
          saida.push({ tipo: 'texto', valor });
        } else {
          saida.push({ ...no, filhos: cortar(no.filhos || []) });
        }
      }
      return saida;
    }
    return cortar(nos);
  }

  // ---------------------------------------------------------------------------
  // Conferência (validador): o html JÁ está dentro da lista?
  // ---------------------------------------------------------------------------

  /**
   * Problemas de um html: tag, atributo ou estilo fora da lista. Cada problema aparece uma vez.
   * @returns {{tipo: 'tag'|'atributo'|'estilo', mensagem: string}[]}
   */
  function conferirHtml(html) {
    const problemas = [];
    const vistos = new Set();
    const relatar = (tipo, chave, mensagem) => {
      if (vistos.has(chave)) return;
      vistos.add(chave);
      problemas.push({ tipo, mensagem });
    };
    const listaFontes = FONTES.join(', ');
    const listaTamanhos = TAMANHOS_PT.map((t) => `${t}pt`).join(', ');

    function percorrer(nos) {
      for (const no of nos) {
        if (no.tipo !== 'elemento') continue;
        if (!TAGS_PERMITIDAS.includes(no.tag)) {
          relatar('tag', `tag:${no.tag}`, `A tag <${no.tag}> não é permitida em html (permitido: ${TAGS_PERMITIDAS.map((t) => `<${t}>`).join(' ')})`);
          if (REMOVER_COM_CONTEUDO.includes(no.tag)) continue;
        }
        for (const atributo of Object.keys(no.atributos)) {
          if (atributo === 'style' && (no.tag === 'span' || no.tag === 'p')) continue;
          relatar('atributo', `atributo:${no.tag}:${atributo}`, `O atributo "${atributo}" de <${no.tag}> não é permitido (só "style", e só no <span> e no <p>)`);
        }
        if (no.tag === 'span' || no.tag === 'p') {
          const permitidas = propriedadesDe(no.tag);
          for (const [nome, valor] of Object.entries(no.estilo)) {
            if (!permitidas.includes(nome)) {
              relatar('estilo', `estilo:${no.tag}:${nome}`, `O estilo "${nome}" não é permitido em <${no.tag}> (permitido: ${permitidas.join(', ')})`);
            } else if (nome === 'text-align' && !ALINHAMENTOS.includes(valor)) {
              relatar('estilo', `valor:${nome}:${valor}`, `O alinhamento "${valor}" não é permitido (permitido: ${ALINHAMENTOS.join(', ')})`);
            } else if ((nome === 'color' || nome === 'background-color') && !/^#[0-9a-fA-F]{6}$/.test(valor)) {
              relatar('estilo', `valor:${nome}:${valor}`, `A cor "${valor}" em ${nome} precisa estar no formato #rrggbb (ex.: #c00000)`);
            } else if (nome === 'font-family' && !FONTES.some((f) => f.toLowerCase() === semAspas(valor).toLowerCase())) {
              relatar('estilo', `valor:${nome}:${valor}`, `A fonte "${valor}" não é permitida (permitido: ${listaFontes})`);
            } else if (nome === 'font-size' && !(/^\d+pt$/.test(valor) && TAMANHOS_PT.includes(parseInt(valor, 10)))) {
              relatar('estilo', `valor:${nome}:${valor}`, `O tamanho "${valor}" não é permitido (permitido: ${listaTamanhos})`);
            }
          }
        }
        percorrer(no.filhos);
      }
    }
    try {
      percorrer(analisarHtml(html));
    } catch {
      relatar('tag', 'invalido', 'O html não pôde ser lido');
    }
    return problemas;
  }

  return {
    FONTES,
    TAMANHOS_PT,
    TAGS_PERMITIDAS,
    PROPRIEDADES_PERMITIDAS,
    PROPRIEDADES_PARAGRAFO,
    ALINHAMENTOS,
    analisarHtml,
    limparHtml,
    limparArvore,
    cortarArvore,
    conferirHtml,
    serializarArvore,
    htmlParaTexto,
    decodificarEntidades,
    normalizarCor,
    normalizarAlinhamento,
    normalizarFonte,
    normalizarTamanho,
  };
});
