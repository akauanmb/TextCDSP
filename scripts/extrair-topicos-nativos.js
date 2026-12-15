'use strict';
const F=require('../src/shared/formatacao');
const N=require('../src/shared/docsNativo');
const escapar=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const texto=n=>n.tipo==='texto'?n.valor:(n.filhos||[]).map(texto).join('');
const vazias=new Set(['br','img','meta','hr','input','link','wbr']);
function serializar(n){if(n.tipo==='texto')return escapar(n.valor);const attrs=Object.entries(n.atributos||{}).map(([k,v])=>' '+k+'="'+escapar(v)+'"').join('');return '<'+n.tag+attrs+'>'+ (vazias.has(n.tag)?'':(n.filhos||[]).map(serializar).join('')+'</'+n.tag+'>');}
function extrair(captura){
 const dados=JSON.parse(JSON.parse(captura.nativo).data),r=dados.resolved;
 if(!captura.html||!captura.contextoNativo||!captura.docxLocal)throw Error('Captura completa ausente: '+captura.nome);
 const nos=F.analisarHtml(captura.html),paragrafos=N.paragrafos(r),cabecalhos=paragrafos.filter(p=>[2,3].includes(p.estilo?.ps_hd)&&N.normalizar(p.texto));
 let contador=0;const headings=[],paradas=[];
 const marcar=n=>{n.a=contador++;if(['h1','h2','h3'].includes(n.tag)){paradas.push(n);if(n.tag!=='h1'&&N.normalizar(texto(n)))headings.push(n);}for(const c of n.filhos||[])marcar(c);n.b=contador;};nos.forEach(marcar);
 if(headings.length!==cabecalhos.length)throw Error('Títulos HTML/nativos divergem: '+captura.nome+' ('+headings.length+'/'+cabecalhos.length+')');
 const itens=[];
 for(let i=0;i<cabecalhos.length;i++){
  const p=cabecalhos[i],h=headings[i],titulo=texto(h).trim();
  if(N.normalizar(titulo)!==N.normalizar(p.texto))throw Error('Título HTML/nativo diferente em '+captura.nome+': '+titulo);
  const proxima=paradas.find(n=>n.a>h.a&&(n.tag==='h1'||N.normalizar(texto(n))));const fimHtml=proxima?.a??contador;
  const recortar=n=>{if(n.b<=h.a||n.a>=fimHtml)return null;const c={...n,atributos:{...(n.atributos||{})}};if(n===h)c.tag='h2';else if(['h1','h2','h3'].includes(c.tag))c.tag='p';if(n.filhos)c.filhos=n.filhos.map(recortar).filter(Boolean);return c;};
  const bruto=nos.map(recortar).filter(Boolean).map(serializar).join('');const limpo=F.limparHtml(bruto).html;
  const prox=paragrafos.find(q=>q.inicio>p.inicio&&(q.estilo?.ps_hd===1||([2,3].includes(q.estilo?.ps_hd)&&N.normalizar(q.texto))));
  const limites=N.limitesDeTabelas(r.dsl_spacers,p.inicio,prox?.inicio??r.dsl_spacers.length);
  // Uma seleção inteira de tabela não pode incluir o título do tópico seguinte.
  if(cabecalhos.some(q=>q.posicao!==p.posicao&&q.posicao>=limites.inicio&&q.posicao<limites.fim))throw Error('Mais de um tópico dentro da mesma tabela: '+titulo);
  const ids=(r.dsl_entitypositionmap?.inline||[]).slice(limites.inicio,limites.fim).flat().filter(Boolean);
  const imagem=ids.some(id=>r.dsl_entitymap?.[id]?.ee_eo?.i_cid);
  itens.push({titulo,html:limpo,htmlOriginal:bruto,textoFonte:F.htmlParaTexto(limpo),inicio:p.inicio,fim:limites.fim,nivelOrigem:p.estilo.ps_hd,nativo:{...limites,tituloPosicao:p.posicao},avisos:imagem?{'imagem nativa preservada':1}:{}});
 }
 return {itens,titulos:itens.length,semTopico:paragrafos.filter(p=>!itens.some(i=>p.inicio>=i.nativo.inicio&&p.inicio<i.nativo.fim)&&p.texto.trim()).map(p=>({paragrafo:p.inicio,texto:p.texto}))};
}
module.exports={extrair};
