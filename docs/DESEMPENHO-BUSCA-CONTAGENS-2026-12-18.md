# Busca e contagens — 18/12/2026

Candidata 0.9.26. Etapa 3 do plano de desempenho: correspondência textual compartilhada, índice de facetas, contagens numa passagem e reaproveitamento dos resultados nas telas. Formatação e caminho de cópia/inserção não foram modificados.

## Comparação

Mesmos 1.586 oficiais, catálogo já carregado e dois escopos: toda a CDSP e Medicamentos + Terapias. Dez consultas por escopo; primeira execução e cinco repetições, registradas separadamente. A tabela usa a média das cinco repetições no escopo completo, com cache já preparado.

| Operação em memória | Antes | Depois |
|---|---:|---:|
| Consulta vazia e contagens | 54.213 ms | 0.657 ms |
| Busca exata e contagens | 27.179 ms | 0.769 ms |
| Busca com erro e contagens | 23.035 ms | 0.421 ms |
| Tópicos + Contestação | 42.090 ms | 0.514 ms |

Uma sequência de oito consultas simulando digitação passou de **231.580 ms para 54.394 ms** no cálculo de busca e contagens. Não inclui tempo de digitar, renderização, IPC ou abertura do programa. São amostras locais, não percentis ou promessa de tempo em outras máquinas. A primeira execução de cada consulta permanece nos JSON; uma consulta inédita ainda precisa fazer correspondência aproximada e eventualmente construir o índice.

Os hashes de **60 combinações reais** (20 consultas/escopos × três ordens de favoritos) coincidem entre as versões: IDs, ordem, índices, distância/qualidade da correspondência e todas as contagens. Os relatórios guardam métricas e hashes, sem exportar conteúdo dos snippets.

## Código

- `src/shared/busca.js`: separa correspondência neutra e classificação. Mantém Damerau-Levenshtein, limites de alterações, literalidade de códigos/números, normalização e critérios de ordenação. As correspondências podem atender várias pastas sem recalcular distâncias.
- `src/shared/filtrosBiblioteca.js`: índice por acervo/escopo, opções e caminhos pré-calculados. Uma passagem acumula as quatro contagens, ignorando somente a própria condição, e forma a lista de resultados. Textos, combinações de filtros e ordenações têm caches limitados (8, 12 e 4 respectivamente). Detecta alterações em objetos/arrays/metadados, não apenas troca de referências. Favoritos afetam ordenação sem invalidar texto/contagens.
- `src/renderer/comum/filtrosBiblioteca.js` e `principal/biblioteca.js`: Biblioteca usa a mesma avaliação para cards, seletores, contagens e resultados; a prioridade da função continua aplicada depois.
- `src/renderer/rapido/rapido.js`: o total vem do mesmo resultado usado pela lista, antes do limite de 50.
- `src/renderer/rapido/filtros.js`: prévia usa avaliação conjunta; opções de reconciliação não calculam contagens. A tela fechada mantém só o resumo, e monta os seletores/contagens ao abrir. Aplicar, Cancelar, Esc, rascunho, favoritos e foco preservados. Ensaios passaram a abrir o diálogo antes de inspecionar seus seletores.

A ordem manual e a virtualização da lista não foram alteradas. Perfis delimitam os mesmos escopos, favoritos permanecem globais e a classificação de peça continua com a indicação de sugestão existente.

## Validação

- 1.118 testes Node, incluindo oito novos testes de equivalência/cache e 480 combinações contra o código congelado da 0.9.25 em `test/fixtures/busca-contagens/*.txt` (somente oráculo de teste).
- Alterações no mesmo objeto, em peças, guia, caminho, arquivo e atalho original; favoritos e função; duplicados, Uso geral, Sem classificação, zero resultados e expiração de cache.
- Teste instrumentado comprova que texto é calculado uma vez entre resultados, contagens e troca de faceta/favoritos; só consultar opções não faz busca.
- 72 cenários Electron: 19 filtros, 11 perfis, dez busca/pastas, oito pastas favoritas, dez Meu uso, seis catálogo e oito remoção/restauração. Duas verificações instrumentam as páginas reais e confirmam reutilização da correspondência entre lista, contagens e redesenho.
- Ensaios existentes conferem formatação, payload nativo, detalhes sob demanda e edição pessoal. Clipboard/inserção simulados; a pendência histórica de imagens no Docs permanece.

## Reproduzir

`node scripts/testes-busca-contagens/desempenho.js antes` na versão anterior; depois `node scripts/testes-busca-contagens/desempenho.js depois` na versão atual. Evidências em `tmp/busca-contagens/antes.json` e `depois.json`.

Instalador candidato: `dist/TextCDSP-Setup-0.9.26.exe`, sem instalação automática ou Release.
