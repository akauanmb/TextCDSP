'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {lerFonte,calcularHash}=require('../src/main/aplicacaoOficiais');
const {validarBiblioteca}=require('../src/shared/validador');
async function principal(){
 const raiz=path.resolve(__dirname,'..'),base=path.join(raiz,'output/reorganizacao-nativa'),relatorio=JSON.parse(await fs.readFile(path.join(base,'relatorio.json'))),auditoria=JSON.parse(await fs.readFile(path.join(base,'auditoria.json')));
 if(!relatorio.coletaCompleta||!auditoria.ok||auditoria.topicos!==relatorio.nativos)throw Error('Auditoria completa obrigatória.');
 const oficiais=path.join(raiz,'snippets-oficiais'),preparados=await lerFonte(path.join(base,'staging'));
 if(validarBiblioteca(preparados).erros.length||calcularHash(preparados)!==relatorio.hashPreparado)throw Error('Preparação alterada.');
 if(calcularHash(await lerFonte(oficiais))!==relatorio.hashAnterior)throw Error('Oficiais alterados desde a preparação.');
 const backup=path.join(raiz,'snippets-oficiais-copia-nativa-'+Date.now()),topicos=path.join(oficiais,'Tópicos'),nativos=path.join(raiz,'docs-nativos');
 for(const p of [backup,topicos,nativos]){const r=path.relative(raiz,p);if(!r||r.startsWith('..')||path.isAbsolute(r))throw Error('Caminho fora do workspace.');}
 await fs.mkdir(backup);await fs.cp(oficiais,path.join(backup,'biblioteca'),{recursive:true});
 const novo=path.join(backup,'topicos-novos');await fs.cp(path.join(base,'staging/Tópicos'),novo,{recursive:true});
 await fs.rename(topicos,path.join(backup,'topicos-substituidos'));
 try{
  await fs.rename(novo,topicos);
  if(await fs.stat(nativos).then(()=>true,()=>false))await fs.rename(nativos,path.join(backup,'docs-nativos-anteriores'));
  await fs.mkdir(path.join(nativos,'guias'),{recursive:true});
  const indice=JSON.parse(await fs.readFile(path.join(base,'docs-nativos/indice.json')));
  for(const id of new Set(indice.itens.map(i=>i.guia)))await fs.copyFile(path.join(base,'docs-nativos/guias',id+'.json.gz'),path.join(nativos,'guias',id+'.json.gz'));
  await fs.copyFile(path.join(base,'docs-nativos/indice.json'),path.join(nativos,'indice.json'));
  if(calcularHash(await lerFonte(oficiais))!==relatorio.hashPreparado)throw Error('Conferência após troca falhou.');
 }catch(e){
  await fs.rename(topicos,path.join(backup,'topicos-falhos')).catch(()=>{});await fs.rename(path.join(backup,'topicos-substituidos'),topicos);
  await fs.rename(nativos,path.join(backup,'docs-nativos-falhos')).catch(()=>{});await fs.rename(path.join(backup,'docs-nativos-anteriores'),nativos).catch(()=>{});throw e;
 }
 relatorio.aplicado=true;relatorio.backup=path.relative(raiz,backup);await fs.writeFile(path.join(base,'relatorio.json'),JSON.stringify(relatorio,null,2));
 console.log(JSON.stringify({aplicado:true,backup:relatorio.backup,...relatorio.resumo},null,2));
}
principal().catch(e=>{console.error(e.stack);process.exitCode=1;});
