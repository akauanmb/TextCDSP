const fs=require('fs');
const p='src/shared/editorModelo.js';
let s=fs.readFileSync(p,'utf8');
const antes='const { lista, nivel, alinhamento, recuo, fundo, bordas, ...resto } = b;';
if(s.split(antes).length!==3)throw Error('Esperadas duas conversões de lista.');
s=s.replaceAll(antes,'const { lista, nivel, alinhamento, recuo, fundo, bordas, titulo, ...resto } = b;');
fs.writeFileSync(p,s);
