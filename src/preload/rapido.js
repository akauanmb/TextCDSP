'use strict';

// Ponte entre a página do painel rápido (Marco 20) e o processo principal.
// Expõe só as funções abaixo, uma por canal IPC; nada além disso chega à página.
//   rapido:listar, rapido:inserir, rapido:copiar, rapido:favoritar, rapido:recolher, rapido:abrir-completo,
//   rapido:favoritos-expandido, rapido:preencher
// e um aviso do processo principal para a página: rapido:mostrado.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('textcdspRapido', {
  listar: () => ipcRenderer.invoke('rapido:listar'),
  inserir: (pedido) => ipcRenderer.invoke('rapido:inserir', pedido),
  copiar: (pedido) => ipcRenderer.invoke('rapido:copiar', pedido),
  favoritar: (pedido) => ipcRenderer.invoke('rapido:favoritar', pedido),
  preencher: (pedido) => ipcRenderer.invoke('rapido:preencher', pedido),
  recolher: () => ipcRenderer.invoke('rapido:recolher'),
  abrirCompleto: () => ipcRenderer.invoke('rapido:abrir-completo'),
  definirFavoritosExpandidos: (expandido) => ipcRenderer.invoke('rapido:favoritos-expandido', expandido === true),
  // O painel apareceu: `focar` = pôr o cursor na busca (clique no ícone) ou não (minimizar, volta depois de inserir).
  aoMostrar: (chamar) => {
    ipcRenderer.on('rapido:mostrado', (_evento, dados) => chamar(Boolean(dados && dados.focar)));
  },
});
