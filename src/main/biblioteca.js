'use strict';

const { metadadosDoSnippet } = require('../shared/filtrosBiblioteca');
const uso = require('./meuUso');
const { obterCatalogo, invalidarCatalogo } = require('./catalogo');

// Lógica de disco da janela Biblioteca, sem Electron (os caminhos vêm por parâmetro):
//   - monta a lista de snippets (oficiais + pessoais);
//   - cria, edita e exclui atalhos pessoais (texto simples ou formatado) no pessoal.yml;
//   - prepara o texto que "Copiar" põe na área de transferência.
// O Espanso recarrega sozinho quando o pessoal.yml muda (ESPANSO-NOTAS, P7): o motor não é reiniciado.

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { validarBiblioteca, PREFIXOS_TRIGGER, exemplosDeAtalho } = require('../shared/validador');
const {
  ErroPessoal,
  validarCamposPessoais,
  conflitosDoAtalho,
  lerPessoais,
  aplicarAlteracaoPessoal,
} = require('../shared/pessoais');
const { montarTextoParaCopia } = require('../shared/textoCopia');
const { podeInserir, MENSAGEM_NAO_INSERIVEL } = require('../shared/inserir');
const { precisaPreencher, camposParaAJanela, montarTextoPreenchido } = require('../shared/preenchimento');
const { limparHtml, limparArvore, cortarArvore, temEntidadeLiteral, htmlTemEntidadeLiteral, repararEntidadesLiterais, repararHtml } = require('../shared/formatacao');
const { formatarDataHora } = require('../shared/statusOficiais');
const { lerFonte, lerEstado } = require('./aplicacaoOficiais');
const { lerAjustes } = require('./ajustes');
const { lerMatchesOficiais: lerMatchesDoArquivo } = require('../shared/oficiais');
const { chaveDoSnippet, mesmaChave, alternarFavorito: alternarNaLista, renomearFavorito, removerFavorito, idsDosFavoritos } = require('../shared/favoritos');
const { lerFavoritosDoArquivo, alterarFavoritos } = require('./favoritos');
const { montarArvore, chaveDe, chaveDeOrdem, CHAVE_RAIZ } = require('../shared/arvore');
const { mesmosFilhos, definirOrdemDaPasta, renomearNaOrdem } = require('../shared/ordem');
const { lerOrdemDoArquivo, alterarOrdem } = require('./ordem');
const docsNativos = require('./docsNativos');
const { resumoFormatado } = require('../shared/painelRapido');
const remocoesPastas = require('./remocoesPastas');
const { pastaVisivel } = require('../shared/remocoesPastas');
const { emFila } = require('./filaBiblioteca');

const ARQUIVO_PESSOAL = 'pessoal.yml';
const CATEGORIA_PESSOAL = 'Pessoal';
// Limite de segurança da prévia formatada (texto, em caracteres). A prévia em texto puro (previewCompleto) não tem limite.
const LIMITE_PREVIEW_FORMATADO = 20000;
const resumos = new Map();

