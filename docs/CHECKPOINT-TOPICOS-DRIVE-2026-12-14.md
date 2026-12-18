# Checkpoint — reorganização dos tópicos do Drive

Salvo em 14/12/2026, a pedido do usuário, para continuar em outra sessão.

## Interface virtual — 0.9.27 candidata, 18/12/2026

Etapa 4 concluída: Biblioteca, painel rápido e Meu uso montam somente a janela visível e margem de segurança. Modelo puro em `src/shared/listaVirtual.js`, componente DOM em `src/renderer/comum/listaVirtual.js` e cargas concorrentes em `src/shared/cargaCompartilhada.js`. Biblioteca reutiliza catálogo/árvore quando a revisão e os metadados não mudam. Aplicar perfil compartilha a leitura com a notificação. Favoritos, perfis, busca aproximada, conteúdo nativo, foco, ordem manual e navegação pela coleção completa preservados.

1.124 testes Node, 85 verificações Electron e quatro cenários de abertura aprovados. Com 5.000 resultados fictícios, mediana de atualização 364,2 → 8,7 ms; cinco setas 2.515,7 → 9,5 ms; linhas no DOM 5.000 → 10; leituras ao aplicar perfil 2 → 1. Medições locais de JS/DOM, sem extrapolação para abertura total/memória. Relatório/metodologia em `docs/DESEMPENHO-INTERFACE-2026-12-18.md`; scripts em `scripts/testes-interface/`, evidências em `tmp/interface/`.

Instalador candidato `dist/TextCDSP-Setup-0.9.27.exe`, sem instalação automática, push ou Release. Preservada a pendência histórica de imagens no Docs.

## Interface — 0.9.27 candidata, 18/12/2026

Etapa 4 concluída: listas virtuais em Biblioteca, painel rápido e Meu uso; reutilização de nós por identidade; foco, âncora de rolagem, alturas variáveis e navegação por teclado preservados. Cargas simultâneas reunidas e dados equivalentes não remontam a interface. A aplicação de perfil evita segunda leitura inclusive quando a notificação termina antes da resposta do salvamento.

1.124 testes Node e 88 cenários Electron aprovados: 12 novos de interface e 76 de regressão de perfis, filtros, favoritos, busca, Meu uso, catálogo, pastas e abertura. Relatório: `docs/DESEMPENHO-INTERFACE-2026-12-18.md`; scripts: `scripts/testes-interface/`; evidências e comparação: `tmp/interface/`. Com 5.000 itens, dez linhas no DOM; cinco movimentos por teclado passaram de 2.515,7 para 13,2 ms na amostra local. Não mede desempenho global do aplicativo.

Instalador candidato `dist/TextCDSP-Setup-0.9.27.exe`, sem instalação automática nem Release. Conteúdo e transporte nativo preservados; a pendência histórica de imagens no Docs permanece.

## Busca e contagens — 0.9.26 candidata, 18/12/2026

Etapa 3 concluída: correspondência neutra reutilizada entre resultados e facetas, opções/caminhos indexados, contagens numa passagem e caches limitados com invalidação para edições no mesmo objeto/arrays/metadados. Favoritos apenas reordenam; perfis mantêm seus escopos. Biblioteca compartilha avaliação de cards/seletores/resultados; painel usa um resultado para lista e total e só monta a tela de filtros ao abrir. Cancelamento, rascunho, foco e condições sem resultados preservados. Formatação/conteúdo não alterados.

1.118 testes Node e 72 cenários Electron aprovados. Oito novos testes incluem 480 combinações comparadas ao oráculo congelado 0.9.25; 60 hashes de resultados/ordem/qualidade/contagens sobre os 1.586 oficiais coincidem. Comparação e limites em `docs/DESEMPENHO-BUSCA-CONTAGENS-2026-12-18.md`; scripts/evidências em `scripts/testes-busca-contagens/` e `tmp/busca-contagens/`.

Instalador candidato `dist/TextCDSP-Setup-0.9.26.exe`, sem instalação automática ou Release. Pendência histórica de imagens no Docs mantida. Virtualização/atualizações parciais da lista continuam posteriores.

## Desempenho — 0.9.25 candidata, 18/12/2026

Implementadas as etapas 1 e 2: catálogo compartilhado em memória, lista leve e detalhes/resumos sob demanda. Cache detecta alterações locais/externas, compartilha cargas concorrentes e não congela datas/respostas/clipboard. Favoritos, ordem e perfis não reconstroem o núcleo. IDs/metadados mantidos; texto integral, árvore formatada, campos e fonte pessoal de edição chegam nos detalhes. `detalhada:true` existe somente como opção interna de auditoria/testes. Revisões protegem seleção/editor contra respostas antigas; caches limitados.

1.110 testes Node e 70 cenários Electron aprovados. Hashes dos metadados/detalhes dos 1.586 oficiais e cópias amostradas equivalentes à versão anterior. Relatório: `docs/DESEMPENHO-CATALOGO-2026-12-18.md`; scripts `scripts/testes-catalogo/`, evidências `tmp/catalogo/`. Erro inicial de isolamento do ensaio corrigido: índice restaurado do instalador 0.9.24 e 168 guias verificadas intactas; comparação e ensaio repetidos com sucesso.

Instalador candidato `dist/TextCDSP-Setup-0.9.25.exe`, sem instalação automática ou Release. Pendência histórica de imagens no Docs mantida. Otimizações de busca/facetas e virtualização continuam posteriores.

## Aplicar perfil — 0.9.24 candidata, 18/12/2026

Aplicar perfil agora salva a preferência e aguarda `CDSPBiblioteca.abrirComPerfil()` recarregar o acervo antes de abrir a Biblioteca. Funciona com e sem Lembrar; preserva favoritos, conteúdo e edição em andamento. Falha de gravação mantém Meu perfil aberto; erro de recarga informa que a preferência já foi salva e permite nova tentativa. O acesso pelo menu lateral permanece.

Validação: 1.102 testes Node e 11 cenários Electron de perfis, incluindo navegação automática com/sem lembrar e falha real de escrita sem navegação. Ensaio: `scripts/testes-perfil/ensaio.js`; evidências em `tmp/perfis/`. Instalador candidato: `dist/TextCDSP-Setup-0.9.24.exe`, sem instalação automática ou publicação.

## Tela inicial — 0.9.23 candidata, 18/12/2026

A primeira abertura sem seção explícita mostra Meu perfil se Lembrar função e subsetores estiver desmarcado. Com preferência lembrada, abre Biblioteca. Perfil ausente, temporário de sessão anterior ou arquivo inválido também começa em Meu perfil; arquivo inválido continua preservado. A seção permanece no menu lateral. Reabrir a janela já existente não interrompe a navegação; pedidos explícitos de Biblioteca, Configurações e preenchimento têm prioridade. O início automático com o Windows continua em segundo plano.

Validação: 1.102 testes Node e quatro processos independentes do Electron para perfil novo, lembrado, temporário e corrompido. Cada processo também verifica reabertura na seção atual e abertura explícita de Configurações. Ensaio: `scripts/testes-perfil/abertura.js <caso>`; evidências `tmp/perfis/abertura-*.json`. Instalador candidato: `dist/TextCDSP-Setup-0.9.23.exe`, sem instalação automática ou publicação de Release. Conteúdo e favoritos não foram alterados.

## Perfis — 0.9.22 candidata, 18/12/2026

Nova seção Meu perfil permite função e seleção múltipla de subsetores. Nenhum selecionado corresponde a Toda a CDSP. A união dos subsetores delimita Biblioteca/painel e suas contagens, combinando-se com consulta e facetas. Conteúdos comuns, pessoais e sem vínculo conhecido permanecem disponíveis. Setor deriva somente da pasta temática principal: subtópico Fora do SUS dentro de Medicamentos continua em Medicamentos. Funções da proposta: Geral, Minutação, Triagem, Correção, Protocolo, Administrativo, Procurador e Gestão; priorizam tipos em resultados de mesma qualidade, depois dos favoritos, sem esconder tipos ou mudar a ordem manual.

Favoritos de snippets/pastas são globais e não são regravados ao aplicar perfil. Continuam acessíveis em seus blocos, inclusive de outro subsetor. Abrir pasta favorita externa no painel permite navegar nela; Limpar retorna ao escopo. Na Biblioteca, Abrir pasta de origem e Abrir na Biblioteca de Meu uso preservam a consulta anterior para retorno. Meu uso conserva seu histórico global. Perfis não limitam a expansão direta do Espanso nem mudam o conteúdo, HTML ou transporte nativo.

Persistência em `perfil.json` no userData, separada de configurações/favoritos: somente função, setores e lembrar. Lembrar restaura na próxima execução; desmarcar substitui a preferência anterior pelo padrão em disco e conserva a seleção atual apenas na sessão. Gravação atômica; entrada inválida/falha mantém estado anterior. Arquivo corrompido é preservado e não sobrescrito. IPC verifica remetente; painel recebe atualização sem reabrir.

Validação: **1.102 testes Node** e **44 cenários Electron** (nove perfis, 17 filtros, dez Meu uso, oito pastas favoritas), com dados isolados, sem iniciar motor ou acessar perfil instalado. Evidências novas em `tmp/perfis/{meu-perfil.png,painel-280.png,resultado.json}`; ensaio em `scripts/testes-perfil/ensaio.js`. Instalador candidato: `dist/TextCDSP-Setup-0.9.22.exe`, com conferência dos 55 YAML/1.586 oficiais e 169 recursos nativos. Não instalado automaticamente nem publicado. A pendência histórica de imagens no Docs permanece; não publicar Release.

