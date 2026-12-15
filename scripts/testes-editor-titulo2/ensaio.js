const {app,BrowserWindow}=require('electron');
const fs=require('fs'),path=require('path');
const saida=path.resolve(__dirname,'../../tmp/titulo2-editor');
fs.mkdirSync(saida,{recursive:true});
app.setPath('userData',path.join(saida,'dados-'+process.pid));
app.setPath('sessionData',path.join(saida,'sessao-'+process.pid));
app.whenReady().then(async()=>{
  let codigo=0;
  const w=new BrowserWindow({show:false,width:1050,height:700,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
  try {
    await w.loadFile(path.join(__dirname,'index.html'));
    const resultados=await w.webContents.executeJavaScript('window.ensaiar()');
    fs.writeFileSync(path.join(saida,'resultado.json'),JSON.stringify({passou:true,resultados},null,2));
    console.log(`${resultados.length} verificações do editor passaram.`);
    if (!process.argv.includes('--sem-captura')) fs.writeFileSync(path.join(saida,'editor.png'),(await w.webContents.capturePage()).toPNG());
  } catch(e) {fs.writeFileSync(path.join(saida,'resultado.json'),JSON.stringify({passou:false,erro:e.stack},null,2));console.error(e);codigo=1;}
  app.exit(codigo);
});
