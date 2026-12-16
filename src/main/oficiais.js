'use strict';

// Editar, remover e restaurar snippets OFICIAIS (Marco 17), só neste computador. Nada aqui grava no oficial: tudo vai
// para ajustes-oficiais.json (src/main/ajustes.js); depois a aplicação dos oficiais reaplica os ajustes sobre o oficial puro.
//
// O processo principal não confia na página: o snippet é achado pelo id (arquivo e atalho), nunca por um caminho que a
// janela mande; o html passa por limparHtml; e cada alteração é testada com o validador ANTES de ser guardada.

const { validarBiblioteca } = require('../shared/validador');
const { aplicarAjustes, lerMatchesOficiais, impressaoDoMatch } = require('../shared/oficiais');
const { limparHtml, htmlParaTexto, repararHtml, repararEntidadesLiterais } = require('../shared/formatacao');
const { normalizarTrigger } = require('../shared/pessoais');
const { lerAjustes, gravarAjustes } = require('./ajustes');
const { lerFonte, lerEstado } = require('./aplicacaoOficiais');
const { montarItens, textoComDefeito } = require('./biblioteca');
const fs = require('node:fs');
const fsp = fs.promises;
const { emFila } = require('./filaBiblioteca');

const MENSAGEM_NAO_EXISTE = 'Este snippet não existe mais. A lista foi atualizada.';
const MENSAGEM_NAO_EDITAVEL = 'Este snippet tem campos ou escolhas e não pode ser editado aqui. Você pode removê-lo só deste computador.';
const REGRAS_DO_ATALHO = ['trigger-formato', 'trigger-duplicado', 'trigger-prefixo', 'trigger-ausente', 'conflito-pessoal'];

// Uma gravação por vez: duas operações seguidas não podem ler o mesmo arquivo de ajustes e se sobrescrever.

// O oficial PURO, sem ajustes: o cache da última versão válida (ou, antes da primeira aplicação dos oficiais, o embutido).
async function lerPuros(caminhos) {
  for (const pasta of [caminhos.ultimaValida, caminhos.snippetsEmbutidos]) {
    if (!pasta) continue;
    try {
      const arquivos = await lerFonte(pasta);
      if (arquivos.length > 0) return arquivos;
    } catch {
      // tenta a próxima
    }
  }
  return [];
}

async function lerPessoais(caminhos) {
  try {
    return [{ nome: 'pessoal.yml', conteudo: await fsp.readFile(caminhos.pessoalYml, 'utf8') }];
  } catch {
    return [];
  }
}

async function acharOficial(caminhos, id, agora) {
  if (typeof id !== 'string') return null;
  const montado = await montarItens(caminhos, agora);
  const item = montado.itens.find((i) => i.visivel.id === id);
  if (!item || item.visivel.origem !== 'oficial') return null;
  return { item, oficiais: montado.oficiais };
}

const mesmoTexto = (a, b) => String(a).replace(/\u00a0/g, ' ') === String(b).replace(/\u00a0/g, ' ');

// Lê a lista de ajustes; se o arquivo estiver inválido, NADA é gravado (a pessoa precisa ver e corrigir o arquivo).
function lerAjustesParaAlterar(caminhos) {
  const lido = lerAjustes(caminhos.ajustesOficiais);
  if (lido.invalido) return { ok: false, mensagem: `${lido.mensagem} Nada foi alterado. Avise o responsável pelo TextCDSP.` };
  return { ok: true, ajustes: lido.ajustes };
}

// Os problemas do validador viram mensagens ao lado dos campos do formulário.
function errosDoFormulario(situacao) {
  const erros = {};
  for (const p of situacao.problemas || []) {
    const campo = REGRAS_DO_ATALHO.includes(p.regra) ? 'trigger' : 'texto';
    erros[campo] = erros[campo] ? `${erros[campo]} ${p.mensagem}` : p.mensagem;
  }
  if (Object.keys(erros).length === 0) erros.geral = situacao.motivo || 'Não foi possível salvar a alteração. O snippet oficial continua como estava.';
  return erros;
}

