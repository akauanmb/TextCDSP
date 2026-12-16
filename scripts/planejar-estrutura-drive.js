'use strict';
const fs=require('node:fs'),path=require('node:path');
const N=require('../src/shared/docsNativo'),F=require('../src/shared/formatacao');
const raiz=path.resolve(__dirname,'..'),base=path.join(raiz,'tmp/topicos-fragmentados-2026-12-16');
const titulo=s=>String(s).replace(/\.docx$/i,'').replace(/^\d+\s*[-–—.]\s*/,'').trim();
const chave=s=>String(s).split('/').map(N.normalizar).join('/');
const numero=s=>String(s).match(/(?:^|\/)(\d+(?:\.\d+)?)\. /)?.[1];
const tituloNormalizado=s=>N.normalizar(String(s).replace(/\.dd$/i,'')).replace(/x{3,}/g,'xxx');
const texto=n=>n.tipo==='texto'?n.valor:(n.filhos||[]).map(texto).join('');
function principal(){
 const inv=JSON.parse(fs.readFileSync(path.join(base,'inventario.json')));if(inv.fila.length)throw Error('Inventário incompleto.');
 const indice=JSON.parse(fs.readFileSync(path.join(raiz,'docs-nativos/indice.json'))).itens;
 const antigos=JSON.parse(fs.readFileSync(path.join(raiz,'tmp/topicos-extraidos.json'))),aliases=new Map();
 for(const a of antigos){const p=a.origem.split('/');if(!/^\d/.test(p[1]||'')||p.slice(1,-1).some(s=>/arquivad|exclus[aã]o|exclu[ií]dos/i.test(s)))continue;
  const nos=F.analisarHtml(a.html),primeiros=[];const visitar=n=>{if(['p','h2','h3'].includes(n.tag)&&texto(n).trim())primeiros.push(texto(n).trim());else(n.filhos||[]).forEach(visitar);};nos.forEach(visitar);
  aliases.set(chave('Tópicos/'+p.slice(1).join('/').replace(/\.docx$/i,'')),primeiros[0]||'');
 }
 const arquivos=inv.pastas.flatMap(p=>p.arquivosVisiveis.filter(a=>/(?:Google Docs|Documentos Google)(?: compartilhado| Shared)?$/i.test(a.tipo||'')).map(a=>{
  const nome=(a.tipo||'').replace(/ (?:Google Docs|Documentos Google)(?: compartilhado| Shared)?$/i,'')||a.nome;
  const esperado=aliases.get(chave(p.caminho+'/'+nome))||titulo(nome);
  return {...a,nome,pasta:p.caminho,numero:numero(p.caminho),tituloEsperado:esperado,aliases:[...new Set([titulo(nome),esperado].map(tituloNormalizado).filter(Boolean))]};
 }));
 const porNumero=new Map;for(const i of indice){const n=numero(i.arquivo),guia=i.nome.split(' — ').slice(1).join(' — '),pastas=inv.pastas.filter(p=>numero(p.caminho)===n);
  const exata=pastas.find(p=>N.normalizar(p.nome)===N.normalizar(guia));
  i.pastaInferida=(exata||pastas.find(p=>p.pai==='Tópicos')).caminho;
  if(!porNumero.has(n))porNumero.set(n,[]);porNumero.get(n).push(i);
 }
 const coincide=(a,b)=>a===b||(Math.min(a.length,b.length)>=45&&(a.startsWith(b)||b.startsWith(a)));
 for(const a of arquivos){a.correspondencias=(porNumero.get(a.numero)||[]).filter(i=>i.pastaInferida===a.pasta&&a.aliases.some(t=>coincide(t,tituloNormalizado(i.titulo)))).map(i=>({arquivo:i.arquivo,trigger:i.trigger,nome:i.nome}));
  a.excluidoPorDecisaoAnterior=a.numero==='02'&&a.aliases.some(t=>t.startsWith('medicamentofederaldogrupo1a'));
 }
 const organizacao=[],semCorrespondencia=[];
 for(const i of indice){const n=numero(i.arquivo),guia=i.nome.split(' — ').slice(1).join(' — '),candidatos=arquivos.filter(a=>a.correspondencias.some(c=>c.arquivo===i.arquivo&&c.trigger===i.trigger));
  const pastasCategoria=inv.pastas.filter(p=>numero(p.caminho)===n),raizCategoria=pastasCategoria.find(p=>p.pai==='Tópicos');if(!raizCategoria)throw Error('Categoria sem pasta: '+i.arquivo);
  const mesmaGuia=pastasCategoria.find(p=>N.normalizar(p.nome)===N.normalizar(guia));
  const preferido=candidatos.find(a=>a.pasta===mesmaGuia?.caminho)||candidatos[0];
  const pasta=preferido?.pasta||mesmaGuia?.caminho||i.pastaInferida||raizCategoria.caminho;
  organizacao.push({arquivo:i.arquivo,trigger:i.trigger,pastaBiblioteca:pasta,fonte:preferido?.id||null});
  if(!preferido)semCorrespondencia.push({titulo:i.titulo,guia,pasta,trigger:i.trigger});
 }
 const faltantes=arquivos.filter(a=>!a.correspondencias.length&&!a.excluidoPorDecisaoAnterior);
 const plano={raiz:inv.raiz,pastas:inv.pastas.map(({id,caminho,pai})=>({id,caminho,pai})),arquivos,organizacao,faltantes,semCorrespondencia,resumo:{pastas:inv.pastas.length,arquivos:arquivos.length,topicosAtuais:indice.length,arquivosRepresentados:arquivos.filter(a=>a.correspondencias.length).length,faltantes:faltantes.length,excluidosPorDecisaoAnterior:arquivos.filter(a=>a.excluidoPorDecisaoAnterior).length,atuaisSemArquivoDireto:semCorrespondencia.length}};
 fs.writeFileSync(path.join(base,'plano.json'),JSON.stringify(plano,null,2));console.log(JSON.stringify(plano.resumo,null,2));console.log('Sem arquivo direto:',semCorrespondencia.slice(0,8));console.log('Faltantes:',faltantes.slice(0,8).map(a=>({nome:a.nome,pasta:a.pasta})));
}
module.exports={titulo,chave,numero};if(require.main===module)principal();
