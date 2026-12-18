'use strict';
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CDSPModeloListaVirtual = api;
})(typeof self !== 'undefined' ? self : this, function () {
  function criar({ chave, estimar }) {
    let itens = [], prefixos = new Float64Array(1), posicoes = new Map();
    const medidas = new Map();
    function recalcular() {
      prefixos = new Float64Array(itens.length + 1);
      itens.forEach((item, i) => { prefixos[i + 1] = prefixos[i] + (medidas.get(chave(item)) || Math.max(1, estimar(item))); });
    }
    function definir(novos, limpar = false) {
      itens = novos; posicoes = new Map(itens.map((item, i) => [chave(item), i]));
      if (limpar) medidas.clear();
      else for (const k of medidas.keys()) if (!posicoes.has(k)) medidas.delete(k);
      recalcular();
    }
    function medir(novas) {
      let mudou = false;
      for (const [k, altura] of novas) if (posicoes.has(k) && Number.isFinite(altura) && altura > 0 && Math.abs((medidas.get(k) || 0) - altura) > .5) { medidas.set(k, altura); mudou = true; }
      if (mudou) recalcular(); return mudou;
    }
    function indiceEm(y) {
      let a = 0, b = itens.length;
      while (a < b) { const meio = (a + b) >>> 1; if (prefixos[meio + 1] <= y) a = meio + 1; else b = meio; }
      return Math.min(a, Math.max(0, itens.length - 1));
    }
    function janela(topo, altura, margem = 4) {
      if (!itens.length) return { inicio: 0, fim: 0 };
      return { inicio: Math.max(0, indiceEm(Math.max(0, topo)) - margem), fim: Math.min(itens.length, indiceEm(topo + Math.max(0, altura)) + 1 + margem) };
    }
    function rolarPara(k, topo, altura) {
      const i = posicoes.get(k); if (i === undefined) return topo;
      if (prefixos[i] < topo) return prefixos[i];
      if (prefixos[i + 1] > topo + altura) return Math.max(0, prefixos[i + 1] - altura);
      return topo;
    }
    return { definir, medir, janela, indiceEm, rolarPara, indice: k => posicoes.get(k), item: i => itens[i],
      topo: i => prefixos[i] || 0, total: () => prefixos[itens.length], quantidade: () => itens.length };
  }
  return { criar };
});
