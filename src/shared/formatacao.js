'use strict';

// Formatação permitida nos snippets de texto formatado (Marco 15): a ÚNICA lista do que pode aparecer num `html:`,
// aplicada pelo validador, pela prévia da Biblioteca, pelo "Inserir" e (Marco 16) pelo editor.
// Função pura: sem DOM, sem fs, sem Electron, sem rede. Nunca lança erro com HTML malformado.
// Escrito para rodar no Node (validador e testes) e também na janela, que o carrega por <script>: no navegador, as
// funções ficam em window.CDSPFormatacao (mesmo padrão de src/shared/inserir.js).
//
// O que vale (decisão 4 de "Marcos 14 a 17" em docs/MARCOS.md; verificado no Google Docs, ESPANSO-NOTAS P13):
//   tags      p br b i u s sup span ol ul li a   (strong vira b e em vira i ao limpar; sup é o sobrescrito, ESPANSO-NOTAS P24)
//   atributo  `style`, só no span e no p; `href`, só no a (Marco 24, ESPANSO-NOTAS P17): endereço completo http:// ou
//             https://, sem variável (normalizarEndereco). Um <a> sem endereço válido vira só o texto.
//   estilos   no span: color e background-color (grifo), sempre #rrggbb; font-family só da lista FONTES; font-size
//             tamanho positivo exato em pt; TAMANHOS_PT são apenas as opções da barra.
//             no p: text-align (left, center, right ou justify), verificado em ESPANSO-NOTAS P14; margin-left (o recuo do
//             parágrafo inteiro) e métricas exatas de parágrafo (solicitação 1:1, 15/12/2026);
//             background-color (o fundo do parágrafo inteiro, #rrggbb) e border-top/-right/-bottom/-left (as linhas do
//             parágrafo, com espessura original e cor #rrggbb). Preservação interna não certifica a colagem no Docs.

