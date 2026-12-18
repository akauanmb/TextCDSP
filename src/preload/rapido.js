'use strict';

// Ponte entre a página do painel rápido (Marco 20) e o processo principal.
// Expõe só as funções abaixo, uma por canal IPC; nada além disso chega à página.
//   rapido:listar, rapido:inserir, rapido:copiar, rapido:favoritar, rapido:recolher, rapido:abrir-completo,
//   rapido:favoritos-expandido, rapido:campos, rapido:formulario-fechado (Marco 26)
// e dois avisos do processo principal para a página: rapido:mostrado e rapido:abrir-formulario (Marco 26: a pessoa
// digitou um atalho com campos em outro programa).

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('textcdspRapido', {
  aoMudarPerfil: chamar => ipcRenderer.on('rapido:perfil-mudou', () => chamar()),
  listar: () => ipcRenderer.invoke('rapido:listar'),
  lerResumos: pedido => ipcRenderer.invoke('rapido:resumos', pedido),
  inserir: (pedido) => ipcRenderer.invoke('rapido:inserir', pedido),
  copiar: (pedido) => ipcRenderer.invoke('rapido:copiar', pedido),
  favoritar: (pedido) => ipcRenderer.invoke('rapido:favoritar', pedido),
  campos: (pedido) => ipcRenderer.invoke('rapido:campos', pedido),
  recolher: () => ipcRenderer.invoke('rapido:recolher'),
  abrirCompleto: () => ipcRenderer.invoke('rapido:abrir-completo'),
  definirFavoritosExpandidos: (expandido) => ipcRenderer.invoke('rapido:favoritos-expandido', expandido === true),
  // Marco 26: o formulário aberto pelo gancho terminou (inserido, copiado ou cancelado).
  formularioFechado: () => ipcRenderer.invoke('rapido:formulario-fechado'),
  aoAbrirFormulario: (chamar) => {
    ipcRenderer.on('rapido:abrir-formulario', (_evento, dados) => chamar(dados));
  },
  // O painel apareceu: `focar` = pôr o cursor na busca (clique no ícone) ou não (minimizar, volta depois de inserir).
  aoMostrar: (chamar) => {
    ipcRenderer.on('rapido:mostrado', (_evento, dados) => chamar(Boolean(dados && dados.focar)));
  },
});
