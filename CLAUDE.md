# TextCDSP: regras do projeto

Expansor de texto para Windows usado pela CDSP. Os marcos e o histórico de versões e mudanças estão em `docs/MARCOS.md` (antes `docs/PLANO.md`).
Leia este arquivo inteiro antes de qualquer tarefa. Se a tarefa contradisser algo aqui, pare e pergunte.

## Arquitetura (não mude sem pedido explícito)

- **Motor de expansão:** Espanso *portable*, oficial e sem modificações (licença GPL-3).
  - Versão fixada em `espanso.lock.json`.
  - Baixado por `scripts/baixar-espanso.js` para `vendor/espanso/`. Essa pasta não vai para o git.
  - Fatos verificados sobre o Espanso (comandos, pastas, chaves de configuração) ficam em `docs/ESPANSO-NOTAS.md`.
  - Use só o que estiver lá. Não invente comandos nem chaves do Espanso.
- **Aplicativo:** Electron + Node.js (JavaScript, CommonJS, sem TypeScript, sem framework de interface).
  - Ícone na bandeja do Windows.
  - Controla o motor, aplica os snippets oficiais e abre as janelas.
- **Instalador:** electron-builder, alvo NSIS, por usuário e sem administrador.
- **Snippets:** arquivos YAML no formato do Espanso.
  - Os snippets oficiais vêm **embutidos no programa**: a pasta `snippets-oficiais/` (um arquivo YAML por pasta antiga do Text Blaze, gerada por `scripts/converter-textblaze.js`) vai no instalador e é aplicada pela **aplicação dos oficiais** (`src/main/aplicacaoOficiais.js`; antes chamada "sincronização"). Essa pasta **fica fora do git** (tem nomes da equipe e textos internos).
  - A pasta-fonte compartilhada (com subpastas de até 3 níveis; pastas e arquivos iniciados por `_` e pastas iniciadas por `.` são ignorados) está **desativada na interface**: o código continua, comentado e marcado com `[PASTA-COMPARTILHADA-DESATIVADA]`, para o caso de a escolha ser revogada. Se um dia ela for configurada, tem precedência sobre a embutida.
  - Atalhos começam por um destes caracteres: `/ ; ! # = + - \` (lista única `PREFIXOS_TRIGGER`, em `src/shared/validador.js`).
  - Textos formatados usam `html:` e **só com o que `src/shared/formatacao.js` permite**: as tags `p h2 br b i u s sup span ol ul li a table tr td th` (`sup`, o sobrescrito: aprovado em 14/12/2026, docs/ESPANSO-NOTAS.md, P24; o `vertical-align:super` colado vira `sup`); o atributo `style`, só no `span`, no `p`, no `td` e no `th`; na tabela (Marco 25), sem célula mesclada, até 30 linhas × 10 colunas, sem tabela dentro de tabela, e no `td`/`th` só a borda `1px solid #rrggbb` (a limpeza grava sempre `table > tr > td/th`); a tabulação do recuo é gravada como `&#9;`; no `a` (Marco 24), só o `href`, com endereço completo `http://` ou `https://` e sem variável (`normalizarEndereco`); na janela o link nunca navega (é um `span`); no `span`, os estilos `color` e `background-color` (`#rrggbb`), `font-family` (Arial, Times New Roman, Calibri, Verdana, Courier New) e `font-size` (10, 11, 12, 14, 16 e 18 pt); no `p`, `text-align` (`left`, `center`, `right`, `justify`) e `margin-left` (o recuo do parágrafo inteiro, botões Aumentar e Diminuir recuo; aprovado em 09/12/2026), só em múltiplos de 36 pt até 288 pt, 8 níveis (`normalizarRecuo`, docs/ESPANSO-NOTAS.md, P22), `background-color` (o fundo do parágrafo inteiro, `#rrggbb`) e `border-top`, `border-right`, `border-bottom` e `border-left` (as linhas do parágrafo, sempre `1px solid #rrggbb`; botões Fundo e Bordas; aprovado em 14/12/2026, docs/ESPANSO-NOTAS.md, P23). O validador recusa o resto (regra `html-nao-permitido`), inclusive no valor das opções (`choice`) de um `html:`, que entra sem escape. Linha em branco é `<p>&nbsp;</p>` (docs/ESPANSO-NOTAS.md, P14). A janela nunca usa `innerHTML` com texto de snippet: monta os elementos um a um e aplica os estilos por `elemento.style`.
  - **Título 2 (14/12/2026, P25):** a tag `h2` mantém o nível semântico de Título 2 no Google Docs. Aceita os mesmos estilos de parágrafo do `p`; os estilos de texto ficam em `span` interno. A importação reconhece Heading2 e estilos derivados; o editor preserva a marcação, inclusive em parágrafos de células, e oferece Texto normal / Título 2. Os outros níveis de título continuam fora da lista.
  - **Reorganização do Drive (15/12/2026):** `separar-topicos-drive.py` separa os Títulos 2 **e 3**, incluindo estilos derivados, e converte ambos para `h2`, por autorização do usuário. Título 1 encerra o tópico anterior; trechos sem título compatível são registrados para revisão. `reorganizar-topicos.js` reúne as guias numa subpasta por documento em Tópicos; só troca a biblioteca com `--gravar`, após validar e criar backup. Não elimina duplicidades automaticamente nem habilita `h3` no HTML do app.
  - **Formatação original dos títulos (15/12/2026, 0.9.9, solicitação expressa):** `td`/`th` também aceitam `background-color:#rrggbb` e `border-top`/`-right`/`-bottom`/`-left`, sempre `1px solid #rrggbb`. Essa ampliação substitui a limitação anterior de apenas `border` para células. A importação conserva o fundo e cada lado da célula, sem transformar linhas superior/inferior numa caixa. O editor conserva também alinhamento, recuo, fundo e bordas dos parágrafos dentro da célula. A conferência exige igualdade da aparência do título (célula, parágrafo e trechos), além do texto; `auditar-formato-docx.py` compara fundos e linhas diretamente com os XML originais.
  - Os pessoais ficam em `pessoal.yml`. Só o próprio usuário altera esse arquivo, à mão ou pela seção Biblioteca da janela principal (texto simples ou formatado, com a lista de `src/shared/formatacao.js`: sem formatação o atalho é gravado como `replace:`, com formatação como `html:`). A aplicação dos oficiais e as atualizações do app nunca o sobrescrevem.
  - **Ajustes locais nos oficiais (Marco 17):** qualquer pessoa edita e remove snippets oficiais pela Biblioteca, **só no próprio computador**. Os ajustes ficam em `ajustes-oficiais.json` (userData) e **nunca vão para o GitHub, para a pasta compartilhada nem para outras pessoas; a aplicação dos oficiais e as atualizações nunca os apagam**. O oficial continua puro (`snippets-oficiais/`, o instalador e `cache\ultima-valida\`): a aplicação dos oficiais valida o oficial puro e **depois** aplica os ajustes (`src/shared/oficiais.js`) só no que vai para `match\oficial\`. Um ajuste que não cabe (o oficial mudou, o atalho sumiu, o conjunto ficaria inválido) é ignorado e guardado; ele nunca bloqueia uma atualização oficial. Não existe "modo administrador".

## Fidelidade 1:1 solicitada em 15/12/2026 — pendente

**Estrutura atual (16/12/2026, candidata 0.9.11):** o Drive fragmentado `1gcfzMTMCAD6I5SYK8sXLAzG2OG9uLj1a` passou a definir as 101 pastas/subpastas de Tópicos. A interface omite o agrupamento artificial Atalhos, mantendo os nomes dos YAML e os atalhos anteriores para conservar vínculos e favoritos. O índice nativo registra `pastaBiblioteca` por item e `pastasBiblioteca` para incluir pastas vazias. Foram preservados os 1.209 tópicos e adicionados 77 arquivos inteiros ausentes: **1.286 tópicos, 1.586 oficiais**. Arquivados/Exclusão e arquivos soltos fora das pastas numeradas são ignorados. Documentos inteiros usam `tituloPosicao:null`, sem mudar os níveis originais; recortes anteriores continuam como Título 2. Snapshot autorizado: `dados-checkpoint/topicos-2026-12-14/estrutura-drive-2026-12-16/`. Ver o estado inicial do checkpoint antes de retomar. A pendência de imagens abaixo permanece; não publicar Release.

A 0.9.9 não satisfaz 1:1. A candidata 0.9.10 integra recortes nativos do Docs, amplia fontes, tamanhos e métricas sem arredondamento e conserva espessuras de bordas, conforme solicitação expressa do usuário. Isso substitui as restrições destrutivas anteriores para conteúdo importado; os botões continuam oferecendo opções de edição. Foram aplicados 1.209 tópicos atuais em 28 subpastas, com os 300 externos inalterados. `docs-nativos/` é um recurso local do build, ignorado pelo Git e transportado no snapshot específico autorizado. O gancho fixo do Marco 26 também encaminha atalhos nativos estáticos ao TextCDSP para colagem silenciosa, sem comandos vindos do conteúdo dos snippets. Copiar/Inserir usam o mesmo preparo e a edição do HTML invalida o vínculo nativo. A prova no Docs confirmou fontes, medidas, bordas e notas; imagens ficaram vazias na automação, inclusive no controle direto. **A fidelidade 1:1 ainda depende da colagem física das imagens: não publicar Release nem afirmar conclusão antes dela.** Estado, candidato compilado, evidências e roteiro em `docs/CHECKPOINT-TOPICOS-DRIVE-2026-12-14.md`, seção inicial. Preservar a exigência de usar exclusivamente o navegador do ChatGPT para acesso ao Drive/Docs.

## Estrutura de pastas

**Meu uso (17/12/2026, candidata 0.9.21):** seção própria no menu lateral, com Recentes (50 identidades distintas) e Mais utilizados (cópias+inserções; desempate pelo último uso), pesquisa local e ações Copiar/Inserir/Abrir na Biblioteca. Identidade usa arquivo/trigger original como favoritos, sem guardar conteúdo ou respostas. `meu-uso.json`/`.bak` no userData, leitura validada e gravação atômica em fila; corrupção não é sobrescrita e falha no histórico não invalida uma colagem já concluída. Registro após sucesso de clipboard/inseridor, incluindo painel, formulários e gancho nativo; não conta copiar atalho, abrir/pesquisar/favoritar, falhas ou cancelamentos. Expansões do Espanso sem participação do TextCDSP não são observáveis e ficam fora. Inserir na Biblioteca agora aguarda resultado real. Renomear pessoal transfere histórico, excluir individualmente remove sua referência (inclusive operações em andamento); remover pastas apenas oculta, mantendo recuperação. Configurações oferece Limpar recentes e Zerar contagens independentes. Abrir na Biblioteca preserva/restaura filtros anteriores e protege rascunhos de edição. Aviso de peça passa a Classificação sugerida, contextual com informação opcional. IPC `uso:listar`, `uso:resumo`, `uso:limpar` só da janela principal; `uso:mudou` atualiza a seção. Ensaios em `scripts/testes-meu-uso/ensaio.js`, sem motor/clipboard reais.

**Tela temporária de filtros (17/12/2026, candidata 0.9.20):** painel rápido concentra tipo, peça, pasta/subpasta e guia no diálogo nativo `tela-filtros`, com corpo rolável e Aplicar/Limpar/Cancelar fixos. Lista exibe somente botão Filtros, contador de condições aplicadas e Limpar contextual; consulta não entra no contador. Condições em edição são rascunho isolado. Cancelar/Esc descarta o rascunho e devolve foco ao botão; Ctrl+Enter aplica. Limpar (na tela ou na lista) remove condições e preserva consulta. Sem consulta nem condições aplicadas, resultados permanecem vazios. Estado é local à janela, preservado nas reaberturas do painel; não herda filtros da Biblioteca. Recarga reconcilia aplicados e rascunho pelo acervo completo, removendo apenas opções indisponíveis. Pastas favoritas continuam destacadas no seletor; seus acessos diretos atualizam a pasta aplicada. `renderer/rapido/filtros.js` cuida do diálogo; helpers puros em `shared/filtrosBiblioteca.js`. Formulário de atalho fecha o diálogo descartando somente rascunho. Ensaios continuam em `scripts/testes-filtros/ensaio.js`.

**Painel compacto simplificado (17/12/2026, candidata 0.9.19):** por solicitação do usuário, o painel rápido deixa de carregar cards, filtros por peça/guia e chips; esses controles permanecem na Biblioteca. Painel mantém busca, pasta e favoritos. Sem consulta e sem pasta selecionada, resultados e contagem ficam vazios; favoritos aparecem somente no bloco próprio e respeitam a preferência de expansão. Não herda condições avançadas da Biblioteca. Navegação de pastas favoritas, busca aproximada, campos e conteúdo nativo seguem o fluxo anterior. Ensaio `scripts/testes-filtros/ensaio.js` inclui repouso, limpeza, favoritos recolhidos, recarga e tamanhos 360×470/280×360, além dos filtros completos da Biblioteca.

**Filtros combinados (17/12/2026, candidata 0.9.18):** Biblioteca e painel compartilham `shared/filtrosBiblioteca.js` e controles em `renderer/comum/filtrosBiblioteca.*`: cards de tipo, peça, subpasta e guia original, contagens e condições removíveis. Condições se combinam por interseção antes do limite de 50; contagem de uma faceta desconsidera apenas a seleção dela e respeita as demais e a consulta. `classificacaoConteudo.js` registra somente arquivo/atalho original/tipo de 300 correspondências exatas da proposta HTML recebida; não importa textos ou comandos. Guia vem do índice nativo, usando origem como identidade, com Sem guia de origem para os demais. Peça é sugestão por título/pasta/nome da guia, identificada com *, sem classificar pelo corpo nem declarar validação jurídica; Sem classificação permanece acessível. Copiar/Inserir e recursos nativos permanecem no fluxo original. Ensaio: `electron scripts/testes-filtros/ensaio.js`; desempenho/cobertura: `node scripts/testes-filtros/desempenho.js`.

**Pastas favoritas (16/12/2026, candidata 0.9.17):** favoritos.json v2 aceita referências de pastas/grupos `{tipo:'pasta',chave:'pasta:...'|'arquivo:...'}` misturadas às chaves anteriores de snippets. Lê v1 conservando identidade/ordem; primeira gravação migra com backup. Referências acompanham a árvore original e ficam guardadas quando indisponíveis. Pai/filha/snippet independentes, sem prioridade de busca herdada. Painel abre a pasta por clique/Enter, navega subpastas e mantém a consulta ao trocar escopo; seletor destaca favoritas. Biblioteca expande referências com caminhos próprios e ação Abrir pasta de origem; remoção e reordenação de conteúdo só na origem. Favoritos raiz permite ordenar a lista mista. Ensaio isolado: `electron scripts/testes-pastas-favoritas/ensaio.js`.

**Restauração independente (16/12/2026, candidata 0.9.16):** Configurações tem Restaurar todas as pastas na seção Pastas removidas, com confirmação própria e canal `pastas:restaurar-todas`. `restaurarTodasPastas` preserva todos os ajustes individuais; a recuperação em lote é atômica e recusa conflitos pessoais ou pastas ausentes na fonte. O botão Restaurar todos ao original na seção de snippets atua somente nos ajustes dos snippets e não recupera pastas. Essa separação substitui o comportamento conjunto descrito no estado histórico de 0.9.14 abaixo.

**Remoção restaurável de pastas (16/12/2026, candidata 0.9.14):** por solicitação expressa do usuário, a Biblioteca permite remover pastas/subpastas inteiras e grupos de arquivo, com prévia e confirmação. As regras ficam em `pastas-removidas.json` no userData, separadas dos ajustes individuais existentes; aplicam-se depois deles, antes de gerar o gancho do motor. Filtrar também `pastasBiblioteca` evita pastas vazias reaparecendo. A recuperação pelo cache respeita as regras. A remoção de Pessoal esvazia `pessoal.yml` e guarda a cópia integral no registro local; restaurar mescla os novos pessoais e recusa conflitos. Essa operação foi autorizada pelo usuário e não altera a regra de que a aplicação dos oficiais nunca sobrescreve os pessoais. A fila `filaBiblioteca.js` serializa alterações de snippets e pastas. O diário local `pastas-transacao.json` guarda o estado anterior e as cópias do motor; recuperação ocorre antes de iniciar o motor e a troca temporária de diretórios fica no cache, fora de match. Configurações oferece Pastas removidas e inclui tudo em Restaurar todos. A coleção Favoritos tem Limpar favoritos, preservando os snippets de origem. Nenhum desses arquivos do userData vai para o Git. Ensaio isolado: `electron scripts/testes-pastas/ensaio.js`.

**Busca por pasta (16/12/2026, candidata 0.9.12):** Biblioteca e painel rápido usam `src/shared/busca.js` para listar pastas, filtrar descendentes por limites de caminho e identificar a origem. Marcadores: Tópicos verde, Prompts amarelo, demais origens neutras, sempre com texto. O filtro vale também sem consulta digitada e precede o limite de 50 resultados do painel. Não mudar os YAML nem a formatação dos snippets para produzir essa identificação. Ensaio de interface isolado: `electron scripts/testes-busca-pastas/ensaio.js`, com dados fictícios e preloads reais, sem motor/clipboard/dados pessoais.

**Busca aproximada (16/12/2026, candidata 0.9.13):** as duas interfaces usam `pesquisarSnippets` de `src/shared/busca.js`. Tolera até três alterações por palavra longa (4–6 letras: 1; 7–9: 2; 10+: 3), com Damerau-Levenshtein completo; palavras até três letras, números e códigos só participam da busca literal. Exatos vêm primeiro; entre aproximados, menos alterações e título/pasta/texto precedem o desempate pelos favoritos. Exibe Correspondência aproximada sem modificar consulta ou conteúdo. Filtro por pasta vem antes da classificação e do limite. `filtrarSnippets` continua literal para consumidores existentes. Cache em memória detecta mudanças em label/categoria/preview/trigger e expira consultas antigas. Ensaio de desempenho: `node scripts/testes-busca-pastas/desempenho.js`.

```
CLAUDE.md, package.json, espanso.lock.json, .gitignore
docs/            MARCOS.md, ESPANSO-NOTAS.md, WINDOWS-NOTAS.md, INSTALACAO.md, PILOTO.md, PENDENCIAS.md (o que falta fora dos marcos)
scripts/         scripts de desenvolvimento (baixar-espanso.js, validar.js, publicar.js, conferir-oficiais.js)
snippets/        exemplos de teste (YAML do Espanso)
snippets-oficiais/  (gitignored) snippets oficiais embutidos no programa, gerados do Text Blaze
src/main/        processo principal do Electron (um módulo por responsabilidade)
src/shared/      código puro, sem Electron e sem acesso a disco (ex.: validador.js)
src/renderer/    janelas (HTML/CSS/JS puro), uma subpasta por janela
src/preload/     scripts de preload (ponte IPC)
assets/          ícones
test/            testes (node:test) e test/fixtures/
vendor/          (gitignored) Espanso baixado
dist/            (gitignored) saída do build
```

## Caminhos na máquina do usuário

- Dados: `%APPDATA%\TextCDSP\` (`app.getPath('userData')`).
  - `config.json`: configurações.
  - `ajustes-oficiais.json` (e `.bak`): as edições e remoções que a pessoa fez nos snippets oficiais, só neste computador (Marco 17).
  - `favoritos.json` (e `.bak`): os snippets que a pessoa favoritou, na ordem em que favoritou, só neste computador (Marco 19). Um favorito é um atalho visual para o mesmo snippet: nunca uma cópia nos arquivos do Espanso.
  - `ordem.json` (e `.bak`): a ordem que a pessoa deu, arrastando, às pastas, arquivos e atalhos da Biblioteca, só neste computador (Marco 22). Nunca muda os arquivos do Espanso; um item novo entra no fim da pasta dele.
  - `engine\`: cópia do Espanso portable em uso.
  - `cache\ultima-valida\`: última versão válida dos snippets oficiais.
  - `cache\oficial-em-uso\`: os oficiais em uso (com os ajustes locais) **sem** o gancho do formulário (Marco 26). É o que a Biblioteca lê; `match\oficial\` tem o mesmo conteúdo com o gancho.
  - `cache\instalador\`: cópia temporária do instalador novo, apagada a cada inicialização.
  - `logs\app.log`.
- Snippets oficiais em uso: `engine\<pasta de config do portable>\match\oficial\` (com o gancho do formulário nos atalhos com campos, Marco 26).
- Snippets pessoais: `...\match\pessoal.yml`.

## Regras de código

- Interface e mensagens em português do Brasil. Nomes de arquivos e funções em português sem acento (ex.: `validarBiblioteca`).
- Segurança do Electron:
  - `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true`.
  - Toda comunicação passa por `contextBridge` no preload.
  - Nenhum conteúdo remoto carregado em janelas.
- Nenhuma telemetria. Nenhum acesso à rede, exceto o que o marco pedir.
  - **Única exceção (Marco 13, ampliada em 02/12/2026):** o programa consulta `api.github.com` e baixa os arquivos do Release do repositório `akauanmb/TextCDSP` (`src/shared/releaseGithub.js`).
    - **A consulta** (há versão nova?) acontece sozinha, **duas vezes por dia** (a cada 12 h, hora guardada em `config.json`, `src/shared/agendaAtualizacao.js`; só no programa instalado), e quando a pessoa clica em **Analisar** (Configurações → Atualizações). Falha na consulta automática só vai para o log.
    - **O download do instalador** só acontece depois de a pessoa confirmar ("Existe uma nova versão... Deseja instalar agora?", ou o botão Instalar). Nada é instalado sem confirmação.
    - Usa o `net.fetch` do Electron (sem dependência nova), não envia dado algum da máquina ou da pessoa e só vale se o sha256 do `versao.json` conferir.
- Dependências: o mínimo possível. Antes de adicionar uma nova, justifique na resposta. Já aprovadas: `electron`, `electron-builder`, `yaml`.
- `src/shared/` não importa `fs`, `electron` nem nada com efeito colateral, para poder ser testado com dados em memória.
- Testes com `node:test` (`npm test`). Todo módulo em `src/shared/` tem teste.
- Os snippets oficiais **nunca** podem usar variáveis `shell` ou `script`, porque isso executaria comandos em todas as máquinas do setor. O validador rejeita essas variáveis.
  - **Única exceção (Marco 26, aprovada em 07/12/2026): o gancho do formulário.** Só no que vai para `match\oficial\` (depois dos ajustes locais), cada atalho com campos ou escolhas que o TextCDSP sabe preencher vira o mesmo `trigger` com uma variável `shell` (`cmd`) de comando **fixo**, gerado por `src/shared/ganchoPreenchimento.js`: `echo <código> >\\.\pipe\textcdsp-preencher-<...> 2>nul & exit /b 0`. Código e nome do pipe são só hexadecimais calculados pelo app; nada de um snippet entra no comando. O Espanso apaga o atalho e o TextCDSP abre os campos (painel rápido ou a janela pequena "TextCDSP", `src/main/janelaPreenchimento.js`), recebendo o código por um named pipe local (`src/main/canalPreenchimento.js`, sem rede). Como o Windows recusa o foco a um programa em segundo plano, um `powershell.exe` escondido (`src/main/focador.js`, comando fixo, recebe só o número da janela) traz essa tela para a frente. As fontes, o cache e o validador continuam sem `shell`; o comando sempre sai com 0 (senão o Espanso escreveria o erro no documento, docs/ESPANSO-NOTAS.md, P21).

## Comandos

- `npm test`: testes.
- `npm run validar -- <pasta>`: valida uma pasta de snippets.
- `npm run baixar-espanso`: baixa o motor para `vendor/`.
- `node scripts/extrair-docx-textblaze.js <arquivo.docx> <saida.json>`: lê a exportação do Text Blaze em .docx, **com a formatação original**, para o JSON do conversor (campo `html` nos snippets que têm formatação). Sem dependência nova.
- `node scripts/aplicar-links-textblaze.js "<Text Blaze Export.json>" [pasta] [--renomear mapa.json] [--gravar]`: põe nos snippets oficiais os links da exportação do Text Blaze em JSON (Marco 24), sem mudar mais nada nos arquivos. Sem `--gravar`, só mostra o que faria; com `--gravar`, copia a pasta antes (`snippets-oficiais-copia-<data>`, fora do git) e só grava se o validador continuar sem erro. A exportação em JSON também fica fora do git.
- `node scripts/aplicar-recuos-textblaze.js "<Text Blaze Export.json>" [pasta] [--renomear mapa.json] [--gravar]`: o mesmo, para o recuo (tabulação no começo do parágrafo) que a importação pelo `.docx` perdeu. Só nos snippets formatados (em texto simples a tabulação não dá recuo, docs/ESPANSO-NOTAS.md, P19).
- `node scripts/converter-textblaze.js <arquivo.json> [pasta] [--renomear mapa.json]`: converte esse JSON em `snippets-oficiais/` (um arquivo por pasta; `html:` nos formatados, `replace:` nos outros) e valida o resultado. `--renomear` desfaz conflitos de atalho. Depois, confira no Espanso real que `match list -t` traz o mesmo número de atalhos (docs/ESPANSO-NOTAS.md, P12).
- `npx electron scripts/gerar-icone.js`: refaz `assets/icone.ico` a partir de `assets/icon16.png`, `icon48.png` e `icon128.png` (o ícone do programa).
- `npm run publicar -- <pasta>`: prepara os dois arquivos de um Release do GitHub: copia o instalador de `dist/` para `<pasta>\_instalador\` e grava o `versao.json` (versão, arquivo, notas e sha256). Aceita qualquer pasta (a nova é criada se a de cima existir, como em `dist\release`) e **não usa a rede**.
- **Roteiro para publicar uma versão nova** (passo a passo para quem não programa: `docs/INSTALACAO.md`, "Publicar uma versão nova"):
  1. mudar a `version` do `package.json` e fazer o commit;
  2. `npm run dist`;
  3. `npm run publicar -- dist\release`;
  4. criar o Release `v<versao>` no GitHub (repositório `akauanmb/TextCDSP` → Releases → Draft a new release) e anexar os **dois** arquivos de `dist\release\_instalador\` (o `.exe` e o `versao.json`);
  5. os apps encontram a versão sozinhos em até 12 horas (e perguntam se a pessoa quer instalar), ou na hora, quando a pessoa clica em **Analisar** (Configurações → Atualizações).
- `npm start`: abre o app em modo desenvolvimento.
- `npm run dist`: gera o instalador em `dist/`. Antes, `scripts/conferir-oficiais.js` exige `snippets-oficiais/` com `.yml` e sem erro do validador; depois de empacotar (gancho `afterPack` do electron-builder), confere que os mesmos arquivos estão em `resources\snippets-oficiais`. Se falhar, o build para: nenhum instalador sai sem os snippets oficiais.

## Forma de trabalhar

- **Checkpoint autorizado em 14/12/2026:** por solicitação expressa do usuário, a pasta `dados-checkpoint/topicos-2026-12-14/` contém uma cópia versionada dos DOCX coletados, dos oficiais ativos, das extrações e dos relatórios necessários à retomada. Essa autorização específica não muda o caminho de build `snippets-oficiais/`, que continua ignorado. Ver `docs/CHECKPOINT-TOPICOS-DRIVE-2026-12-14.md` antes de retomar a importação.

- Faça só o que o marco pede. Não adiante funções de marcos futuros nem refatore o que não foi pedido.
- Ao terminar, rode `npm test` e os demais critérios de aceite do marco. Depois mostre:
  - o resultado de cada critério;
  - os arquivos criados ou alterados;
  - o que ficou pendente.
- Toda correção ou mudança fora de um marco entra em `docs/MARCOS.md`, seção "Correções e mudanças fora dos marcos": data, versão em que entrou ("a publicar" até o Release sair) e o que ela faz para quem usa.
- Faça commit só ao final, com a mensagem indicada no marco. Não faça push.
