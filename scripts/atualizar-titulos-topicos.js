'use strict';

// Atualiza só os snippets já importados, mantendo atalhos, rótulos, pastas e texto.
// Uso: node scripts/atualizar-titulos-topicos.js extraidos.json [--gravar]
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const YAML = require('yaml');
const F = require('../src/shared/formatacao');
const { lerFonte, calcularHash } = require('../src/main/aplicacaoOficiais');
const { validarBiblioteca } = require('../src/shared/validador');
const { topicoExcluido } = require('./filtro-topicos');

async function principal() {
  const raiz = path.resolve(__dirname, '..');
  const destino = path.join(raiz, 'snippets-oficiais');
  const itens = JSON.parse(await fs.readFile(process.argv[2], 'utf8')).filter((item) => !topicoExcluido(item.origem));
  const fontes = await lerFonte(destino);
  const porAtalho = new Map(itens.map((i) => [';top'+crypto.createHash('sha256').update(i.origem).digest('hex').slice(0,12), i]));
  const encontrados = new Set(), alterados = [], resultado = [];
  const texto = (h) => F.htmlParaTexto(h).replace(/\s+/g,' ').trim();
  let snippetsComTitulos = 0, titulos = 0;
  for (const arquivo of fontes) {
    if (!arquivo.nome.startsWith('Tópicos/')) { resultado.push(arquivo); continue; }
    const doc = YAML.parseDocument(arquivo.conteudo);
    let mudou = false;
    for (const match of doc.get('matches').items) {
      const trigger = match.get('trigger');
      const origem = porAtalho.get(trigger);
      if (!origem || encontrados.has(trigger)) throw Error('Origem ausente ou atalho duplicado: '+trigger);
      encontrados.add(trigger);
      const atual = match.get('html');
      const novo = F.limparHtml(origem.html).html;
      if (texto(atual) !== texto(novo)) throw Error('O texto mudou; operação interrompida: '+trigger+' — '+origem.origem);
      const n = (novo.match(/<h2(?:\s|>)/g)||[]).length;
      if (n) snippetsComTitulos++;
      titulos += n;
      if (atual !== novo) { match.set('html', novo); mudou = true; }
    }
    const proximo = mudou ? { nome: arquivo.nome, conteudo: doc.toString({ lineWidth: 0 }) } : arquivo;
    if (mudou) alterados.push(proximo);
    resultado.push(proximo);
  }
  const esperados = itens.filter((i) => texto(i.html)).length;
  if (encontrados.size !== esperados) throw Error(`Faltam snippets: ${encontrados.size} de ${esperados}`);
  const validacao = validarBiblioteca(resultado);
  if (validacao.erros.length) throw Error(JSON.stringify(validacao.erros.slice(0,10),null,2));
  const relatorio = { snippetsConferidos: encontrados.size, snippetsComTitulos, titulos, arquivosAlterados: alterados.length, erros: 0, avisos: validacao.avisos.length, gravado: false };
  if (process.argv.includes('--gravar')) {
    if (calcularHash(await lerFonte(destino)) !== calcularHash(fontes)) throw Error('Os oficiais mudaram durante a conferência.');
    const backup = path.join(raiz,'snippets-oficiais-copia-'+new Date().toISOString().replace(/\D/g,'').slice(0,14)+'-titulo2');
    await fs.mkdir(backup);
    for (const a of alterados) {
      const copia = path.join(backup,a.nome);
      await fs.mkdir(path.dirname(copia),{recursive:true});
      await fs.writeFile(copia,fontes.find((f)=>f.nome===a.nome).conteudo);
    }
    for (const a of alterados) await fs.writeFile(path.join(destino,a.nome),a.conteudo);
    relatorio.gravado = true;
    relatorio.backup = backup;
  }
  await fs.mkdir(path.join(raiz,'output/teste-titulo2'),{recursive:true});
  await fs.writeFile(path.join(raiz,'output/teste-titulo2/atualizacao-topicos.json'),JSON.stringify(relatorio,null,2));
  console.log(JSON.stringify(relatorio,null,2));
}
principal().catch((e)=>{console.error(e.stack);process.exitCode=1;});