## Meu uso — 0.9.21 candidata, 17/12/2026

**Ajuste posterior na mesma versão, solicitado pelo usuário:** removida a seção Ordem da Biblioteca das Configurações, incluindo instruções, botão Voltar à ordem alfabética e sua confirmação. Removidos os tratadores desses elementos da página, preservando o restante das Configurações. O instalador 0.9.21 foi recompilado com esse ajuste.

Implementada a seção Meu uso no menu lateral, entre Biblioteca e Configurações, sem novos controles permanentes na Biblioteca. Recentes lista até 50 snippets distintos, na ordem das últimas ações; Mais utilizados soma cópias e inserções e desempata pelo último uso. Cada linha mostra título/atalho/origem, data ou quantidade, e ações Inserir, Copiar e Abrir na Biblioteca. Há busca local tolerante a erros; ao filtrar, conserva a ordem da lista. Campos são preenchidos pelo formulário existente. Abrir na Biblioteca guarda consulta/facetas/seleção/expansão e oferece Voltar à busca anterior; ao sair da Biblioteca sem edição aberta, restaura esse contexto. Uma edição ou formulário em andamento impede substituição por outro tópico, preservando o rascunho.

Persistência: `meu-uso.json` e `.bak` no userData, separados de oficiais, ajustes, favoritos e remoções de pastas. O arquivo contém só `{arquivo,trigger,copias,insercoes,ultimoUso}` e a ordem de recentes; nenhuma cópia do conteúdo, resposta ou dado do clipboard. Arquivo ausente começa vazio, leitura inválida é preservada e bloqueia gravações/limpeza do histórico. Gravação em fila com temporário e rename, backup anterior e tratamento de falhas sem invalidar uma cópia/inserção concluída. IPC de leitura/resumo/limpeza verifica a origem da janela.

Registro acontece após sucesso real: escrita do conteúdo no clipboard ou término do inseridor. Inclui Biblioteca, Meu uso, painel rápido, formulários e encaminhamento nativo pelo gancho. A Biblioteca passou a aguardar o resultado da inserção, antes respondia ao iniciar. Copiar somente atalho, visualizar, pesquisar e favoritar não contam; preparação recusada, ação ignorada, falha ou cancelamento também não. Não há leitura de documentos ou telemetria. Expansões executadas diretamente pelo Espanso sem passar pelo TextCDSP não são observáveis nesta versão. O histórico começa com as novas ações, sem reconstrução a partir de logs anteriores.

Oficiais editados conservam identidade original; indisponíveis ficam ocultos e retornam ao restaurar pastas/snippets. Renomear pessoal transfere histórico; excluir pessoal individualmente remove sua referência para não atribuí-la a um item recriado. Ações em andamento acompanham renomeação/exclusão. Configurações tem Limpar recentes (conserva quantidades/datas) e Zerar contagens (conserva recentes), cada qual com confirmação. Favoritos/snippets são preservados. O aviso permanente “Peças com *…” foi substituído por “Classificação sugerida”, somente para peça selecionada com inferência, com explicação opcional pelo botão de informação.

Validação: **1.095 testes Node**; **53 cenários Electron** (dez da nova seção com janela/IPC/backend reais, 17 de filtros, dez de busca, oito de pastas favoritas e oito de remoção/recuperação). Testes cobrem processo novo lendo persistência, contagem concorrente, espera de conclusão, falhas/ignorar/cancelar, arquivo corrompido preservado, identidade/renomeação/exclusão durante ação, limpezas independentes, preservação de consulta e de rascunho, campos e igualdade de HTML/payload nativo. Clipboard e colagem simulados, sem uso do motor ou perfil instalado. Evidências: `tmp/meu-uso/{recentes.png,mais-utilizados.png,resultado.json}`. Ensaio: `electron scripts/testes-meu-uso/ensaio.js`. Perfis de teste permanecem ignorados em `tmp/ensaio-pastas/dados-*`.

Instalador candidato: `dist/TextCDSP-Setup-0.9.21.exe`. Não instalado automaticamente, não publicado e sem push. A pendência histórica de imagens no Docs permanece; este trabalho conserva o fluxo e os formatos existentes.

## Tela temporária de filtros — 0.9.20 candidata, 17/12/2026

Implementada a alternativa aprovada: botão Filtros no painel abre diálogo nativo com tipo, peça, pasta/subpasta e guia de origem. Seletor de pasta também passou para essa tela. Na lista ficam botão com contador discreto e Limpar, visível apenas quando há condições aplicadas. O contador considera essas quatro dimensões, sem contar o texto digitado. Tooltip e nome acessível identificam as condições ativas. O diálogo tem corpo rolável e Aplicar/Limpar/Cancelar fixos, sem cards nem chips. Peça sugerida recebe identificação e explicação contextual curta, somente quando selecionada.

As condições em edição não alteram resultados/contador até Aplicar. Cancelar ou Esc descarta o rascunho e retorna foco ao botão, sem recolher o painel. Ctrl+Enter aplica; Enter normal no seletor não insere snippet. Limpar fecha a tela (ou atua diretamente na lista), remove todas as condições e mantém a consulta. Consulta vazia sem filtros aplicados continua sem resultados. Pastas favoritas permanecem agrupadas no seletor; acesso direto a uma favorita aplica a pasta e atualiza contador. Trocar pasta mantém as demais condições. Biblioteca continua com os controles completos, independentes do painel.

Estado dura enquanto existir a janela e é preservado ao reabrir o painel. Atualizar o acervo reconcilia aplicação e rascunho separadamente, ignorando consulta/outras condições para decidir disponibilidade: combinação sem resultados não perde escolhas. Guia/pasta removida sai dos filtros; consulta e condições válidas permanecem. Abrir formulário de atalho fecha o diálogo e descarta apenas rascunho, preservando condições aplicadas. Fontes, conteúdo e fluxo de cópia/inserção não foram alterados.

Validação: **1.079 testes Node** e **35 cenários Electron** — 17 em `scripts/testes-filtros/ensaio.js`, dez de busca/pastas e oito de pastas favoritas. Conferidos Tab/Esc, retorno de foco, rascunho/cancelamento, aplicação, limpeza, limite, condições sem resultado, recarga, formulário e tamanhos 360×470/280×360. Evidências em `tmp/filtros-combinados/`: `tela-filtros-360.png`, `tela-filtros-280.png`, `filtros-aplicados-360.png`, `filtros-aplicados-280.png` e `resultado.json`. Código do diálogo em `src/renderer/rapido/filtros.js`; normalização/contagem/reconciliação em `src/shared/filtrosBiblioteca.js`. Perfis isolados seguem ignorados em `tmp/ensaio-pastas/dados-*`.

Instalador candidato: `dist/TextCDSP-Setup-0.9.20.exe`. O build usou o Electron 45.5.0 já instalado em `node_modules/electron/dist`, após falha de DNS ao consultar github.com: `electron-builder.cmd --win nsis "--config.electronDist=node_modules/electron/dist"`. Conferência prévia dos oficiais e afterPack mantidas. Não instalado automaticamente, não publicado, sem push. A pendência histórica de imagens no Docs permanece. Recentes/Mais utilizados continuam como plano, ainda não implementados.

## Painel compacto simplificado — 0.9.19 candidata, 17/12/2026

Após as imagens enviadas pelo usuário, removidos cards de tipo, filtros por peça/guia e chips do painel rápido. Esses recursos permanecem na Biblioteca; o painel não carrega seus scripts/estilos nem herda condições avançadas. Mantidos busca aproximada, seletor de pasta, navegação por pastas favoritas, favoritos e formulários. Corrigida a regressão da 0.9.18: `resultados()` não pesquisa nem retorna itens quando a consulta está vazia (inclusive só espaços) e Todas as pastas está selecionado. Não há contagem no repouso; favoritos aparecem somente no bloco próprio e podem ser recolhidos. Selecionar explicitamente uma pasta continua exibindo seu conteúdo sem exigir texto.

Validação: **1.076 testes Node** e **27 cenários Electron** — nove de painel simplificado/Biblioteca em `scripts/testes-filtros/ensaio.js`, dez de busca/pastas e oito de pastas favoritas. Conferidos tamanhos 360×470 e 280×360, repouso, limpar busca, recolher favoritos, voltar a Todas as pastas, recarga, limite e teclado. Capturas: `tmp/filtros-combinados/rapido.png` (repouso), `rapido-360.png` e `rapido-280.png` (busca); relatório `resultado.json`. Conteúdo e fluxo de copiar/inserir não foram alterados. A pendência histórica de imagens no Docs permanece.

Instalador candidato: `dist/TextCDSP-Setup-0.9.19.exe`. Não instalado automaticamente, não publicado, sem push. Alternativas discutidas para uma etapa futura: botão Filtros abrindo uma tela temporária com Aplicar/Limpar e indicador visível de condições; manter filtros avançados apenas na Biblioteca; atalhos para buscas salvas. Nenhuma dessas novas alternativas foi implementada nesta correção.

