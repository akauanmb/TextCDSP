'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),R=require('../src/shared/remocoesPastas');
const regra=(extra={})=>({id:'a'.repeat(24),tipo:'pasta',caminho:'Tópicos/ABA',nome:'ABA',quantidade:1,subpastas:0,...extra});
test('regras validam identidades e caminhos, e recusam travessia ou grupos virtuais',()=>{
 assert(R.regraValida(regra()));assert(R.regraValida(regra({tipo:'pessoal',caminho:':pessoal',conteudo:'matches: []'})));
 for(const caminho of ['','..','Tópicos/../x','Tópicos\\x',':favoritos','/Tópicos','Tópicos//x'])assert(!R.regraValida(regra({caminho})),caminho);
 assert(!R.regraValida(regra({id:'externo'})));
});
test('limites de pasta não atingem nomes parecidos e não removem dados pessoais',()=>{
 assert(R.abrangido(regra(),{pasta:'Tópicos/ABA/Sub',categoria:'Tópicos/ABA/Sub/Atalhos'}));
 assert(!R.abrangido(regra(),{pasta:'Tópicos/ABAC',categoria:'Tópicos/ABAC/Atalhos'}));
 assert(!R.pastaVisivel('Tópicos/ABA/Sub',[regra()]));assert(R.pastaVisivel('Tópicos/ABAC',[regra()]));
 const arquivos=[{nome:'A.yml',conteudo:'matches:\n - trigger: ";aa"\n   replace: "a"\n'}];
 assert.equal(R.filtrarArquivos(arquivos,[]),arquivos);
 assert.equal(R.filtrarArquivos(arquivos,[regra({tipo:'pessoal',caminho:':pessoal',conteudo:'matches: []'})]),arquivos);
});
