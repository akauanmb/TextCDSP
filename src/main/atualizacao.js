'use strict';

// Nova versão do aplicativo (Marco 7, origem trocada no Marco 13). Sem atualização silenciosa: o app só AVISA
// quando há um instalador mais novo e, se a pessoa pedir, executa esse instalador.
//
// De ONDE vem a versão nova é da `origem`, passada a criarAtualizador:
//   - criarOrigemGithub (src/main/origemGithub.js): o último Release do GitHub. É a origem em uso.
//   - criarOrigemPasta (abaixo): a pasta compartilhada, <fonte>\_instalador\versao.json + <arquivo>.exe, que o
//     scripts/publicar.js também sabe gravar. [PASTA-COMPARTILHADA-DESATIVADA] Não é mais usada, mas continua aqui
//     para o caso de a escolha ser revogada. A subpasta _instalador nunca entra na aplicação dos snippets oficiais:
//     lerFonte ignora pastas iniciadas por "_".
//
// Contrato de uma origem:
//   exigeSha256                       true = sem sha256 no versao.json a versão não é oferecida
//   lerVersao()                       -> { texto, confirmar(info) } | null (nada publicado) | lança erro
//                                        `texto` é o versao.json; confirmar(info) -> { ok: true, extra } | { ok: false, mensagem }
//                                        (confere que o instalador anunciado existe; `extra` é guardado junto da versão)
//   obterInstalador(alvo, destino)    grava o .exe em `destino` (copiando ou baixando)
//   mensagemFalhaAoObter(erro)        texto para a pessoa quando obterInstalador falha
//
// A lógica de disco está aqui, sem Electron (os caminhos e as ações chegam por parâmetro), para testar com
// pastas temporárias. Notificação, menu e encerramento do app ficam em index.js e bandeja.js.

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { ehVersaoMaior } = require('../shared/semver');
const { lerVersaoJson } = require('../shared/versaoInstalador');
const { comTempoMaximo, descreverErroDeArquivo } = require('./aplicacaoOficiais');

const PASTA_INSTALADOR = '_instalador';
const ARQUIVO_VERSAO = 'versao.json';
const TEMPO_LEITURA_MS = 20000;
const TEMPO_COPIA_MS = 5 * 60 * 1000;

const MENSAGEM_SEM_SHA256 = 'A versão nova foi publicada com um problema e não pode ser instalada. Avise o responsável pelo TextCDSP.';
// Para a tela: o versao.json publicado tem um problema (o detalhe vai para o log).
const MENSAGEM_PUBLICACAO_COM_PROBLEMA = MENSAGEM_SEM_SHA256;

function hashDoArquivo(arquivo) {
  return new Promise((resolver, rejeitar) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(arquivo)
      .on('error', rejeitar)
      .on('data', (parte) => hash.update(parte))
      .on('end', () => resolver(hash.digest('hex')));
  });
}

async function ehArquivo(caminho) {
  try {
    return (await fsp.stat(caminho)).isFile();
  } catch {
    return false;
  }
}

async function ehPasta(caminho) {
  try {
    return (await fsp.stat(caminho)).isDirectory();
  } catch {
    return false;
  }
}

/**
 * [PASTA-COMPARTILHADA-DESATIVADA] Origem pela pasta compartilhada. Não é usada pelo index.js hoje.
 * @param {() => string} obterFonte  pasta-fonte atual (config.fonteSnippets)
 */
function criarOrigemPasta(obterFonte) {
  return {
    exigeSha256: false,

    async lerVersao() {
      const fonte = String(obterFonte() || '').trim();
      if (!fonte) return null;

      const pastaInstalador = path.join(fonte, PASTA_INSTALADOR);
      let texto;
      try {
        texto = await comTempoMaximo(fsp.readFile(path.join(pastaInstalador, ARQUIVO_VERSAO), 'utf8'), TEMPO_LEITURA_MS);
      } catch (erro) {
        // Sem versao.json com a pasta acessível = nada publicado. Pasta inacessível: o erro sobe, e quem chama
        // mantém o que já sabia (a aplicação dos oficiais já mostra que a pasta está offline).
        if (erro.code === 'ENOENT' && (await ehPasta(fonte))) return null;
        throw erro;
      }

      async function confirmar(info) {
        const origem = path.join(pastaInstalador, info.arquivo);
        if (!(await ehArquivo(origem))) {
          return { ok: false, mensagem: `A versão ${info.versao} está anunciada, mas ${info.arquivo} não está em ${PASTA_INSTALADOR}. Aviso adiado` };
        }
        return { ok: true, extra: { origem } };
      }
      return { texto, confirmar };
    },

    obterInstalador: (alvo, destino) => comTempoMaximo(fsp.copyFile(alvo.origem, destino), TEMPO_COPIA_MS),
    mensagemFalhaAoObter: (erro) => `Não foi possível copiar o instalador da pasta de snippets (${descreverErroDeArquivo(erro)}).`,
  };
}