const mesmaChave = (a, arquivo, trigger) => a.arquivo === arquivo && a.trigger === trigger;

// ---------------------------------------------------------------------------
// Ler (abrir o formulário de edição)
// ---------------------------------------------------------------------------

/**
 * O texto do snippet oficial como está em uso (já com a edição da pessoa, se houver), para abrir o editor.
 * @param {{id: string}} pedido
 */
async function lerOficial(caminhos, pedido, agora = new Date()) {
  const achado = await acharOficial(caminhos, pedido && pedido.id, agora);
  if (!achado) return { ok: false, mensagem: MENSAGEM_NAO_EXISTE };
  const { item, oficiais } = achado;
  const arquivo = oficiais.find((f) => f.nome === item.visivel.arquivo);
  const match = arquivo ? lerMatchesOficiais(arquivo.conteudo).find((m) => m.trigger === item.visivel.trigger) : null;
  if (!match || !match.editavel) return { ok: false, mensagem: MENSAGEM_NAO_EDITAVEL };
  return {
    ok: true,
    trigger: match.trigger,
    label: match.label,
    ...(match.chave === 'html' ? { html: match.valor } : { texto: match.valor }),
    ajustado: item.visivel.ajustado,
    desatualizado: item.visivel.desatualizado,
  };
}

// ---------------------------------------------------------------------------
// Salvar a edição
// ---------------------------------------------------------------------------

/**
 * @param {{id: string, trigger: string, label: string, texto?: string, html?: string}} entrada
 * @param {{reaplicar: () => Promise<any>}} deps  reaplicar: o aplicador refaz match\oficial\ com os ajustes
 * @returns {Promise<{ok: true, trigger: string, semMudanca: boolean} | {ok: false, erros: object}>}
 */
function salvarOficial(caminhos, entrada, { reaplicar, agora = new Date() } = {}) {
  return emFila(async () => {
    if (!entrada || typeof entrada.id !== 'string') return { ok: false, erros: { geral: 'Algo deu errado. Feche e abra a janela e tente de novo.' } };
    const achado = await acharOficial(caminhos, entrada.id, agora);
    if (!achado) return { ok: false, erros: { geral: MENSAGEM_NAO_EXISTE } };
    const { item } = achado;

    const erros = {};
    const trigger = normalizarTrigger(entrada.trigger);
    const label = String(entrada.label == null ? '' : entrada.label).trim();
    const formatado = typeof entrada.html === 'string' && entrada.html !== '';
    const html = formatado ? limparHtml(entrada.html).html : null;
    const texto = formatado ? null : String(entrada.texto == null ? '' : entrada.texto).replace(/\r\n?/g, '\n');
    if (trigger === '') erros.trigger = 'Informe o atalho (por exemplo, /cont).';
    if (label === '') erros.label = 'Informe o nome do atalho (ele aparece na lista e na busca).';
    if ((formatado ? htmlParaTexto(html) : texto).trim() === '') erros.texto = 'Escreva o texto que o atalho vai inserir.';
    if (Object.keys(erros).length > 0) return { ok: false, erros };

    const arquivo = item.visivel.arquivo;
    const original = item.visivel.triggerOriginal;
    const puros = await lerPuros(caminhos);
    const puro = puros.find((f) => f.nome === arquivo);
    const matchPuro = puro ? lerMatchesOficiais(puro.conteudo).find((m) => m.trigger === original) : null;
    if (!matchPuro) return { ok: false, erros: { geral: 'Não foi possível encontrar o snippet original. Feche e abra o TextCDSP e tente de novo.' } };
    if (!matchPuro.editavel) return { ok: false, erros: { geral: MENSAGEM_NAO_EDITAVEL } };

    const lido = lerAjustesParaAlterar(caminhos);
    if (!lido.ok) return { ok: false, erros: { geral: lido.mensagem } };
    const semEste = lido.ajustes.filter((a) => !mesmaChave(a, arquivo, original));

    // Igual ao oficial de verdade: não é um ajuste; se havia um, ele deixa de existir ("abrir e salvar não muda nada").
    const igualAoOficial = trigger === matchPuro.trigger && label === matchPuro.label.trim()
      && (formatado ? matchPuro.chave === 'html' && limparHtml(matchPuro.valor).html === html : matchPuro.chave === 'replace' && mesmoTexto(matchPuro.valor, texto));
    if (igualAoOficial) {
      if (semEste.length !== lido.ajustes.length) {
        await gravarAjustes(caminhos, semEste);
        await reaplicar();
      }
      return { ok: true, trigger, semMudanca: true };
    }

    const novo = {
      arquivo,
      trigger: original,
      acao: 'editar',
      novo: { trigger, label, ...(formatado ? { html } : { replace: texto }) },
      base: impressaoDoMatch(matchPuro),
    };
    const indice = lido.ajustes.findIndex((a) => mesmaChave(a, arquivo, original));
    const lista = indice === -1 ? [...lido.ajustes, novo] : lido.ajustes.map((a, k) => (k === indice ? novo : a));

    // Testa ANTES de guardar: com o validador, o conjunto inteiro (oficial puro + todos os ajustes + pessoais).
    const pessoais = await lerPessoais(caminhos);
    const { situacao } = aplicarAjustes(puros, lista, (arquivos) => validarBiblioteca(arquivos, { pessoais }));
    const dele = situacao.find((s) => s.arquivo === arquivo && s.trigger === original && s.acao === 'editar');
    if (!dele || dele.estado !== 'aplicado') return { ok: false, erros: errosDoFormulario(dele || {}) };

    await gravarAjustes(caminhos, lista);
    await reaplicar();
    return { ok: true, trigger, semMudanca: false };
  });
}

