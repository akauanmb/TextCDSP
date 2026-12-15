# Checkpoint — reorganização dos tópicos do Drive

Salvo em 14/12/2026, a pedido do usuário, para continuar em outra sessão.

## Correção da formatação original concluída — 0.9.9

**Esta é a atualização mais recente.** A reorganização 0.9.8 abaixo conservava texto, links e nível de título, mas a afirmação de preservação visual era incompleta: o importador descartava o fundo da célula e reduzia suas bordas a uma caixa; o editor descartava estilos dos parágrafos dentro da célula.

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
