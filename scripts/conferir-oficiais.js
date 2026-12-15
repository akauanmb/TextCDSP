'use strict';

// Garante que todo instalador leva os snippets oficiais (a pasta snippets-oficiais\ fica fora do git: num clone novo ela
// não existe, e o electron-builder geraria o instalador sem ela, sem avisar).
//
// Dois usos:
//   1. Antes do build (npm run dist roda `node scripts/conferir-oficiais.js`): a pasta existe, tem .yml e passa no
//      validador, com a mesma leitura da aplicação dos oficiais (lerFonte). Se não, o build para aqui.
//   2. Depois de empacotar (gancho "afterPack" do electron-builder, antes de montar o .exe): os arquivos dentro de
//      resources\snippets-oficiais do pacote são exatamente os da pasta (mesmos nomes e conteúdos). Se não, o build para.
// Não usa a rede.

const path = require('node:path');
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const docsNativos = require('../src/main/docsNativos');
const { validarBiblioteca } = require('../src/shared/validador');
const { lerFonte, calcularHash, descreverErroDeArquivo } = require('../src/main/aplicacaoOficiais');

const PASTA_OFICIAIS = 'snippets-oficiais';

class ErroOficiais extends Error {}

const COMO_RESOLVER =
  'Gere a pasta com "node scripts/converter-textblaze.js <arquivo.json>" (ou copie-a de quem gerou o último instalador) ' +
  'e rode o build de novo.';

async function lerPasta(pasta, descricao) {
  try {
    return await lerFonte(pasta);
  } catch (erro) {
    throw new ErroOficiais(`Não foi possível ler ${descricao} (${pasta}): ${descreverErroDeArquivo(erro)}.\n${COMO_RESOLVER}`);
  }
}

/**
 * A pasta dos oficiais existe, tem pelo menos um .yml e passa no validador (sem erros).
 * @returns {Promise<{arquivos: number, snippets: number, avisos: number, hash: string}>}
 */
async function conferirFonte(pasta) {
  const arquivos = await lerPasta(pasta, 'a pasta dos snippets oficiais');
  if (arquivos.length === 0) throw new ErroOficiais(`A pasta dos snippets oficiais não tem nenhum arquivo .yml: ${pasta}\n${COMO_RESOLVER}`);
  const { erros, avisos, snippets } = validarBiblioteca(arquivos);
  if (erros.length > 0) {
    const lista = erros.slice(0, 20).map((p) => `  ${p.linha ? `${p.arquivo}:${p.linha}` : p.arquivo} [${p.regra}] ${p.mensagem}`);
    if (erros.length > 20) lista.push(`  ... e mais ${erros.length - 20}`);
    throw new ErroOficiais(`Os snippets oficiais têm ${erros.length} erro(s); o programa instalado recusaria o conjunto:\n${lista.join('\n')}\nVeja todos com "npm run validar -- ${PASTA_OFICIAIS}".`);
  }
  if (snippets.length === 0) throw new ErroOficiais(`A pasta dos snippets oficiais não tem nenhum snippet: ${pasta}\n${COMO_RESOLVER}`);
  return { arquivos: arquivos.length, snippets: snippets.length, avisos: avisos.length, hash: calcularHash(arquivos) };
}

/** Os oficiais dentro do pacote são exatamente os da pasta de origem (mesmos nomes e conteúdos). */
async function conferirEmpacotados(fonte, empacotada) {
  const origem = await lerPasta(fonte, 'a pasta dos snippets oficiais');
  const pacote = await lerPasta(empacotada, 'os snippets oficiais dentro do pacote');
  if (pacote.length === 0 || calcularHash(origem) !== calcularHash(pacote)) {
    const nomes = (lista) => new Set(lista.map((a) => a.nome));
    const noPacote = nomes(pacote);
    const naOrigem = nomes(origem);
    const faltam = [...naOrigem].filter((n) => !noPacote.has(n));
    const sobram = [...noPacote].filter((n) => !naOrigem.has(n));
    const detalhes = [
      faltam.length ? `faltam no pacote: ${faltam.join(', ')}` : '',
      sobram.length ? `sobram no pacote: ${sobram.join(', ')}` : '',
      !faltam.length && !sobram.length ? 'os arquivos têm conteúdo diferente' : '',
    ].filter(Boolean).join('; ');
    throw new ErroOficiais(`Os snippets oficiais do pacote (${empacotada}) não são os da pasta ${fonte}: ${detalhes}.`);
  }
  return { arquivos: pacote.length };
}

// Gancho "afterPack" do electron-builder (package.json, build.afterPack): roda com o programa já montado em
// dist\win-unpacked e antes de gerar o .exe. Um erro aqui interrompe o build.
async function afterPack(contexto) {
  const fonte = path.join(contexto.packager.projectDir, PASTA_OFICIAIS);
  const empacotada = path.join(contexto.appOutDir, 'resources', PASTA_OFICIAIS);
  const { arquivos } = await conferirEmpacotados(fonte, empacotada);
  console.log(`  • snippets oficiais no pacote: ${arquivos} arquivo(s), iguais aos da pasta ${PASTA_OFICIAIS}`);
  const nativos = path.join(contexto.packager.projectDir, 'docs-nativos');
  if (await fs.stat(nativos).then(() => true, () => false)) {
    const indice = [...docsNativos.lerIndice({ docsNativos: nativos }).values()];
    if (!indice.length) throw new ErroOficiais('Índice nativo vazio.');
    const nomes = ['indice.json', ...new Set(indice.map(i => 'guias/' + i.guia + '.json.gz'))];
    for (const nome of nomes) {
      const a = await fs.readFile(path.join(nativos, nome));
      const b = await fs.readFile(path.join(contexto.appOutDir, 'resources/docs-nativos', nome));
      const hash = v => crypto.createHash('sha256').update(v).digest('hex');
      if (hash(a) !== hash(b)) throw new ErroOficiais('Recurso nativo divergente no pacote: ' + nome);
    }
    console.log(`  • conteúdo nativo no pacote: ${indice.length} tópicos; ${nomes.length} arquivos íntegros`);
  }
}

module.exports = { conferirFonte, conferirEmpacotados, afterPack, default: afterPack, ErroOficiais, PASTA_OFICIAIS };

if (require.main === module) {
  const pasta = path.resolve(__dirname, '..', PASTA_OFICIAIS);
  conferirFonte(pasta)
    .then(({ arquivos, snippets, avisos }) => {
      console.log(`Snippets oficiais conferidos: ${arquivos} arquivo(s), ${snippets} snippets, ${avisos} aviso(s). Eles vão no instalador.`);
    })
    .catch((erro) => {
      console.error(erro instanceof ErroOficiais ? `\nBUILD INTERROMPIDO: ${erro.message}\n` : `Falha ao conferir os snippets oficiais: ${erro.stack || erro}`);
      process.exit(1);
    });
}
