'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {recortar}=require('../scripts/ensaio-docs-nativo/recortar');
function amostra(){
  const texto='Antes\nTítulo\nCorpo\nDepois\n';
  const p=Array(texto.length).fill(null);p[12]={ps_hd:3,ps_bt:{brdr_w:0.5},ps_ls:1,ps_ifl:0};p[18]={ps_hd:0,ps_ifl:35.45,ps_ls:1.15,ps_sa:4};
  const t=Array(texto.length).fill(null);t[0]={ts_ff:'Times New Roman',ts_fs:14};
  return {edi:'efêmero',edrk:'efêmero',data:JSON.stringify({resolved:{dsl_spacers:texto,dsl_styleslices:[{stsl_type:'paragraph',stsl_styles:p},{stsl_type:'text',stsl_styles:t}],dsl_metastyleslices:[],dsl_entitymap:{}}})};
}
test('recorte nativo conserva fonte, medidas e estilos; muda somente o nível do título',()=>{
 const entrada=amostra();const antes=JSON.stringify(entrada);const e=JSON.parse(recortar(entrada,6,19));const r=JSON.parse(e.data).resolved;
 assert.equal(JSON.stringify(entrada),antes);assert.equal(e.edi,undefined);assert.equal(e.edrk,undefined);
 assert.equal(r.dsl_spacers,'Título\nCorpo\n');
 assert.deepEqual(r.dsl_styleslices[0].stsl_styles[6],{ps_hd:2,ps_bt:{brdr_w:0.5},ps_ls:1,ps_ifl:0});
 assert.deepEqual(r.dsl_styleslices[0].stsl_styles[12],{ps_hd:0,ps_ifl:35.45,ps_ls:1.15,ps_sa:4});
 assert.deepEqual(r.dsl_styleslices[1].stsl_styles[0],{ts_ff:'Times New Roman',ts_fs:14});
});
test('recorte nativo recusa limites incompletos e objetos ainda não verificados',()=>{
 assert.throws(()=>recortar(amostra(),7,19),/parágrafos completos/);
 const entrada=amostra();const d=JSON.parse(entrada.data);d.resolved.dsl_entitymap={imagem:{}};entrada.data=JSON.stringify(d);
 assert.throws(()=>recortar(entrada,6,19),/validação específica/);
});
