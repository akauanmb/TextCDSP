'use strict';

// Validador puro de bibliotecas de snippets do Espanso, com as regras da CDSP.
// Não acessa disco, rede nem Electron: recebe o texto dos arquivos e devolve os problemas.
// Os fatos do Espanso em que as regras se apoiam estão em docs/ESPANSO-NOTAS.md (P6, P8, P9).

const { parseDocument, LineCounter, isMap, isSeq, isScalar } = require('yaml');
// A lista do que um `html:` pode ter (Marco 15) fica em formatacao.js, que também roda na janela.
const { conferirHtml, htmlParaTexto, temEntidadeLiteral, htmlTemEntidadeLiteral } = require('./formatacao');

// Caracteres com que um atalho pode começar (Marco 9). É a ÚNICA lista: nenhum outro módulo repete estes
// caracteres; quem precisar deles (mensagens, ajuda da janela) importa daqui ou recebe por parâmetro.
// Ficam de fora de propósito: letras, números, espaço, teclas mortas do teclado (´ ` ~ ^ ¨ ' "), caracteres
// comuns em palavras e endereços (. , : _ & ? %), "@" (menu de menções do Google Docs) e "*".
// "-" e "\" entraram em 27/11/2026, a pedido: os atalhos antigos do Text Blaze (112 de 148) começam por eles e a
// equipe os digita todo dia. Riscos conhecidos: o "-" aparece no meio de palavras (ex.: médico-legal) e o "\" em
// caminhos de arquivo, então um atalho como -ale pode disparar no meio de uma palavra com hífen (docs/MARCOS.md).
const PREFIXOS_TRIGGER = Object.freeze(['/', ';', '!', '#', '=', '+', '-', '\\']);
const TEXTO_PREFIXOS_TRIGGER = PREFIXOS_TRIGGER.join(' ');
// Explica o formato nas mensagens de erro (validador e formulário de atalho pessoal).
const TEXTO_FORMATO_TRIGGER = `comece com um destes caracteres: ${TEXTO_PREFIXOS_TRIGGER}, seguido de 2 a 30 letras minúsculas sem acento ou números`;

// "/ola ou ;ola": os dois primeiros caracteres da lista, para os exemplos das mensagens e da ajuda.
const exemplosDeAtalho = (base) => PREFIXOS_TRIGGER.slice(0, 2).map((p) => `${p}${base}`).join(' ou ');

const escaparParaRegex = (c) => c.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
const PADRAO_TRIGGER = new RegExp(`^[${PREFIXOS_TRIGGER.map(escaparParaRegex).join('')}][a-z0-9]{2,30}$`);
// Profundidade máxima das subpastas da pasta-fonte (Marco 10). Um arquivo mais fundo que isso é um erro.
const NIVEIS_MAXIMOS_DE_PASTA = 3;
const CHAVES_RAIZ =['matches', 'global_vars'];
const CHAVES_SAIDA = ['replace', 'html', 'markdown'];
const CHAVES_TRIGGER_PROIBIDAS = ['triggers', 'regex', 'imports'];
// Variáveis permitidas nos snippets oficiais. shell e script ficam de fora de propósito:
// executariam comandos em todas as máquinas do setor.
const TIPOS_VAR_PERMITIDOS = ['date', 'form', 'choice', 'echo', 'random', 'clipboard'];
const TAMANHO_PREVIEW = 300;
const PADRAO_VARIAVEL = /\{\{\s*([^{}\s]+?)\s*\}\}/g;

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

// O "nome" de um arquivo é o caminho relativo à pasta-fonte, com "/" (ex.: "Medicamentos/Recursos/agravo.yml").
// Aqui o caminho é só texto: o validador não usa path nem fs.
function categoriaDe(nome) {
  return String(nome).replace(/\.ya?ml$/i, '');
}

// Pasta de um arquivo ("Medicamentos/Recursos"), ou "" quando ele está na raiz.
function pastaDe(nome) {
  const caminho = String(nome);
  const i = caminho.lastIndexOf('/');
  return i === -1 ? '' : caminho.slice(0, i);
}

// Onde fica um atalho, para as mensagens: "na pasta Aline", "na pasta Medicamentos / Recursos" ou "nos seus
// atalhos pessoais". Sem extensão nem número de linha (esses vão em `arquivo` e `linha`, para quem mantém).
function lugarDe(arquivo) {
  const nome = String(arquivo);
  if (/(^|\/)pessoal\.ya?ml$/i.test(nome)) return 'nos seus atalhos pessoais';
  return `na pasta ${categoriaDe(nome).split('/').join(' / ')}`;
}

// Quantas pastas há entre a raiz e o arquivo ("A/B/x.yml" = 2).
function niveisDePasta(nome) {
  const pasta = pastaDe(nome);
  return pasta === '' ? 0 : pasta.split('/').length;
}

