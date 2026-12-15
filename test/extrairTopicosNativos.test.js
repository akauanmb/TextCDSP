'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');const {extrair}=require('../scripts/extrair-topicos-nativos');
function captura(){const t='Sumário\nTítulo\nCorpo\nSeção\n',ps=Array(t.length).fill(null);ps[7]={ps_hd:0};ps[14]={ps_hd:3};ps[20]={ps_hd:0};ps[26]={ps_hd:1};return{nome:'A',contextoNativo:{dct:'kix'},docxLocal:'docx/a.docx',nativo:JSON.stringify({data:JSON.stringify({resolved:{dsl_spacers:t,dsl_styleslices:[{stsl_type:'paragraph',stsl_styles:ps}],dsl_metastyleslices:[],dsl_entitypositionmap:{}}})}),html:'<p>Sumário</p><h3 style="border-top:0.5pt solid #000000"><span style="font-family:Times New Roman;font-size:13.5pt;font-weight:700">Título</span></h3><p style="text-indent:35.45pt;line-height:1.38">Corpo</p><h1>Seção</h1>'};}
test('extração nativa ignora sumário, conserva CSS original e promove Título 3 para 2',()=>{
 const c=captura(),r=extrair(c);assert.equal(r.titulos,1);assert.match(r.itens[0].html,/<h2 style="border-top:0.5pt solid #000000"><b>/);assert.match(r.itens[0].html,/font-size:13.5pt/);assert.match(r.itens[0].html,/text-indent:35.45pt/);assert.ok(!r.itens[0].html.includes('Sumário'));assert.ok(!r.itens[0].html.includes('Seção'));assert.equal(r.itens[0].nativo.inicio,8);
});
test('extração nativa recusa divergência entre HTML e modelo da origem',()=>{
 const c=captura();c.html=c.html.replace('Título','Outro');assert.throws(()=>extrair(c),/diferente/);
});