const comparar = (a, b) => String(a).localeCompare(String(b), 'pt-BR');
function congelar(valor, vistos = new WeakSet()) {
  if (!valor || typeof valor !== 'object' || vistos.has(valor)) return valor;
  vistos.add(valor);
  for (const filho of Object.values(valor)) congelar(filho, vistos);
  return Object.freeze(valor);
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

// Marco 26: lê a cópia SEM o gancho do formulário (cache\oficial-em-uso\); match\oficial\ tem o gancho, que a
// Biblioteca não deve ver. Antes da primeira aplicação com o gancho (versão anterior do app), essa cópia não existe e
// match\oficial\ ainda está sem gancho: lê de lá.
async function lerOficiais(caminhos) {
  if (caminhos.oficialEmUso) {
    try {
      const emUso = await lerFonte(caminhos.oficialEmUso);
      if (emUso.length > 0) return emUso;
    } catch {
      // ainda não existe: cai para match\oficial\
    }
  }
  try {
    return await lerFonte(caminhos.oficial);
  } catch {
    return []; // pasta ainda não existe ou não está legível
  }
}

async function lerPessoalTexto(caminhos) {
  try {
    return await fsp.readFile(caminhos.pessoalYml, 'utf8');
  } catch (erro) {
    if (erro.code === 'ENOENT') return null;
    throw erro;
  }
}

function montarPreviewFormatado(snippet, agora) {
  if (snippet.formato !== 'html') return null;
  const { html } = montarTextoParaCopia(snippet, agora);
  return cortarArvore(limparArvore(html).arvore, LIMITE_PREVIEW_FORMATADO);
}

// Monta a biblioteca completa: a lista (com os dados brutos usados para copiar) e o estado do pessoal.yml.
async function construirCatalogo(caminhos) {
  const oficiais = await lerOficiais(caminhos);
  const textoPessoal = await lerPessoalTexto(caminhos);
  const pessoal = lerPessoais(textoPessoal || '');

  // Ajustes locais (Marco 17): quais snippets oficiais visíveis são edições da pessoa, e o que dá para editar.
  const ajustes = lerAjustes(caminhos.ajustesOficiais || '').ajustes;
  const estadoAplicacao = lerEstado(caminhos.estado);
  const situacao = estadoAplicacao && Array.isArray(estadoAplicacao.ajustes) ? estadoAplicacao.ajustes : [];
  const matchesPorArquivo = new Map(oficiais.map((f) => [f.nome, lerMatchesDoArquivo(f.conteudo)]));
  const ajusteVisivel = (arquivo, trigger) => {
    for (const aj of ajustes) {
      if (aj.acao !== 'editar' || aj.arquivo !== arquivo || aj.novo.trigger !== trigger) continue;
      const estado = situacao.find((x) => x.arquivo === aj.arquivo && x.trigger === aj.trigger && x.acao === 'editar');
      if (!estado || estado.estado === 'aplicado') return { ajuste: aj, desatualizado: Boolean(estado && estado.desatualizado) };
    }
    return null;
  };

  const arquivos = [...oficiais];
  if (pessoal.valido && pessoal.matches.length > 0) arquivos.push({ nome: ARQUIVO_PESSOAL, conteudo: textoPessoal });
  const resultado = validarBiblioteca(arquivos);

  const indiceNativo = docsNativos.lerIndice(caminhos);
  const repeticoes = new Map();
  const itens = resultado.snippets.map((s) => {
    const chave = `${s.arquivo}::${s.trigger}`;
    const n = repeticoes.get(chave) || 0;
    repeticoes.set(chave, n + 1);
    const ehPessoal = s.arquivo === ARQUIVO_PESSOAL;
    const dadosDoArquivo = ehPessoal ? pessoal.matches.find((m) => m.trigger === s.trigger) : null;
    const matchOficial = ehPessoal ? null : (matchesPorArquivo.get(s.arquivo) || []).find((m) => m.trigger === s.trigger);
    const editado = ehPessoal ? null : ajusteVisivel(s.arquivo, s.trigger);
    const pastaOrganizada = ehPessoal ? null : docsNativos.pastaBiblioteca(caminhos, { arquivo: s.arquivo, trigger: editado ? editado.ajuste.trigger : s.trigger }, indiceNativo);
    // Pessoal: o atalho foi escrito pela janela (replace ou html). Oficial: a saída é um replace ou html de texto.
    const editavel = ehPessoal ? Boolean(dadosDoArquivo && dadosDoArquivo.editavel) : Boolean(matchOficial && matchOficial.editavel);
    return {
      bruto: s,
      visivel: {
        id: `${chave}::${n}`,
        arquivo: s.arquivo,
        // Oficiais: "Medicamentos/Recursos" e "Medicamentos/Recursos/agravo" (a árvore da janela usa os dois).
        // Pessoais: ficam na pasta "Pessoal", sem pasta de origem.
        pasta: ehPessoal ? '' : pastaOrganizada || s.pasta,
        categoria: ehPessoal ? CATEGORIA_PESSOAL : pastaOrganizada ? `${pastaOrganizada}/Atalhos` : s.categoria,
        origem: ehPessoal ? 'pessoal' : 'oficial',
        trigger: s.trigger,
        label: s.label,
        tipo: s.tipo,
        campos: s.campos,
        preview: s.preview,
        // O que podeInserir (src/shared/inserir.js) precisa saber do snippet.
        formato: s.formato,
        temVariaveis: s.temVariaveis,
        // Marco 21: o TextCDSP sabe preencher as variáveis (o Inserir pergunta os campos, se houver campos).
        preenchivel: Boolean(s.preenchimento && s.preenchimento.possivel),
        precisaPreencher: precisaPreencher(s),
        editavel,
        // Oficiais: o atalho que o oficial tem (diferente do visível se a pessoa o trocou), e se é uma edição da pessoa.
        triggerOriginal: editado ? editado.ajuste.trigger : s.trigger,
        ajustado: editado ? 'editado' : null,
        desatualizado: editado ? editado.desatualizado : false,
        // O texto original só é necessário (e só vai à janela) para preencher o formulário de edição: textoOriginal
        // (replace:) ou htmlOriginal (html:), um dos dois. A janela monta o html no editor sem nunca o usar como html.
        // (Dos oficiais, o texto só vai à janela quando a pessoa pede para editar: canal oficial:ler.)
        textoOriginal: ehPessoal && editavel ? dadosDoArquivo.texto : null,
        htmlOriginal: ehPessoal && editavel && typeof dadosDoArquivo.html === 'string' ? dadosDoArquivo.html : null,
      },
    };
  });
  itens.sort((a, b) => comparar(a.visivel.trigger, b.visivel.trigger) || comparar(a.visivel.id, b.visivel.id));
  for (const i of itens) i.visivel.filtros = metadadosDoSnippet(i.visivel,
    i.visivel.origem === 'pessoal' ? null : docsNativos.origemBiblioteca(caminhos, i.visivel, indiceNativo));

  // O núcleo não depende de favoritos, ordem, perfil ou hora da consulta.
  return { itens: congelar(itens), pessoal: congelar(pessoal), oficiais: congelar(oficiais), textoPessoal, ajustes: congelar(ajustes) };
}

async function montar(caminhos) {
  const base = await obterCatalogo(caminhos, () => construirCatalogo(caminhos));
  const itens = base.itens.map(i => ({ ...i, visivel: { ...i.visivel } }));
  // Favoritos (Marco 19): quais snippets estão marcados, e a ordem em que foram favoritados.
  const listaFavoritos = caminhos.favoritos ? lerFavoritosDoArquivo(caminhos).favoritos : [];
  for (const i of itens) i.visivel.favorito = listaFavoritos.some((f) => mesmaChave(f, chaveDoSnippet(i.visivel)));
  const favoritos = idsDosFavoritos(listaFavoritos, itens.map((i) => i.visivel));
  return { ...base, itens, favoritos };
}

// ---------------------------------------------------------------------------
// Aspas e símbolos com defeito ("&ldquo;" gravado como texto ao colar, antes de 02/12/2026)
// ---------------------------------------------------------------------------

/** O texto (replace) ou o html de um atalho tem o nome de um caractere escrito como texto? */
function textoComDefeito({ texto, html }) {
  if (typeof html === 'string') return htmlTemEntidadeLiteral(html);
  return typeof texto === 'string' && temEntidadeLiteral(texto);
}

/** Quantos atalhos pessoais e edições em oficiais têm o defeito (a Biblioteca oferece "Corrigir"). */
function contarSimbolosComDefeito(pessoal, ajustes) {
  const pessoais = pessoal.valido ? pessoal.matches.filter((m) => m.editavel && textoComDefeito(m)).length : 0;
  const editados = ajustes.filter((a) => a.acao === 'editar' && a.novo && textoComDefeito({ texto: a.novo.replace, html: a.novo.html })).length;
  return pessoais + editados;
}

/**
 * Lista para a janela.
 * @param {object} caminhos
 * @param {{aplicadoEm?: string|null, agora?: Date}} [opcoes] aplicadoEm = data da última versão oficial aplicada
 */
async function carregarBiblioteca(caminhos, { aplicadoEm = null, agora = new Date(), detalhada = false } = {}) {
  const { itens, pessoal, ajustes, favoritos, versaoCatalogo } = await montar(caminhos);
  const snippets = itens.map(i => {
    if (detalhada) return detalhesDoItem(i, agora);
    const { campos, textoOriginal, htmlOriginal, ...leve } = i.visivel;
    return leve;
  });
  const lidaOrdem = lerOrdemDoArquivo(caminhos);
  const remocoes = remocoesPastas.lerRemocoes(caminhos);
  const pastasOficiais = remocoes.invalido ? [] : docsNativos.pastasDaBiblioteca(caminhos).filter(p => pastaVisivel(p, remocoes.regras));
  return {
    snippets,
    versaoCatalogo,
    ...(pastasOficiais.length ? { pastasOficiais } : {}),
    // ids dos favoritos, na ordem em que foram favoritados (a pasta "Favoritos" da árvore).
    favoritos,
    // A ordem manual (Marco 22): chave da pasta → chaves dos filhos. Danificada, vale a alfabética e um aviso.
    ordem: lidaOrdem.ordem,
    erroOrdem: lidaOrdem.invalido ? lidaOrdem.mensagem : null,
    erroPessoal: pessoal.valido ? null : pessoal.erro,
    simbolosComDefeito: contarSimbolosComDefeito(pessoal, ajustes),
    atualizadoEmTexto: formatarDataHora(aplicadoEm),
    // Para a ajuda do formulário de atalho pessoal: a janela não importa o validador, então a lista (Marco 9) vem daqui.
    prefixosTrigger: [...PREFIXOS_TRIGGER],
    exemploAtalho: exemplosDeAtalho('ola'),
  };
}

// Os detalhes são calculados para um único snippet, com a hora atual. Nunca ficam
// no cache global de conteúdo nem são usados para copiar no lugar da fonte bruta.
function detalhesDoItem(item, agora) {
  return { ...item.visivel, previewCompleto: montarTextoParaCopia(item.bruto, agora).texto,
    previewFormatado: montarPreviewFormatado(item.bruto, agora) };
}
async function lerDetalhes(caminhos, pedido, agora = new Date()) {
  if (!pedido || typeof pedido.id !== 'string'
    || (pedido.versaoCatalogo !== undefined && !Number.isSafeInteger(pedido.versaoCatalogo))) {
    return { ok: false, mensagem: 'Não foi possível abrir este snippet. Atualize a lista.' };
  }
  const catalogo = await montar(caminhos);
  if (pedido.versaoCatalogo !== undefined && pedido.versaoCatalogo !== catalogo.versaoCatalogo) {
    return { ok: false, mudou: true, mensagem: 'A Biblioteca mudou. A lista será atualizada.' };
  }
  const item = catalogo.itens.find(i => i.visivel.id === pedido.id);
  if (!item) return { ok: false, mudou: true, mensagem: 'Este snippet não existe mais. Atualize a lista.' };
  return { ok: true, versaoCatalogo: catalogo.versaoCatalogo, snippet: detalhesDoItem(item, agora) };
}
async function lerResumos(caminhos, pedido, agora = new Date()) {
  if (!pedido || !Array.isArray(pedido.ids) || pedido.ids.length > 50 || pedido.ids.some(id => typeof id !== 'string')
    || (pedido.versaoCatalogo !== undefined && !Number.isSafeInteger(pedido.versaoCatalogo))) {
    return { ok: false, mensagem: 'Não foi possível carregar os resumos.' };
  }
  const catalogo = await montar(caminhos);
  if (pedido.versaoCatalogo !== undefined && pedido.versaoCatalogo !== catalogo.versaoCatalogo) return { ok: false, mudou: true };
  const ids = new Set(pedido.ids), lista = [];
  for (const item of catalogo.itens) {
    if (!ids.has(item.visivel.id)) continue;
    const chave = catalogo.versaoCatalogo + ':' + item.visivel.id;
    let comecoFormatado = resumos.get(chave);
    if (comecoFormatado === undefined || item.bruto.temVariaveis) {
      comecoFormatado = item.bruto.formato === 'html' ? resumoFormatado(montarPreviewFormatado(item.bruto, agora)) : null;
      if (!item.bruto.temVariaveis) {
        resumos.set(chave, comecoFormatado);
        if (resumos.size > 100) resumos.delete(resumos.keys().next().value);
      }
    }
    lista.push({ id: item.visivel.id, comecoFormatado });
  }
  return { ok: true, versaoCatalogo: catalogo.versaoCatalogo, resumos: lista };
}

// ---------------------------------------------------------------------------
// Cópia
// ---------------------------------------------------------------------------

/**
 * @param {{id: string, modo: "atalho"|"texto"}} pedido
 * @returns {Promise<{ok: boolean, texto?: string, html?: string|null, mensagem?: string}>}
 */
async function prepararCopia(caminhos, pedido, agora = new Date(), { lerAreaDeTransferencia = async () => '', aoPreparar = () => {} } = {}) {
  if (!pedido || typeof pedido.id !== 'string' || (pedido.modo !== 'atalho' && pedido.modo !== 'texto')) {
    return { ok: false, mensagem: 'Algo deu errado. Feche e abra a janela e tente de novo.' };
  }
  const { itens } = await montar(caminhos, agora);
  const item = itens.find((i) => i.visivel.id === pedido.id);
  if (!item) return { ok: false, mensagem: 'Este snippet não existe mais. A lista foi atualizada.' };
  if (pedido.modo === 'atalho') return { ok: true, texto: item.bruto.trigger, html: null };
  aoPreparar(item.visivel);
  // Copiar do formulário de preenchimento (Marco 21): o texto com as respostas, como o Inserir.
  if (pedido.respostas !== undefined && item.bruto.preenchimento && item.bruto.preenchimento.possivel) {
    const r = await textoPreenchido(item.bruto, pedido.respostas, agora, lerAreaDeTransferencia);
    return r.ok ? { ok: true, texto: r.texto, html: r.html } : r;
  }
  const { texto, html } = montarTextoParaCopia(item.bruto, agora);
  const docsNativo = await docsNativos.preparar(caminhos,item.bruto);
  return { ok: true, texto, html, ...(docsNativo ? {docsNativo} : {}) };
}

// O texto com as respostas. A área de transferência só é lida se o atalho a usar ({{clipboard}}), e ANTES de o
// Inserir ou o Copiar porem o texto nela.
async function textoPreenchido(bruto, respostas, agora, lerAreaDeTransferencia) {
  const areaDeTransferencia = bruto.preenchimento.areaDeTransferencia.length > 0 ? String((await lerAreaDeTransferencia()) || '') : '';
  return montarTextoPreenchido(bruto, respostas, { agora, areaDeTransferencia });
}

/**
 * Os campos que o formulário de preenchimento pergunta (Marco 21): rótulos, tipos, valores padrão e os rótulos das
 * opções. Os textos das opções não vão para a janela: ficam aqui e entram pela posição escolhida.
 * @param {{id: string}} pedido
 */
async function prepararCampos(caminhos, pedido, agora = new Date()) {
  if (!pedido || typeof pedido.id !== 'string') return { ok: false, mensagem: 'Algo deu errado. Feche e abra a janela e tente de novo.' };
  const { itens } = await montar(caminhos, agora);
  const item = itens.find((i) => i.visivel.id === pedido.id);
  if (!item) return { ok: false, mensagem: 'Este snippet não existe mais. A lista foi atualizada.' };
  if (!podeInserir(item.bruto)) return { ok: false, mensagem: MENSAGEM_NAO_INSERIVEL };
  return { ok: true, id: item.visivel.id, trigger: item.bruto.trigger, label: item.bruto.label, campos: camposParaAJanela(item.bruto) };
}

// ---------------------------------------------------------------------------
// Inserir (Marco 12)
// ---------------------------------------------------------------------------

/**
 * Monta o texto que o "Inserir" vai colar. O texto sai SEMPRE do snippet que tem esse id aqui no processo principal,
 * nunca do que a página mandar, e podeInserir é conferida de novo (a janela já a conferiu, mas não se confia nela).
 * @param {{id: string}} pedido
 * Snippet formatado (html): `html` é o texto já limpo pela lista de formatacao.js (o que a pessoa vê na prévia é o que
 * é colado) e `texto` sai dele; nos outros, a chave `html` não existe.
 * @returns {Promise<{ok: true, texto: string, html?: string, trigger: string} | {ok: false, mensagem: string}>}
 */
async function prepararInsercao(caminhos, pedido, agora = new Date(), { lerAreaDeTransferencia = async () => '', aoPreparar = () => {} } = {}) {
  if (!pedido || typeof pedido.id !== 'string') return { ok: false, mensagem: 'Algo deu errado. Feche e abra a janela e tente de novo.' };
  const { itens } = await montar(caminhos, agora);
  const item = itens.find((i) => i.visivel.id === pedido.id);
  if (!item) return { ok: false, mensagem: 'Este snippet não existe mais. A lista foi atualizada.' };
  if (!podeInserir(item.bruto)) return { ok: false, mensagem: MENSAGEM_NAO_INSERIVEL };
  aoPreparar(item.visivel);
  // Com variáveis (Marco 21): as respostas do formulário, conferidas aqui, e o texto montado aqui.
  if (item.bruto.temVariaveis) {
    const r = await textoPreenchido(item.bruto, pedido.respostas, agora, lerAreaDeTransferencia);
    if (!r.ok) return r;
    return r.html ? { ok: true, texto: r.texto, html: r.html, trigger: item.bruto.trigger } : { ok: true, texto: r.texto, trigger: item.bruto.trigger };
  }
  if (item.bruto.formato === 'html') {
    const limpo = limparHtml(item.bruto.saida).html;
    const { texto, html } = montarTextoParaCopia({ ...item.bruto, saida: limpo }, agora);
    const docsNativo = await docsNativos.preparar(caminhos,item.bruto);
    return { ok: true, texto, html, trigger: item.bruto.trigger, ...(docsNativo ? {docsNativo} : {}) };
  }
  const { texto } = montarTextoParaCopia(item.bruto, agora);
  return { ok: true, texto, trigger: item.bruto.trigger };
}

// ---------------------------------------------------------------------------
// Gravação do pessoal.yml
// ---------------------------------------------------------------------------

// Grava de forma atômica (.tmp + rename) e guarda o conteúdo anterior em pessoal.yml.bak (só a última cópia).
async function gravarPessoal(caminhos, novoConteudo, conteudoAnterior) {
  await fsp.mkdir(path.dirname(caminhos.pessoalYml), { recursive: true });
  if (conteudoAnterior !== null) await fsp.writeFile(caminhos.pessoalBak, conteudoAnterior, 'utf8');
  const temporario = `${caminhos.pessoalYml}.tmp`;
  try {
    await fsp.writeFile(temporario, novoConteudo, 'utf8');
    await fsp.rename(temporario, caminhos.pessoalYml);
    invalidarCatalogo(caminhos);
  } catch (erro) {
    await fsp.rm(temporario, { force: true }).catch(() => {});
    throw erro;
  }
}

// Uma gravação por vez: duas operações seguidas não podem ler o mesmo arquivo e se sobrescrever.

function respostaDeErro(erro) {
  if (!(erro instanceof ErroPessoal)) throw erro;
  switch (erro.codigo) {
    case 'yaml-invalido':
      return { ok: false, erros: {}, arquivoInvalido: { linha: erro.linha, mensagem: erro.message } };
    case 'ja-existe':
      return { ok: false, erros: { trigger: 'Já existe um atalho pessoal com este nome. Escolha outro atalho.' } };
    case 'nao-editavel':
      return { ok: false, erros: { geral: erro.message } };
    case 'nao-encontrado':
      return { ok: false, erros: { geral: 'Este atalho não existe mais no arquivo. Feche o formulário e confira a lista.' } };
    default:
      return { ok: false, erros: { geral: erro.message } };
  }
}

/**
 * Cria ou edita um atalho pessoal, de texto simples (`texto`, grava replace:) ou formatado (`html`, grava html:).
 * O processo principal não confia na página: o html passa por limparHtml (validarCamposPessoais) antes de ser gravado.
 * @param {{operacao: "criar"|"editar", triggerOriginal?: string, trigger: string, label: string, texto?: string, html?: string}} entrada
 * @returns {Promise<{ok: true, trigger: string} | {ok: false, erros: object, arquivoInvalido?: {linha: number|null, mensagem: string}}>}
 */
function salvarPessoal(caminhos, entrada) {
  return emFila(async () => {
    if (!entrada || (entrada.operacao !== 'criar' && entrada.operacao !== 'editar')) {
      return { ok: false, erros: { geral: 'Algo deu errado. Feche e abra a janela e tente de novo.' } };
    }
    const editar = entrada.operacao === 'editar';
    if (editar && typeof entrada.triggerOriginal !== 'string') return { ok: false, erros: { geral: 'Algo deu errado. Feche e abra a janela e tente de novo.' } };

    const { valor, erros } = validarCamposPessoais(entrada);
    if (Object.keys(erros).length > 0) return { ok: false, erros };

    const anterior = await lerPessoalTexto(caminhos);
    let novo;
    try {
      const conteudo = typeof valor.html === 'string' ? { html: valor.html } : { texto: valor.texto };
      novo = aplicarAlteracaoPessoal(anterior || '', editar
        ? { tipo: 'editar', triggerOriginal: entrada.triggerOriginal, trigger: valor.trigger, label: valor.label, ...conteudo }
        : { tipo: 'criar', trigger: valor.trigger, label: valor.label, ...conteudo });
    } catch (erro) {
      return respostaDeErro(erro);
    }

    // Conflito com outro atalho (oficial ou pessoal) bloqueia. Ao editar sem trocar o atalho, não se
    // confere de novo: um conflito que já existia não deve impedir a correção do nome ou do texto.
    if (!editar || valor.trigger !== entrada.triggerOriginal) {
      const oficiais = await lerOficiais(caminhos);
      const simulacao = validarBiblioteca([...oficiais, { nome: ARQUIVO_PESSOAL, conteudo: novo }]);
      const conflitos = conflitosDoAtalho(simulacao.erros, valor.trigger, ARQUIVO_PESSOAL);
      if (conflitos.length > 0) return { ok: false, erros: { trigger: conflitos.join(' ') } };
    }

    await gravarPessoal(caminhos, novo, anterior);
    // Atalho pessoal renomeado: o favorito vai junto (Marco 19), e ele continua no mesmo lugar da ordem (Marco 22).
    if (editar && valor.trigger !== entrada.triggerOriginal) {
      await acompanharFavoritos(caminhos, (lista) => renomearFavorito(lista, ARQUIVO_PESSOAL, entrada.triggerOriginal, valor.trigger));
      await acompanharOrdem(caminhos, (ordem) => renomearNaOrdem(ordem, `snippet:${ARQUIVO_PESSOAL}::${entrada.triggerOriginal}`, `snippet:${ARQUIVO_PESSOAL}::${valor.trigger}`));
      await acompanharUso(caminhos, ARQUIVO_PESSOAL, entrada.triggerOriginal, valor.trigger);
    }
    return { ok: true, trigger: valor.trigger };
  });
}

// Mantém os favoritos em dia depois de mexer num atalho pessoal. Um arquivo de favoritos danificado não impede a
// gravação do atalho (que já aconteceu): só os favoritos ficam como estavam.
async function acompanharFavoritos(caminhos, alterar) {
  if (!caminhos.favoritos) return;
  try {
    await alterarFavoritos(caminhos, (lista) => {
      const nova = alterar(lista);
      return JSON.stringify(nova) === JSON.stringify(lista) ? lista : nova;
    });
  } catch {
    // o atalho foi gravado; o favorito fica como estava
  }
}

async function acompanharUso(caminhos, arquivo, de, para) {
  if (!caminhos.uso) return;
  try { await uso.mudarPessoal(caminhos, arquivo, de, para); } catch { /* Histórico não impede a edição já gravada. */ }
}

/**
 * Favorita ou desfavorita um snippet (oficial ou pessoal), achado pelo id. Nada muda nos arquivos do Espanso.
 * @returns {Promise<{ok: true, favorito: boolean, trigger: string} | {ok: false, mensagem: string}>}
 */
async function alternarFavorito(caminhos, pedido, agora = new Date()) {
  if (pedido && typeof pedido.chave === 'string') {
    const dados = await carregarBiblioteca(caminhos, { agora });
    const no = acharPasta(montarArvore(dados.snippets, [], dados.ordem, dados.pastasOficiais), pedido.chave);
    if (!no || no.raiz || no.favoritos) return { ok: false, mensagem: 'Esta pasta não existe mais. Atualize a lista.' };
    let favorito = false;
    const r = await alterarFavoritos(caminhos, lista => {
      const alterado = alternarNaLista(lista, { tipo: 'pasta', chave: chaveDe(no) });
      favorito = alterado.favorito; return alterado.favoritos;
    });
    return r.ok ? { ok: true, favorito, trigger: no.nome } : r;
  }
  if (!pedido || typeof pedido.id !== 'string') return { ok: false, mensagem: 'Algo deu errado. Feche e abra a janela e tente de novo.' };
  const { itens } = await montar(caminhos, agora);
  const item = itens.find((i) => i.visivel.id === pedido.id);
  if (!item) return { ok: false, mensagem: 'Este snippet não existe mais. A lista foi atualizada.' };
  let favorito = false;
  const r = await alterarFavoritos(caminhos, (lista) => {
    const alterado = alternarNaLista(lista, chaveDoSnippet(item.visivel));
    favorito = alterado.favorito;
    return alterado.favoritos;
  });
  if (!r.ok) return { ok: false, mensagem: `${r.mensagem} Avise o responsável pelo TextCDSP.` };
  return { ok: true, favorito, trigger: item.visivel.trigger };
}

async function limparFavoritos(caminhos) {
  return alterarFavoritos(caminhos, () => []);
}

// Mantém a ordem em dia depois de renomear um atalho pessoal. Um arquivo de ordem danificado não impede a gravação do
// atalho (que já aconteceu): só a ordem fica como estava.
async function acompanharOrdem(caminhos, alterar) {
  if (!caminhos.ordem) return;
  try {
    await alterarOrdem(caminhos, (ordem) => {
      const nova = alterar(ordem);
      return JSON.stringify(nova) === JSON.stringify(ordem) ? ordem : nova;
    });
  } catch {
    // o atalho foi gravado; a ordem fica como estava
  }
}

// ---------------------------------------------------------------------------
// Ordem manual (Marco 22): arrastar pastas, arquivos e atalhos entre vizinhos
// ---------------------------------------------------------------------------

const MENSAGEM_ORDEM_MUDOU = 'A lista mudou enquanto você arrastava. Tente de novo.';

// A pasta da árvore com essa chave (CHAVE_RAIZ = o primeiro nível, sem a pasta Favoritos, que fica sempre no topo).
function acharPasta(nos, chave) {
  if (chave === CHAVE_RAIZ) return { filhos: nos.filter((n) => !n.favoritos), raiz: true };
  for (const no of nos) {
    if (no.tipo === 'snippet') continue;
    if (chaveDe(no) === chave) return no;
    const achado = acharPasta(no.filhos, chave);
    if (achado) return achado;
  }
  return null;
}

/**
 * Grava a ordem nova dos filhos de uma pasta. A página manda a chave da pasta e as chaves de TODOS os filhos, na ordem
 * nova; aqui se confere que são exatamente os filhos de agora (nada some, nada entra, nada muda de pasta).
 * Na pasta Favoritos, a ordem é a do favoritos.json (os favoritos que não aparecem ficam guardados, no fim).
 * @param {{pai: string, filhos: string[]}} pedido
 */
async function moverNaOrdem(caminhos, pedido, agora = new Date()) {
  if (!pedido || typeof pedido.pai !== 'string' || !Array.isArray(pedido.filhos)) return { ok: false, mensagem: 'Algo deu errado. Feche e abra a janela e tente de novo.' };
  const { itens, favoritos } = await montar(caminhos, agora);
  const snippets = itens.map((i) => i.visivel);
  const lidaOrdem = lerOrdemDoArquivo(caminhos);
  const pastas = docsNativos.pastasDaBiblioteca(caminhos).filter(p => pastaVisivel(p, remocoesPastas.lerOuFalhar(caminhos)));
  const pasta = acharPasta(montarArvore(snippets, favoritos, lidaOrdem.ordem, pastas), pedido.pai);
  if (!pasta) return { ok: false, mensagem: MENSAGEM_ORDEM_MUDOU };
  if (pasta.referencia) return { ok: false, mensagem: 'Organize os itens na pasta de origem.' };
  const atuais = pasta.filhos.map(chaveDeOrdem);
  if (!mesmosFilhos(atuais, pedido.filhos)) return { ok: false, mensagem: MENSAGEM_ORDEM_MUDOU };

  if (pasta.favoritos) {
    const chaveDoFavorito = new Map(pasta.filhos.map((f) => [chaveDeOrdem(f), f.tipo === 'snippet' ? chaveDoSnippet(f.snippet) : { tipo: 'pasta', chave: f.chaveOriginal }]));
    const novos = pedido.filhos.map((c) => chaveDoFavorito.get(c));
    const r = await alterarFavoritos(caminhos, (lista) => [...novos, ...lista.filter((f) => !novos.some((n) => mesmaChave(n, f)))]);
    return r.ok ? { ok: true } : { ok: false, mensagem: `${r.mensagem} Avise o responsável pelo TextCDSP.` };
  }
  const r = await alterarOrdem(caminhos, (ordem) => definirOrdemDaPasta(ordem, pedido.pai, pedido.filhos));
  return r.ok ? { ok: true } : { ok: false, mensagem: `${r.mensagem} Avise o responsável pelo TextCDSP.` };
}

/** "Voltar à ordem alfabética": esquece a ordem manual (os favoritos não mudam). O .bak guarda a anterior. */
async function restaurarOrdem(caminhos) {
  const r = await alterarOrdem(caminhos, (ordem) => (Object.keys(ordem).length === 0 ? ordem : {}));
  return r.ok ? { ok: true } : { ok: false, mensagem: `${r.mensagem} Avise o responsável pelo TextCDSP.` };
}

/** Exclui um atalho pessoal (simples ou formatado). */
function excluirPessoal(caminhos, { trigger } = {}) {
  return emFila(async () => {
    if (typeof trigger !== 'string') return { ok: false, erros: { geral: 'Algo deu errado. Feche e abra a janela e tente de novo.' } };
    const anterior = await lerPessoalTexto(caminhos);
    let novo;
    try {
      novo = aplicarAlteracaoPessoal(anterior || '', { tipo: 'excluir', triggerOriginal: trigger });
    } catch (erro) {
      return respostaDeErro(erro);
    }
    await gravarPessoal(caminhos, novo, anterior);
    // Atalho excluído: sai dos favoritos (um pessoal não "volta", ao contrário de um oficial removido).
    await acompanharFavoritos(caminhos, (lista) => removerFavorito(lista, { arquivo: ARQUIVO_PESSOAL, trigger }));
    await acompanharUso(caminhos, ARQUIVO_PESSOAL, trigger, null);
    return { ok: true, trigger };
  });
}

/**
 * Conserta as aspas e os símbolos com defeito dos atalhos pessoais ("&ldquo;" escrito como texto vira “). Só roda quando
 * a pessoa clica em "Corrigir" na Biblioteca: o programa nunca altera o pessoal.yml por conta própria (CLAUDE.md).
 * Só mexe nos atalhos feitos pela janela (os escritos à mão no arquivo ficam como estão). Guarda o .bak como sempre.
 * @returns {Promise<{ok: true, corrigidos: number} | {ok: false, mensagem: string}>}
 */
function corrigirSimbolosPessoais(caminhos) {
  return emFila(async () => {
    const anterior = await lerPessoalTexto(caminhos);
    if (anterior === null) return { ok: true, corrigidos: 0 };
    const pessoal = lerPessoais(anterior);
    if (!pessoal.valido) return { ok: false, mensagem: pessoal.erro.mensagem };
    let novo = anterior;
    let corrigidos = 0;
    for (const m of pessoal.matches) {
      if (!m.editavel || !textoComDefeito(m)) continue;
      const conteudo = typeof m.html === 'string' ? { html: repararHtml(m.html) } : { texto: repararEntidadesLiterais(m.texto) };
      try {
        novo = aplicarAlteracaoPessoal(novo, { tipo: 'editar', triggerOriginal: m.trigger, trigger: m.trigger, label: m.label, ...conteudo });
        corrigidos += 1;
      } catch (erro) {
        if (!(erro instanceof ErroPessoal)) throw erro;
        // Um atalho que não pôde ser alterado fica como está; os outros seguem.
      }
    }
    if (corrigidos > 0) await gravarPessoal(caminhos, novo, anterior);
    return { ok: true, corrigidos };
  });
}

module.exports = {
  montarItens: montar,
  ARQUIVO_PESSOAL,
  CATEGORIA_PESSOAL,
  carregarBiblioteca,
  lerDetalhes,
  lerResumos,
  prepararCopia,
  prepararInsercao,
  prepararCampos,
  moverNaOrdem,
  restaurarOrdem,
  salvarPessoal,
  excluirPessoal,
  corrigirSimbolosPessoais,
  textoComDefeito,
  alternarFavorito,
  limparFavoritos,
};
