'use strict';
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),crypto=require('node:crypto');
const R=require('../shared/remocoesPastas'),D=require('./docsNativos');
function lerRemocoes(caminhos){
 if(!caminhos.remocoesPastas)return {regras:[],invalido:false,mensagem:''};
 try{const obj=JSON.parse(fs.readFileSync(caminhos.remocoesPastas,'utf8'));
  if(obj.versao!==1||!Array.isArray(obj.regras)||obj.regras.some(r=>!R.regraValida(r))||new Set(obj.regras.map(r=>r.id)).size!==obj.regras.length)throw Error('Formato inválido.');
  return {regras:obj.regras,invalido:false,mensagem:''};
 }catch(e){if(e.code==='ENOENT')return {regras:[],invalido:false,mensagem:''};return {regras:[],invalido:true,mensagem:'Não foi possível ler as pastas removidas. O arquivo foi preservado; nenhuma remoção ou restauração será gravada.'};}
}
function lerOuFalhar(c){const l=lerRemocoes(c);if(l.invalido)throw Error(l.mensagem);return l.regras;}
const serializar=regras=>JSON.stringify({versao:1,regras},null,2)+'\n';
const hashRemocoes=c=>{const regras=lerOuFalhar(c);return regras.length?crypto.createHash('sha256').update(JSON.stringify(regras)).digest('hex'):'';};
function aplicarRemocoes(c,arquivos,regras,situacao=[]){
 const originais=new Map(situacao.filter(a=>a.acao==='editar'&&a.estado==='aplicado').map(a=>[a.arquivo+'\n'+a.triggerNovo,a.trigger]));
 return R.filtrarArquivos(arquivos,regras,(arquivo,trigger)=>D.pastaBiblioteca(c,{arquivo,trigger:originais.get(arquivo+'\n'+trigger)||trigger}));
}
async function gravarAtomico(arquivo,conteudo){await fsp.mkdir(path.dirname(arquivo),{recursive:true});const tmp=arquivo+'.tmp';try{await fsp.writeFile(tmp,conteudo,'utf8');await fsp.rename(tmp,arquivo);}catch(e){await fsp.rm(tmp,{force:true}).catch(()=>{});throw e;}}
const lerTexto=arquivo=>fsp.readFile(arquivo,'utf8').catch(e=>{if(e.code==='ENOENT')return null;throw e;});
module.exports={lerRemocoes,lerOuFalhar,serializar,hashRemocoes,aplicarRemocoes,gravarAtomico,lerTexto};
