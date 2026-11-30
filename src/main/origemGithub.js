'use strict';

// Origem das versões novas do aplicativo: o último Release do GitHub (Marco 13).
// Só é usada quando a pessoa clica em "Analisar" (ou em "Instalar"): nenhuma consulta em segundo plano.
// A única rede do programa: api.github.com e os downloads do Release do repositório (src/shared/releaseGithub.js).
//
// `buscar` é injetado (net.fetch do Electron no app, um fetch falso nos testes). Nenhum dado da máquina ou da
// pessoa é enviado: só o User-Agent com a versão do programa, que o GitHub exige.

const fs = require('node:fs');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { URL_ULTIMO_RELEASE, lerRelease, escolherInstalador } = require('../shared/releaseGithub');
const { comTempoMaximo } = require('./sincronizacao');

const TEMPO_CONSULTA_MS = 20000;
const TEMPO_DOWNLOAD_MS = 10 * 60 * 1000;
const LIMITE_INSTALADOR_BYTES = 300 * 1024 * 1024;
const LIMITE_VERSAO_JSON_BYTES = 64 * 1024;

const MENSAGEM_SEM_CONEXAO = 'Não foi possível falar com o GitHub. Confira a internet e tente de novo.';

// Erro com texto pronto para a tela (em português).
class ErroOrigem extends Error {
  constructor(mensagemUsuario) {
    super(mensagemUsuario);
    this.mensagemUsuario = mensagemUsuario;
  }
}

function erroDeStatus(status, quando404) {
  if (status === 404) return new ErroOrigem(quando404);
  if (status === 403 || status === 429) return new ErroOrigem('O GitHub limitou as consultas deste computador. Tente de novo daqui a uma hora.');
  return new ErroOrigem(`O GitHub respondeu com o erro HTTP ${status}.`);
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
    if (!resposta.ok) throw erroDeStatus(resposta.status, quando404);
    return resposta;
  }

  async function lerTexto(resposta, limite) {
    let texto;
    try {
      texto = await resposta.text();
    } catch {
      throw new ErroOrigem(MENSAGEM_SEM_CONEXAO);
    }
    if (texto.length > limite) throw new ErroOrigem('O GitHub devolveu um arquivo grande demais para ser um versao.json.');
    return texto;
  }

  /**
   * Lê o último Release e o versao.json anexado a ele.
   * @returns {Promise<{texto: string, confirmar: (info: object) => Promise<object>}>}
   */
  async function lerVersao() {
    const respostaRelease = await pegar(URL_ULTIMO_RELEASE, 'application/vnd.github+json', 'Ainda não há nenhuma versão publicada.');
    let json;
    try {
      json = JSON.parse(await lerTexto(respostaRelease, 5 * 1024 * 1024));
    } catch (erro) {
      if (erro instanceof ErroOrigem) throw erro;
      throw new ErroOrigem('A resposta do GitHub veio num formato inesperado.');
    }
    const release = lerRelease(json);
    if (!release.ok) throw new ErroOrigem(release.mensagem);
    for (const aviso of release.avisos) log.aviso(aviso);

    const respostaVersao = await pegar(release.urlVersaoJson, 'application/octet-stream', 'O versao.json do Release não foi encontrado.');
    const texto = await lerTexto(respostaVersao, LIMITE_VERSAO_JSON_BYTES);

    // Depois que o atualizador leu o versao.json: o instalador anunciado precisa estar anexado ao Release.
    async function confirmar(info) {
      const escolha = escolherInstalador(release, info);
      if (!escolha.ok) return { ok: false, mensagem: escolha.mensagem };
      return { ok: true, extra: { urlInstalador: escolha.instalador.url, tamanho: escolha.instalador.tamanho } };
    }
    return { texto, confirmar };
  }

  /**
   * Baixa o instalador para `destino`. Recusa se passar do limite ou se o tamanho final não for o do anexo.
   */
  async function baixar(url, destino, tamanhoEsperado) {
    if (tamanhoEsperado > LIMITE_INSTALADOR_BYTES) throw new ErroOrigem('O instalador anunciado é grande demais.');
    const controle = new AbortController();
    // O prazo curto vale só até chegarem os cabeçalhos; o download em si tem o dele (comTempoMaximo, abaixo).
    const esperaCabecalhos = setTimeout(() => controle.abort(), TEMPO_CONSULTA_MS);
    let resposta;
    try {
      resposta = await pegar(url, 'application/octet-stream', 'O instalador não foi encontrado no GitHub.', controle.signal);
    } finally {
      clearTimeout(esperaCabecalhos);
    }
    if (!resposta.body) throw new ErroOrigem('O GitHub não devolveu o conteúdo do instalador.');

    let total = 0;
    const contador = new Transform({
      transform(parte, _codificacao, pronto) {
        total += parte.length;
        if (total > LIMITE_INSTALADOR_BYTES) pronto(new ErroOrigem('O instalador passou do tamanho máximo permitido; o download foi cancelado.'));
        else pronto(null, parte);
      },
    });
    try {
      await comTempoMaximo(pipeline(Readable.fromWeb(resposta.body), contador, fs.createWriteStream(destino), { signal: controle.signal }), TEMPO_DOWNLOAD_MS);
    } catch (erro) {
      controle.abort();
      if (erro instanceof ErroOrigem) throw erro;
      if (erro && erro.code === 'ETIMEDOUT') throw new ErroOrigem('O download do instalador demorou demais e foi cancelado.');
      throw new ErroOrigem(`${MENSAGEM_SEM_CONEXAO} (o download foi interrompido)`);
    }
    if (tamanhoEsperado && total !== tamanhoEsperado) {
      throw new ErroOrigem(`O instalador baixado tem ${total} bytes, mas o Release anuncia ${tamanhoEsperado}. O arquivo está incompleto.`);
    }
  }

  return {
    // O sha256 do versao.json é obrigatório para o GitHub: sem ele o instalador não seria conferido.
    exigeSha256: true,
    lerVersao,
    obterInstalador: (alvo, destino) => baixar(alvo.urlInstalador, destino, alvo.tamanho),
    mensagemFalhaAoObter: (erro) => `Não foi possível baixar o instalador: ${(erro && erro.mensagemUsuario) || (erro && erro.message) || 'erro desconhecido'}`,
  };
}

module.exports = { criarOrigemGithub, ErroOrigem, MENSAGEM_SEM_CONEXAO, LIMITE_INSTALADOR_BYTES };