function ehTextoNaoVazio(valor) {
  return typeof valor === 'string' && valor.trim() !== '';
}

function ehObjeto(valor) {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
}

// Procura a chave num nó de mapa do YAML e devolve o par (chave e valor como nós).
function parDe(noMapa, chave) {
  if (!isMap(noMapa)) return null;
  return noMapa.items.find((par) => isScalar(par.key) && par.key.value === chave) || null;
}

// Todos os textos de um valor (recursivo), usado para achar {{variaveis}} dentro dos params.
function coletarTextos(valor, acumulado = []) {
  if (typeof valor === 'string') acumulado.push(valor);
  else if (Array.isArray(valor)) valor.forEach((v) => coletarTextos(v, acumulado));
  else if (ehObjeto(valor)) Object.values(valor).forEach((v) => coletarTextos(v, acumulado));
  return acumulado;
}

// Variáveis citadas em {{nome}} ou {{nome.campo}}.
function variaveisCitadas(texto) {
  const citadas = [];
  for (const m of String(texto).matchAll(PADRAO_VARIAVEL)) {
    const ponto = m[1].indexOf('.');
    citadas.push({
      completo: m[1],
      nome: ponto === -1 ? m[1] : m[1].slice(0, ponto),
      campo: ponto === -1 ? null : m[1].slice(ponto + 1),
    });
  }
  return citadas;
}

function camposDoLayout(layout) {
  const campos = [];
  if (typeof layout !== 'string') return campos;
  for (const m of layout.matchAll(/\[\[\s*([^\][\s]+)\s*\]\]/g)) {
    if (!campos.includes(m[1])) campos.push(m[1]);
  }
  return campos;
}

// ---------------------------------------------------------------------------
// Leitura de um arquivo YAML (com números de linha)
// ---------------------------------------------------------------------------

// Devolve { arquivo, categoria, matches, globalVars, linhaDe }, onde cada item de matches e
// globalVars é { no, dados, linha }. `linhaDe(no)` dá a linha (1 = primeira) de um nó do YAML.
// Os problemas da leitura são acrescentados em `problemas`.
// `estrito` = true para os oficiais; false para os pessoais, que podem ser só comentários e
// cujos problemas nunca são erros.
function lerArquivo(arquivo, problemas, estrito) {
  const texto = String(arquivo.conteudo ?? '').replace(/^﻿/, '');
  const contador = new LineCounter();
  // Com prettyErrors (padrão) cada erro de sintaxe traz linePos, de onde sai o número da linha.
  const documento = parseDocument(texto, { lineCounter: contador });
  const linhaDe = (no) => (no && no.range ? contador.linePos(no.range[0]).line : null);
  const resultado = { arquivo: arquivo.nome, categoria: categoriaDe(arquivo.nome), matches: [], globalVars: [], linhaDe };
  const itens = (seq) => seq.items.map((no) => ({ no, dados: no && typeof no.toJS === 'function' ? no.toJS(documento) : no, linha: linhaDe(no) }));

  const relatar = (regra, mensagem, linha) => {
    if (estrito) {
      problemas.erros.push({ arquivo: arquivo.nome, linha: linha ?? null, regra, mensagem });
    } else if (regra === 'yaml') {
      problemas.avisos.push({ arquivo: arquivo.nome, linha: linha ?? null, regra: 'pessoal-invalido', mensagem: `O seu arquivo de atalhos pessoais tem um erro${linha ? ` perto da linha ${linha}` : ''} e, por isso, os seus atalhos pessoais não estão funcionando. Abra o arquivo para corrigir: costuma ser um espaço a mais ou a menos no começo da linha, ou uma aspa faltando.` });
    }
  };

  if (documento.errors.length > 0) {
    // Um defeito costuma gerar erros em cascata; o primeiro é a causa e basta para a pessoa corrigir.
    const erro = documento.errors[0];
    const linha = erro.linePos && erro.linePos[0] ? erro.linePos[0].line : null;
    const detalhe = String(erro.message).split('\n')[0].replace(/\s+at line \d+, column \d+:?\s*$/, '');
    relatar('yaml', `O arquivo tem um erro de digitação${linha ? ` perto da linha ${linha}` : ''} e não pôde ser lido. Costuma ser um espaço a mais ou a menos no começo da linha, um tab no lugar de espaços ou uma aspa faltando. (Detalhe técnico: ${detalhe}.)`, linha);
    return resultado;
  }

  const raiz = documento.contents;
  if (raiz === null || raiz === undefined) {
    relatar('estrutura', 'O arquivo está vazio: não tem nenhum snippet (falta a lista "matches:").', null);
    return resultado;
  }
  if (!isMap(raiz)) {
    relatar('estrutura', 'O arquivo não está no formato esperado: ele precisa começar com a lista de snippets ("matches:").', linhaDe(raiz));
    return resultado;
  }

  for (const par of raiz.items) {
    const chave = isScalar(par.key) ? String(par.key.value) : '?';
    if (!CHAVES_RAIZ.includes(chave)) {
      relatar('estrutura', `O arquivo tem uma seção "${chave}" que o TextCDSP não reconhece. Só são aceitas: ${CHAVES_RAIZ.join(' e ')}.`, linhaDe(par.key));
    }
  }

  const parMatches = parDe(raiz, 'matches');
  if (parMatches && isSeq(parMatches.value)) {
    resultado.matches = itens(parMatches.value);
  } else if (estrito) {
    // Pessoal sem "matches" (só comentários) é normal; oficial sem "matches" é erro.
    relatar('estrutura', 'O arquivo não tem a lista de snippets ("matches:").', parMatches ? linhaDe(parMatches.key) : null);
  }

  const parGlobais = parDe(raiz, 'global_vars');
  if (parGlobais) {
    if (isSeq(parGlobais.value)) resultado.globalVars = itens(parGlobais.value);
    else relatar('estrutura', 'A seção "global_vars" precisa ser uma lista de variáveis.', linhaDe(parGlobais.key));
  }
  return resultado;
}

