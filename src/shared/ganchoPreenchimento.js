'use strict';

// Marco 26: o formulário dos atalhos fica no TextCDSP, nunca no popup do Espanso. Puro (sem disco e sem Electron).
//
// Como funciona (docs/MARCOS.md, Marco 26, e docs/ESPANSO-NOTAS.md, P21):
//   - o oficial continua puro: snippets-oficiais\, o cache e o validador não mudam, e o validador continua recusando
//     `shell` e `script` nas fontes;
//   - só no que vai para match\oficial\ (depois dos ajustes locais), cada atalho que abriria uma janela do Espanso
//     (campos ou escolhas que o TextCDSP sabe preencher) vira uma versão mínima: o mesmo trigger e uma variável `shell`
//     (cmd) com um comando FIXO, que manda um código de 12 hexadecimais a um named pipe do TextCDSP;
//   - o Espanso apaga o atalho e não escreve nada; o TextCDSP acha o snippet pelo código e pergunta os campos.
//
// O comando sempre sai com 0 (`2>nul & exit /b 0`): com o TextCDSP fechado, sem a proteção, o Espanso escreveria a
// mensagem de erro dele no documento (P21, VERIFICADO). Nada que venha de um snippet entra no comando: só o código
// (hexadecimal, calculado aqui) e o nome do pipe (hexadecimal, calculado aqui).

const crypto = require('node:crypto');
const { parseDocument, isMap, isSeq, isScalar, visit, Scalar } = require('yaml');
const { precisaPreencher } = require('./preenchimento');

// Sobe quando o formato do gancho mudar: o aplicador refaz match\oficial\ mesmo sem mudança nos oficiais.
const VERSAO_GANCHO = 2;
const NOME_DA_VARIAVEL = 'textcdsp';
const PADRAO_CODIGO = /^[0-9a-f]{12}$/;
const PADRAO_PIPE = /^\\\\\.\\pipe\\textcdsp-preencher-[0-9a-f]{12}$/;

const resumo = (texto) => crypto.createHash('sha256').update(String(texto), 'utf8').digest('hex').slice(0, 12);

/** O código de um atalho: 12 hexadecimais calculados do arquivo e do atalho. */
function codigoDoAtalho(arquivo, trigger) {
  return resumo(`${arquivo}\n${trigger}`);
}

/**
 * O named pipe deste usuário. `semente` é a pasta de dados (%APPDATA%\TextCDSP): cada pessoa do computador tem o seu.
 * Sem maiúsculas na semente, para o caminho curto e o longo (8.3) darem o mesmo nome só quando forem iguais em texto.
 */
function nomeDoPipe(semente) {
  return `\\\\.\\pipe\\textcdsp-preencher-${resumo(String(semente).toLowerCase())}`;
}

/**
 * O comando que o Espanso roda (cmd /C). Recusa qualquer código ou pipe fora do formato. O espaço antes do `>` é de
 * propósito: sem ele, um código terminado em dígito seria lido pelo cmd como número de saída (`...2>` = stderr).
 */
function comandoDoGancho(codigo, pipe) {
  if (!PADRAO_CODIGO.test(codigo)) throw new Error('Código de atalho inválido.');
  if (!PADRAO_PIPE.test(pipe)) throw new Error('Nome de pipe inválido.');
  return `echo ${codigo} >${pipe} 2>nul & exit /b 0`;
}

/** O que chegou pelo pipe: o código (12 hexadecimais), ou null. O cmd manda um espaço e \r\n depois (P21). */
function lerCodigo(recebido) {
  const texto = String(recebido || '').trim().toLowerCase();
  return PADRAO_CODIGO.test(texto) ? texto : null;
}

/** Campos/escolhas e trechos nativos do Docs, que precisam do transporte do TextCDSP. */
function precisaDeGancho(snippet) {
  return Boolean(snippet.docsNativo) || precisaPreencher(snippet);
}

