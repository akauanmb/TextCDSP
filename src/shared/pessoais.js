'use strict';

// Atalhos pessoais, de texto simples (replace:) ou formatado (html:, só com o que src/shared/formatacao.js permite):
// validação do formulário, leitura do pessoal.yml e a função pura aplicarAlteracaoPessoal, que cria, edita ou exclui um
// match preservando comentários, ordem e os matches escritos à mão. Não acessa disco: recebe e devolve o texto do arquivo.

const { parseDocument, LineCounter, Scalar, isMap, isSeq, isScalar } = require('yaml');
const { PADRAO_TRIGGER, PREFIXOS_TRIGGER, TEXTO_PREFIXOS_TRIGGER, exemplosDeAtalho } = require('./validador');
const { limparHtml, htmlParaTexto } = require('./formatacao');

// Um match editável pela janela tem estas chaves e mais UMA das duas de texto: replace (simples) ou html (formatado).
const CHAVES_FIXAS = ['trigger', 'label'];
const CHAVES_DE_TEXTO = ['replace', 'html'];

// Erro de uma alteração que não pode ser feita. `codigo`:
//   "yaml-invalido"  o arquivo atual tem erro de sintaxe (traz `linha`)
//   "estrutura"      o arquivo não tem o formato esperado (matches como lista)
//   "ja-existe"      já há um atalho pessoal com esse trigger
//   "nao-encontrado" o atalho a editar ou excluir não existe
//   "nao-editavel"   o atalho foi escrito à mão (tem variáveis ou chaves extras) e não pode ser mexido pela janela
class ErroPessoal extends Error {
  constructor(codigo, mensagem, extra = {}) {
    super(mensagem);
    this.name = 'ErroPessoal';
    this.codigo = codigo;
    Object.assign(this, extra);
  }
}

// ---------------------------------------------------------------------------
// Formulário
// ---------------------------------------------------------------------------

// Minúsculas e sem espaços nas pontas. Só acrescenta a barra inicial quando a pessoa começou por uma letra
// ou um número ("ola" vira "/ola"). Um atalho que já começa por um caractere permitido fica como está, e um
// que começa por qualquer outro caractere (ex.: "@ola") também: a validação o recusa, em vez de o app
// escondê-lo atrás de uma barra ("/@ola").
function normalizarTrigger(entrada) {
  const t = String(entrada == null ? '' : entrada).trim().toLowerCase();
  if (t === '' || PREFIXOS_TRIGGER.includes(t[0])) return t;
  return /^[\p{L}\p{N}]/u.test(t) ? `/${t}` : t;
}

/**
 * Confere os campos do formulário. Devolve { valor, erros } onde `erros` tem uma mensagem por campo
 * com problema (trigger, label, texto). `valor` traz os campos já normalizados.
 * O texto vem em `texto` (simples) ou em `html` (formatado). Com html, o processo principal não confia na página:
 * o html passa por limparHtml aqui, e `valor.html` é o resultado (só o que a lista de formatacao.js permite);
 * `valor.texto` é o mesmo conteúdo em texto puro. Sem html, `valor` não tem a chave html.
 */
function validarCamposPessoais({ trigger, label, texto, html } = {}) {
  const erros = {};
  const formatado = typeof html === 'string' && html !== '';
  const htmlLimpo = formatado ? limparHtml(html).html : null;
  const valor = {
    trigger: normalizarTrigger(trigger),
    label: String(label == null ? '' : label).trim(),
    texto: formatado ? htmlParaTexto(htmlLimpo).replace(/\r\n?/g, '\n') : String(texto == null ? '' : texto).replace(/\r\n?/g, '\n'),
  };
  if (formatado) valor.html = htmlLimpo;

  if (valor.trigger === '') {
    erros.trigger = `Informe o atalho (por exemplo, ${exemplosDeAtalho('ola')}).`;
  } else if (!PADRAO_TRIGGER.test(valor.trigger)) {
    erros.trigger = `Este atalho não pode ser usado. Ele precisa começar com ${TEXTO_PREFIXOS_TRIGGER} e ter de 2 a 30 letras minúsculas sem acento ou números (por exemplo, ${exemplosDeAtalho('ola')}).`;
  }
  if (valor.label === '') erros.label = 'Informe o nome do atalho (ele aparece na lista e na busca).';
  if (valor.texto.trim() === '') erros.texto = 'Escreva o texto que o atalho vai inserir.';
  else if ([valor.texto, valor.html || ''].some((t) => t.includes('{{') || t.includes('}}'))) {
    erros.texto = 'O texto não pode ter chaves duplas ({{ ou }}): o programa as trataria como um campo a preencher. Apague-as ou use chaves simples.';
  }
  return { valor, erros };
}

