'use strict';

// Editor de texto formatado (Marco 16), sem framework. Usado no formulário de atalhos pessoais; o Marco 17 o reutiliza.
//
// Como funciona:
//   - a verdade é o MODELO de src/shared/editorModelo.js (blocos com trechos formatados). A área editável é só o desenho dele;
//   - a digitação comum fica por conta do navegador; depois de cada digitação o modelo é relido do DOM;
//   - tudo o mais (negrito, cor, listas, Enter, colar, copiar, desfazer) é uma operação do modelo, e a área é redesenhada;
//   - a formatação é aplicada por elemento.style (CSSOM) e por elementos b, i, u, s e span, nunca pelo comando obsoleto
//     de edição do navegador, que grava atributos style que a Content-Security-Policy da janela bloqueia;
//   - nada entra na página como html: o texto colado passa por limparHtml (o analisador de formatacao.js) e a área é
//     montada elemento por elemento. A única saída é obterHtml(), que passa por limparHtml.

(function () {
  const { el } = window.CDSPComum;
  const F = window.CDSPFormatacao;
  const M = window.CDSPEditorModelo;

  const CORES_DO_TEXTO = Object.freeze([
    ['Preto', '#000000'], ['Cinza', '#595959'], ['Vermelho', '#c00000'], ['Laranja', '#e36c09'],
    ['Verde', '#00803c'], ['Azul', '#0070c0'], ['Roxo', '#7030a0'], ['Marrom', '#7f3f00'],
  ]);
  const CORES_DE_GRIFO = Object.freeze([
    ['Amarelo', '#ffff00'], ['Verde-claro', '#92d050'], ['Azul-claro', '#00ffff'],
    ['Rosa', '#ff99cc'], ['Laranja', '#ffc000'], ['Cinza', '#d9d9d9'],
  ]);
  // Fundo do parágrafo (ESPANSO-NOTAS P23): cores claras, para o texto continuar legível sobre a faixa.
  const CORES_DE_FUNDO = Object.freeze([
    ['Cinza-claro', '#f2f2f2'], ['Cinza', '#d9d9d9'], ['Amarelo-claro', '#fff2cc'], ['Azul-claro', '#deeaf6'],
    ['Verde-claro', '#e2efd9'], ['Laranja-claro', '#fbe4d5'],
  ]);
  const FORMAS_DE_BORDA = Object.freeze([
    ['linhas', 'Linhas acima e abaixo'], ['caixa', 'Caixa (os quatro lados)'], ['nenhuma', 'Sem borda'],
  ]);

  // Um caractere que não existe em texto nenhum, posto no fim do trecho copiado para contar a posição do cursor.
  const SENTINELA = '\u0001';
  const LIMITE_DO_HISTORICO = 100;
  const INTERVALO_DE_DIGITACAO_MS = 1000;
  const copiar = (modelo) => JSON.parse(JSON.stringify(modelo));

  // ---------------------------------------------------------------------------
  // DOM <-> árvore (nós de formatacao.js)
  // ---------------------------------------------------------------------------

  // Monta o elemento de um nó da árvore do modelo (só tags e estilos da lista permitida). O estilo vai pelo CSSOM.
  function construir(no) {
    if (no.tipo === 'texto') return document.createTextNode(no.valor);
    // Marco 24: na área, o link é um span (azul, sublinhado) com o endereço em data-href: nada nele navega.
    if (no.tag === 'a') {
      const link = document.createElement('span');
      link.className = 'editor-link';
      const endereco = F.normalizarEndereco(no.atributos && no.atributos.href);
      if (endereco) {
        link.setAttribute('data-href', endereco);
        link.title = endereco;
      }
      for (const filho of no.filhos || []) link.append(construir(filho));
      return link;
    }
    const e = document.createElement(no.tag);
    for (const [nome, valor] of Object.entries(no.atributos || {})) e.setAttribute(nome, valor);
    for (const [nome, valor] of Object.entries(no.estilo || {})) e.style.setProperty(nome, valor);
    for (const filho of no.filhos || []) e.append(construir(filho));
    return e;
  }

  // O DOM vira a árvore de formatacao.js (que depois passa por limparHtml): só tag, estilo e texto.
  function arvoreDoDom(pai) {
    const nos = [];
    for (const filho of Array.from(pai.childNodes)) {
      if (filho.nodeType === 3) {
        nos.push({ tipo: 'texto', valor: filho.data });
      } else if (filho.nodeType === 1 && (filho.tagName === 'TD' || filho.tagName === 'TH')) {
        // Marco 25: a borda da célula vem de data-borda (o navegador desmembra "border" em várias propriedades).
        const borda = filho.getAttribute('data-borda');
        let extras = {};
        try { extras = JSON.parse(filho.getAttribute('data-estilo-celula') || '{}'); } catch { /* a limpeza abaixo valida o conteúdo */ }
        nos.push({ tipo: 'elemento', tag: filho.tagName.toLowerCase(), atributos: {}, estilo: { ...(borda ? { border: `1px solid ${borda}` } : {}), ...extras }, filhos: arvoreDoDom(filho) });
      } else if (filho.nodeType === 1) {
        const estilo = {};
        // P23: as bordas do parágrafo vêm de data-bordas ("cima:#000000 baixo:#000000"), como a da célula.
        const bordas = ['P', 'H2'].includes(filho.tagName) ? filho.getAttribute('data-bordas') : null;
        if (bordas) {
          for (const parte of bordas.split(/\s+/)) {
            const [lado, cor] = parte.split(':');
            const par = M.LADOS.find(([nome]) => nome === lado);
            if (par && cor) estilo[par[1]] = `1px solid ${cor}`;
          }
        }
        const exatas = filho.getAttribute('data-bordas-exatas');
        if (exatas) { try { Object.assign(estilo, JSON.parse(exatas)); } catch { /* os estilos serão validados */ } }
        for (let k = 0; k < filho.style.length; k += 1) {
          const nome = filho.style[k];
          const valor = filho.style.getPropertyValue(nome);
          if (/^border/.test(nome)) continue; // as bordas já vieram de data-bordas
          // O navegador devolve a fonte entre aspas duplas ("Times New Roman"): fica só o nome da lista.
          if (nome === 'font-family') {
            const fonte = F.normalizarFonte(valor);
            if (fonte) estilo[nome] = fonte;
          } else {
            estilo[nome] = valor;
          }
        }
        // Marco 24: o span de link (data-href) volta a ser um <a>; limparHtml confere o endereço de novo.
        const endereco = filho.tagName === 'SPAN' ? filho.getAttribute('data-href') : null;
        if (endereco) {
          nos.push({ tipo: 'elemento', tag: 'a', atributos: { href: endereco }, estilo: {}, filhos: [{ tipo: 'elemento', tag: 'span', atributos: {}, estilo, filhos: arvoreDoDom(filho) }] });
        } else {
          nos.push({ tipo: 'elemento', tag: filho.tagName.toLowerCase(), atributos: {}, estilo, filhos: arvoreDoDom(filho) });
        }
      }
    }
    return nos;
  }

  const modeloDoDom = (pai) => M.htmlParaModelo(F.serializarArvore(arvoreDoDom(pai)));

  // ---------------------------------------------------------------------------
  // Editor
  // ---------------------------------------------------------------------------

  /**
   * @param {HTMLElement} conteiner  onde a barra e a área são postas
   * @param {{id?: string, rotulo?: string, descricao?: string}} [opcoes]  id da área, nome para leitores de tela e o id do
   *   elemento que traz a dica do campo (aria-describedby)
   */
  function criarEditor(conteiner, { id = 'editor-texto', rotulo = 'Texto', descricao = '' } = {}) {
    let modelo = M.textoParaModelo('');
    let selecaoSalva = { ini: 0, fim: 0 };
    let pendente = null; // formato escolhido com o cursor sem seleção: vale para o próximo caractere digitado
    let compondo = false;
    let historico = [];
    let indice = -1;
    const ouvintes = [];

    // -------------------------------------------------------------------------
    // Barra de botões e área
    // -------------------------------------------------------------------------

    const area = el('div', {
      id,
      classe: 'editor-area',
      contenteditable: 'true',
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-label': rotulo,
      'aria-describedby': descricao || false,
      spellcheck: 'true',
    });

    const botoes = {};
    function criarBotao(chave, texto, titulo, classe, aoClicar) {
      const b = el('button', { type: 'button', classe: `editor-botao ${classe || ''}`.trim(), title: titulo, 'aria-label': titulo, aoClicar }, texto);
      // O botão não rouba o foco nem a seleção da área.
      b.addEventListener('mousedown', (e) => e.preventDefault());
      botoes[chave] = b;
      return b;
    }

    const paletas = [];
    function criarPaleta(chave, texto, titulo, cores, rotuloLimpar, aoEscolher) {
      const indicador = el('span', { classe: 'editor-indicador', 'aria-hidden': 'true' });
      const botao = criarBotao(chave, [texto, indicador], titulo, 'editor-botao-paleta', () => alternarPaleta(paleta));
      botao.setAttribute('aria-haspopup', 'true');
      botao.setAttribute('aria-expanded', 'false');
      const caixa = el('div', { classe: 'editor-paleta', role: 'group', 'aria-label': titulo, hidden: true });
      for (const [nome, valor] of cores) {
        const amostra = el('button', { type: 'button', classe: 'editor-amostra', title: nome, 'aria-label': nome, aoClicar: () => { fecharPaletas(); aoEscolher(valor); } });
        amostra.style.setProperty('background-color', valor);
        amostra.addEventListener('mousedown', (e) => e.preventDefault());
        caixa.append(amostra);
      }
      const limpar = el('button', { type: 'button', classe: 'editor-limpar-cor', aoClicar: () => { fecharPaletas(); aoEscolher(null); } }, rotuloLimpar);
      limpar.addEventListener('mousedown', (e) => e.preventDefault());
      caixa.append(limpar);
      const grupo = el('div', { classe: 'editor-grupo' }, botao, caixa);
      const paleta = { chave, grupo, botao, caixa, indicador };
      paletas.push(paleta);
      return grupo;
    }
    const paletaDe = (chave) => paletas.find((p) => p.chave === chave);

    // P23: as bordas do parágrafo. A caixa tem a cor da linha (a escolhida fica marcada) e as formas; escolher a cor
    // num parágrafo que já tem borda troca a cor dela; escolher a forma aplica a forma com a cor marcada.
    let corDaBorda = '#000000';
    const amostrasDaBorda = [];
    const botoesDeForma = {};
    function criarBordas() {
      const indicador = el('span', { classe: 'editor-indicador editor-indicador-borda automatico', 'aria-hidden': 'true' });
      const botao = criarBotao('bordas', ['Bordas', indicador], 'Bordas do parágrafo', 'editor-botao-paleta', () => alternarPaleta(paleta));
      botao.setAttribute('aria-haspopup', 'true');
      botao.setAttribute('aria-expanded', 'false');
      const caixa = el('div', { classe: 'editor-paleta editor-paleta-bordas', role: 'group', 'aria-label': 'Bordas do parágrafo', hidden: true },
        el('span', { classe: 'editor-paleta-rotulo', texto: 'Cor da linha' }));
      for (const [nome, valor] of CORES_DO_TEXTO) {
        const amostra = el('button', { type: 'button', classe: 'editor-amostra', title: nome, 'aria-label': `Linha ${nome.toLowerCase()}`, 'aria-pressed': valor === corDaBorda ? 'true' : 'false', aoClicar: () => escolherCorDaBorda(valor) });
        amostra.style.setProperty('background-color', valor);
        amostra.addEventListener('mousedown', (e) => e.preventDefault());
        amostra.dataset.cor = valor;
        amostrasDaBorda.push(amostra);
        caixa.append(amostra);
      }
      for (const [forma, rotulo] of FORMAS_DE_BORDA) {
        const b = el('button', { type: 'button', classe: 'editor-limpar-cor editor-forma-borda', 'aria-pressed': 'false', aoClicar: () => { fecharPaletas(); aplicarBordas(forma); } }, rotulo);
        b.addEventListener('mousedown', (e) => e.preventDefault());
        botoesDeForma[forma] = b;
        caixa.append(b);
      }
      const grupo = el('div', { classe: 'editor-grupo' }, botao, caixa);
      const paleta = { chave: 'bordas', grupo, botao, caixa, indicador };
      paletas.push(paleta);
      return grupo;
    }
    function marcarCorDaBorda(cor) {
      corDaBorda = cor;
      for (const a of amostrasDaBorda) a.setAttribute('aria-pressed', a.dataset.cor === cor ? 'true' : 'false');
    }
    function fecharPaletas() {
      for (const p of paletas) {
        p.caixa.hidden = true;
        p.botao.setAttribute('aria-expanded', 'false');
      }
    }
    function alternarPaleta(paleta) {
      const abrir = paleta.caixa.hidden;
      fecharPaletas();
      paleta.caixa.hidden = !abrir;
      paleta.botao.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    }

    function criarSelecao(chave, titulo, vazio, opcoes, aoEscolher) {
      const s = el('select', { classe: 'editor-selecao', title: titulo, 'aria-label': titulo },
        el('option', { value: '', texto: vazio }),
        opcoes.map((o) => el('option', { value: String(o), texto: String(o) })));
      s.addEventListener('change', () => aoEscolher(s.value));
      botoes[chave] = s;
      return s;
    }

    const barra = el('div', { classe: 'editor-barra', role: 'toolbar', 'aria-label': 'Formatação do texto' },
      criarSelecao('estiloParagrafo', 'Estilo do parágrafo', 'Texto normal', ['Título 2'], (valor) => {
        const { ini, fim } = comecarOperacao();
        aplicar(M.mudarTitulo(modelo, ini, fim, valor === 'Título 2' ? 2 : 0), ini, fim);
      }),
      criarBotao('b', 'N', 'Negrito (Ctrl+B)', 'editor-negrito', () => alternar('b')),
      criarBotao('i', 'I', 'Itálico (Ctrl+I)', 'editor-italico', () => alternar('i')),
      criarBotao('u', 'S', 'Sublinhado (Ctrl+U)', 'editor-sublinhado', () => alternar('u')),
      criarBotao('sup', 'x²', 'Sobrescrito (Ctrl+.)', 'editor-sobrescrito', () => alternar('sup')),
      criarPaleta('cor', 'A', 'Cor do texto', CORES_DO_TEXTO, 'Automática', (valor) => mudarFormato({ cor: valor })),
      criarPaleta('fundo', 'Grifo', 'Grifo (cor de fundo do texto)', CORES_DE_GRIFO, 'Sem grifo', (valor) => mudarFormato({ fundo: valor })),
      criarPaleta('fundoParagrafo', 'Fundo', 'Fundo do parágrafo (faixa da largura toda)', CORES_DE_FUNDO, 'Sem fundo', (valor) => mudarFundoDoParagrafo(valor)),
      criarBordas(),
      criarSelecao('fonte', 'Fonte', 'Fonte', F.FONTES, (valor) => mudarFormato({ fonte: valor || null })),
      criarSelecao('tamanho', 'Tamanho da letra (pt)', 'Tamanho', F.TAMANHOS_PT, (valor) => mudarFormato({ tamanho: valor ? Number(valor) : null })),
      criarBotao('ol', '1.', 'Lista numerada', '', () => lista('ol')),
      criarBotao('ul', '•', 'Lista com marcadores', '', () => lista('ul')),
      criarBotao('recuoMenos', '⇤', 'Diminuir recuo (Ctrl+[)', 'editor-botao-recuo', () => recuar(-1)),
      criarBotao('recuoMais', '⇥', 'Aumentar recuo (Ctrl+])', 'editor-botao-recuo', () => recuar(1)),
      criarBotao('link', 'Link', 'Link (Ctrl+K): o texto marcado vira um link', 'editor-botao-link', abrirLink),
      criarBotao('tabela', 'Tabela', 'Inserir uma tabela', 'editor-botao-tabela', abrirTabela),
      criarBotao('limpar', 'Limpar', 'Limpar formatação', '', limparFormatacao));

    conteiner.classList.add('editor');
    // Aviso do editor (leitores de tela leem): hoje só diz que uma colagem teve de ser feita sem formatação.
    const aviso = el('p', { classe: 'editor-aviso', role: 'status', 'aria-live': 'polite', hidden: true });
    function avisar(mensagem) {
      aviso.textContent = mensagem || '';
      aviso.hidden = !mensagem;
    }

    // Marco 24: a caixa do link, na própria janela (nunca prompt()). Aplica, troca ou remove o link do trecho guardado
    // em `faixaDoLink` (a seleção de quando o botão foi clicado; com o cursor parado num link, o link inteiro).
    const campoLink = el('input', { type: 'url', classe: 'editor-link-endereco', spellcheck: 'false', autocomplete: 'off', placeholder: 'https://', 'aria-label': 'Endereço do link' });
    const erroLink = el('span', { classe: 'editor-link-erro', role: 'alert' });
    const botaoRemoverLink = el('button', { type: 'button', aoClicar: () => removerLink() }, 'Remover link');
    const caixaLink = el('div', { classe: 'editor-link-caixa', role: 'group', 'aria-label': 'Link', hidden: true },
      el('label', { classe: 'editor-link-rotulo', texto: 'Endereço do link' }), campoLink,
      el('button', { type: 'button', classe: 'principal', aoClicar: () => aplicarLink() }, 'Aplicar'),
      botaoRemoverLink,
      el('button', { type: 'button', aoClicar: () => fecharLink() }, 'Cancelar'),
      erroLink);
    let faixaDoLink = null;

    // Marco 25: a caixa de inserir tabela (linhas × colunas) e a barra de tabela, que aparece com o cursor numa célula.
    const campoLinhas = el('input', { type: 'number', classe: 'editor-tabela-numero', min: '1', max: String(F.LINHAS_MAXIMAS), value: '2', 'aria-label': 'Linhas' });
    const campoColunas = el('input', { type: 'number', classe: 'editor-tabela-numero', min: '1', max: String(F.COLUNAS_MAXIMAS), value: '2', 'aria-label': 'Colunas' });
    const caixaTabela = el('div', { classe: 'editor-link-caixa editor-tabela-caixa', role: 'group', 'aria-label': 'Inserir tabela', hidden: true },
      el('label', { classe: 'editor-link-rotulo', texto: 'Linhas' }), campoLinhas,
      el('label', { classe: 'editor-link-rotulo', texto: 'Colunas' }), campoColunas,
      el('button', { type: 'button', classe: 'principal', aoClicar: () => inserirTabela() }, 'Inserir'),
      el('button', { type: 'button', aoClicar: () => fecharTabela() }, 'Cancelar'),
      el('span', { classe: 'editor-link-erro', texto: `Até ${F.LINHAS_MAXIMAS} linhas e ${F.COLUNAS_MAXIMAS} colunas.` }));
    let posicaoDaTabela = null;
    const botaoTabela = (texto, titulo, acao) => {
      const b = el('button', { type: 'button', title: titulo, 'aria-label': titulo, aoClicar: () => mexerNaTabela(acao) }, texto);
      b.addEventListener('mousedown', (e) => e.preventDefault()); // não tira o cursor da célula
      return b;
    };
    const barraTabela = el('div', { classe: 'editor-tabela-barra', role: 'toolbar', 'aria-label': 'Tabela', hidden: true },
      el('span', { classe: 'editor-link-rotulo', texto: 'Tabela:' }),
      botaoTabela('+ Linha', 'Linha nova abaixo', (m, p) => M.adicionarLinha(m, p)),
      botaoTabela('− Linha', 'Tirar esta linha', (m, p) => M.removerLinha(m, p)),
      botaoTabela('+ Coluna', 'Coluna nova à direita', (m, p) => M.adicionarColuna(m, p)),
      botaoTabela('− Coluna', 'Tirar esta coluna', (m, p) => M.removerColuna(m, p)),
      botaoTabela('Apagar tabela', 'Apagar a tabela inteira', (m, p) => M.apagarTabela(m, p)));

    conteiner.append(barra, caixaLink, caixaTabela, barraTabela, area, aviso);

    // -------------------------------------------------------------------------
    // Desenho e leitura
    // -------------------------------------------------------------------------

    // Todo bloco vazio, ou que termina em quebra de linha, leva um <br> a mais (data-ph): é ele que dá altura à linha.
    function desenhar() {
      area.replaceChildren(...M.modeloParaArvore(modelo, { editor: true }).map(construir));
      modelo.forEach((bloco, k) => {
        const texto = bloco.runs.map((r) => r.t).join('');
        if (texto !== '' && !texto.endsWith('\n')) return;
        const bloco_el = area.querySelector(`[data-b="${k}"]`);
        if (!bloco_el) return;
        const marcador = document.createElement('br');
        marcador.setAttribute('data-ph', '1');
        const sublista = Array.from(bloco_el.children).find((c) => c.tagName === 'UL' || c.tagName === 'OL');
        bloco_el.insertBefore(marcador, sublista || null);
      });
    }

    const lerModelo = () => modeloDoDom(area);

    // Depois de uma edição do navegador, a área só tem blocos (p, ul, ol) de primeiro nível?
    function estruturaIntegra() {
      return Array.from(area.childNodes).every((n) => n.nodeType === 1 && ['P', 'H2', 'UL', 'OL', 'TABLE'].includes(n.tagName)) && area.childNodes.length > 0;
    }

    // ---- posições (ver editorModelo.js): do ponto do DOM para o número, e de volta ----

    function posicaoDoPonto(no, deslocamento) {
      // Marco 25: com o ponto dentro de um bloco desenhado (p, li ou célula, com data-b), conta só dentro dele e soma
      // ao começo do bloco. (Copiar do começo da área até o ponto cortaria uma linha de tabela ao meio, e a limpeza
      // completaria a linha com células vazias: cada uma contaria uma posição a mais.)
      const elemento = no && (no.nodeType === 1 ? no : no.parentElement);
      const bloco = elemento && elemento.closest ? elemento.closest('[data-b]') : null;
      if (bloco && area.contains(bloco)) {
        const faixa = document.createRange();
        faixa.setStart(bloco, 0);
        faixa.setEnd(no, deslocamento);
        const copia = document.createElement('div');
        copia.append(faixa.cloneContents());
        for (const sub of Array.from(copia.querySelectorAll('ul, ol'))) sub.remove();
        let alvo = copia;
        while (alvo.lastChild && alvo.lastChild.nodeType === 1 && alvo.lastChild.tagName !== 'BR') alvo = alvo.lastChild;
        if (alvo.lastChild && alvo.lastChild.nodeType === 1 && alvo.lastChild.tagName === 'BR' && alvo.lastChild.hasAttribute('data-ph')) alvo.lastChild.remove();
        alvo.append(document.createTextNode(SENTINELA));
        const dentro = M.modeloParaTexto(modeloDoDom(copia)).indexOf(SENTINELA);
        const atual = lerModelo();
        const k = Math.min(Number(bloco.getAttribute('data-b')) || 0, atual.length - 1);
        return M.posicaoDe(atual, k, Math.max(0, Math.min(dentro, M.comprimento(atual[k]))));
      }
      const faixa = document.createRange();
      faixa.setStart(area, 0);
      faixa.setEnd(no, deslocamento);
      const copia = document.createElement('div');
      copia.append(faixa.cloneContents());
      let alvo = copia;
      while (alvo.lastChild && alvo.lastChild.nodeType === 1 && alvo.lastChild.tagName !== 'BR') alvo = alvo.lastChild;
      // O <br> marcador (data-ph) no fim do trecho não é uma quebra: tira, para o cursor depois dele contar certo.
      if (alvo.lastChild && alvo.lastChild.nodeType === 1 && alvo.lastChild.tagName === 'BR' && alvo.lastChild.hasAttribute('data-ph')) alvo.lastChild.remove();
      alvo.append(document.createTextNode(SENTINELA));
      return M.total(modeloDoDom(copia)) - 1;
    }

    function lerSelecao() {
      const s = document.getSelection();
      if (!s || s.rangeCount === 0 || !area.contains(s.anchorNode) || !area.contains(s.focusNode)) return null;
      const a = posicaoDoPonto(s.anchorNode, s.anchorOffset);
      const z = posicaoDoPonto(s.focusNode, s.focusOffset);
      return { ini: Math.min(a, z), fim: Math.max(a, z) };
    }

    function pontoDaPosicao(pos) {
      const { i, d } = M.localizar(modelo, pos);
      const bloco = area.querySelector(`[data-b="${i}"]`);
      if (!bloco) return { no: area, d: area.childNodes.length };
      let restante = d;
      function procurar(pai) {
        const filhos = Array.from(pai.childNodes);
        for (let k = 0; k < filhos.length; k += 1) {
          const filho = filhos[k];
          if (filho.nodeType === 3) {
            if (restante <= filho.data.length) return { no: filho, d: restante };
            restante -= filho.data.length;
          } else if (filho.nodeType === 1 && filho.tagName !== 'UL' && filho.tagName !== 'OL') {
            if (pai === bloco && ['TD', 'TH'].includes(bloco.tagName) && k > 0 && ['P', 'H2'].includes(filho.tagName)) {
              if (restante === 0) return { no: pai, d: k };
              restante -= 1;
            }
            if (filho.tagName === 'BR') {
              if (restante === 0 || filho.hasAttribute('data-ph')) return { no: pai, d: k };
              restante -= 1;
            } else {
              const achado = procurar(filho);
              if (achado) return achado;
            }
          }
        }
        return null;
      }
      return procurar(bloco) || { no: bloco, d: bloco.childNodes.length };
    }

    function definirSelecao(ini, fim) {
      const a = pontoDaPosicao(ini);
      const z = fim === ini ? a : pontoDaPosicao(fim);
      document.getSelection().setBaseAndExtent(a.no, a.d, z.no, z.d);
      selecaoSalva = { ini, fim };
    }

    // -------------------------------------------------------------------------
    // Histórico (desfazer e refazer)
    // -------------------------------------------------------------------------

    function registrar(tipo, selecao) {
      const json = JSON.stringify(modelo);
      const atual = historico[indice];
      if (atual && atual.json === json) {
        atual.selecao = selecao;
        return;
      }
      const agora = Date.now();
      historico.length = indice + 1;
      if (tipo === 'digitar' && atual && atual.tipo === 'digitar' && agora - atual.hora < INTERVALO_DE_DIGITACAO_MS) {
        historico[indice] = { json, tipo, hora: agora, selecao };
      } else {
        historico.push({ json, tipo, hora: agora, selecao });
        indice += 1;
      }
      if (historico.length > LIMITE_DO_HISTORICO) {
        historico.shift();
        indice -= 1;
      }
    }

    function irPara(posicaoNoHistorico) {
      if (posicaoNoHistorico < 0 || posicaoNoHistorico >= historico.length) return;
      indice = posicaoNoHistorico;
      const entrada = historico[indice];
      modelo = JSON.parse(entrada.json);
      pendente = null;
      desenhar();
      area.focus();
      definirSelecao(entrada.selecao.ini, entrada.selecao.fim);
      mudou();
    }

    // -------------------------------------------------------------------------
    // Aplicar uma operação do modelo
    // -------------------------------------------------------------------------

    function mudou() {
      atualizarBarra();
      for (const ouvinte of ouvintes) ouvinte();
    }

    function aplicar(novoModelo, ini, fim, tipo) {
      modelo = M.normalizar(novoModelo);
      pendente = null;
      desenhar();
      area.focus();
      definirSelecao(ini, fim);
      registrar(tipo || 'operacao', { ini, fim });
      mudou();
    }

    // Lê o DOM e a seleção: o ponto de partida de toda operação.
    function comecarOperacao() {
      modelo = lerModelo();
      const sel = lerSelecao() || selecaoSalva;
      const total = M.total(modelo);
      return { ini: Math.min(sel.ini, total), fim: Math.min(sel.fim, total) };
    }

    function formatoBase(ini) {
      return pendente && pendente.pos === ini ? { ...pendente.formato } : M.formatoNoCursor(modelo, ini);
    }

    // Cursor sem seleção: o formato só vale para o que for digitado a seguir.
    function fixarPendente(ini, formato) {
      aplicar(modelo, ini, ini);
      pendente = { pos: ini, formato };
      atualizarBarra();
    }

    function alternar(chave) {
      const { ini, fim } = comecarOperacao();
      if (fim > ini) {
        aplicar(M.alternarFormato(modelo, ini, fim, chave), ini, fim);
        return;
      }
      const formato = formatoBase(ini);
      if (formato[chave]) delete formato[chave];
      else formato[chave] = true;
      fixarPendente(ini, formato);
    }

    // mudanca: { cor | fundo | fonte | tamanho: valor ou null (tirar) }
    function mudarFormato(mudanca) {
      const { ini, fim } = comecarOperacao();
      if (fim > ini) {
        aplicar(M.aplicarFormato(modelo, ini, fim, mudanca), ini, fim);
        return;
      }
      const formato = formatoBase(ini);
      for (const [chave, valor] of Object.entries(mudanca)) {
        if (valor) formato[chave] = valor;
        else delete formato[chave];
      }
      fixarPendente(ini, formato);
    }

    function lista(tag) {
      const { ini, fim } = comecarOperacao();
      aplicar(M.alternarLista(modelo, ini, fim, tag), ini, fim);
    }

    // Aumentar (1) ou diminuir (-1) o recuo do parágrafo inteiro; num item de lista, o nível da sublista.
    function recuar(passo) {
      const { ini, fim } = comecarOperacao();
      aplicar(M.mudarRecuo(modelo, ini, fim, passo), ini, fim);
    }

    // P23: fundo e bordas valem para o parágrafo inteiro (todos os que a seleção toca), mesmo com o cursor parado.
    function mudarFundoDoParagrafo(cor) {
      const { ini, fim } = comecarOperacao();
      aplicar(M.mudarFundo(modelo, ini, fim, cor), ini, fim);
    }

    function aplicarBordas(forma) {
      const { ini, fim } = comecarOperacao();
      aplicar(M.mudarBordas(modelo, ini, fim, forma, corDaBorda), ini, fim);
    }

    function escolherCorDaBorda(cor) {
      marcarCorDaBorda(cor);
      const { forma } = M.paragrafoNaPosicao(modelo, selecaoSalva.ini);
      if (forma === 'linhas' || forma === 'caixa') {
        fecharPaletas();
        aplicarBordas(forma);
      }
    }

    function limparFormatacao() {
      const { ini, fim } = comecarOperacao();
      if (fim === ini) {
        fixarPendente(ini, {});
        return;
      }
      aplicar(M.limparFormatacao(modelo, ini, fim), ini, fim);
    }

    // ---- Marco 24: link ----

    function abrirLink() {
      fecharPaletas();
      const { ini, fim } = comecarOperacao();
      let faixa = { ini, fim };
      const noCursor = M.intervaloDoLink(modelo, ini);
      if (fim === ini) {
        if (!noCursor) {
          avisar('Marque o texto que vai virar link e clique em Link de novo.');
          area.focus();
          return;
        }
        faixa = { ini: noCursor.ini, fim: noCursor.fim };
      }
      avisar('');
      const atual = M.resumirFormato(modelo, faixa.ini, faixa.fim).link;
      faixaDoLink = faixa;
      definirSelecao(faixa.ini, faixa.fim);
      campoLink.value = atual || (noCursor && noCursor.link) || '';
      botaoRemoverLink.hidden = !(atual || (fim === ini && noCursor));
      erroLink.textContent = '';
      caixaLink.hidden = false;
      botoes.link.setAttribute('aria-expanded', 'true');
      campoLink.focus();
      campoLink.select();
    }

    function fecharLink(voltarAoTexto = true) {
      if (caixaLink.hidden) return;
      caixaLink.hidden = true;
      botoes.link.setAttribute('aria-expanded', 'false');
      erroLink.textContent = '';
      const faixa = faixaDoLink;
      faixaDoLink = null;
      if (voltarAoTexto && faixa) {
        area.focus();
        definirSelecao(faixa.ini, faixa.fim);
      }
    }

    function aplicarLink() {
      if (!faixaDoLink) return;
      const endereco = F.normalizarEndereco(campoLink.value);
      if (!endereco) {
        erroLink.textContent = 'Use um endereço completo, começando por https:// (ou http://), sem espaços.';
        campoLink.focus();
        return;
      }
      const { ini, fim } = faixaDoLink;
      fecharLink(false);
      aplicar(M.aplicarFormato(modelo, ini, fim, { link: endereco }), ini, fim);
    }

    function removerLink() {
      if (!faixaDoLink) return;
      const { ini, fim } = faixaDoLink;
      fecharLink(false);
      aplicar(M.aplicarFormato(modelo, ini, fim, { link: null }), ini, fim);
    }

    // ---- Marco 25: tabela ----

    function abrirTabela() {
      fecharPaletas();
      fecharLink(false);
      const { ini } = comecarOperacao();
      posicaoDaTabela = ini;
      caixaTabela.hidden = false;
      botoes.tabela.setAttribute('aria-expanded', 'true');
      campoLinhas.focus();
      campoLinhas.select();
    }

    function fecharTabela(voltarAoTexto = true) {
      if (caixaTabela.hidden) return;
      caixaTabela.hidden = true;
      botoes.tabela.setAttribute('aria-expanded', 'false');
      const pos = posicaoDaTabela;
      posicaoDaTabela = null;
      if (voltarAoTexto && pos !== null) {
        area.focus();
        definirSelecao(pos, pos);
      }
    }

    function inserirTabela() {
      if (posicaoDaTabela === null) return;
      const pos = posicaoDaTabela;
      fecharTabela(false);
      const r = M.inserirTabela(modelo, pos, campoLinhas.value, campoColunas.value);
      aplicar(r.modelo, r.pos, r.pos);
    }

    // Uma operação da barra de tabela, na célula do cursor.
    function mexerNaTabela(acao) {
      const { ini } = comecarOperacao();
      if (!M.infoDaCelula(modelo, ini)) return;
      const r = acao(modelo, ini);
      aplicar(r.modelo, r.pos, r.pos);
    }

    // Tab e Shift+Tab: a próxima e a anterior célula. Tab na última célula cria uma linha nova.
    function irParaCelula(passo) {
      const { ini } = comecarOperacao();
      const info = M.infoDaCelula(modelo, ini);
      if (!info) return false;
      const destino = M.celulaVizinha(modelo, ini, passo);
      if (destino !== null) {
        area.focus();
        definirSelecao(destino, destino);
        atualizarBarra();
        return true;
      }
      if (passo > 0 && info.linhas < F.LINHAS_MAXIMAS) {
        const r = M.adicionarLinha(modelo, ini);
        // A linha nova está vazia: o começo da 1ª célula dela fica `coluna` posições antes da célula do cursor.
        aplicar(r.modelo, r.pos - info.coluna, r.pos - info.coluna);
      }
      return true;
    }

    for (const campo of [campoLinhas, campoColunas]) {
      campo.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          inserirTabela();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          fecharTabela();
        }
      });
    }

    campoLink.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        aplicarLink();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        fecharLink();
      }
    });

    function pressionouEnter() {
      const { ini, fim } = comecarOperacao();
      let base = modelo;
      if (fim > ini) base = M.apagar(base, ini, fim);
      const formato = M.formatoNoCursor(base, ini);
      const r = M.quebrarBloco(base, ini);
      aplicar(r.modelo, r.pos, r.pos);
      // A linha nova começa vazia: o formato de onde o Enter foi dado continua valendo nela.
      const { i } = M.localizar(modelo, r.pos);
      if (M.comprimento(modelo[i]) === 0 && Object.keys(formato).length > 0) {
        pendente = { pos: r.pos, formato };
        atualizarBarra();
      }
    }

    // -------------------------------------------------------------------------
    // Estado da barra
    // -------------------------------------------------------------------------

    function atualizarBarra() {
      const sel = selecaoSalva;
      let f;
      if (pendente && pendente.pos === sel.ini && sel.fim === sel.ini) {
        f = { b: !!pendente.formato.b, i: !!pendente.formato.i, u: !!pendente.formato.u, sup: !!pendente.formato.sup, cor: pendente.formato.cor || '', fundo: pendente.formato.fundo || '', fonte: pendente.formato.fonte || '', tamanho: pendente.formato.tamanho || '' };
      } else {
        f = M.resumirFormato(modelo, sel.ini, sel.fim);
      }
      for (const chave of ['b', 'i', 'u', 'sup']) botoes[chave].setAttribute('aria-pressed', f[chave] ? 'true' : 'false');
      // Marco 24: o botão Link fica marcado com o cursor (ou a seleção inteira) num link.
      const noLink = sel.fim === sel.ini ? Boolean(M.intervaloDoLink(modelo, sel.ini)) : Boolean(f.link);
      botoes.link.setAttribute('aria-pressed', noLink ? 'true' : 'false');
      // Marco 25: a barra de tabela aparece com o cursor numa célula.
      barraTabela.hidden = !M.infoDaCelula(modelo, sel.ini);
      botoes.ul.setAttribute('aria-pressed', 'false');
      botoes.ol.setAttribute('aria-pressed', 'false');
      const { i } = M.localizar(modelo, sel.ini);
      if (modelo[i] && modelo[i].tipo === 'li') botoes[modelo[i].lista === 'ol' ? 'ol' : 'ul'].setAttribute('aria-pressed', 'true');
      for (const [campo, valor] of [[botoes.fonte, f.fonte], [botoes.tamanho, f.tamanho]]) {
        const v = valor ? String(valor) : '';
        if (v && !Array.from(campo.options).some((o) => o.value === v)) campo.add(new Option(v, v));
        campo.value = v;
      }
      botoes.estiloParagrafo.value = M.tituloNaPosicao(modelo, sel.ini) === 2 ? 'Título 2' : '';
      // P23: o fundo e as bordas do parágrafo do cursor.
      const paragrafo = M.paragrafoNaPosicao(modelo, sel.ini);
      if (paragrafo.corDaBorda) marcarCorDaBorda(paragrafo.corDaBorda);
      for (const [forma, b] of Object.entries(botoesDeForma)) b.setAttribute('aria-pressed', paragrafo.forma === forma ? 'true' : 'false');
      for (const [paleta, valor] of [[paletaDe('cor'), f.cor], [paletaDe('fundo'), f.fundo], [paletaDe('fundoParagrafo'), paragrafo.fundo], [paletaDe('bordas'), paragrafo.corDaBorda]]) {
        if (valor) paleta.indicador.style.setProperty('background-color', valor);
        else paleta.indicador.style.removeProperty('background-color');
        paleta.indicador.classList.toggle('automatico', !valor);
      }
    }

    // -------------------------------------------------------------------------
    // Eventos
    // -------------------------------------------------------------------------

    // O navegador mexeu no texto (digitou, apagou): relê o modelo. Se a estrutura saiu do esperado, redesenha.
    function aoDigitar() {
      if (compondo) return;
      const sel = lerSelecao() || selecaoSalva;
      modelo = lerModelo();
      if (!estruturaIntegra()) {
        desenhar();
        const total = M.total(modelo);
        definirSelecao(Math.min(sel.ini, total), Math.min(sel.fim, total));
      } else {
        selecaoSalva = sel;
      }
      pendente = null;
      registrar('digitar', sel);
      mudou();
    }

    area.addEventListener('input', aoDigitar);
    area.addEventListener('compositionstart', () => { compondo = true; });
    area.addEventListener('compositionend', () => { compondo = false; aoDigitar(); });

    // Marco 25: apagar ou digitar por cima de uma seleção que passa por célula, e o Backspace/Delete na borda de uma célula,
    // ficam com o modelo (o navegador juntaria a célula com o vizinho e desmancharia a tabela).
    function protegerTabela(e, tipo) {
      if (!/^delete|^insertText$|^insertReplacementText$/.test(tipo)) return false;
      const sel = lerSelecao();
      if (!sel) return false;
      const atual = lerModelo();
      const a = M.localizar(atual, sel.ini);
      const z = M.localizar(atual, sel.fim);
      if (sel.fim > sel.ini) {
        if (a.i === z.i || !atual.slice(a.i, z.i + 1).some(M.ehCelula)) return false;
        e.preventDefault();
        modelo = atual;
        let novo = M.apagar(modelo, sel.ini, sel.fim);
        let pos = sel.ini;
        if (tipo !== '' && !/^delete/.test(tipo) && typeof e.data === 'string' && e.data !== '') {
          const r = M.inserirTexto(novo, pos, e.data, M.formatoNoCursor(novo, pos));
          novo = r.modelo;
          pos = r.pos;
        }
        aplicar(novo, pos, pos);
        return true;
      }
      if (!/^delete/.test(tipo)) return false;
      const bloco = atual[a.i];
      const paraTras = /Backward$/.test(tipo);
      const naBorda = paraTras ? a.d === 0 : a.d === M.comprimento(bloco);
      const vizinho = atual[a.i + (paraTras ? -1 : 1)];
      if (naBorda && (M.ehCelula(bloco) || M.ehCelula(vizinho))) {
        e.preventDefault();
        return true;
      }
      return false;
    }

    area.addEventListener('beforeinput', (e) => {
      if (compondo || e.isComposing) return;
      const tipo = e.inputType;
      if (protegerTabela(e, tipo)) return;
      if (tipo === 'insertParagraph') {
        e.preventDefault();
        pressionouEnter();
      } else if (tipo === 'historyUndo') {
        e.preventDefault();
        irPara(indice - 1);
      } else if (tipo === 'historyRedo') {
        e.preventDefault();
        irPara(indice + 1);
      } else if (tipo === 'formatBold') {
        e.preventDefault();
        alternar('b');
      } else if (tipo === 'formatItalic') {
        e.preventDefault();
        alternar('i');
      } else if (tipo === 'formatUnderline') {
        e.preventDefault();
        alternar('u');
      } else if (tipo === 'formatStrikeThrough') {
        e.preventDefault();
        alternar('s');
      } else if (tipo === 'formatSuperscript') {
        e.preventDefault();
        alternar('sup');
      } else if (/^format|^insertOrderedList$|^insertUnorderedList$|^insertFromDrop$|^deleteByDrag$|^insertFromYank$|^insertFromPaste$|^insertTranspose$|^insertLink$/.test(tipo)) {
        e.preventDefault(); // nada de formatação do navegador, nem de arrastar texto: só o que o editor sabe fazer
      } else if (tipo === 'insertText' && pendente && typeof e.data === 'string' && e.data !== '') {
        // Formato escolhido com o cursor sem seleção (ex.: Ctrl+B e digitar): o caractere entra já com ele.
        const sel = lerSelecao() || selecaoSalva;
        if (sel.ini === sel.fim && pendente.pos === sel.ini) {
          e.preventDefault();
          modelo = lerModelo();
          const formato = pendente.formato;
          const r = M.inserirTexto(modelo, sel.ini, e.data, formato);
          aplicar(r.modelo, r.pos, r.pos, 'digitar');
        } else {
          pendente = null;
        }
      }
    });

    function colarFragmento(fragmento) {
      const { ini, fim } = comecarOperacao();
      const r = M.inserirFragmento(modelo, ini, fim, fragmento);
      aplicar(r.modelo, r.pos, r.pos);
    }

    area.addEventListener('paste', (e) => {
      e.preventDefault();
      const dados = e.clipboardData;
      if (!dados) return;
      avisar('');
      let texto = '';
      try {
        const html = dados.getData('text/html');
        texto = dados.getData('text/plain');
        let fragmento = null;
        if (html) {
          // Do Google Docs, tira o que ele põe em todo texto (preto, Arial, 11 pt): só o que a pessoa escolheu fica.
          const m = M.htmlParaModelo(html, { padroesDoGoogleDocs: /docs-internal-guid/.test(html) });
          if (!m.every((b) => M.blocoEmBranco(b) && b.tipo !== 'li')) fragmento = m;
        }
        if (!fragmento && texto) fragmento = M.textoParaModelo(texto);
        if (fragmento) colarFragmento(fragmento);
      } catch (erro) {
        // Nada de erro solto na janela: o texto entra sem formatação e o aviso traz o detalhe técnico para ser reportado.
        console.error('Falha ao colar com formatação:', erro);
        try {
          if (texto === '') throw erro;
          // O DOM pode estar a meio caminho de um redesenho: relê tudo do modelo antes de colar o texto.
          colarFragmento(M.textoParaModelo(texto));
          avisar('O texto foi colado sem formatação, porque a formatação original não pôde ser lida.');
        } catch (erro2) {
          console.error('Falha ao colar como texto simples:', erro2);
          avisar('Não foi possível colar este conteúdo. Tente copiar de novo.');
        }
      }
    });

    // Copiar e recortar levam o texto com a formatação do editor (e só ela), para o Google Docs e para o Word.
    function aoCopiar(e, cortar) {
      const { ini, fim } = comecarOperacao();
      if (fim <= ini || !e.clipboardData) return;
      e.preventDefault();
      const trecho = M.extrair(modelo, ini, fim);
      e.clipboardData.setData('text/plain', M.modeloParaTexto(trecho));
      e.clipboardData.setData('text/html', F.limparHtml(M.modeloParaHtml(trecho)).html);
      if (cortar) aplicar(M.apagar(modelo, ini, fim), ini, ini);
    }
    area.addEventListener('copy', (e) => aoCopiar(e, false));
    area.addEventListener('cut', (e) => aoCopiar(e, true));

    // Soltar arquivos ou texto na área não faz nada (e nunca abre o arquivo na janela).
    area.addEventListener('dragover', (e) => e.preventDefault());
    area.addEventListener('drop', (e) => e.preventDefault());

    area.addEventListener('keydown', (e) => {
      // Desfazer e refazer são do editor (o histórico do navegador não conhece o modelo).
      const comando = (e.ctrlKey || e.metaKey) && !e.altKey ? e.key.toLowerCase() : '';
      if (comando === 'z' && !e.shiftKey) {
        e.preventDefault();
        irPara(indice - 1);
      } else if (comando === 'y' || (comando === 'z' && e.shiftKey)) {
        e.preventDefault();
        irPara(indice + 1);
      } else if (comando === 'k') {
        e.preventDefault();
        abrirLink();
      } else if (comando === '.') {
        // Sobrescrito: Ctrl+. (como no Google Docs).
        e.preventDefault();
        alternar('sup');
      } else if (comando === ']' || comando === '[' || comando === 'm') {
        // Recuo do parágrafo: Ctrl+] e Ctrl+[ (como no Google Docs); Ctrl+M e Ctrl+Shift+M (como no Word).
        e.preventDefault();
        recuar(comando === ']' || (comando === 'm' && !e.shiftKey) ? 1 : -1);
      } else if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        // Marco 25: numa célula, Tab e Shift+Tab andam entre as células.
        if (irParaCelula(e.shiftKey ? -1 : 1)) e.preventDefault();
        // Fora dela, o Tab põe uma tabulação (o recuo, ESPANSO-NOTAS P19) e o Shift+Tab tira a do começo do parágrafo;
        // sem recuo para tirar, o Shift+Tab sai do editor, como antes.
        else if (!e.shiftKey ? inserirTabulacao() : tirarRecuo()) e.preventDefault();
      }
    });

    function inserirTabulacao() {
      const { ini, fim } = comecarOperacao();
      const base = fim > ini ? M.apagar(modelo, ini, fim) : modelo;
      const r = M.inserirTexto(base, ini, '\t', formatoBase(ini));
      aplicar(r.modelo, r.pos, r.pos, 'digitar');
      return true;
    }

    function tirarRecuo() {
      const { ini, fim } = comecarOperacao();
      const { i, d } = M.localizar(modelo, ini);
      const bloco = modelo[i];
      if (!bloco || !bloco.runs.length || !bloco.runs[0].t.startsWith('\t')) return false;
      const comeco = ini - d;
      const novo = M.apagar(modelo, comeco, comeco + 1);
      aplicar(novo, Math.max(comeco, ini - 1), Math.max(comeco, fim - 1));
      return true;
    }
    // Esc fecha a paleta aberta (e só isso: o Esc da janela, que fecha o formulário, não chega a ver este).
    conteiner.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !caixaTabela.hidden) {
        e.stopPropagation();
        fecharTabela();
        return;
      }
      if (e.key === 'Escape' && paletas.some((p) => !p.caixa.hidden)) {
        e.stopPropagation();
        fecharPaletas();
        area.focus();
      }
    });
    conteiner.addEventListener('focusout', (e) => {
      if (!e.relatedTarget || !conteiner.contains(e.relatedTarget)) fecharPaletas();
    });

    // O evento selectionchange só existe no documento; o ouvinte se remove sozinho quando o editor sai da página.
    function aoMudarSelecao() {
      if (!area.isConnected) {
        document.removeEventListener('selectionchange', aoMudarSelecao);
        return;
      }
      const sel = lerSelecao();
      if (!sel) return;
      selecaoSalva = sel;
      if (pendente && (sel.ini !== sel.fim || sel.ini !== pendente.pos)) pendente = null;
      modelo = lerModelo();
      atualizarBarra();
    }
    document.addEventListener('selectionchange', aoMudarSelecao);

    // -------------------------------------------------------------------------
    // API
    // -------------------------------------------------------------------------

    function carregar(novoModelo) {
      modelo = M.normalizar(novoModelo);
      pendente = null;
      selecaoSalva = { ini: 0, fim: 0 };
      historico = [];
      indice = -1;
      desenhar();
      registrar('base', selecaoSalva);
      atualizarBarra();
    }
    carregar(M.textoParaModelo(''));

    return {
      /** O html do texto, limpo pela lista de src/shared/formatacao.js. A única saída do editor. */
      obterHtml: () => F.limparHtml(M.modeloParaHtml(lerModelo())).html,
      /** O texto puro: um parágrafo por linha. */
      obterTexto: () => M.modeloParaTexto(lerModelo()),
      /** true se o texto tem algo além de texto simples (estilo, lista, alinhamento, recuo ou tabulação). */
      temFormatacao: () => M.temFormatacao(lerModelo()),
      definirHtml: (html) => carregar(M.htmlParaModelo(html)),
      definirTexto: (texto) => carregar(M.textoParaModelo(texto)),
      estaVazio: () => M.modeloParaTexto(lerModelo()).trim() === '',
      aoMudar: (funcao) => ouvintes.push(funcao),
      focar: () => area.focus(),
      desativar: (desativado) => {
        area.setAttribute('contenteditable', desativado ? 'false' : 'true');
        for (const controle of Object.values(botoes)) controle.disabled = Boolean(desativado);
        fecharPaletas();
        if (desativado) {
          fecharLink(false);
          fecharTabela(false);
          barraTabela.hidden = true;
        }
      },
      marcarInvalido: (invalido) => {
        conteiner.classList.toggle('invalido', Boolean(invalido));
        area.setAttribute('aria-invalid', invalido ? 'true' : 'false');
      },
      destruir: () => document.removeEventListener('selectionchange', aoMudarSelecao),
    };
  }

  window.CDSPEditor = { criarEditor, CORES_DO_TEXTO, CORES_DE_GRIFO };
})();
