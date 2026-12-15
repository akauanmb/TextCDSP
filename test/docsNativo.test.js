'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const N=require('../src/shared/docsNativo');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const main=require('../src/main/docsNativos');
function dados(){const texto='Antes\nTítulo\nCorpo*\nDepois\n',p=Array(texto.length).fill(null),t=Array(texto.length).fill(null);p[12]={ps_hd:3,ps_bt:{brdr_w:0.5},ps_ifl:0};p[19]={ps_hd:0,ps_ifl:35.45,ps_ls:1.15};t[0]={ts_ff:'Times New Roman',ts_fs:14};const inline=Array(texto.length).fill(null);inline[18]='imagem1';return {resolved:{dsl_spacers:texto,dsl_styleslices:[{stsl_type:'paragraph',stsl_styles:p},{stsl_type:'text',stsl_styles:t}],dsl_metastyleslices:[],dsl_entitypositionmap:{inline},dsl_entitymap:{imagem1:{dimensoes:[100,50]}},dsl_relateddocslices:{nota1:{dsl_spacers:'Nota'}}}};}
test('recorte nativo mantém posições de objetos, notas, fontes e medidas, alterando só o título',()=>{
 const d=dados(),antes=JSON.stringify(d),r=N.recortarDados(d,6,20,12).resolved;
 assert.equal(JSON.stringify(d),antes);assert.equal(r.dsl_spacers,'Título\nCorpo*\n');
 assert.equal(r.dsl_entitypositionmap.inline[12],'imagem1');assert.deepEqual(r.dsl_entitymap,d.resolved.dsl_entitymap);assert.deepEqual(r.dsl_relateddocslices,d.resolved.dsl_relateddocslices);
 assert.deepEqual(r.dsl_styleslices[0].stsl_styles[6],{ps_hd:2,ps_bt:{brdr_w:0.5},ps_ifl:0});assert.deepEqual(r.dsl_styleslices[0].stsl_styles[13],{ps_hd:0,ps_ifl:35.45,ps_ls:1.15});assert.equal(r.dsl_styleslices[1].stsl_styles[0].ts_ff,'Times New Roman');
});
test('tabela que contém o título fica inteira; limites inválidos são recusados',()=>{
 const s='a\n\x10\x12\x1cTítulo\n\x11\nCorpo\n';assert.deepEqual(N.limitesDeTabelas(s,5,12),{inicio:2,fim:14});
 assert.throws(()=>N.recortarDados(dados(),-1,20,12),/Limites/);assert.throws(()=>N.limitesDeTabelas('\x10texto',0,2),/incompleta/);
});
test('conteúdo nativo só é preparado quando corresponde ao HTML atual; edição invalida o vínculo',async t=>{
 const pasta=await fs.mkdtemp(path.join(os.tmpdir(),'textcdsp-nativo-'));t.after(()=>fs.rm(pasta,{recursive:true,force:true}));await fs.mkdir(path.join(pasta,'guias'));
 const snippet={arquivo:'Tópicos/A/Atalhos.yml',trigger:';a',formato:'html',saida:'<h2>Título</h2><p>Corpo</p>'};const guia='a'.repeat(32);
 const item={arquivo:snippet.arquivo,trigger:snippet.trigger,htmlSha256:crypto.createHash('sha256').update(snippet.saida).digest('hex'),guia,inicio:6,fim:20,tituloPosicao:12};
 await fs.writeFile(path.join(pasta,'indice.json'),JSON.stringify({versao:1,itens:[item]}));await fs.writeFile(path.join(pasta,'guias',guia+'.json.gz'),zlib.gzipSync(JSON.stringify({dados:dados(),extras:[]})));
 const caminhos={docsNativos:pasta};assert.equal(main.vincular(caminhos,[snippet])[0].docsNativo,true);const formatos=await main.preparar(caminhos,snippet);assert.equal(JSON.parse(JSON.parse(formatos[N.MIME_DOCS]).data).resolved.dsl_spacers,'Título\nCorpo*\n');assert.equal(await main.preparar(caminhos,{...snippet,saida:'editado'}),null);assert.equal(await main.preparar(caminhos,{...snippet,temVariaveis:true}),null);
});
