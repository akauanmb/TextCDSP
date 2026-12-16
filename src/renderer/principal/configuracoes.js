'use strict';

// Seção Configurações da janela principal. Só fala com o processo principal pelo objeto
// window.textcdsp (preload). Todo texto vindo de fora entra na página por textContent.
//
// [PASTA-COMPARTILHADA-DESATIVADA] (27/11/2026) A opção de conectar o programa a uma pasta compartilhada de snippets saiu da interface por
// enquanto: os snippets oficiais agora vêm embutidos no programa (pasta snippets-oficiais). O código dessa opção
// continua aqui, comentado, para o caso de a escolha ser revogada. Para reativar: procure por [PASTA-COMPARTILHADA-DESATIVADA]
// neste arquivo, em index.html (o cartão "Pasta de snippets oficiais") e em src/main/index.js (a abertura das
// Configurações na primeira execução), e descomente. Os canais fonte:escolher e fonte:testar e a lógica da pasta
// em src/main/aplicacaoOficiais.js continuam ativos.

(function () {
  const { api, $, aoMudarSecao } = window.CDSPComum;

  const campos = {
    // [PASTA-COMPARTILHADA-DESATIVADA]
    // fonte: $('fonte'),
    iniciarWindows: $('iniciar-windows'),
    minimizarIcone: $('minimizar-icone'),
  };
  const botoes = {
    // [PASTA-COMPARTILHADA-DESATIVADA]
    // escolher: $('escolher'),
    // testar: $('testar'),
    salvar: $('config-salvar'),
    fechar: $('fechar'),
    analisar: $('analisar'),
    instalar: $('instalar-versao'),
  };
  let ocupado = false;

  function definirMensagem(texto, tipo) {
    const caixa = $('config-mensagem');
    caixa.textContent = texto || '';
    caixa.className = tipo || '';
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

  /* [PASTA-COMPARTILHADA-DESATIVADA] Resultado do botão "Testar" (mostrava quantos snippets, erros e avisos a pasta tinha).

  function onde(problema) {
    return `${problema.arquivo || ''}${problema.linha ? `:${problema.linha}` : ''}`;
  }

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
        iniciarComWindows: campos.iniciarWindows.checked,
        minimizarParaIcone: campos.minimizarIcone.checked,
      });
      if (!resposta.ok) {
        definirMensagem(resposta.erros.join(' '), 'erro');
        return;
      }
      preencherCampos(resposta.config);
      definirMensagem('Configurações salvas.', 'ok');
    }),
  );

  botoes.analisar.addEventListener('click', () =>
    comOcupado(botoes.analisar, 'Analisando...', async () => {
      try {
        mostrarAtualizacao(await api.analisarAtualizacao());
      } catch {
        mostrarAtualizacao({ situacao: 'erro', mensagem: 'Não foi possível procurar atualizações agora. Tente de novo mais tarde.' });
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
    pendente: 'Ainda não aplicado. O programa tenta de novo sozinho em alguns minutos.',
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
    aviso.textContent = r.invalido ? `${r.mensagem} O arquivo não foi apagado, e nenhuma edição nova é guardada enquanto ele estiver assim. Avise o responsável pelo TextCDSP.` : '';
    $('ajustes-lista').replaceChildren(...lista.map(itemDeAjuste));
    await carregarPastasRemovidas();
    $('restaurar-todos').hidden = lista.length === 0;
    if (lista.length === 0) $('ajustes-confirmar').hidden = true;
  }

  async function carregarPastasRemovidas() {
    try {
      const r = await api.listarPastasRemovidas(), lista = r.pastas || [];
      $('restaurar-todas-pastas').hidden = lista.length === 0 || r.invalido;
      if (lista.length === 0 || r.invalido) $('pastas-confirmar').hidden = true;
      $('pastas-removidas-resumo').textContent = r.invalido ? r.mensagem : lista.length ? `${lista.length} ${lista.length === 1 ? 'pasta removida' : 'pastas removidas'} por você.` : 'Nenhuma pasta removida.';
      $('pastas-removidas-lista').replaceChildren(...lista.map(p => {
        const li = document.createElement('li');
        li.className = 'ajuste';
        const topo = document.createElement('div'); topo.className = 'ajuste-topo';
        const nome = document.createElement('strong'); nome.className = 'ajuste-pasta ajuste-nome-pasta'; nome.textContent = p.caminho.split('/').join(' › ');
        const estado = document.createElement('p'); estado.className = 'ajuste-estado';
        estado.textContent = `Removida por você${p.subpastas ? ` · ${p.subpastas} ${p.subpastas === 1 ? 'subpasta' : 'subpastas'}` : ''}`;
        const botao = document.createElement('button'); botao.type = 'button'; botao.textContent = 'Restaurar'; botao.disabled = !!p.bloqueadaPor || !p.disponivel;
        botao.addEventListener('click', () => comOcupado(botao, 'Restaurando...', async () => {
          const resultado = await api.restaurarPasta({ id: p.id });
          $('pastas-removidas-mensagem').textContent = resultado.ok ? 'Pasta restaurada.' : [resultado.mensagem, ...(resultado.conflitos || [])].filter(Boolean).join(' ');
          await carregarAjustes();
        }));
        topo.append(nome, botao); li.append(topo, estado);
        const aviso = p.bloqueadaPor ? `Restaure primeiro a pasta superior: ${p.bloqueadaPor}.` : !p.disponivel ? 'Esta pasta não está mais na biblioteca oficial atual. A remoção continua guardada.' : p.pessoal ? 'Cópia pessoal guardada para recuperação.' : '';
        if (aviso) { const detalhe = document.createElement('p'); detalhe.className = 'ajuste-motivo'; detalhe.textContent = aviso; li.append(detalhe); }
        return li;
      }));
      return lista.length || r.invalido;
    } catch { $('pastas-removidas-resumo').textContent = 'Não foi possível carregar as pastas removidas.'; return 0; }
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
      mensagemDeAjustes(r.ok ? 'Todos os snippets oficiais voltaram ao original.' : [r.mensagem || 'Não foi possível restaurar.', ...(r.conflitos || [])].join(' '), r.ok ? '' : 'erro');
      await carregarAjustes();
    }),
  );

  $('restaurar-todas-pastas').addEventListener('click', () => {
    $('pastas-confirmar').hidden = false;
    $('pastas-cancelar-restauracao').focus();
  });
  $('pastas-cancelar-restauracao').addEventListener('click', () => {
    $('pastas-confirmar').hidden = true;
    $('restaurar-todas-pastas').focus();
  });
  $('pastas-confirmar-restauracao').addEventListener('click', () =>
    comOcupado($('pastas-confirmar-restauracao'), 'Restaurando...', async () => {
      const r = await api.restaurarTodasPastas();
      $('pastas-confirmar').hidden = true;
      $('pastas-removidas-mensagem').textContent = r.ok ? 'Todas as pastas foram restauradas.' : [r.mensagem || 'Não foi possível restaurar as pastas.', ...(r.conflitos || [])].join(' ');
      await carregarAjustes();
    }),
  );

  // Ordem manual da Biblioteca (Marco 22): voltar à ordem alfabética, com confirmação.
  function mensagemDeOrdem(texto, tipo) {
    const caixa = $('ordem-mensagem');
    caixa.textContent = texto || '';
    caixa.className = `ajuda ${tipo || ''}`.trim();
  }
  $('ordem-restaurar').addEventListener('click', () => {
    mensagemDeOrdem('');
    $('ordem-confirmar').hidden = false;
    $('ordem-restaurar-cancelar').focus();
  });
  $('ordem-restaurar-cancelar').addEventListener('click', () => {
    $('ordem-confirmar').hidden = true;
    $('ordem-restaurar').focus();
  });
  $('ordem-restaurar-confirmar').addEventListener('click', () =>
    comOcupado($('ordem-restaurar-confirmar'), 'Voltando...', async () => {
      const r = await api.restaurarOrdem();
      $('ordem-confirmar').hidden = true;
      mensagemDeOrdem(r.ok ? 'A Biblioteca voltou à ordem alfabética.' : r.mensagem || 'Não foi possível voltar à ordem alfabética.', r.ok ? '' : 'erro');
    }),
  );

  // A lista muda quando a pessoa edita, remove ou restaura na Biblioteca (aviso do processo principal) e ao abrir a seção.
  api.aoMudar(() => carregarAjustes());
  aoMudarSecao((secao) => {
    if (secao === 'configuracoes') carregarAjustes();
  });

  api.lerConfig().then(preencherCampos).catch(() => {});
  carregarAjustes();
})();
