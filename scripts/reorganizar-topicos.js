'use strict';

// Materializa o JSON de separar-topicos-drive.py. Só substitui Tópicos com --gravar.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const YAML = require('yaml');
const F = require('../src/shared/formatacao');
const { lerFonte, calcularHash } = require('../src/main/aplicacaoOficiais');
const { validarBiblioteca } = require('../src/shared/validador');
const { montarArvore } = require('../src/shared/arvore');
const { topicoExcluido } = require('./filtro-topicos');

const normalizar = (v) => String(v).normalize('NFC').replace(/\s+/g, ' ').trim();
const hash = (v) => crypto.createHash('sha256').update(v).digest('hex');
const emTopicos = (a) => a.nome.startsWith('Tópicos/');
function nomeDePasta(nome) {
  if (!nome || /[\\/]/.test(nome) || ['.', '..'].includes(nome)) throw Error('Documento com nome de pasta inválido.');
  return nome.replace(/[<>:"|?*]/g, ' - ').replace(/[. ]+$/g, '').replace(/\s+/g, ' ');
}
function gruposRepetidos(itens, chave) {
  const grupos = new Map();
  for (const item of itens) {
    const valor = chave(item);
    if (!grupos.has(valor)) grupos.set(valor, []);
    grupos.get(valor).push(item);
  }
  return [...grupos.values()].filter((g) => g.length > 1);
}

function preparar(guias, existentes, indiceAnterior = []) {
  if (!Array.isArray(guias) || !guias.length) throw Error('Nenhuma guia extraída.');
  const grupos = new Map(), indice = [], documentos = new Map(), semTopico = [];
  const anterioresPorTexto = new Map();
  const identidade = (documento, origem, inicio, titulo) => JSON.stringify([documento, origem, inicio, titulo]);
  const anterioresPorOrigem = new Map(indiceAnterior.map((i) => [identidade(i.documento, i.origem, i.inicio, i.titulo), i.trigger]));
  const atalhosAtuais = new Set(existentes.flatMap((a) => (YAML.parse(a.conteudo).matches || []).map((s) => s.trigger)));
  for (const a of existentes.filter(emTopicos)) for (const s of YAML.parse(a.conteudo).matches || []) {
    if (s.vars?.length) continue;
    const chave = normalizar(s.html ? F.htmlParaTexto(s.html) : s.replace || '');
    if (!chave) continue;
    if (!anterioresPorTexto.has(chave)) anterioresPorTexto.set(chave, []);
    anterioresPorTexto.get(chave).push(s.trigger);
  }
  const triggers = new Set(existentes.filter((a) => !emTopicos(a)).flatMap((a) => (YAML.parse(a.conteudo).matches || []).map((s) => s.trigger)));
  for (const guia of guias) {
    if (topicoExcluido(guia.documento) || topicoExcluido(guia.origem)) throw Error('A extração contém grupo excluído ou arquivado.');
    if (guia.titulos !== guia.itens.length) throw Error('Contagem de títulos inconsistente: ' + guia.origem);
    const pasta = nomeDePasta(guia.documento);
    if (documentos.has(pasta.toLowerCase()) && documentos.get(pasta.toLowerCase()) !== guia.documento) throw Error('Nomes de documentos colidem.');
    documentos.set(pasta.toLowerCase(), guia.documento);
    const arquivo = `Tópicos/${pasta}/Atalhos.yml`;
    if (!grupos.has(arquivo)) grupos.set(arquivo, []);
    if (guia.semTopico.length) semTopico.push({ documento: guia.documento, origem: guia.origem, paragrafos: guia.semTopico });
    for (const item of guia.itens) {
      if (![2, 3].includes(item.nivelOrigem)) throw Error('Nível de título inesperado.');
      const limpo = F.limparHtml(item.html);
      const texto = normalizar(F.htmlParaTexto(limpo.html));
      if (texto !== normalizar(F.htmlParaTexto(item.html))) throw Error('A limpeza mudou o texto: ' + item.titulo);
      const titulos = [];
      const visitar = (nos) => nos.forEach((n) => { if (n.tag === 'h2') titulos.push(n); if (n.filhos) visitar(n.filhos); });
      visitar(F.analisarHtml(limpo.html));
      const textoNo = (n) => n.tipo === 'texto' ? n.valor : (n.filhos || []).map(textoNo).join('');
      if (titulos.length !== 1 || normalizar(textoNo(titulos[0])) !== normalizar(item.titulo)) throw Error('Título 2 não foi preservado: ' + item.titulo);
      const anteriores = anterioresPorTexto.get(texto) || [];
      const porOrigem = anterioresPorOrigem.get(identidade(guia.documento, guia.origem, item.inicio, item.titulo));
      const anterior = porOrigem && atalhosAtuais.has(porOrigem) ? porOrigem : anteriores.length === 1 ? anteriores[0] : null;
      const preservado = Boolean(anterior && !triggers.has(anterior));
      const trigger = preservado ? anterior : ';top' + hash(JSON.stringify([guia.documento, guia.origem, item.inicio, item.titulo])).slice(0, 12);
      if (triggers.has(trigger)) throw Error('Colisão de atalhos.');
      triggers.add(trigger);
      grupos.get(arquivo).push({ trigger, label: item.titulo, html: limpo.html });
      indice.push({ documento: guia.documento, origem: guia.origem, inicio: item.inicio, fim: item.fim, nivelOrigem: item.nivelOrigem,
        arquivo, trigger, atalhoAnteriorPreservado: preservado, titulo: item.titulo, texto, hashHtml: hash(limpo.html), avisos: item.avisos, ajustesDeFormatacao: limpo.removidos });
    }
  }
  for (const [nome, matches] of grupos) if (!matches.length) throw Error('Documento sem tópicos: ' + nome);
  const arquivos = [...grupos].map(([nome, matches]) => ({ nome, conteudo: '# Títulos 2 e 3 do documento de origem; ambos preservados como Título 2 no Docs.\n' + YAML.stringify({ matches }, { lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE' }) }));
  const externos = existentes.filter((a) => !emTopicos(a));
  const resultado = validarBiblioteca([...externos, ...arquivos]);
  if (resultado.erros.length) throw Error('Biblioteca inválida: ' + JSON.stringify(resultado.erros.slice(0, 8)));
  const arvore = montarArvore(resultado.snippets);
  const topicos = arvore.find((n) => n.caminho === 'Tópicos');
  if (!topicos || topicos.total !== indice.length || topicos.filhos.length !== documentos.size || topicos.filhos.some((n) => n.tipo !== 'pasta')) throw Error('Árvore de Tópicos inconsistente.');
  const duplicados = gruposRepetidos(indice, (i) => i.texto).map((g) => ({
    texto: g[0].texto, htmlIgual: new Set(g.map((i) => i.hashHtml)).size === 1,
    contemImagens: g.some((i) => i.avisos['imagem ou objeto não suportado']),
    itens: g.map(({ documento, origem, trigger, titulo }) => ({ documento, origem, trigger, titulo })),
  }));
  const resumo = { guias: guias.length, documentos: documentos.size, topicos: indice.length, oficiaisExternos: resultado.snippets.length - indice.length,
    oficiaisTotais: resultado.snippets.length, atalhosAnterioresPreservados: indice.filter((i) => i.atalhoAnteriorPreservado).length,
    titulos2: indice.filter((i) => i.nivelOrigem === 2).length,
    titulos3: indice.filter((i) => i.nivelOrigem === 3).length, topicosComImagens: indice.filter((i) => i.avisos['imagem ou objeto não suportado']).length,
    guiasComTextoSemTopico: semTopico.length, guiasSemTitulos: guias.filter((g) => !g.titulos).length, gruposTextoRepetido: duplicados.length,
    ocorrenciasExcedentesTextoRepetido: duplicados.reduce((s, g) => s + g.itens.length - 1, 0), erros: 0,
    porDocumento: [...grupos].map(([nome, matches]) => ({ pasta: nome.slice(0, -'/Atalhos.yml'.length), topicos: matches.length })) };
  return { arquivos, externos, relatorio: { resumo, indice, duplicados, semTopico,
    guias: guias.map((g) => ({ origem: g.origem, documento: g.documento, sha256: g.sha256, titulos: g.titulos, paragrafosSemTopico: g.semTopico.length })),
    avisosValidador: resultado.avisos } };
}

async function principal() {
  const raiz = path.resolve(__dirname, '..');
  const fonte = path.resolve(process.argv[2]);
  const oficiais = path.join(raiz, 'snippets-oficiais');
  const existentes = await lerFonte(oficiais);
  const guias = JSON.parse(await fs.readFile(fonte, 'utf8'));
  const anterior = await fs.readFile(path.join(raiz, 'output/reorganizacao-topicos/relatorio.json'), 'utf8').then(JSON.parse, (e) => { if (e.code === 'ENOENT') return null; throw e; });
  const hashAtual = calcularHash(existentes);
  const mesmoConjunto = anterior?.hashPreparado === hashAtual || (anterior?.aplicado === false && anterior.hashAnterior === hashAtual);
  const plano = preparar(guias, existentes, mesmoConjunto ? anterior.indice : []);
  const { relatorio } = plano;
  const saida = path.join(raiz, 'output/reorganizacao-topicos');
  await fs.mkdir(saida, { recursive: true });
  const identificador = Date.now() + '-' + crypto.randomBytes(3).toString('hex');
  const staging = path.join(saida, 'staging-' + identificador);
  relatorio.staging = path.relative(raiz, staging);
  for (const a of plano.arquivos) {
    const destino = path.join(staging, a.nome);
    await fs.mkdir(path.dirname(destino), { recursive: true });
    await fs.writeFile(destino, a.conteudo);
  }
  relatorio.hashAnterior = calcularHash(existentes);
  relatorio.hashPreparado = calcularHash([...plano.externos, ...plano.arquivos]);
  relatorio.aplicado = false;
  if (process.argv.includes('--gravar')) {
    if (calcularHash(await lerFonte(oficiais)) !== relatorio.hashAnterior) throw Error('Os oficiais mudaram durante a preparação.');
    const atual = path.resolve(oficiais, 'Tópicos');
    const backup = path.resolve(raiz, 'snippets-oficiais-copia-reorganizacao-' + identificador);
    const movido = path.join(backup, 'topicos-substituidos');
    const novo = path.join(staging, 'Tópicos');
    for (const alvo of [atual, backup, movido, novo]) {
      const relativo = path.relative(raiz, alvo);
      if (!relativo || relativo.startsWith('..') || path.isAbsolute(relativo)) throw Error('Caminho fora do workspace.');
    }
    await fs.cp(oficiais, path.join(backup, 'biblioteca'), { recursive: true, errorOnExist: true, force: false });
    await fs.rename(atual, movido);
    try {
      await fs.rename(novo, atual);
      if (calcularHash(await lerFonte(oficiais)) !== relatorio.hashPreparado) throw Error('A conferência após a troca falhou.');
    } catch (erro) {
      if (await fs.stat(atual).then(() => true, () => false)) await fs.rename(atual, path.join(staging, 'topicos-nao-aplicados'));
      await fs.rename(movido, atual);
      throw erro;
    }
    relatorio.aplicado = true;
    relatorio.backup = path.relative(raiz, backup);
  }
  await fs.writeFile(path.join(saida, 'relatorio.json'), JSON.stringify(relatorio, null, 2));
  const linhas = ['# Reorganização dos tópicos', '', '```json', JSON.stringify(relatorio.resumo, null, 2), '```', '',
    'Uma subpasta por documento; Títulos 2 e 3 convertidos para h2. Ocorrências repetidas foram mantidas e listadas para revisão.',
    'Imagens e objetos dos DOCX não são suportados pelo TextCDSP. Os tópicos que os contêm exigem consulta à fonte. Texto fora de títulos não foi transformado em atalho e está registrado no JSON.', '',
    '## Índice de atalhos', '', ...relatorio.indice.map((i) => `- ${i.trigger} | ${i.documento} | ${i.titulo}${i.avisos['imagem ou objeto não suportado'] ? ' **[imagem no original]**' : ''}`), '',
    '## Textos repetidos (mantidos)', '', ...relatorio.duplicados.flatMap((g, k) => [`### Grupo ${k + 1}${g.contemImagens ? ' — contém imagens: conferir a fonte' : ''}`, '', ...g.itens.map((i) => `- ${i.trigger} | ${i.documento} | ${i.titulo}`), ''])];
  await fs.writeFile(path.join(saida, 'relatorio.md'), linhas.join('\n') + '\n');
  const pendencias = ['# Texto fora dos Títulos 2 e 3', '', 'Trechos conservados para revisão; não viraram atalhos porque não têm a marcação solicitada. Incluem prefácios, sumários, orientações e guias sem títulos compatíveis.', '',
    ...relatorio.semTopico.flatMap((g) => [`## ${g.documento}`, '', `Fonte: ${g.origem}`, '', ...g.paragrafos.map((p) => `> [parágrafo ${p.paragrafo}] ${p.texto.replace(/\n/g, '\n> ')}`), ''])];
  await fs.writeFile(path.join(saida, 'sem-topico.md'), pendencias.join('\n') + '\n');
  console.log(JSON.stringify({ ...relatorio.resumo, aplicado: relatorio.aplicado, backup: relatorio.backup, staging }, null, 2));
}

module.exports = { preparar };
if (require.main === module) principal().catch((e) => { console.error(e.stack); process.exitCode = 1; });