// ---------------------------------------------------------------------------
// Regras de variáveis
// ---------------------------------------------------------------------------

// Valida uma variável (local ou global). Devolve a descrição normalizada ou null se não der para usá-la.
function validarVariavel(variavel, arquivo, linha, problemas) {
  const erro = (regra, mensagem) => problemas.erros.push({ arquivo, linha, regra, mensagem });
  const aviso = (regra, mensagem) => problemas.avisos.push({ arquivo, linha, regra, mensagem });

  if (!ehObjeto(variavel)) {
    erro('estrutura', 'Há uma variável fora do formato: cada uma precisa ter um nome ("name") e um tipo ("type").');
    return null;
  }
  const { name: nome, type: tipo } = variavel;
  if (!ehTextoNaoVazio(nome)) {
    erro('estrutura', 'Há uma variável sem nome ("name").');
    return null;
  }
  if (!ehTextoNaoVazio(tipo)) {
    erro('estrutura', `A variável "${nome}" está sem tipo ("type").`);
    return null;
  }

  const params = ehObjeto(variavel.params) ? variavel.params : {};
  const descricao = { nome, tipo, params, layoutCampos: [], linha };

  if (!TIPOS_VAR_PERMITIDOS.includes(tipo)) {
    const mensagem = tipo === 'shell' || tipo === 'script'
      ? `A variável "${nome}" executaria comandos no computador (tipo "${tipo}"), e isso é proibido nos snippets oficiais: rodaria em todas as máquinas do setor.`
      : `A variável "${nome}" é de um tipo que o TextCDSP não aceita ("${tipo}"). Tipos aceitos: ${TIPOS_VAR_PERMITIDOS.join(', ')}.`;
    erro('var-proibida', mensagem);
    return descricao;
  }

  if (tipo === 'date') {
    if (!ehTextoNaoVazio(params.format)) {
      erro('data', `A data "${nome}" está sem formato (falta params.format, por exemplo "%d/%m/%Y").`);
    } else if (/%[BA]/.test(params.format) && params.locale !== 'pt-BR') {
      aviso('locale', `A data "${nome}" mostra o nome do mês ou do dia, que pode sair em inglês. Acrescente locale: "pt-BR" em params.`);
    }
  }

  if (tipo === 'form') {
    const layout = params.layout;
    if (typeof layout !== 'string') {
      erro('form-campo', `O formulário "${nome}" está incompleto: falta o texto dele (params.layout), com os campos no formato [[campo]].`);
    } else {
      descricao.layoutCampos = camposDoLayout(layout);
    }
    if (params.fields !== undefined && params.fields !== null && !ehObjeto(params.fields)) {
      erro('form-campo', `Os campos do formulário "${nome}" estão no formato errado: cada campo precisa ter o próprio bloco em params.fields (por exemplo, "cnj:" seguido das opções), e não uma lista.`);
    } else if (ehObjeto(params.fields)) {
      for (const campo of Object.keys(params.fields)) {
        if (!descricao.layoutCampos.includes(campo)) {
          erro('form-campo', `O formulário "${nome}" define o campo "${campo}", mas o texto do formulário não o usa (falta [[${campo}]] em params.layout).`);
        }
      }
    }
  }
  return descricao;
}

// ---------------------------------------------------------------------------
// Preview, campos e tipo
// ---------------------------------------------------------------------------

