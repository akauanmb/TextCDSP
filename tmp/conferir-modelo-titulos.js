const fs=require('fs'),F=require('../src/shared/formatacao'),M=require('../src/shared/editorModelo');
const itens=JSON.parse(fs.readFileSync('tmp/topicos-com-titulos.json','utf8'));
// Compare o texto visível e os destinos dos links separadamente: o modelo junta links adjacentes
// iguais, então a representação textual que acrescenta URLs pode mudar sem mudar o documento.
const texto=(h)=>{
  const ler=(nos)=>nos.map(n=>n.tipo==='texto'?n.valor:((['p','h2','li','br','td','th','tr'].includes(n.tag)?' ':'')+ler(n.filhos||[])+(['p','h2','li','br','td','th','tr'].includes(n.tag)?' ':''))).join('');
  return F.repararEntidadesLiterais(ler(F.analisarHtml(h))).replace(/\s+/g,' ').trim();
};
const links=(h)=>{
  const destinos=new Set();
  const ler=(nos)=>{for(const n of nos)if(n.tipo==='elemento'){if(n.tag==='a')destinos.add(n.atributos.href);ler(n.filhos||[]);}};
  ler(F.analisarHtml(h));return JSON.stringify([...destinos].sort());
};
const n=(h)=>(h.match(/<h2(?:\s|>)/g)||[]).length;
const falhas=[];let titulos=0;
for(const i of itens){const h=F.limparHtml(i.html).html;const m=M.htmlParaModelo(h),salvo=M.modeloParaHtml(m);titulos+=n(h);if(n(h)!==n(salvo)||texto(h)!==texto(salvo)||links(h)!==links(salvo))falhas.push({origem:i.origem,antes:n(h),depois:n(salvo),textoIgual:texto(h)===texto(salvo),linksIguais:links(h)===links(salvo)});}
fs.writeFileSync('tmp/titulo2-conferencia-modelo.json',JSON.stringify({documentos:itens.length,titulos,falhas},null,2));
console.log(JSON.stringify({documentos:itens.length,titulos,falhas:falhas.length,primeiras:falhas.slice(0,8)},null,2));
if(falhas.length)process.exitCode=1;
