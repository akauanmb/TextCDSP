'use strict';
const YAML=require('yaml');
const dentro=(caminho,pai)=>caminho===pai||caminho.startsWith(pai+'/');
function regraValida(r){
 return r&&typeof r.id==='string'&&/^[a-f0-9]{24}$/.test(r.id)&&['pasta','arquivo','pessoal'].includes(r.tipo)&&typeof r.caminho==='string'&&typeof r.nome==='string'&&Number.isSafeInteger(r.quantidade)&&r.quantidade>=0&&Number.isSafeInteger(r.subpastas)&&r.subpastas>=0&&
 (r.tipo==='pessoal'?r.caminho===':pessoal'&&typeof r.conteudo==='string':!r.caminho.startsWith(':')&&!r.caminho.split('/').some(p=>!p||p==='.'||p==='..'||p.includes('\\')||p.includes('\0')));
}
function abrangido(regra,info){return regra.tipo==='pasta'?dentro(info.pasta,regra.caminho):regra.tipo==='arquivo'?info.categoria===regra.caminho:false;}
function informacao(arquivo,pastaNativa){const categoria=arquivo.replace(/\.ya?ml$/i,'');return pastaNativa?{pasta:pastaNativa,categoria:pastaNativa+'/Atalhos'}:{pasta:categoria.includes('/')?categoria.slice(0,categoria.lastIndexOf('/')):'',categoria};}
function filtrarArquivos(arquivos,regras,resolver=()=>null){
 const oficiais=regras.filter(r=>r.tipo!=='pessoal');if(!oficiais.length)return arquivos;
 return arquivos.map(a=>{
  const d=YAML.parseDocument(a.conteudo);if(d.errors.length)throw Error('Arquivo oficial inválido.');
  const matches=d.get('matches',true);if(!YAML.isSeq(matches))return a;
  const restantes=matches.items.filter(m=>{const trigger=m.get?.('trigger');return !oficiais.some(r=>abrangido(r,informacao(a.nome,resolver(a.nome,trigger))));});
  if(restantes.length===matches.items.length)return a;
  matches.items=restantes;return {...a,conteudo:d.toString({lineWidth:0})};
 });
}
function pastaVisivel(pasta,regras){return !regras.some(r=>r.tipo==='pasta'&&dentro(pasta,r.caminho));}
module.exports={dentro,regraValida,abrangido,informacao,filtrarArquivos,pastaVisivel};
