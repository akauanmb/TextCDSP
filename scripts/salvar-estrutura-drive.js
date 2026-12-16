'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
async function principal(){
 const raiz=path.resolve(__dirname,'..'),coleta=path.join(raiz,'tmp/topicos-fragmentados-2026-12-16'),preparo=path.join(raiz,'output/estrutura-drive-2026-12-16');
 const destino=path.join(raiz,'dados-checkpoint/topicos-2026-12-14/estrutura-drive-2026-12-16');
 const r=JSON.parse(await fs.readFile(path.join(preparo,'relatorio.json')));if(!r.aplicado)throw Error('Biblioteca ainda não aplicada.');
 await fs.mkdir(path.join(destino,'capturas'),{recursive:true});
 for(const nome of await fs.readdir(coleta))if(/^[a-f0-9]{20}\.json$/.test(nome))await fs.writeFile(path.join(destino,'capturas',nome+'.gz'),zlib.gzipSync(await fs.readFile(path.join(coleta,nome))));
 await fs.cp(path.join(coleta,'docx'),path.join(destino,'docx'),{recursive:true});
 for(const nome of ['inventario.json','plano.json'])await fs.copyFile(path.join(coleta,nome),path.join(destino,nome));
 await fs.copyFile(path.join(preparo,'relatorio.json'),path.join(destino,'relatorio.json'));
 await fs.cp(path.join(raiz,'snippets-oficiais'),path.join(destino,'oficiais-ativos'),{recursive:true});
 await fs.cp(path.join(raiz,'docs-nativos'),path.join(destino,'docs-nativos'),{recursive:true});
 for(const nome of ['testes-estrutura-drive-completos.log','build-0.9.11.log'])await fs.copyFile(path.join(raiz,'tmp',nome),path.join(destino,nome));
 const arquivos=[];async function visitar(p){for(const e of await fs.readdir(p,{withFileTypes:true})){const a=path.join(p,e.name);if(e.isDirectory())await visitar(a);else if(e.name!=='manifesto.json'){const b=await fs.readFile(a);arquivos.push({arquivo:path.relative(destino,a).replaceAll('\\','/'),bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')});}}}await visitar(destino);
 await fs.writeFile(path.join(destino,'manifesto.json'),JSON.stringify({versao:1,criadoEm:new Date().toISOString(),arquivos:arquivos.sort((a,b)=>a.arquivo.localeCompare(b.arquivo))},null,2));
 console.log(JSON.stringify({pasta:path.relative(raiz,destino),arquivos:arquivos.length,bytes:arquivos.reduce((s,a)=>s+a.bytes,0)}));
}
principal().catch(e=>{console.error(e.stack);process.exitCode=1;});
