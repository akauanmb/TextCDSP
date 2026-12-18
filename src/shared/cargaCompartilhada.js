'use strict';
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CDSPCargaCompartilhada = api;
})(typeof self !== 'undefined' ? self : this, function () {
  function criar({ ler, aplicar }) {
    let pendente = null, geracao = 0, pedido = {};
    function invalidar() { geracao++; }
    function carregar(novoPedido = {}) {
      pedido = { ...pedido, ...novoPedido };
      if (pendente) return pendente;
      pendente = Promise.resolve().then(async () => {
        for (;;) {
          const inicio = geracao, dados = await ler();
          if (inicio !== geracao) continue; // Uma notificação posterior exige outra leitura.
          const atual = pedido; pedido = {};
          await aplicar(dados, atual);
          if (inicio === geracao) return;
        }
      }).finally(() => { pendente = null; });
      return pendente;
    }
    return { carregar, invalidar };
  }
  return { criar };
});
