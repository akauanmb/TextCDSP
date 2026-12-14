'use strict';

// Auditoria somente de leitura dos oficiais. Não remove nem modifica snippets.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const YAML = require('yaml');
const F = require('../src/shared/formatacao');
const { lerFonte, calcularHash } = require('../src/main/aplicacaoOficiais');
const { montarArvore } = require('../src/shared/arvore');

const hash = (v) => crypto.createHash('sha256').update(v).digest('hex');
const normalizar = (v) => String(v).normalize('NFC').replace(/\s+/g, ' ').trim();
const titulo = (v) => normalizar(v).replace(/^\d+\s*[-–.]\s*/, '').replace(/[_ .]+$/g,'').toLocaleLowerCase('pt-BR');
function conteudoVisivel(html) {
  const ler=(nos)=>nos.map(n=>n.tipo==='texto'?n.valor:((['p','h2','li','br','td','th','tr'].includes(n.tag)?' ':'')+ler(n.filhos||[])+(['p','h2','li','br','td','th','tr'].includes(n.tag)?' ':''))).join('');
  return normalizar(ler(F.analisarHtml(html)));
}
function agrupar(itens, chave) {
  const grupos=new Map();
  for(const i of itens){const k=chave(i);if(!k)continue;if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push(i);}
  return [...grupos.values()].filter(g=>g.length>1);
}
const resumo=(i)=>({id:i.id,trigger:i.trigger,label:i.label,arquivo:i.arquivo,origem:i.origem,imagens:i.imagens,caracteres:i.texto.length});
async function main(){
  const raiz=path.resolve(__dirname,'..');
  const fontes=await lerFonte(path.join(raiz,'snippets-oficiais'));
  const origem=JSON.parse(await fs.readFile(path.join(raiz,'tmp/topicos-com-titulos.json'),'utf8').catch(e=>{if(e.code==='ENOENT')return '[]';throw e;}));
  const porAtalho=new Map(origem.map(i=>[';top'+hash(i.origem).slice(0,12),i]));
  const itens=[];
  for(const f of fontes)for(const s of YAML.parse(f.conteudo).matches||[]){
    const o=porAtalho.get(s.trigger),html=s.html||null,saida=html||s.replace||s.markdown||'';
    const texto=html?conteudoVisivel(html):normalizar(saida);
    itens.push({id:itens.length+1,trigger:s.trigger,label:s.label||'',arquivo:f.nome,pasta:f.nome.slice(0,Math.max(0,f.nome.lastIndexOf('/'))),categoria:f.nome.replace(/\.yml$/i,''),origem:o?.origem||null,imagens:o?.avisos?.['imagem ou objeto não suportado']||0,html,saida,texto,vars:JSON.stringify(s.vars||[])});
  }
  const topicos=itens.filter(i=>i.arquivo.startsWith('Tópicos/'));
  const porCategoria={};for(const i of topicos){const p=i.arquivo.slice('Tópicos/'.length).split('/')[0].replace(/\.yml$/i,'');porCategoria[p]=(porCategoria[p]||0)+1;}
  const textoGrupos=agrupar(itens,i=>i.texto?i.texto+'\u0000'+i.vars:null);
  const htmlGrupos=agrupar(itens,i=>JSON.stringify([i.html?'html':'texto',i.saida,i.vars]));
  const topGrupos=agrupar(topicos,i=>i.texto?i.texto+'\u0000'+i.vars:null);
  const rotulosGrupos=agrupar(topicos,i=>titulo(i.label)).filter(g=>new Set(g.map(i=>i.texto)).size>1);
  const principal=textoGrupos.map((g,k)=>({id:k+1,ocorrencias:g.length,repeticoes:g.length-1,htmlIgual:new Set(g.map(i=>i.html?'html:'+i.html:'texto:'+i.saida)).size===1,comImagens:g.some(i=>i.imagens>0),previa:g[0].texto.slice(0,1100),itens:g.map(resumo)})).sort((a,b)=>b.ocorrencias-a.ocorrencias);
  const foraTopicos=principal.filter(g=>g.itens.every(i=>!i.arquivo.startsWith('Tópicos/')));
  const arvore=montarArvore(itens);
  const totalArvore=arvore.find(n=>n.caminho==='Tópicos')?.total;
  if(totalArvore!==topicos.length)throw Error('A contagem da árvore divergiu da biblioteca.');
  const dados={versao:JSON.parse(await fs.readFile(path.join(raiz,'package.json'),'utf8')).version,totalOficiais:itens.length,totalTopicos:topicos.length,totalArvore,porCategoria,gruposTextoIgual:principal.length,gruposTextoIgualEmTopicos:topGrupos.length,repeticoesTextoEmTopicos:topGrupos.reduce((s,g)=>s+g.length-1,0),textosDistintosEmTopicos:new Set(topicos.map(i=>i.texto+'\u0000'+i.vars)).size,gruposHtmlIgual:htmlGrupos.length,gruposForaTopicos:foraTopicos.length,grupos:principal,mesmoTituloTextoDiferente:rotulosGrupos.map((g,k)=>({id:k+1,titulo:titulo(g[0].label),itens:g.map(resumo)})),inventario:itens.map(resumo)};
  const destino=path.join(raiz,'output/auditoria-duplicados');await fs.mkdir(destino,{recursive:true});
  dados.hashBiblioteca=calcularHash(fontes);
  if(calcularHash(await lerFonte(path.join(raiz,'snippets-oficiais')))!==dados.hashBiblioteca)throw Error('A biblioteca mudou durante a auditoria; rode novamente.');
  await fs.writeFile(path.join(destino,'auditoria.json'),JSON.stringify(dados,null,2));
  console.log(JSON.stringify({...dados,grupos:principal.slice(0,12).map(g=>({id:g.id,n:g.ocorrencias,htmlIgual:g.htmlIgual,comImagens:g.comImagens,titulo:g.itens[0].label,pastas:[...new Set(g.itens.map(i=>i.arquivo))]})),inventario:undefined,mesmoTituloTextoDiferente:rotulosGrupos.length},null,2));
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});
