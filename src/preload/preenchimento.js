'use strict';

// Ponte entre a janela pequena "TextCDSP" (Marco 26) e o processo principal.
// Expõe só as funções abaixo, uma por canal IPC: preencher:inserir, preencher:copiar, preencher:cancelar,
// e um aviso do processo principal para a página: preencher:dados (os campos do atalho digitado).

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('textcdspPreencher', {
  inserir: (pedido) => ipcRenderer.invoke('preencher:inserir', pedido),
  copiar: (pedido) => ipcRenderer.invoke('preencher:copiar', pedido),
  cancelar: () => ipcRenderer.invoke('preencher:cancelar'),
  aoReceber: (chamar) => {
    ipcRenderer.on('preencher:dados', (_evento, dados) => chamar(dados));
  },
});
