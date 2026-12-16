'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {montarArvore,caminhoDoSnippet,chavesDosAncestrais}=require('../src/shared/arvore');
const N=require('../src/shared/docsNativo');
const snippet=(id,pasta,categoria=pasta+'/Atalhos')=>({id,trigger:';'+id,origem:'oficial',arquivo:'Tópicos/Documento/Atalhos.yml',pasta,categoria});
test('Tópicos mostra atalhos diretamente na pasta real e conserva subpastas, totais e ancestrais',()=>{
 const a=snippet('a','Tópicos/19. Medicamentos'),b=snippet('b','Tópicos/19. Medicamentos/Oncológicos');
 const arvore=montarArvore([a,b],[],{},['Tópicos/19. Medicamentos/Vazia']);
 const pasta=arvore[0].filhos[0];assert.equal(pasta.total,2);assert(pasta.filhos.some(n=>n.tipo==='snippet'&&n.caminho==='a'));
 assert(pasta.filhos.some(n=>n.tipo==='pasta'&&n.nome==='Vazia'&&n.total===0));
 assert.deepEqual(chavesDosAncestrais(arvore,'b'),['pasta:Tópicos','pasta:Tópicos/19. Medicamentos','pasta:Tópicos/19. Medicamentos/Oncológicos']);
 assert.equal(caminhoDoSnippet(b),'Tópicos › 19. Medicamentos › Oncológicos');
});
test('um arquivo Atalhos fora de Tópicos conserva o agrupamento anterior',()=>{
 const arvore=montarArvore([snippet('a','Medicamentos')]);assert.equal(arvore[0].filhos[0].tipo,'arquivo');
});
test('documento completo conserva os níveis originais e não inventa título em texto comum',()=>{
 const dados={resolved:{dsl_spacers:'Título\nCorpo\n',dsl_styleslices:[{stsl_type:'paragraph',stsl_styles:[null,null,null,null,null,null,{ps_hd:1,ps_ifl:0},null,null,null,null,null,{ps_hd:0,ps_ifl:35.45}]}],dsl_metastyleslices:[]}};
 const r=N.recortarDados(dados,0,13,null);assert.deepEqual(r.resolved.dsl_styleslices,dados.resolved.dsl_styleslices);assert.equal(r.resolved.dsl_spacers,dados.resolved.dsl_spacers);
});
