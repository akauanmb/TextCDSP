const {app,BrowserWindow}=require('electron');
const fs=require('fs'),path=require('path');
app.setPath('userData',path.join(__dirname,'dados-'+process.pid));
app.setPath('sessionData',path.join(__dirname,'sessao-'+process.pid));
app.whenReady().then(async()=>{
  const w=new BrowserWindow({show:false,width:1050,height:700,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
  try {
    await w.loadFile(path.join(__dirname,'index.html'));
    const resultados=await w.webContents.executeJavaScript('window.ensaiar()');
    fs.writeFileSync(path.join(__dirname,'resultado.json'),JSON.stringify({passou:true,resultados},null,2));
    fs.writeFileSync(path.join(__dirname,'editor.png'),(await w.webContents.capturePage()).toPNG());
  } catch(e) {fs.writeFileSync(path.join(__dirname,'resultado.json'),JSON.stringify({passou:false,erro:e.stack},null,2));process.exitCode=1;}
  app.quit();
});
