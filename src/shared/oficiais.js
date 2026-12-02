'use strict';

// Ajustes locais nos snippets oficiais (Marco 17): editar e remover um match de um arquivo oficial, e aplicar uma
// lista de ajustes sobre os arquivos oficiais PUROS. Puro: não acessa disco; recebe e devolve o texto dos arquivos.
//
// O oficial nunca é gravado por aqui: o resultado vai para match\oficial\ (em uso), e o oficial puro continua em
// cache\ultima-valida\ e no instalador. Os ajustes ficam só no computador da pessoa (ajustes-oficiais.json).

const crypto = require('node:crypto');
const { parse, parseDocument, Scalar, isMap, isSeq, isScalar } = require('yaml');

const CHAVES_DE_TEXTO = Object.freeze(['replace', 'html']);
// Além dos erros, estes avisos do validador bloqueiam um ajuste quando ele os CRIA (não os que já existiam):
// conflito com um atalho pessoal e variável declarada que o texto deixou de usar (o Espanso a avaliaria à toa).
const AVISOS_QUE_BLOQUEIAM = Object.freeze(['conflito-pessoal', 'var-nao-usada']);

/**
 * codigo: "yaml-invalido" | "nao-encontrado" | "nao-editavel" | "ida-e-volta"
 */
class ErroOficial extends Error {
  constructor(codigo, mensagem) {
    super(mensagem);
    this.name = 'ErroOficial';
    this.codigo = codigo;
  }
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

function abrir(conteudo) {
  const documento = parseDocument(String(conteudo == null ? '' : conteudo).replace(/^\uFEFF/, ''));
  if (documento.errors.length > 0) throw new ErroOficial('yaml-invalido', 'Não foi possível ler o arquivo deste snippet oficial. Avise o responsável pelo TextCDSP.');
  return documento;
}

function valorDoPar(no, chave) {
  if (!isMap(no)) return undefined;
  const par = no.items.find((p) => isScalar(p.key) && p.key.value === chave);
  return par ? par.value : undefined;
}

const ehTexto = (no) => isScalar(no) && typeof no.value === 'string';

function sequenciaDeMatches(documento) {
  const raiz = documento.contents;
  const seq = isMap(raiz) ? valorDoPar(raiz, 'matches') : null;
  return isSeq(seq) ? seq : null;
}

// A chave de texto (replace ou html) de um match; null se não tem exatamente uma.
function chaveDeTexto(no) {
  const achadas = CHAVES_DE_TEXTO.filter((c) => valorDoPar(no, c) !== undefined);
  return achadas.length === 1 ? achadas[0] : null;
}

function descreverMatch(no) {
  const chave = chaveDeTexto(no);
  const label = valorDoPar(no, 'label');
  return {
    trigger: valorDoPar(no, 'trigger').value,
    label: ehTexto(label) ? label.value : '',
    chave,
    valor: chave && ehTexto(valorDoPar(no, chave)) ? valorDoPar(no, chave).value : null,
    // Editável pela janela: a saída é exatamente um replace ou html de texto (markdown, por exemplo, só se remove).
    editavel: chave !== null && ehTexto(valorDoPar(no, chave)) && (label === undefined || ehTexto(label)),
  };
}

/**
 * Os matches de um arquivo oficial: [{ trigger, label, chave: "replace"|"html"|null, valor, editavel }].
 * Tolerante: um arquivo com erro de sintaxe, ou sem lista matches, devolve [].
 */
function lerMatchesOficiais(conteudo) {
  let documento;
  try {
    documento = abrir(conteudo);
  } catch {
    return [];
  }
  const seq = sequenciaDeMatches(documento);
  if (!seq) return [];
  return seq.items.filter((item) => ehTexto(valorDoPar(item, 'trigger'))).map(descreverMatch);
}

/** sha256 do texto canônico do match (atalho, nome, chave e valor): diz depois se o oficial mudou. */
function impressaoDoMatch({ trigger, label, chave, valor }) {
  return crypto.createHash('sha256').update(JSON.stringify([trigger, label || '', chave, valor])).digest('hex');
}

// ---------------------------------------------------------------------------
// Escrita
// ---------------------------------------------------------------------------

// O leitor de YAML do Espanso descarta o ARQUIVO INTEIRO se um bloco literal começa por TAB ou espaço (P12): texto
// que começa por espaço em branco vai entre aspas duplas.
const blocoLiteralEhSeguro = (texto) => texto.includes('\n') && !/^\s/.test(texto);

function escalar(valor, comoBloco) {
  const s = new Scalar(valor);
  s.type = comoBloco && blocoLiteralEhSeguro(valor) ? Scalar.BLOCK_LITERAL : Scalar.QUOTE_DOUBLE;
  return s;
}

function definirChave(mapa, chave, escalarNovo) {
  const par = mapa.items.find((p) => isScalar(p.key) && p.key.value === chave);
  if (par && isScalar(par.value)) {
    // Mantém os comentários presos ao valor.
    par.value.value = escalarNovo.value;
    par.value.type = escalarNovo.type;
  } else if (par) {
    par.value = escalarNovo;
  } else {
    mapa.set(new Scalar(chave), escalarNovo);
  }
}

const canonico = (valor) => {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  if (valor && typeof valor === 'object') return `{${Object.keys(valor).sort().map((k) => `${JSON.stringify(k)}:${canonico(valor[k])}`).join(',')}}`;
  return JSON.stringify(valor);
};

// doubleQuotedAsJSON: o texto entre aspas duplas sai numa linha só, em sintaxe JSON (sem isso a biblioteca dobra a
// linha e, num texto com uma linha só de espaço, a barra de continuação volta como uma barra de verdade; P12).
const imprimir = (documento) => documento.toString({ lineWidth: 0, doubleQuotedAsJSON: true });

function acharIndice(seq, trigger) {
  return seq.items.findIndex((item) => isMap(item) && ehTexto(valorDoPar(item, 'trigger')) && valorDoPar(item, 'trigger').value === trigger);
}

/**
 * Edita UM match: troca só trigger, label e a chave de texto (replace ou html, a troca de uma pela outra no mesmo
 * lugar). Preserva o bloco vars e as outras chaves, os comentários, a ordem e todos os outros matches; os {{...}}
 * do texto ficam intactos.
 * @param {string} conteudo  texto do arquivo oficial
 * @param {{triggerOriginal: string, trigger: string, label: string, texto?: string, html?: string}} alteracao
 * @returns {string} o novo conteúdo. Lança ErroOficial.
 */
function aplicarAlteracaoOficial(conteudo, { triggerOriginal, trigger, label, texto, html }) {
  const formatado = typeof html === 'string';
  const novoTexto = formatado ? html : texto;
  if (typeof novoTexto !== 'string' || typeof trigger !== 'string' || typeof label !== 'string') {
    throw new ErroOficial('nao-editavel', 'Preencha o atalho, o nome e o texto.');
  }
  const chaveNova = formatado ? 'html' : 'replace';
  abrir(conteudo); // erro de sintaxe vira ErroOficial, antes de qualquer outra coisa
  const antes = parse(String(conteudo).replace(/^\uFEFF/, ''));

  const tentar = (comoBloco) => {
    const documento = abrir(conteudo);
    const seq = sequenciaDeMatches(documento);
    const indice = seq ? acharIndice(seq, triggerOriginal) : -1;
    if (indice === -1) throw new ErroOficial('nao-encontrado', `O snippet ${triggerOriginal} não existe mais nos oficiais.`);
    const item = seq.items[indice];
    if (!descreverMatch(item).editavel) {
      throw new ErroOficial('nao-editavel', `O snippet ${triggerOriginal} tem campos ou escolhas e não pode ser editado aqui.`);
    }
    const chaveAntiga = chaveDeTexto(item);
    if (chaveAntiga !== chaveNova) {
      const par = item.items.find((p) => isScalar(p.key) && p.key.value === chaveAntiga);
      par.key.value = chaveNova;
    }
    definirChave(item, 'trigger', escalar(trigger, false));
    definirChave(item, 'label', escalar(label, false));
    definirChave(item, chaveNova, escalar(novoTexto, comoBloco));
    return { saida: imprimir(documento), indice };
  };

  let ultimoErro = null;
  for (const comoBloco of [true, false]) {
    const { saida, indice } = tentar(comoBloco);
    // Ida e volta: o YAML gravado, lido de novo, dá o mesmo match e todos os outros ficam como estavam.
    const esperado = JSON.parse(JSON.stringify(antes));
    const alvo = esperado.matches[indice];
    for (const c of CHAVES_DE_TEXTO) delete alvo[c];
    alvo.trigger = trigger;
    alvo.label = label;
    alvo[chaveNova] = novoTexto;
    let depois;
    try {
      depois = parse(saida);
    } catch (erro) {
      ultimoErro = erro;
      continue;
    }
    if (canonico(depois) === canonico(esperado)) return saida;
  }
  throw new ErroOficial('ida-e-volta', `Não foi possível salvar a edição de ${triggerOriginal}. Nada foi alterado. Avise o responsável pelo TextCDSP.${ultimoErro ? ` (Detalhe técnico: ${ultimoErro.message}.)` : ''}`);
}

/** Tira UM match (só ele). Um arquivo que ficar sem matches fica com "matches: []". Lança ErroOficial. */
function removerOficial(conteudo, triggerOriginal) {
  abrir(conteudo);
  const antes = parse(String(conteudo).replace(/^\uFEFF/, ''));
  const documento = abrir(conteudo);
  const seq = sequenciaDeMatches(documento);
  const indice = seq ? acharIndice(seq, triggerOriginal) : -1;
  if (indice === -1) throw new ErroOficial('nao-encontrado', `O snippet ${triggerOriginal} não existe mais nos oficiais.`);
  seq.items.splice(indice, 1);
  const saida = imprimir(documento);
  const esperado = JSON.parse(JSON.stringify(antes));
  esperado.matches.splice(indice, 1);
  if (canonico(parse(saida)) !== canonico(esperado)) {
    throw new ErroOficial('ida-e-volta', `Não foi possível remover ${triggerOriginal}. Nada foi alterado. Avise o responsável pelo TextCDSP.`);
  }
  return saida;
}

// ---------------------------------------------------------------------------
// Aplicar os ajustes sobre os arquivos oficiais puros
// ---------------------------------------------------------------------------

/** O que, no resultado do validador, bloqueia um ajuste: os erros e os avisos de AVISOS_QUE_BLOQUEIAM. */
function problemasQueBloqueiam(resultado) {
  return [...(resultado.erros || []), ...(resultado.avisos || []).filter((a) => AVISOS_QUE_BLOQUEIAM.includes(a.regra))];
}

const chaveDoProblema = (p) => `${p.regra}|${p.arquivo}|${p.mensagem}`;

// Aplica UM ajuste ao conjunto atual, sem validar. Devolve { situacao } (órfão ou recusado: o conjunto não muda) ou
// { conteudo, indice, parcial } (o novo conteúdo do arquivo, e a situação provisória "aplicado").
function aplicarUm(atuais, puros, ajuste) {
  const base = {
    arquivo: ajuste.arquivo,
    trigger: ajuste.trigger,
    acao: ajuste.acao,
    triggerNovo: ajuste.acao === 'editar' && ajuste.novo ? ajuste.novo.trigger : null,
    labelNovo: ajuste.acao === 'editar' && ajuste.novo ? ajuste.novo.label : null,
    desatualizado: false,
    motivo: '',
    problemas: [],
  };
  const indice = atuais.findIndex((a) => a.nome === ajuste.arquivo);
  const puro = puros.find((a) => a.nome === ajuste.arquivo);
  const matchPuro = puro ? lerMatchesOficiais(puro.conteudo).find((m) => m.trigger === ajuste.trigger) : undefined;
  if (indice === -1 || !matchPuro) return { situacao: { ...base, estado: 'orfao', motivo: 'O snippet oficial que você editou ou removeu não existe mais. A sua alteração está guardada, mas não tem efeito.' } };
  const desatualizado = ajuste.acao === 'editar' && Boolean(ajuste.base) && impressaoDoMatch(matchPuro) !== ajuste.base;
  try {
    const conteudo = ajuste.acao === 'remover'
      ? removerOficial(atuais[indice].conteudo, ajuste.trigger)
      : aplicarAlteracaoOficial(atuais[indice].conteudo, {
        triggerOriginal: ajuste.trigger,
        trigger: ajuste.novo.trigger,
        label: ajuste.novo.label,
        ...(typeof ajuste.novo.html === 'string' ? { html: ajuste.novo.html } : { texto: ajuste.novo.replace }),
      });
    return { conteudo, indice, parcial: { ...base, desatualizado, estado: 'aplicado' } };
  } catch (erro) {
    if (!(erro instanceof ErroOficial)) throw erro;
    return { situacao: { ...base, desatualizado, estado: 'recusado', motivo: erro.message } };
  }
}

const trocarConteudo = (atuais, indice, conteudo) => atuais.map((a, k) => (k === indice ? { ...a, conteudo } : a));

/**
 * Aplica, na ordem, os ajustes sobre os arquivos oficiais PUROS. Um ajuste só é mantido se o conjunto continuar sem
 * problema NOVO (um problema que já existia antes dele não o barra); do contrário fica "recusado", com o motivo, e o
 * oficial segue como estava. Nunca lança erro por causa de um ajuste.
 *
 * Desempenho: no caso normal (nenhum problema novo) o conjunto é validado UMA vez, não uma por ajuste (o validador
 * lê as centenas de snippets e o custo cresceria com a quantidade de ajustes). Só se aparecer um problema novo é que
 * os ajustes são testados um a um, para dizer qual deles o causou.
 * @param {{nome: string, conteudo: string}[]} puros
 * @param {{arquivo: string, trigger: string, acao: "editar"|"remover", novo?: object, base?: string}[]} ajustes
 * @param {(arquivos: {nome: string, conteudo: string}[]) => {erros: object[], avisos?: object[]}} validar
 *   o validador do conjunto (no app, validarBiblioteca com os pessoais)
 * @returns {{arquivos: {nome: string, conteudo: string}[], situacao: object[]}}
 *   situacao: [{ arquivo, trigger, acao, triggerNovo, labelNovo, estado: "aplicado"|"orfao"|"recusado", desatualizado, motivo, problemas }]
 */
function aplicarAjustes(puros, ajustes, validar) {
  const inicial = puros.map((a) => ({ ...a }));
  if (!ajustes || ajustes.length === 0) return { arquivos: inicial, situacao: [] };
  const conhecidosNoPuro = new Set(problemasQueBloqueiam(validar(inicial)).map(chaveDoProblema));

  // 1) Tudo de uma vez, validando só no fim.
  let atuais = inicial;
  const todos = [];
  for (const ajuste of ajustes) {
    const r = aplicarUm(atuais, puros, ajuste);
    if (r.situacao) {
      todos.push(r.situacao);
    } else {
      atuais = trocarConteudo(atuais, r.indice, r.conteudo);
      todos.push(r.parcial);
    }
  }
  const problemas = problemasQueBloqueiam(validar(atuais));
  if (problemas.every((p) => conhecidosNoPuro.has(chaveDoProblema(p)))) return { arquivos: atuais, situacao: todos };

  // 2) Apareceu um problema novo: testa um a um, para saber qual ajuste o causou.
  atuais = inicial;
  const situacao = [];
  let conhecidos = conhecidosNoPuro;
  for (const ajuste of ajustes) {
    const r = aplicarUm(atuais, puros, ajuste);
    if (r.situacao) {
      situacao.push(r.situacao);
      continue;
    }
    const candidato = trocarConteudo(atuais, r.indice, r.conteudo);
    const doCandidato = problemasQueBloqueiam(validar(candidato));
    const novos = doCandidato.filter((p) => !conhecidos.has(chaveDoProblema(p)));
    if (novos.length > 0) {
      situacao.push({ ...r.parcial, estado: 'recusado', motivo: novos.map((p) => p.mensagem).join(' '), problemas: novos.map((p) => ({ regra: p.regra, mensagem: p.mensagem })) });
      continue;
    }
    atuais = candidato;
    conhecidos = new Set(doCandidato.map(chaveDoProblema));
    situacao.push(r.parcial);
  }
  return { arquivos: atuais, situacao };
}

module.exports = {
  ErroOficial,
  AVISOS_QUE_BLOQUEIAM,
  lerMatchesOficiais,
  impressaoDoMatch,
  aplicarAlteracaoOficial,
  removerOficial,
  problemasQueBloqueiam,
  aplicarAjustes,
};
