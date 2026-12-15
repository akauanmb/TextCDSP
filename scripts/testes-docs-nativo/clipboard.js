'use strict';
const {app,clipboard}=require('electron');const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const raiz=path.resolve(__dirname,'../..');const N=require('../../src/main/docsNativos');const area=require('../../src/main/areaTransferencia');
app.setPath('userData',path.join(raiz,'tmp/clipboard-nativo-dados'));
app.whenReady().then(async()=>{
 if(process.argv.includes('--inspecionar')){
  const tipos=[];for(const item of await clipboard.read())for(const tipo of item.types){const b=await item.getType(tipo);tipos.push({tipo,bytes:b.size,cabecalho:Buffer.from(await b.arrayBuffer()).subarray(0,24).toString('hex')});}
  fs.writeFileSync(path.join(raiz,'tmp/clipboard-nativo-formatos.json'),JSON.stringify(tipos,null,2));app.quit();return;
 }
 let guardado;try{
  guardado=await area.guardar();
  const pasta=path.join(raiz,'output/reorganizacao-nativa/docs-nativos');const idx=JSON.parse(fs.readFileSync(path.join(pasta,'indice.json'))).itens;
  const fontes=await require('../../src/main/aplicacaoOficiais').lerFonte(path.join(raiz,'output/reorganizacao-nativa/staging'));
  const snippets=require('../../src/shared/validador').validarBiblioteca(fontes).snippets;
  const e=idx.find(i=>i.titulo?.includes('CLÍNICA BOM PASTOR'))||idx[0],s=snippets.find(s=>s.trigger===e.trigger&&s.arquivo===e.arquivo);
  const formatos=await N.preparar({docsNativos:pasta},s);await area.escreverFormatado({texto:'ENSAIO NATIVO',html:s.saida,docsNativo:formatos});
  const itens=await clipboard.read();const leitura={};for(const item of itens)for(const tipo of item.types){const b=await item.getType(tipo);if(b.text)leitura[tipo]=await b.text();}
  const C=require('../../src/shared/clipboardChromium');let nativo;
  for(const item of itens)if(item.types.includes(C.FORMATO_WINDOWS))nativo=C.decodificar(new Uint8Array(await (await item.getType(C.FORMATO_WINDOWS)).arrayBuffer()));
  const chaves=Object.keys(formatos).filter(k=>k!=='text/html');const r={ok:Boolean(nativo)&&chaves.every(k=>nativo[k]===formatos[k]),tipos:Object.keys(leitura),sha256:chaves.map(k=>({tipo:k,sha256:crypto.createHash('sha256').update(formatos[k]).digest('hex')}))};
  const nativoGuardado=await area.guardar();await area.escreverTexto('ensaio de restauração');await area.restaurar(nativoGuardado);
  let restaurado;for(const item of await clipboard.read())if(item.types.includes(C.FORMATO_WINDOWS))restaurado=C.decodificar(new Uint8Array(await(await item.getType(C.FORMATO_WINDOWS)).arrayBuffer()));
  r.nativoRestaurado=Boolean(restaurado)&&chaves.every(k=>restaurado[k]===formatos[k]);r.ok=r.ok&&r.nativoRestaurado;
  fs.writeFileSync(path.join(raiz,'tmp/clipboard-nativo-resultado.json'),JSON.stringify(r,null,2));
 }catch(e){fs.writeFileSync(path.join(raiz,'tmp/clipboard-nativo-resultado.json'),JSON.stringify({ok:false,erro:e.stack},null,2));}
 finally{if(guardado)await area.restaurar(guardado);app.quit();}
});
