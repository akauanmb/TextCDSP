'use strict';

// Segunda etapa de importar-topicos.py: prepara, confere e, com --gravar, acrescenta os oficiais.
// Não sobrescreve arquivos existentes. O relatório fica fora do git, junto dos textos internos.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const YAML = require('yaml');
const F = require('../src/shared/formatacao');
const { lerFonte } = require('../src/main/aplicacaoOficiais');
const { validarBiblioteca } = require('../src/shared/validador');
const { topicoExcluido } = require('./filtro-topicos');

async function principal() {
  const raiz = path.resolve(__dirname, '..');
  const itens = JSON.parse(await fs.readFile(path.resolve(process.argv[2]), 'utf8')).filter((item) => !topicoExcluido(item.origem));
  const destino = path.join(raiz, 'snippets-oficiais');
  const existentes = await lerFonte(destino);
  const grupos = new Map();
  const relatorio = [];
  const normalizar = (s) => s.replace(/\s+/g, ' ').trim();
  for (const item of itens) {
    const partes = item.origem.split('/').slice(1);
    const nome = partes.pop().replace(/\.docx$/i, '');
    const pastas = ['Tópicos', ...partes];
    // O último componente é a categoria .yml. Assim, até quatro componentes dão três subpastas.
    if (pastas.length > 4) pastas.splice(3, pastas.length - 3, pastas.slice(3).join(' — '));
    const arquivo = pastas.join('/') + '.yml';
    const trigger = ';top' + crypto.createHash('sha256').update(item.origem).digest('hex').slice(0, 12);
    const limpo = F.limparHtml(item.html);
    if (normalizar(F.htmlParaTexto(item.html)) !== normalizar(F.htmlParaTexto(limpo.html))) {
      throw new Error('A limpeza mudou o texto: ' + item.origem);
    }
    const vazio = !F.htmlParaTexto(limpo.html).trim();
    relatorio.push({ origem: item.origem, arquivo, trigger, label: nome, status: vazio ? 'pendente: documento sem texto' : 'importado', recorte: item.recorte, avisos: item.avisos, ajustesDeFormatacao: limpo.removidos });
    if (vazio) continue;
    if (!grupos.has(arquivo)) grupos.set(arquivo, []);
    grupos.get(arquivo).push({ trigger, label: nome, html: limpo.html });
  }
  const novos = [...grupos].map(([nome, matches]) => ({ nome, conteudo: '# Importado dos DOCX de Tópicos Fragmentados. Consulte o relatório de importação.\n' + YAML.stringify({ matches }, { lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE' }) }));
  const nomesExistentes = new Set(existentes.map((a) => a.nome.toLocaleLowerCase('pt-BR')));
  for (const a of novos) if (nomesExistentes.has(a.nome.toLocaleLowerCase('pt-BR'))) throw new Error('O arquivo já existe; nenhuma alteração foi feita: ' + a.nome);
  const resultado = validarBiblioteca([...existentes, ...novos]);
  const pastaRelatorio = path.join(raiz, 'output', 'importacao-topicos');
  await fs.mkdir(pastaRelatorio, { recursive: true });
  await fs.writeFile(path.join(pastaRelatorio, 'relatorio.json'), JSON.stringify({ documentos: itens.length, arquivosNovos: novos.length, snippetsNovos: relatorio.filter((i) => i.status === 'importado').length, erros: resultado.erros, avisosValidador: resultado.avisos, itens: relatorio }, null, 2));
  const comImagens = relatorio.filter((i) => i.avisos['imagem ou objeto não suportado']);
  const pendentes = relatorio.filter((i) => i.status !== 'importado');
  const revisar = relatorio.filter((i) => i.avisos['documento com vários títulos sem correspondência ao nome']);
  const linhas = [
    'IMPORTAÇÃO DE TÓPICOS — 14/12/2026',
    `Documentos de origem: ${itens.length}. Snippets acrescentados: ${itens.length - pendentes.length}. Arquivos YAML: ${novos.length}.`,
    'Todos os novos snippets ficam em Tópicos. [Arquivados], [Exclusão] e EXCLUIDOS - VERIFICAR ANTES DE APAGAR ficam fora da importação, inclusive nas subpastas.',
    'Os 300 snippets anteriores foram preservados. Os atalhos ;top + 12 caracteres são estáveis por caminho de origem; localize os títulos pela busca da Biblioteca.',
    'O nível final de subpastas muito profundas foi reunido com “ — ” para respeitar o limite de três subpastas da aplicação.',
    `Há imagens/objetos em ${comImagens.length} documentos. O texto foi importado; imagens não são suportadas. Quando uma imagem tinha um link externo, seu endereço foi preservado. Consulte os DOCX originais para o conteúdo visual.`,
    'A formatação foi adaptada à lista do TextCDSP: larguras fixas, espaçamentos exatos, células mescladas e alguns tamanhos de fonte não são reproduzidos fielmente. Notas referenciadas foram incluídas como texto ao final.',
    'Documentos que continham diversos tópicos foram recortados pelo título do arquivo quando houve correspondência; os limites e títulos estão no relatório JSON. Modelos completos sem correspondência foram mantidos inteiros.',
    '', 'PENDENTES (não substituídos por versões arquivadas):', ...pendentes.map((i) => i.origem),
    '', 'NOMES QUE EXIGEM CONFERÊNCIA COM A FONTE:', ...revisar.map((i) => i.origem),
    '', 'ÍNDICE COMPLETO: atalho | categoria | título | observações',
    ...relatorio.map((i) => `${i.trigger} | ${i.arquivo} | ${i.label} | ${i.status}${i.avisos['imagem ou objeto não suportado'] ? '; contém imagem no original' : ''}`),
  ];
  await fs.writeFile(path.join(pastaRelatorio, 'relatorio.txt'), linhas.join('\n')+'\n');
  console.log(JSON.stringify({ documentos: itens.length, arquivosNovos: novos.length, snippetsNovos: relatorio.filter((i) => i.status === 'importado').length, snippetsTotais: resultado.snippets.length, erros: resultado.erros.length, avisos: resultado.avisos.length }));
  if (resultado.erros.length) {
    console.error(JSON.stringify(resultado.erros.slice(0, 20), null, 2));
    throw new Error('Importação não gravada: confira relatorio.json.');
  }
  const stage = path.join(raiz, 'tmp', 'topicos-staging');
  for (const a of novos) {
    const alvo = path.join(stage, a.nome);
    await fs.mkdir(path.dirname(alvo), { recursive: true });
    await fs.writeFile(alvo, a.conteudo);
  }
  if (process.argv.includes('--gravar')) {
    // Antes da escrita, verifica que os oficiais não mudaram durante a preparação.
    const atuais = await lerFonte(destino);
    if (JSON.stringify(atuais) !== JSON.stringify(existentes)) throw new Error('Os oficiais mudaram durante a importação. Rode de novo.');
    for (const a of novos) {
      const alvo = path.join(destino, a.nome);
      await fs.mkdir(path.dirname(alvo), { recursive: true });
      await fs.writeFile(alvo, a.conteudo, { flag: 'wx' });
    }
    console.log('Snippets oficiais acrescentados; os arquivos anteriores foram preservados.');
  } else console.log('Preparação concluída em tmp/topicos-staging. Use --gravar para acrescentar aos oficiais.');
}
principal().catch((e) => { console.error(e.stack); process.exitCode = 1; });