// Texto puro, até 300 caracteres, com {{var}} e {{form.campo}} trocados por [var] e [campo].
function montarPreview(saida, formato) {
  let texto = formato === 'html' ? htmlParaTexto(saida) : saida;
  texto = texto.replace(PADRAO_VARIAVEL, (_, nome) => `[${nome.slice(nome.lastIndexOf('.') + 1)}]`);
  texto = texto.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return texto.length > TAMANHO_PREVIEW ? `${texto.slice(0, TAMANHO_PREVIEW - 1).trimEnd()}…` : texto;
}

function opcoesDeEscolha(valores) {
  if (!Array.isArray(valores)) return [];
  return valores.map((v) => (ehObjeto(v) ? String(v.label ?? v.id ?? '') : String(v)));
}

// Campos que a pessoa preenche: os do formulário e as variáveis de escolha.
function descreverCampos(variaveis) {
  const campos = [];
  for (const v of variaveis) {
    if (v.tipo === 'form') {
      const declarados = ehObjeto(v.params.fields) ? v.params.fields : {};
      for (const nome of v.layoutCampos) {
        const def = ehObjeto(declarados[nome]) ? declarados[nome] : {};
        const campo = { nome, tipo: 'texto' };
        if (def.type === 'choice' || def.type === 'list') {
          campo.tipo = 'lista';
          campo.opcoes = opcoesDeEscolha(def.values);
        } else if (def.multiline === true) {
          campo.tipo = 'texto-longo';
        }
        campos.push(campo);
      }
    } else if (v.tipo === 'choice') {
      campos.push({ nome: v.nome, tipo: 'escolha', opcoes: opcoesDeEscolha(v.params.values) });
    }
  }
  return campos;
}

// ---------------------------------------------------------------------------
// Preenchimento pelo TextCDSP (Marco 21): o Inserir pergunta os campos e monta o texto (src/shared/preenchimento.js)
// ---------------------------------------------------------------------------

const TIPOS_DE_CAMPO_PREENCHIVEIS = [undefined, 'text', 'choice', 'list'];

// "escreva_sua_ideia_central" → "Escreva sua ideia central".
function rotuloDoNome(nome) {
  const texto = String(nome).replace(/[_-]+/g, ' ').trim();
  return texto ? texto[0].toUpperCase() + texto.slice(1) : String(nome);
}

// O rótulo de um campo de formulário: o que vem antes de [[campo]] na mesma linha do layout ("Data da solicitação:").
function rotuloDoCampo(layout, campo) {
  for (const linha of String(layout || '').split(/\r?\n/)) {
    const marca = [...linha.matchAll(/\[\[\s*([^\][\s]+)\s*\]\]/g)].find((m) => m[1] === campo);
    if (!marca) continue;
    const posicao = marca.index;
    const antes = linha.slice(0, posicao).replace(/\[\[[^\]]*\]\]/g, ' ').replace(/[\s:–-]+$/u, '').trim();
    if (antes) return antes[0].toUpperCase() + antes.slice(1);
  }
  return rotuloDoNome(campo);
}

// O rótulo de uma escolha. Nos oficiais, as opções são "Não incluir: X" e "Incluir: X": o rótulo é X.
function rotuloDaEscolha(nome, rotulosDasOpcoes) {
  const restos = rotulosDasOpcoes.map((r) => {
    const i = r.indexOf(':');
    return i === -1 ? null : r.slice(i + 1).trim();
  });
  if (restos.length > 0 && restos[0] && restos.every((r) => r === restos[0])) return restos[0];
  return rotuloDoNome(nome);
}

/**
 * O que o TextCDSP precisa para preencher o atalho sozinho, ou { possivel: false } se ele usa algo que não sabe montar.
 * Sabe montar: formulário (campos de texto, texto longo e lista), escolha, data e área de transferência, todos
 * declarados no próprio atalho. Não sabe: echo, random, variáveis globais, um valor que cita outra variável.
 * Os textos das opções ficam aqui (processo principal); a janela só recebe os rótulos (camposParaAJanela).
 */
