'use strict';
// Ensaio manual: escreve pelos MESMOS módulos do app, mantendo a cópia anterior
// em memória. O sinal em tmp/encerra-colagem-manual restaura o clipboard e sai.
const {app}=require('electron'),fs=require('node:fs'),path=require('node:path');
const raiz=path.resolve(__dirname,'../..'),area=require('../../src/main/areaTransferencia');
const sinal=path.join(raiz,'tmp/encerra-colagem-manual'),estado=path.join(raiz,'tmp/colagem-manual-estado.json');
app.setPath('userData',path.join(raiz,'tmp/colagem-manual-dados'));
app.whenReady().then(async()=>{
 let anterior;
 try{
  if(fs.existsSync(sinal))fs.unlinkSync(sinal);
  const amostra=JSON.parse(fs.readFileSync(path.join(raiz,'tmp/amostra-formatos-nativos.json'))).find(a=>a.tipo==='imagens');
  const formatos=Object.fromEntries(amostra.formatos.flatMap(i=>i.entries).map(e=>[e.mimeType,e.text]));
  anterior=await area.guardar();
  await area.escreverFormatado({texto:formatos['text/plain'],html:formatos['text/html'],docsNativo:Object.fromEntries(Object.entries(formatos).filter(([k])=>k!=='text/plain'))});
  fs.writeFileSync(estado,JSON.stringify({pronto:true,pid:process.pid,titulo:amostra.titulo,esperado:'Três imagens completas e Título 2; fontes, bordas e recuos da fonte.'},null,2));
  const intervalo=setInterval(async()=>{
   if(!fs.existsSync(sinal))return;clearInterval(intervalo);
   try{await area.restaurar(anterior);fs.writeFileSync(estado,JSON.stringify({pronto:false,restaurado:true}));fs.unlinkSync(sinal);}finally{app.quit();}
  },1000);
 }catch(e){if(anterior)await area.restaurar(anterior);fs.writeFileSync(estado,JSON.stringify({pronto:false,erro:e.stack}));app.quit();}
});