/**
 * A partir dos erros de validarBiblioteca (feita com o arquivo pessoal já alterado), devolve as
 * mensagens de conflito que envolvem o atalho informado. Só conta trigger-duplicado e trigger-prefixo.
 */
function conflitosDoAtalho(erros, trigger, arquivoPessoal = 'pessoal.yml') {
  const mensagens = [];
  for (const e of erros) {
    if ((e.regra !== 'trigger-duplicado' && e.regra !== 'trigger-prefixo') || !e.triggers || !e.arquivos) continue;
    const i = e.triggers.findIndex((t, k) => t === trigger && e.arquivos[k] === arquivoPessoal);
    if (i === -1) continue;
    const outro = e.triggers[1 - i];
    const origem = e.arquivos[1 - i] === arquivoPessoal ? 'pessoal' : 'oficial';
    let mensagem;
    if (e.regra === 'trigger-duplicado') {
      mensagem = `Já existe o atalho ${origem} ${outro}. Escolha outro atalho.`;
    } else if (i === 0) {
      mensagem = `O atalho ${trigger} é o começo do atalho ${origem} ${outro}, que já existe: ao digitar ${outro}, o seu entraria antes e o ${outro} pararia de funcionar. Escolha outro atalho.`;
    } else {
      mensagem = `O atalho ${origem} ${outro}, que já existe, é o começo de ${trigger}: ao digitar ${trigger}, o ${outro} entraria antes e o seu nunca funcionaria. Escolha outro atalho.`;
    }
    if (!mensagens.includes(mensagem)) mensagens.push(mensagem);
  }
  return mensagens;
}

// ---------------------------------------------------------------------------
// Leitura do arquivo
// ---------------------------------------------------------------------------

function abrirDocumento(conteudo) {
  const texto = String(conteudo == null ? '' : conteudo).replace(/^﻿/, '');
  const contador = new LineCounter();
  const documento = parseDocument(texto, { lineCounter: contador });
  const linhaDe = (no) => (no && no.range ? contador.linePos(no.range[0]).line : null);
  return { documento, linhaDe };
}

function erroDeYaml(documento) {
  if (documento.errors.length === 0) return null;
  const e = documento.errors[0];
  const linha = e.linePos && e.linePos[0] ? e.linePos[0].line : null;
  const detalhe = String(e.message).split('\n')[0].replace(/\s+at line \d+, column \d+:?\s*$/, '');
  return { linha, mensagem: `O seu arquivo de atalhos pessoais tem um erro${linha ? ` perto da linha ${linha}` : ''} e, por isso, os seus atalhos pessoais não estão funcionando. Clique em "Abrir arquivo" para corrigir: costuma ser um espaço a mais ou a menos no começo da linha, ou uma aspa faltando.`, detalhe };
}

function valorDoPar(no, chave) {
  if (!isMap(no)) return undefined;
  const par = no.items.find((p) => isScalar(p.key) && p.key.value === chave);
  return par ? par.value : undefined;
}

// A chave de texto (replace ou html) de um match editável; null se não tem exatamente uma.
function chaveDeTexto(no) {
  const achadas = CHAVES_DE_TEXTO.filter((c) => valorDoPar(no, c) !== undefined);
  return achadas.length === 1 ? achadas[0] : null;
}

