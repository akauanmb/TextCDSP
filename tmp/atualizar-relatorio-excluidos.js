const fs=require('fs'),{topicoExcluido}=require('../scripts/filtro-topicos');
const p='output/importacao-topicos/relatorio.json';
const r=JSON.parse(fs.readFileSync(p,'utf8'));
r.itens=r.itens.filter(i=>!topicoExcluido(i.origem)&&!topicoExcluido(i.arquivo));
r.documentos=r.itens.length;
r.snippetsNovos=r.itens.filter(i=>i.status==='importado').length;
r.arquivosNovos=new Set(r.itens.filter(i=>i.status==='importado').map(i=>i.arquivo)).size;
r.excluidosRemovidos=858;
r.arquivadosRemovidos=958;
fs.writeFileSync(p,JSON.stringify(r,null,2));
const linhas=['IMPORTAÇÃO DE TÓPICOS — atualizado em 14/12/2026 para a versão 0.9.7',
`${r.snippetsNovos} snippets de tópicos em ${r.arquivosNovos} arquivos; 300 snippets anteriores preservados.`,
'Foram removidos 858 snippets dos grupos [Exclusão] e EXCLUIDOS - VERIFICAR ANTES DE APAGAR e 958 de [Arquivados], incluindo as pastas e os arquivados nas subpastas. A importação ignora esses grupos.',
'Imagens não são incorporadas; a formatação segue a lista suportada pelo TextCDSP, incluindo Título 2.',
'O documento sem texto continua pendente, sem substituição por versão arquivada.',
'', 'ÍNDICE ATUAL: atalho | categoria | título | observações',
...r.itens.map(i=>`${i.trigger} | ${i.arquivo} | ${i.label} | ${i.status}${i.avisos['imagem ou objeto não suportado']?'; contém imagem no original':''}`)];
fs.writeFileSync('output/importacao-topicos/relatorio.txt',linhas.join('\n')+'\n');
console.log(JSON.stringify({documentos:r.documentos,snippetsNovos:r.snippetsNovos,arquivos:r.arquivosNovos}));