const mensagemDoErro = (erro) => (erro && erro.mensagemUsuario) || descreverErroDeArquivo(erro);

/**
 * @param {object} p
 * @param {object} p.caminhos  de caminhos.js (usa `instalador`)
 * @param {object} p.log
 * @param {object} p.origem    de onde vem a versão nova (contrato no topo do arquivo)
 * @param {string} p.versaoAtual       app.getVersion()
 * @param {() => string} [p.obterVersaoAvisada]  última versão da qual a pessoa já foi avisada
 * @param {(disponivel: object|null) => void} [p.aoMudar]  a versão disponível mudou (null = nenhuma)
 * @param {(info: object) => void} [p.aoNovaVersao]  chamada UMA vez por versão nova; quem chama grava a versão avisada
 */
function criarAtualizador({ caminhos, log, origem, versaoAtual, obterVersaoAvisada = () => '', aoMudar = () => {}, aoNovaVersao = () => {} }) {
  let disponivel = null; // { versao, arquivo, notas, sha256, ...extra da origem }
  let emVerificacao = null;
  let ultimoAvisoDeLog = '';

  // O mesmo problema persistente (versao.json inválido, instalador faltando) não deve lotar o log a cada verificação.
  function avisarUmaVez(mensagem) {
    if (mensagem === ultimoAvisoDeLog) return;
    ultimoAvisoDeLog = mensagem;
    log.aviso(mensagem);
  }

  function definir(novo) {
    const mudou = (disponivel && disponivel.versao) !== (novo && novo.versao);
    disponivel = novo;
    if (mudou) {
      try {
        aoMudar(novo ? { ...novo } : null);
      } catch (erro) {
        log.aviso('Falha ao atualizar o menu com a nova versão', erro);
      }
    }
  }

  // O que a tela recebe de uma verificação.
  const resultado = (situacao, extra = {}) => ({ situacao, versaoAtual, versao: '', notas: '', mensagem: '', ...extra });

  async function executar() {
    let leitura;
    try {
      leitura = await origem.lerVersao();
    } catch (erro) {
      // Não derruba o que já se sabia: uma falha de rede ou de pasta não "desfaz" uma versão já anunciada.
      const mensagem = mensagemDoErro(erro);
      avisarUmaVez(`Não foi possível verificar a nova versão: ${mensagem}`);
      return resultado('erro', { mensagem });
    }
    if (!leitura) {
      definir(null);
      return resultado('atualizado');
    }

    const lido = lerVersaoJson(leitura.texto);
    if (!lido.ok) {
      avisarUmaVez(`${ARQUIVO_VERSAO} ignorado: ${lido.mensagem}`);
      return resultado('erro', { mensagem: MENSAGEM_PUBLICACAO_COM_PROBLEMA });
    }
    const { info } = lido;
    if (!ehVersaoMaior(info.versao, versaoAtual)) {
      definir(null);
      return resultado('atualizado');
    }

    if (origem.exigeSha256 && !info.sha256) {
      avisarUmaVez(`A versão ${info.versao} não foi oferecida: o ${ARQUIVO_VERSAO} publicado não tem sha256 (publique de novo com npm run publicar)`);
      definir(null);
      return resultado('erro', { versao: info.versao, mensagem: MENSAGEM_SEM_SHA256 });
    }

    const confirmacao = await leitura.confirmar(info);
    if (!confirmacao.ok) {
      avisarUmaVez(confirmacao.mensagem);
      definir(null);
      return resultado('erro', { versao: info.versao, mensagem: confirmacao.mensagem });
    }
    ultimoAvisoDeLog = '';

    const primeiraVez = !disponivel || disponivel.versao !== info.versao;
    definir({ ...info, ...confirmacao.extra });
    if (primeiraVez) log.info(`Nova versão do TextCDSP disponível: ${info.versao} (instalada: ${versaoAtual})`);
    if (info.versao !== obterVersaoAvisada()) {
      try {
        aoNovaVersao({ ...info });
      } catch (erro) {
        log.aviso('Falha ao avisar sobre a nova versão', erro);
      }
    }
    return resultado('disponivel', { versao: info.versao, notas: info.notas });
  }

  // Sem verificações simultâneas: se já há uma rodando, devolve a mesma.
  function verificar() {
    if (emVerificacao) return emVerificacao;
    emVerificacao = executar()
      .catch((erro) => {
        log.aviso(`Não foi possível verificar a nova versão: ${mensagemDoErro(erro)}`);
        return resultado('erro', { mensagem: (erro && erro.mensagemUsuario) || 'Não foi possível procurar atualizações agora. Tente de novo mais tarde.' });
      })
      .finally(() => {
        emVerificacao = null;
      });
    return emVerificacao;
  }

  /**
   * Prepara o instalador para executar: confere de novo a origem, obtém o .exe em cache\instalador\ e confere o
   * sha256 da CÓPIA (é ela que será executada, então nada pode trocar o arquivo entre a conferência e a execução).
   * @returns {Promise<{ok: true, caminho: string, versao: string} | {ok: false, mensagem: string}>}
   */
  async function prepararInstalacao() {
    const verificacao = await verificar();
    if (!disponivel) {
      return { ok: false, mensagem: verificacao.situacao === 'erro' && verificacao.mensagem ? verificacao.mensagem : 'Você já está na versão mais recente.' };
    }
    const alvo = { ...disponivel };
    const destino = path.join(caminhos.instalador, alvo.arquivo);
    const parcial = `${destino}.parcial`;
    try {
      await fsp.rm(caminhos.instalador, { recursive: true, force: true });
      await fsp.mkdir(caminhos.instalador, { recursive: true });
      await origem.obterInstalador(alvo, parcial);
      if (alvo.sha256) {
        const real = await hashDoArquivo(parcial);
        if (real !== alvo.sha256) {
          log.erro(`O instalador ${alvo.arquivo} não confere com o sha256 publicado (esperado ${alvo.sha256}, obtido ${real}); não será executado`);
          await fsp.rm(caminhos.instalador, { recursive: true, force: true });
          return { ok: false, mensagem: 'O arquivo da atualização chegou diferente do original e, por segurança, não foi instalado. Tente de novo mais tarde. Se continuar, avise o responsável pelo TextCDSP.' };
        }
      } else if (origem.exigeSha256) {
        // Já barrado em verificar(); aqui é só a segunda trava.
        log.erro(`${ARQUIVO_VERSAO} sem sha256: o instalador ${alvo.arquivo} não será executado`);
        await fsp.rm(caminhos.instalador, { recursive: true, force: true });
        return { ok: false, mensagem: MENSAGEM_SEM_SHA256 };
      } else {
        log.aviso(`${ARQUIVO_VERSAO} sem sha256: o instalador ${alvo.arquivo} será executado sem conferência de integridade`);
      }
      await fsp.rename(parcial, destino);
    } catch (erro) {
      log.erro('Não foi possível preparar o instalador', erro);
      await fsp.rm(caminhos.instalador, { recursive: true, force: true }).catch(() => {});
      return { ok: false, mensagem: origem.mensagemFalhaAoObter(erro) };
    }
    return { ok: true, caminho: destino, versao: alvo.versao };
  }

  // Na inicialização: o instalador da vez anterior não serve mais (nem pode ficar ocupando 100 MB).
  async function limparInstaladorLocal() {
    try {
      await fsp.rm(caminhos.instalador, { recursive: true, force: true });
    } catch (erro) {
      log.aviso('Não foi possível apagar o instalador antigo de cache\\instalador', erro);
    }
  }

  return {
    verificar,
    prepararInstalacao,
    limparInstaladorLocal,
    disponivel: () => (disponivel ? { ...disponivel } : null),
  };
}

module.exports = { criarAtualizador, criarOrigemPasta, PASTA_INSTALADOR, ARQUIVO_VERSAO };
