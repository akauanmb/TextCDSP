'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {extrair}=require('./extrair-topicos-nativos');const {preparar}=require('./reorganizar-topicos');
const {lerFonte,calcularHash}=require('../src/main/aplicacaoOficiais');const N=require('../src/shared/docsNativo');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
async function principal(){
 const raiz=path.resolve(__dirname,'..'),pastaCapturas=path.join(raiz,'tmp/docs-nativo'),atuais=await lerFonte(path.join(raiz,'snippets-oficiais'));
 const anterior=JSON.parse(await fs.readFile(path.join(raiz,'output/reorganizacao-topicos/relatorio.json'),'utf8'));
 const nomesDocumentos=new Map(anterior.indice.map(i=>[N.normalizar(i.documento),i.documento]));
 const capturas=new Map();for(const nome of await fs.readdir(pastaCapturas)){
  if(!/^[a-f0-9]{20}\.json$/.test(nome))continue;const f=path.join(pastaCapturas,nome),c=JSON.parse(await fs.readFile(f,'utf8')),mtime=(await fs.stat(f)).mtimeMs;
  if((capturas.get(c.nome)?.mtime||0)<mtime)capturas.set(c.nome,{...c,mtime,captura:nome});
 }
 const parcial=process.argv.includes('--parcial');const completas=[...capturas.values()].filter(c=>c.contextoNativo&&c.html&&c.docxLocal);
 if(!parcial&&(capturas.size!==98||completas.length!==98))throw Error('Coleta incompleta: '+completas.length+'/98.');
 const guias=[];for(const c of completas){
  if(/exclu[ií]d|arquivad/i.test(c.nome))throw Error('Guia excluída presente na coleta.');
  const documento=nomesDocumentos.get(N.normalizar(c.nome.split(' — ')[0]))||c.nome.split(' — ')[0];
  const g={...extrair(c),documento,origem:c.docxLocal,sha256:hash(c.nativo),captura:c};guias.push(g);
 }
 guias.sort((a,b)=>a.documento.localeCompare(b.documento,'pt-BR')||a.captura.nome.localeCompare(b.captura.nome,'pt-BR'));
 const usados=new Set(),associacoes=[];
 for(const g of guias)for(const item of g.itens){
  const titulo=N.normalizar(item.titulo),candidatos=anterior.indice.filter(i=>!usados.has(i.trigger)&&N.normalizar(i.documento)===N.normalizar(g.documento)&&(N.normalizar(i.titulo)===titulo||titulo.endsWith(N.normalizar(i.titulo))));
  candidatos.sort((a,b)=>Number(N.normalizar(b.texto)===N.normalizar(item.textoFonte))-Number(N.normalizar(a.texto)===N.normalizar(item.textoFonte)));
  if(candidatos[0]){usados.add(candidatos[0].trigger);associacoes.push({documento:g.documento,origem:g.origem,inicio:item.inicio,titulo:item.titulo,trigger:candidatos[0].trigger});}
 }
 const plano=preparar(guias,atuais,associacoes),base=path.join(raiz,'output/reorganizacao-nativa'),staging=path.join(base,'staging'),nativos=path.join(base,'docs-nativos');
 await fs.mkdir(path.join(nativos,'guias'),{recursive:true});
 for(const a of [...plano.externos,...plano.arquivos]){const destino=path.join(staging,a.nome);await fs.mkdir(path.dirname(destino),{recursive:true});await fs.writeFile(destino,a.conteudo);}
 const indice=[];
 for(const g of guias){
  if(!g.itens.length)continue;const c=g.captura,dados=JSON.parse(JSON.parse(c.nativo).data),contexto=c.contextoNativo,id=hash(c.nativo+JSON.stringify(contexto)).slice(0,32);
  const htmlPorTitulo=Object.fromEntries(g.itens.filter(i=>i.avisos['imagem nativa preservada']).map(i=>[i.nativo.tituloPosicao,i.htmlOriginal]));
  await fs.writeFile(path.join(nativos,'guias',id+'.json.gz'),zlib.gzipSync(JSON.stringify({dados,contexto,extras:c.formatosExtras||[],htmlPorTitulo}),{level:6}));
  for(const item of g.itens){const i=plano.relatorio.indice.find(i=>i.origem===g.origem&&i.inicio===item.inicio&&i.titulo===item.titulo);if(!i)throw Error('Índice nativo inconsistente.');
   indice.push({arquivo:i.arquivo,trigger:i.trigger,htmlSha256:i.hashHtml,guia:id,...item.nativo,titulo:item.titulo,origem:c.origem,nome:c.nome});
  }
 }
 await fs.writeFile(path.join(nativos,'indice.json'),JSON.stringify({versao:1,itens:indice},null,2));
 const relatorio={...plano.relatorio,aplicado:false,staging:path.relative(raiz,staging),docsNativos:path.relative(raiz,nativos),hashAnterior:calcularHash(atuais),hashPreparado:calcularHash([...plano.externos,...plano.arquivos]),nativos:indice.length,coletaCompleta:completas.length===98,
  removidos:anterior.indice.filter(i=>!plano.relatorio.indice.some(n=>n.trigger===i.trigger)).map(i=>({trigger:i.trigger,documento:i.documento,titulo:i.titulo,motivo:'Sem correspondência como título real no corpo das guias atuais; exportações antigas incluíam sumários e guias repetidas.'}))};
 relatorio.resumo.topicosComImagens=guias.reduce((s,g)=>s+g.itens.filter(i=>i.avisos['imagem nativa preservada']).length,0);
 await fs.writeFile(path.join(base,'relatorio.json'),JSON.stringify(relatorio,null,2));
 console.log(JSON.stringify({...relatorio.resumo,nativos:indice.length,removidos:relatorio.removidos.length,parcial,staging,nativos},null,2));
}
principal().catch(e=>{console.error(e.stack);process.exitCode=1;});