// ---------------------------------------------------------------------------
// Remover
// ---------------------------------------------------------------------------

/**
 * Remove o snippet oficial SÓ deste computador. Se ele estava editado, a remoção vale no lugar da edição.
 * @param {{id: string}} pedido
 */
function removerOficial(caminhos, pedido, { reaplicar, agora = new Date() } = {}) {
  return emFila(async () => {
    const achado = await acharOficial(caminhos, pedido && pedido.id, agora);
    if (!achado) return { ok: false, mensagem: MENSAGEM_NAO_EXISTE };
    const { item } = achado;
    const arquivo = item.visivel.arquivo;
    const original = item.visivel.triggerOriginal;

    const puros = await lerPuros(caminhos);
    const puro = puros.find((f) => f.nome === arquivo);
    if (!puro || !lerMatchesOficiais(puro.conteudo).some((m) => m.trigger === original)) {
      return { ok: false, mensagem: 'Não foi possível encontrar o snippet original. Feche e abra o TextCDSP e tente de novo.' };
    }
    const lido = lerAjustesParaAlterar(caminhos);
    if (!lido.ok) return { ok: false, mensagem: lido.mensagem };

    const novo = { arquivo, trigger: original, acao: 'remover' };
    const indice = lido.ajustes.findIndex((a) => mesmaChave(a, arquivo, original));
    const lista = indice === -1 ? [...lido.ajustes, novo] : lido.ajustes.map((a, k) => (k === indice ? novo : a));
    const pessoais = await lerPessoais(caminhos);
    const { situacao } = aplicarAjustes(puros, lista, (arquivos) => validarBiblioteca(arquivos, { pessoais }));
    const dele = situacao.find((s) => s.arquivo === arquivo && s.trigger === original && s.acao === 'remover');
    if (!dele || dele.estado !== 'aplicado') return { ok: false, mensagem: (dele && dele.motivo) || 'Não foi possível remover o snippet. Ele continua como estava.' };

    await gravarAjustes(caminhos, lista);
    await reaplicar();
    return { ok: true, trigger: item.visivel.trigger };
  });
}

// ---------------------------------------------------------------------------
// Restaurar
// ---------------------------------------------------------------------------

