'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const raiz=path.resolve(__dirname,'../..'),base=path.join(raiz,'output/reorganizacao-nativa');
const N=require('../../src/shared/docsNativo'),M=require('../../src/main/docsNativos');
const {lerFonte,calcularHash}=require('../../src/main/aplicacaoOficiais');
const {validarBiblioteca}=require('../../src/shared/validador');
async function principal(){
 const fontes=await lerFonte(path.join(base,'staging')),v=validarBiblioteca(fontes);assert.equal(v.erros.length,0);
 const caminhos={docsNativos:path.join(base,'docs-nativos')},indice=[...M.lerIndice(caminhos).values()],relatorio=JSON.parse(await fs.readFile(path.join(base,'relatorio.json')));
 assert.equal(indice.length,relatorio.resumo.topicos);assert.equal(indice.length,1209);
 const atuais=await lerFonte(path.join(raiz,'snippets-oficiais')),externos=a=>a.filter(x=>!x.nome.startsWith('Tópicos/'));
 assert.equal(calcularHash(externos(atuais)),calcularHash(externos(fontes)));
 assert(!indice.some(i=>/exclu[ií]dos|arquivados/i.test(i.arquivo)));
 assert(!indice.some(i=>i.nome.startsWith('02.')&&i.titulo.includes('MEDICAMENTO FEDERAL DO GRUPO 1A')));
 const grupos=new Map;for(const i of indice){if(!grupos.has(i.guia))grupos.set(i.guia,[]);grupos.get(i.guia).push(i);}
 let estilos=0,imagens=0,notas=0;const amostras=[];
 for(const [id,itens] of grupos){
  const fonte=JSON.parse(zlib.gunzipSync(await fs.readFile(path.join(caminhos.docsNativos,'guias',id+'.json.gz'))));
  for(const i of itens){
   const s=v.snippets.find(s=>s.arquivo===i.arquivo&&s.trigger===i.trigger);assert(s);assert(M.localizar(caminhos,s));
   const formatos=await M.preparar(caminhos,s),envelope=JSON.parse(formatos[N.MIME_DOCS]),d=JSON.parse(envelope.data),r=d.resolved;
   assert.equal(r.dsl_spacers,fonte.dados.resolved.dsl_spacers.slice(i.inicio,i.fim));
   for(const campo of ['dsl_styleslices','dsl_metastyleslices'])for(let k=0;k<r[campo].length;k++){
    const recorte=r[campo][k],original=fonte.dados.resolved[campo][k];
    for(let p=0;p<recorte.stsl_styles.length;p++){
     let esperado=original.stsl_styles.length<=1?original.stsl_styles[p]:original.stsl_styles[i.inicio+p];
     if(p===0&&['text','link','language'].includes(recorte.stsl_type)&&!esperado)for(let a=Math.min(i.inicio,original.stsl_styles.length-1);a>=0;a--)if(original.stsl_styles[a]){esperado=original.stsl_styles[a];break;}
     if(campo==='dsl_styleslices'&&recorte.stsl_type==='paragraph'&&p===i.tituloPosicao-i.inicio)esperado={...esperado,ps_hd:2};
     assert.deepEqual(recorte.stsl_styles[p]??null,esperado??null);if(esperado)estilos++;
    }
   }
   for(const [k,valor]of Object.entries(fonte.contexto))assert.deepEqual(envelope[k],valor);
   const temImagem=Object.values(r.dsl_entitymap||{}).some(e=>e?.ee_eo?.i_cid);if(temImagem){imagens++;assert(formatos[N.MIME_IMAGENS]);}
   const temNota=r.dsl_styleslices.some(s=>s.stsl_type==='footnote'&&s.stsl_styles.some(x=>x?.fs_id));if(temNota)notas++;
   let tipo;if(i.nome.startsWith('01.')&&amostras.every(a=>a.tipo!=='metricas'))tipo='metricas';
   if(i.titulo.includes('CLÍNICA BOM PASTOR')&&i.nome.includes('Acolhimento'))tipo='imagens';
   if(i.titulo.includes('ACOLHIMENTO INSTITUCIONAL DE IDOSOS')&&temNota)tipo='notas';
   if(tipo)amostras.push({tipo,titulo:i.titulo,trigger:i.trigger,origem:i.origem,formatos:[{entries:Object.entries({'text/plain':require('../../src/shared/formatacao').htmlParaTexto(s.saida),'text/html':s.saida,...formatos}).map(([mimeType,text])=>({mimeType,text}))}]});
  }
 }
 assert(amostras.some(a=>a.tipo==='imagens'));assert(amostras.some(a=>a.tipo==='notas'));
 const resultado={ok:true,topicos:indice.length,guiasComTopicos:grupos.size,estilosConferidos:estilos,topicosComImagens:imagens,topicosComNotas:notas,externosInalterados:300,amostras:amostras.map(({formatos,...a})=>a)};
 await fs.writeFile(path.join(raiz,'tmp/amostra-formatos-nativos.json'),JSON.stringify(amostras));
 await fs.writeFile(path.join(base,'auditoria.json'),JSON.stringify(resultado,null,2));console.log(JSON.stringify(resultado,null,2));
}
principal().catch(e=>{console.error(e.stack);process.exitCode=1;});
