const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('teste', { executar: (acao) => ipcRenderer.invoke('teste:executar',acao) });
