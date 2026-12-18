'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const N=require('../shared/docsNativo');
const {codigoDoAtalho}=require('../shared/ganchoPreenchimento');
const hash=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
const indices=new Map(),guias=new Map();
const pastaValida=p=>typeof p==='string'&&p.startsWith('Tópicos/')&&!p.split('/').some(s=>!s||s==='.'||s==='..'||s.includes('\\'));
function lerIndice(caminhos){
 const pasta=caminhos.docsNativos;if(!pasta)return new Map();const arquivo=path.join(pasta,'indice.json');
 let stat;try{stat=fs.statSync(arquivo);}catch(e){if(e.code==='ENOENT'){indices.delete(arquivo);return new Map();}throw e;}
 const anterior=indices.get(arquivo);if(anterior?.mtime===stat.mtimeMs&&anterior.tamanho===stat.size&&anterior.ctime===stat.ctimeMs&&anterior.ino===stat.ino)return anterior.itens;
 const conteudo=fs.readFileSync(arquivo,'utf8'),obj=JSON.parse(conteudo);if(obj.versao!==1||!Array.isArray(obj.itens))throw Error('Índice nativo inválido.');
 const itens=new Map();for(const i of obj.itens){
  if(typeof i.arquivo!=='string'||typeof i.trigger!=='string'||!/^\w{32}$/.test(i.guia)||!/^[a-f0-9]{64}$/.test(i.htmlSha256)||![i.inicio,i.fim].every(Number.isSafeInteger)||(i.tituloPosicao!==null&&!Number.isSafeInteger(i.tituloPosicao))||(i.pastaBiblioteca!==undefined&&!pastaValida(i.pastaBiblioteca)))throw Error('Entrada nativa inválida.');
  itens.set(i.arquivo+'\n'+i.trigger,i);
 }
 const pastas=obj.pastasBiblioteca||[];if(!Array.isArray(pastas)||pastas.some(p=>!pastaValida(p)))throw Error('Pastas da biblioteca inválidas.');
 indices.set(arquivo,{mtime:stat.mtimeMs,tamanho:stat.size,ctime:stat.ctimeMs,ino:stat.ino,itens,pastas,hash:hash(conteudo)});return itens;
}
function localizar(caminhos,snippet){
 const i=lerIndice(caminhos).get(snippet.arquivo+'\n'+snippet.trigger);
 return i&&snippet.formato==='html'&&!snippet.temVariaveis&&i.htmlSha256===hash(snippet.saida)?i:null;
}
function vincular(caminhos,snippets){return snippets.map(s=>localizar(caminhos,s)?{...s,docsNativo:true}:s);}
async function preparar(caminhos,snippet){
 const i=localizar(caminhos,snippet);if(!i)return null;
 const arquivo=path.join(caminhos.docsNativos,'guias',i.guia+'.json.gz');const st=fs.statSync(arquivo);
 let guia=guias.get(arquivo);if(!guia||guia.mtime!==st.mtimeMs){
  const conteudo=JSON.parse(zlib.gunzipSync(await fs.promises.readFile(arquivo),{maxOutputLength:64*1024*1024}).toString('utf8'));
  guia={mtime:st.mtimeMs,conteudo};if(guias.size>=3)guias.delete(guias.keys().next().value);guias.set(arquivo,guia);
 }
 const dados=N.recortarDados(guia.conteudo.dados,i.inicio,i.fim,i.tituloPosicao);
 const contexto=guia.conteudo.contexto||{};
 const formatos={[N.MIME_DOCS]:N.envolver(dados,contexto)};
 const htmlOriginal=guia.conteudo.htmlPorTitulo?.[i.tituloPosicao];
 if(htmlOriginal)formatos['text/html']=htmlOriginal;
 for(const e of guia.conteudo.extras||[])if(e.mimeType===N.MIME_IMAGENS)formatos[N.MIME_IMAGENS]=e.text;
 return formatos;
}
function temCodigo(caminhos,codigo){return [...lerIndice(caminhos).values()].some(i=>codigoDoAtalho(i.arquivo,i.trigger)===codigo);}
function hashIndice(caminhos){lerIndice(caminhos);return caminhos.docsNativos?indices.get(path.join(caminhos.docsNativos,'indice.json'))?.hash||'':'';}
function pastaBiblioteca(caminhos,snippet,indice=lerIndice(caminhos)){return indice.get(snippet.arquivo+'\n'+(snippet.triggerOriginal||snippet.trigger))?.pastaBiblioteca||null;}
function pastasDaBiblioteca(caminhos){lerIndice(caminhos);return caminhos.docsNativos?[...(indices.get(path.join(caminhos.docsNativos,'indice.json'))?.pastas||[])]:[];}
function origemBiblioteca(caminhos,snippet,indice=lerIndice(caminhos)){
 const i=indice.get(snippet.arquivo+'\n'+(snippet.triggerOriginal||snippet.trigger));
 if(!i)return null;
 return {id:typeof i.origem==='string'&&i.origem?i.origem:'nativo:'+i.guia,nome:typeof i.nome==='string'&&i.nome?i.nome:'Guia de origem '+i.guia.slice(0,8)};
}
module.exports={lerIndice,localizar,vincular,preparar,temCodigo,hashIndice,pastaBiblioteca,pastasDaBiblioteca,origemBiblioteca};
