'use strict';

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
const { limparHtml, limparArvore, cortarArvore } = require('../shared/formatacao');
const { formatarDataHora } = require('../shared/statusSync');
const { lerFonte, lerEstado } = require('./sincronizacao');
const { lerAjustes } = require('./ajustes');
const { lerMatchesOficiais: lerMatchesDoArquivo } = require('../shared/oficiais');

const ARQUIVO_PESSOAL = 'pessoal.yml';
const CATEGORIA_PESSOAL = 'Pessoal';
// Limite de segurança da prévia formatada (texto, em caracteres). A prévia em texto puro (previewCompleto) não tem limite.
const LIMITE_PREVIEW_FORMATADO = 20000;

const comparar = (a, b) => String(a).localeCompare(String(b), 'pt-BR');

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

async function lerOficiais(caminhos) {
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
async function montar(caminhos, agora) {
  const oficiais = await lerOficiais(caminhos);
  const textoPessoal = await lerPessoalTexto(caminhos);
  const pessoal = lerPessoais(textoPessoal || '');

  // Ajustes locais (Marco 17): quais snippets oficiais visíveis são edições da pessoa, e o que dá para editar.
  const ajustes = lerAjustes(caminhos.ajustesOficiais || '').ajustes;
  const estadoSync = lerEstado(caminhos.estado);
  const situacao = estadoSync && Array.isArray(estadoSync.ajustes) ? estadoSync.ajustes : [];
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

  const repeticoes = new Map();
  const itens = resultado.snippets.map((s) => {
    const chave = `${s.arquivo}::${s.trigger}`;
    const n = repeticoes.get(chave) || 0;
    repeticoes.set(chave, n + 1);
    const ehPessoal = s.arquivo === ARQUIVO_PESSOAL;
    const dadosDoArquivo = ehPessoal ? pessoal.matches.find((m) => m.trigger === s.trigger) : null;
    const matchOficial = ehPessoal ? null : (matchesPorArquivo.get(s.arquivo) || []).find((m) => m.trigger === s.trigger);
    const editado = ehPessoal ? null : ajusteVisivel(s.arquivo, s.trigger);
    // Pessoal: o atalho foi escrito pela janela (replace ou html). Oficial: a saída é um replace ou html de texto.
    const editavel = ehPessoal ? Boolean(dadosDoArquivo && dadosDoArquivo.editavel) : Boolean(matchOficial && matchOficial.editavel);
    return {
      bruto: s,
      visivel: {
        id: `${chave}::${n}`,
        arquivo: s.arquivo,
        // Oficiais: "Medicamentos/Recursos" e "Medicamentos/Recursos/agravo" (a árvore da janela usa os dois).
        // Pessoais: ficam na pasta "Pessoal", sem pasta de origem.
        pasta: ehPessoal ? '' : s.pasta,
        categoria: ehPessoal ? CATEGORIA_PESSOAL : s.categoria,
        origem: ehPessoal ? 'pessoal' : 'oficial',
        trigger: s.trigger,
        label: s.label,
        tipo: s.tipo,
        campos: s.campos,
        preview: s.preview,
        previewCompleto: montarTextoParaCopia(s, agora).texto,
        // Para snippets em html: a árvore já limpa pela lista de formatacao.js, que a janela monta elemento a elemento
        // (nunca como HTML). null nos outros.
        previewFormatado: montarPreviewFormatado(s, agora),
        // O que podeInserir (src/shared/inserir.js) precisa saber do snippet.
        formato: s.formato,
        temVariaveis: s.temVariaveis,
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
  return { itens, pessoal, oficiais, textoPessoal };
}

/**
 * Lista para a janela.
 * @param {object} caminhos
 * @param {{aplicadoEm?: string|null, agora?: Date}} [opcoes] aplicadoEm = data da última versão oficial aplicada
 */
async function carregarBiblioteca(caminhos, { aplicadoEm = null, agora = new Date() } = {}) {
  const { itens, pessoal } = await montar(caminhos, agora);
  const snippets = itens.map((i) => i.visivel);
  return {
    snippets,
    erroPessoal: pessoal.valido ? null : pessoal.erro,
    atualizadoEmTexto: formatarDataHora(aplicadoEm),
    // Para a ajuda do formulário de atalho pessoal: a janela não importa o validador, então a lista (Marco 9) vem daqui.
    prefixosTrigger: [...PREFIXOS_TRIGGER],
    exemploAtalho: exemplosDeAtalho('ola'),
  };
}

// ---------------------------------------------------------------------------
// Cópia
// ---------------------------------------------------------------------------

/**
 * @param {{id: string, modo: "atalho"|"texto"}} pedido
 * @returns {Promise<{ok: boolean, texto?: string, html?: string|null, mensagem?: string}>}
 */
async function prepararCopia(caminhos, pedido, agora = new Date()) {
  if (!pedido || typeof pedido.id !== 'string' || (pedido.modo !== 'atalho' && pedido.modo !== 'texto')) {
    return { ok: false, mensagem: 'Pedido de cópia inválido.' };
  }
  const { itens } = await montar(caminhos, agora);
  const item = itens.find((i) => i.visivel.id === pedido.id);
  if (!item) return { ok: false, mensagem: 'Este snippet não existe mais. A lista foi atualizada.' };
  if (pedido.modo === 'atalho') return { ok: true, texto: item.bruto.trigger, html: null };
  const { texto, html } = montarTextoParaCopia(item.bruto, agora);
  return { ok: true, texto, html };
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
async function prepararInsercao(caminhos, pedido, agora = new Date()) {
  if (!pedido || typeof pedido.id !== 'string') return { ok: false, mensagem: 'Pedido de inserção inválido.' };
  const { itens } = await montar(caminhos, agora);
  const item = itens.find((i) => i.visivel.id === pedido.id);
  if (!item) return { ok: false, mensagem: 'Este snippet não existe mais. A lista foi atualizada.' };
  if (!podeInserir(item.bruto)) return { ok: false, mensagem: MENSAGEM_NAO_INSERIVEL };
  if (item.bruto.formato === 'html') {
    const limpo = limparHtml(item.bruto.saida).html;
    const { texto, html } = montarTextoParaCopia({ ...item.bruto, saida: limpo }, agora);
    return { ok: true, texto, html, trigger: item.bruto.trigger };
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
  } catch (erro) {
    await fsp.rm(temporario, { force: true }).catch(() => {});
    throw erro;
  }
}

// Uma gravação por vez: duas operações seguidas não podem ler o mesmo arquivo e se sobrescrever.
let fila = Promise.resolve();
function emFila(tarefa) {
  const execucao = fila.then(tarefa, tarefa);
  fila = execucao.catch(() => {});
  return execucao;
}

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
      return { ok: false, erros: { geral: 'Pedido inválido.' } };
    }
    const editar = entrada.operacao === 'editar';
    if (editar && typeof entrada.triggerOriginal !== 'string') return { ok: false, erros: { geral: 'Pedido inválido.' } };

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
    return { ok: true, trigger: valor.trigger };
  });
}

/** Exclui um atalho pessoal (simples ou formatado). */
function excluirPessoal(caminhos, { trigger } = {}) {
  return emFila(async () => {
    if (typeof trigger !== 'string') return { ok: false, erros: { geral: 'Pedido inválido.' } };
    const anterior = await lerPessoalTexto(caminhos);
    let novo;
    try {
      novo = aplicarAlteracaoPessoal(anterior || '', { tipo: 'excluir', triggerOriginal: trigger });
    } catch (erro) {
      return respostaDeErro(erro);
    }
    await gravarPessoal(caminhos, novo, anterior);
    return { ok: true, trigger };
  });
}

module.exports = {
  montarItens: montar,
  ARQUIVO_PESSOAL,
  CATEGORIA_PESSOAL,
  carregarBiblioteca,
  prepararCopia,
  prepararInsercao,
  salvarPessoal,
  excluirPessoal,
};