/**
 * Tira um ajuste (o snippet volta a ser o oficial) ou todos.
 * @param {{arquivo: string, trigger: string} | {todos: true}} pedido  o atalho é o ORIGINAL, o do oficial
 */
function restaurarOficial(caminhos, pedido, deps = {}) {
  const { reaplicar } = deps;
  if (pedido?.todos && caminhos.remocoesPastas) return require('./pastas').restaurarTudo(caminhos, deps);
  return emFila(async () => {
    const todos = Boolean(pedido && pedido.todos === true);
    if (!todos && (!pedido || typeof pedido.arquivo !== 'string' || typeof pedido.trigger !== 'string')) return { ok: false, mensagem: 'Algo deu errado. Feche e abra a janela e tente de novo.' };
    const lido = lerAjustesParaAlterar(caminhos);
    if (!lido.ok) return { ok: false, mensagem: lido.mensagem };
    const lista = todos ? [] : lido.ajustes.filter((a) => !mesmaChave(a, pedido.arquivo, pedido.trigger));
    const restaurados = lido.ajustes.length - lista.length;
    if (restaurados === 0) return { ok: false, mensagem: todos ? 'Não há ajustes para restaurar.' : 'Este ajuste não existe mais.' };
    await gravarAjustes(caminhos, lista);
    await reaplicar();
    return { ok: true, restaurados };
  });
}

// ---------------------------------------------------------------------------
// Listar (Configurações)
// ---------------------------------------------------------------------------

/**
 * Os ajustes guardados, com a situação que a última aplicação dos oficiais encontrou.
 * estado: "aplicado" | "orfao" (o oficial não tem mais o snippet) | "recusado" (não pôde ser aplicado; `motivo`) | "pendente"
 */
function listarAjustes(caminhos) {
  const lido = lerAjustes(caminhos.ajustesOficiais);
  const estado = lerEstado(caminhos.estado);
  const situacao = estado && Array.isArray(estado.ajustes) ? estado.ajustes : [];
  return {
    invalido: lido.invalido,
    mensagem: lido.mensagem,
    ajustes: lido.ajustes.map((a) => {
      const s = situacao.find((x) => mesmaChave(x, a.arquivo, a.trigger) && x.acao === a.acao);
      return {
        arquivo: a.arquivo,
        trigger: a.trigger,
        acao: a.acao,
        triggerNovo: a.acao === 'editar' ? a.novo.trigger : null,
        labelNovo: a.acao === 'editar' ? a.novo.label : null,
        estado: s ? s.estado : 'pendente',
        desatualizado: Boolean(s && s.desatualizado),
        motivo: s && s.motivo ? s.motivo : '',
      };
    }),
  };
}

/**
 * Conserta as aspas e os símbolos com defeito nas edições que a pessoa fez nos oficiais ("&ldquo;" escrito como texto
 * vira “). Só roda quando a pessoa clica em "Corrigir" na Biblioteca. O oficial puro não é tocado.
 * @returns {Promise<{ok: true, corrigidos: number} | {ok: false, mensagem: string}>}
 */
function corrigirSimbolosAjustes(caminhos, { reaplicar } = {}) {
  return emFila(async () => {
    const lido = lerAjustesParaAlterar(caminhos);
    if (!lido.ok) return { ok: false, mensagem: lido.mensagem };
    let corrigidos = 0;
    const lista = lido.ajustes.map((a) => {
      if (a.acao !== 'editar' || !a.novo || !textoComDefeito({ texto: a.novo.replace, html: a.novo.html })) return a;
      corrigidos += 1;
      const novo = typeof a.novo.html === 'string'
        ? { ...a.novo, html: repararHtml(a.novo.html) }
        : { ...a.novo, replace: repararEntidadesLiterais(a.novo.replace) };
      return { ...a, novo };
    });
    if (corrigidos > 0) {
      await gravarAjustes(caminhos, lista);
      await reaplicar();
    }
    return { ok: true, corrigidos };
  });
}

module.exports = { lerOficial, salvarOficial, removerOficial, restaurarOficial, listarAjustes, corrigirSimbolosAjustes };
