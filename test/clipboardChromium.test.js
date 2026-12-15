'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');const C=require('../src/shared/clipboardChromium');
test('CustomData Chromium conserva UTF-16, pares múltiplos e alinhamento',()=>{
 const dados={'application/x-teste':'Título ç 😀','application/x-notas':'\nNota\u0000fim'};const bytes=C.codificar(dados);assert.equal(bytes.length%4,0);assert.deepEqual(C.decodificar(bytes),dados);
 assert.deepEqual([...C.codificar({a:'b'})],[20,0,0,0,1,0,0,0,1,0,0,0,97,0,0,0,1,0,0,0,98,0,0,0]);
});
test('CustomData Chromium recusa truncamento e comprimento adulterado',()=>{
 const bytes=C.codificar({a:'b'});assert.throws(()=>C.decodificar(bytes.subarray(0,10)));bytes[8]=255;assert.throws(()=>C.decodificar(bytes));
});
