'use strict';

// Prepara os dois arquivos de um Release do GitHub: npm run publicar -- <pasta>   (por exemplo, dist\release)
// Copia dist\TextCDSP-Setup-<versao>.exe para <pasta>\_instalador\ e grava o versao.json (versão, nome do arquivo, notas e
// sha256), pedindo as notas pelo terminal. A versão é a do package.json. Em seguida, quem publica cria o Release
// v<versao> no GitHub e anexa esses dois arquivos (docs/INSTALACAO.md, "Publicar uma versão nova"); os apps encontram a
// versão quando a pessoa clica em Analisar, em Configurações. O formato do versao.json está em
// src/shared/versaoInstalador.js.
//
// Este script NÃO usa a rede: só copia arquivos e calcula o sha256. Aceita qualquer pasta (a pasta nova é criada se a
// pasta-mãe existir; dist\release, por exemplo).
//
// Ordem de gravação: primeiro o .exe (para um arquivo temporário e depois o nome final), por último o versao.json
// (também por arquivo temporário). Assim a pasta nunca fica com um versao.json anunciando um instalador incompleto.

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
const { analisarVersao, compararVersoes } = require('../src/shared/semver');
const { lerVersaoJson, montarVersaoJson, TAMANHO_MAXIMO_NOTAS } = require('../src/shared/versaoInstalador');

const PASTA_INSTALADOR = '_instalador';

// Erro esperado (uso errado, arquivo faltando): o terminal mostra só a mensagem, sem pilha.
class ErroPublicar extends Error {}

function hashDoArquivo(arquivo) {
  return new Promise((resolver, rejeitar) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(arquivo)
      .on('error', rejeitar)
      .on('data', (parte) => hash.update(parte))
      .on('end', () => resolver(hash.digest('hex')));
  });
}

// A pasta existe, ou é criada quando a pasta-mãe existe (dist\release com dist\ presente). Um caminho digitado errado, com
// várias pastas inexistentes, é recusado em vez de criar uma árvore de pastas no lugar errado.
async function garantirPasta(pasta) {
  let estatisticas = null;
  try {
    estatisticas = await fsp.stat(pasta);
  } catch {
    estatisticas = null;
  }
  if (estatisticas) {
    if (estatisticas.isDirectory()) return;
    throw new ErroPublicar(`O caminho existe, mas não é uma pasta: ${pasta}`);
  }
  try {
    if (!(await fsp.stat(path.dirname(path.resolve(pasta)))).isDirectory()) throw new Error('mãe não é pasta');
  } catch {
    throw new ErroPublicar(`A pasta não existe e a pasta de cima também não: ${pasta}\nInforme uma pasta que exista ou que fique dentro de uma pasta que exista (por exemplo, dist\\release).`);
  }
  await fsp.mkdir(pasta);
}

async function gravarAtomico(destino, conteudo) {
  const temporario = `${destino}.tmp`;
  await fsp.writeFile(temporario, conteudo, 'utf8');
  await fsp.rename(temporario, destino);
}

/**
 * @param {object} p
 * @param {string} p.pastaFonte  pasta onde gravar _instalador\ (qualquer pasta; criada se a pasta-mãe existir)
 * @param {string} p.raiz        raiz do projeto (tem package.json e dist\)
 * @param {string} [p.notas]     texto curto sobre a versão
 * @returns {Promise<{versao: string, arquivo: string, notas: string, sha256: string, bytes: number, destino: string, arquivos: string[]}>}
 *   arquivos: os caminhos dos DOIS arquivos a anexar no Release (o .exe e o versao.json)
 */