function descreverPreenchimento(variaveis, citadas) {
  const impossivel = { possivel: false, campos: [], areaDeTransferencia: [] };
  if (variaveis.length === 0) return impossivel;
  const locais = new Map(variaveis.map((v) => [v.nome, v]));
  if (citadas.some((c) => !locais.has(c.nome))) return impossivel;
  const campos = [];
  const areaDeTransferencia = [];
  for (const v of variaveis) {
    if (coletarTextos(v.params).some((t) => variaveisCitadas(t).length > 0)) return impossivel;
    if (v.tipo === 'date') continue;
    if (v.tipo === 'clipboard') {
      areaDeTransferencia.push(v.nome);
    } else if (v.tipo === 'choice') {
      const valores = Array.isArray(v.params.values) ? v.params.values : [];
      const opcoes = [];
      for (const opcao of valores) {
        const valor = ehObjeto(opcao) ? opcao.id : opcao;
        if (typeof valor !== 'string') return impossivel;
        opcoes.push({ rotulo: ehObjeto(opcao) && ehTextoNaoVazio(opcao.label) ? String(opcao.label) : valor, valor });
      }
      if (opcoes.length === 0) return impossivel;
      campos.push({ chave: v.nome, tipo: 'escolha', rotulo: rotuloDaEscolha(v.nome, opcoes.map((o) => o.rotulo)), opcoes });
    } else if (v.tipo === 'form') {
      const declarados = ehObjeto(v.params.fields) ? v.params.fields : {};
      for (const nome of v.layoutCampos) {
        const def = ehObjeto(declarados[nome]) ? declarados[nome] : {};
        if (!TIPOS_DE_CAMPO_PREENCHIVEIS.includes(def.type)) return impossivel;
        const campo = { chave: `${v.nome}.${nome}`, tipo: 'texto', rotulo: rotuloDoCampo(v.params.layout, nome), padrao: typeof def.default === 'string' ? def.default : '' };
        if (def.type === 'choice' || def.type === 'list') {
          if (!Array.isArray(def.values) || def.values.length === 0 || def.values.some((x) => typeof x !== 'string')) return impossivel;
          campo.tipo = 'lista';
          campo.opcoes = def.values.map((x) => ({ rotulo: x, valor: x }));
        } else if (def.multiline === true) {
          campo.tipo = 'texto-longo';
        }
        campos.push(campo);
      }
    } else {
      return impossivel; // echo, random
    }
  }
  return { possivel: true, campos, areaDeTransferencia };
}

// "texto" (sem variáveis), "formatado" (html ou markdown), "formulario", "escolha", "data" ou "misto".
// Formulário, escolha e formatação são os tipos principais: um só dá o próprio nome e dois ou mais
// dão "misto". Uma data ao lado deles é secundária e não conta; uma data sozinha dá "data".
function classificarTipo(formatoSaida, variaveis) {
  const principais = [];
  if (variaveis.some((v) => v.tipo === 'form')) principais.push('formulario');
  if (variaveis.some((v) => v.tipo === 'choice')) principais.push('escolha');
  if (formatoSaida === 'html' || formatoSaida === 'markdown') principais.push('formatado');
  if (principais.length > 1) return 'misto';
  if (principais.length === 1) return principais[0];
  if (variaveis.length === 0) return 'texto';
  return variaveis.every((v) => v.tipo === 'date') ? 'data' : 'misto';
}

// ---------------------------------------------------------------------------
// Validação de cada match
// ---------------------------------------------------------------------------

