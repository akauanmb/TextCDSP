'use strict';

// Leitura da resposta do GitHub para o último Release do TextCDSP (Marco 13).
// Função pura: só trabalha com objetos já lidos. Nada de rede, disco ou Electron (a rede fica em src/main/origemGithub.js).
//
// O Release publicado tem dois arquivos anexados (npm run publicar grava os dois em _instalador\):
//   versao.json                  { "versao", "arquivo", "notas", "sha256" }  (src/shared/versaoInstalador.js)
//   TextCDSP-Setup-<versao>.exe  o instalador

const REPOSITORIO = 'akauanmb/TextCDSP';
const URL_ULTIMO_RELEASE = `https://api.github.com/repos/${REPOSITORIO}/releases/latest`;

const PREFIXO_DOWNLOAD = `https://github.com/${REPOSITORIO}/releases/download/`;
const NOME_VERSAO_JSON = 'versao.json';

// O app baixa e EXECUTA o que está num anexo. Por isso só vale o endereço de download do próprio repositório:
// nenhum outro host, nenhum outro repositório, nada com usuário/senha na URL.
function ehEnderecoDoRepositorio(texto) {
  if (typeof texto !== 'string' || !texto.startsWith(PREFIXO_DOWNLOAD)) return false;
  let url;
  try {
    url = new URL(texto);
  } catch {
    return false;
  }
  // Depois de normalizar ("..", maiúsculas no host), o caminho ainda tem de estar dentro do repositório.
  return url.protocol === 'https:'
    && url.hostname === 'github.com'
    && url.port === ''
    && url.username === ''
    && url.password === ''
    && url.pathname.startsWith(`/${REPOSITORIO}/releases/download/`);
}

/**
 * @param {object} json  resposta de GET /repos/<repositório>/releases/latest
 * @returns {{ok: true, tag: string, urlVersaoJson: string, exes: Array<{nome: string, url: string, tamanho: number}>, avisos: string[]}
 *         | {ok: false, mensagem: string}}
 */
function lerRelease(json) {
  if (json === null || typeof json !== 'object' || Array.isArray(json) || !Array.isArray(json.assets)) {
    return { ok: false, mensagem: 'A resposta do GitHub veio num formato inesperado.' };
  }

  const avisos = [];
  let urlVersaoJson = '';
  const exes = [];
  for (const asset of json.assets) {
    if (asset === null || typeof asset !== 'object' || typeof asset.name !== 'string') continue;
    if (asset.name !== NOME_VERSAO_JSON && !/\.exe$/i.test(asset.name)) continue;
    if (!ehEnderecoDoRepositorio(asset.browser_download_url)) {
      avisos.push(`O anexo ${asset.name} foi ignorado: o endereço não é de um download deste repositório.`);
      continue;
    }
    if (asset.name === NOME_VERSAO_JSON) {
      urlVersaoJson = asset.browser_download_url;
    } else {
      const tamanho = Number.isSafeInteger(asset.size) && asset.size > 0 ? asset.size : 0;
      exes.push({ nome: asset.name, url: asset.browser_download_url, tamanho });
    }
  }

  if (!urlVersaoJson) {
    const complemento = avisos.length > 0 ? ` (${avisos.length} anexo(s) com endereço fora do repositório foram ignorados)` : '';
    return { ok: false, mensagem: `O último Release não tem o arquivo versao.json.${complemento}` };
  }
  return { ok: true, tag: typeof json.tag_name === 'string' ? json.tag_name : '', urlVersaoJson, exes, avisos };
}

/**
 * Acha o instalador anunciado no versao.json entre os anexos do Release.
 * @param {{exes: Array<{nome: string, url: string, tamanho: number}>}} release  resultado de lerRelease (ok)
 * @param {{arquivo: string}} info  resultado de lerVersaoJson (ok)
 * @returns {{ok: true, instalador: {nome: string, url: string, tamanho: number}} | {ok: false, mensagem: string}}
 */
function escolherInstalador(release, info) {
  const achado = release.exes.find((exe) => exe.nome === info.arquivo);
  if (!achado) {
    return { ok: false, mensagem: `O Release anuncia ${info.arquivo}, mas esse arquivo não está anexado a ele. Peça a quem publicou para anexá-lo.` };
  }
  return { ok: true, instalador: achado };
}

module.exports = { REPOSITORIO, URL_ULTIMO_RELEASE, NOME_VERSAO_JSON, lerRelease, escolherInstalador };
