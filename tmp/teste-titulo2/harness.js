'use strict';
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname,'../..');
const area = require(path.join(raiz,'src/main/areaTransferencia'));
const { criarInseridor } = require(path.join(raiz,'src/main/inserir'));
const F = require(path.join(raiz,'src/shared/formatacao'));
const { criar } = require('./amostras');
app.setPath('userData',path.join(__dirname,'dados-electron-'+process.pid));
app.setPath('sessionData',path.join(__dirname,'sessao-electron-'+process.pid));
let janela, guardado;
const registrar = (tipo,...dados) => fs.appendFileSync(path.join(__dirname,'execucao.log'),JSON.stringify({hora:new Date().toISOString(),tipo,dados})+'\n');
app.whenReady().then(async()=>{
  registrar('pronto',process.pid);
  janela = new BrowserWindow({title:'Ensaio Título 2 — TextCDSP',width:620,height:430,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'preload.js')}});
  janela.once('ready-to-show',()=>{janela.show();janela.focus();registrar('janela-visivel');});
  const inseridor=criarInseridor({area,log:{info:(...a)=>registrar('info',...a),aviso:(...a)=>registrar('aviso',...a),erro:(...a)=>registrar('erro',...a)},esconderJanela:async()=>{janela.minimize();janela.hide();}});
  ipcMain.handle('teste:executar',async(_,acao)=>{
    if (!guardado && acao!=='restaurar') guardado = await area.guardar();
    if(acao==='restaurar'){await area.restaurar(guardado);app.quit();return;}
    const rota=acao==='inserir'?'INSERIR':acao==='limpo'?'ATUAL':'COPIA';
    const html=acao==='limpo'?F.limparHtml(criar(rota)).html:criar(rota);
    const texto=F.htmlParaTexto(html);
    if(acao==='inserir'){const r=await inseridor.inserir({html,texto,trigger:';testetitulo2'});registrar('inserir',r);setTimeout(()=>janela.showInactive(),700);return JSON.stringify(r);}
    await area.escreverFormatado({html,texto});registrar('copiar',acao);return 'HTML copiado. Volte ao documento de teste e cole com Ctrl+V.';
  });
  await janela.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Ensaio Título 2 — TextCDSP</title><style>body{font:16px Arial;padding:20px}button{display:block;padding:12px;margin:10px 0}pre{white-space:pre-wrap}</style><h1>Ensaio de Título 2</h1><p>Amostras sintéticas; não altera os snippets oficiais.</p><button onclick="rodar('copiar')">Copiar amostra HTML original</button><button onclick="rodar('inserir')">Inserir amostra pelo módulo do TextCDSP</button><button onclick="rodar('limpo')">Copiar após limpeza atual do TextCDSP</button><button onclick="rodar('restaurar')">Restaurar área de transferência e encerrar</button><pre id="status"></pre><script>async function rodar(a){document.getElementById('status').textContent=await window.teste.executar(a)||''}</script></html>`));
});
app.on('window-all-closed',()=>app.quit());
