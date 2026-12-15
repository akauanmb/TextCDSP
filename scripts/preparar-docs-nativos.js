'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const N=require('../src/shared/docsNativo');
const {lerFonte}=require('../src/main/aplicacaoOficiais');
const {validarBiblioteca}=require('../src/shared/validador');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
async function principal(){
 const originais=JSON.parse(await fs.readFile('tmp/topicos-drive-metricas-exatas.json','utf8'));
 const textosDocx=JSON.parse(await fs.readFile('tmp/fontes-docx-texto.json','utf8'));
 const rel=JSON.parse(await fs.readFile('dados-checkpoint/topicos-2026-12-14/ensaio-fidelidade-2026-12-15/preparacao-nao-aplicada.json','utf8'));
 const oficiais=validarBiblioteca(await lerFonte(path.resolve(rel.staging))).snippets;
 const porTrigger=new Map(oficiais.map(s=>[s.trigger,s]));
 const capturas=new Map();for(const nome of await fs.readdir('tmp/docs-nativo')){
  if(!/^[a-f0-9]{20}\.json$/.test(nome))continue;const f=path.join('tmp/docs-nativo',nome),c=JSON.parse(await fs.readFile(f,'utf8')),mtime=(await fs.stat(f)).mtimeMs;
  if((capturas.get(c.nome)?.mtime||0)<mtime)capturas.set(c.nome,{...c,mtime});
 }
 const guias=[...capturas.values()].map(c=>{const dados=JSON.parse(JSON.parse(c.nativo).data),ps=N.paragrafos(dados.resolved);return{...c,dados,doc:N.normalizar(c.nome.split(' — ')[0]),ps:ps.map(p=>({...p,nt:N.normalizar(p.texto)})),nt:N.normalizar(dados.resolved.dsl_spacers)};});
 const pasta=path.resolve('tmp/docs-nativos-preparados');await fs.mkdir(path.join(pasta,'guias'),{recursive:true});
 const indice=[],faltantes=[],usos=new Map(),mapeamento=[];
 for(const g of originais){
  const candidatas=guias.filter(c=>c.doc===N.normalizar(g.documento));
  const original=N.normalizar(textosDocx[g.origem]||'');
  const pontuar=c=>original===c.nt?100000:1000*Math.min(original.length,c.nt.length)/Math.max(original.length,c.nt.length)+g.itens.reduce((v,it)=>v+(c.ps.some(p=>p.nt===N.normalizar(it.titulo))?10:c.nt.includes(N.normalizar(it.titulo))?1:0),0);
  const ord=candidatas.map(c=>({c,score:pontuar(c)})).sort((a,b)=>b.score-a.score);
  if(!g.itens.length)continue;
  const guia=ord[0]?.c;if(!guia){faltantes.push({origem:g.origem,motivo:'guia ausente'});continue;}
  mapeamento.push({origem:g.origem,guia:guia.nome,score:ord[0].score,identico:original===guia.nt});
  const posicoes=[];let depois=-1;
  for(const it of g.itens){
   const titulo=N.normalizar(it.titulo),candidatos=guia.ps.filter(p=>p.inicio>depois&&[2,3].includes(p.estilo?.ps_hd));
   let p=candidatos.find(p=>p.nt===titulo);
   if(!p)p=candidatos.find(p=>(p.nt.startsWith(titulo)||p.nt.endsWith(titulo)||titulo.startsWith(p.nt))&&p.nt.length>30);
   if(!p){faltantes.push({origem:g.origem,guia:guia.nome,titulo:it.titulo,motivo:'título não localizado'});continue;}
   depois=p.inicio;posicoes.push({it,p});
  }
  for(let i=0;i<posicoes.length;i++){
   const {it,p}=posicoes[i];let fim=posicoes[i+1]?.p.inicio??guia.dados.resolved.dsl_spacers.length;
   const secao=guia.ps.find(q=>q.inicio>p.inicio&&q.inicio<fim&&q.estilo?.ps_hd===1);if(secao)fim=secao.inicio;
   const limites=N.limitesDeTabelas(guia.dados.resolved.dsl_spacers,p.inicio,fim);
   const registro=rel.indice.find(x=>x.origem===g.origem&&x.inicio===it.inicio&&x.titulo===it.titulo);
   if(!registro)throw Error('Atalho anterior não localizado: '+it.titulo);
   const s=porTrigger.get(registro.trigger);if(!s)throw Error('Atalho ausente no staging.');
   const id=hash(guia.nativo).slice(0,32);usos.set(id,guia);
   indice.push({arquivo:s.arquivo,trigger:s.trigger,htmlSha256:hash(s.saida),guia:id,inicio:limites.inicio,fim:limites.fim,tituloPosicao:p.posicao,titulo:it.titulo,origem:guia.origem,nome:guia.nome});
  }
 }
 for(const [id,g]of usos){const extras=g.formatosExtras||[],contexto={...(g.contextoNativo||((extras[0]&&JSON.parse(extras[0].text))||{}))};delete contexto.data;
  await fs.writeFile(path.join(pasta,'guias',id+'.json.gz'),zlib.gzipSync(JSON.stringify({dados:g.dados,extras,contexto}),{level:6}));
 }
 await fs.writeFile(path.join(pasta,'indice.json'),JSON.stringify({versao:1,itens:indice},null,2));
 await fs.writeFile('tmp/nativos-preparacao.json',JSON.stringify({total:indice.length,guias:usos.size,faltantes,mapeamento},null,2));
 console.log(JSON.stringify({total:indice.length,guias:usos.size,faltantes:faltantes.length,amostra:faltantes.slice(0,5)},null,2));
}
principal().catch(e=>{console.error(e.stack);process.exitCode=1;});