## Cards e filtros combinados — 0.9.18 candidata, 17/12/2026

Primeira etapa da proposta `TextCDSP_0.7.html`: Biblioteca e painel rápido recebem cards de tipo com cores/texto/contagens; filtros por peça, subpasta e guia de origem; chips para remover cada condição e Limpar filtros. A consulta também tem chip próprio. As condições combinam-se por interseção, sem alterar a ordenação de qualidade da busca aproximada nem os favoritos. Contagens usam IDs únicos, respeitam consulta e demais condições e desconsideram apenas a seleção da própria faceta, permitindo escolher alternativas. O limite de 50 vale depois dos filtros. Combinações vazias mantêm as escolhas. Recarga limpa somente opções indisponíveis no acervo completo, conservando consulta e outras condições.

A guia é lida do índice nativo pela identidade original do snippet, conservando a procedência mesmo após edição local do atalho ou reorganização da pasta. Usa o endereço de origem como identidade quando disponível; os demais ficam em Sem guia de origem. O acervo atual tem 168 guias conhecidas. A classificação de tipos de 300 snippets antigos foi extraída da proposta e validada por arquivo e atalho original: 115 prompts, 59 triagens, 26 ofícios, 5 consultas, 53 nomes de equipe e 42 outros. Apenas esses metadados foram incorporados em `src/shared/classificacaoConteudo.js`, cujo cabeçalho registra o SHA256 do HTML; textos, comandos propostos e posições não foram importados.

Peças são sugestões pelo título, pasta e nome da guia, identificadas com * e aviso. Não se infere pelo corpo nem se declara validação jurídica. A estrutura aceita metadados explícitos de múltiplas peças/Uso geral; editor de classificação não faz parte desta etapa. No acervo atual há 315 itens com sugestão e 1.271 sem classificação, incluindo conteúdos externos. Sem classificação mantém esses itens acessíveis; não foram excluídos nem marcados como inadequados. Etapas de buscas salvas, kits e revisão continuam posteriores.

Validação: **1.075 testes Node**, incluindo igualdade do HTML/payload nativo antes/depois de filtrar e de Copiar/Inserir, com fonte, recuo, bordas e Título 2. **35 cenários Electron**: nove em `scripts/testes-filtros/ensaio.js`, dez de busca/filtros, oito de pastas favoritas e oito de remoção/recuperação. Controles usam DOM/textContent, sem interpretar HTML de nomes externos. Evidências específicas: `tmp/filtros-combinados/{rapido.png,principal.png,resultado.json,desempenho.json}`. Perfis isolados de ensaio ficam em `tmp/ensaio-pastas/dados-*`, ignorados pelo Git. O ensaio antigo de busca também passou a usar esse diretório, evitando versionar sessões de navegador. Desempenho medido sobre os 1.586 oficiais por `scripts/testes-filtros/desempenho.js`.

Instalador candidato: `dist/TextCDSP-Setup-0.9.18.exe`. Não instalado automaticamente, não publicado e sem push nesta tarefa. O fluxo original de inserção e seus recursos foram preservados; a pendência histórica de colagem física das imagens no Docs continua descrita adiante.

## Pastas favoritas — 0.9.17 candidata, 16/12/2026

Implementados acessos diretos a pastas/subpastas no painel rápido e referências expansíveis nos Favoritos da Biblioteca. As estrelas também funcionam nos grupos de arquivo e em Pessoal. O painel navega um nível de cada vez sem consulta; a busca textual continua abrangendo descendentes. O filtro destaca Pastas favoritas, e Voltar/Todas as pastas conservam a consulta. Na Biblioteca, Ctrl+D vale também para pastas; referências têm Abrir pasta de origem e não oferecem remoção da pasta original. A ordem dos favoritos pode misturar pastas e snippets; ordenar conteúdo de uma referência exige abrir a origem.

`favoritos.json` passa à versão 2 na primeira gravação, lendo a versão 1 sem perder a identidade nem a ordem dos snippets anteriores. Pastas são referências `{tipo:"pasta",chave:"pasta:..."}` (ou `arquivo:...` para grupos). Não há cópias de snippets nem marcação automática dos descendentes. Pai, subpasta e snippet têm estrelas independentes. Referências indisponíveis permanecem guardadas e voltam ao restaurar a origem. Renomear/mover uma pasta oficial para outro caminho não transfere o favorito automaticamente.

Validação: **1.061 testes Node**; `scripts/testes-pastas-favoritas/ensaio.js` com oito cenários de páginas/preloads/backend reais em perfil isolado; regressões `scripts/testes-busca-pastas/ensaio.js` (dez) e `scripts/testes-pastas/ensaio.js` (oito). Evidências específicas em `tmp/pastas-favoritas/`: `resultado.json`, `painel.png` e `biblioteca.png`. Os perfis fictícios ficam em `tmp/ensaio-pastas/dados-favoritos-*`, ignorados pelo Git. Instalador candidato: `dist/TextCDSP-Setup-0.9.17.exe`. Não instalado automaticamente, não publicado e sem push nesta tarefa. A pendência de imagens 1:1 do Docs descrita adiante permanece.

## Restauração em lote independente — 0.9.16 candidata, 16/12/2026

Adicionado Restaurar todas as pastas na seção Pastas removidas, com confirmação e canal próprios (`pastas:restaurar-todas`). O botão restaura pastas, subpastas e cópias pessoais em uma transação, conservando edições e remoções individuais dos snippets. Conflito pessoal ou pasta indisponível na fonte atual impede o lote completo, preservando os registros e arquivos atuais. O botão fica oculto quando não há pastas removidas.

Restaurar todos ao original, na seção de snippets, passa a remover somente os ajustes individuais dos snippets e mantém todas as regras de pastas removidas. Sua confirmação e visibilidade também ficam restritas aos snippets. Esse comportamento substitui a restauração conjunta das versões 0.9.14/0.9.15 descrita abaixo. Ensaio atualizado em `scripts/testes-pastas/ensaio.js` cobre as duas direções, cancelamento e recuperação pessoal; resultado e captura em `tmp/ensaio-pastas/`. Instalador candidato: `dist/TextCDSP-Setup-0.9.16.exe`. Sem alteração da biblioteca embutida, sem instalar automaticamente e sem publicar Release.

Validação da 0.9.16: **1.055 testes Node e oito cenários de interface aprovados**, com dados fictícios e sem alterar o perfil instalado.

## Ajuste visual — 0.9.15 candidata, 16/12/2026

Pastas removidas usa os mesmos estilos de cartões e resumo de Ajustes nos snippets oficiais, com o caminho em destaque e Restaurar à direita. Remove os marcadores de lista, a contagem de snippets e a referência a snippets no aviso; o texto é “Recupere pastas e subpastas removidas deste computador.” Conserva estados especiais e toda a lógica de recuperação. Ensaio visual e seis cenários de restauração aprovados; captura atualizada em `tmp/ensaio-pastas/configuracoes.png`. Instalador: `dist/TextCDSP-Setup-0.9.15.exe`. Nenhum Release publicado.

## Remoção e restauração de pastas — 0.9.14 candidata, 16/12/2026

Implementada a remoção local restaurável de pastas, subpastas e grupos de arquivo, incluindo todos os snippets contidos. Na Biblioteca, selecionar a pasta e clicar Remover pasta; a confirmação mostra caminho completo, número de subpastas e de snippets. A pasta sai da árvore e dos filtros, os snippets saem das buscas/painel e seus atalhos deixam de funcionar no motor. Favoritos afetados permanecem guardados e reaparecem ao recuperar a origem. A coleção virtual Favoritos tem a ação distinta Limpar favoritos, que só desmarca referências.

Configurações → Pastas removidas lista as operações e permite Restaurar pasta. Restaurar todos também inclui pastas e cópias pessoais, além de zerar os ajustes individuais dos oficiais. Restaurar só uma pasta preserva os ajustes individuais anteriores. Remoções de pai/filha são independentes: recuperar o pai não desfaz a remoção explícita da filha, e a filha só pode ser restaurada depois do pai. Pasta ausente na fonte atual é identificada como indisponível; as regras permanecem guardadas.

`pastas-removidas.json` no userData guarda as regras e cópias pessoais, sem modificar a biblioteca oficial embutida ou o formato atual de `ajustes-oficiais.json`. Regras oficiais são aplicadas depois dos ajustes e antes do gancho, incluindo novos snippets de atualizações. A árvore filtra também os metadados de pastas vazias. Recuperar um motor vazio pelo cache respeita as remoções. A cópia pessoal é integral, incluindo comentários e snippets com variáveis escritos à mão; a recuperação mescla novos pessoais e apresenta conflitos, mantendo a cópia e o arquivo atual intactos se não puder concluir.

Operações compartilham `filaBiblioteca.js` e reservam a aplicação dos oficiais. Um diário local `pastas-transacao.json` conserva arquivos anteriores de regras, pessoais, ajustes e estado, além dos YAML ativos do motor. Falha de aplicação provoca rollback; interrupção do processo é recuperada antes de iniciar o motor na próxima execução. Diretórios temporários do motor ficam no cache. Estado de recuperação inválido é preservado e bloqueia a inicialização do motor. Esses dados são exclusivos do userData; não foram adicionados ao Git nem testados sobre o perfil instalado.

