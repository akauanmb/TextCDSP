'use strict';

// Seção Configurações da janela principal. Só fala com o processo principal pelo objeto
// window.textcdsp (preload). Todo texto vindo de fora entra na página por textContent.
//
// [PASTA-COMPARTILHADA-DESATIVADA] (27/11/2026) A opção de conectar o programa a uma pasta compartilhada de snippets saiu da interface por
// enquanto: os snippets oficiais agora vêm embutidos no programa (pasta snippets-oficiais). O código dessa opção
// continua aqui, comentado, para o caso de a escolha ser revogada. Para reativar: procure por [PASTA-COMPARTILHADA-DESATIVADA]
// neste arquivo, em index.html (o cartão "Pasta de snippets oficiais") e em src/main/index.js (a abertura das
// Configurações na primeira execução), e descomente. Os canais fonte:escolher e fonte:testar e a lógica da pasta
// em src/main/sincronizacao.js continuam ativos.

(function () {
  const { api, $, aoEstado, aoMudarSecao } = window.CDSPComum;

  const campos = {
    // [PASTA-COMPARTILHADA-DESATIVADA]
    // fonte: $('fonte'),
    intervalo: $('intervalo'),
    iniciarWindows: $('iniciar-windows'),
    minimizarIcone: $('minimizar-icone'),
  };
  const botoes = {
    // [PASTA-COMPARTILHADA-DESATIVADA]
    // escolher: $('escolher'),
    // testar: $('testar'),
    salvar: $('config-salvar'),
    fechar: $('fechar'),
    sincronizar: $('sincronizar'),
    analisar: $('analisar'),
    instalar: $('instalar-versao'),
  };
  let ocupado = false;

  function dataHora(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    const dois = (n) => String(n).padStart(2, '0');
    return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
  }

  function definirMensagem(texto, tipo) {
    const caixa = $('config-mensagem');
    caixa.textContent = texto || '';
    caixa.className = tipo || '';
  }

  function onde(problema) {
    return `${problema.arquivo || ''}${problema.linha ? `:${problema.linha}` : ''}`;
  }

  function preencherLista(lista, titulo, problemas, rotulo) {
    lista.replaceChildren();
    titulo.hidden = problemas.length === 0;
    titulo.textContent = problemas.length === 0 ? '' : `${rotulo} (${problemas.length})`;
    for (const p of problemas) {
      const li = document.createElement('li');
      const local = document.createElement('span');
      local.className = 'onde';
      local.textContent = `${onde(p)} [${p.regra}]`;
      li.append(local, document.createTextNode(p.mensagem));
      lista.append(li);
    }
  }

  // Alterna entre desabilitado e habilitado enquanto uma operação está em andamento.
  async function comOcupado(botao, textoEnquanto, acao) {
    if (ocupado) return;
    ocupado = true;
    const textoOriginal = botao.textContent;
    Object.values(botoes).forEach((b) => { b.disabled = true; });
    botao.textContent = textoEnquanto;
    try {
      await acao();
    } finally {
      botao.textContent = textoOriginal;
      Object.values(botoes).forEach((b) => { b.disabled = false; });
      ocupado = false;
    }
  }

  function mostrarEstado(estado) {
    const status = $('status-texto');
    status.textContent = estado.texto;
    status.className = `status ${estado.status}`;
    $('ultima-atualizacao').textContent = dataHora(estado.aplicadoEm);
    $('ultima-verificacao').textContent = estado.sincronizando ? 'verificando agora...' : dataHora(estado.verificadoEm);
    $('total-snippets').textContent = estado.aplicadoEm || estado.totalSnippets ? String(estado.totalSnippets) : '-';

    const mensagem = $('status-mensagem');
    mensagem.hidden = !estado.mensagem;
    mensagem.textContent = estado.mensagem || '';

    const erros = estado.erros || [];
    const avisos = estado.avisos || [];
    $('problemas').hidden = erros.length === 0 && avisos.length === 0;
    preencherLista($('lista-erros'), $('titulo-erros'), erros, 'Erros (a versão anterior foi mantida)');
    preencherLista($('lista-avisos'), $('titulo-avisos'), avisos, 'Avisos');
  }

  /* [PASTA-COMPARTILHADA-DESATIVADA] Resultado do botão "Testar" (mostrava quantos snippets, erros e avisos a pasta tinha).

  function mostrarTeste(resultado) {
    const caixa = $('resultado-teste');
    caixa.hidden = false;
    caixa.replaceChildren();
    const resumo = document.createElement('p');
    const erros = resultado.erros || [];
    const avisos = resultado.avisos || [];
    if (!resultado.acessivel) {
      caixa.className = 'caixa erro';
      resumo.textContent = resultado.mensagem || 'Não foi possível acessar a pasta.';
      caixa.append(resumo);
      return;
    }
    caixa.className = `caixa ${erros.length > 0 ? 'erro' : avisos.length > 0 ? 'aviso' : 'ok'}`;
    resumo.textContent = `${resultado.snippets} snippets em ${resultado.arquivos} arquivo(s), ${erros.length} erro(s), ${avisos.length} aviso(s).`;
    caixa.append(resumo);
    if (erros.length > 0) {
      const aviso = document.createElement('p');
      aviso.textContent = 'Com erros, esta pasta não é aplicada: os atalhos seguem na última versão válida.';
      caixa.append(aviso);
    }
    const lista = document.createElement('ul');
    lista.className = `problemas ${erros.length > 0 ? 'erros' : 'avisos'}`;
    for (const p of [...erros, ...avisos]) {
      const li = document.createElement('li');
      const local = document.createElement('span');
      local.className = 'onde';
      local.textContent = `${onde(p)} [${p.regra}]`;
      li.append(local, document.createTextNode(p.mensagem));
      lista.append(li);
    }
    if (lista.children.length > 0) caixa.append(lista);
  }
  */

  // Resultado do botão "Analisar". O texto vem do processo principal e entra só por textContent.
  function mostrarAtualizacao(resultado) {
    const caixa = $('atualizacao-resultado');
    caixa.hidden = false;
    caixa.replaceChildren();
    const paragrafo = (texto) => {
      const p = document.createElement('p');
      p.textContent = texto;
      return p;
    };
    botoes.instalar.hidden = resultado.situacao !== 'disponivel';
    if (resultado.situacao === 'atualizado') {
      caixa.className = 'caixa ok';
      caixa.append(paragrafo(`Você já está na versão mais recente (${resultado.versaoAtual}).`));
    } else if (resultado.situacao === 'disponivel') {
      caixa.className = 'caixa aviso';
      caixa.append(paragrafo(`Versão ${resultado.versao} disponível.`));
      if (resultado.notas) caixa.append(paragrafo(resultado.notas));
      botoes.instalar.textContent = `Instalar versão ${resultado.versao}`;
    } else {
      caixa.className = 'caixa erro';
      caixa.append(paragrafo(resultado.mensagem || 'Não foi possível verificar a nova versão.'));
    }
  }

  function preencherCampos(config) {
    if (config.versaoApp) $('versao-instalada').textContent = config.versaoApp;
    // [PASTA-COMPARTILHADA-DESATIVADA]
    // campos.fonte.value = config.fonteSnippets || '';
    campos.intervalo.value = config.intervaloSyncMin;
    campos.iniciarWindows.checked = Boolean(config.iniciarComWindows);
    campos.minimizarIcone.checked = config.minimizarParaIcone !== false;
  }

  /* [PASTA-COMPARTILHADA-DESATIVADA] Botões "Escolher..." e "Testar" da pasta de snippets.

  botoes.escolher.addEventListener('click', () =>
    comOcupado(botoes.escolher, 'Escolhendo...', async () => {
      const pasta = await api.escolherFonte();
      if (pasta) {
        campos.fonte.value = pasta;
        definirMensagem('');
      }
    }),
  );

  botoes.testar.addEventListener('click', () =>
    comOcupado(botoes.testar, 'Testando...', async () => {
      definirMensagem('');
      mostrarTeste(await api.testarFonte(campos.fonte.value));
    }),
  );
  */

  botoes.salvar.addEventListener('click', () =>
    comOcupado(botoes.salvar, 'Salvando...', async () => {
      definirMensagem('');
      const resposta = await api.salvarConfig({
        // [PASTA-COMPARTILHADA-DESATIVADA]
        // fonteSnippets: campos.fonte.value,
        intervaloSyncMin: campos.intervalo.value,
        iniciarComWindows: campos.iniciarWindows.checked,
        minimizarParaIcone: campos.minimizarIcone.checked,
      });
      if (!resposta.ok) {
        definirMensagem(resposta.erros.join(' '), 'erro');
        return;
      }
      preencherCampos(resposta.config);
      mostrarEstado(resposta.estado);
      definirMensagem('Configurações salvas.', 'ok');
    }),
  );

  botoes.sincronizar.addEventListener('click', () =>
    comOcupado(botoes.sincronizar, 'Sincronizando...', async () => {
      mostrarEstado(await api.sincronizarAgora());
    }),
  );

  botoes.analisar.addEventListener('click', () =>
    comOcupado(botoes.analisar, 'Analisando...', async () => {
      try {
        mostrarAtualizacao(await api.analisarAtualizacao());
      } catch {
        mostrarAtualizacao({ situacao: 'erro', mensagem: 'Não foi possível verificar a nova versão.' });
      }
    }),
  );

  // O processo principal pede a confirmação, copia, confere o sha256 e executa o instalador; o app se fecha ao final.
  botoes.instalar.addEventListener('click', () =>
    comOcupado(botoes.instalar, 'Instalando...', async () => {
      await api.instalarAtualizacao();
    }),
  );

  botoes.fechar.addEventListener('click', () => window.close());

  // ---- Ajustes nos snippets oficiais (Marco 17): o que a pessoa editou ou removeu, só neste computador ----

  const ROTULO_ESTADO = {
    aplicado: { editar: 'Editado por você', remover: 'Removido por você' },
    orfao: 'Este snippet não existe mais no oficial. O ajuste fica guardado, sem efeito.',
    recusado: 'Não foi possível aplicar este ajuste, e o snippet oficial continua como está.',
    pendente: 'Aguardando a próxima sincronização.',
  };

  // Pasta do oficial a partir do nome do arquivo: "Medicamentos/Recursos.yml" -> "Medicamentos / Recursos".
  const pastaDoArquivo = (arquivo) => String(arquivo).replace(/\.yml$/i, '').split('/').join(' / ');

  function itemDeAjuste(a) {
    const li = document.createElement('li');
    li.className = `ajuste ${a.estado}`;
    const topo = document.createElement('div');
    topo.className = 'ajuste-topo';
    const atalho = document.createElement('strong');
    atalho.className = 'ajuste-atalho';
    atalho.textContent = a.acao === 'editar' && a.triggerNovo !== a.trigger ? `${a.trigger} → ${a.triggerNovo}` : a.trigger;
    const pasta = document.createElement('span');
    pasta.className = 'ajuste-pasta';
    pasta.textContent = pastaDoArquivo(a.arquivo);
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.textContent = 'Restaurar';
    botao.addEventListener('click', () =>
      comOcupado(botao, 'Restaurando...', async () => {
        const r = await api.restaurarOficial({ arquivo: a.arquivo, trigger: a.trigger });
        mensagemDeAjustes(r.ok ? 'Snippet restaurado ao oficial.' : r.mensagem || 'Não foi possível restaurar.', r.ok ? '' : 'erro');
        await carregarAjustes();
      }),
    );
    topo.append(atalho, pasta, botao);
    const estado = document.createElement('p');
    estado.className = 'ajuste-estado';
    const rotulo = ROTULO_ESTADO[a.estado];
    estado.textContent = typeof rotulo === 'object' ? rotulo[a.acao] : rotulo || a.estado;
    li.append(topo);
    if (a.acao === 'editar' && a.labelNovo) {
      const nome = document.createElement('p');
      nome.className = 'ajuste-nome';
      nome.textContent = a.labelNovo;
      li.append(nome);
    }
    li.append(estado);
    if (a.estado === 'recusado' && a.motivo) {
      const motivo = document.createElement('p');
      motivo.className = 'ajuste-motivo';
      motivo.textContent = a.motivo;
      li.append(motivo);
    }
    if (a.desatualizado) {
      const aviso = document.createElement('p');
      aviso.className = 'ajuste-motivo';
      aviso.textContent = 'O texto oficial mudou depois da sua edição. O seu foi mantido; "Restaurar" traz o texto novo.';
      li.append(aviso);
    }
    return li;
  }

  function mensagemDeAjustes(texto, tipo) {
    const caixa = $('ajustes-mensagem');
    caixa.textContent = texto || '';
    caixa.className = `ajuda ${tipo || ''}`.trim();
  }

  async function carregarAjustes() {
    let r;
    try {
      r = await api.listarAjustes();
    } catch {
      return;
    }
    const lista = r.ajustes || [];
    const editados = lista.filter((a) => a.acao === 'editar').length;
    const removidos = lista.filter((a) => a.acao === 'remover').length;
    $('ajustes-resumo').textContent = lista.length === 0 ? 'Nenhum ajuste: todos os snippets oficiais estão como no original.' : `${editados} editado(s) e ${removidos} removido(s) por você.`;
    const aviso = $('ajustes-aviso');
    aviso.hidden = !r.invalido;
    aviso.textContent = r.invalido ? `${r.mensagem} O arquivo não foi alterado nem apagado; enquanto ele estiver com erro, os ajustes não valem e nenhum novo é guardado.` : '';
    $('ajustes-lista').replaceChildren(...lista.map(itemDeAjuste));
    $('restaurar-todos').hidden = lista.length === 0;
    if (lista.length === 0) $('ajustes-confirmar').hidden = true;
  }

  $('restaurar-todos').addEventListener('click', () => {
    $('ajustes-confirmar').hidden = false;
    $('restaurar-todos-cancelar').focus();
  });
  $('restaurar-todos-cancelar').addEventListener('click', () => {
    $('ajustes-confirmar').hidden = true;
    $('restaurar-todos').focus();
  });
  $('restaurar-todos-confirmar').addEventListener('click', () =>
    comOcupado($('restaurar-todos-confirmar'), 'Restaurando...', async () => {
      const r = await api.restaurarOficial({ todos: true });
      $('ajustes-confirmar').hidden = true;
      mensagemDeAjustes(r.ok ? 'Todos os snippets oficiais voltaram ao original.' : r.mensagem || 'Não foi possível restaurar.', r.ok ? '' : 'erro');
      await carregarAjustes();
    }),
  );

  // A lista muda quando a pessoa edita, remove ou restaura na Biblioteca (aviso do processo principal) e ao abrir a seção.
  api.aoMudar(() => carregarAjustes());
  aoMudarSecao((secao) => {
    if (secao === 'configuracoes') carregarAjustes();
  });

  // Mantém a "Situação" em dia: principal.js consulta o estado de tempos em tempos e avisa as seções.
  // Durante uma operação desta seção (testar, salvar, sincronizar), a própria operação mostra o resultado.
  aoEstado((estado) => {
    if (!ocupado) mostrarEstado(estado);
  });

  api.lerConfig().then(preencherCampos).catch(() => {});
  carregarAjustes();
})();