function validarMatch(item, lido, globais, problemas, contexto) {
  const { dados, no, linha } = item;
  const arquivo = lido.arquivo;
  const erro = (regra, mensagem, l = linha) => problemas.erros.push({ arquivo, linha: l ?? null, regra, mensagem });
  const aviso = (regra, mensagem, l = linha) => problemas.avisos.push({ arquivo, linha: l ?? null, regra, mensagem });
  const linhaDaChave = (chave) => {
    const par = parDe(no, chave);
    return par ? lido.linhaDe(par.key) : linha;
  };

  if (!ehObjeto(dados)) {
    erro('estrutura', 'Há um snippet fora do formato: cada um precisa ter atalho ("trigger"), nome ("label") e texto ("replace" ou "html").');
    return;
  }

  // Trigger
  const proibidas = CHAVES_TRIGGER_PROIBIDAS.filter((c) => c in dados);
  for (const chave of proibidas) {
    erro('trigger-ausente', `Há um snippet que usa "${chave}", um recurso que o TextCDSP não aceita. Use um único atalho por snippet (por exemplo, trigger: "/cont").`, linhaDaChave(chave));
  }
  let trigger = null;
  if (!('trigger' in dados)) {
    // Se havia uma chave proibida, a mensagem dela já explica.
    if (proibidas.length === 0) erro('trigger-ausente', 'Há um snippet sem atalho (falta o "trigger", por exemplo trigger: "/cont").');
  } else if (typeof dados.trigger !== 'string' || dados.trigger === '') {
    erro('trigger-ausente', 'Há um snippet com o atalho em branco. Informe o atalho (por exemplo, /cont).', linhaDaChave('trigger'));
  } else {
    trigger = dados.trigger;
    if (!PADRAO_TRIGGER.test(trigger)) {
      erro('trigger-formato', `O atalho ${trigger} não pode ser usado. Ele precisa começar com ${TEXTO_PREFIXOS_TRIGGER} e ter de 2 a 30 letras minúsculas sem acento ou números (por exemplo, ${exemplosDeAtalho('cont')}).`, linhaDaChave('trigger'));
    }
  }
  // Sujeito das mensagens: "O atalho /cont" ou, sem atalho, "Um snippet".
  const oAtalho = trigger ? `O atalho ${trigger}` : 'Um snippet';
  const doAtalho = trigger ? `do atalho ${trigger}` : 'de um snippet';

  // Label
  if (!ehTextoNaoVazio(dados.label)) {
    erro('label', `${oAtalho} está sem nome ("label"). O nome é o que aparece na lista e na busca.`);
  }

  // Saída
  const presentes = CHAVES_SAIDA.filter((c) => c in dados);
  let formato = null;
  let saida = '';
  if (presentes.length === 0) {
    erro('saida', `${oAtalho} está sem texto (falta "replace" ou "html").`);
  } else if (presentes.length > 1) {
    erro('saida', `${oAtalho} tem mais de um texto (${presentes.join(' e ')}). Deixe só um.`);
  } else {
    formato = presentes[0];
    const valor = dados[formato];
    if (valor !== null && typeof valor === 'object') {
      erro('saida', `O texto ${doAtalho} está num formato que o TextCDSP não entende ("${formato}" precisa ser um texto).`, linhaDaChave(formato));
    } else {
      saida = valor === null || valor === undefined ? '' : String(valor);
      if (saida.trim() === '') {
        aviso('texto-vazio', `${oAtalho} está sem texto. Escreva o texto que ele vai inserir.`, linhaDaChave(formato));
      }
      // Aspas e símbolos gravados como código ("&ldquo;" aparecendo no texto, em vez de “): defeito de colar antigo.
      if ((formato === 'html' && htmlTemEntidadeLiteral(saida)) || (formato === 'replace' && temEntidadeLiteral(saida))) {
        aviso('simbolo-como-texto', `O texto ${doAtalho} tem aspas ou símbolos escritos como código (por exemplo, "&ldquo;" no lugar de “). Corrija o texto.`, linhaDaChave(formato));
      }
      // Só o que a lista de formatacao.js permite (tags, atributos e estilos). `markdown` não é conferido.
      if (formato === 'html') {
        for (const problema of conferirHtml(saida)) {
          erro('html-nao-permitido', `O texto ${doAtalho} tem uma formatação que o TextCDSP não aceita: ${problema.mensagem}.`, linhaDaChave('html'));
        }
      }
    }
  }

  // Variáveis do match
  const brutas = dados.vars === undefined || dados.vars === null ? [] : dados.vars;
  const variaveis = [];
  if (!Array.isArray(brutas)) {
    erro('estrutura', `As variáveis ${doAtalho} precisam ser uma lista ("vars").`, linhaDaChave('vars'));
  } else {
    const parVars = parDe(no, 'vars');
    const nosVars = parVars && isSeq(parVars.value) ? parVars.value.items : [];
    brutas.forEach((bruta, i) => {
      const descricao = validarVariavel(bruta, arquivo, lido.linhaDe(nosVars[i]) ?? linha, problemas);
      if (descricao) variaveis.push(descricao);
    });
  }

  // O valor de uma opção (variável "choice") entra no html SEM escape (ESPANSO-NOTAS P14), então também é html e
  // segue a mesma lista. É um pedaço de html: pode abrir ou fechar um <p> que o texto em volta fecha ou abre.
  if (formato === 'html') {
    for (const v of variaveis) {
      if (v.tipo !== 'choice' || !Array.isArray(v.params.values)) continue;
      for (const opcao of v.params.values) {
        const valor = ehObjeto(opcao) ? opcao.id : opcao;
        if (typeof valor !== 'string') continue;
        const rotulo = ehObjeto(opcao) && ehTextoNaoVazio(opcao.label) ? opcao.label : valor.slice(0, 30);
        for (const problema of conferirHtml(valor)) {
          erro('html-nao-permitido', `A opção "${rotulo}" ${doAtalho} tem uma formatação que o TextCDSP não aceita: ${problema.mensagem}.`, v.linha);
        }
      }
    }
  }

  // Uso das variáveis: na saída e dentro dos params das outras variáveis.
  const locais = new Map(variaveis.map((v) => [v.nome, v]));
  const citadas = variaveisCitadas(saida);
  const usadas = new Set(citadas.map((c) => c.nome));
  for (const v of variaveis) {
    for (const texto of coletarTextos(v.params)) {
      for (const c of variaveisCitadas(texto)) if (c.nome !== v.nome) usadas.add(c.nome);
    }
  }
  for (const c of citadas) {
    const definida = locais.get(c.nome) || globais.get(c.nome);
    if (!definida) {
      erro('var-indefinida', `O texto ${doAtalho} tem um campo, {{${c.completo}}}, que não existe. Apague esse trecho.`);
    } else if (definida.tipo === 'form' && c.campo !== null && !definida.layoutCampos.includes(c.campo)) {
      erro('form-campo', `O texto ${doAtalho} usa o campo "${c.campo}", que não existe no formulário dele. Apague esse trecho.`);
    }
  }
  for (const v of variaveis) {
    if (!usadas.has(v.nome)) {
      aviso('var-nao-usada', `${oAtalho} tem a variável "${v.nome}", mas o texto não a usa.`, v.linha);
    }
  }
  usadas.forEach((nome) => contexto.usadas.add(nome));

  if (trigger === null) return;
  contexto.triggers.push({ trigger, arquivo, linha: linhaDaChave('trigger') });
  contexto.snippets.push({
    arquivo,
    pasta: pastaDe(arquivo),
    categoria: lido.categoria,
    trigger,
    label: ehTextoNaoVazio(dados.label) ? dados.label : '',
    tipo: classificarTipo(formato, variaveis),
    campos: descreverCampos(variaveis),
    preview: montarPreview(saida, formato),
    // Dados para a Biblioteca copiar o texto com as datas resolvidas e os campos como [campo].
    formato,
    saida,
    // Qualquer variável (campo, escolha, data, echo...): sem preenchimento, o Inserir só aceita formatado sem nenhuma.
    temVariaveis: variaveis.length > 0,
    // Marco 21: as variáveis que o TextCDSP sabe preencher (o Inserir pergunta os campos). Só no processo principal.
    preenchimento: descreverPreenchimento(variaveis, citadas),
    datas: variaveis
      .filter((v) => v.tipo === 'date' && ehTextoNaoVazio(v.params.format))
      .map((v) => ({ nome: v.nome, formato: v.params.format, offset: Number(v.params.offset) || 0 })),
  });
}