async function publicar({ pastaFonte, raiz, notas = '' }) {
  const pacote = JSON.parse(await fsp.readFile(path.join(raiz, 'package.json'), 'utf8'));
  const versao = pacote.version;
  if (!analisarVersao(versao)) throw new ErroPublicar(`A versão "${versao}" do package.json não é válida (use o formato 0.2.0).`);

  const arquivo = `TextCDSP-Setup-${versao}.exe`;
  const origem = path.join(raiz, 'dist', arquivo);
  let estatisticas;
  try {
    estatisticas = await fsp.stat(origem);
  } catch {
    estatisticas = null;
  }
  if (!estatisticas || !estatisticas.isFile()) {
    throw new ErroPublicar(`O instalador da versão ${versao} não existe: ${origem}\nGere-o antes com "npm run dist" (confira se a versão do package.json é a que você quer publicar).`);
  }

  await garantirPasta(pastaFonte);

  const textoNotas = String(notas).replace(/\s+/g, ' ').trim();
  if (textoNotas.length > TAMANHO_MAXIMO_NOTAS) {
    throw new ErroPublicar(`As notas têm ${textoNotas.length} caracteres; o máximo é ${TAMANHO_MAXIMO_NOTAS}. Escreva algo mais curto.`);
  }

  const pastaInstalador = path.join(pastaFonte, PASTA_INSTALADOR);
  const arquivoVersao = path.join(pastaInstalador, 'versao.json');

  // Não publica uma versão MENOR que a já publicada: os apps só avisam de versões maiores, então nada aconteceria
  // e a pasta ficaria anunciando a versão errada. Republicar a mesma versão é permitido (troca o .exe).
  try {
    const publicada = lerVersaoJson(await fsp.readFile(arquivoVersao, 'utf8'));
    if (publicada.ok && compararVersoes(publicada.info.versao, versao) > 0) {
      throw new ErroPublicar(`A pasta já anuncia a versão ${publicada.info.versao}, que é maior que a ${versao} do package.json. Nada foi alterado.`);
    }
  } catch (erro) {
    if (erro instanceof ErroPublicar) throw erro;
    // sem versao.json (ou ilegível): é a primeira publicação, ou o arquivo será substituído
  }

  const sha256 = await hashDoArquivo(origem);
  const textoVersao = montarVersaoJson({ versao, arquivo, notas: textoNotas, sha256 });

  await fsp.mkdir(pastaInstalador, { recursive: true });
  const destino = path.join(pastaInstalador, arquivo);
  const parcial = `${destino}.parcial`;
  try {
    await fsp.copyFile(origem, parcial);
    // Confere a cópia: uma pasta de rede pode gravar errado sem avisar, e o app recusa um .exe que não confere.
    if ((await hashDoArquivo(parcial)) !== sha256) throw new ErroPublicar('A cópia do instalador na pasta não confere com o original. Tente de novo.');
    await fsp.rename(parcial, destino);
  } catch (erro) {
    await fsp.rm(parcial, { force: true }).catch(() => {});
    throw erro;
  }
  await gravarAtomico(arquivoVersao, textoVersao);

  return { versao, arquivo, notas: textoNotas, sha256, bytes: estatisticas.size, destino: pastaInstalador, arquivos: [destino, arquivoVersao] };
}

// Lê uma linha do terminal. Sem terminal (entrada vazia ou fechada), devolve "" em vez de ficar esperando.
function perguntar(pergunta) {
  return new Promise((resolver) => {
    const leitor = readline.createInterface({ input: process.stdin, output: process.stdout });
    let respondeu = false;
    leitor.on('close', () => {
      if (!respondeu) resolver('');
    });
    leitor.question(pergunta, (resposta) => {
      respondeu = true;
      leitor.close();
      resolver(resposta);
    });
  });
}

async function principal() {
  if (!process.argv[2]) {
    console.error('Informe a pasta onde gravar os arquivos do Release (por exemplo, dist\\release).');
    console.error('Uso: npm run publicar -- <pasta>');
    process.exit(2);
  }
  // O caminho COMPLETO: é o que a mensagem final mostra, para a pessoa abrir no Explorador de Arquivos e anexar os arquivos.
  const pastaFonte = path.resolve(process.argv[2]);
  const raiz = path.resolve(__dirname, '..');

  // Falha rápida: não pede as notas se já se sabe que não dá para publicar.
  const pacote = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
  const exe = path.join(raiz, 'dist', `TextCDSP-Setup-${pacote.version}.exe`);
  if (!fs.existsSync(exe)) {
    console.error(`O instalador da versão ${pacote.version} não existe: ${exe}`);
    console.error('Gere-o antes com "npm run dist" (confira se a versão do package.json é a que você quer publicar).');
    process.exit(1);
  }

  console.log(`Preparando o Release v${pacote.version} do TextCDSP em ${pastaFonte}`);
  const notas = await perguntar('Notas desta versão (uma linha, opcional): ');
  const r = await publicar({ pastaFonte, raiz, notas });
  console.log(`Publicado: ${r.arquivo} (${(r.bytes / 1024 / 1024).toFixed(1)} MB) em ${r.destino}`);
  console.log(`versao.json: versão ${r.versao}${r.notas ? `, notas: "${r.notas}"` : ', sem notas'}`);
  console.log('');
  console.log('Falta criar o Release no GitHub (este comando não usa a internet):');
  console.log(`  1. Abra https://github.com/akauanmb/TextCDSP/releases e clique em "Draft a new release".`);
  console.log(`  2. Em "Choose a tag", digite v${r.versao} e escolha "Create new tag". Título: TextCDSP ${r.versao}.`);
  console.log('  3. Arraste para a área "Attach binaries" estes DOIS arquivos (e só eles):');
  for (const arquivoPublicado of r.arquivos) console.log(`       ${arquivoPublicado}`);
  console.log('  4. Espere os dois terminarem de subir e clique em "Publish release".');
  console.log('Os apps encontram a versão quando a pessoa clica em Analisar, em Configurações, Atualizações.');
}

if (require.main === module) {
  principal().catch((erro) => {
    console.error(erro instanceof ErroPublicar ? erro.message : `Falha ao publicar: ${erro.stack || erro.message}`);
    process.exit(1);
  });
}

module.exports = { publicar, ErroPublicar };
