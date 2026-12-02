'use strict';

// Configurações do usuário em config.json. O caminho do arquivo vem por parâmetro
// (quem decide é caminhos.js), o que permite testar com uma pasta temporária.

const fs = require('node:fs');
const path = require('node:path');

const PADROES = Object.freeze({
  fonteSnippets: '',
  // O intervaloSyncMin (da antiga sincronização periódica) saiu: os oficiais vêm no instalador e só mudam numa atualização.
  // Num config.json antigo a chave continua no arquivo, sem efeito.
  iniciarComWindows: true,
  modoAdmin: false,
  // Última versão nova da qual o usuário já foi avisado (Marco 7). Só o app grava; a janela não altera.
  versaoAvisada: '',
  // Hora (ISO) da última procura automática por versão nova (duas por dia, src/shared/agendaAtualizacao.js).
  // Só o app grava; a janela não altera.
  ultimaVerificacaoAtualizacao: '',
  // Ao minimizar a janela principal, ela vira um ícone flutuante (Marco 11). Desligado: minimiza para a barra de tarefas.
  minimizarParaIcone: true,
  // Painel rápido (Marco 20): os favoritos aparecem abertos? Começa recolhido; o painel lembra a escolha.
  // Só o app grava (canal do painel); a janela de configurações não altera.
  favoritosExpandidos: false,
  // Última posição do ícone flutuante, { x, y } em pixels de tela, ou null (usa o canto do monitor principal).
  // Só o app grava, ao soltar o ícone; a janela de configurações não altera.
  posicaoIcone: null,
});

// Uma posição válida é { x, y } com números inteiros. Qualquer outra coisa vira null.
function normalizarPosicao(valor) {
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) return null;
  const { x, y } = valor;
  return Number.isSafeInteger(x) && Number.isSafeInteger(y) ? { x, y } : null;
}

// Garante o tipo das chaves novas, mesmo que o arquivo tenha sido editado à mão: valor inválido volta ao padrão.
function normalizar(configuracao) {
  return {
    ...configuracao,
    minimizarParaIcone: typeof configuracao.minimizarParaIcone === 'boolean' ? configuracao.minimizarParaIcone : PADROES.minimizarParaIcone,
    favoritosExpandidos: configuracao.favoritosExpandidos === true,
    posicaoIcone: normalizarPosicao(configuracao.posicaoIcone),
  };
}

// Lê o arquivo e mescla com os padrões, para que chaves novas apareçam sozinhas.
// Arquivo ausente ou inválido devolve os padrões (o inválido é registrado, se houver `log`).
function ler(arquivo, log) {
  let texto;
  try {
    texto = fs.readFileSync(arquivo, 'utf8');
  } catch (erro) {
    if (erro.code !== 'ENOENT' && log) log.aviso(`Não foi possível ler ${arquivo}; usando os padrões`, erro);
    return { ...PADROES };
  }
  try {
    const dados = JSON.parse(texto.replace(/^﻿/, ''));
    if (dados === null || typeof dados !== 'object' || Array.isArray(dados)) {
      throw new Error('o conteúdo não é um objeto JSON');
    }
    return normalizar({ ...PADROES, ...dados });
  } catch (erro) {
    if (log) log.aviso(`${arquivo} está inválido; usando os padrões`, erro);
    return { ...PADROES };
  }
}

// Grava de forma atômica: escreve em <arquivo>.tmp e renomeia sobre o original.
// Se algo falhar, o arquivo anterior continua intacto. Devolve a configuração gravada.
function gravar(arquivo, configuracao) {
  const completa = normalizar({ ...PADROES, ...configuracao });
  const temporario = `${arquivo}.tmp`;
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  try {
    const descritor = fs.openSync(temporario, 'w');
    try {
      fs.writeSync(descritor, `${JSON.stringify(completa, null, 2)}\n`);
      fs.fsyncSync(descritor);
    } finally {
      fs.closeSync(descritor);
    }
    fs.renameSync(temporario, arquivo);
  } catch (erro) {
    try {
      fs.rmSync(temporario, { force: true });
    } catch {
      // a limpeza não pode esconder o erro original
    }
    throw erro;
  }
  return completa;
}

const MENSAGEM_NAO_SALVOU = 'Não foi possível salvar as configurações. Feche e abra a janela e tente de novo.';

// Confere o que veio da janela de configurações. Devolve { valor, erros }: `valor` só tem as chaves
// válidas que vieram em `entrada`, já normalizadas (texto sem espaços nas pontas).
function validarEntrada(entrada) {
  if (entrada === null || typeof entrada !== 'object' || Array.isArray(entrada)) {
    return { valor: {}, erros: [MENSAGEM_NAO_SALVOU] };
  }
  const valor = {};
  const erros = [];

  if ('fonteSnippets' in entrada) {
    if (typeof entrada.fonteSnippets === 'string') valor.fonteSnippets = entrada.fonteSnippets.trim();
    else erros.push(MENSAGEM_NAO_SALVOU);
  }
  for (const chave of ['iniciarComWindows', 'modoAdmin', 'minimizarParaIcone']) {
    if (chave in entrada) {
      if (typeof entrada[chave] === 'boolean') valor[chave] = entrada[chave];
      else erros.push(MENSAGEM_NAO_SALVOU);
    }
  }
  return { valor, erros };
}

module.exports = { PADROES, ler, gravar, validarEntrada, normalizarPosicao };