// ---------------------------------------------------------------------------
// Conflitos entre triggers
// ---------------------------------------------------------------------------

function verificarConflitosOficiais(triggers, problemas) {
  const primeiro = new Map();
  for (const t of triggers) {
    const anterior = primeiro.get(t.trigger);
    if (anterior) {
      problemas.erros.push({
        arquivo: t.arquivo,
        linha: t.linha,
        regra: 'trigger-duplicado',
        mensagem: `O atalho ${t.trigger} já existe ${lugarDe(anterior.arquivo)}. Cada atalho só pode existir uma vez: troque um deles.`,
        // Estrutura para quem precisa saber quem conflita com quem (Biblioteca): [o primeiro, o repetido].
        triggers: [anterior.trigger, t.trigger],
        arquivos: [anterior.arquivo, t.arquivo],
      });
    } else {
      primeiro.set(t.trigger, t);
    }
  }

  // Prefixo: só entre atalhos distintos e no formato válido (os inválidos já geram trigger-formato).
  const unicos = [...primeiro.values()].filter((t) => PADRAO_TRIGGER.test(t.trigger));
  for (const curto of unicos) {
    for (const longo of unicos) {
      if (longo.trigger.length > curto.trigger.length && longo.trigger.startsWith(curto.trigger)) {
        problemas.erros.push({
          arquivo: curto.arquivo,
          linha: curto.linha,
          regra: 'trigger-prefixo',
          mensagem: `O atalho ${curto.trigger} (${lugarDe(curto.arquivo)}) é o começo de ${longo.trigger} (${lugarDe(longo.arquivo)}): ao digitar ${longo.trigger}, o ${curto.trigger} entra antes e o ${longo.trigger} nunca funciona. Troque um dos dois.`,
          // [o curto, o longo]
          triggers: [curto.trigger, longo.trigger],
          arquivos: [curto.arquivo, longo.arquivo],
        });
      }
    }
  }
}

