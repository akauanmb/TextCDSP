'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),YAML=require('yaml');
const F=require('../src/shared/formatacao'),N=require('../src/shared/docsNativo');
const {numero,titulo}=require('./planejar-estrutura-drive');
const {lerFonte,calcularHash}=require('../src/main/aplicacaoOficiais');
const {validarBiblioteca}=require('../src/shared/validador');
const {montarArvore}=require('../src/shared/arvore');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function documentoInteiro(c){
 if(!c.html||!c.contextoNativo||(!c.docxLocal&&!c.erroDocx)||!c.fonteId)throw Error('Captura incompleta.');
 const dados=JSON.parse(JSON.parse(c.nativo).data);
 if(!N.normalizar(dados.resolved.dsl_spacers))return null;
 // O arquivo já é um tópico. Nenhum trecho ou nível de título da fonte é alterado
 // no transporte nativo. A lista do editor oferece apenas h2 para a prévia HTML.
 const html=F.limparHtml(c.html.replace(/<(\/?)h[13](?=[\s>])/gi,'<$1h2')).html;
 return {dados,html,label:titulo(c.nomeArquivo),tituloPosicao:null,inicio:0,fim:dados.resolved.dsl_spacers.length};
}
async function principal(){
 const raiz=path.resolve(__dirname,'..'),coleta=path.join(raiz,'tmp/topicos-fragmentados-2026-12-16'),saida=path.join(raiz,'output/estrutura-drive-2026-12-16');
 const plano=JSON.parse(await fs.readFile(path.join(coleta,'plano.json'))),anteriores=await lerFonte(path.join(raiz,'snippets-oficiais'));
 const capturas=new Map;for(const nome of await fs.readdir(coleta))if(/^[a-f0-9]{20}\.json$/.test(nome)){const c=JSON.parse(await fs.readFile(path.join(coleta,nome)));if(c.fonteId)capturas.set(c.fonteId,c);}
 const faltam=plano.faltantes.filter(a=>!capturas.has(a.id));if(faltam.length&&!process.argv.includes('--parcial'))throw Error('Faltam coletar '+faltam.length+' documentos.');
 const nativos=JSON.parse(await fs.readFile(path.join(raiz,'docs-nativos/indice.json')));
 nativos.pastasBiblioteca=plano.pastas.map(p=>p.caminho);
 const organizacao=new Map(plano.organizacao.map(i=>[i.arquivo+'\n'+i.trigger,i]));
 for(const i of nativos.itens){const o=organizacao.get(i.arquivo+'\n'+i.trigger);if(!o)throw Error('Tópico anterior sem organização.');i.pastaBiblioteca=o.pastaBiblioteca;}
 const alterados=new Map,adicionados=[],vazios=[];
 await fs.mkdir(path.join(saida,'docs-nativos/guias'),{recursive:true});
 for(const a of plano.faltantes){const c=capturas.get(a.id);if(!c)continue;const d=documentoInteiro(c);if(!d){vazios.push(a);continue;}
  const arquivo=nativos.itens.find(i=>numero(i.arquivo)===a.numero)?.arquivo;if(!arquivo)throw Error('Categoria anterior ausente: '+a.pasta);
  if(!alterados.has(arquivo))alterados.set(arquivo,YAML.parse(anteriores.find(f=>f.nome===arquivo).conteudo));
  const trigger=';drive'+hash(a.id).slice(0,12),guia=hash(c.nativo+JSON.stringify(c.contextoNativo)).slice(0,32);
  alterados.get(arquivo).matches.push({trigger,label:d.label,html:d.html});
  nativos.itens.push({arquivo,trigger,htmlSha256:hash(d.html),guia,inicio:d.inicio,fim:d.fim,tituloPosicao:null,titulo:d.label,origem:c.origem,nome:c.nome,pastaBiblioteca:a.pasta,fonteId:a.id,documentoCompleto:true});
  await fs.writeFile(path.join(saida,'docs-nativos/guias',guia+'.json.gz'),zlib.gzipSync(JSON.stringify({dados:d.dados,contexto:c.contextoNativo,extras:c.formatosExtras||[],htmlPorTitulo:{null:c.html}})));
  adicionados.push({id:a.id,pasta:a.pasta,arquivo,trigger,label:d.label,guia});
 }
 const arquivos=anteriores.map(a=>alterados.has(a.nome)?{nome:a.nome,conteudo:YAML.stringify(alterados.get(a.nome),{lineWidth:0,defaultStringType:'QUOTE_DOUBLE'})}:a),v=validarBiblioteca(arquivos);
 if(v.erros.length)throw Error(JSON.stringify(v.erros.slice(0,5)));
 const antigos=validarBiblioteca(anteriores).snippets;
 for(const a of antigos){const s=v.snippets.find(s=>s.arquivo===a.arquivo&&s.trigger===a.trigger);if(!s||s.saida!==a.saida||s.label!==a.label)throw Error('Tópico anterior alterado: '+a.trigger);}
 const organizar=s=>{const i=nativos.itens.find(i=>i.arquivo===s.arquivo&&i.trigger===s.trigger);return i?{...s,pasta:i.pastaBiblioteca,categoria:i.pastaBiblioteca+'/Atalhos'}:s;};
 const arvore=montarArvore(v.snippets.map(organizar),[],{},nativos.pastasBiblioteca),topicos=arvore.find(n=>n.caminho==='Tópicos');
 let pastas=0,gruposArtificiais=0;const visitar=n=>{if(n.tipo==='pasta'&&n.caminho.startsWith('Tópicos/'))pastas++;if(n.tipo==='arquivo'&&/^Atalhos?$/i.test(n.nome))gruposArtificiais++;n.filhos.forEach(visitar);};visitar(topicos);
 if(pastas!==plano.pastas.length||gruposArtificiais)throw Error('Árvore divergente do Drive.');
 for(const a of arquivos){const p=path.join(saida,'oficiais',a.nome);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,a.conteudo);}
 for(const guia of new Set(nativos.itens.filter(i=>!i.documentoCompleto).map(i=>i.guia)))await fs.copyFile(path.join(raiz,'docs-nativos/guias',guia+'.json.gz'),path.join(saida,'docs-nativos/guias',guia+'.json.gz'));
 await fs.writeFile(path.join(saida,'docs-nativos/indice.json'),JSON.stringify(nativos,null,2));
 const relatorio={aplicado:false,coletaCompleta:!faltam.length,hashAnterior:calcularHash(anteriores),hashPreparado:calcularHash(arquivos),resumo:{pastasDrive:pastas,arquivosDrive:plano.arquivos.length,topicosAnteriores:antigos.filter(s=>s.arquivo.startsWith('Tópicos/')).length,adicionados:adicionados.length,vazios:vazios.length,faltam: faltam.length,topicos:topicos.total,oficiais:v.snippets.length,gruposAtalhos:gruposArtificiais,anterioresPreservados:antigos.length},adicionados,vazios,pendentes:faltam,organizacao:plano.organizacao,pastas:plano.pastas,arvore:arvore.map(function reduzir(n){return{tipo:n.tipo,nome:n.nome,caminho:n.caminho,total:n.total,...(n.tipo==='snippet'?{}:{filhos:n.filhos.map(reduzir)})};})};
 await fs.writeFile(path.join(saida,'relatorio.json'),JSON.stringify(relatorio,null,2));console.log(JSON.stringify(relatorio.resumo,null,2));
}
module.exports={documentoInteiro};if(require.main===module)principal().catch(e=>{console.error(e.stack);process.exitCode=1;});
