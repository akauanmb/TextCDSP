'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
async function principal(){
 const raiz=path.resolve(__dirname,'..'),base=path.join(raiz,'output/reorganizacao-nativa'),destino=path.join(raiz,'dados-checkpoint/topicos-2026-12-14/reorganizacao-nativa-2026-12-15');
 await fs.mkdir(destino,{recursive:true});
 for(const [origem,nome]of [['snippets-oficiais','oficiais-ativos'],['docs-nativos','docs-nativos']])await fs.cp(path.join(raiz,origem),path.join(destino,nome),{recursive:true});
 for(const nome of ['relatorio.json','auditoria.json','fontes-conferencia.json'])await fs.copyFile(path.join(base,nome),path.join(destino,nome));
 const capturas=new Map(),pasta=path.join(raiz,'tmp/docs-nativo');
 for(const nome of await fs.readdir(pasta)){
  if(!/^[a-f0-9]{20}\.json$/.test(nome))continue;const arq=path.join(pasta,nome),c=JSON.parse(await fs.readFile(arq)),mtime=(await fs.stat(arq)).mtimeMs;
  if((capturas.get(c.nome)?.mtime||0)<mtime)capturas.set(c.nome,{c,mtime,arquivo:nome});
 }
 if(capturas.size!==98)throw Error('A coleta precisa conter 98 guias.');
 const fontes=[];await fs.mkdir(path.join(destino,'docx'),{recursive:true});await fs.mkdir(path.join(destino,'capturas'),{recursive:true});
 for(const {c,arquivo}of capturas.values()){
  await fs.copyFile(path.join(pasta,c.docxLocal),path.join(destino,'docx',path.basename(c.docxLocal)));
  await fs.writeFile(path.join(destino,'capturas',arquivo+'.gz'),zlib.gzipSync(JSON.stringify(c),{level:6}));
  fontes.push({nome:c.nome,origem:c.origem,docx:'docx/'+path.basename(c.docxLocal),captura:'capturas/'+arquivo+'.gz'});
 }
 await fs.writeFile(path.join(destino,'fontes.json'),JSON.stringify(fontes,null,2));
 const r=JSON.parse(await fs.readFile(path.join(base,'relatorio.json')));
 const linhas=['# Textos repetidos na fonte atual','',`${r.duplicados.length} grupos; ${r.resumo.ocorrenciasExcedentesTextoRepetido} ocorrências excedentes. Mantidos porque também existem no Drive. A igualdade de texto não significa igualdade das imagens.`, ''];
 for(const [n,g]of r.duplicados.entries()){
  const imagem=g.itens.some(i=>r.indice.find(x=>x.trigger===i.trigger)?.avisos['imagem nativa preservada']);
  linhas.push('## Grupo '+(n+1)+(imagem?' — contém imagens, conferir a fonte':''),'',...g.itens.map(i=>`- ${i.trigger} | ${i.documento} | ${i.titulo}`),'');
 }
 await fs.writeFile(path.join(destino,'duplicados.md'),linhas.join('\n'));
 await fs.writeFile(path.join(destino,'README.md'),[
  '# Reorganização nativa — 15/12/2026','',
  'Estado: biblioteca aplicada e candidato 0.9.10 compilado; validação manual das imagens no Docs ainda pendente. Não declarar fidelidade 1:1 concluída antes dela.','',
  '98 guias atuais, 28 documentos, 1.209 tópicos (1.116 Títulos 2 e 93 Títulos 3), todos inseridos como Título 2. Os 300 oficiais externos permanecem idênticos. O tópico federal ausente no Drive foi removido por orientação do usuário. Excluídos e arquivados não entram.','',
  'Para restaurar num clone: copiar oficiais-ativos/ para snippets-oficiais/ e docs-nativos/ para docs-nativos/ na raiz do projeto. Os caminhos da raiz são ignorados pelo Git e usados pelo build. fontes.json relaciona cada DOCX e captura à guia do Drive. As capturas gzip conservam o conteúdo nativo e o HTML original, incluindo imagens incorporadas.','',
  'auditoria.json confere texto, posições e 133.915 registros de estilo diretamente contra os recortes das fontes, alterando apenas o nível do título para 2. Isso não certifica a renderização de imagens no destino. A conferência bruta dos DOCX coincidiu em 93/98 guias; as cinco diferenças de exportação estão preservadas em fontes-conferencia.json. A importação segue a cópia nativa e o HTML atual do Drive, cujos títulos coincidiram nas 98 guias.','',
  'A prova automatizada no Docs confirmou fonte, recuo de primeira linha de 35,45 pt, borda de 0,5 pt, Título 2 e uma nota de rodapé real. As imagens ficaram vazias na colagem nativa pela automação, inclusive no controle copiado diretamente da fonte. HTML com as imagens incorporadas funcionou no mesmo documento. O ensaio Windows confirma que os dois formatos nativos e sua restauração chegam íntegros ao clipboard. Falta a colagem física para verificar o comportamento real.','',
  'Relatório completo: relatorio.json; grupos de texto repetido: duplicados.md; material sem Título 2/3: campo semTopico de relatorio.json. Sete guias sem títulos compatíveis não viraram atalhos.','',
  'Não publicar Release nem afirmar conclusão da fidelidade 1:1 enquanto a imagem estiver pendente. O instalador não foi instalado automaticamente.',''
 ].join('\n'));
 await fs.mkdir(path.join(destino,'evidencias'),{recursive:true});
 for(const nome of ['testes-nativos-final.log','testes-python-final.log','clipboard-nativo-resultado.json','build-nativo-final.log','ensaio-nativo-final.docx'])await fs.copyFile(path.join(raiz,'tmp',nome),path.join(destino,'evidencias',nome));
 const instalador=path.join(raiz,'dist/TextCDSP-Setup-0.9.10.exe'),bin=await fs.readFile(instalador);
 await fs.writeFile(path.join(destino,'evidencias/instalador.json'),JSON.stringify({arquivo:path.relative(raiz,instalador),bytes:bin.length,sha256:crypto.createHash('sha256').update(bin).digest('hex'),estado:'candidato; imagens aguardam ensaio manual'},null,2));
 const arquivos=[];async function listar(dir,prefixo=''){for(const e of await fs.readdir(dir,{withFileTypes:true})){const n=prefixo+e.name;if(e.isDirectory())await listar(path.join(dir,e.name),n+'/');else if(n!=='manifesto-sha256.json'){const b=await fs.readFile(path.join(dir,e.name));arquivos.push({arquivo:n,bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')});}}}await listar(destino);
 await fs.writeFile(path.join(destino,'manifesto-sha256.json'),JSON.stringify(arquivos,null,2));
 console.log(JSON.stringify({pasta:path.relative(raiz,destino),arquivos:arquivos.length,bytes:arquivos.reduce((s,a)=>s+a.bytes,0)},null,2));
}
principal().catch(e=>{console.error(e.stack);process.exitCode=1;});