Validação: **1.053 testes Node aprovados**, incluindo hierarquia nativa, atalhos renomeados, formulários, pastas vazias, remoções sobrepostas, atualização, reinicialização, recuperação do cache, pessoais, favoritos, conflitos, falhas e concorrência. **Seis cenários com páginas/preload/backend reais do Electron**, dados fictícios, sem iniciar Espanso nem usar clipboard: cancelar, remover lote, restaurar individual, restaurar todos com Pessoal, conflito e limpar Favoritos. Ensaio reproduzível: `electron scripts/testes-pastas/ensaio.js`; resultado e captura em `tmp/ensaio-pastas/resultado.json` e `configuracoes.png`. Instalador candidato: `dist/TextCDSP-Setup-0.9.14.exe`. A biblioteca embutida continua com 1.286 tópicos/1.586 oficiais; snapshots de conteúdo anteriores continuam válidos. Nenhum Release publicado; a pendência de imagens no Docs permanece.

## Atualização da busca — 0.9.13 candidata, 16/12/2026

Implementada a busca aproximada nas duas interfaces, com a mesma lógica local e sem novas dependências. Reconhece omissões, letras extras, substituições e trocas de posição, ignora acentos/caixa e tolera até três alterações por palavra: 4–6 letras permitem uma, 7–9 duas, 10+ três; palavras até três letras, números e códigos permanecem literais. Todos os termos precisam corresponder. Exatos precedem aproximados; entre aproximações, menos alterações e preferência por título/pasta/texto antecedem os favoritos. A interface indica Correspondência aproximada sem reescrever a consulta e usa o ID do snippet original em Copiar/Inserir. Filtro por pasta precede classificação e limite de 50. As contagens incluem as aproximações.

Testes: **1.029 Node aprovados** e **dez cenários nas interfaces/preloads reais do Electron**, com dados fictícios e sem motor/clipboard/dados pessoais. Foram verificados os exemplos Minsterio Publico e MinistUrio Publica, três alterações por palavra, recusa de quatro, prioridade dos exatos sobre favoritos aproximados, aviso visual, filtros, teclado, seleção e atualização do cache após edições/inserções/exclusões. Desempenho na biblioteca atual de 1.586 itens: sete consultas, primeira execução entre 0,56 e 47,83 ms; maior repetição em cache 4,29 ms. Medições em `tmp/busca-pastas/desempenho.json`, reproduzíveis com `node scripts/testes-busca-pastas/desempenho.js`. Ensaio visual: `electron scripts/testes-busca-pastas/ensaio.js`; resultado e capturas em `tmp/busca-pastas/`.

Instalador candidato: `dist/TextCDSP-Setup-0.9.13.exe`. A biblioteca continua com 1.286 tópicos e 1.586 oficiais; o snapshot de conteúdo abaixo continua válido. Nenhum Release publicado. A pendência anterior de imagens no Docs permanece.

## Atualização da interface — 0.9.12 candidata, 16/12/2026

Implementada a proposta do áudio: marcadores coloridos por origem e filtro por pasta/subpasta no painel rápido e na Biblioteca. Tópicos em verde, Prompts em amarelo e demais origens neutras; título destacado e caminho visível nos resultados. Filtros incluem descendentes, funcionam com ou sem texto, são aplicados antes do limite de 50 resultados e preservam os favoritos que correspondem à seleção. Permanecem ao recarregar a janela e são limpos se a pasta desaparecer. As escolhas das duas janelas são independentes e duram enquanto cada janela existir; não há configuração nova gravada em userData.

São **1.019 testes Node aprovados**, mais oito cenários nas páginas/preloads reais do Electron com dados fictícios (teclado, ação no resultado filtrado, favoritos, contagem, pasta removida e painel mínimo de 280 × 360). Ensaio: `scripts/testes-busca-pastas/ensaio.js`; capturas e resultado locais em `tmp/busca-pastas/`. Instalador: `dist/TextCDSP-Setup-0.9.12.exe`. O conteúdo da biblioteca e o snapshot da etapa anterior abaixo continuam os mesmos. A pendência de fidelidade das imagens permanece; nenhum Release foi publicado.

## Estado mais recente — estrutura do Drive, 0.9.11 candidata, 16/12/2026

**A hierarquia foi aplicada e os documentos faltantes foram importados. A fidelidade 1:1 das imagens continua pendente.** Esta seção substitui as contagens e a organização histórica abaixo.