(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CDSPFormatacao = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const FONTES = Object.freeze(['Arial', 'Times New Roman', 'Calibri', 'Verdana', 'Courier New', 'Times', 'Georgia', 'Arial Unicode MS', 'Roboto']);
  const TAMANHOS_PT = Object.freeze([10, 11, 12, 14, 16, 18]);
  const TAGS_PERMITIDAS = Object.freeze(['p', 'h2', 'br', 'b', 'i', 'u', 's', 'sup', 'span', 'ol', 'ul', 'li', 'a', 'table', 'tr', 'td', 'th']);
  // Marco 24: o tamanho máximo de um endereço de link.
  const TAMANHO_MAXIMO_ENDERECO = 2000;
  // Marco 25: tabelas. thead, tbody e tfoot são aceitos na conferência (não fazem mal), mas a limpeza os tira: a forma
  // gravada é sempre table > tr > td/th. Acima destes limites, a tabela vira parágrafos.
  const ESTRUTURA_DE_TABELA = Object.freeze(['thead', 'tbody', 'tfoot']);
  const CELULAS = Object.freeze(['td', 'th']);
  const LINHAS_MAXIMAS = 30;
  const COLUNAS_MAXIMAS = 10;
  // Estilos do <span> (texto) e do <p> (parágrafo).
  const PROPRIEDADES_PERMITIDAS = Object.freeze(['color', 'background-color', 'font-family', 'font-size']);
  // Fundo e bordas do parágrafo (ESPANSO-NOTAS P23): o fundo é uma faixa da largura do parágrafo e cada lado é uma linha
  // fina de uma cor (1px solid #rrggbb), como na célula de tabela.
  const LADOS_DA_BORDA = Object.freeze(['border-top', 'border-right', 'border-bottom', 'border-left']);
  const METRICAS_PARAGRAFO = Object.freeze(['margin-left', 'margin-right', 'text-indent', 'margin-top', 'margin-bottom', 'line-height', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left']);
  const PROPRIEDADES_PARAGRAFO = Object.freeze(['text-align', ...METRICAS_PARAGRAFO, 'background-color', ...LADOS_DA_BORDA]);
  // Recuo do parágrafo (Aumentar/Diminuir recuo): cada nível é um Tab do Google Docs (36 pt), até 8 níveis (ESPANSO-NOTAS P22).
  const RECUO_PT = 36;
  const NIVEIS_DE_RECUO = 8;
  // Marco 25: só a borda fina de uma cor, na célula (sem estilo, o Google Docs não mostra borda: ESPANSO-NOTAS P18).
  const PROPRIEDADES_CELULA = Object.freeze(['border', 'background-color', ...LADOS_DA_BORDA]);
  const ALINHAMENTOS = Object.freeze(['left', 'center', 'right', 'justify']);
  // Ordem em que os estilos são gravados (sempre a mesma, para limpar o já limpo não mudar nada). background-color está
  // no parágrafo e no span: aparece uma vez só, na posição de sempre do span (depois de color).
  const ORDEM_DOS_ESTILOS = Object.freeze([...new Set(['text-align', ...METRICAS_PARAGRAFO, ...PROPRIEDADES_PERMITIDAS, ...LADOS_DA_BORDA, ...PROPRIEDADES_CELULA])]);
  const propriedadesDe = (tag) => (tag === 'p' || tag === 'h2' ? PROPRIEDADES_PARAGRAFO : tag === 'span' ? PROPRIEDADES_PERMITIDAS : CELULAS.includes(tag) ? PROPRIEDADES_CELULA : []);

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

  // Os 252 nomes de caractere do HTML 4 (mais o &apos;), com o código de cada um. Páginas de tribunais, o Word e
  // outros programas mandam aspas, travessões e símbolos assim (&ldquo; &rdquo; &ndash; &sect; &ordm;...): sem esta
  // tabela, eles ficavam no texto como "&ldquo;" (relato de 01/12/2026). Os nomes diferenciam maiúsculas (&Eacute; é É,
  // &eacute; é é).
  const ENTIDADES = (function () {
    const tabela = { quot: 34, amp: 38, apos: 39, lt: 60, gt: 62 };
    // Latin-1: códigos 160 a 255, em ordem.
    const latin1 = ('nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 '
      + 'acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring '
      + 'AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times '
      + 'Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute '
      + 'ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml '
      + 'yacute thorn yuml').split(' ');
    latin1.forEach((nome, k) => { tabela[nome] = 160 + k; });
    const outros = 'OElig:338 oelig:339 Scaron:352 scaron:353 Yuml:376 fnof:402 circ:710 tilde:732 '
      + 'Alpha:913 Beta:914 Gamma:915 Delta:916 Epsilon:917 Zeta:918 Eta:919 Theta:920 Iota:921 Kappa:922 Lambda:923 '
      + 'Mu:924 Nu:925 Xi:926 Omicron:927 Pi:928 Rho:929 Sigma:931 Tau:932 Upsilon:933 Phi:934 Chi:935 Psi:936 Omega:937 '
      + 'alpha:945 beta:946 gamma:947 delta:948 epsilon:949 zeta:950 eta:951 theta:952 iota:953 kappa:954 lambda:955 '
      + 'mu:956 nu:957 xi:958 omicron:959 pi:960 rho:961 sigmaf:962 sigma:963 tau:964 upsilon:965 phi:966 chi:967 psi:968 '
      + 'omega:969 thetasym:977 upsih:978 piv:982 '
      + 'ensp:8194 emsp:8195 thinsp:8201 zwnj:8204 zwj:8205 lrm:8206 rlm:8207 ndash:8211 mdash:8212 lsquo:8216 rsquo:8217 '
      + 'sbquo:8218 ldquo:8220 rdquo:8221 bdquo:8222 dagger:8224 Dagger:8225 bull:8226 hellip:8230 permil:8240 prime:8242 '
      + 'Prime:8243 lsaquo:8249 rsaquo:8250 oline:8254 frasl:8260 euro:8364 image:8465 weierp:8472 real:8476 trade:8482 '
      + 'alefsym:8501 larr:8592 uarr:8593 rarr:8594 darr:8595 harr:8596 crarr:8629 lArr:8656 uArr:8657 rArr:8658 '
      + 'dArr:8659 hArr:8660 forall:8704 part:8706 exist:8707 empty:8709 nabla:8711 isin:8712 notin:8713 ni:8715 '
      + 'prod:8719 sum:8721 minus:8722 lowast:8727 radic:8730 prop:8733 infin:8734 ang:8736 and:8743 or:8744 cap:8745 '
      + 'cup:8746 int:8747 there4:8756 sim:8764 cong:8773 asymp:8776 ne:8800 equiv:8801 le:8804 ge:8805 sub:8834 '
      + 'sup:8835 nsub:8836 sube:8838 supe:8839 oplus:8853 otimes:8855 perp:8869 sdot:8901 lceil:8968 rceil:8969 '
      + 'lfloor:8970 rfloor:8971 lang:9001 rang:9002 loz:9674 spades:9824 clubs:9827 hearts:9829 diams:9830';
    for (const par of outros.split(' ')) {
      const [nome, codigo] = par.split(':');
      tabela[nome] = Number(codigo);
    }
    const resultado = Object.create(null);
    for (const [nome, codigo] of Object.entries(tabela)) resultado[nome] = String.fromCodePoint(codigo);
    return Object.freeze(resultado);
  })();

  // O caractere de um nome (&ldquo; -> “). Nome exato primeiro; depois em minúsculas, para os básicos escritos em
  // maiúsculas (&AMP;, &NBSP;), sem confundir &Eacute; com &eacute;. undefined se o nome não existe.
  function caractereDaEntidade(nome) {
    if (ENTIDADES[nome] !== undefined) return ENTIDADES[nome];
    const minusculo = nome.toLowerCase();
    return ['amp', 'lt', 'gt', 'quot', 'apos', 'nbsp'].includes(minusculo) ? ENTIDADES[minusculo] : undefined;
  }

  // ---------------------------------------------------------------------------
  // Entidades e texto
  // ---------------------------------------------------------------------------

  /**
   * Conserta um texto que ficou com o NOME de um caractere escrito como texto ("&ldquo;precedente&rdquo;"), como
   * acontecia ao colar antes da tabela completa (o texto foi gravado assim). Um texto jurídico nunca tem "&ldquo;" de
   * propósito, então a troca é segura. Só troca nomes que existem: "Fulano & Cia" e "&xyz;" ficam como estão.
   */
  function repararEntidadesLiterais(texto) {
    return String(texto).replace(/&([a-zA-Z][a-zA-Z0-9]{1,8});/g, (todo, nome) => {
      const c = caractereDaEntidade(nome);
      return c === undefined ? todo : c;
    });
  }

  /** true se o texto tem o nome de um caractere escrito como texto (ver repararEntidadesLiterais). */
  const temEntidadeLiteral = (texto) => repararEntidadesLiterais(texto) !== String(texto);

  function decodificarEntidades(texto) {
    return String(texto).replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z][a-zA-Z0-9]*));/g, (todo, dec, hex, nome) => {
      if (nome) {
        const c = caractereDaEntidade(nome);
        return c === undefined ? todo : c;
      }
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
      // Tabulação (recuo, ESPANSO-NOTAS P19): fica tabulação de verdade, escrita como &#9; (um TAB cru no começo de um
      // texto de YAML pode derrubar o arquivo inteiro no Espanso, P12).
      .replace(/\t/g, '&#9;')
      .split(String.fromCharCode(160)).join('&nbsp;');
  }

  function escaparAtributo(valor) {
    return String(valor).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /**
   * Marco 24: o endereço de um link, se o TextCDSP o aceita; senão null. Só http:// e https://, completo (com o nome
   * do site), até TAMANHO_MAXIMO_ENDERECO caracteres, sem espaço, sem caractere de controle, sem usuário e senha e sem
   * {{variável}} (o validador precisa conferir o endereço inteiro antes de o programa inserir). Devolve o endereço como
   * foi escrito (sem os espaços das pontas).
   */
  function normalizarEndereco(valor) {
    if (typeof valor !== 'string') return null;
    const v = valor.trim();
    if (v === '' || v.length > TAMANHO_MAXIMO_ENDERECO) return null;
    if (!/^https?:\/\//i.test(v)) return null;
    if (/[\s\u0000-\u001f\u007f]/.test(v) || v.includes('{{') || v.includes('}}')) return null;
    let url;
    try {
      url = new URL(v);
    } catch {
      return null;
    }
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname || url.username || url.password) return null;
    return v;
  }

  // "texto (endereço)" para um link em texto puro; só o endereço se o texto já for ele.
  function linkEmTexto(texto, endereco) {
    const t = texto.trim();
    if (t === '' || t === endereco || t.replace(/\/+$/, '') === endereco.replace(/\/+$/, '')) return endereco;
    return `${texto} (${endereco})`;
  }

  // Texto puro de um html (as quebras de </p>, </li> e <br> viram linha). Usado na prévia e na cópia.
  // Marco 24: um link vira "texto (endereço)" (só o endereço quando o texto já é ele).
  function htmlParaTexto(html) {
    return String(html)
      .replace(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi, (todo, atributos, dentro) => {
        const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(atributos);
        const endereco = href ? normalizarEndereco(decodificarEntidades(href[1] !== undefined ? href[1] : href[2])) : null;
        if (!endereco) return dentro;
        const textoDentro = decodificarEntidades(dentro.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' '));
        // O texto de dentro continua com as tags (negrito...), que saem logo abaixo; o endereço entra escapado.
        return textoDentro.trim() === '' || linkEmTexto(textoDentro, endereco) === endereco
          ? escaparTexto(endereco)
          : `${dentro} (${escaparTexto(endereco)})`;
      })
      .replace(/<\s*br\s*\/?>/gi, '\n')
      // Marco 25: numa tabela, as células de uma linha ficam separadas por tabulação (a linha termina no </tr>).
      .replace(/<\/\s*t[dh]\s*>\s*(?=<\s*t[dh][\s>])/gi, '\t')
      .replace(/<\/\s*(p|li|div|h[1-6]|tr)\s*>/gi, '\n')
      // Sublista logo depois do texto de um item (<li>texto<ul>...): o texto do item termina ali.
      .replace(/([^\n])[ \t]*<\s*(ul|ol)[\s>]/gi, (todo, antes, tag) => `${antes}\n<${tag}>`)
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      // Todos os nomes e códigos (&ldquo;, &#8220;...), não só os básicos: a prévia e o "Copiar texto" usam isto.
      .replace(/&(?:#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]*);/g, (todo) => decodificarEntidades(todo));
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

  // Importação fiel: a lista de tamanhos da barra não limita os valores recebidos.
  function tamanhoExato(valor) {
    const m = /^(\d+(?:\.\d+)?)\s*(pt|px)$/i.exec(String(valor).trim());
    if (!m) return null;
    const pt = Number(m[1]) * (m[2].toLowerCase() === 'px' ? 0.75 : 1);
    return pt > 0 && pt <= 1000 ? Number(pt.toFixed(10)) : null;
  }
  function metricaExata(nome, valor) {
    const v = String(valor).trim();
    if (nome === 'line-height' && /^\d+(\.\d+)?$/.test(v)) return Number(v) > 0 && Number(v) <= 100 ? String(Number(Number(v).toFixed(10))) : null;
    const pontos = /^[-+]?0(?:\.0+)?$/.test(v) ? 0 : pontosDaMedida(v);
    if (pontos === null || !Number.isFinite(pontos) || Math.abs(pontos) > 10000) return null;
    if (!['margin-left', 'margin-right', 'text-indent'].includes(nome) && pontos < 0) return null;
    return `${Number(pontos.toFixed(10))}pt`;
  }

  // Uma medida de CSS em pt (pt, px, cm, mm, in, pc, em, rem; em e rem contam como 12 pt), ou null.
  const PONTOS_POR_UNIDADE = Object.freeze({ pt: 1, px: 0.75, cm: 72 / 2.54, mm: 72 / 25.4, in: 72, pc: 12, em: 12, rem: 12 });
  function pontosDaMedida(valor) {
    const m = /^(-?\d*\.?\d+)\s*(pt|px|cm|mm|in|pc|em|rem)$/i.exec(String(valor == null ? '' : valor).replace(/!important/i, '').trim());
    return m ? parseFloat(m[1]) * PONTOS_POR_UNIDADE[m[2].toLowerCase()] : null;
  }

  /** O nível de recuo (0 a NIVEIS_DE_RECUO) de um margin-left em qualquer unidade: o múltiplo de RECUO_PT mais próximo. */
  function nivelDoRecuo(valor) {
    const pontos = pontosDaMedida(valor);
    if (!(pontos > 0)) return 0;
    return Math.min(NIVEIS_DE_RECUO, Math.round(pontos / RECUO_PT));
  }

  /** O margin-left gravado ('36pt', '72pt'...) de um valor em qualquer unidade; null sem recuo. */
  function normalizarRecuo(valor) {
    const nivel = nivelDoRecuo(valor);
    return nivel > 0 ? `${nivel * RECUO_PT}pt` : null;
  }

  /** 'left', 'center', 'right' ou 'justify'; null para qualquer outro valor. */
  function normalizarAlinhamento(valor) {
    const v = String(valor).trim().toLowerCase();
    return ALINHAMENTOS.includes(v) ? v : null;
  }

  /**
   * Marco 25: a borda de uma célula, sempre '1px solid #rrggbb', ou null. Lê `border` ou, como o Google Docs e o Word
   * colam, `border-top`/`-right`/`-bottom`/`-left` (vale a primeira que for "solid" com cor). A espessura vira 1px.
   */
  function normalizarBorda(estilo) {
    if (!estilo || typeof estilo !== 'object') return null;
    for (const nome of ['border', 'border-top', 'border-left', 'border-bottom', 'border-right']) {
      const borda = normalizarLadoDaBorda(estilo[nome]);
      if (borda) return borda;
    }
    return null;
  }

  // Valores que dizem "sem borda" (não são uma borda que o TextCDSP recusa: só não há linha).
  const semBorda = (valor) => /^(none|hidden|0|0(px|pt)?|nil)$/i.test(String(valor).replace(/!important/i, '').trim())
    || /\b(none|hidden)\b/i.test(String(valor));

  /**
   * ESPANSO-NOTAS P23: um lado da borda do parágrafo ('solid #000000 1pt', '1px solid red', 'solid windowtext 1.0pt'...),
   * sempre como '1px solid #rrggbb', ou null. Só a linha sólida; a espessura vira 1px. Sem cor que se saiba ler (o
   * "windowtext" e o "auto" do Word), a linha é preta. Espessura zero ou "none": sem linha.
   */
  function normalizarLadoDaBorda(valor) {
    if (typeof valor !== 'string' || !/\b(solid|dashed|dotted|double)\b/i.test(valor) || semBorda(valor)) return null;
    const tipo = /\b(solid|dashed|dotted|double)\b/i.exec(valor)[1].toLowerCase();
    const resto = valor.replace(/!important/i, ' ').replace(/\b(solid|dashed|dotted|double)\b/i, ' ');
    const espessura = /(-?\d*\.?\d+)\s*(pt|px|cm|mm|in|pc|em|rem)\b/i.exec(resto);
    if (espessura && !(pontosDaMedida(`${espessura[1]}${espessura[2]}`) > 0)) return null;
    const medida = espessura ? (espessura[2].toLowerCase() === 'px' ? `${Number(espessura[1])}px` : metricaExata('padding-top', `${espessura[1]}${espessura[2]}`)) : '1px';
    const partes = resto.replace(/(-?\d*\.?\d+)\s*(pt|px|cm|mm|in|pc|em|rem)\b/gi, ' ').match(/#[0-9a-fA-F]{3,6}\b|rgba?\([^)]*\)|[a-z]+/gi) || [];
    for (const parte of partes) {
      const cor = normalizarCor(parte);
      if (cor) return `${medida} ${tipo} ${cor}`;
    }
    return `${medida} ${tipo} #000000`;
  }

  /**
   * Os lados da borda de um parágrafo, de `border` (os quatro) e de `border-top`/`-right`/`-bottom`/`-left` (cada um
   * vale sobre o `border`). { 'border-top': '1px solid #rrggbb', ... }, só com os lados que têm linha.
   */
  function bordasDoParagrafo(estilo) {
    const lados = {};
    const geral = estilo && typeof estilo.border === 'string' ? normalizarLadoDaBorda(estilo.border) : null;
    for (const lado of LADOS_DA_BORDA) {
      const proprio = estilo && estilo[lado];
      const valor = typeof proprio === 'string' ? normalizarLadoDaBorda(proprio) : geral;
      if (valor) lados[lado] = valor;
    }
    return lados;
  }

  /** O fundo do parágrafo: '#rrggbb' de background-color (ou de `background` só com a cor, como o Word cola); null sem fundo ou branco. */
  function fundoDoParagrafo(estilo) {
    if (!estilo) return null;
    const valor = estilo['background-color'] !== undefined ? estilo['background-color'] : estilo.background;
    const cor = valor !== undefined ? normalizarCor(String(valor).replace(/!important/i, '').trim()) : null;
    return cor && cor !== '#ffffff' ? cor : null;
  }

  // Estilo limpo, na ordem canônica. `tag` diz quais estilos valem (p: alinhamento; span: texto). `removidos` recebe o que saiu.
  function limparEstilo(estilo, tag, removidos) {
    const limpo = {};
    if (CELULAS.includes(tag)) {
      const fundo = fundoDoParagrafo(estilo);
      if (fundo) limpo['background-color'] = fundo;
      if (LADOS_DA_BORDA.some((lado) => estilo[lado] !== undefined)) Object.assign(limpo, bordasDoParagrafo(estilo));
      else {
        const borda = normalizarBorda(estilo);
        if (borda) limpo.border = borda;
      }
      for (const nome of Object.keys(estilo)) {
        if (!/^border/.test(nome) && !['background-color', 'background', 'vertical-align', 'padding'].includes(nome) && !/^padding-/.test(nome)) removidos.push(`estilo ${nome}`);
      }
      return limpo;
    }
    if (tag === 'p' || tag === 'h2') {
      const alinhamento = estilo['text-align'] !== undefined ? normalizarAlinhamento(estilo['text-align']) : null;
      if (alinhamento) limpo['text-align'] = alinhamento;
      for (const nome of METRICAS_PARAGRAFO) {
        const valor = estilo[nome] !== undefined ? metricaExata(nome, estilo[nome]) : null;
        if (valor !== null) limpo[nome] = valor;
      }
      const fundo = fundoDoParagrafo(estilo);
      if (fundo) limpo['background-color'] = fundo;
      Object.assign(limpo, bordasDoParagrafo(estilo));
      for (const [nome, valor] of Object.entries(estilo)) {
        // As formas que viram fundo e bordas (background, border) e o "sem borda"/"sem fundo" não são perda.
        if (nome === 'background') {
          if (!fundo && estilo['background-color'] === undefined && !/^(none|transparent|#fff(fff)?|white)$/i.test(String(valor).trim())) removidos.push(`${nome}: ${valor}`);
        } else if (nome === 'border' || LADOS_DA_BORDA.includes(nome)) {
          if (!normalizarLadoDaBorda(valor) && !semBorda(valor)) removidos.push(`${nome}: ${valor}`);
        } else if (nome === 'background-color') {
          if (!fundo && !/^(transparent|#fff(fff)?|white)$/i.test(String(valor).trim())) removidos.push(`${nome}: ${valor}`);
        } else if (!PROPRIEDADES_PARAGRAFO.includes(nome)) {
          removidos.push(`estilo ${nome}`);
        } else if (limpo[nome] === undefined) {
          removidos.push(`${nome}: ${valor}`);
        }
      }
      return limpo;
    }
    const cor =estilo.color !== undefined ? normalizarCor(estilo.color) : null;
    if (cor) limpo.color = cor;
    const fundo = estilo['background-color'] !== undefined ? normalizarCor(estilo['background-color']) : null;
    if (fundo) limpo['background-color'] = fundo;
    const fonte = estilo['font-family'] !== undefined ? normalizarFonte(estilo['font-family']) : null;
    if (fonte) limpo['font-family'] = fonte;
    const tamanho = estilo['font-size'] !== undefined ? tamanhoExato(estilo['font-size']) : null;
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
    // Sobrescrito (ESPANSO-NOTAS P24): o Google Docs e as páginas colam vertical-align:super; o estilo não é gravado
    // (no Docs ele sobe o texto, mas não o diminui), vira a tag sup. baseline e sub dizem "não é sobrescrito".
    const alinhamentoVertical = String(estilo['vertical-align'] || '').trim().toLowerCase();
    if (alinhamentoVertical !== '') r.sup = alinhamentoVertical === 'super';
    return r;
  }

  // Tags que a lista não tem, mas que separam linhas: o texto de uma não pode colar no da outra.
  const BLOCOS_COMO_QUEBRA = Object.freeze(['div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'section', 'article', 'header', 'footer', 'pre', 'tr', 'dd', 'dt', 'address', 'main', 'aside', 'nav', 'figure', 'figcaption']);
  const ehTitulo = (tag) => /^h[1-6]$/.test(tag);

  const novoElemento = (tag, filhos = [], estilo = {}) => ({ tipo: 'elemento', tag, atributos: {}, estilo, filhos });

  // Recuo da primeira linha de um texto colado (text-indent no Google Docs, no Word e nas páginas): o TextCDSP não
  // grava esse estilo, mas guarda o recuo como tabulação (ESPANSO-NOTAS P19). Um Tab do Docs são 36 pt (0,5 pol.);
  // de 9 pt para cima vale ao menos uma tabulação, até 4. Recuo negativo (deslocado) ou desconhecido: nenhuma.
  function tabulacoesDoRecuo(estilo) {
    const pontos = pontosDaMedida(estilo && estilo['text-indent']);
    if (!(pontos >= 9)) return 0;
    return Math.min(4, Math.max(1, Math.round(pontos / 36)));
  }
  // O Word cola a tabulação como <span style="mso-tab-count:N">&nbsp;&nbsp;... </span>: vira N tabulações.
  function tabulacoesDoWord(estilo) {
    const n = parseInt(String((estilo && estilo['mso-tab-count']) || ''), 10);
    return Number.isInteger(n) && n > 0 ? Math.min(n, 8) : 0;
  }
  const comRecuo = (filhos, estilo) => {
    const n = tabulacoesDoRecuo(estilo);
    return n > 0 ? [{ tipo: 'texto', valor: '\t'.repeat(n), recuo: true }, ...filhos] : filhos;
  };

  // Marco 25: o texto de uma lista de nós (blocos viram espaço), para tabela que vira texto.
  function textoDosNos(nos) {
    let t = '';
    for (const no of nos || []) {
      if (no.tipo === 'texto') t += no.valor;
      else if (no.tipo === 'elemento') {
        const bloco = ['p', 'h2', 'li', 'br', 'div', 'tr', 'ul', 'ol'].includes(no.tag);
        if (bloco && t !== '' && !/\s$/.test(t)) t += ' ';
        t += textoDosNos(no.filhos);
      }
    }
    return t.replace(/[  ]+/g, ' ').trim();
  }

  // Marco 25: as linhas de uma <table> (direto ou dentro de thead/tbody/tfoot), cada uma com as células (td/th).
  function linhasDaTabela(tabela) {
    const linhas = [];
    const percorrer = (nos) => {
      for (const no of nos || []) {
        if (no.tipo !== 'elemento') continue;
        if (no.tag === 'tr') {
          const celulas = (no.filhos || []).filter((c) => c.tipo === 'elemento' && CELULAS.includes(c.tag));
          if (celulas.length > 0) linhas.push(celulas);
        } else if (ESTRUTURA_DE_TABELA.includes(no.tag)) {
          percorrer(no.filhos);
        }
      }
    };
    percorrer(tabela.filhos);
    return linhas;
  }

  // Marco 25: uma tabela como texto: uma linha por <tr>, as células separadas por tabulação.
  function tabelaEmTexto(linhas) {
    const nos = [];
    linhas.forEach((linha, k) => {
      if (k > 0) nos.push(novoElemento('br'));
      nos.push({ tipo: 'texto', valor: linha.map((c) => textoDosNos(c.filhos)).join('\t') });
    });
    return nos;
  }

  function limparNos(nos, removidos, dentroDeLink = false, dentroDeTabela = false) {
    const saida = [];
    // Quebra feita por nós, entre blocos que a lista não tem (o <br> do html original nunca leva essa marca).
    const quebra = () => ({ ...novoElemento('br'), gerado: true });
    const terminaEmBloco = () => {
      const ultimo = saida[saida.length - 1];
      return !ultimo || (ultimo.tipo === 'elemento' && ['br', 'p', 'h2', 'ul', 'ol', 'table'].includes(ultimo.tag));
    };
    for (const no of nos) {
      if (no.tipo === 'texto') {
        saida.push(no.recuo ? { tipo: 'texto', valor: no.valor, recuo: true } : { tipo: 'texto', valor: no.valor });
        continue;
      }
      let tag = no.tag;
      if (REMOVER_COM_CONTEUDO.includes(tag)) {
        removidos.push(`<${tag}> e o conteúdo`);
        continue;
      }
      if (tag === 'strong') tag = 'b';
      else if (tag === 'em') tag = 'i';

      // Marco 24: link. Só com endereço que normalizarEndereco aceita, e nunca um link dentro de outro.
      if (tag === 'a') {
        const filhosDoLink = limparNos(no.filhos, removidos, true);
        const href = dentroDeLink ? null : normalizarEndereco(no.atributos.href);
        if (!href) {
          if (!dentroDeLink) removidos.push(no.atributos.href === undefined ? 'link sem endereço' : 'link com endereço que o TextCDSP não aceita');
          saida.push(...filhosDoLink);
          continue;
        }
        for (const atributo of Object.keys(no.atributos)) if (atributo !== 'href') removidos.push(`atributo ${atributo}`);
        if (filhosDoLink.length > 0) saida.push({ ...novoElemento('a', filhosDoLink), atributos: { href } });
        continue;
      }

      // Marco 25: tabela. Sai sempre table > tr > td/th, com todas as linhas do mesmo tamanho.
      if (tag === 'table') {
        const linhas = linhasDaTabela(no);
        if (linhas.length === 0) continue;
        const colunas = Math.max(...linhas.map((l) => l.length));
        if (dentroDeTabela || dentroDeLink) {
          removidos.push('tabela dentro de tabela (virou texto)');
          if (!terminaEmBloco()) saida.push(quebra());
          saida.push(...tabelaEmTexto(linhas), quebra());
          continue;
        }
        if (linhas.length > LINHAS_MAXIMAS || colunas > COLUNAS_MAXIMAS) {
          removidos.push(`tabela maior que ${LINHAS_MAXIMAS} linhas ou ${COLUNAS_MAXIMAS} colunas (virou parágrafos)`);
          for (const linha of linhas) saida.push(novoElemento('p', tabelaEmTexto([linha])));
          continue;
        }
        for (const atributo of Object.keys(no.atributos)) removidos.push(`atributo ${atributo}`);
        const trs = linhas.map((linha) => {
          const celulas = linha.map((c) => {
            if (c.atributos.colspan !== undefined || c.atributos.rowspan !== undefined) removidos.push('célula mesclada (virou célula simples)');
            for (const atributo of Object.keys(c.atributos)) {
              if (!['style', 'colspan', 'rowspan'].includes(atributo)) removidos.push(`atributo ${atributo}`);
            }
            const conteudo = limparNos(c.filhos, removidos, false, true);
            // As quebras que a limpeza pôs (de um bloco ou tabela de dentro) não valem no fim da célula.
            while (conteudo.length > 0 && conteudo[conteudo.length - 1].tag === 'br' && conteudo[conteudo.length - 1].gerado) conteudo.pop();
            return novoElemento(c.tag, conteudo, limparEstilo(c.estilo || {}, c.tag, removidos));
          });
          while (celulas.length < colunas) celulas.push(novoElemento('td'));
          return novoElemento('tr', celulas);
        });
        saida.push(novoElemento('table', trs));
        continue;
      }
      // thead, tbody e tfoot fora de uma tabela: só o conteúdo.
      if (ESTRUTURA_DE_TABELA.includes(tag)) {
        saida.push(...limparNos(no.filhos, removidos, dentroDeLink, dentroDeTabela));
        continue;
      }

      const filhos = limparNos(no.filhos, removidos, dentroDeLink, dentroDeTabela);
      if (tag !== 'h2' && BLOCOS_COMO_QUEBRA.includes(tag)) {
        removidos.push(`<${no.tag}>`);
        if (!terminaEmBloco()) saida.push(quebra());
        const doBloco = comRecuo(filhos, no.estilo);
        saida.push(...(ehTitulo(tag) ? [novoElemento('b', doBloco)] : doBloco));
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
        if (atributo !== 'style' || (tag !== 'span' && tag !== 'p' && tag !== 'h2')) removidos.push(`atributo ${atributo}`);
      }
      const enfase = enfaseDoEstilo(no.estilo);
      // <b style="font-weight:normal">, <i style="font-style:normal">...: a tag diz uma coisa e o estilo desfaz.
      if (['b', 'i', 'u', 's', 'sup'].includes(tag) && enfase[tag] === false) {
        saida.push(...filhos);
        continue;
      }
      if (tag === 'span') {
        const estilo = limparEstilo(no.estilo, tag, removidos);
        const tabulacoes = tabulacoesDoWord(no.estilo);
        const conteudo = tabulacoes > 0 ? [{ tipo: 'texto', valor: '\t'.repeat(tabulacoes), recuo: true }] : filhos;
        let embrulhados = Object.keys(estilo).length === 0 ? conteudo : [novoElemento('span', conteudo, estilo)];
        for (const marca of ['sup', 's', 'u', 'i', 'b']) {
          if (enfase[marca] === true) embrulhados = [novoElemento(marca, embrulhados)];
        }
        saida.push(...embrulhados);
        continue;
      }
      if (tag === 'p' || tag === 'h2') {
        let conteudo = filhos;
        const estiloDoBloco = { ...no.estilo };
        if (tag === 'h2') {
          // O Docs pode pôr a fonte e a cor no próprio título; a forma canônica as guarda num span interno.
          const propriedadesDoTexto = Object.fromEntries(Object.entries(no.estilo).filter(([k]) => ['color', 'font-family', 'font-size'].includes(k)));
          const texto = limparEstilo(propriedadesDoTexto, 'span', removidos);
          if (Object.keys(texto).length) conteudo = [novoElemento('span', conteudo, texto)];
          for (const marca of ['sup', 's', 'u', 'i', 'b']) if (enfase[marca] === true) conteudo = [novoElemento(marca, conteudo)];
          for (const k of Object.keys(propriedadesDoTexto)) delete estiloDoBloco[k];
        }
        saida.push(novoElemento(tag, conteudo, limparEstilo(estiloDoBloco, tag, removidos)));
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
      let atributo = estilo ? ` style="${escaparAtributo(estilo)}"` : '';
      // Marco 24: o endereço do link (a árvore limpa só tem endereço aceito; o escape vale para qualquer outro).
      if (no.tag === 'a' && no.atributos && typeof no.atributos.href === 'string') atributo = ` href="${escaparAtributo(no.atributos.href)}"${atributo}`;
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

  /** O html (já limpo pela lista) com os nomes de caractere escritos como texto trocados pelo caractere (“, §...). */
  function repararHtml(html) {
    const consertar = (nos) => nos.map((no) => {
      if (no.tipo === 'texto') return { ...no, valor: repararEntidadesLiterais(no.valor) };
      return no.filhos ? { ...no, filhos: consertar(no.filhos) } : no;
    });
    return serializarArvore(consertar(limparArvore(html).arvore));
  }

  /** true se o TEXTO de um html tem o nome de um caractere escrito como texto ("&amp;ldquo;" no html). */
  const htmlTemEntidadeLiteral = (html) => temEntidadeLiteral(htmlParaTexto(html));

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
    // "a, b, c ou d"
    const ou = (lista) => (lista.length > 1 ? `${lista.slice(0, -1).join(', ')} ou ${lista[lista.length - 1]}` : lista.join(''));
    const listaFontes = ou(FONTES);
    const listaTamanhos = ou(TAMANHOS_PT.map(String));
    const dentroDeLink = (nos) => (nos || []).some((n) => n.tipo === 'elemento' && (n.tag === 'a' || dentroDeLink(n.filhos)));

    // Marco 25: as tags de tabela só valem no lugar certo (tr numa table, td/th num tr), sem tabela dentro de tabela.
    function conferirTabela(no, pais) {
      const pai = pais[pais.length - 1] || '';
      const dentroDeTabela = pais.includes('table');
      if (no.tag === 'table') {
        if (dentroDeTabela) relatar('tag', 'tabela:dentro', 'uma tabela dentro de outra tabela');
        const linhas = linhasDaTabela(no);
        const colunas = linhas.length > 0 ? Math.max(...linhas.map((l) => l.length)) : 0;
        if (linhas.length > LINHAS_MAXIMAS || colunas > COLUNAS_MAXIMAS) {
          relatar('tag', 'tabela:grande', `uma tabela com mais de ${LINHAS_MAXIMAS} linhas ou ${COLUNAS_MAXIMAS} colunas`);
        }
      } else if (no.tag === 'tr' && !(pai === 'table' || (ESTRUTURA_DE_TABELA.includes(pai) && dentroDeTabela))) {
        relatar('tag', 'tabela:tr', 'uma linha de tabela fora de uma tabela (<tr>)');
      } else if (CELULAS.includes(no.tag) && pai !== 'tr') {
        relatar('tag', 'tabela:celula', `uma célula de tabela fora de uma linha (<${no.tag}>)`);
      } else if (ESTRUTURA_DE_TABELA.includes(no.tag) && pai !== 'table') {
        relatar('tag', `tabela:${no.tag}`, `uma parte de tabela fora de uma tabela (<${no.tag}>)`);
      }
      if (CELULAS.includes(no.tag)) {
        if (no.atributos.colspan !== undefined || no.atributos.rowspan !== undefined) {
          relatar('atributo', 'tabela:mesclada', 'uma célula mesclada (colspan ou rowspan). O TextCDSP só aceita tabela sem células mescladas');
        }
        for (const [nome, valor] of Object.entries(no.estilo)) {
          if (!PROPRIEDADES_CELULA.includes(nome)) relatar('estilo', `estilo:${no.tag}:${nome}`, `um estilo de célula que o TextCDSP não usa ("${nome}"). Só valem fundo e bordas`);
          else if (nome === 'background-color') {
            if (!/^#[0-9a-fA-F]{6}$/.test(valor)) relatar('estilo', `valor:background-color:${valor}`, 'um fundo de célula inválido. Use uma cor #rrggbb');
          } else if (normalizarLadoDaBorda(valor) !== valor) relatar('estilo', `valor:${nome}:${valor}`, `uma borda inválida ("${valor}")`);
        }
      }
    }

    function percorrer(nos, pais = []) {
      for (const no of nos) {
        if (no.tipo !== 'elemento') continue;
        // Texto para quem usa (o validador o põe depois de "tem uma formatação que o TextCDSP não aceita: "). O código
        // (<tag>, nome do estilo) vai entre parênteses no fim, para quem mantém os snippets achar o trecho.
        if (!TAGS_PERMITIDAS.includes(no.tag) && !ESTRUTURA_DE_TABELA.includes(no.tag)) {
          relatar('tag', `tag:${no.tag}`, `um elemento que não é texto formatado, como imagem ou título (<${no.tag}>). Só valem negrito, itálico, sublinhado, tachado, sobrescrito, cor, grifo, fonte, tamanho, listas, alinhamento, recuo, fundo e bordas do parágrafo, links e tabelas`);
          if (REMOVER_COM_CONTEUDO.includes(no.tag)) continue;
        }
        conferirTabela(no, pais);
        // Marco 24: o link precisa de um endereço completo http:// ou https://, sem variável.
        if (no.tag === 'a') {
          const href = no.atributos.href;
          if (href === undefined) {
            relatar('atributo', 'link:sem-endereco', 'um link sem endereço (<a> sem href)');
          } else if (!normalizarEndereco(href)) {
            relatar('atributo', `link:${href}`, `um link com um endereço que o TextCDSP não aceita ("${String(href).slice(0, 80)}"). Use um endereço completo, começando por https://, sem campos`);
          }
          if (dentroDeLink(no.filhos)) relatar('tag', 'link:dentro-de-link', 'um link dentro de outro link');
        }
        for (const atributo of Object.keys(no.atributos)) {
          if (atributo === 'style' && (no.tag === 'span' || no.tag === 'p' || no.tag === 'h2' || CELULAS.includes(no.tag))) continue;
          if (atributo === 'href' && no.tag === 'a') continue;
          if ((atributo === 'colspan' || atributo === 'rowspan') && CELULAS.includes(no.tag)) continue; // já acusado acima
          relatar('atributo', `atributo:${no.tag}:${atributo}`, `uma marcação que o TextCDSP não usa ("${atributo}" em <${no.tag}>)`);
        }
        if (no.tag === 'span' || no.tag === 'p' || no.tag === 'h2') {
          const permitidas = propriedadesDe(no.tag);
          for (const [nome, valor] of Object.entries(no.estilo)) {
            if (!permitidas.includes(nome)) {
              relatar('estilo', `estilo:${no.tag}:${nome}`, `um estilo que o TextCDSP não usa ("${nome}"). Só valem cor, grifo, fonte, tamanho, alinhamento, recuo, fundo do parágrafo e bordas do parágrafo`);
            } else if (nome === 'text-align' && !ALINHAMENTOS.includes(valor)) {
              relatar('estilo', `valor:${nome}:${valor}`, `um alinhamento que o TextCDSP não usa ("${valor}"). Use à esquerda, centralizado, à direita ou justificado`);
            } else if (METRICAS_PARAGRAFO.includes(nome) && metricaExata(nome, valor) !== valor) {
              relatar('estilo', `valor:${nome}:${valor}`, `uma medida de parágrafo inválida ("${nome}: ${valor}")`);
            } else if ((nome === 'color' || nome === 'background-color') && !/^#[0-9a-fA-F]{6}$/.test(valor)) {
              const qual = nome === 'color' ? 'cor de texto' : no.tag === 'p' ? 'cor de fundo do parágrafo' : 'cor de grifo';
              relatar('estilo', `valor:${no.tag}:${nome}:${valor}`, `uma ${qual} que o TextCDSP não usa ("${valor}"). Escolha uma das cores da paleta`);
            } else if (LADOS_DA_BORDA.includes(nome) && normalizarLadoDaBorda(valor) !== valor) {
              relatar('estilo', `valor:${nome}:${valor}`, `uma borda de parágrafo que o TextCDSP não usa ("${valor}"). Use linha fina de uma cor (1px solid #rrggbb)`);
            } else if (nome === 'font-family' && !FONTES.some((f) => f.toLowerCase() === semAspas(valor).toLowerCase())) {
              relatar('estilo', `valor:${nome}:${valor}`, `a fonte ${semAspas(valor)}. Use ${listaFontes}`);
            } else if (nome === 'font-size' && (tamanhoExato(valor) === null || `${tamanhoExato(valor)}pt` !== valor)) {
              relatar('estilo', `valor:${nome}:${valor}`, `o tamanho de letra ${valor}. Use um tamanho positivo em pt`);
            }
          }
        }
        percorrer(no.filhos, [...pais, no.tag]);
      }
    }
    try {
      percorrer(analisarHtml(html));
    } catch {
      relatar('tag', 'invalido', 'uma formatação que não pôde ser lida. Use o botão Limpar e formate de novo');
    }
    return problemas;
  }

  return {
    FONTES,
    TAMANHOS_PT,
    TAGS_PERMITIDAS,
    PROPRIEDADES_PERMITIDAS,
    PROPRIEDADES_PARAGRAFO,
    METRICAS_PARAGRAFO,
    metricaExata,
    tamanhoExato,
    LADOS_DA_BORDA,
    ALINHAMENTOS,
    TAMANHO_MAXIMO_ENDERECO,
    LINHAS_MAXIMAS,
    COLUNAS_MAXIMAS,
    CELULAS,
    normalizarBorda,
    normalizarLadoDaBorda,
    bordasDoParagrafo,
    fundoDoParagrafo,
    normalizarEndereco,
    linkEmTexto,
    analisarHtml,
    limparHtml,
    limparArvore,
    cortarArvore,
    conferirHtml,
    serializarArvore,
    htmlParaTexto,
    decodificarEntidades,
    repararEntidadesLiterais,
    temEntidadeLiteral,
    repararHtml,
    htmlTemEntidadeLiteral,
    normalizarCor,
    normalizarAlinhamento,
    normalizarRecuo,
    nivelDoRecuo,
    RECUO_PT,
    NIVEIS_DE_RECUO,
    normalizarFonte,
    normalizarTamanho,
  };
});
