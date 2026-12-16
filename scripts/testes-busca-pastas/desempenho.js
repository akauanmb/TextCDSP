'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{performance}=require('node:perf_hooks');
const {lerFonte}=require('../../src/main/aplicacaoOficiais'),{validarBiblioteca}=require('../../src/shared/validador');
const B=require('../../src/shared/busca'),D=require('../../src/main/docsNativos');
async function principal(){
 const raiz=path.resolve(__dirname,'../..');const v=validarBiblioteca(await lerFonte(path.join(raiz,'snippets-oficiais')));
 if(v.erros.length)throw Error('Biblioteca inválida.');
 const snippets=v.snippets.map((s,i)=>{const pasta=D.pastaBiblioteca({docsNativos:path.join(raiz,'docs-nativos')},s);return {...s,id:String(i),...(pasta?{categoria:pasta+'/Atalhos'}:{})};});
 const consultas=['Minsterio Publico','MinistUrio Publica','competnecia','responsabilxdadx','minxstxrix publico','qqqqqqqqqqqq','12345'];
 const medidas=[];
 for(const texto of consultas){
  const inicio=performance.now(),r=B.pesquisarSnippets(snippets,{texto}),fria=performance.now()-inicio;
  const amostras=[];for(let i=0;i<10;i++){const t=performance.now();B.pesquisarSnippets(snippets,{texto});amostras.push(performance.now()-t);}
  medidas.push({texto,resultados:r.length,aproximados:r.filter(x=>x.aproximada).length,primeiraMs:+fria.toFixed(2),cacheMaxMs:+Math.max(...amostras).toFixed(2)});
 }
 const r={snippets:snippets.length,medidas};await fs.mkdir(path.join(raiz,'tmp/busca-pastas'),{recursive:true});await fs.writeFile(path.join(raiz,'tmp/busca-pastas/desempenho.json'),JSON.stringify(r,null,2));console.log(JSON.stringify(r,null,2));
}
principal().catch(e=>{console.error(e.stack);process.exitCode=1;});