function valorDoPar(mapa, chave) {
  const par = mapa.items.find((p) => isScalar(p.key) && p.key.value === chave);
  return par && isScalar(par.value) ? par.value.value : undefined;
}

/**
 * Troca, nos arquivos que vão para match\oficial\, cada atalho que precisa do gancho pela versão mínima.
 * @param {{nome: string, conteudo: string}[]} arquivos  o oficial já com os ajustes locais
 * @param {object[]} snippets  os snippets do validador para esses mesmos arquivos (arquivo, trigger, preenchimento)
 * @param {string} pipe  nomeDoPipe(...)
 * @returns {{arquivos: {nome: string, conteudo: string}[], total: number}}  arquivo sem gancho volta idêntico
 */
function aplicarGancho(arquivos, snippets, pipe) {
  const porArquivo = new Map();
  for (const s of snippets || []) {
    if (!precisaDeGancho(s)) continue;
    if (!porArquivo.has(s.arquivo)) porArquivo.set(s.arquivo, new Set());
    porArquivo.get(s.arquivo).add(s.trigger);
  }
  let total = 0;
  const resultado = (arquivos || []).map((arquivo) => {
    const triggers = porArquivo.get(arquivo.nome);
    if (!triggers) return arquivo;
    const documento = parseDocument(arquivo.conteudo);
    const matches = isMap(documento.contents) ? documento.contents.get('matches', true) : null;
    if (!isSeq(matches)) return arquivo;
    let trocados = 0;
    matches.items = matches.items.map((no) => {
      if (!isMap(no)) return no;
      const trigger = valorDoPar(no, 'trigger');
      if (typeof trigger !== 'string' || !triggers.has(trigger)) return no;
      const label = valorDoPar(no, 'label');
      const novo = { trigger };
      if (typeof label === 'string' && label !== '') novo.label = label;
      novo.replace = `{{${NOME_DA_VARIAVEL}}}`;
      novo.vars = [{ name: NOME_DA_VARIAVEL, type: 'shell', params: { shell: 'cmd', cmd: comandoDoGancho(codigoDoAtalho(arquivo.nome, trigger), pipe) } }];
      trocados += 1;
      // Todo texto entre aspas duplas, como o resto dos oficiais (ESPANSO-NOTAS: o atalho sempre entre aspas).
      const no2 = documento.createNode(novo);
      visit(no2, {
        Scalar(lugar, escalar) {
          if (lugar !== 'key' && typeof escalar.value === 'string') escalar.type = Scalar.QUOTE_DOUBLE;
        },
      });
      return no2;
    });
    if (trocados === 0) return arquivo;
    total += trocados;
    return { ...arquivo, conteudo: documento.toString({ lineWidth: 0, doubleQuotedAsJSON: true }) };
  });
  return { arquivos: resultado, total };
}

/**
 * Onde os campos aparecem, conforme a tela (decisão 2 do Marco 26):
 *   "janela"  a janela completa está à vista: a janela pequena "TextCDSP";
 *   "painel"  o painel rápido está aberto: os campos no painel, que volta à lista no fim;
 *   "icone"   o ícone flutuante está na tela: o painel abre nos campos e, no fim, vira o ícone de novo;
 *   "bandeja" nenhuma das três: o painel abre nos campos e some no fim;
 *   "ignorar" o TextCDSP está fechando ou instalando uma versão nova.
 */
function destinoDoPreenchimento({ encerrando = false, instalando = false, janelaCompletaVisivel = false, painelVisivel = false, iconeVisivel = false } = {}) {
  if (encerrando || instalando) return 'ignorar';
  if (janelaCompletaVisivel) return 'janela';
  if (painelVisivel) return 'painel';
  if (iconeVisivel) return 'icone';
  return 'bandeja';
}

module.exports = {
  VERSAO_GANCHO,
  NOME_DA_VARIAVEL,
  codigoDoAtalho,
  nomeDoPipe,
  comandoDoGancho,
  lerCodigo,
  precisaDeGancho,
  aplicarGancho,
  destinoDoPreenchimento,
};