// Um match é "editável" pela janela quando só tem trigger, label e uma chave de texto (replace ou html), todos textos.
function ehEditavel(no) {
  if (!isMap(no)) return false;
  const chaves = no.items.map((p) => (isScalar(p.key) ? String(p.key.value) : null));
  const chaveTexto = chaveDeTexto(no);
  if (!chaveTexto || chaves.length !== CHAVES_FIXAS.length + 1 || !CHAVES_FIXAS.every((c) => chaves.includes(c))) return false;
  return [...CHAVES_FIXAS, chaveTexto].every((c) => {
    const v = valorDoPar(no, c);
    return isScalar(v) && typeof v.value === 'string';
  });
}

/**
 * Lê o pessoal.yml. Devolve { valido, erro, matches }:
 *   valido  false se o YAML tem erro (então `erro` = { linha, mensagem, detalhe })
 *   matches [{ trigger, label, texto, editavel, linha }] (e `html`, só nos matches com html:); `label` e `texto` só vêm nos
 *   editáveis; `texto` é null num match com html:
 * Um arquivo só com comentários é válido e não tem matches.
 */
function lerPessoais(conteudo) {
  const { documento, linhaDe } = abrirDocumento(conteudo);
  const erro = erroDeYaml(documento);
  if (erro) return { valido: false, erro, matches: [] };

  const matches = [];
  const raiz = documento.contents;
  const seq = isMap(raiz) ? valorDoPar(raiz, 'matches') : null;
  if (isSeq(seq)) {
    for (const item of seq.items) {
      const t = valorDoPar(item, 'trigger');
      if (!isScalar(t) || typeof t.value !== 'string') continue;
      const editavel = ehEditavel(item);
      const chaveTexto = editavel ? chaveDeTexto(item) : null;
      matches.push({
        trigger: t.value,
        editavel,
        label: editavel ? valorDoPar(item, 'label').value : null,
        texto: chaveTexto === 'replace' ? valorDoPar(item, 'replace').value : null,
        ...(chaveTexto === 'html' ? { html: valorDoPar(item, 'html').value } : {}),
        linha: linhaDe(item),
      });
    }
  }
  return { valido: true, erro: null, matches };
}

// ---------------------------------------------------------------------------
// Alteração do arquivo
// ---------------------------------------------------------------------------

// Texto de várias linhas vira bloco literal (|-); o resto, texto entre aspas duplas (aguenta : # " e acentos).
function escalar(valor) {
  const s = new Scalar(valor);
  s.type = valor.includes('\n') ? 'BLOCK_LITERAL' : 'QUOTE_DOUBLE';
  return s;
}

function acharMatch(seq, trigger) {
  return seq.items.findIndex((item) => {
    const t = valorDoPar(item, 'trigger');
    return isScalar(t) && t.value === trigger;
  });
}

function definirChave(mapa, chave, escalarNovo) {
  const par = mapa.items.find((p) => isScalar(p.key) && p.key.value === chave);
  if (par && isScalar(par.value)) {
    // Mantém os comentários que já estavam presos ao valor.
    par.value.value = escalarNovo.value;
    par.value.type = escalarNovo.type;
  } else if (par) {
    par.value = escalarNovo;
  } else {
    mapa.set(new Scalar(chave), escalarNovo);
  }
}

// Põe o texto do match na chave replace (simples) ou html (formatado). Se o match tinha a outra chave, ela é trocada no
// mesmo lugar (a ordem das chaves e os comentários do match continuam como estavam).
function definirTextoDoMatch(mapa, chaveNova, valorNovo) {
  const chaveAntiga = CHAVES_DE_TEXTO.find((c) => c !== chaveNova && valorDoPar(mapa, c) !== undefined);
  if (chaveAntiga) {
    const par = mapa.items.find((p) => isScalar(p.key) && p.key.value === chaveAntiga);
    par.key.value = chaveNova;
  }
  definirChave(mapa, chaveNova, escalar(valorNovo));
}

/**
 * @param {string} conteudoYaml  texto atual do pessoal.yml
 * @param {{tipo: "criar"|"editar"|"excluir", triggerOriginal?: string, trigger?: string, label?: string, texto?: string, html?: string}} operacao
 *   criar: trigger, label e texto (grava replace:) ou html (grava html:).
 *   editar: triggerOriginal + trigger, label e texto ou html; a troca entre replace: e html: preserva o resto do match.
 *   excluir: triggerOriginal.
 *   O html deve vir já limpo (validarCamposPessoais faz isso).
 * @returns {string} o novo conteúdo. Lança ErroPessoal se não puder alterar sem risco.
 */
