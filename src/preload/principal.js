'use strict';

// Ponte entre a janela principal (Biblioteca, Meu uso e Configurações) e o processo principal.
// Expõe só as funções abaixo, uma por canal IPC; nada além disso chega à página.
//   biblioteca:listar, biblioteca:copiar, biblioteca:inserir, pessoal:salvar, pessoal:excluir, pessoal:abrir-arquivo,
//   biblioteca:corrigir-simbolos, favoritos:alternar, biblioteca:campos, ordem:mover, ordem:restaurar
//   oficial:ler, oficial:salvar, oficial:remover, oficial:restaurar, oficial:ajustes
//   config:ler, config:salvar, fonte:escolher, fonte:testar
//   atualizacao:analisar, atualizacao:instalar
//   uso:listar, uso:resumo, uso:limpar
//   janela:minimizar-para-icone, janela:minimizar-para-painel (da página para o processo principal)
// Avisos: biblioteca:mudou, janela:secao, janela:preencher e uso:mudou.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('textcdsp', {
  lerPerfil: () => ipcRenderer.invoke('perfil:ler'),
  salvarPerfil: entrada => ipcRenderer.invoke('perfil:salvar', entrada),
  // Biblioteca
  listar: () => ipcRenderer.invoke('biblioteca:listar'),
  lerDetalhes: pedido => ipcRenderer.invoke('biblioteca:detalhes', pedido),
  listarUso: () => ipcRenderer.invoke('uso:listar'),
  resumoUso: () => ipcRenderer.invoke('uso:resumo'),
  limparUso: pedido => ipcRenderer.invoke('uso:limpar', pedido),
  aoMudarUso: chamar => ipcRenderer.on('uso:mudou', () => chamar()),
  copiar: (pedido) => ipcRenderer.invoke('biblioteca:copiar', pedido),
  inserir: (pedido) => ipcRenderer.invoke('biblioteca:inserir', pedido),
  lerCampos: (pedido) => ipcRenderer.invoke('biblioteca:campos', pedido),
  salvarPessoal: (entrada) => ipcRenderer.invoke('pessoal:salvar', entrada),
  excluirPessoal: (pedido) => ipcRenderer.invoke('pessoal:excluir', pedido),
  abrirArquivoPessoal: () => ipcRenderer.invoke('pessoal:abrir-arquivo'),
  corrigirSimbolos: () => ipcRenderer.invoke('biblioteca:corrigir-simbolos'),
  alternarFavorito: (pedido) => ipcRenderer.invoke('favoritos:alternar', pedido),
  limparFavoritos: () => ipcRenderer.invoke('favoritos:limpar'),
  // Ordem manual da Biblioteca (só neste computador)
  moverOrdem: (pedido) => ipcRenderer.invoke('ordem:mover', pedido),
  restaurarOrdem: () => ipcRenderer.invoke('ordem:restaurar'),
  // Ajustes locais nos snippets oficiais (só neste computador)
  lerOficial: (pedido) => ipcRenderer.invoke('oficial:ler', pedido),
  salvarOficial: (entrada) => ipcRenderer.invoke('oficial:salvar', entrada),
  removerOficial: (pedido) => ipcRenderer.invoke('oficial:remover', pedido),
  restaurarOficial: (pedido) => ipcRenderer.invoke('oficial:restaurar', pedido),
  listarAjustes: () => ipcRenderer.invoke('oficial:ajustes'),
  prepararRemocaoPasta: pedido => ipcRenderer.invoke('pastas:preparar-remocao', pedido),
  removerPasta: pedido => ipcRenderer.invoke('pastas:remover', pedido),
  listarPastasRemovidas: () => ipcRenderer.invoke('pastas:listar-removidas'),
  restaurarPasta: pedido => ipcRenderer.invoke('pastas:restaurar', pedido),
  restaurarTodasPastas: () => ipcRenderer.invoke('pastas:restaurar-todas'),
  // A lista mudou (uma versão nova dos oficiais foi aplicada, ou um atalho foi gravado).
  aoMudar: (chamar) => {
    ipcRenderer.on('biblioteca:mudou', () => chamar());
  },

  // Configurações
  lerConfig: () => ipcRenderer.invoke('config:ler'),
  salvarConfig: (configuracao) => ipcRenderer.invoke('config:salvar', configuracao),
  escolherFonte: () => ipcRenderer.invoke('fonte:escolher'),
  testarFonte: (pasta) => ipcRenderer.invoke('fonte:testar', pasta),
  analisarAtualizacao: () => ipcRenderer.invoke('atualizacao:analisar'),
  instalarAtualizacao: () => ipcRenderer.invoke('atualizacao:instalar'),

  // Janela
  minimizarParaIcone: () => ipcRenderer.invoke('janela:minimizar-para-icone'),
  // `focar` (só o Esc): o painel aparece com o foco.
  minimizarParaPainel: (opcoes) => ipcRenderer.invoke('janela:minimizar-para-painel', { focar: Boolean(opcoes && opcoes.focar) }),
  // O processo principal pede para abrir numa seção ("biblioteca" ou "configuracoes").
  aoAbrirSecao: (chamar) => {
    ipcRenderer.on('janela:secao', (_evento, secao) => chamar(secao));
  },
  // O processo principal pede o formulário de preenchimento de um atalho (Inserir do painel rápido, Marco 21).
  aoPreencher: (chamar) => {
    ipcRenderer.on('janela:preencher', (_evento, id) => chamar(id));
  },
});