function verificarConflitosPessoais(triggersOficiais, triggersPessoais, problemas) {
  for (const p of triggersPessoais) {
    for (const o of triggersOficiais) {
      let mensagem = null;
      if (p.trigger === o.trigger) {
        mensagem = `O seu atalho pessoal ${p.trigger} é igual a um atalho oficial (${lugarDe(o.arquivo)}). Só um deles vai funcionar: troque o seu na Biblioteca.`;
      } else if (o.trigger.startsWith(p.trigger)) {
        mensagem = `O seu atalho pessoal ${p.trigger} é o começo do atalho oficial ${o.trigger} (${lugarDe(o.arquivo)}): ao digitar ${o.trigger}, o seu entra antes e o oficial não funciona. Troque o seu na Biblioteca.`;
      } else if (p.trigger.startsWith(o.trigger)) {
        mensagem = `O atalho oficial ${o.trigger} (${lugarDe(o.arquivo)}) é o começo do seu atalho pessoal ${p.trigger}: ao digitar ${p.trigger}, o oficial entra antes e o seu não funciona. Troque o seu na Biblioteca.`;
      }
      if (mensagem) {
        problemas.avisos.push({ arquivo: p.arquivo, linha: p.linha, regra: 'conflito-pessoal', mensagem });
      }
    }
  }
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------

/**
 * Valida uma biblioteca de snippets.
 * @param {{nome: string, conteudo: string}[]} arquivos Arquivos oficiais.
 * @param {{pessoais?: {nome: string, conteudo: string}[]}} [opcoes]
 *   Arquivos pessoais: só entram na checagem de conflitos (sempre aviso "conflito-pessoal", nunca erro)
 *   e não são listados em `snippets`. Um pessoal com YAML inválido gera o aviso "pessoal-invalido".
 * @returns {{erros: object[], avisos: object[], snippets: object[]}}
 */
function validarBiblioteca(arquivos, opcoes = {}) {
  const problemas = { erros: [], avisos: [] };
  const contexto = { triggers: [], snippets: [], usadas: new Set() };

  // Subpastas só até NIVEIS_MAXIMOS_DE_PASTA níveis. O arquivo continua sendo validado (para os outros
  // erros também aparecerem), mas o erro impede a aplicação da pasta inteira.
  for (const arquivo of arquivos || []) {
    const niveis = niveisDePasta(arquivo.nome);
    if (niveis > NIVEIS_MAXIMOS_DE_PASTA) {
      problemas.erros.push({
        arquivo: arquivo.nome,
        linha: null,
        regra: 'caminho-profundo',
        mensagem: `O arquivo "${arquivo.nome}" está dentro de ${niveis} pastas, e o máximo é ${NIVEIS_MAXIMOS_DE_PASTA} (por exemplo, Medicamentos/Recursos/Agravos/agravo.yml). Mova-o para uma pasta mais próxima do início.`,
      });
    }
  }

  // Lê todos os arquivos antes de validar, para que global_vars de um arquivo valham nos demais.
  const lidos = (arquivos || []).map((arquivo) => lerArquivo(arquivo, problemas, true));

  const globais = new Map();
  const globaisDeclaradas = [];
  for (const lido of lidos) {
    for (const g of lido.globalVars) {
      const descricao = validarVariavel(g.dados, lido.arquivo, g.linha, problemas);
      if (!descricao) continue;
      if (globais.has(descricao.nome)) {
        problemas.erros.push({ arquivo: lido.arquivo, linha: g.linha, regra: 'estrutura', mensagem: `A variável global "${descricao.nome}" foi criada mais de uma vez.` });
      } else {
        globais.set(descricao.nome, descricao);
        globaisDeclaradas.push({ ...descricao, arquivo: lido.arquivo });
      }
    }
  }

  for (const lido of lidos) {
    for (const item of lido.matches) validarMatch(item, lido, globais, problemas, contexto);
  }

  // Uma global citada nos params de outra global também conta como usada.
  for (const g of globaisDeclaradas) {
    for (const texto of coletarTextos(g.params)) {
      for (const c of variaveisCitadas(texto)) if (c.nome !== g.nome) contexto.usadas.add(c.nome);
    }
  }
  for (const g of globaisDeclaradas) {
    if (!contexto.usadas.has(g.nome)) {
      problemas.avisos.push({ arquivo: g.arquivo, linha: g.linha, regra: 'var-nao-usada', mensagem: `A variável global "${g.nome}" não é usada por nenhum snippet.` });
    }
  }

  verificarConflitosOficiais(contexto.triggers, problemas);

  // Pessoais: só para conflitos.
  const triggersPessoais = [];
  for (const arquivo of (opcoes && opcoes.pessoais) || []) {
    const lido = lerArquivo(arquivo, problemas, false);
    for (const item of lido.matches) {
      if (ehObjeto(item.dados) && typeof item.dados.trigger === 'string' && item.dados.trigger !== '') {
        const par = parDe(item.no, 'trigger');
        triggersPessoais.push({ trigger: item.dados.trigger, arquivo: arquivo.nome, linha: par ? lido.linhaDe(par.key) : item.linha });
      }
    }
  }
  verificarConflitosPessoais(contexto.triggers, triggersPessoais, problemas);

  return { erros: problemas.erros, avisos: problemas.avisos, snippets: contexto.snippets };
}

module.exports = {
  validarBiblioteca,
  htmlParaTexto,
  PREFIXOS_TRIGGER,
  TEXTO_PREFIXOS_TRIGGER,
  TEXTO_FORMATO_TRIGGER,
  exemplosDeAtalho,
  PADRAO_TRIGGER,
  NIVEIS_MAXIMOS_DE_PASTA,
  TIPOS_VAR_PERMITIDOS,
};