function aplicarAlteracaoPessoal(conteudoYaml, operacao) {
  const { documento } = abrirDocumento(conteudoYaml);
  const erro = erroDeYaml(documento);
  if (erro) throw new ErroPessoal('yaml-invalido', erro.mensagem, { linha: erro.linha, detalhe: erro.detalhe });

  const { tipo } = operacao;
  if (tipo !== 'criar' && tipo !== 'editar' && tipo !== 'excluir') throw new Error(`Operação desconhecida: ${tipo}`);

  // Garante `matches:` como lista (um arquivo só com comentários ainda não tem nada).
  if (documento.contents === null || documento.contents === undefined) documento.contents = documento.createNode({});
  if (!isMap(documento.contents)) throw new ErroPessoal('estrutura', 'O seu arquivo de atalhos pessoais não está no formato esperado: ele precisa começar com a lista "matches:". Clique em "Abrir arquivo" para corrigir.');
  let seq = documento.get('matches', true);
  if (seq === undefined || seq === null || (isScalar(seq) && seq.value === null)) {
    if (tipo !== 'criar') throw new ErroPessoal('nao-encontrado', `O atalho ${operacao.triggerOriginal} não existe mais nos seus atalhos pessoais. A lista foi atualizada.`);
    documento.set('matches', documento.createNode([]));
    seq = documento.get('matches', true);
  }
  if (!isSeq(seq)) throw new ErroPessoal('estrutura', 'O seu arquivo de atalhos pessoais não está no formato esperado: "matches" precisa ser uma lista. Clique em "Abrir arquivo" para corrigir.');
  if (seq.flow && seq.items.length === 0) seq.flow = false; // "matches: []" vira lista em bloco

  if (tipo === 'criar') {
    if (acharMatch(seq, operacao.trigger) !== -1) throw new ErroPessoal('ja-existe', `Já existe o atalho pessoal ${operacao.trigger}.`);
    const mapa = documento.createNode({});
    mapa.set(new Scalar('trigger'), escalar(operacao.trigger));
    mapa.set(new Scalar('label'), escalar(operacao.label));
    if (typeof operacao.html === 'string') mapa.set(new Scalar('html'), escalar(operacao.html));
    else mapa.set(new Scalar('replace'), escalar(operacao.texto));
    seq.add(mapa);
  } else {
    const indice = acharMatch(seq, operacao.triggerOriginal);
    if (indice === -1) throw new ErroPessoal('nao-encontrado', `O atalho ${operacao.triggerOriginal} não existe mais nos seus atalhos pessoais. A lista foi atualizada.`);
    const item = seq.items[indice];
    if (!ehEditavel(item)) {
      throw new ErroPessoal('nao-editavel', `O atalho ${operacao.triggerOriginal} foi escrito direto no arquivo (tem variáveis ou opções extras) e só pode ser alterado lá.`);
    }
    if (tipo === 'excluir') {
      seq.items.splice(indice, 1);
    } else {
      if (operacao.trigger !== operacao.triggerOriginal && acharMatch(seq, operacao.trigger) !== -1) {
        throw new ErroPessoal('ja-existe', `Já existe o atalho pessoal ${operacao.trigger}.`);
      }
      definirChave(item, 'trigger', escalar(operacao.trigger));
      definirChave(item, 'label', escalar(operacao.label));
      if (typeof operacao.html === 'string') definirTextoDoMatch(item, 'html', operacao.html);
      else definirTextoDoMatch(item, 'replace', operacao.texto);
    }
  }
  // lineWidth 0: não quebra linhas longas, para não mexer no formato dos outros matches.
  return documento.toString({ lineWidth: 0 });
}

module.exports = { ErroPessoal, normalizarTrigger, validarCamposPessoais, conflitosDoAtalho, lerPessoais, aplicarAlteracaoPessoal };