- Fonte da estrutura: [Tópicos Fragmentados](https://drive.google.com/drive/u/1/folders/1gcfzMTMCAD6I5SYK8sXLAzG2OG9uLj1a), percorrido exclusivamente pelo navegador do ChatGPT. Inventário completo de **101 pastas** sob Tópicos (28 raízes numeradas e 73 subpastas) e **1.277 documentos**. Ignorados Arquivados, Exclusão, a pasta de excluídos de Procedimentos e arquivos soltos fora das raízes numeradas.
- O usuário autorizou expressamente **reorganizar e também importar os tópicos faltantes**. Os 1.209 tópicos anteriores mantêm texto, nome, atalho, arquivo de armazenamento e conteúdo nativo. Foram acrescentados **77 documentos inteiros**: **1.286 tópicos e 1.586 oficiais em 55 YAML**, com os 300 externos idênticos. Os totais da árvore contam os atalhos efetivos; a contagem de documentos do Drive é uma medida diferente. Quatro SUMÁRIOS já existentes no SIGTAP foram conservados como parte da biblioteca anterior, sem criar novos sumários. Não houve remoção automática de repetições existentes.
- A árvore mostra os atalhos diretamente nas pastas reais, inclusive subpastas e pastas vazias. O nível visual **Atalhos** foi removido de Tópicos. Os arquivos físicos `Atalhos.yml` continuam como armazenamento interno para preservar IDs, favoritos e vínculos nativos. `docs-nativos/indice.json` contém `pastaBiblioteca` por item e `pastasBiblioteca` para a árvore. Edições locais de conteúdo/atalho mantêm a pasta pela identidade original; o conteúdo alterado continua invalidando a colagem nativa.
- Os 77 documentos separados foram capturados por inteiro, com `tituloPosicao:null`: o transporte nativo conserva todos os dados, estilos, entidades e níveis originais. Os recortes anteriores mantêm a promoção autorizada de Título 3 para Título 2. A prévia/editoração HTML do app continua com a lista de tags permitidas e não é uma prova visual 1:1.
- Auditoria aprovada antes da aplicação: igualdade dos 1.509 snippets anteriores, dos 300 externos em bytes, dos recursos nativos anteriores e dos 77 documentos novos inteiros (comparação dos objetos nativos e do HTML original). Backup: consulte `relatorio.json`, campo `backup`. Nenhum dado pessoal do aplicativo foi alterado.
- **73 DOCX exportados e 77 capturas nativas completas**. Quatro exportações DOCX falharam com `Unable to write exported content to disk`; os quatro conteúdos nativos foram preservados, sem alterar os nomes no Drive. IDs, nomes e falhas em `relatorio.json → auditoria.semDocx`. O snapshot não apresenta um DOCX reconstruído como se fosse original.
- Testes: **1.016 JavaScript e 19 Python aprovados**. Incluem árvore sem Atalhos, totais/ancestrais, documentos inteiros com níveis originais, edição local sem perder a pasta e ordenação de pastas vazias. O teste de ordenação foi isolado dos dados reais da máquina.
- Build: **`dist/TextCDSP-Setup-0.9.11.exe`**, 203.239.159 bytes, SHA-256 `066f34a510fb4670757acd065c21852cb5c5cfdf9756f5e1f193c22ae0a39066`. Gancho do build conferiu os 55 YAML e os **169 arquivos nativos (índice + 168 guias/documentos)**. Não instalado automaticamente, não publicado como Release.

Dados versionados da etapa: **`dados-checkpoint/topicos-2026-12-14/estrutura-drive-2026-12-16/`**. São 379 arquivos, cerca de 143 MB, com manifesto SHA-256: inventário, plano de correspondência, relatório aplicado, 77 capturas JSON em gzip, 73 DOCX, oficiais ativos, todos os recursos nativos e logs de testes/build. Essa é a pasta específica para reconstruir a candidata atual. Para um clone novo, copiar `oficiais-ativos/` para `snippets-oficiais/` e `docs-nativos/` para a raiz do projeto; instalar dependências e compilar. O snapshot anterior continua preservado.

Scripts da etapa: `planejar-estrutura-drive.js` gera correspondências por pasta e título (com aliases das extrações antigas); `preparar-estrutura-drive.js` monta a biblioteca de trabalho; `aplicar-estrutura-drive.js` audita e só aplica com `--gravar`, criando backup; `salvar-estrutura-drive.js` gera o snapshot. Plano e relatório originais ficam no snapshot: **não reexecutar o planejamento/preparo sobre a biblioteca já aplicada como se ainda fosse a versão anterior**. Para reproduzir a migração, restaurar primeiro a biblioteca nativa de 15/12 e descompactar as capturas em `tmp/topicos-fragmentados-2026-12-16/`; a aplicação atual pode ser reconstruída diretamente pelo snapshot, sem repetir a coleta.

**Pendência mantida:** executar a prova física das imagens descrita no estado de 15/12 abaixo antes de afirmar fidelidade 1:1 ou publicar Release. A reorganização atual preserva o transporte existente; ela não resolve nem certifica aquela pendência. O documento vazio anteriormente sinalizado continua pendente, sem aproveitar cópia de Arquivados. A exclusão do tópico federal decidida pelo usuário foi respeitada.

## Estado anterior — 0.9.10 candidata, 15/12/2026

**A reorganização foi concluída e aplicada ao projeto; a fidelidade 1:1 ainda depende do ensaio manual das imagens.** Esta seção substitui os estados históricos abaixo. Não anunciar que as imagens passaram nem publicar Release antes dessa conferência.

- Fonte atual: 98 guias válidas de 28 documentos do Drive, capturadas exclusivamente pelo navegador do ChatGPT. Guias selecionadas conferidas por nome e ID; exportações antigas que repetiam guias foram substituídas. Sumários não viram tópicos.
- Biblioteca: **1.209 tópicos em 28 subpastas**, sendo 1.116 Títulos 2 e 93 Títulos 3, inseridos como Título 2. Com os 300 oficiais externos inalterados, são **1.509 oficiais em 55 YAML**. Foram conservados 1.101 atalhos anteriores e criados 108; 165 antigos sem correspondência atual saíram. A cópia de segurança é `snippets-oficiais-copia-nativa-1797352090151/`.
- O usuário decidiu expressamente **remover “MEDICAMENTO FEDERAL DO GRUPO 1A — inclusão da União e competência federal”** de “02. Preliminares das contestações”, seguindo apenas o Drive atual. Excluídos e arquivados permanecem fora. Sete guias sem Título 2/3 não geraram atalhos; prefácios e sumários constam no relatório.
- Os 54 grupos de texto repetido (75 ocorrências excedentes) existem na fonte atual e foram mantidos. A igualdade de texto não assegura igualdade de imagens. Lista completa no snapshot, `duplicados.md`.
- Transporte integrado: `src/shared/docsNativo.js` recorta as posições UTF-16 e os estilos originais; `src/main/docsNativos.js` vincula o conteúdo ao hash do HTML atual. O gancho fixo do Espanso também encaminha esses atalhos estáticos ao TextCDSP, que cola silenciosamente. Copiar/Inserir usam o mesmo preparo. Edição do conteúdo invalida o vínculo nativo. Fontes, tamanhos, recuos, espaçamentos, bordas, tabelas, entidades e notas permanecem no conteúdo nativo; apenas o título é promovido a nível 2. O HTML original com imagens incorporadas acompanha os tópicos que as contêm.
- Auditoria: **133.915 registros de estilo**, texto e posições conferidos contra as fontes nos 1.209 tópicos; 575 tópicos com imagens e 61 com referências a notas. Os cabeçalhos do HTML coincidiram com os nativos nas 98 guias. A leitura bruta dos DOCX coincide em 93/98; as cinco diferenças de exportação estão preservadas em `fontes-conferencia.json`, sem substituir a cópia atual do Drive por versões antigas.
- Prova no Docs: Título 2, fonte original, primeira linha de **35,45 pt**, borda de **0,5 pt** e uma nota de rodapé real confirmados por exportação DOCX. **Imagens nativas ficaram vazias na automação**, inclusive no controle copiado diretamente da fonte; HTML com os PNG incorporados produziu as três imagens. Não atribuir a causa ao navegador como fato: ainda falta distinguir a automação de um defeito no transporte real.
- Windows real: escrita, leitura binária e restauração do `Chromium Web Custom MIME Data Format` aprovadas, com igualdade dos dois formatos nativos. Testes: **1.011 JavaScript e 19 Python aprovados**; 23 verificações do editor haviam passado na etapa anterior e o código do editor não mudou desde então.
- Candidato compilado: `dist/TextCDSP-Setup-0.9.10.exe`. O build conferiu 55 YAML e 92 arquivos nativos (índice + 91 guias), iguais às fontes. **Não instalado e não publicado como Release.**

Dados para retomar e reconstruir: **`dados-checkpoint/topicos-2026-12-14/reorganizacao-nativa-2026-12-15/`**. Contém os 98 DOCX, capturas nativas/HTML em gzip, oficiais ativos, `docs-nativos/`, relatórios e evidências, com manifesto SHA-256. Para um clone novo, copiar `oficiais-ativos/` para `snippets-oficiais/` e `docs-nativos/` para a pasta homônima da raiz antes de compilar. A autorização anterior do usuário para incluir DOCX e snippets internos no Git também cobre este snapshot da mesma tarefa.

Próxima ação concreta: usar `scripts/testes-docs-nativo/colar-manualmente.js` com Electron para pôr a amostra CLÍNICA BOM PASTOR no clipboard real do Windows. No documento de teste do Docs, efetuar **Ctrl+A e Ctrl+V fisicamente**; conferir as três imagens e exportar novamente. O script guarda a cópia anterior em memória e a restaura quando `tmp/encerra-colagem-manual` for criado. Estado em `tmp/colagem-manual-estado.json`. Se houver imagens vazias, continuar a correção; se funcionarem, comparar pixels dos três PNG com os originais, registrar o aceite e só então considerar a fidelidade concluída. Não é necessário reinstalar o aplicativo para este ensaio.

## Histórico anterior — fidelidade 1:1 NÃO concluída (15/12/2026)

**Esta seção substitui a declaração de conclusão da formatação na 0.9.9 abaixo.** O usuário identificou corretamente fontes e recuos diferentes. A versão 0.9.9 não atende a inserções 1:1. Não distribuir o instalador anterior como solução desta exigência.

Foram corrigidas, no código de trabalho ainda não publicado, perdas concretas: leitura de `docDefaults/pPrDefault`, herança por atributo de recuo/espaçamento, fonte e tamanho originais, medidas fracionárias, recuo de primeira linha sem tabulação artificial e espessura original das bordas. O editor conserva esses valores ao abrir, editar e salvar. Fontes usadas nas fontes foram ampliadas para incluir Times, Georgia, Arial Unicode MS e Roboto. O fallback Times New Roman foi confirmado na cópia nativa do documento 01; não foi certificado individualmente para todos os documentos com fonte omitida no DOCX.

Passaram **1.003 testes JavaScript**, **19 testes Python**, **23 verificações no Electron**. Uma preparação dos 1.266 tópicos preservou todos os atalhos e passou na conferência do modelo/cópia. A auditoria XML conferiu 2.414 propriedades de fundo e borda dos títulos, agora incluindo a espessura original, sem divergências. **Não foi aplicada aos oficiais.** Esses testes internos não provam igualdade no Docs.

### Ensaio real no navegador do ChatGPT

Origem: [01. Esclarecimentos](https://docs.google.com/document/d/1P4SMP94GohhKBzuAslAV9Og05L_eBqXWUFhDvECre5s/edit).
Destino: [documento de teste existente](https://docs.google.com/document/d/1VIglr7nQPWWuKhAq7RitfxGV1JSAR7D1qCz7ylMXmh8/edit).

1. A colagem de HTML exato conservou Times New Roman, mas o Docs mudou o recuo de 35,45 para 35 pt e bordas de 0,5 para 0,75 pt. Também aplicou um fator de 1,2 ao `line-height` recebido. Colar dentro de um título ainda herdou estilos do destino; repetir em Texto normal isolou as perdas de importação do HTML.
2. A cópia nativa do Docs contém `application/x-vnd.google-docs-document-slice-clip+wrapped`, além de HTML/texto. Repassar os formatos nativos conservou fonte, recuos, espaçamento e bordas no trecho examinado.
3. Foi recortado **o primeiro tópico** diretamente no conteúdo nativo (`dsl_spacers`, fatias de estilos e metadados). O único estilo alterado foi `ps_hd:3` para `ps_hd:2`. No destino, a cópia retornou **h2**, Times New Roman 14 pt, primeira linha 35,45 pt, linhas superior/inferior 0,5 pt, fundo cinza e entrelinha idêntica à origem. O fallback HTML do ensaio dizia “FALLBACK NÃO FIEL”; ele não apareceu, confirmando o uso do formato nativo.
4. A exportação DOCX do ensaio confirmou **Heading2**, bordas `sz=4`, recuo `firstLine=709`, espaçamento `line=276` e `after=80`, além de Times New Roman. É uma prova do protótipo, não da expansão por atalho no aplicativo.

**Evidências:** `dados-checkpoint/topicos-2026-12-14/ensaio-fidelidade-2026-12-15/`: DOCX do ensaio, comparação com XML, testes e relatório da preparação não aplicada.

### Estado e ponto de continuação

- Biblioteca ativa e instalador permanecem na 0.9.9, sem a nova preparação de métricas. Não houve build, instalação, commit ou push desta etapa.
- Extração experimental: `tmp/topicos-drive-metricas-exatas.json`. Staging experimental: `output/reorganizacao-topicos/staging-1797342240587-fefd4f/`. O relatório corrente foi restaurado do snapshot 0.9.9 para corresponder à biblioteca ativa; o relatório experimental está salvo nas evidências.
- `scripts/ensaio-docs-nativo/recortar.js` registra o protótipo; não é importado pelo aplicativo. Só aceita recortes em parágrafos completos e recusa entidades/objetos ainda não certificados. O exemplo real foi executado no navegador. Não generalizar para tabelas, imagens, notas e campos sem testes específicos.
- `scripts/ensaio-docs-nativo/coletor.js` é uma ferramenta de ensaio para receber colagem nativa em loopback e salvar em `tmp/docs-nativo`. **A conexão do navegador do ChatGPT a 127.0.0.1:8787 expirou; nenhuma captura foi salva pelo coletor. O processo foi encerrado.** A coleta no navegador e a transferência para o workspace ainda precisam de uma ponte compatível com o navegador solicitado. Não mudar firewall, isolamento ou navegador sem autorização.
- A tentativa anterior de download com data URI foi rejeitada pela política do navegador; não contornar esse bloqueio. A exportação normal do Google Docs funcionou e foi usada para guardar a evidência documental.
- Próxima implementação: armazenar o conteúdo nativo por tópico, vinculado ao texto/HTML de origem por hash; transportá-lo também no Copiar/Inserir e no gancho de atalhos existente. O Espanso `html:` sozinho não carrega esse formato. Testar a escrita pelo ClipboardItem do Electron no Windows antes de habilitar esse transporte. Alterações locais de conteúdo devem invalidar a cópia nativa antiga, evitando inserir texto desatualizado.
- Preservar os 300 externos, todos os 1.266 atalhos, as 28 subpastas, e exclusão de Arquivados/Excluídos. Só reaplicar a biblioteca depois de provar a expansão real nativa, inclusive imagens/tabelas/notas, e comparar a fonte com a inserção no Docs. Sem essa prova, não anunciar “1:1”.

## Histórico — correção parcial da formatação na 0.9.9

**Registro histórico, superado pelo diagnóstico 1:1 acima.** A reorganização 0.9.8 abaixo conservava texto, links e nível de título, mas a afirmação de preservação visual era incompleta: o importador descartava o fundo da célula e reduzia suas bordas a uma caixa; o editor descartava estilos dos parágrafos dentro da célula.

O usuário pediu refazer seguindo a formatação original. Na **0.9.9**:

- Foram reimportados os **1.266 tópicos dos 28 documentos**, conservando **todos os 1.266 atalhos da versão 0.9.8** e os **300 oficiais externos**. A biblioteca continua com 1.566 snippets em 55 YAML.
- O importador conserva o fundo da célula e cada lado da borda, respeitando linhas existentes e ausentes, sem transformar duas linhas em uma caixa. Títulos sem destaque na fonte não recebem um destaque inventado.
- O HTML permitido de `td`/`th` foi ampliado, por solicitação expressa de preservar a formatação original, para fundo e bordas por lado. As linhas continuam normalizadas como borda fina, conforme a regra do app; células mescladas, dimensões exatas e imagens continuam sujeitos às limitações já documentadas.
- O modelo e o editor conservam fundo, bordas, alinhamento e recuo de cada parágrafo dentro da célula. O CSS deixou de impor negrito/tamanho extra a títulos e de desenhar linhas tracejadas em células sem borda original.
- A conferência dos 1.266 tópicos compara texto visível, links e **aparência do título**: estilo do parágrafo, estilo da célula e formatação de cada trecho, antes/depois do editor e da montagem de cópia.
- Uma auditoria independente lê os XML dos DOCX originais e conferiu **2.414 propriedades** sem divergências na extração: 486 fundos de parágrafo, 302 fundos de célula e as bordas existentes. Há testes negativos que detectam o defeito anterior mesmo com texto e `<h2>` intactos.
- Passaram **998 testes JavaScript**, **18 testes Python** e **19 verificações do editor Electron**, incluindo estilos computados no DOM, editar, desfazer, preservação dos destaques e ausência de linhas laterais inventadas. Esta etapa não repetiu a colagem no Google Docs: usa a evidência anterior de transporte semântico de `<h2>` registrada em P25 e as novas conferências locais de estilos.
- O build gerou **`dist/TextCDSP-Setup-0.9.9.exe`**, conferindo que os 55 YAML do pacote são iguais aos ativos. Não foi instalado nem publicado como Release.

**Pasta mais recente para retomar/restaurar:** `dados-checkpoint/topicos-2026-12-14/resultado-formatacao-original-2026-12-15/`.

Ela contém os oficiais corrigidos, a extração final, os relatórios, `auditoria-formato-xml.json`, as evidências dos testes, `build.json` e um manifesto SHA-256. As pastas de resultado 0.9.8 e a cópia histórica inicial foram preservadas como backups; não usá-las como a biblioteca mais recente.

O relatório corrente em `output/reorganizacao-topicos/relatorio.json` informa o caminho do backup local anterior à correção; `backupVersionado` aponta para a biblioteca 0.9.8 preservada. Para conferir a cópia mais recente:

```powershell
node scripts/conferir-reorganizacao-topicos.js dados-checkpoint/topicos-2026-12-14/resultado-formatacao-original-2026-12-15/oficiais-ativos dados-checkpoint/topicos-2026-12-14/resultado-formatacao-original-2026-12-15/relatorio.json
```

As pendências de imagens, texto sem título e revisão de duplicidades permanecem registradas, sem remoção automática.

## Reorganização concluída em 15/12/2026

**Esta seção atualiza o estado da tarefa. As seções abaixo que dizem “pendente”, “ainda não aplicada” ou “próximos passos” descrevem o checkpoint histórico de 14/12.**

- A biblioteca ativa em `snippets-oficiais/` foi reorganizada: **28 subpastas reais em Tópicos**, uma por documento, cada qual com `Atalhos.yml` reunindo as guias desse documento.
- **1.266 atalhos**: 1.158 originados de Título 2 e 108 de Título 3. Todos têm um título semântico `<h2>` e o conteúdo da seção correspondente, incluindo notas referenciadas. Linhas vazias com estilo de título permanecem parágrafos vazios, sem criar títulos falsos.
- Os **300 oficiais fora de Tópicos foram preservados integralmente**, conferidos contra o backup. Total ativo: **1.566 snippets em 55 YAML**. Excluídos e arquivados continuam fora da biblioteca ativa.
- **510 atalhos anteriores** foram conservados por correspondência única de texto. Para tópicos novos ou sem correspondência inequívoca, os atalhos foram gerados de modo determinístico pela origem e pelo título. Os pessoais e ajustes locais não foram alterados.
- **70 grupos de texto repetido**, com 225 ocorrências excedentes, foram identificados e **mantidos para revisão**. Não houve deduplicação automática, especialmente por existirem imagens distintas em textos coincidentes.
- **581 tópicos contêm imagem/objeto na fonte.** Essas imagens continuam não incorporadas; consultar os DOCX para o conteúdo visual. A importação preserva o texto, mas não é uma reprodução visual integral.
- **78 guias têm algum texto fora das seções marcadas**, incluindo prefácios, sumários e orientações. **Seis guias não têm Título 2 nem 3** (uma delas está vazia). O material não virou atalho sem título: está preservado nos DOCX e em `sem-topico.md`, com origem e posição dos parágrafos.
- Verificações concluídas: **995 testes JavaScript, 15 Python e 11 verificações do editor Electron passaram**. Todos os **1.266 tópicos** passaram pelo modelo do editor e pela montagem de cópia, mantendo texto visível, endereços dos links e Título 2. O ensaio do editor foi executado com `--sem-captura` porque a captura gráfica falhou neste ambiente; as 11 asserções do editor passaram. O teste anterior no Docs documentado em P25 continua sendo a verificação do transporte de `<h2>`.
- **Instalador 0.9.8 gerado:** `dist/TextCDSP-Setup-0.9.8.exe`. O build conferiu os 55 YAML empacotados contra a fonte. Não foi instalado no computador nem publicado como Release.
- O backup local completo anterior à troca está em `snippets-oficiais-copia-reorganizacao-1797338310027-dc86c1/biblioteca/`. Ele corresponde à cópia histórica versionada em `dados-checkpoint/topicos-2026-12-14/oficiais-ativos/`.

### Resultado organizado para retomar em outra máquina

**`dados-checkpoint/topicos-2026-12-14/resultado-reorganizacao-2026-12-15/`** contém:

- `oficiais-ativos/`: os **55 YAML da biblioteca reorganizada**. Esta é a cópia mais recente para restaurar num clone novo, em lugar da cópia histórica de 120 YAML.
- `extracao-final.json`: a extração das 98 guias, agora incluindo Títulos 2 e 3.
- `relatorio.json` e `relatorio.md`: contagem por documento, índice de atalhos, origem, avisos, duplicidades, hashes e referências ao backup.
- `sem-topico.md`: trechos que não têm a marcação solicitada, sem descartá-los silenciosamente.
- `verificacao-editor.json`, `testes-javascript.txt` e `build.json`: resultados e identificação do instalador.
- `manifesto-sha256.json`: integridade dos arquivos de dados desta pasta.

Os DOCX originais permanecem em `dados-checkpoint/topicos-2026-12-14/docx-drive/`; não foi necessário coletá-los novamente. Os relatórios locais também estão em `output/reorganizacao-topicos/`.

Scripts finais:

```powershell
python scripts/separar-topicos-drive.py dados-checkpoint/topicos-2026-12-14/docx-drive tmp/topicos-drive-final.json
node scripts/reorganizar-topicos.js tmp/topicos-drive-final.json
# --gravar somente se for necessário aplicar uma nova preparação: a atual já foi aplicada.
node scripts/conferir-reorganizacao-topicos.js
```

Em outro clone, restaurar `resultado-reorganizacao-2026-12-15/oficiais-ativos/` para `snippets-oficiais/` somente se o destino estiver ausente; se existir, comparar antes. Para conferir a cópia versionada sem restaurá-la:

```powershell
node scripts/conferir-reorganizacao-topicos.js dados-checkpoint/topicos-2026-12-14/resultado-reorganizacao-2026-12-15/oficiais-ativos dados-checkpoint/topicos-2026-12-14/resultado-reorganizacao-2026-12-15/relatorio.json
```

Não repetir a reorganização como se ainda estivesse pendente. O que resta para eventual trabalho futuro é a revisão das duplicidades, do material sem títulos e de uma solução para imagens, sem alterar a regra já aplicada nesta tarefa.

## Cópia versionada para retomada após clone

**Pasta específica: `dados-checkpoint/topicos-2026-12-14/`.**

Após criar este checkpoint, o usuário pediu commit e push e confirmou expressamente: **“Sim, incluir os DOCX e snippets internos no Git e no push”**. Portanto, as orientações anteriores deste documento sobre manter esses materiais somente fora do Git foram substituídas, para esta cópia específica, por essa autorização. Não incluir outros materiais internos ou arquivos sem relação com a tarefa.

Conteúdo da pasta:

- `docx-drive/`: as **98 exportações DOCX completas da coleta permitida**, copiadas de `tmp/topicos-drive-guias/`.
- `oficiais-ativos/`: cópia dos **120 YAML oficiais atuais**, com **1.576 snippets**, dos quais **1.276 em Tópicos**. É a biblioteca anterior à nova organização, sem os grupos excluídos e arquivados removidos.
- `extracoes/topicos-drive-separados.json`: separação preliminar da nova fonte, ainda sem inclusão geral dos Títulos 3.
- `extracoes/topicos-com-titulos.json`: extração da fonte fragmentada antiga, usada pelos scripts de atualização/auditoria anteriores. Contém material histórico de grupos que já saíram da biblioteca ativa; não reimportá-los.
- `relatorios/`: auditoria de duplicados, importação anterior, remoções e resultados anteriores de Título 2.
- `manifesto-sha256.json`: tamanho e SHA-256 dos **232 arquivos de dados copiados**, para conferir integridade. O manifesto não inclui a si próprio nem o README.
- `README.md`: descrição curta e instruções de uso das cópias.

Os originais em `tmp/`, `output/` e `snippets-oficiais/` foram mantidos na máquina. O commit utiliza a pasta acima para transportar os dados de forma organizada; **`snippets-oficiais/` continua ignorada pelo Git e continua sendo a fonte do instalador**. A cópia em `oficiais-ativos/` não será usada automaticamente pelo build.

Em outra máquina, pode executar o separador diretamente assim, após adaptar a regra dos Títulos 3:

```powershell
python scripts/separar-topicos-drive.py dados-checkpoint/topicos-2026-12-14/docx-drive tmp/topicos-drive-separados.json
```

Criar `tmp/` se não existir. Antes de rodar o app, o build ou testes que dependam da biblioteca real, restaurar a cópia `oficiais-ativos/` para `snippets-oficiais/`, **somente se o destino estiver ausente**. Se já houver uma biblioteca nesse destino, comparar e preservar as alterações locais antes de qualquer restauração.

Verificações repetidas para preparar este commit: **991 testes JavaScript passaram**, **13 testes Python passaram** e a biblioteca ativa foi validada com **zero erros**. A implementação de incluir todos os Títulos 3 continua pendente. O push solicitado é para `origin/testes_topicos`, em `https://github.com/akauanmb/TextCDSP`.

## Objetivo e decisões confirmadas

- Repositório: `C:\Users\akauanbarros\Desktop\textCDSP`.
- Branch atual: **`testes_topicos`** (esse é o nome real, embora o pedido inicial dissesse `teste_topicos`).
- Fonte nova: <https://drive.google.com/drive/u/2/folders/1Zg02EpSWI4gCEswIulu74qBQ4E0YJUPL>, pasta **2. Teses e Tópicos**.
- Cada documento principal deve virar uma subpasta/categoria em **Tópicos** nos snippets oficiais.
- Dentro de cada documento, cada título inicia um atalho com o título e o texto correspondente, até o próximo limite de tópico.
- **Decisão expressa mais recente:** incluir **Títulos 2 e 3** como atalhos; ambos devem continuar com marcação semântica de **Título 2** ao inserir no Google Docs. O usuário confirmou isso em resposta à pergunta sobre os 29 Títulos 3 em “Preliminares das contestações”.
- Incluir o conteúdo de todas as guias internas dos documentos, reunido sob o respectivo documento.
- Manter fora da biblioteca os grupos de excluídos e arquivados, já removidos anteriormente por pedido expresso. Na nova coleta, a guia `EXCLUIDOS - VERIFICAR ANTES DE APAGAR`, de Procedimentos, foi deliberadamente pulada.
- O documento vazio “01 - INTERNANDO — LITISCONSORTE PASSIVO NECESSÁRIO”, da fonte antiga, deve permanecer pendente; não recuperar a versão arquivada.
- **Navegação exclusivamente pelo navegador do ChatGPT.** O usuário corrigiu expressamente a tentativa inicial de usar o Chrome do computador. Não voltar a automatizar o Chrome nativo.
- O pedido atual foi salvar este checkpoint. A nova importação ainda precisa ser concluída; não considerar o trabalho finalizado.

## Estado da biblioteca: ainda não substituída

Conferência feita ao salvar este arquivo:

| Medida | Valor |
|---|---:|
| YAML oficiais ativos | 120 |
| Snippets oficiais totais | 1.576 |
| Snippets atuais em Tópicos | 1.276 |
| Snippets anteriores fora de Tópicos | 300 |
| Erros do validador | 0 |

**Nenhum YAML oficial foi alterado pela nova coleta ou pelo separador criado nesta etapa.** A importação fragmentada antiga continua ativa. Preservar os 300 oficiais fora de Tópicos ao aplicar a nova organização.

Versão atual do projeto: **0.9.7**. Instalador anterior: `dist/TextCDSP-Setup-0.9.7.exe`. Não foi criado instalador da nova organização nem publicado Release. Este checkpoint e o trabalho existente estão sendo salvos em commit e push por solicitação posterior do usuário; consultar o histórico da branch para identificar o commit.

Há muitas alterações não commitadas de etapas anteriores e outros arquivos do usuário. Não limpar o diretório nem descartar alterações. Ver `git status --short` antes de continuar.

## Coleta concluída e arquivos duráveis

A fonte tem **28 documentos principais**, além da pasta antiga `Tópicos Fragmentados`. Essa pasta antiga não faz parte da nova coleta.

Foram exportadas **98 guias permitidas**, em DOCX, usando `tab.content.exportGsuite('docx')` pelo navegador do ChatGPT. A exportação desse método respeita a guia selecionada; exportar somente a primeira guia de cada documento perde grande parte da fonte.

As 98 exportações já foram copiadas para dentro do workspace e não dependem de arquivos temporários do navegador:

- **`tmp/topicos-drive-guias/`**: fonte completa desta etapa, 98 DOCX, 83.024.325 bytes somados. Os nomes terminam em UUID da exportação. Para agrupar por documento, remover `-[0-9a-f-]{36}` ao final do nome, antes de `.docx`.
- `tmp/topicos-drive/`: 28 DOCX da primeira guia de cada documento, com nomes simplificados. É uma coleta **parcial**, útil para inspeção, mas não deve ser a fonte da importação final.
- **`tmp/topicos-drive-separados.json`**: extração preliminar das 98 guias. Foi gerada **antes** da decisão de incluir todos os Títulos 3. Está incompleta quanto à separação e deve ser regenerada após adaptar o separador.

Não apagar essas fontes. Os DOCX e textos internos foram autorizados no Git **na pasta específica descrita acima**. Os demais arquivos de `tmp/` e `output/` continuam fora deste commit quando não fazem parte da tarefa.

O primeiro nome foi exportado pelo navegador com `_` em lugar de `:`: `01. Esclarecimentos_ tempestividade e segredo de justiça`. Pode normalizar o nome da categoria na apresentação.

### Guias encontradas

- Documentos 01 a 18: uma guia cada.
- 19. Medicamentos: **14 guias**.
- 20. Terapias: **12 guias**.
- 21. Home Care: **4 guias**.
- 21.1. Valores Home Care 2025: uma guia.
- 22. Internação Psiquiátrica: **5 guias**.
- 23. TFD: **2 guias**.
- 24. Fora do SUS: **9 guias**.
- 25. Procedimentos: **26 guias**, sendo **25 exportadas**; excluídos foi pulada.
- 25.1. Valores SIGTAP 2026: **7 guias** (`Sumário`, `Tópico Padrão`, `A - C`, `D - H`, `I - S`, `T - Z`, `Pedidos`).
- 26. Juizados das Comarcas: uma guia (`MAM`).

A navegação mostrou as guias “Tópicos Novos - Não validados”, “Conclusões” e modelos de peças em Procedimentos. Elas foram coletadas; aplicar a regra de títulos, sem inventar um atalho para documentos ou trechos sem título. Sinalizar material sem título no relatório, para não perder conteúdo silenciosamente.

## Implementação iniciada nesta etapa

### `scripts/importar-topicos.py`

Importador anterior, em Python e biblioteca padrão. Converte DOCX em HTML permitido pelo TextCDSP, incluindo tabelas, links, notas e formatação; registra perdas. Antes recortava o documento pelo nome de um fragmento.

Nesta etapa a função foi ampliada de forma compatível:

```python
extract(data, name, body_override=None, promote_styles=None, recortar=True)
```

- `body_override`: permite converter apenas os elementos XML de uma seção.
- `promote_styles`: estilos que devem sair como `h2`.
- `recortar=False`: desativa a heurística antiga de recorte por nome de arquivo.

Não reutilizar a heurística de correspondência com o nome do fragmento na fonte nova.

### `scripts/separar-topicos-drive.py` — novo, ainda preliminar

Uso:

```powershell
python scripts/separar-topicos-drive.py tmp/topicos-drive-guias tmp/topicos-drive-separados.json
```

O que já faz:

- Lê DOCX sem alterar a fonte.
- Reconhece Título 2 e herança de estilo.
- Reconhece uma variante legada `Heading3` com fundo cinza e bordas de título.
- Faz a separação também dentro de uma mesma célula de tabela, clonando e podando a estrutura XML.
- Título 1 encerra a seção anterior, sem entrar no seu texto.
- Omite sumário automático do Word como fonte de atalhos.
- Registra em `semTopico` os parágrafos com texto fora das seções reconhecidas.
- Mantém título, posições dos parágrafos, avisos, HTML, texto de origem e hash SHA-256 do DOCX.
- Agrupa o resultado por nome do documento removendo o UUID da exportação.

**Próxima alteração obrigatória:** incluir **todos os Títulos 3**, conforme decisão posterior do usuário, e converter esses títulos para `h2`. O código atual só inclui uma variante legada específica, portanto ainda deixa tópicos completos de fora. Atualizar também docstring e testes. Considerar a detecção por nível efetivo de estilo, sem perder fontes, cores e bordas originais.

A extração preliminar contou **1.213 ocorrências de títulos**. Esse **não é o número final de atalhos**: faltam Títulos 3, conferência de duplicidades e análise de material sem título. Exemplo claro: Preliminares das contestações saiu com apenas 4 títulos, embora tenha mais 29 marcados como Heading3.

### `test/separar_topicos_drive_test.py` — novo

Cinco testes com amostras sintéticas, sem textos internos:

1. Título 1 encerra tópico e o prefácio não vaza para o anterior.
2. Dois títulos na mesma célula geram seções distintas preservando a tabela.
3. Variante legada é promovida; o teste atual ainda pressupõe que Heading3 comum não inicia seção — **alterar conforme autorização mais recente**.
4. Documento sem título fica pendente.
5. Sumário automático não duplica atalhos.

Última execução:

```powershell
python -m unittest discover -s test -p '*_test.py'
```

**13 testes passaram** (8 anteriores + 5 novos). Essa execução ocorreu antes de implementar a inclusão geral dos Títulos 3.

## Próximos passos

1. Ler `CLAUDE.md` inteiro e preservar as mudanças existentes. Não há AGENTS.md encontrado pela busca anterior.
2. Adaptar separador e testes para incluir Títulos 2 e 3, promovendo ambos para `h2`; regenerar JSON a partir das **98** exportações.
3. Conferir cobertura: todos os títulos reconhecidos devem ter uma seção; revisar `semTopico`, documentos sem títulos, títulos vazios e limites junto a grupos/Títulos 1. Não incorporar sumário, cabeçalho ou título de grupo ao final do tópico anterior.
4. Analisar duplicidades do novo conjunto, inclusive repetição entre guias gerais e guias temáticas em Procedimentos. Não apagar versões diferentes nem considerar conteúdo com imagens distintas como duplicado só porque o texto coincide. A decisão de remover automaticamente duplicatas exatas ainda não foi implementada. O usuário pediu originalmente para verificar e mostrar duplicados; não há autorização genérica para eliminar qualquer semelhança de conteúdo.
5. Preparar um novo materializador YAML para a estrutura por documento. O materializador antigo, `scripts/importar-topicos.js`, **não serve diretamente**: ele pressupõe um fragmento por arquivo e apenas acrescenta arquivos, recusando substituição. Definir a representação de subpastas respeitando os três níveis permitidos na aplicação. Uma pasta real por documento com YAML dentro atende literalmente ao pedido; conferir como isso aparece na árvore para evitar níveis redundantes.
6. Preservar todo texto na limpeza (`htmlParaTexto` antes/depois normalizado). Registrar notas, imagens e ajustes de formatação por seção no relatório. Gerar índice de título → atalho → documento de origem.
7. Validar a biblioteca completa preparada, incluindo os 300 snippets fora de Tópicos, antes de gravar.
8. Fazer backup da biblioteca atual fora de `snippets-oficiais/`, conferir caminhos absolutos dentro do workspace e substituir apenas o conjunto Tópicos. Não alterar os documentos do Drive, os pessoais ou os ajustes locais dos oficiais.
9. Comparar os 300 oficiais externos antes/depois e validar novamente. Mostrar contagem final de tópicos, duplicidades e pendências.
10. Registrar a mudança em `docs/MARCOS.md`, seção “Correções e mudanças fora dos marcos”, como a publicar. Rodar testes adequados e `npm test`. Os 991 testes JS haviam passado na etapa anterior; **não foram reexecutados após esta nova alteração no importador**.
11. Só depois de a importação estar correta, gerar o instalador atualizado, se for mantido o objetivo anterior de entregar executável. Não publicar nem fazer push. Não confundir o instalador 0.9.7 anterior com esta importação nova.

## Limitações importantes de conteúdo e contagem

O HTML permitido no TextCDSP **não suporta imagens**. O importador atual registra `imagem ou objeto não suportado`; ele não deve ser apresentado como uma cópia visual integral dos DOCX.

Na auditoria anterior, **78 dos 80 tópicos de comarcas** tinham textos coincidentes em apenas três grupos, mas as imagens dos originais eram diferentes e continham dados essenciais. Por isso, não deduplicar esses tópicos pelo texto. Essa mesma preocupação vale para tabelas ou valores que estejam em imagens na nova fonte. Falta decidir e implementar o tratamento das seções que dependem de imagens; no mínimo, destacá-las como pendência no relatório e informar a limitação ao usuário. Não transformar a ausência de imagem em “duplicata comprovada”.

Auditoria antiga, apenas de referência:

- `output/auditoria-duplicados/relatorio.html`
- `output/auditoria-duplicados/relatorio.txt`
- `output/auditoria-duplicados/auditoria.json`
- `scripts/auditar-duplicados.js`
- `scripts/gerar-relatorio-duplicados.js`
- `tmp/auditar-imagens-topicos.py`

Na biblioteca antiga: 64 grupos de texto visível repetido em Tópicos, 150 ocorrências excedentes e 1.126 textos distintos; isso não equivale a 150 duplicatas removíveis, por causa de imagens e diferenças de formatação. Os 1.276 exibidos eram a contagem real de registros, não textos únicos.

## Ferramentas e cuidados para retomar

- Usar `functions.exec` / `exec_command` para scripts e arquivos locais; `rg` para buscas.
- Usar o navegador **in-app** do ChatGPT para Drive/Docs. Na sessão atual ele era browser ID `2`; revalidar o inventário na próxima sessão, não presumir que IDs das abas sobrevivam.
- APIs úteis do navegador: `tab.playwright.domSnapshot()`, locators baseados no DOM observado, `tab.content.exportGsuite('docx')`. Não acessar APIs ocultas, cookies ou estado interno.
- Se continuar o uso do CUA após compactação, chamar `cua.rewriteDocumentation()`; em nova sessão, cumprir a inicialização documentada. Emitir a marca de conclusão da atividade do navegador antes de alternar para ferramentas não CUA.
- O download em lote do Drive ficou em compactação e a espera estourou o limite; foi substituído por exportações individuais bem-sucedidas. Não repetir essa coleta: **os 98 DOCX já estão no workspace**.
- As pastas temporárias do navegador mudam quando a sessão da ferramenta reinicia. Não depender delas; usar as cópias em `tmp/topicos-drive-guias/`.
- Foi sugerido o plugin Google Drive, mas ele **não foi instalado/conectado**. A coleta foi concluída sem ele, pelo navegador solicitado.
- Não iniciar outro Espanso ou instalar executável para realizar a transformação dos arquivos. Não alterar o app instalado sem necessidade.
- Antes de remoção ou movimentação recursiva no Windows, conferir o caminho absoluto e usar `-LiteralPath`. Pastas com colchetes exigem esse cuidado. Backup fica fora da biblioteca ativa.

## Mensagem pronta para iniciar a próxima sessão

> Continue a tarefa descrita em `docs/CHECKPOINT-TOPICOS-DRIVE-2026-12-14.md`. Os 98 DOCX já estão em `tmp/topicos-drive-guias/`. Inclua Títulos 2 e 3 como atalhos, mantendo Título 2 na inserção no Docs, com uma subpasta por documento sob Tópicos. A nova importação ainda não foi aplicada: preserve os 300 oficiais fora de Tópicos, mantenha excluídos/arquivados fora e confira duplicidades e conteúdo em imagens. Se precisar navegar, use exclusivamente o navegador do ChatGPT.
