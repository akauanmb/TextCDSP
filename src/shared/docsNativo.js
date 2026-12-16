'use strict';
// Conteúdo nativo do Google Docs. Sem conversão de fontes, medidas, tabelas ou notas.
const MIME_DOCS='application/x-vnd.google-docs-document-slice-clip+wrapped';
const MIME_IMAGENS='application/x-vnd.google-docs-image-clip+wrapped';
const normalizar=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
function paragrafos(r){
 const ps=r.dsl_styleslices.find(s=>s.stsl_type==='paragraph')?.stsl_styles||[],t=r.dsl_spacers,lista=[];
 let inicio=0;for(let i=0;i<t.length;i++)if(t[i]==='\n'){lista.push({inicio,fim:i+1,posicao:i,texto:t.slice(inicio,i).replace(/[\u0000-\u001f\ue000-\uf8ff]/g,''),estilo:ps[i]||null});inicio=i+1;}
 return lista;
}
function limitesDeTabelas(texto,inicio,fim){
 const pilha=[];for(let i=0;i<texto.length;i++){
  if(texto.charCodeAt(i)===16)pilha.push(i);
  if(texto.charCodeAt(i)===17){const a=pilha.pop();if(a===undefined)throw Error('Tabela nativa desbalanceada.');if(a<inicio&&i>=inicio)inicio=a;if(a<fim&&i>=fim)fim=i+1;}
 }
 if(pilha.length)throw Error('Tabela nativa incompleta.');
 // A quebra após o fechamento da tabela pertence ao bloco, sem incorporar o próximo.
 if(texto[fim]==='\n')fim++;
 return {inicio,fim};
}
function recortarDados(dados,inicio,fim,tituloPosicao){
 const r=dados.resolved;
 if(typeof r?.dsl_spacers!=='string'||!Array.isArray(r.dsl_styleslices)||!Array.isArray(r.dsl_metastyleslices))throw Error('Conteúdo nativo inválido.');
 if(!Number.isSafeInteger(inicio)||!Number.isSafeInteger(fim)||inicio<0||fim<=inicio||fim>r.dsl_spacers.length||(tituloPosicao!==null&&(!Number.isSafeInteger(tituloPosicao)||tituloPosicao<inicio||tituloPosicao>=fim)))throw Error('Limites nativos inválidos.');
 // Um arquivo separado já contém o tópico completo. Conservar também os mapas
 // auxiliares e entidades sem referências posicionais, sem reconstruí-los.
 if(inicio===0&&fim===r.dsl_spacers.length&&tituloPosicao===null)return structuredClone(dados);
 const novo={...dados,resolved:{...r,dsl_spacers:r.dsl_spacers.slice(inicio,fim)}};
 for(const campo of ['dsl_styleslices','dsl_metastyleslices'])novo.resolved[campo]=r[campo].map(s=>{
  const copia={...s};const origem=s.stsl_styles;if(!Array.isArray(origem))throw Error('Fatia nativa inválida.');
  copia.stsl_styles=origem.length<=1?structuredClone(origem):structuredClone(origem.slice(inicio,fim));
  if(['text','link','language'].includes(s.stsl_type)&&!copia.stsl_styles[0])for(let i=Math.min(inicio,origem.length-1);i>=0;i--)if(origem[i]){copia.stsl_styles[0]=structuredClone(origem[i]);break;}
  return copia;
 });
 novo.resolved.dsl_entitypositionmap=Object.fromEntries(Object.entries(r.dsl_entitypositionmap||{}).map(([k,v])=>[k,Array.isArray(v)?v.slice(inicio,fim):structuredClone(v)]));
 const usados=new Set();const procurar=v=>{if(typeof v==='string'&&Object.hasOwn(r.dsl_entitymap||{},v))usados.add(v);else if(Array.isArray(v))v.forEach(procurar);else if(v&&typeof v==='object')Object.values(v).forEach(procurar);};
 procurar(novo.resolved.dsl_entitypositionmap);for(const id of usados)procurar(r.dsl_entitymap[id]);
 novo.resolved.dsl_entitymap=Object.fromEntries([...usados].map(id=>[id,r.dsl_entitymap[id]]));
 novo.resolved.dsl_entitytypemap=Object.fromEntries([...usados].filter(id=>Object.hasOwn(r.dsl_entitytypemap||{},id)).map(id=>[id,r.dsl_entitytypemap[id]]));
 if(tituloPosicao!==null){
  const estilo=novo.resolved.dsl_styleslices.find(s=>s.stsl_type==='paragraph')?.stsl_styles[tituloPosicao-inicio];
  if(!estilo)throw Error('Título sem estilo nativo.');estilo.ps_hd=2;
 }
 return novo;
}
function envolver(dados,contexto={}){return JSON.stringify({dct:'kix',ds:false,cses:false,sm:'other',si:'',...contexto,data:JSON.stringify(dados)});}
module.exports={MIME_DOCS,MIME_IMAGENS,normalizar,paragrafos,limitesDeTabelas,recortarDados,envolver};
