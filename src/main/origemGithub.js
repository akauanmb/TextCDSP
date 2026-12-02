'use strict';

// Origem das versões novas do aplicativo: o último Release do GitHub (Marco 13).
// Usada na procura automática (duas vezes por dia, src/main/index.js) e quando a pessoa clica em "Analisar" ou em
// "Instalar". O instalador só é baixado depois de a pessoa confirmar.
// A única rede do programa: api.github.com e os downloads do Release do repositório (src/shared/releaseGithub.js).
//
// `buscar` é injetado (net.fetch do Electron no app, um fetch falso nos testes). Nenhum dado da máquina ou da
// pessoa é enviado: só o User-Agent com a versão do programa, que o GitHub exige.

const fs = require('node:fs');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { URL_ULTIMO_RELEASE, lerRelease, escolherInstalador } = require('../shared/releaseGithub');
const { comTempoMaximo } = require('./aplicacaoOficiais');

const TEMPO_CONSULTA_MS = 20000;
const TEMPO_DOWNLOAD_MS = 10 * 60 * 1000;
const LIMITE_INSTALADOR_BYTES = 300 * 1024 * 1024;
const LIMITE_VERSAO_JSON_BYTES = 64 * 1024;

// Textos para a tela, sem jargão (nada de "GitHub", "HTTP", "Release" ou "sha256"). O detalhe técnico vai para o log.
const MENSAGEM_SEM_CONEXAO = 'Não foi possível se conectar ao servidor de atualizações. Confira se a internet está funcionando. Se estiver, a rede pode estar bloqueando o acesso: avise a TI. O TextCDSP continua funcionando normalmente.';
const MENSAGEM_SERVIDOR = 'O servidor de atualizações não respondeu como esperado. Tente de novo mais tarde.';
const MENSAGEM_LIMITE = 'Muitas buscas por atualização em pouco tempo. Tente de novo daqui a uma hora.';
const MENSAGEM_PUBLICACAO_COM_PROBLEMA = 'A versão nova foi publicada com um problema e não pode ser instalada. Avise o responsável pelo TextCDSP.';
const MENSAGEM_DOWNLOAD_FALHOU = 'O download da atualização falhou. Tente de novo mais tarde. Nada foi instalado.';
// O endereço do último Release não existe (404): o repositório foi renomeado, ficou privado ou o Release foi apagado.
// Não é "está tudo em dia": sem este aviso, todos os programas parariam de receber versões sem ninguém perceber.
const MENSAGEM_SEM_RELEASE = 'Não foi possível encontrar as atualizações do TextCDSP. Avise o responsável pelo TextCDSP.';

// Erro com texto pronto para a tela (em português).
class ErroOrigem extends Error {
  constructor(mensagemUsuario) {
    super(mensagemUsuario);
    this.mensagemUsuario = mensagemUsuario;
  }
}

function erroDeStatus(status, quando404) {
  if (status === 404) return new ErroOrigem(quando404);
  if (status === 403 || status === 429) return new ErroOrigem(MENSAGEM_LIMITE);
  return new ErroOrigem(MENSAGEM_SERVIDOR);
}

