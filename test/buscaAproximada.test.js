'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../src/shared/busca'),P=require('../src/shared/painelRapido');
const s=(id,label,extra={})=>({id,label,trigger:';'+id,categoria:'Tópicos/Terapias/Atalhos',preview:'',...extra});
const ids=r=>r.map(x=>x.snippet.id);
const trocar=(texto,indices)=>[...texto].map((c,i)=>indices.includes(i)?'x':c).join('');

test('distância considera inserção, exclusão, substituição e transposição, inclusive transposições seguidas de inserção',()=>{
 for(const [a,b,n] of [['ministerio','minsterio',1],['publico','publica',1],['casa','cassa',1],['competencia','competnecia',1],['CA','ABC',2],['abcd','badc',2],['abc','',3],['','abc',3],['','',0],['abcd','wxyz',4]]){
  assert.equal(B.distanciaDeEdicao(a,b),n,a+' / '+b);assert.equal(B.distanciaDeEdicao(b,a),n);
 }
});

test('exemplos do usuário, acentos e caixa encontram Ministério Público sem modificar a consulta',()=>{
 const lista=[s('mp','Ministério Público')];
 for(const texto of ['Ministerio Publico','Minsterio Publico','MinistUrio Publica']){
  const r=B.pesquisarSnippets(lista,{texto});assert.deepEqual(ids(r),['mp']);
  assert.equal(r[0].aproximada,texto!=='Ministerio Publico');
 }
 assert.equal(B.pesquisarSnippets(lista,{texto:'MINISTÉRIO PÚBLICO'})[0].aproximada,false);
 assert.equal(B.pesquisarSnippets(lista,{texto:'minis public'})[0].aproximada,false,'preserva busca parcial literal');
});

test('até três alterações em cada palavra longa; quatro alterações são recusadas',()=>{
 const lista=[s('longo','Ministério Responsabilidade')];
 const query=trocar('ministerio',[0,3,6])+' '+trocar('responsabilidade',[0,4,10]);
 const r=B.pesquisarSnippets(lista,{texto:query});assert.deepEqual(ids(r),['longo']);assert.equal(r[0].alteracoes,6);
 assert.deepEqual(B.pesquisarSnippets(lista,{texto:trocar('ministerio',[0,3,6,8])}),[]);
});

test('palavras curtas, números e códigos não ganham aproximações indevidas',()=>{
 const lista=[s('ministurio','Ministério Público',{preview:'Lei 1234 caso'}),s('outro','De SUS')];
 for(const texto of ['suz','1235',';ministurix','12a4','qqqqqqqqqqqq'])assert.deepEqual(B.pesquisarSnippets(lista,{texto}),[],texto);
 assert.deepEqual(ids(B.pesquisarSnippets(lista,{texto:'1234 MinistUrio'})),['ministurio']);
 assert.deepEqual(ids(B.pesquisarSnippets(lista,{texto:';ministurio'})),['ministurio']);
 assert.deepEqual(B.pesquisarSnippets([s('curta','casa')],{texto:'cxxa'}),[],'palavra de quatro letras tolera só uma alteração');
});

test('exatos precedem aproximados favoritos; menos alterações e título precedem pasta e texto',()=>{
 const lista=[
  s('texto','Outro',{preview:'Ministério'}),s('pasta','Outro',{categoria:'Ministério'}),
  s('titulo','Ministério'),s('duas','Ministérioo',{favorito:true}),
  s('exato','Outro',{preview:'Minsterio'}),
 ];
 const r=B.pesquisarSnippets(lista,{texto:'minsterio',favoritos:['duas','texto']});
 assert.deepEqual(ids(r),['exato','titulo','pasta','texto','duas']);
});

test('favoritos só desempatarão correspondências da mesma qualidade',()=>{
 const lista=[s('a','Ministério'),s('b','Ministério'),s('c','Ministérioo')];
 assert.deepEqual(ids(B.pesquisarSnippets(lista,{texto:'minsterio',favoritos:['c','b']})),['b','a','c']);
});

test('pasta filtra antes da classificação, contagem e limite do painel',()=>{
 const lista=[...Array.from({length:60},(_,i)=>s('fora'+i,'Minsterio',{categoria:'Aline'})),s('mp','Ministério Público')];
 const r=P.resultadosDaBusca(lista,'Minsterio Publico',{pasta:'Tópicos',favoritos:[lista[0]]});
 assert.deepEqual(r.map(s=>s.id),['mp']);assert.equal(r[0].correspondencia.aproximada,true);
 assert.deepEqual(B.pesquisarSnippets(lista,{texto:'Minsterio Publico',pasta:'Prompts'}),[]);
});

test('cache acompanha edição no mesmo objeto, inserção, exclusão e mudança de favoritos',()=>{
 const item=s('mp','Ministério Público'),lista=[item];
 assert.deepEqual(ids(B.pesquisarSnippets(lista,{texto:'Minsterio Publico'})),['mp']);
 item.label='Orçamento';assert.deepEqual(B.pesquisarSnippets(lista,{texto:'Minsterio Publico'}),[]);
 item.preview='Ministério Público';assert.deepEqual(ids(B.pesquisarSnippets(lista,{texto:'Minsterio Publico'})),['mp']);
 lista.push(s('novo','Ministério Público'));assert.deepEqual(ids(B.pesquisarSnippets(lista,{texto:'Minsterio Publico'})),['novo','mp']);
 lista.splice(0,1);assert.deepEqual(ids(B.pesquisarSnippets(lista,{texto:'Minsterio Publico'})),['novo']);
});

test('exato no fim da lista entra antes de mais de cinquenta favoritos aproximados',()=>{
 const lista=[...Array.from({length:60},(_,i)=>s('aprox'+i,'Ministério',{favorito:true})),s('exato','Minsterio')];
 const r=P.resultadosDaBusca(lista,'Minsterio');assert.equal(r.length,50);assert.equal(r[0].id,'exato');
 assert.equal(r[0].correspondencia.aproximada,false);assert.equal(new Set(r.map(s=>s.id)).size,50);
 const empate=[s('a','Ministério'),s('b','Ministério')];
 assert.deepEqual(ids(B.pesquisarSnippets(empate,{texto:'minsterio',favoritos:['a']})),['a','b']);
 assert.deepEqual(ids(B.pesquisarSnippets(empate,{texto:'minsterio',favoritos:['b']})),['b','a']);
});

test('resultado sem duplicações e sem mutação dos dados, com ou sem consulta',()=>{
 const lista=Object.freeze([Object.freeze(s('a','Ministério Público')),Object.freeze(s('b','Ministério Público'))]);
 const r=B.pesquisarSnippets(lista,{texto:'minsterio publico'});r.reverse();
 assert.deepEqual(ids(B.pesquisarSnippets(lista,{texto:'minsterio publico'})),['a','b']);
 assert.deepEqual(ids(B.pesquisarSnippets(lista,{texto:'',favoritos:['b']})),['b','a']);
 assert(!Object.hasOwn(lista[0],'correspondencia'));
});
