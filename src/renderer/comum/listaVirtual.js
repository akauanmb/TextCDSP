'use strict';
(function () {
  let sequencia = 0;
  function criar({ raiz, chave, estimar, assinar, criarNo, atualizarNo = () => {}, obterAtivo = () => null,
    obterFixos = () => [], criarVazio, aoRenderizar = () => {} }) {
    const modelo = window.CDSPModeloListaVirtual.criar({ chave, estimar });
    const prefixo = 'linha-virtual-' + ++sequencia + '-';
    let itens = [], nos = new Map(), espacos = new Map(), quadro = null, largura = 0, serial = 0, vazio = null, renderizando = false, garantirPendente = null;
    function agendar() {
      if (quadro === null) quadro = requestAnimationFrame(() => { quadro = null; renderizar(); });
    }
    const observar = new ResizeObserver(agendar);
    observar.observe(raiz);
    function espaco(id, altura) {
      let no = espacos.get(id);
      if (!no) { no = document.createElement('li'); no.className = 'espacador-virtual'; no.setAttribute('role', 'presentation'); no.setAttribute('aria-hidden', 'true'); }
      no.style.height = Math.max(0, altura) + 'px'; return no;
    }
    function renderizar(garantir = null) {
      if (renderizando) return;
      if (garantir) garantirPendente = garantir;
      garantir = garantirPendente;
      renderizando = true;
      try {
        if (itens.length && raiz.clientHeight === 0 && raiz.getClientRects().length) {
          // Listas com altura automática precisam do espaço lógico antes de medir o visor.
          const semente = espaco(0, modelo.total()); raiz.replaceChildren(semente);
        }
        const altura = raiz.clientHeight;
        if (raiz.clientWidth > 0 && largura !== raiz.clientWidth) { largura = raiz.clientWidth; modelo.definir(itens, true); }
        if (garantir && altura > 0) raiz.scrollTop = modelo.rolarPara(garantir, raiz.scrollTop, altura);
        if (!itens.length) {
          for (const r of nos.values()) observar.unobserve(r.no);
          nos.clear(); espacos.clear();
          if (vazio && raiz.firstChild !== vazio) raiz.replaceChildren(vazio);
          else if (!vazio && raiz.childNodes.length) raiz.replaceChildren();
          raiz.removeAttribute('aria-activedescendant'); return;
        }
        if (altura <= 0) return; // Uma seção escondida será desenhada pelo ResizeObserver ao aparecer.
        const { inicio, fim } = modelo.janela(raiz.scrollTop, altura);
        const indices = new Set(Array.from({ length: fim - inicio }, (_, n) => inicio + n));
        if (garantir && modelo.indice(garantir) !== undefined) indices.add(modelo.indice(garantir));
        const foco = document.activeElement.closest?.('[data-virtual-chave]');
        const fixos = [...obterFixos()];
        if (foco && raiz.contains(foco)) fixos.push(foco.dataset.virtualChave);
        if (document.activeElement === raiz) fixos.push(obterAtivo());
        for (const k of fixos) { const i = modelo.indice(k); if (i !== undefined) indices.add(i); }
        const desejados = [], novos = new Map(), novosEspacos = new Map(); let anterior = 0, intervalo = 0;
        for (const i of [...indices].sort((a, b) => a - b)) {
          if (i > anterior) { const id = intervalo++; const no = espaco(id, modelo.topo(i) - modelo.topo(anterior)); desejados.push(no); novosEspacos.set(id, no); }
          const item = itens[i], k = chave(item), assinatura = assinar(item, i);
          let registro = nos.get(k);
          if (!registro || registro.assinatura !== assinatura) {
            const antigo = registro?.no;
            const posicaoFoco = antigo?.contains(document.activeElement) ? [...antigo.querySelectorAll('button, input, a')].indexOf(document.activeElement) : -1;
            const no = criarNo(item, i);
            no.id = registro?.no.id || prefixo + ++serial; no.dataset.virtualChave = k;
            registro = { no, assinatura, posicaoFoco }; observar.observe(no);
          }
          atualizarNo(registro.no, item, i);
          novos.set(k, registro); desejados.push(registro.no); anterior = i + 1;
        }
        if (anterior < itens.length) { const id = intervalo; const no = espaco(id, modelo.total() - modelo.topo(anterior)); desejados.push(no); novosEspacos.set(id, no); }
        const usados = new Set(desejados);
        for (const filho of [...raiz.children]) if (!usados.has(filho)) { observar.unobserve(filho); filho.remove(); }
        let atual = raiz.firstChild;
        for (const no of desejados) {
          if (atual === no) atual = atual.nextSibling;
          else raiz.insertBefore(no, atual);
        }
        nos = novos; espacos = novosEspacos;
        for (const registro of nos.values()) if (registro.posicaoFoco >= 0) {
          registro.no.querySelectorAll('button, input, a')[registro.posicaoFoco]?.focus({ preventScroll: true }); registro.posicaoFoco = -1;
        }
        const indiceAncora = modelo.indiceEm(raiz.scrollTop), ancora = itens[indiceAncora] && chave(itens[indiceAncora]);
        const deslocamento = raiz.scrollTop - modelo.topo(indiceAncora);
        if (modelo.medir([...nos].map(([k, r]) => { const estilo = getComputedStyle(r.no); return [k, r.no.getBoundingClientRect().height + parseFloat(estilo.marginTop || 0) + parseFloat(estilo.marginBottom || 0)]; }))) {
          if (garantir) raiz.scrollTop = modelo.rolarPara(garantir, raiz.scrollTop, altura);
          else if (ancora) raiz.scrollTop = modelo.topo(modelo.indice(ancora)) + deslocamento;
          agendar();
        }
        if (garantir) { raiz.scrollTop = modelo.rolarPara(garantir, raiz.scrollTop, altura); garantirPendente = null; agendar(); }
        const ativo = nos.get(obterAtivo())?.no;
        if (ativo) raiz.setAttribute('aria-activedescendant', ativo.id);
        else raiz.removeAttribute('aria-activedescendant');
        aoRenderizar();
      } finally { renderizando = false; }
    }
    function definir(novos, { garantir = null, mensagemVazia = '' } = {}) {
      if (itens !== novos) {
        const indice = modelo.indiceEm(raiz.scrollTop), ancora = itens[indice] && chave(itens[indice]);
        const deslocamento = raiz.scrollTop - modelo.topo(indice);
        itens = novos; modelo.definir(itens);
        if (!garantir && modelo.indice(ancora) !== undefined) raiz.scrollTop = modelo.topo(modelo.indice(ancora)) + deslocamento;
      }
      if (!novos.length && (!vazio || vazio.textContent !== mensagemVazia)) vazio = mensagemVazia ? criarVazio(mensagemVazia) : null;
      raiz.dataset.totalItens = String(novos.length);
      renderizar(garantir);
    }
    raiz.addEventListener('scroll', agendar, { passive: true });
    function percorrerBotoes(e) {
      if (e.key !== 'Tab') return;
      const linha = e.target.closest('[data-virtual-chave]'); if (!linha) return;
      const botoes = [...linha.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled)')].filter(n => n.tabIndex >= 0);
      if (e.target !== botoes[e.shiftKey ? 0 : botoes.length - 1]) return;
      const i = modelo.indice(linha.dataset.virtualChave) + (e.shiftKey ? -1 : 1), item = itens[i]; if (!item) return;
      renderizar(chave(item));
      const proximos = [...nos.get(chave(item)).no.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled)')].filter(n => n.tabIndex >= 0);
      const proximo = proximos[e.shiftKey ? proximos.length - 1 : 0];
      if (proximo) { e.preventDefault(); proximo.focus({ preventScroll: true }); }
    }
    raiz.addEventListener('keydown', percorrerBotoes);
    return { definir, atualizar: renderizar, garantir: k => renderizar(k), modelo,
      destruir() { observar.disconnect(); if (quadro !== null) cancelAnimationFrame(quadro); raiz.removeEventListener('scroll', agendar); raiz.removeEventListener('keydown', percorrerBotoes); nos.clear(); } };
  }
  window.CDSPListaVirtual = { criar };
})();