function criarOrigemGithub({ buscar, log, versaoAtual }) {
  const cabecalhos = (accept) => ({ Accept: accept, 'User-Agent': `TextCDSP/${versaoAtual}` });

  async function pegar(url, accept, quando404, sinal) {
    let resposta;
    try {
      resposta = await buscar(url, { headers: cabecalhos(accept), signal: sinal || AbortSignal.timeout(TEMPO_CONSULTA_MS) });
    } catch (erro) {
      log.aviso(`Falha de rede ao consultar o GitHub: ${erro && erro.message}`);
      throw new ErroOrigem(MENSAGEM_SEM_CONEXAO);
    }
    if (!resposta.ok) {
      log.aviso(`O GitHub respondeu ${resposta.status} para ${url}`);
      throw erroDeStatus(resposta.status, quando404);
    }
    return resposta;
  }

  async function lerTexto(resposta, limite) {
    let texto;
    try {
      texto = await resposta.text();
    } catch {
      throw new ErroOrigem(MENSAGEM_SEM_CONEXAO);
    }
    if (texto.length > limite) {
      log.aviso(`O GitHub devolveu ${texto.length} caracteres, mais que o limite de ${limite}`);
      throw new ErroOrigem(MENSAGEM_SERVIDOR);
    }
    return texto;
  }

  /**
   * Lê o último Release e o versao.json anexado a ele.
   * @returns {Promise<{texto: string, confirmar: (info: object) => Promise<object>}>}
   */
  async function lerVersao() {
    let respostaRelease;
    try {
      respostaRelease = await pegar(URL_ULTIMO_RELEASE, 'application/vnd.github+json', MENSAGEM_SEM_RELEASE);
    } catch (erro) {
      if (erro instanceof ErroOrigem && erro.mensagemUsuario === MENSAGEM_SEM_RELEASE) {
        log.aviso('O endereço das atualizações não foi encontrado (404): o repositório foi renomeado, ficou privado ou não há Release publicado. Os programas não vão receber versões novas até isso ser resolvido');
      }
      throw erro;
    }
    let json;
    try {
      json = JSON.parse(await lerTexto(respostaRelease, 5 * 1024 * 1024));
    } catch (erro) {
      if (erro instanceof ErroOrigem) throw erro;
      log.aviso('A resposta do GitHub sobre o último Release não é um JSON');
      throw new ErroOrigem(MENSAGEM_SERVIDOR);
    }
    const release = lerRelease(json);
    if (!release.ok) {
      log.aviso(`Release com problema: ${release.mensagem}`);
      throw new ErroOrigem(release.mensagem === 'A resposta do GitHub veio num formato inesperado.' ? MENSAGEM_SERVIDOR : MENSAGEM_PUBLICACAO_COM_PROBLEMA);
    }
    for (const aviso of release.avisos) log.aviso(aviso);

    const respostaVersao = await pegar(release.urlVersaoJson, 'application/octet-stream', MENSAGEM_PUBLICACAO_COM_PROBLEMA);
    const texto = await lerTexto(respostaVersao, LIMITE_VERSAO_JSON_BYTES);

    // Depois que o atualizador leu o versao.json: o instalador anunciado precisa estar anexado ao Release.
    async function confirmar(info) {
      const escolha = escolherInstalador(release, info);
      if (!escolha.ok) {
        log.aviso(`Release com problema: ${escolha.mensagem}`);
        return { ok: false, mensagem: MENSAGEM_PUBLICACAO_COM_PROBLEMA };
      }
      return { ok: true, extra: { urlInstalador: escolha.instalador.url, tamanho: escolha.instalador.tamanho } };
    }
    return { texto, confirmar };
  }

  /**
   * Baixa o instalador para `destino`. Recusa se passar do limite ou se o tamanho final não for o do anexo.
   */
  async function baixar(url, destino, tamanhoEsperado) {
    if (tamanhoEsperado > LIMITE_INSTALADOR_BYTES) {
      log.aviso(`O instalador anunciado tem ${tamanhoEsperado} bytes, mais que o limite de ${LIMITE_INSTALADOR_BYTES}`);
      throw new ErroOrigem(MENSAGEM_PUBLICACAO_COM_PROBLEMA);
    }
    const controle = new AbortController();
    // O prazo curto vale só até chegarem os cabeçalhos; o download em si tem o dele (comTempoMaximo, abaixo).
    const esperaCabecalhos = setTimeout(() => controle.abort(), TEMPO_CONSULTA_MS);
    let resposta;
    try {
      resposta = await pegar(url, 'application/octet-stream', MENSAGEM_PUBLICACAO_COM_PROBLEMA, controle.signal);
    } finally {
      clearTimeout(esperaCabecalhos);
    }
    if (!resposta.body) {
      log.aviso('O GitHub não devolveu o conteúdo do instalador');
      throw new ErroOrigem(MENSAGEM_DOWNLOAD_FALHOU);
    }

    let total = 0;
    const contador = new Transform({
      transform(parte, _codificacao, pronto) {
        total += parte.length;
        if (total > LIMITE_INSTALADOR_BYTES) {
          log.aviso(`O download do instalador passou de ${LIMITE_INSTALADOR_BYTES} bytes e foi cancelado`);
          pronto(new ErroOrigem(MENSAGEM_DOWNLOAD_FALHOU));
        } else pronto(null, parte);
      },
    });
    try {
      await comTempoMaximo(pipeline(Readable.fromWeb(resposta.body), contador, fs.createWriteStream(destino), { signal: controle.signal }), TEMPO_DOWNLOAD_MS);
    } catch (erro) {
      controle.abort();
      if (erro instanceof ErroOrigem) throw erro;
      if (erro && erro.code === 'ETIMEDOUT') throw new ErroOrigem('O download da atualização demorou demais e foi cancelado. Tente de novo com uma internet mais estável. Nada foi instalado.');
      log.aviso(`O download do instalador foi interrompido: ${erro && erro.message}`);
      throw new ErroOrigem('O download da atualização foi interrompido. Tente de novo. Nada foi instalado.');
    }
    if (tamanhoEsperado && total !== tamanhoEsperado) {
      log.aviso(`O instalador baixado tem ${total} bytes, mas o Release anuncia ${tamanhoEsperado}`);
      throw new ErroOrigem(MENSAGEM_DOWNLOAD_FALHOU);
    }
  }

  return {
    // O sha256 do versao.json é obrigatório para o GitHub: sem ele o instalador não seria conferido.
    exigeSha256: true,
    lerVersao,
    obterInstalador: (alvo, destino) => baixar(alvo.urlInstalador, destino, alvo.tamanho),
    mensagemFalhaAoObter: (erro) => (erro && erro.mensagemUsuario) || MENSAGEM_DOWNLOAD_FALHOU,
  };
}

module.exports = { criarOrigemGithub, ErroOrigem, MENSAGEM_SEM_CONEXAO, MENSAGEM_PUBLICACAO_COM_PROBLEMA, MENSAGEM_SEM_RELEASE, LIMITE_INSTALADOR_BYTES };
