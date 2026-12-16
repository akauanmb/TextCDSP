'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {lerFonte,calcularHash}=require('../src/main/aplicacaoOficiais');
const {validarBiblioteca}=require('../src/shared/validador');
const D=require('../src/main/docsNativos'),N=require('../src/shared/docsNativo');
async function principal(){
 const raiz=path.resolve(__dirname,'..'),saida=path.join(raiz,'output/estrutura-drive-2026-12-16'),coleta=path.join(raiz,'tmp/topicos-fragmentados-2026-12-16');
 const r=JSON.parse(await fs.readFile(path.join(saida,'relatorio.json'))),plano=JSON.parse(await fs.readFile(path.join(coleta,'plano.json')));
 assert(r.coletaCompleta&&!r.pendentes.length,'Coleta incompleta.');
 const fonte=await lerFonte(path.join(saida,'oficiais')),atual=await lerFonte(path.join(raiz,'snippets-oficiais'));
 assert.equal(calcularHash(fonte),r.hashPreparado);assert.equal(calcularHash(atual),r.hashAnterior,'A biblioteca mudou após a preparação.');
 const validacao=validarBiblioteca(fonte);assert.equal(validacao.erros.length,0);
 const nativos=JSON.parse(await fs.readFile(path.join(saida,'docs-nativos/indice.json')));
 assert.deepEqual(nativos.pastasBiblioteca,plano.pastas.map(p=>p.caminho));
 const antigos=validarBiblioteca(atual).snippets;
 for(const s of antigos){const novo=validacao.snippets.find(n=>n.arquivo===s.arquivo&&n.trigger===s.trigger);assert(novo);assert.equal(novo.saida,s.saida);assert.equal(novo.label,s.label);}
 for(const a of atual.filter(a=>!a.nome.startsWith('Tópicos/')))assert.equal(fonte.find(f=>f.nome===a.nome).conteudo,a.conteudo);
 const indiceAnterior=JSON.parse(await fs.readFile(path.join(raiz,'docs-nativos/indice.json')));
 for(const i of indiceAnterior.itens){const novo=nativos.itens.find(n=>n.arquivo===i.arquivo&&n.trigger===i.trigger);const {pastaBiblioteca,...semPasta}=novo;assert.deepEqual(semPasta,i);assert.deepEqual(await fs.readFile(path.join(saida,'docs-nativos/guias',i.guia+'.json.gz')),await fs.readFile(path.join(raiz,'docs-nativos/guias',i.guia+'.json.gz')));}
 const capturas=new Map;
 for(const arquivo of await fs.readdir(coleta))if(/^[a-f0-9]{20}\.json$/.test(arquivo)){const c=JSON.parse(await fs.readFile(path.join(coleta,arquivo)));capturas.set(c.fonteId,c);}
 const semDocx=[];
 for(const a of r.adicionados){
  const c=capturas.get(a.id),s=validacao.snippets.find(s=>s.arquivo===a.arquivo&&s.trigger===a.trigger);assert(c&&s);assert.equal(D.pastaBiblioteca({docsNativos:path.join(saida,'docs-nativos')},s),a.pasta);
  const preparado=await D.preparar({docsNativos:path.join(saida,'docs-nativos')},s);assert(preparado,'Documento sem transporte nativo: '+a.id);
  assert.deepEqual(JSON.parse(JSON.parse(preparado[N.MIME_DOCS]).data),JSON.parse(JSON.parse(c.nativo).data),'Conteúdo nativo alterado: '+a.id);
  assert.equal(preparado['text/html'],c.html);
  if(!c.docxLocal)semDocx.push({id:a.id,nome:c.nomeArquivo,erro:c.erroDocx});
 }
 r.auditoria={anterioresPreservados:antigos.length,novosNativosIntegrais:r.adicionados.length,externosIdenticos:antigos.filter(s=>!s.arquivo.startsWith('Tópicos/')).length,semDocx,fonte:plano.origem||plano.raiz||null};
 if(process.argv.includes('--gravar')){
  const backup=path.join(raiz,'snippets-oficiais-copia-estrutura-'+Date.now());await fs.mkdir(backup);
  await fs.cp(path.join(raiz,'snippets-oficiais'),path.join(backup,'oficiais'),{recursive:true});await fs.cp(path.join(raiz,'docs-nativos'),path.join(backup,'docs-nativos'),{recursive:true});
  try{
   await fs.cp(path.join(saida,'docs-nativos'),path.join(raiz,'docs-nativos'),{recursive:true});await fs.cp(path.join(saida,'oficiais'),path.join(raiz,'snippets-oficiais'),{recursive:true});
   assert.equal(calcularHash(await lerFonte(path.join(raiz,'snippets-oficiais'))),r.hashPreparado);
  }catch(e){await fs.cp(path.join(backup,'oficiais'),path.join(raiz,'snippets-oficiais'),{recursive:true});await fs.cp(path.join(backup,'docs-nativos'),path.join(raiz,'docs-nativos'),{recursive:true});throw e;}
  r.aplicado=true;r.backup=path.relative(raiz,backup);r.aplicadoEm=new Date().toISOString();
 }
 await fs.writeFile(path.join(saida,'relatorio.json'),JSON.stringify(r,null,2));console.log(JSON.stringify({aplicado:r.aplicado,resumo:r.resumo,auditoria:r.auditoria},null,2));
}
if(require.main===module)principal().catch(e=>{console.error(e.stack);process.exitCode=1;});
