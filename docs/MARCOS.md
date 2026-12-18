# TextCDSP: marcos e mudanças

Este arquivo era o plano de implementação (`docs/PLANO.md`). Com o programa distribuído a todos, ele guarda também o histórico: em que versão cada marco entrou e as correções e mudanças feitas fora dos marcos (seção "Versões e mudanças", logo abaixo da tabela de marcos).

**Objetivo final:** um instalador `TextCDSP-Setup-x.y.z.exe` que qualquer pessoa da CDSP instala sem permissão de administrador. Depois de instalado:

- os atalhos (`/cont`, `/qualif`...) funcionam no Google Docs e em qualquer programa do Windows;
- os snippets oficiais se atualizam sozinhos a partir de uma pasta compartilhada.

## Visão geral

```
TextCDSP (Electron, ícone na bandeja)
 ├── Motor: Espanso portable, sem modificações, iniciado e parado pelo app
 ├── Sincronização: pasta compartilhada → validação → snippets oficiais em uso
 ├── Janela principal com menu lateral (Marco 11): Biblioteca + Configurações
 │    ├── Biblioteca: buscar, copiar e inserir snippets, organizados em pastas
 │    └── Minimizada, vira um ícone flutuante e arrastável
 ├── Editor: cria atalhos pessoais sem escrever YAML e ajusta os oficiais (só neste computador, Marco 17)
 └── Instalador NSIS por usuário (sem administrador)
```

| Marco | Entrega | Quem faz | Depende de |
|---|---|---|---|
| 16/12/2026 | 0.9.16 candidata (a publicar) | Restaurar todas as pastas separado dos snippets | Pastas removidas recebe botão e confirmação próprios para restaurar todas as pastas, incluindo subpastas e cópias pessoais, preservando edições e remoções individuais de snippets. O botão da seção de snippets passa a atuar exclusivamente nos ajustes individuais e não desfaz remoções de pastas. Cada botão só aparece quando há itens da sua seção. A recuperação de pastas permanece atômica, com recusa de conflitos pessoais ou pastas indisponíveis na fonte atual. Testes cobrem a independência nas duas direções, cancelamento, concorrência e conflitos em lote. |
| 16/12/2026 | 0.9.15 candidata (a publicar) | Padronização visual de Pastas removidas | Usa os mesmos cartões, bordas, espaçamentos, resumo e botão Restaurar à direita de Ajustes nos snippets oficiais. Exibe o caminho da pasta, estado de remoção e subpastas, sem marcadores de lista ou contagem de snippets. O aviso passa a “Recupere pastas e subpastas removidas deste computador.” Mantém os avisos especiais de recuperação e o comportamento de restauração. Conferência visual e seis cenários de interface aprovados; suíte Node sem mudanças de lógica. |
| 16/12/2026 | 0.9.14 candidata (a publicar) | Remoção e restauração de pastas completas | Biblioteca remove pastas, subpastas e snippets em lote, com caminho, contagens e confirmação; inclui grupos de arquivo e Pessoal. Os atalhos deixam de funcionar, as pastas desaparecem da árvore/filtros e os favoritos afetados ficam guardados. Configurações restaura pastas individualmente ou por Restaurar todos. As regras locais preservam edições/remoções individuais, persistem após reinicialização/atualização e abrangem novos itens na pasta; remoções sobrepostas são independentes. Pessoal tem cópia integral recuperável e restauração com detecção de conflitos. Transação com diário e rollback cobre estado, ajustes, pessoais e arquivos ativos do motor; recuperação de cache também respeita remoções. Favoritos oferece limpeza de referências sem excluir snippets. 1.053 testes Node e seis cenários nas páginas reais do Electron aprovados, com dados fictícios. Nenhuma dependência nova nem Release. |
| 16/12/2026 | 0.9.13 candidata (a publicar) | Busca aproximada no painel rápido e na Biblioteca | Tolera inserções, exclusões, substituições e transposições por palavra com Damerau-Levenshtein completo. Palavras de 4–6 letras toleram uma alteração, 7–9 duas e 10 ou mais até três; palavras de até três letras, números e códigos não recebem aproximação. Exatos precedem aproximados, seguidos de menos alterações, preferência pelo título/pasta/texto e favoritos na mesma qualidade. Mostra Correspondência aproximada e conserva a consulta e o snippet original. Filtros antecedem a classificação e o limite de 50. Cache detecta edições no mesmo objeto e mantém até oito consultas por lista. 1.029 testes Node aprovados e dez cenários nas páginas reais do Electron. Na biblioteca de 1.586 itens, as sete consultas medidas levaram 0,56–47,83 ms na primeira execução e até 4,29 ms em cache. Sem dependência nova, sem alteração dos snippets e sem Release. |
| 16/12/2026 | 0.9.12 candidata (a publicar) | Marcadores de origem e filtro por pasta nas buscas | O painel rápido e a Biblioteca identificam Tópicos em verde, Prompts em amarelo e as demais origens com marcador neutro e nome legível. Mostram o caminho da origem nos resultados e dão destaque ao título. O seletor Todas as pastas inclui raízes e subpastas, combina com o texto da busca e funciona sem texto; escolher uma pasta inclui seus descendentes. O painel filtra antes do limite de 50 resultados e mantém favoritos primeiro dentro da seleção. Os dois seletores preservam o filtro ao recarregar e voltam a Todas as pastas se ele desaparecer. 1.019 testes Node aprovados e oito cenários nas páginas reais do Electron, incluindo teclado, favoritos, contagens, pastas removidas e tamanho mínimo de 280 × 360. Instalador candidato 0.9.12, sem publicação de Release. |
| 16/12/2026 | 0.9.11 candidata (não publicada) | Hierarquia do Drive fragmentado e importação complementar | Mostra 101 pastas/subpastas reais e remove o nível artificial Atalhos de Tópicos. Mantém os 1.209 tópicos anteriores e importa 77 documentos ausentes, inteiros, com conteúdo nativo integral: 1.286 tópicos e 1.586 oficiais. Ignora Arquivados, Exclusão e arquivos soltos fora das raízes numeradas. Preserva identificadores, favoritos e os 300 oficiais externos. Inclui pastas vazias e ordenação delas. 1.016 testes JavaScript e 19 Python aprovados; build confere 55 YAML e 169 recursos nativos. Snapshot e limitações no checkpoint. A prova física de imagens continua pendente; não publicado como Release. |
| 1 | Motor baixado e fatos do Espanso verificados | Sonnet + teste manual seu | — |
| 2 | Validador de snippets + biblioteca de exemplo | Sonnet | 1 |
| 3 | App na bandeja controlando o motor | Sonnet | 1, 2 |
| 4 | Sincronização com a pasta compartilhada + tela de configurações | Sonnet | 3 |
| 5 | Janela Biblioteca (busca e cópia) + criação de atalhos pessoais | Sonnet | 4 |
| 6 | Instalador `.exe` | Sonnet | 5 |
| 7 | Aviso de nova versão + piloto no setor | Sonnet + você | 6 |
| 8 | Editor visual de snippets (opcional) | Sonnet | 7 |
| 9 | Atalhos iniciados por caractere especial (lista permitida) | Sonnet + teste manual seu | 6 |
| 10 | Pastas nos snippets oficiais | Sonnet | 9 |
| 11 | Janela única com menu lateral + ícone flutuante | Sonnet + teste manual seu | 10 |
| 12 | Botão "Inserir" na caixa de texto ativa | Sonnet + teste manual seu | 11 |
| C | Conteúdo: converter os textos reais em snippets | Sonnet ou Opus | 2 (em paralelo) |

O **Marco 6 já entrega um executável usável**. Os marcos 7 e 8 são melhorias para o uso no dia a dia do setor.

Os **marcos 9 a 12** foram pedidos depois do Marco 6. **Ordem sugerida: 9, 10, 11, 12 e só então o 7**, para o piloto testar a interface final. O Marco 8 continua opcional e vem depois de todos.

Os **marcos 13 a 20** vieram depois (as seções de cada um estão mais abaixo).

---

## Versões e mudanças

### Em que versão cada marco entrou

| Versão | Data | O que entrou |
|---|---|---|
| 0.2.0 e 0.2.1 | 01/12/2026 | Marcos 1 a 7 e 9 a 16 (as duas tags apontam para o mesmo commit). O Marco 8 não foi feito: o editor de formatação do Marco 16 ocupou o lugar dele. |
| 0.2.2 | 02/12/2026 | Marcos 17 a 20 e as mudanças de 02/12/2026 da tabela abaixo. |
| 0.8.0 | 04/12/2026 | Marcos 21 e 22 e as mudanças de 03/12/2026 e 04/12/2026 da tabela abaixo. (Ia sair como 0.2.3; o número passou para 0.8.0 antes da publicação.) |
| 0.9.0 (a publicar) | 07/12/2026 | Marcos 23, 24, 25 e 26 e as mudanças "0.9.0" da tabela abaixo. Os snippets oficiais desta versão trazem os links (Marco 24) e os recuos recuperados do Text Blaze. (Ia sair como 0.8.5; o número passou para 0.9.0 antes da publicação.) |
| 0.9.5 (a publicar) | 09/12/2026 | As mudanças "0.9.5" da tabela abaixo (o número 0.9.1, usado antes do Release, passou para 0.9.5): recuo (Tab) no editor e no texto colado, e recuo do parágrafo (Aumentar e Diminuir recuo). |

### Correções e mudanças fora dos marcos

Toda correção ou mudança feita fora de um marco entra aqui, **mais recente primeiro**, com a data, a versão em que entrou (ou "a publicar", até o Release sair) e o que ela faz para quem usa. Ao publicar a versão, troque "a publicar" pelo número.

| Data | Versão | Mudança | O que faz |
|---|---|---|---|
| 18/12/2026 | 0.9.27 candidata (a publicar) | Listas virtuais e recargas compartilhadas | Biblioteca, painel e Meu uso montam somente as linhas próximas ao visor, preservando foco, favoritos, perfis, navegação e IDs das ações. Reutiliza nós/árvore e reúne carregamentos simultâneos; aplicar perfil evita leitura duplicada. 1.124 testes Node e 88 cenários Electron aprovados. Com 5.000 itens: cerca de dez linhas no DOM e cinco movimentos de teclado de 2.516 para 13 ms na amostra local. Relatório em docs/DESEMPENHO-INTERFACE-2026-12-18.md. |
| 18/12/2026 | 0.9.27 candidata (a publicar) | Interface virtual e cargas compartilhadas | Biblioteca, painel e Meu uso renderizam somente a janela visível com margem, reutilizam linhas e compartilham leituras concorrentes. Conserva favoritos, perfis, formatação, foco, teclado e ordem manual. 1.124 testes Node, 85 verificações Electron e quatro cenários de abertura. Com 5.000 resultados, mediana de atualização 364,2 → 8,7 ms e DOM 5.000 → 10 linhas; relatório em docs/DESEMPENHO-INTERFACE-2026-12-18.md. |
| 18/12/2026 | 0.9.26 candidata (a publicar) | Busca e contagens compartilhadas | Reutiliza a correspondência textual entre resultados, contagens e facetas, com caches limitados e atualização após edições. Biblioteca avalia uma vez; painel usa o mesmo resultado para lista/total e calcula seletores ao abrir Filtros. Busca aproximada, ordenação, favoritos e perfis preservados. 1.118 testes Node e 72 cenários Electron; equivalência em 480 combinações e 60 hashes do acervo real. Relatório em docs/DESEMPENHO-BUSCA-CONTAGENS-2026-12-18.md. |
| 18/12/2026 | 0.9.25 candidata (a publicar) | Catálogo compartilhado e detalhes sob demanda | Listagem leve, detalhes por seleção e resumos formatados dos itens visíveis do painel. Reutiliza conteúdo validado entre telas e ações, detecta alterações externas e protege contra respostas atrasadas. Mantém favoritos, perfis, formatos e valores dinâmicos. 1.110 testes Node, 70 cenários Electron e hashes equivalentes dos 1.586 oficiais. Comparação em docs/DESEMPENHO-CATALOGO-2026-12-18.md. |
| 18/12/2026 | 0.9.24 candidata (a publicar) | Aplicar perfil abre a Biblioteca | Após salvar o perfil com sucesso, aguarda a recarga do acervo com função e subsetores aplicados e abre a Biblioteca. Funciona com ou sem Lembrar. Falhas de gravação mantêm Meu perfil aberto; falha de recarga informa que o perfil foi salvo. Favoritos, conteúdo e rascunhos são preservados. |
| 18/12/2026 | 0.9.23 candidata (a publicar) | Meu perfil como tela inicial | Ao abrir o aplicativo, mostra Meu perfil se Lembrar função e subsetores estiver desmarcado; com perfil lembrado, abre Biblioteca. Meu perfil permanece no menu lateral. Reabrir a janela durante a sessão conserva a navegação; ações explícitas e início automático em segundo plano preservados. Testados perfis novo, lembrado, temporário e corrompido em processos separados do Electron, além dos 1.102 testes Node. |
| 18/12/2026 | 0.9.22 candidata (a publicar) | Perfis por função e múltiplos subsetores | Nova seção Meu perfil permite escolher uma função e vários subsetores, ou Toda a CDSP. Biblioteca e painel combinam esse escopo com os filtros existentes; conteúdos comuns e pessoais permanecem disponíveis. Função prioriza tipos entre resultados de mesma qualidade, mantendo favoritos. Favoritos de pastas/snippets de outros subsetores continuam acessíveis e na mesma ordem, sem regravar favoritos.json. Lembrar na próxima sessão é opcional; desmarcar remove a seleção persistida e mantém a atual até encerrar. Perfil local separado, validação de IPC e gravação atômica. 1.102 testes Node e 44 cenários Electron aprovados. |
| 17/12/2026 | 0.9.21 candidata (a publicar) | Remoção da seção Ordem da Biblioteca das Configurações | Remove o cartão com instruções e o botão Voltar à ordem alfabética, junto de sua confirmação na interface. Mantém o número da versão por solicitação do usuário. |
| 17/12/2026 | 0.9.21 candidata (a publicar) | Meu uso: Recentes e Mais utilizados | Novo item no menu lateral com listas próprias, busca local, Copiar/Inserir e Abrir na Biblioteca sem perder a consulta anterior. Registra cópias de conteúdo e inserções concluídas pelo TextCDSP; recentes contém até 50 snippets únicos, frequência soma cópias/inserções e desempata pelo último uso. Falhas, cancelamentos, copiar atalho e navegação não contam. Histórico local guarda só identidade/quantidades/datas, acompanha renomeação pessoal e restauração de pastas. Configurações limpa recentes e contagens separadamente, preservando favoritos/snippets. Explicação permanente sobre peças vira indicação contextual com informação opcional. 1.095 testes Node e 53 cenários Electron aprovados. |
| 17/12/2026 | 0.9.20 candidata (a publicar) | Filtros em tela temporária no painel | Botão Filtros abre tela separada para tipo, peça, pasta/subpasta e guia, com Aplicar, Limpar e Cancelar. Na lista ficam somente contador de filtros aplicados e Limpar contextual; não há cards/chips nem seletor permanente de pasta. Alterações só valem ao aplicar; Esc/Cancelar preservam condições anteriores. Limpar mantém a busca. Mantém repouso vazio, favoritos, navegação e formatação. Corpo rolável e ações fixas funcionam nos dois tamanhos; recarga remove apenas opções indisponíveis, preservando rascunho e aplicação separadamente. 1.079 testes Node e 35 cenários Electron aprovados. |
| 17/12/2026 | 0.9.19 candidata (a publicar) | Painel rápido simplificado e busca vazia corrigida | Remove cards, filtros avançados e chips do painel rápido, mantendo-os na Biblioteca. Painel volta a busca, pasta e favoritos, com mais espaço para a lista. Corrige resultados exibidos sem consulta nem pasta selecionada; no repouso, resultados e contagem ficam vazios e favoritos só aparecem no bloco próprio, respeitando expansão/recolhimento. Conserva navegação por pastas favoritas, busca aproximada e inserção formatada. 1.076 testes Node e 27 cenários Electron aprovados, incluindo dois tamanhos de janela e a manutenção dos filtros na Biblioteca. |
| 17/12/2026 | 0.9.18 candidata (a publicar) | Cards e filtros combinados | Biblioteca e painel rápido recebem cards coloridos com texto/contagem, filtros por peça processual, subpasta e guia de origem, condições removíveis e Limpar filtros. Facetas combinam-se antes do limite do painel; suas contagens respeitam busca e demais condições, sem duplicar identidades. A classificação de tipos aproveita 300 correspondências exatas da proposta HTML, incluindo 115 prompts, preservando arquivos, atalhos e textos. Guia original vem do índice nativo; peça inferida é identificada como sugestão, com Sem classificação disponível. Painel tem controles avançados recolhíveis e área rolável, preservando lista/rodapé no tamanho mínimo. Testes conferem payload nativo, fonte, recuo, bordas e Título 2, favoritos e recuperação. 1.075 testes Node e 35 cenários Electron aprovados. |
| 16/12/2026 | 0.9.17 candidata (a publicar) | Pastas e subpastas favoritas | Estrelas nas pastas da Biblioteca e no painel criam acessos à origem. No painel, Abrir/Enter navega por subpastas; Voltar e Todas as pastas preservam a consulta, e o seletor destaca as favoritas. Na Biblioteca, as referências são expansíveis e acompanham o conteúdo atual, com ação Abrir pasta de origem. Favoritos anteriores e ordem são conservados ao migrar favoritos.json v1 para v2. Pai, filha e snippets são independentes; referências removidas ficam guardadas e reaparecem após restauração. A busca não duplica snippets nem herda prioridade de pastas favoritas. 1.061 testes Node, oito cenários Electron específicos e dezoito de regressão de busca/recuperação. |
| 15/12/2026 | 0.9.10 candidata (não publicada) | Reorganização pelas guias atuais e transporte nativo do Docs | Reconstrói 1.209 tópicos em 28 subpastas a partir de 98 guias, separando Títulos 2 e 3 e inserindo ambos como Título 2; conserva os 300 oficiais externos. Remove o tópico federal ausente no Drive por decisão do usuário. Preserva fontes, medidas e bordas no formato nativo e encaminha os atalhos pelo gancho fixo, também em Copiar/Inserir. Confere 133.915 registros de estilo, notas e recursos do instalador. A fonte inclui imagens incorporadas, mas a prova automatizada apresentou imagens vazias: falta ensaio físico antes de declarar fidelidade 1:1 ou publicar Release. Snapshot e roteiro no checkpoint. |
| 15/12/2026 | 0.9.9 (a publicar) | Restauração da formatação original dos títulos | Corrige a perda do fundo cinza e das linhas dos títulos definidos em células: a importação passa a preservar fundo e bordas de cada lado da célula, sem inventar uma caixa. O editor conserva os estilos de cada parágrafo dentro de tabelas ao abrir, editar, desfazer e copiar. Títulos sem negrito/tamanho explícitos deixam de receber negrito e tamanho extras apenas pelo CSS do editor. Reimporta os 1.266 tópicos conservando todos os atalhos e os 300 oficiais externos. A conferência passa a comparar a aparência dos títulos e uma auditoria independente verifica 2.414 propriedades de fundo/bordas nos XML dos DOCX. |
| 15/12/2026 | 0.9.8 (a publicar) | Reorganização de Tópicos por documento do Drive | Substitui os tópicos fragmentados por **28 subpastas**, uma por documento, reunindo as 98 guias permitidas. Cada um dos **1.266 Títulos 2 e 3** vira um atalho com seu texto; ambos os níveis são gravados como `<h2>` para manter Título 2 no Docs. Conserva 510 atalhos anteriores por correspondência única de texto e preserva os 300 oficiais fora de Tópicos. Total: 1.566 oficiais em 55 YAML. Os 70 grupos de texto repetido são mantidos para revisão; trechos sem título e tópicos com imagens ficam identificados no relatório, pois imagens continuam fora do suporte. Há backup anterior à troca e conferência dos 1.266 tópicos no modelo do editor e no transporte de cópia. Scripts: `separar-topicos-drive.py`, `reorganizar-topicos.js` e `conferir-reorganizacao-topicos.js`. |
| 14/12/2026 | a publicar | Checkpoint da reorganização dos tópicos do Drive (em andamento) | Salva o separador preliminar, os testes e o roteiro de retomada em `docs/CHECKPOINT-TOPICOS-DRIVE-2026-12-14.md`. A coleta inclui 98 guias de 28 documentos; a inclusão geral dos Títulos 3 foi autorizada e ainda precisa ser implementada. Por pedido e confirmação expressa do usuário, `dados-checkpoint/topicos-2026-12-14/` guarda DOCX, cópia dos oficiais ativos, extrações e relatórios no Git. A biblioteca ativa permanece com 1.576 snippets; a nova organização ainda não foi aplicada. |
| 14/12/2026 | 0.9.7 (a publicar) | Remoção dos tópicos excluídos e arquivados | Remove dos snippets oficiais 858 snippets dos grupos **[Exclusão]** e **EXCLUIDOS - VERIFICAR ANTES DE APAGAR**, e 958 de **[Arquivados]**, incluindo as pastas e os grupos arquivados dentro das outras categorias. A importação e a atualização dos títulos passam a ignorar esses grupos, para evitar sua reinclusão. Os demais textos, atalhos e pastas são preservados. |
| 14/12/2026 | 0.9.6 (a publicar) | Preservação de Título 2 | A importação reconhece o estilo Título 2 dos DOCX e o conserva como `<h2>`, inclusive dentro de tabelas. O editor permite escolher **Texto normal / Título 2**, mantendo a marcação ao abrir, editar, desfazer, salvar, copiar e inserir. Enter ao fim do título inicia um parágrafo comum. O transporte ao Google Docs foi confirmado por Copiar/Colar, Inserir e atalho digitado (ESPANSO-NOTAS P25). Os tópicos oficiais são atualizados com conferência de texto e cópia de segurança; atalhos, rótulos e pastas são mantidos. |
| 14/12/2026 | a publicar | Importação dos documentos de Tópicos Fragmentados | Acrescenta 3.092 snippets oficiais em **Tópicos**, organizados pelas categorias e subpastas da origem, incluindo os grupos identificados **[Arquivados]** e **[Exclusão]**, sem alterar os 300 anteriores. Um DOCX vazio permanece pendente, sem usar a versão arquivada em seu lugar, conforme orientação do usuário. A importação preserva o texto e adapta a formatação à lista suportada; imagens não são incorporadas. Os scripts `scripts/importar-topicos.py` e `scripts/importar-topicos.js` preparam e validam a conversão; o relatório interno, com índice de atalhos, recortes e limitações por documento, fica em `output/importacao-topicos/`. |
| 14/12/2026 | a publicar | Sobrescrito | O editor da Biblioteca ganha o botão **x²** (Sobrescrito), que liga e desliga como o negrito, também pelo atalho **Ctrl+.** (como no Google Docs). Serve para chamadas de nota ("doutrina¹") e ordinais ("7º" com o "o" sobrescrito). **Limpar** o tira. Ao colar do Google Docs, do Word ou de uma página, o sobrescrito vem junto (antes virava texto normal); o subscrito continua virando texto normal. O painel rápido e a prévia da Biblioteca mostram o sobrescrito. Gravado como a tag `<sup>`, que entrou na lista do que um texto formatado pode ter (`formatacao.js` e CLAUDE.md, aprovado em 14/12/2026) depois do teste no Google Docs (docs/ESPANSO-NOTAS.md, P24: `<sup>` chega pequeno e no alto; nota de rodapé de verdade não chega de jeito nenhum, então as notas dos textos do site vão para o fim de cada tópico, com o número em sobrescrito). Os oficiais não mudam. |
| 14/12/2026 | a publicar | Fundo do parágrafo e bordas do parágrafo | O editor da Biblioteca ganha dois botões. **Fundo** pinta o parágrafo inteiro com uma faixa clara da largura toda (cinza-claro, cinza, amarelo-claro, azul-claro, verde-claro ou laranja-claro; **Sem fundo** tira), diferente do **Grifo**, que pinta só atrás das letras. **Bordas** põe **linhas acima e abaixo** do parágrafo (como nos títulos dos tópicos) ou uma **caixa** com os quatro lados (como os quadros "INSERIR PRINT"), na cor escolhida (as 8 cores do texto; preta de início); **Sem borda** tira. Os dois valem para todos os parágrafos marcados, mesmo com o cursor parado; num item de lista ou numa tabela não fazem nada. O Enter mantém fundo e bordas no parágrafo novo; **Limpar** e transformar em lista os tiram. Parágrafos seguidos com o mesmo fundo viram um bloco só no Google Docs, inclusive a linha em branco no meio (ela passa a ser gravada com o fundo). Ao colar do Google Docs, do Word ou de uma página, o fundo do parágrafo e as linhas sólidas passam a vir junto (antes se perdiam); fundo branco e linhas tracejadas, pontilhadas ou de espessura zero continuam de fora, e toda linha vira fina (1px). A prévia da Biblioteca mostra os dois. Gravados como `background-color` e `border-top`/`-right`/`-bottom`/`-left` (`1px solid #rrggbb`) no `<p>`, que entraram na lista do que um texto formatado pode ter (`formatacao.js` e CLAUDE.md, aprovado em 14/12/2026) depois do teste no Google Docs (docs/ESPANSO-NOTAS.md, P23). Os oficiais não mudam. |
| 09/12/2026 | 0.9.5 (a publicar) | Recuo do parágrafo (Aumentar e Diminuir recuo) | O editor da Biblioteca ganha os botões **Diminuir recuo** (⇤) e **Aumentar recuo** (⇥), como no Word: o parágrafo **inteiro** passa a começar no recuo, e não só a primeira linha, como na tabulação (as duas coisas podem ser usadas juntas). Cada clique vale 36 pt (um Tab do Google Docs), até 8 níveis, em todos os parágrafos marcados. Atalhos: **Ctrl+]** e **Ctrl+[** (como no Google Docs) ou **Ctrl+M** e **Ctrl+Shift+M** (como no Word). Num item de lista, os botões mudam o nível da sublista, que passa a ir até o **terceiro** nível (antes, dois); numa tabela, não fazem nada. O Enter mantém o recuo no parágrafo novo; **Limpar** e transformar em lista o tiram. Ao colar do Google Docs, do Word ou de uma página, o recuo do parágrafo (antes perdido) vira o nível mais próximo. O recuo é gravado como `margin-left` no `<p>` (só 36, 72... até 288 pt), que entrou na lista do que um texto formatado pode ter (`formatacao.js` e CLAUDE.md, aprovado em 09/12/2026) depois do teste no Google Docs (docs/ESPANSO-NOTAS.md, P22: o recuo chega em todas as linhas). A prévia da Biblioteca mostra o recuo. Os oficiais não mudam (a exportação do Text Blaze não tem recuo de parágrafo). |
| 09/12/2026 | 0.9.5 (a publicar) | Recuo (Tab) no editor e no texto colado | No editor de texto da Biblioteca, o **Tab** põe uma tabulação (o recuo do parágrafo, P19) em vez de pular para outro campo; numa tabela continua andando entre as células. O **Shift+Tab** tira a tabulação do começo do parágrafo; sem recuo para tirar, sai do editor, como antes. Vários Tab seguidos num parágrafo ainda sem texto dão várias tabulações (antes ficava só uma: ao reler o editor, um parágrafo só com tabulações era tratado como linha vazia). Ao **colar** do Google Docs, do Word ou de uma página, o recuo da primeira linha (`text-indent`) vira tabulação no começo do parágrafo (36 pt = uma; de 9 pt para cima, ao menos uma; até 4) e a tabulação do Word (`mso-tab-count`) vira tabulação; antes os dois se perdiam. Recuo do parágrafo inteiro (`margin-left`) e recuo deslocado continuam sem efeito. Um texto com tabulação passa a ser gravado como **formatado** (`html:`), porque em texto simples a tabulação não dá recuo no Google Docs (P19). Num item de lista, a tabulação do começo continua saindo ao gravar (a lista já tem recuo). |
| 07/12/2026 | 0.9.0 (a publicar) | A janela completa volta depois do Inserir | Antes, o **Inserir** da janela completa a minimizava (para o foco voltar ao documento, W1) e ela dava lugar ao painel rápido ou ao ícone. Agora ela só sai da frente durante a colagem, **sem** o painel rápido ou o ícone aparecerem nesse meio-tempo, e **volta com o foco** logo depois do Ctrl+V (120 ms de margem; a área de transferência é restaurada depois, em segundo plano), na seção em que estava, pelo ajudante de foco (W9). A saída e a volta são suaves: a janela esmaece (0,1 s) e fica invisível durante o minimizar e o restaurar, sem as animações de "encolher" e "crescer" do Windows. Se a colagem falhar, ela volta no fim. Um Inserir ignorado (outro em andamento) não a traz de volta. |
| 07/12/2026 | 0.9.0 (a publicar) | Oficiais 1 para 1 com a exportação do Text Blaze | Os snippets oficiais passam a ser **os mesmos da exportação em JSON do Text Blaze (`Text Blaze Export.json`), menos a pasta "Desativar"**: **300 snippets em 27 pastas** (antes 257 em 23). Entram 45 snippets em 4 pastas que não vieram no `.docx` de 30/11: "Reunião 10-04 - Curso IA" (29), "CDSP - Português e transcrição" (6), "CDSP - Relatórios p/ defesas e recursos" (5; o arquivo se chama `CDSP - Relatórios p- defesas e recursos.yml`, porque o Windows não aceita "/" no nome) e "CDSP - Criação de ofícios" (5). Eles vêm do html da exportação, limpo pela mesma lista de `formatacao.js` e com as regras da importação de 30/11 (preto e fundo branco são o padrão), e passam pelo `converter-textblaze.js`; os recuos vêm junto (por exemplo, 16 parágrafos no `/ocumprimento` e 16 no `/coficioses`). Saem `/embconf` e `/fluxomedonco` (CDSP - Medicamentos), que não estão mais na exportação. O texto do `!jbloq` é corrigido (o `.docx` tinha perdido um trecho) e o nome do `!rjuizado` fica como na exportação. Os outros 253 já eram iguais no texto e não mudam. Diferenças que ficam de propósito: o `\cm` do João Guilherme continua `-jg` (na exportação o `\cm` está repetido, e o outro é o ofício da Triagem jurídica); o `{cursor}` do fim do `/remb` foi tirado (não há equivalente verificado no Espanso); `/do` ("New Snippet") vem vazio, como na exportação. Validador: 300 snippets, 0 erros; o Espanso real (`match list -t`) lista os 300 (P12). Cópia dos oficiais de antes em `snippets-oficiais-copia-20261207-110037\` (fora do git). |
| 07/12/2026 | 0.9.0 (a publicar) | Recuos que ainda faltavam nos oficiais | Mais **8 parágrafos com recuo** (tabulação), como no Text Blaze, que a recuperação de 04/12 tinha deixado de fora: o `(...)` do `\ms`; no `\medper`, o parágrafo da área de transferência e a linha em branco antes do "IV."; duas linhas em branco do `\cpft` e a última do `!danomoral` (só a tabulação, sem efeito visível); e o `!ptfd` (Pedidos TFD), que **passa de texto simples a formatado** para o recuo aparecer (P19), com recuo em "Em caso de procedência..." e em "- o direcionamento...". Ao todo, 39 parágrafos com recuo em 11 snippets. Ficam de fora `/cofícioSES`, `/ocumprimento` e `/preescr`, que não estão nos oficiais (docs/PENDENCIAS.md). Cópia dos oficiais de antes em `snippets-oficiais-copia-20261207-103002\` (fora do git). |
| 07/12/2026 | 0.9.0 (a publicar) | Esc na janela completa: painel com o foco; Shift+Esc: ícone | O **Esc** na janela completa abre o painel rápido **com o foco** (a janela só é escondida, sem minimizar, e o painel aparece antes de ela sumir), então um segundo **Esc** leva ao ícone sem clicar. **Shift+Esc** vai direto ao ícone (na Biblioteca, mesmo com um formulário aberto: nada se perde). O botão **Minimizar para o painel**, o minimizar da barra de título e o **Inserir** continuam deixando o foco no programa da pessoa. |
| 07/12/2026 | 0.9.0 (a publicar) | Esc no painel rápido vira o ícone | No painel rápido, o **Esc** recolhe o painel no ícone flutuante, como o botão **Recolher (–)**. Antes (decisão 7 do Marco 20) o Esc não fazia nada no painel. Com os campos de um atalho abertos, o Esc continua fechando só os campos (e, se o painel foi aberto pelo atalho digitado com o ícone na tela, ele volta ao ícone como antes). |
| 04/12/2026 | 0.9.0 (a publicar) | Formulário de preenchimento no painel rápido | No painel rápido, o **Inserir** de um atalho com campos (formulário ou escolhas) abre o formulário **no próprio painel**, no lugar da busca e dos favoritos, em vez de abrir a janela completa. Os campos têm rolagem; Ctrl+Enter insere; Enter num campo de uma linha passa para o próximo (no último, insere); Copiar copia o texto preenchido; Voltar ou Esc volta para a lista (o painel continua aberto). Canal novo `rapido:campos` no lugar de `rapido:preencher`; `rapido:inserir` e `rapido:copiar` levam as respostas, que o processo principal confere de novo (`validarRespostas`) antes de montar o texto. A janela completa continua com o formulário dela (Biblioteca). |
| 04/12/2026 | 0.9.0 (a publicar) | Recuo dos parágrafos (tabulação) | O recuo do começo dos parágrafos, como no Text Blaze, volta a aparecer. A importação pelo `.docx` tinha perdido as tabulações; `scripts/aplicar-recuos-textblaze.js` as recuperou da exportação em JSON: **31 parágrafos em 9 snippets formatados** (entre eles o `\ms`, Parecer do Ministério da Saúde). Ficaram de fora o `!ptfd` (texto simples: lá a tabulação não dá recuo no Google Docs, P19) e o `(...)` do `\ms` (curto demais para achar com segurança). A tabulação passa a ser gravada como `&#9;`, e o editor deixou de trocá-la por quatro espaços (no Docs dá o recuo de um Tab, P19). Cópia dos oficiais de antes em `snippets-oficiais-copia-20261204-123613\` (fora do git). |
| 04/12/2026 | 0.9.0 (a publicar) | Painel rápido mais baixo | A altura mínima do painel rápido passa de 400 para 360 px (`src/main/painelRapido.js`), a medida exata do conteúdo com os Favoritos abertos (3 linhas). Antes, no menor tamanho, sobravam cerca de 40 px em branco acima do rodapé. |
| 04/12/2026 | 0.8.0 | Nenhum instalador sem os snippets oficiais | O `npm run dist` confere a pasta `snippets-oficiais\` antes do build (existe, tem `.yml`, passa no validador) e, antes de criar o `.exe`, que os mesmos arquivos entraram no programa (`scripts/conferir-oficiais.js`, gancho `afterPack`). Antes, sem a pasta (ela fica fora do git), o electron-builder só mostrava o aviso "file source doesn't exist" e gerava um instalador sem nenhum snippet oficial. Agora o build para com "BUILD INTERROMPIDO". Para quem usa: todo instalador publicado traz os snippets oficiais. |
| 04/12/2026 | 0.8.0 | Painel rápido: busca em cima, favoritos embaixo | No painel rápido, o campo de busca passa para o topo e os **Favoritos** ficam embaixo dele (continuam recolhíveis). Enquanto há texto na busca, o bloco dos Favoritos some e os resultados ocupam o espaço até o rodapé, sem o mesmo atalho aparecer duas vezes na tela. Nos resultados, os favoritos que combinam com a busca vêm primeiro, na ordem em que foram favoritados, e cada atalho aparece uma vez só (`resultadosDaBusca`, `src/shared/painelRapido.js`). |
| 04/12/2026 | 0.8.0 | Alt+Espaço abre o painel rápido | De qualquer programa, **Alt+Espaço** abre o painel rápido do TextCDSP com o cursor na busca, como o clique no ícone, em vez da busca do Espanso. Com o painel já aberto, devolve o cursor à busca (não o fecha). O motor grava `search_shortcut: off` no `default.yml` (`docs/ESPANSO-NOTAS.md`, P16) e o app registra a combinação (`src/main/atalhoGlobal.js`). Se outro programa já a usa, fica um aviso no log e o painel continua abrindo pelo ícone. O menu do ícone mostra "Alt+Space" ao lado de **Busca rápida**. Teste de foco no Windows ainda pendente (`docs/WINDOWS-NOTAS.md`, W8). |
| 03/12/2026 | 0.8.0 | Ícone ao lado do nome e botões da lista | O ícone da CDSP aparece depois do nome TextCDSP no menu da janela e na barra do painel rápido. Acima da lista da Biblioteca entram os botões **Expandir todos** e **Recolher todos** (abrem ou fecham todas as pastas; ficam desabilitados durante a busca, em que a lista não tem pastas). O botão **Novo atalho pessoal** foi para baixo da lista. |
| 03/12/2026 | 0.8.0 | Cores do ícone da CDSP | O azul da interface (menu lateral, botões principais, barra do painel rápido, linha marcada) passa a ser o do ícone da CDSP, `#232c77`, no lugar de `#1f4e79`. |
| 03/12/2026 | 0.8.0 | Favoritar pela estrela | Favoritar virou só uma estrela: vazia e cinza (☆) quando o atalho não é favorito, amarela (★) quando é. Ela aparece em cada linha da lista da Biblioteca (sem precisar abrir o atalho), ao lado do atalho em destaque nos detalhes e em cada linha do painel rápido, que agora também favorita (canal novo `rapido:favoritar`). O Ctrl+D continua valendo na Biblioteca. |
| 03/12/2026 | 0.8.0 | Atalho depois de apagar (Backspace) | O motor passa a lembrar as últimas 50 teclas, em vez de 5 (`backspace_limit: 50` no `default.yml`, `src/main/motor.js`). Antes, quem digitava um atalho errado, apagava até sobrar a `/` e completava com outro (`/pres`) não via o atalho funcionar. Agora dá para apagar até 49 caracteres. Clique, setas, Home, End e Esc continuam apagando a memória do motor. Detalhes em `docs/ESPANSO-NOTAS.md`, P15. Teste de digitação ainda pendente. |
| 03/12/2026 | 0.8.0 | Janela ao abrir o programa | O programa abre a janela na Biblioteca quando a pessoa o abre (menu Iniciar ou atalho), depois da primeira instalação e depois de uma atualização. Ao ligar o computador, começa só no ícone flutuante (ou só na bandeja, se o ícone flutuante estiver desligado nas Configurações). A entrada de início com o Windows passa o argumento `--inicio-windows` (`src/shared/inicioWindows.js`). |
| 02/12/2026 | 0.2.2 | Aplicação dos oficiais (antes "sincronização") | Novo nome no código, sem mudança no disco de quem usa. Em falha passageira (arquivo travado, disco ocupado), o programa tenta de novo a cada 5 minutos. A notificação diz se ele vai tentar de novo ou se é para avisar o responsável. O log não repete a mesma linha a cada tentativa. |
| 02/12/2026 | 0.2.2 | Configurações sem o cartão "Situação" | Saem o cartão Situação, o intervalo de sincronização e o botão "Sincronizar agora". A pergunta "Deseja instalar agora?" fica presa à janela do TextCDSP. |
| 02/12/2026 | 0.2.2 | Atualização automática duas vezes por dia | O programa instalado procura versão nova sozinho (2 minutos depois de abrir e a cada 12 horas) e pergunta antes de instalar. As mensagens de atualização ficaram sem termos técnicos. Um Release que não existe passa a ser erro, e não "está em dia". Sai a sincronização periódica e o item "Atualizar snippets" da bandeja. |
| 02/12/2026 | 0.2.2 | Mensagens em linguagem simples e conserto das aspas gravadas | As mensagens do validador, da formatação, dos atalhos pessoais, dos ajustes e do Inserir não usam mais termos técnicos. O botão Corrigir conserta aspas e símbolos gravados como texto (`&ldquo;`) nas edições dos oficiais. |
| 02/12/2026 | 0.2.2 | Editor: listas por linha e aspas coladas | Os botões de lista (1. e •) agem por linha. Colar um texto com aspas curvas e outros símbolos não grava mais `&ldquo;` como texto, e o texto gravado com esse defeito é consertado ao abrir no editor. |

---

## Decisões já tomadas (mude agora, se discordar)

Cada prompt depende destas escolhas. Se mudar alguma, ajuste também o `CLAUDE.md` **antes** de enviar o Marco 1.

1. **Electron + Node.** O Node já está instalado na máquina. O app e o instalador saem do mesmo projeto e nada exige administrador. Contra: o instalador fica com cerca de 100 MB.
2. **Espanso sem modificações, embutido no app.** O app usa a versão portable e não faz fork. Assim não é preciso compilar Rust e as atualizações do Espanso são só trocar a versão.
3. **Fonte dos snippets oficiais = uma pasta.** Pode ser o Google Drive para computador ou uma pasta de rede. A sincronização é uma cópia com validação, e o setor continua funcionando se a pasta ficar indisponível.
   - **Atenção:** confira se o repositório no GitHub está público. Se estiver, qualquer pessoa pode ler o que estiver nele.
   - Os textos oficiais da CDSP devem ficar na pasta compartilhada, não no repositório. Se preferir versionar os textos no git, deixe o repositório privado.
4. **Qualquer pessoa cria os próprios atalhos pessoais; só administradores publicam os oficiais.**
   - **Pessoais:** criados, editados e excluídos pela janela Biblioteca (Marco 5), sem ver YAML. Texto simples ou formatado (Marco 16), sem campos nem escolhas. Ficam no `pessoal.yml` de cada máquina.
   - **Oficiais:** publicados por quem tem permissão de escrita na pasta compartilhada. Podem usar todos os recursos (formulários, escolhas, texto formatado).

---

## Como usar cada prompt

1. Abra uma sessão nova do Claude Code na pasta do projeto e troque o modelo com `/model sonnet`.
2. **Nos marcos 3 a 18**, ative o *plan mode* (Shift+Tab) antes de colar o prompt. Leia o plano que o Sonnet propõe e aprove só se ele bater com os critérios de aceite. É aqui que se evita retrabalho.
3. Cole o prompt do marco **inteiro**.
4. Ao final, confira você mesmo os **critérios de aceite**. Se algum falhar, use o *prompt de correção* no fim deste documento, **na mesma sessão**.
5. Com tudo aprovado, rode `git push`. O Sonnet faz o commit, mas não o push.
6. (Opcional) Numa sessão com Opus, rode `/code-review` antes do push nos marcos 3, 4, 6, 10, 12, 13, 15, 16 e 17.

Se o Sonnet relatar que um fato contradiz o plano, **não improvise**. Por exemplo, se o Espanso portable não puder mudar de pasta. Traga o relatório para uma sessão com Opus e ajuste o plano primeiro.

---

## Marco 1: motor do Espanso e fatos verificados

**Por que primeiro:** todos os marcos seguintes dependem de detalhes do Espanso que precisam ser verificados na prática: comandos, pastas e chaves de configuração.

````text
Leia o CLAUDE.md e o docs/MARCOS.md. Execute o MARCO 1 do docs/MARCOS.md.

Objetivo: preparar o motor (Espanso portable para Windows) e registrar fatos verificados sobre ele. Os próximos marcos usarão SOMENTE o que você registrar.

Entregas:
1. package.json na raiz (name "textcdsp", version "0.1.0", private true, scripts "test": "node --test", "baixar-espanso": "node scripts/baixar-espanso.js"). Sem dependências por enquanto.
2. espanso.lock.json com { "versao", "url", "sha256" } da versão estável mais recente do Espanso portable para Windows x64. Pegue esses dados das releases oficiais em github.com/espanso/espanso. O sha256 deve ser calculado por você sobre o arquivo baixado e conferido com o publicado, se houver.
3. scripts/baixar-espanso.js:
   - baixa a URL do lock e confere o sha256 (aborta com mensagem clara se divergir);
   - extrai em vendor/espanso/ com PowerShell Expand-Archive via child_process (sem dependências npm);
   - é idempotente: se vendor/espanso/VERSAO.txt já tiver a versão do lock, não faz nada.
4. docs/ESPANSO-NOTAS.md respondendo cada pergunta abaixo com: resposta, comando usado para verificar e saída relevante. Marque como VERIFICADO o que você testou de fato e como NÃO VERIFICADO o que só leu na documentação.
   P1. Estrutura de pastas após extrair. Qual é a pasta de configuração no modo portable (onde ficam config/ e match/)? E a pasta de runtime/logs?
   P2. Se eu copiar a pasta inteira para outro lugar (ex.: %TEMP%\teste-espanso), ela continua funcionando com a configuração nova? (Teste de verdade.)
   P3. Comandos exatos para: iniciar o daemon em segundo plano sem janela de console, parar, ver o status e reiniciar. Quais executáveis, argumentos e códigos de saída? Teste cada um a partir do Node com child_process (spawn com windowsHide: true) e registre o comportamento: o processo fica preso? Retorna na hora?
   P4. Qual é o nome do processo em execução (para detectar no tasklist) e como diferenciar uma instância nossa de um Espanso instalado normalmente pelo usuário?
   P5. As chaves show_icon e show_notifications (ou equivalentes) existem nesta versão em config/default.yml? Quais as chaves para desligar o ícone próprio do Espanso e as notificações?
   P6. O Espanso carrega arquivos YAML em subpastas de match/ (ex.: match/oficial/x.yml)? Arquivos iniciados por "_" são ignorados?
   P7. Ao alterar, criar ou apagar um arquivo em match/ com o daemon rodando, ele recarrega sozinho? Em quanto tempo? (Veja no log.)
   P8. Uma chave desconhecida em um match (ex.: "categoria: x") gera erro, aviso ou é ignorada? A chave "label" é aceita?
   P9. Quando um arquivo YAML está inválido, o que acontece com os outros arquivos? Onde o erro aparece (log, CLI)?
   P10. Existe algum comando de CLI que liste os matches carregados ou valide a configuração sem iniciar o daemon?
   Para P5 a P10, use a pasta snippets/ do teste: copie espanso/cdsp.yml para a pasta match do portable extraído.
5. Ao final, pare o daemon e apague as cópias de teste. Deixe só o vendor/ limpo.

Fora do escopo: qualquer código do aplicativo Electron, validador ou interface.

Se alguma resposta tornar inviável a arquitetura do CLAUDE.md (ex.: o portable não pode mudar de pasta), destaque isso no topo do ESPANSO-NOTAS.md com o título "BLOQUEIO" e pare.

Critérios de aceite:
- npm run baixar-espanso roda duas vezes seguidas sem erro (a segunda não baixa de novo).
- docs/ESPANSO-NOTAS.md responde P1 a P10, e P1, P2, P3, P6 e P7 estão VERIFICADAS.
- git status não mostra nada de vendor/.

Commit: "Marco 1: motor Espanso portable e notas verificadas"
````

**Seu teste manual (depois do Sonnet):**

1. Siga as instruções de inicialização que ficaram no `ESPANSO-NOTAS.md`.
2. Coloque o `espanso/cdsp.yml` na pasta `match` do portable.
3. No Google Docs, teste os 6 atalhos do `espanso/LEIAME.md`.

Anote o que falhar. **Siga para o Marco 2 só se a expansão funcionar no Google Docs.**

---

## Marco 2: validador de snippets e biblioteca de exemplo

**Por que:** é a proteção que impede um snippet com erro, publicado na pasta compartilhada, de quebrar o expansor de todo o setor. A sincronização (Marco 4) e a Biblioteca (Marco 5) reutilizam este módulo.

````text
Leia o CLAUDE.md, o docs/MARCOS.md e o docs/ESPANSO-NOTAS.md. Execute o MARCO 2.

Objetivo: um validador puro de bibliotecas de snippets do Espanso, com regras da CDSP, e a biblioteca de exemplo migrada.

Entregas:
1. Dependência: yaml (npm). Nenhuma outra.
2. src/shared/validador.js exportando:
   validarBiblioteca(arquivos) onde arquivos = [{ nome: "medicamentos.yml", conteudo: "<texto>" }]
   retorna { erros: Problema[], avisos: Problema[], snippets: Snippet[] }
   Problema = { arquivo, linha (número ou null), regra (código curto), mensagem (português, acionável) }
   Snippet = { arquivo, categoria (nome do arquivo sem .yml), trigger, label, tipo ("texto" | "formatado" | "formulario" | "escolha" | "data" | "misto"), campos: [{ nome, tipo, opcoes? }], preview (texto puro, até 300 caracteres, com {{var}} trocado por [var]) }
   Use yaml.parseDocument para obter números de linha.
3. Regras de ERRO (código da regra entre parênteses):
   - (yaml) arquivo não é YAML válido;
   - (estrutura) raiz sem lista "matches", ou chaves de raiz fora de: matches, global_vars;
   - (trigger-ausente) match sem "trigger" (string). "triggers", "regex" e "imports" não são permitidos nos oficiais;
   - (trigger-formato) trigger fora do padrão ^/[a-z0-9]{2,30}$;
   - (trigger-duplicado) mesmo trigger em dois matches (inclusive em arquivos diferentes);
   - (trigger-prefixo) um trigger é prefixo de outro (ex.: /cont e /contestacao). Informe os dois;
   - (saida) o match não tem exatamente uma entre replace, html e markdown;
   - (label) match sem "label" (string não vazia). Só se o ESPANSO-NOTAS.md confirmar que label é aceito (P8); caso contrário, troque esta regra por um comentário no código e avise;
   - (var-proibida) variável de tipo shell ou script, ou de qualquer tipo fora de: date, form, choice, echo, random, clipboard;
   - (var-indefinida) {{x}} ou {{x.campo}} usado na saída sem variável x declarada no match ou em global_vars;
   - (form-campo) em var form: campo em params.fields que não aparece como [[campo]] em params.layout; ou {{form.campo}} usado na saída sem [[campo]] no layout;
   - (data) var date sem params.format.
4. Regras de AVISO:
   - (var-nao-usada) variável declarada e não usada;
   - (locale) var date com format contendo %B ou %A sem locale "pt-BR";
   - (texto-vazio) saída vazia (exceto opção de choice com id vazio).
5. validarBiblioteca também aceita um parâmetro opcional { pessoais: [{nome, conteudo}] }. Conflitos de trigger, duplicado ou prefixo, entre pessoais e oficiais viram AVISO com regra "conflito-pessoal", nunca erro.
6. scripts/validar.js: CLI que lê todos os .yml de uma pasta (não recursivo, ignora arquivos iniciados por "_"), chama o validador e imprime:
   arquivo:linha [regra] mensagem
   separando ERROS e AVISOS e terminando com um resumo "N snippets, N erros, N avisos". Sai com código 1 se houver erro. Script npm: "validar": "node scripts/validar.js".
7. test/validador.test.js com pelo menos um teste por regra (o caso que dispara e o que não dispara). Use fixtures em test/fixtures/ ou strings no próprio teste.
8. Migração: mova espanso/cdsp.yml para snippets/exemplos.yml e adicione "label" a cada match. Mova espanso/LEIAME.md para docs/TESTE-MANUAL.md, corrigindo os caminhos citados. Apague a pasta espanso/.

Fora do escopo: Electron, interface, sincronização, leitura de disco dentro de src/shared/.

Critérios de aceite:
- npm test passa.
- npm run validar -- snippets termina com 0 erros.
- Uma pasta temporária com um arquivo contendo /cont e /contestacao faz npm run validar sair com código 1 e mostrar a regra trigger-prefixo com os dois triggers.
- src/shared/validador.js não importa fs, path nem electron.

Commit: "Marco 2: validador de snippets e biblioteca de exemplo"
````

---

## Marco 3: app na bandeja controlando o motor

````text
Leia o CLAUDE.md, o docs/MARCOS.md e o docs/ESPANSO-NOTAS.md. Execute o MARCO 3. Use somente comandos e caminhos do Espanso registrados no ESPANSO-NOTAS.md.

Objetivo: um app Electron sem janela principal, com ícone na bandeja, que prepara, inicia e para o Espanso portable.

Entregas:
1. Dependências: electron (dev). Scripts: "start": "electron .". "main" no package.json aponta para src/main/index.js.
2. src/main/caminhos.js: centraliza todos os caminhos.
   - Motor de origem: em desenvolvimento, vendor/espanso; empacotado, process.resourcesPath/espanso.
   - Dados: app.getPath('userData'), com engine/, cache/ e logs/.
   - Pastas de config e match do motor, conforme o ESPANSO-NOTAS.md.
   Nenhum outro módulo monta caminhos por conta própria.
3. src/main/log.js: logger em logs/app.log (níveis info, aviso, erro; linha com data e hora ISO). Rotação simples: ao passar de 1 MB, renomeia para app.1.log.
4. src/main/config.js: lê e grava config.json com os padrões { fonteSnippets: "", intervaloSyncMin: 15, iniciarComWindows: true, modoAdmin: false }. Mescla com os padrões ao ler (chaves novas aparecem sozinhas). Grava de forma atômica (arquivo .tmp + rename).
5. src/main/motor.js:
   - preparar(): se engine/ não existe ou a versão em engine/VERSAO.txt difere da origem, copia a origem para engine/ preservando match/pessoal.yml, se existir. Sempre regrava config/default.yml com: ícone e notificações próprias do Espanso desligados (chaves do P5). Cria match/oficial/ e match/pessoal.yml (com comentário explicando como criar um atalho pessoal e um exemplo comentado) se não existirem. Remove o base.yml padrão do Espanso, se houver.
   - iniciar(), parar(), status() retornando "ativo" | "parado" | "erro".
   - detectarOutroEspanso(): true se houver processo do Espanso rodando fora da nossa pasta engine/ (critério do P4).
   - Copie snippets/exemplos.yml para match/oficial/exemplos.yml SOMENTE quando match/oficial/ estiver vazia. É provisório até o Marco 4.
6. src/main/bandeja.js e src/main/index.js:
   - Trava de instância única (requestSingleInstanceLock).
   - Na inicialização: preparar(). Se detectarOutroEspanso(), mostra dialog avisando que o Espanso já instalado precisa ser fechado ou desinstalado e não inicia o nosso. Senão, iniciar().
   - Ícone na bandeja (assets/icone.ico: gere um ícone simples com as letras "TC", 16/32/256 px) com tooltip "TextCDSP - ativo" ou "pausado" ou "erro".
   - Menu: linha de status (desabilitada); Pausar/Retomar; "Atualizar snippets" (desabilitado, rótulo "(em breve)"); "Abrir biblioteca" (desabilitado, "(em breve)"); "Abrir meus snippets pessoais" (abre pessoal.yml no editor padrão via shell.openPath); "Abrir pasta de logs"; separador; Sair.
   - Sair e before-quit param o motor. Se o app fechar de forma inesperada, na próxima inicialização ele deve encerrar um motor órfão da nossa pasta antes de iniciar.
   - iniciarComWindows: aplicar via app.setLoginItemSettings na inicialização.
   - Status verificado a cada 30 s. Se cair sozinho, tenta reiniciar 1 vez e depois mostra "erro" no tooltip.
7. Testes: test/config.test.js (mescla de padrões, gravação atômica) usando uma pasta temporária. O motor e a bandeja não precisam de teste automatizado.

Fora do escopo: sincronização, janelas (Biblioteca, configurações), instalador.

Critérios de aceite (rode e relate cada um):
- npm start: o ícone aparece, o status fica "ativo" e o Espanso não mostra ícone próprio.
- Com o app rodando, digitar /hoje em qualquer campo de texto expande (peça ao usuário para confirmar este item).
- Pausar faz /hoje parar de expandir; Retomar volta a funcionar.
- Sair encerra o motor: nenhum processo do Espanso fica no tasklist.
- Matar o processo do Electron pelo Gerenciador de Tarefas e rodar npm start de novo: não ficam dois motores.
- Editar pessoal.yml com um atalho novo: ele funciona sem reiniciar o app.
- npm test passa.

Commit: "Marco 3: app na bandeja controlando o motor"
````

---

## Marco 4: sincronização e tela de configurações

````text
Leia o CLAUDE.md, o docs/MARCOS.md e o docs/ESPANSO-NOTAS.md. Execute o MARCO 4.

Objetivo: manter match/oficial/ igual à pasta-fonte compartilhada, sem nunca aplicar uma versão inválida, e uma janela de configurações.

Entregas:
1. src/main/sincronizacao.js com sincronizar(), que:
   a. Lê config.fonteSnippets. Se vazio: status "nao-configurado".
   b. Lê todos os .yml da fonte (não recursivo; ignora "_*" e a subpasta _historico). Fonte inacessível: status "offline", mantém o que está em uso e registra no log.
   c. Calcula um hash (sha256 do conjunto nome+conteúdo, em ordem). Igual ao último aplicado: nada a fazer, status "atualizado".
   d. Valida com validarBiblioteca(oficiais, { pessoais: [pessoal.yml] }). Com erro: NÃO aplica, status "erro-na-fonte", guarda os erros para exibição e registra no log. Mostra uma Notification do sistema só quando o hash com erro for novo (sem repetir a cada ciclo).
   e. Se for válido, aplica de forma atômica: escreve em match/oficial.novo/, renomeia match/oficial/ para match/oficial.antigo/, renomeia oficial.novo para oficial e apaga oficial.antigo. Se algo falhar no meio, restaura o antigo. Copia o mesmo conteúdo para cache/ultima-valida/ e grava estado.json com { hash, aplicadoEm, totalSnippets, avisos }.
   f. Na inicialização, se match/oficial/ estiver vazia e houver cache/ultima-valida/, restaura dele antes de tudo.
   g. Retorna { status, aplicadoEm, totalSnippets, erros, avisos }.
   Remova o comportamento provisório do Marco 3 que copiava snippets/exemplos.yml.
2. Agendamento: sincroniza na inicialização, a cada config.intervaloSyncMin minutos e pelo item de menu "Atualizar snippets" (agora habilitado). Sem execuções simultâneas (se uma estiver rodando, ignora o novo pedido).
3. Menu da bandeja: linha de status de sincronização (desabilitada), com textos exatos:
   - "Snippets atualizados (dd/mm hh:mm)"
   - "Sem conexão com a pasta, usando versão de dd/mm hh:mm"
   - "Erro na pasta de snippets, veja detalhes"
   - "Pasta de snippets não configurada"
   Mais o item "Configurações...".
4. Janela de configurações (src/renderer/configuracoes/ + src/preload/configuracoes.js):
   - Campo da pasta-fonte com botão "Escolher..." (dialog.showOpenDialog, openDirectory) e botão "Testar", que valida a pasta e mostra quantos snippets, erros e avisos ela tem, com a lista de problemas.
   - Intervalo de sincronização (5 a 120 min), "Iniciar com o Windows", "Modo administrador" (por enquanto só grava o valor).
   - Seção "Situação": status atual, data da última atualização, total de snippets e a lista de erros/avisos da última sincronização (arquivo:linha e mensagem).
   - Salvar grava o config.json e dispara uma sincronização.
   - Abre sozinha na primeira execução se a fonte não estiver configurada.
   - Visual simples e limpo, fonte do sistema, sem bibliotecas de interface.
   - IPC: canais nomeados "config:ler", "config:salvar", "fonte:escolher", "fonte:testar", "sync:estado", "sync:agora". Nada além disso exposto ao renderer.
5. Testes: test/sincronizacao.test.js com pastas temporárias. Cubra: fonte válida aplicada; fonte com erro não aplicada e o anterior mantido; fonte inacessível; hash igual não reaplica; arquivo removido na fonte é removido em oficial/; restauração a partir do cache. Para testar sem Electron, separe a lógica de disco em funções que recebem os caminhos por parâmetro.

Fora do escopo: janela Biblioteca, editor, instalador, aviso de nova versão.

Critérios de aceite:
- npm test passa.
- Configurar uma pasta local com snippets/exemplos.yml: em até 10 s, /hoje funciona e o menu mostra "Snippets atualizados".
- Introduzir um erro de propósito na fonte (/cont e /contestacao) e clicar "Atualizar snippets": aparece a notificação, o status vira "Erro na pasta...", e /hoje e /cont continuam funcionando com a versão anterior.
- Renomear a pasta-fonte: o status vira "Sem conexão..." e os atalhos continuam funcionando.
- Fechar o app, apagar match/oficial/ e abrir de novo: os atalhos voltam a partir do cache.

Commit: "Marco 4: sincronização com pasta compartilhada e configurações"
````

---

## Marco 5: janela Biblioteca e atalhos pessoais

````text
Leia o CLAUDE.md, o docs/MARCOS.md e o docs/ESPANSO-NOTAS.md. Execute o MARCO 5.

Objetivo: uma janela onde qualquer pessoa encontra um snippet, vê o que ele faz e copia o texto quando não quiser ou não puder usar o atalho; e onde cria, edita e exclui os próprios atalhos pessoais de texto simples, sem ver YAML.

Entregas:
1. src/renderer/biblioteca/ + src/preload/biblioteca.js. Abre pelo menu da bandeja ("Abrir biblioteca", agora habilitado) e com clique duplo no ícone da bandeja. Uma única janela (se já estiver aberta, foca nela).
2. Dados: a lista de Snippet vem de validarBiblioteca, aplicada sobre match/oficial/ e pessoal.yml. Os pessoais aparecem marcados como "Pessoal". IPC: "biblioteca:listar", "biblioteca:copiar", "pessoal:salvar", "pessoal:excluir" e "pessoal:abrir-arquivo". Nada além disso.
3. Layout: à esquerda, busca + lista; à direita, os detalhes.
   - Busca instantânea (sem botão) em trigger, label, preview e categoria; sem diferenciar maiúsculas nem acentos.
   - Filtro por categoria (lista suspensa com "Todas" + categorias + "Pessoal").
   - Cada item da lista mostra o trigger em fonte monoespaçada, o label e a categoria.
   - Detalhes: trigger, label, tipo, campos do formulário (nome, tipo e opções) e o preview completo.
   - Botão "Copiar atalho": copia o trigger.
   - Botão "Copiar texto": copia a saída com os campos trocados por [nome_do_campo] e as datas já resolvidas para hoje. Para html, copia como HTML + texto puro no clipboard (clipboard.write com html e text), para colar formatado no Google Docs.
   - Atalhos de teclado: Ctrl+F foca a busca; setas navegam; Enter copia o texto; Esc fecha.
   - Rodapé: "N snippets, atualizado em dd/mm hh:mm".
   - A lista se atualiza sozinha quando uma sincronização aplicar uma versão nova (evento IPC "biblioteca:mudou").
4. Para resolver as datas em "Copiar texto", implemente em src/shared/ uma função pura que formate as datas do Espanso (%d, %-d, %m, %Y, %B, %A, %H, %M) em pt-BR, com teste.
5. Atalhos pessoais de texto simples:
   - Botão "Novo atalho pessoal" acima da lista. Abre, no painel da direita, um formulário com três campos: Atalho (ex.: /ola), Nome (vira o label) e Texto (área de várias linhas). Botões "Salvar" e "Cancelar".
   - Nos detalhes de um snippet pessoal "editável", aparecem "Editar" e "Excluir" (com confirmação). Editável = tem só trigger, label e replace, sem vars. Os pessoais que não são editáveis (escritos à mão com variáveis) mostram o aviso "Este atalho foi criado direto no arquivo" e o botão "Abrir arquivo" (pessoal:abrir-arquivo). Snippets oficiais nunca mostram Editar nem Excluir.
   - Validação no formulário, com a mensagem ao lado do campo e sem fechar o formulário:
     * atalho no padrão ^/[a-z0-9]{2,30}$ (normalize para minúsculas; se faltar a barra inicial, acrescente);
     * nome e texto não vazios;
     * o texto não pode conter "{{" nem "}}" (o Espanso interpretaria como variável);
     * rode validarBiblioteca com a biblioteca inteira simulada após a mudança (oficiais + pessoais). Qualquer trigger-duplicado ou trigger-prefixo que envolva o atalho novo BLOQUEIA o salvamento, mesmo quando o conflito é com um oficial. A mensagem cita o outro atalho e de onde ele vem ("já existe o atalho oficial /cont").
   - Gravação: implemente em src/shared/pessoais.js uma função pura aplicarAlteracaoPessoal(conteudoYaml, operacao), onde operacao = { tipo: "criar" | "editar" | "excluir", triggerOriginal?, trigger?, label?, texto? }, que devolve o novo conteúdo. Use yaml.parseDocument e altere só o match afetado, preservando comentários, ordem e os matches escritos à mão. Precisa funcionar com o pessoal.yml inicial do Marco 3 (só comentários, sem "matches"). Para o texto, use bloco literal (|-) do YAML quando houver quebra de linha.
   - Se o pessoal.yml atual não for YAML válido (editado à mão com erro), NÃO grava. Mostra "Seu arquivo de atalhos pessoais tem um erro na linha N" com o botão "Abrir arquivo".
   - No processo principal: leia, aplique, grave de forma atômica (.tmp + rename) e emita "biblioteca:mudou". O Espanso recarrega sozinho (P7 do ESPANSO-NOTAS.md); não reinicie o motor.
   - Antes de cada gravação, mantenha uma cópia em pessoal.yml.bak (só a última).
6. Testes: test/pessoais.test.js cobrindo: criar no arquivo inicial só com comentários; criar com matches existentes; editar mudando o trigger; excluir; preservação de comentários e de um match escrito à mão com vars; texto com várias linhas, aspas, dois-pontos e acentos (o resultado tem que ser lido de volta pelo validador com o mesmo texto).

Fora do escopo: criar ou editar snippets oficiais; snippets pessoais com campos, escolhas, datas ou formatação.

Critérios de aceite:
- npm test passa.
- Buscar "preliminar" (sem acento ou com acento) encontra /prelim.
- "Copiar texto" de /fmt e colar no Google Docs mantém negrito e lista numerada.
- Publicar um snippet novo na pasta-fonte e clicar "Atualizar snippets": ele aparece na Biblioteca aberta sem reabrir a janela.
- Criar o atalho pessoal /ola com um texto de 3 linhas com acentos: em até 5 s ele funciona no Google Docs, sem reiniciar o app, e as quebras de linha saem corretas.
- Editar /ola para /saudacao: /ola para de funcionar e /saudacao funciona.
- Tentar criar /contestacao (com /cont oficial existente): o salvamento é bloqueado com a mensagem citando /cont.
- Escrever à mão no pessoal.yml um match com var date e criar outro atalho pela janela: o escrito à mão continua no arquivo, com seus comentários.
- Excluir /saudacao: ele some da lista e para de funcionar.

Commit: "Marco 5: janela Biblioteca e atalhos pessoais"
````

---

## Marco 6: instalador (o executável)

````text
Leia o CLAUDE.md e o docs/MARCOS.md. Execute o MARCO 6.

Objetivo: gerar dist/TextCDSP-Setup-<versao>.exe, que instala por usuário, sem administrador, e deixa tudo funcionando.

Entregas:
1. Dependência dev: electron-builder. Script "dist": roda baixar-espanso e depois electron-builder --win nsis.
2. Configuração do electron-builder no package.json:
   - appId "textcdsp.cdsp", productName "TextCDSP";
   - win.target nsis x64, ícone assets/icone.ico;
   - nsis: oneClick true, perMachine false, allowElevation false, createDesktopShortcut false, createStartMenuShortcut true, runAfterFinish true, artifactName "TextCDSP-Setup-${version}.exe";
   - extraResources: vendor/espanso → espanso;
   - files: só src/, assets/, package.json e snippets/exemplos.yml (nada de test/, docs/, scripts/, vendor/).
3. Desinstalação: script NSIS customizado (build/installer.nsh, via nsis.include) que, antes de remover os arquivos, encerra o motor que roda a partir de %APPDATA%\TextCDSP\engine (mesmo critério do P4) e o próprio TextCDSP. Os dados em %APPDATA%\TextCDSP NÃO são apagados (preserva pessoal.yml).
4. Atualização por cima: instalar uma versão nova com o app aberto deve fechar o app, atualizar e reabrir. Na primeira execução da versão nova, motor.preparar() troca o motor se a versão do Espanso mudou, preservando pessoal.yml.
5. Licenças: THIRD_PARTY_NOTICES.txt (incluído no pacote) com o aviso da GPL-3 do Espanso, a versão usada e o link para o código-fonte correspondente à release. Item "Sobre o TextCDSP" no menu da bandeja: dialog com a versão do app, a versão do Espanso e um botão que abre o THIRD_PARTY_NOTICES.
6. docs/INSTALACAO.md para os usuários do setor, curto e em linguagem simples:
   - como instalar e o que fazer no aviso do SmartScreen ("Mais informações" > "Executar assim mesmo");
   - como configurar a pasta;
   - como criar um atalho pessoal;
   - como desinstalar.

Fora do escopo: assinatura digital do executável, aviso de nova versão.

Critérios de aceite (relate cada um; os que exigem outro usuário do Windows, peça para eu testar):
- npm run dist gera o .exe sem erros.
- Instalar com um usuário SEM permissão de administrador: nenhum pedido de elevação; ícone na bandeja; atalhos funcionando após configurar a pasta.
- Reiniciar o Windows: o app inicia sozinho.
- Instalar a mesma versão por cima com o app aberto: termina sem erro de "arquivo em uso".
- Desinstalar: nenhum processo do Espanso ou do TextCDSP sobra; %APPDATA%\TextCDSP\engine\...\pessoal.yml continua lá.
- O tamanho do .exe está informado no relatório.

Commit: "Marco 6: instalador NSIS por usuário"
````

**Depois do Marco 6, antes de distribuir:**

- Leve o `.exe` à TI da PGE. Executáveis sem assinatura digital costumam ser barrados pelo antivírus ou pelo SmartScreen. Pergunte se a TI pode assiná-lo com o certificado do órgão ou liberar a instalação.
- Ferramentas que leem o teclado (como o Espanso) também costumam exigir liberação.

---

## Marco 7: aviso de nova versão e piloto

````text
Leia o CLAUDE.md e o docs/MARCOS.md. Execute o MARCO 7.

Objetivo: avisar os usuários quando houver um instalador novo na pasta compartilhada, sem atualização silenciosa.

Entregas:
1. Convenção: a pasta-fonte pode ter a subpasta _instalador/ com versao.json { "versao": "0.2.0", "arquivo": "TextCDSP-Setup-0.2.0.exe", "notas": "texto curto" } e o .exe.
2. A cada sincronização, se _instalador/versao.json tiver uma versão maior que app.getVersion() (comparação semver; escreva a função em src/shared/ com teste, sem dependência), mostra uma Notification "Nova versão do TextCDSP disponível" uma vez por versão. O menu da bandeja ganha o item "Instalar versão X.Y.Z", que executa o .exe da pasta (shell.openPath) e encerra o app em seguida.
3. scripts/publicar.js (npm run publicar -- <pasta-fonte>): copia dist/TextCDSP-Setup-<versao>.exe para <pasta-fonte>/_instalador/ e grava o versao.json, pedindo as notas pelo terminal. Recusa se o .exe da versão atual do package.json não existir.
4. docs/PILOTO.md: checklist de piloto com 2 a 3 pessoas por uma semana. Itens: instalação, primeira configuração, uso no Google Docs, comportamento offline, atualização de snippets, atualização do app, onde estão os logs e o que coletar em caso de problema.

Critérios de aceite:
- npm test passa.
- Com o app na versão 0.1.0, publicar uma 0.1.1 numa pasta-fonte de teste: a notificação aparece uma vez e "Instalar versão 0.1.1" atualiza e reabre o app.

Commit: "Marco 7: aviso de nova versão e roteiro de piloto"
````

---

## Marco 8 (opcional): editor visual de snippets

> **Nota (01/12/2026):** editar e remover snippets oficiais, para qualquer pessoa e só no próprio computador, passou para o **Marco 17**, sem modo administrador. Este marco só vale se um dia a equipe quiser **criar** oficiais novos pelo programa.

Faça este marco só se, depois do piloto, editar YAML for um obstáculo para quem administra os snippets **oficiais**. Os atalhos pessoais de texto simples já existem desde o Marco 5. Até lá, os oficiais podem ser escritos pedindo ao Claude (ver Trilha C).

````text
Leia o CLAUDE.md e o docs/MARCOS.md. Execute o MARCO 8.

Objetivo: no modo administrador, criar e editar snippets oficiais sem escrever YAML, com todos os tipos.

Entregas:
1. Na Biblioteca, se config.modoAdmin for true: botões "Novo oficial", "Editar" e "Excluir" nos snippets oficiais. Reaproveite o formulário e a lógica de src/shared/pessoais.js do Marco 5, generalizando a função para qualquer tipo de match em vez de duplicá-la. Os atalhos pessoais continuam só com texto simples.
2. Formulário de edição por tipo:
   - texto: trigger, label, categoria (arquivo) e texto;
   - formatado: editor com negrito, itálico, sublinhado, lista numerada e com marcadores, gerando HTML limpo (somente p, b, i, u, ol, ul, li, br);
   - formulário: texto com botão "Inserir campo" (nome + tipo: texto curto, texto longo, lista de opções) e "Inserir data";
   - escolha: lista de pares (rótulo curto, texto inserido).
   Mostra uma prévia ao lado.
3. Gravação:
   - Edite o YAML com yaml.parseDocument, alterando só o match afetado e preservando comentários e a ordem dos demais.
   - Antes de gravar, rode validarBiblioteca com a biblioteca inteira simulada após a mudança. Com erro, mostra os erros e não grava.
   - Concorrência: guarde o hash do arquivo ao abrir; se mudou na fonte até o momento de salvar, recusa com "Outra pessoa alterou este arquivo, recarregue".
   - Antes de sobrescrever, copie o arquivo para <fonte>/_historico/AAAA-MM-DD_HHMMSS_<arquivo>.yml.
   - Após gravar, dispara sincronizar().
4. Testes da função generalizada (inclusão, edição e exclusão de cada tipo, preservação de comentários). Os testes de test/pessoais.test.js do Marco 5 continuam passando sem alteração.

Critérios de aceite:
- npm test passa.
- Criar no editor um snippet de cada tipo: todos funcionam no Google Docs depois de "Atualizar snippets".
- Tentar criar /contestacao existindo /cont: o editor mostra o erro de prefixo e não grava.
- Comentários existentes no arquivo YAML continuam lá após uma edição.

Commit: "Marco 8: editor de snippets no modo administrador"
````

---

## Marcos 9 a 12: melhorias pedidas depois do Marco 6

### Decisões já tomadas (26/11/2026)

1. **Pastas só nos snippets oficiais.** As subpastas da pasta compartilhada viram pastas na Biblioteca. Os pessoais continuam em `pessoal.yml`, numa pasta "Pessoal".
2. **O atalho sempre começa com um caractere especial de uma lista fixa: `/ ; ! # = +`.** O `/` continua valendo, então nenhum atalho existente precisa mudar.
   - **Ficam fora da lista:**
     - letras, números e espaço;
     - teclas mortas do teclado ABNT2 e do US-Internacional (`´ ` ~ ^ ¨ ' "`), que ficam esperando a tecla seguinte;
     - caracteres comuns dentro de palavras, números e endereços (`- . , : _ & ? %`);
     - `@`, que abre o menu de menções do Google Docs;
     - `\` (caminhos de arquivo) e `*` (formatação automática).
   - O `/` tem um problema conhecido: ao digitar um endereço como `site.com/prazo`, o `/prazo` expande. Trocar o `/` dos oficiais existentes é uma decisão de conteúdo, fora destes marcos.
   - **Revisto em 27/11/2026:** `-` e `\` **entraram na lista** (agora `/ ; ! # = + - \`), a pedido, porque 112 dos 148 atalhos antigos do Text Blaze começam por eles (54 por `-`, os nomes da equipe, e 58 por `\`, triagem e ofícios) e a equipe os digita todo dia. Os riscos acima continuam valendo para os dois: o `-` pode disparar no meio de uma palavra com hífen, e o `\` em caminhos de arquivo.
3. **Uma janela só, com menu lateral: Biblioteca e Configurações.** Minimizada, ela vira um ícone pequeno, flutuante e arrastável. Um clique no ícone reabre a janela.
4. **"Inserir" só para atalhos de texto simples** (sem campos, escolhas, datas nem formatação). Os outros continuam com "Copiar texto" ou com o próprio atalho.
5. **Snippets oficiais embutidos no programa; pasta compartilhada desativada (27/11/2026).** Os 148 snippets antigos do Text Blaze foram convertidos (`node scripts/converter-textblaze.js <arquivo.json>`) para a pasta `snippets-oficiais` do projeto, que vai dentro do instalador (`extraResources`) e é a fonte dos oficiais quando não há pasta configurada. Cada pasta antiga do Text Blaze virou um arquivo, e a Biblioteca o mostra como uma pasta que abre e fecha. A opção de escolher uma pasta compartilhada saiu das Configurações, mas o código dela continua no projeto, **comentado e marcado com `[PASTA-COMPARTILHADA-DESATIVADA]`**, e a pasta configurada, se um dia voltar, tem precedência sobre a embutida. Consequências: o aviso de nova versão (Marco 7) fica parado (ele lê a pasta compartilhada), e trocar um snippet exige instalador novo. A pasta `snippets-oficiais` fica **fora do git** (nomes da equipe, roteiros internos e prompts), por decisão sua.

Antes de cada marco, confira se o `CLAUDE.md` ainda bate com estas decisões. Os marcos 11 e 12 o atualizam no que for preciso.

---

## Marco 9: atalhos iniciados por caractere especial

**Por que primeiro:** é uma mudança pequena e pura no validador. Os marcos seguintes, a Trilha C e o formulário de atalhos pessoais dependem dela.

````text
Leia o CLAUDE.md, o docs/MARCOS.md (inclusive "Marcos 9 a 12: decisões já tomadas") e o docs/ESPANSO-NOTAS.md. Execute o MARCO 9.

Objetivo: o atalho passa a poder começar com qualquer caractere de uma lista fixa de caracteres especiais (/ ; ! # = +), e nunca com outra coisa. Os atalhos que começam com "/" continuam válidos.

Entregas:
1. src/shared/validador.js:
   - exporte PREFIXOS_TRIGGER = ['/', ';', '!', '#', '=', '+']. É a única lista: nenhum outro módulo repete esses caracteres.
   - monte PADRAO_TRIGGER a partir dela: um caractere da lista seguido de 2 a 30 letras minúsculas sem acento ou números. Escape os caracteres ao montar a expressão regular.
   - a mensagem da regra trigger-formato passa a citar os caracteres permitidos (ex.: "comece com um destes caracteres: / ; ! # = +, seguido de 2 a 30 letras minúsculas sem acento ou números").
   - trigger-duplicado e trigger-prefixo não mudam. Atalhos com caracteres iniciais diferentes nunca conflitam (/cont e ;cont convivem).
2. src/shared/pessoais.js (formulário de atalho pessoal):
   - normalizarTrigger: se o atalho começar com letra ou número, acrescenta "/" (como hoje). Se começar com um caractere especial fora da lista, não acrescenta nada, e a validação recusa.
   - a mensagem de erro do campo cita os caracteres permitidos.
3. Janela Biblioteca: o texto de ajuda e o exemplo do campo Atalho mostram a lista (ex.: "/ola ou ;ola").
4. docs/ESPANSO-NOTAS.md, nova pergunta "P11. Atalhos iniciados por ; ! # = +":
   - use uma cópia do motor, como no roteiro de teste manual do fim do arquivo, com um match por caractere da lista;
   - registre o resultado de `espansod.exe match list -j` (VERIFICADO);
   - a expansão ao digitar fica NÃO VERIFICADO até o teste manual do critério de aceite;
   - se algum caractere não carregar, tire-o da lista e explique na resposta.
5. Testes:
   - test/validador.test.js: um caso válido para cada caractere da lista; casos inválidos para letra, número, espaço, "@", "-", ".", "´", "~", "^" e "'". O prefixo entre atalhos com o mesmo caractere inicial (;cont e ;contestacao) dá erro; /cont e ;cont juntos não dão.
   - test/pessoais.test.js: "ola" vira "/ola"; ";ola" fica igual; "@ola" é recusado com a mensagem que cita a lista.
6. Documentação:
   - na Trilha C deste MARCOS.md, troque "Trigger no padrão /[a-z0-9]{2,30}" pela regra nova;
   - em docs/INSTALACAO.md, na parte do atalho pessoal, explique os caracteres permitidos.

Fora do escopo: trocar o "/" dos atalhos existentes; caractere inicial configurável; mudar as demais regras do validador.

Critérios de aceite:
- npm test passa.
- npm run validar -- snippets continua com 0 erros.
- Pasta temporária com ;cont e ;contestacao: npm run validar sai com código 1 e mostra trigger-prefixo. Com /cont e ;cont: 0 erros.
- Pasta com @cont ou cont: erro trigger-formato, com a lista de caracteres na mensagem.
- Criar pela Biblioteca os atalhos pessoais ;ola, !ola, #ola, =ola e +ola: cada um funciona no Google Docs (peça ao usuário para confirmar). O que não expandir sai da lista e é registrado na P11.
- Tentar criar @ola: o formulário recusa e cita os caracteres permitidos.
- Buscar ";ola" na Biblioteca encontra o atalho.

Commit: "Marco 9: atalhos iniciados por caractere especial"
````

---

## Marco 10: pastas nos snippets oficiais

**Por que:** com muitos snippets, uma lista plana de arquivos fica difícil de navegar. O Espanso já carrega subpastas de `match/` (P6), então o motor não muda: muda o que a sincronização copia e como a Biblioteca mostra.

````text
Leia o CLAUDE.md, o docs/MARCOS.md (inclusive "Marcos 9 a 12: decisões já tomadas") e o docs/ESPANSO-NOTAS.md (principalmente P6 e P7). Execute o MARCO 10.

Objetivo: a pasta compartilhada pode ter subpastas (ex.: Medicamentos/contestacao.yml, Medicamentos/Recursos/agravo.yml). A sincronização reproduz a árvore em match/oficial/ e a Biblioteca mostra os snippets em pastas que abrem e fecham.

Entregas:
1. Leitura (src/main/sincronizacao.js, lerFonte):
   - passa a ler as subpastas recursivamente (com uma trava de segurança de 10 níveis);
   - ignora arquivos iniciados por "_", pastas iniciadas por "_" ou "." (como _historico e o _instalador do Marco 7) e o que não for .yml;
   - o "nome" de cada arquivo passa a ser o caminho relativo com "/" (ex.: "Medicamentos/contestacao.yml"), também no Windows;
   - o limite de 3 níveis NÃO é aplicado aqui, e sim no validador (entrega 4), para a regra ficar num lugar só;
   - mantenha o tempo máximo de leitura que já existe;
   - o hash usa o caminho relativo. Na primeira sincronização depois da atualização do app, os snippets são reaplicados uma vez (registre isso no log, é esperado).
2. Aplicação (substituirPasta e restaurarDoCache): cria as subpastas ao gravar em staging e em cache/ultima-valida/. temArquivosYml passa a procurar também nas subpastas. Um arquivo movido de pasta na fonte sai do lugar antigo (a troca da pasta inteira já garante isso; cubra com teste).
3. scripts/validar.js passa a usar a mesma lerFonte, para que a regra de quais arquivos entram seja uma só. O resumo continua igual.
4. src/shared/validador.js:
   - Snippet ganha "pasta": o caminho da pasta, com "" na raiz. "categoria" passa a ser o caminho sem a extensão (ex.: "Medicamentos/contestacao").
   - nova regra de ERRO (caminho-profundo): arquivo em mais de 3 níveis de subpastas, citando o caminho. Como todo erro, impede a aplicação;
   - nada de path nem fs: trate o caminho como texto.
   - Os erros já citam "arquivo" com o caminho relativo; confira as mensagens de trigger-duplicado e trigger-prefixo entre pastas diferentes.
5. src/shared/arvore.js (puro, carregável por <script> na janela como o busca.js), com montarArvore(snippets):
   - devolve nós { tipo: "pasta" | "arquivo", nome, caminho, filhos, total };
   - cada arquivo é um nó, com os snippets dele como filhos;
   - ordem pt-BR; a pasta "Pessoal" sempre por último.
   - Teste em test/arvore.test.js.
6. Biblioteca (src/main/biblioteca.js e src/renderer/biblioteca/):
   - a lista vira uma árvore: pastas e arquivos com seta para abrir e fechar e o total de snippets ao lado. Os snippets ficam dentro do arquivo deles. Arquivos da raiz aparecem como hoje, no primeiro nível. Os pessoais ficam na pasta "Pessoal".
   - a lista suspensa "Categoria" sai.
   - a busca continua instantânea. Com texto na busca, a árvore vira uma lista plana dos resultados, cada um com o caminho ("Medicamentos › contestacao"). Buscar o nome de uma pasta encontra os snippets dela.
   - o estado aberto/fechado das pastas é lembrado enquanto o app estiver aberto (inclusive quando a lista é relida por "biblioteca:mudou"). Começa tudo fechado.
   - teclado: setas para cima e para baixo percorrem os itens visíveis; seta para a direita abre a pasta; seta para a esquerda fecha ou volta para a pasta de cima; Enter num snippet copia o texto, como hoje; Enter numa pasta abre ou fecha.
   - os detalhes mostram "Pasta: Medicamentos › contestacao".
7. Documentação:
   - na Trilha C deste MARCOS.md, o destino passa a ser <pasta-fonte>/<pasta>/<categoria>.yml (até 3 níveis);
   - em docs/INSTALACAO.md, uma seção curta "Para quem administra a pasta compartilhada": subpastas, limite de 3 níveis e o que é ignorado.
8. Testes em test/sincronizacao.test.js, com pastas temporárias:
   - árvore com raiz e 2 níveis aplicada igual;
   - _historico e _pasta ignoradas;
   - arquivo no 4º nível bloqueia a aplicação e mantém o anterior;
   - arquivo movido de pasta;
   - restauração do cache com subpastas;
   - o hash muda quando só o caminho muda.

Fora do escopo: pastas nos atalhos pessoais; criar, renomear ou mover pastas pelo app; mudanças no motor.

Critérios de aceite:
- npm test passa.
- Pasta-fonte de teste com exemplos.yml na raiz, Medicamentos/contestacao.yml, Medicamentos/Recursos/agravo.yml e _historico/velho.yml: npm run validar -- <pasta> conta só os snippets dos três primeiros.
- Configurar essa pasta no app: em até 10 s, match/oficial/ tem a mesma árvore (sem _historico) e os atalhos de todos os níveis funcionam no Google Docs.
- /cont na raiz e /contestacao em Medicamentos/: a sincronização não aplica, e a mensagem cita os dois caminhos.
- Um arquivo em A/B/C/D/x.yml: erro caminho-profundo, a versão anterior continua em uso.
- A Biblioteca mostra a árvore, abre e fecha pastas pelo mouse e pelo teclado, e a busca mostra o caminho de cada resultado.
- Fechar o app, apagar match/oficial/ e abrir de novo: a árvore volta do cache.

Commit: "Marco 10: pastas nos snippets oficiais"
````

---

## Marco 11: janela única com menu lateral e ícone flutuante

**Por que:** hoje Biblioteca e Configurações são duas janelas separadas. Juntas, ficam num só lugar, que se recolhe num ícone pequeno sempre à mão. O Marco 12 usa esse ícone.

````text
Leia o CLAUDE.md, o docs/MARCOS.md (inclusive "Marcos 9 a 12: decisões já tomadas") e o docs/ESPANSO-NOTAS.md. Execute o MARCO 11.

Objetivo: substituir as janelas Biblioteca e Configurações por uma janela principal com menu lateral. Ao ser minimizada, ela vira um ícone pequeno, flutuante, sempre visível e arrastável, que reabre a janela com um clique.

Entregas:
1. Janela principal:
   - src/main/janelaPrincipal.js, src/renderer/principal/ e src/preload/principal.js substituem janelaBiblioteca.js, janelaConfiguracoes.js, src/renderer/biblioteca/, src/renderer/configuracoes/ e os dois preloads, que são apagados.
   - Uma única janela, título "TextCDSP", cerca de 1100x720, mínimo de 860x560.
   - Mesmas regras de segurança de hoje: contextIsolation, sandbox, sem navegação, sem novas janelas, sem permissões e IPC aceito só da própria janela.
2. Menu lateral à esquerda, com os itens "Biblioteca" e "Configurações" e o item ativo destacado. No rodapé do menu:
   - o texto de status da sincronização (o mesmo da bandeja);
   - o botão "Minimizar para ícone".
   As seções são só escondidas e mostradas, nunca recriadas: trocar de seção não perde o que foi digitado.
3. Conteúdo das seções:
   - a Biblioteca e as Configurações continuam com tudo o que fazem hoje (inclusive a árvore do Marco 10 e os atalhos pessoais do Marco 5);
   - reaproveite os scripts atuais como arquivos separados carregados por <script> (ex.: principal/biblioteca.js, principal/configuracoes.js), sem bundler e sem framework;
   - unifique o CSS que for igual.
4. IPC:
   - os canais existentes mantêm os nomes: biblioteca:*, pessoal:*, config:*, fonte:*, sync:*;
   - novos: "janela:secao" (do processo principal para a página: abre numa seção) e "janela:minimizar-para-icone" (da página para o processo principal).
   - Nada além disso.
5. Quem abre o quê:
   - bandeja "Abrir biblioteca" e clique duplo no ícone da bandeja: seção Biblioteca;
   - bandeja "Configurações...", clique na notificação de erro e primeira execução sem pasta configurada: seção Configurações;
   - abrir o TextCDSP de novo pelo menu Iniciar (second-instance): mostra a janela, em vez de só registrar no log.
   Se a janela já existir, ela vem para a frente na seção pedida. Nunca existem duas.
6. Ícone flutuante (src/main/iconeFlutuante.js, src/renderer/icone/, src/preload/icone.js):
   - BrowserWindow de 48x48: sem moldura, fundo transparente, redondo, sem redimensionar, sempre por cima, fora da barra de tarefas e do Alt+Tab, focusable: false (não tira o foco do programa em que a pessoa está digitando). Mostre com showInactive().
   - Visual: o ícone "TC" do app (gere um PNG com o scripts/gerar-icone.js, se ainda não houver). Levemente transparente; opaco ao passar o mouse. Dica: "TextCDSP: clique para abrir, arraste para mover".
   - Arrastar: implemente com pointerdown/pointermove/pointerup e setPointerCapture, enviando a posição de tela ao processo principal, que chama setPosition. Não use -webkit-app-region: drag (ele engole o clique). Movimento de menos de 4 px conta como clique.
   - Clique: abre a janela principal na última seção usada e esconde o ícone.
   - Botão direito: menu nativo com "Abrir TextCDSP" e "Esconder ícone". Escondido, a janela continua acessível pela bandeja.
   - Canais: "icone:mover", "icone:abrir" e "icone:menu", aceitos só da janela do ícone. Valide os números recebidos.
   - Posição: gravada em config.json ao soltar (chave posicaoIcone { x, y }), sem disparar sincronização. Ao mostrar, se a posição não estiver na área de trabalho de nenhum monitor (screen.getAllDisplays), use o canto inferior direito do monitor principal, com 24 px de margem. Limite o arraste à área de trabalho.
7. Minimizar:
   - nova configuração "minimizarParaIcone" (padrão true), com uma caixa "Ao minimizar, transformar a janela num ícone flutuante" na seção Configurações;
   - ligada: minimizar (botão da barra de título, botão do menu lateral ou Esc) esconde a janela e mostra o ícone;
   - desligada: minimiza normalmente para a barra de tarefas;
   - fechar (X) continua fechando a janela; o app segue na bandeja e o ícone não aparece.
   - config.js valida as duas chaves novas.
8. Caminhos novos em src/main/caminhos.js. Ajuste os testes que citam os arquivos antigos (ex.: test/empacotamento.test.js) sem enfraquecer o que eles verificam.
9. Documentação:
   - no CLAUDE.md, troque "pela janela Biblioteca" por "pela seção Biblioteca da janela principal";
   - em docs/INSTALACAO.md, atualize onde ficam Biblioteca e Configurações e explique o ícone flutuante.

Fora do escopo: o botão Inserir (Marco 12); ícone visível com a janela fechada; mudanças no funcionamento da Biblioteca ou das Configurações.

Critérios de aceite (os de mouse e de vários monitores, peça para eu confirmar):
- npm test passa.
- Bandeja "Abrir biblioteca" e "Configurações...": abrem a MESMA janela, cada um na sua seção.
- Digitar algo no campo da pasta, ir para a Biblioteca e voltar: o texto continua lá.
- Tudo dos marcos 4, 5 e 10 continua funcionando na janela nova: Testar, Salvar, árvore, busca, copiar, criar/editar/excluir pessoal, lista atualizada depois de "Atualizar snippets".
- Minimizar: a janela some da barra de tarefas e o ícone aparece. Arrastar para outro canto funciona. Um clique reabre a janela na seção em que estava e o ícone some.
- Com o Bloco de Notas em foco, o ícone visível e o cursor piscando: clicar e arrastar o ícone não abre a janela, e o cursor continua no Bloco de Notas.
- Fechar e abrir o app: o ícone volta na última posição. Com um segundo monitor desconectado, ele aparece no principal.
- Com "minimizarParaIcone" desligado, minimizar vai para a barra de tarefas.
- Abrir o TextCDSP pelo menu Iniciar com ele já rodando: a janela aparece.
- Todas as BrowserWindow do projeto têm contextIsolation: true, nodeIntegration: false e sandbox: true (mostre o grep).

Commit: "Marco 11: janela única com menu lateral e ícone flutuante"
````

---

## Marco 12: botão "Inserir" na caixa de texto ativa

**Por que:** "Copiar texto" exige ir até o documento e colar. "Inserir" faz isso de uma vez: devolve o foco ao programa em que a pessoa estava e cola o texto onde está o cursor.

**Como funciona:** a janela se esconde, o Windows devolve o foco à janela anterior, o app põe o texto na área de transferência e simula Ctrl+V. Depois restaura o que a pessoa tinha copiado.

**Risco:** a volta do foco e o Ctrl+V simulado são comportamento do Windows e precisam de verificação prática. Por isso o marco começa com uma verificação e para se ela falhar.

````text
Leia o CLAUDE.md, o docs/MARCOS.md (inclusive "Marcos 9 a 12: decisões já tomadas") e o docs/ESPANSO-NOTAS.md (principalmente P7, sobre teclas sintéticas). Execute o MARCO 12.

Objetivo: na Biblioteca, um botão "Inserir" que coloca o texto de um snippet de texto simples na caixa de texto em que a pessoa estava antes de abrir a janela.

Etapa 1, verificação (antes de qualquer interface):
- Com um script temporário (apague ao final), teste a sequência:
  a. a janela principal está em foco;
  b. janela.hide();
  c. espera 200 ms;
  d. clipboard.writeText;
  e. Ctrl+V via powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden com [System.Windows.Forms.SendKeys]::SendWait('^v') (spawn com windowsHide: true e um comando FIXO, sem nenhum texto do snippet na linha de comando).
- Registre em docs/WINDOWS-NOTAS.md (novo, no formato VERIFICADO / NÃO VERIFICADO do ESPANSO-NOTAS.md):
  W1. Ao esconder a janela, o foco volta para a janela anterior? Teste com a janela aberta pela bandeja, pelo ícone flutuante e pelo Alt+Tab.
  W2. O PowerShell aparece ou rouba o foco?
  W3. Quanto tempo leva, do clique até o texto aparecer?
  W4. O Ctrl+V sintético faz o Espanso expandir alguma coisa? Espera-se que não (P7).
  W5. Quebras de linha: o Bloco de Notas recebe as linhas certas? É preciso converter \n para \r\n?
  W6. O que acontece com um programa aberto como administrador?
- Peça ao usuário para confirmar W1 a W5 no Bloco de Notas e no Google Docs.
- Se W1 ou W2 falhar, escreva "BLOQUEIO" no topo do WINDOWS-NOTAS.md e PARE. Não troque de técnica por conta própria e não adicione dependência.
- Acrescente docs/WINDOWS-NOTAS.md à estrutura de pastas do CLAUDE.md.

Etapa 2, implementação:
1. Quais snippets podem ser inseridos: só tipo "texto" (sem variáveis e sem html/markdown), oficiais ou pessoais.
   - Escreva podeInserir(snippet) em src/shared/ (com teste) e use a mesma função no processo principal e na janela.
   - Nos outros tipos, o botão aparece desabilitado com a explicação "Só atalhos de texto simples podem ser inseridos. Use Copiar texto."
2. Interface:
   - botão "Inserir" nos detalhes, o primeiro e em destaque, ao lado de "Copiar atalho" e "Copiar texto";
   - atalho de teclado Ctrl+Enter (o Enter continua copiando o texto);
   - nova linha nos atalhos de teclado da tela, se houver ajuda.
3. IPC: canal "biblioteca:inserir" { id }, aceito só da janela principal.
   - O texto é montado no processo principal a partir do id (como em biblioteca:copiar), nunca recebido da página.
   - O processo principal confere podeInserir de novo.
4. src/main/inserir.js, com a sequência verificada na etapa 1:
   a. Guarda o conteúdo atual da área de transferência (texto, html, rtf e imagem).
   b. Esconde a janela. Se "minimizarParaIcone" estiver ligado, mostra o ícone flutuante sem foco.
   c. Espera o tempo medido na etapa 1.
   d. Grava o texto (com as quebras de linha do W5) e manda o Ctrl+V.
   e. Espera cerca de 600 ms e restaura a área de transferência, MAS só se ela ainda tiver o texto inserido: se a pessoa copiou outra coisa nesse meio tempo, não mexe.
   f. Uma inserção por vez: um segundo pedido durante outra é ignorado.
   g. Falha do PowerShell (código diferente de 0 ou tempo esgotado em 5 s): deixa o texto na área de transferência e mostra a Notification "Não foi possível inserir. O texto foi copiado: use Ctrl+V".
   h. Log: "Texto inserido: <trigger>". Nunca registre o conteúdo do snippet.
5. Testes:
   - podeInserir para cada tipo;
   - a preparação da inserção em src/main/biblioteca.js (sem Electron, como prepararCopia): recusa id inexistente e snippet de formulário;
   - a regra de restaurar ou não a área de transferência, separada numa função pura.
6. Documentação em docs/INSTALACAO.md: como usar o Inserir e a limitação dos programas abertos como administrador (use Copiar texto).

Fora do escopo:
- inserir snippets com campos, escolhas, datas ou formatação;
- inserir sem abrir a janela (ex.: busca a partir do ícone);
- atalho de teclado global;
- processo de PowerShell residente (só se o W3 passar de 1,5 s; nesse caso, relate e não implemente).

Critérios de aceite (os de digitação, peça para eu confirmar):
- npm test passa.
- Bloco de Notas: cursor no meio de uma linha, abrir a Biblioteca pela bandeja, escolher um snippet de texto de várias linhas e clicar Inserir. O texto entra onde estava o cursor, com as quebras de linha certas, e a janela vira o ícone.
- Google Docs: o mesmo, com acentos corretos.
- Copiar "ABC" antes de inserir: depois da inserção, Ctrl+V cola "ABC".
- Um snippet com formulário (ex.: /qualif): o botão Inserir está desabilitado com a explicação.
- O atalho pessoal ;ola (Marco 9) pode ser inserido.
- Nenhuma janela de console pisca e nenhum atalho do Espanso dispara por causa do Ctrl+V.
- Programa aberto como administrador: o app não trava nem fecha (o texto pode não entrar; isso está documentado).
- O app.log tem a linha "Texto inserido: <trigger>" e não tem o conteúdo do snippet.

Commit: "Marco 12: inserir snippet de texto na caixa de texto ativa"
````

---

## Marcos 13 e 18: atualizações pelo GitHub Releases

### Decisões já tomadas (30/11/2026)

1. **A origem das versões novas é o GitHub Releases do repositório público `akauanmb/TextCDSP`.** A pasta compartilhada (`_instalador\`) deixa de ser usada para isso. O código dela continua, marcado com `[PASTA-COMPARTILHADA-DESATIVADA]`.
2. **Um commit não é uma versão.** O app procura o *último Release* (`/releases/latest`, que já ignora rascunhos e pré-lançamentos), com dois arquivos anexados: `TextCDSP-Setup-<versao>.exe` e `versao.json`, no formato de `src/shared/versaoInstalador.js`.
3. **O `.exe` é gerado na máquina de quem publica** (`npm run dist`), porque `snippets-oficiais/` fica fora do git e um build no GitHub Actions sairia sem eles.
4. **O instalador vai com os snippets oficiais dentro, e eles ficam públicos.** Decisão do usuário: os textos não são sensíveis.
5. **A verificação só acontece quando a pessoa clica em Analisar.** Não há consulta à rede em segundo plano. Essa é a única exceção à regra "sem rede": `api.github.com` e os downloads do Release do próprio repositório.
6. **Continua valendo "atualização do app só avisa":** nada é instalado sem a pessoa confirmar. O `electron-updater` não é usado (seria dependência nova e atualiza em silêncio). O download usa o `net.fetch` do Electron.
7. **Para o GitHub, o sha256 no `versao.json` é obrigatório.** Sem ele, ou se não conferir, o instalador não é executado.
8. **A versão 0.1.0 instalada hoje não tem o botão.** A primeira versão com ele (0.2.0) é instalada à mão em cada máquina; depois disso, as atualizações passam pelo botão.
9. **Antes do Marco 13**, abra `https://api.github.com/repos/akauanmb/TextCDSP/releases/latest` no navegador de uma máquina do setor. Se aparecer um texto em JSON (mesmo "Not Found"), a rede do órgão deixa passar. Se a página não abrir, pare e traga isso para uma sessão com Opus.

---

## Marco 13: botão "Analisar" e atualização pelo GitHub Releases

````text
Leia o CLAUDE.md, o docs/MARCOS.md (inclusive "Marcos 13 e 18: decisões já tomadas") e o src/main/atualizacao.js inteiro. Execute o MARCO 13.

Objetivo: as Configurações ganham a seção "Atualizações". O botão "Analisar" consulta o último Release do GitHub (repositório público akauanmb/TextCDSP), diz se há versão nova e, se houver, o botão "Instalar" baixa o instalador, confere o sha256 e o executa, reaproveitando o fluxo do Marco 7. Nenhuma dependência nova: use o net.fetch do Electron.

Entregas:
1. src/shared/releaseGithub.js (novo, puro, sem fs, sem electron e sem rede):
   - exporte REPOSITORIO = 'akauanmb/TextCDSP' e URL_ULTIMO_RELEASE = `https://api.github.com/repos/${REPOSITORIO}/releases/latest`. São as únicas cópias desses textos no projeto.
   - lerRelease(json) recebe o objeto da resposta da API e devolve { ok: true, tag, urlVersaoJson, exes: [{ nome, url, tamanho }] } ou { ok: false, mensagem }.
   - Só aceita a URL de um asset (browser_download_url) se ela começar exatamente com `https://github.com/${REPOSITORIO}/releases/download/`. Ignora as outras e registra um aviso na mensagem.
   - Sem asset "versao.json": { ok: false, mensagem: 'O último Release não tem o arquivo versao.json.' }.
   - escolherInstalador(release, info): info vem de lerVersaoJson (src/shared/versaoInstalador.js). Devolve o asset .exe cujo nome é exatamente info.arquivo, ou uma mensagem dizendo que ele não está no Release.
2. src/main/origemGithub.js (novo):
   - criarOrigemGithub({ buscar, log, versaoAtual }). buscar é injetado (net.fetch no app, um fetch falso nos testes).
   - Cabeçalhos: Accept: application/vnd.github+json e User-Agent: TextCDSP/<versaoAtual>. Não mande nenhum dado da máquina ou da pessoa.
   - lerVersao(): busca URL_ULTIMO_RELEASE, depois o versao.json do Release, e devolve { texto, release }.
   - baixar(url, destino, tamanhoEsperado): grava em destino por stream, com tempo máximo (comTempoMaximo de src/main/sincronizacao.js) e limite de 300 MB. Recusa se o tamanho final for diferente de tamanhoEsperado.
   - Erros com mensagem em português, usada pela tela:
     - sem conexão: "Não foi possível falar com o GitHub. Confira a internet e tente de novo.";
     - 404: "Ainda não há nenhuma versão publicada.";
     - 403/429: "O GitHub limitou as consultas deste computador. Tente de novo daqui a uma hora.";
     - outro status: cite o código HTTP.
3. src/main/atualizacao.js:
   - criarAtualizador deixa de receber obterFonte e passa a receber origem = { lerVersao(), obterInstalador(info, destinoParcial), exigeSha256 }.
   - Mova a leitura atual da pasta para uma função criarOrigemPasta(obterFonte) no mesmo arquivo, marcada com [PASTA-COMPARTILHADA-DESATIVADA] e com o comportamento atual preservado (inclusive o sha256 opcional: exigeSha256 = false).
   - Na origem do GitHub, exigeSha256 = true: sem sha256 no versao.json, verificar() devolve o erro "A versão publicada não tem sha256; peça a quem publicou para publicar de novo."
   - verificar() passa a devolver { situacao: 'atualizado' | 'disponivel' | 'erro', versaoAtual, versao, notas, mensagem }. A mesma regra de antes: sem verificações simultâneas.
   - prepararInstalacao() continua: limpa cache\instalador\, obtém o .exe para <arquivo>.parcial, confere o sha256 DA CÓPIA, renomeia e devolve o caminho. Não altere as mensagens que já existem sem necessidade.
4. src/main/index.js:
   - monte o atualizador com a origem do GitHub (net.fetch do módulo electron).
   - retire a chamada verificarAtualizacao() do aoMudar do sincronizador: nenhuma consulta à rede sem o clique. Deixe um comentário curto explicando o motivo.
   - novos canais IPC: atualizacao:analisar (chama atualizador.verificar() e devolve o resultado) e atualizacao:instalar (chama o pedirInstalacao() que já existe).
   - a notificação e o item "Instalar versão X" da bandeja continuam funcionando quando uma análise encontra versão nova.
   - inclua app.getVersion() na resposta de config:ler (campo versaoApp) ou num canal próprio, para a tela mostrar a versão instalada.
5. src/preload/principal.js: exponha analisarAtualizacao() e instalarAtualizacao() e atualize o comentário com a lista de canais.
6. Janela principal:
   - index.html: novo cartão <section class="cartao"> "Atualizações", depois do cartão "Situação". Ele tem:
     - "Versão instalada: x.y.z";
     - botão "Analisar";
     - área de resultado com role="status";
     - botão "Instalar versão X", escondido até haver versão nova.
   - configuracoes.js: ligue os botões pelo comOcupado que já existe ("Analisando..."). Todo texto vindo de fora entra por textContent. Use as classes caixa ok/aviso/erro que já existem:
     - atualizado: "Você já está na versão mais recente (x.y.z).";
     - disponível: "Versão X disponível." + as notas + o botão Instalar;
     - erro: a mensagem.
   - estilo.css: só o que faltar.
7. Testes (node:test):
   - test/releaseGithub.test.js: release válido; sem versao.json; URL de outro host ou de outro repositório ignorada; .exe com nome diferente do versao.json.
   - test/origemGithub.test.js (fetch falso): 404, 403, falha de rede, download maior que o limite, tamanho diferente do esperado.
   - test/atualizacao.test.js: adapte ao novo parâmetro origem (os testes de pasta continuam, via criarOrigemPasta). Acrescente:
     - versão igual ou menor dá "atualizado";
     - versão maior dá "disponivel";
     - sem sha256 na origem do GitHub dá erro;
     - sha256 que não confere: prepararInstalacao recusa e apaga cache\instalador.
8. Documentação:
   - CLAUDE.md, "Regras de código": a exceção de rede (só o botão Analisar; só api.github.com e os downloads do Release do repositório).
   - docs/ESPANSO-NOTAS.md não muda.

Fora do escopo:
- verificação automática ou periódica;
- atualização silenciosa;
- electron-updater ou qualquer dependência nova;
- token do GitHub;
- assinatura digital do .exe;
- GitHub Actions;
- publicar um Release (isso é o Marco 18);
- mudar a versão do package.json (Marco 18).

Critérios de aceite:
- npm test passa.
- npm start → Configurações → Atualizações mostra "Versão instalada: 0.1.0".
- Analisar, sem nenhum Release publicado: "Ainda não há nenhuma versão publicada."
- Analisar com a rede desligada: a mensagem de falta de conexão, e o app continua funcionando.
- Com a janela aberta 20 minutos sem clicar em nada, o logs\app.log não registra nenhuma consulta ao GitHub.
- A Biblioteca, os atalhos e a sincronização dos snippets embutidos continuam como antes.

Commit: "Marco 13: botão Analisar e atualização pelo GitHub Releases"
````

---

## Marcos 14 a 17: textos formatados (cor, grifo, fonte e tamanho)

**Ordem:** os Marcos 14 a 17 vêm **antes** do Marco 18 (a publicação da 0.2.0). Assim, a versão que precisa ser instalada à mão em cada máquina já sai com a formatação.

### Decisões já tomadas (30/11/2026)

1. **O que a formatação precisa ter:** negrito, cor e grifo, como no Text Blaze, e também fonte e tamanho. Itálico, sublinhado e listas continuam valendo, como já previa o Marco 8. O destino principal é o **Google Docs**. O texto puro vai sempre junto, para os programas que não aceitam formatação.
2. **A formatação do Text Blaze não pode ser recuperada de forma automática.** O JSON usado em 27/11 foi montado à mão e só tem texto. A recuperação seria manual, copiando o trecho formatado no painel do Text Blaze e colando no editor, que guarda o que está na lista permitida e descarta o resto. **Revista pela decisão 11:** a formatação foi importada do .docx para todos. O editor do Marco 17 serve para ajustes locais, não para recuperar a formatação do setor.
3. **Formato de gravação: `html:` do Espanso**, só com o que está na lista permitida. Novos snippets formatados não usam `markdown:`; os que já existem continuam aceitos.
4. **Lista permitida**, única, em `src/shared/formatacao.js`:
   - tags `p`, `br`, `b`, `i`, `u`, `s`, `span`, `ol`, `ul` e `li` (`strong` vira `b` e `em` vira `i` ao limpar);
   - atributo, só `style`, e só no `span` e no `p`;
   - estilos no `span`: `color` e `background-color` (grifo), sempre como `#rrggbb`; `font-family`, só da lista de fontes; `font-size`, só da lista de tamanhos, em `pt`;
   - estilo no `p` (acrescentado em 30/11/2026, verificado na P14): `text-align` com `left`, `center`, `right` ou `justify`.
5. **Fontes:** Arial, Times New Roman, Calibri, Verdana e Courier New. **Tamanhos:** 10, 11, 12, 14, 16 e 18 pt.
6. **Atalhos pessoais podem ser formatados** (Marco 16). Sem formatação, continuam gravados como `replace:`; com formatação, como `html:`. O `CLAUDE.md` deixa de dizer "texto simples".
7. **O "Inserir" passa a aceitar snippets formatados sem campos** (Marco 15). Revê a decisão 4 dos Marcos 9 a 12.
8. **Qualquer pessoa edita e remove snippets oficiais, só no próprio computador** (Marco 17; revista em 01/12/2026, a versão anterior pedia "Modo administrador" e uma pasta de trabalho).
    - **Quem pode:** todas as pessoas, sem opção especial. Saem da tela o "Modo administrador" e a pasta de trabalho.
    - **Onde fica:** `%APPDATA%\TextCDSP\ajustes-oficiais.json`, só no computador da pessoa. Não vai para o GitHub, para a pasta compartilhada nem para outras pessoas. Nenhuma sincronização nem atualização do programa o apaga ou sobrescreve; um instalador novo mantém os ajustes.
    - **Como funciona:** o oficial continua puro (`snippets-oficiais/`, o instalador e `cache\ultima-valida\`). A sincronização valida o oficial puro primeiro, **depois** aplica os ajustes e grava o resultado em `match\oficial\`. Um ajuste nunca bloqueia uma atualização oficial.
    - **O que se pode fazer:** editar nome, atalho, texto e formatação; remover; restaurar o original (um a um ou todos, nas Configurações). O bloco `vars` (campos, escolhas, datas) não é editado pela interface; os `{{...}}` do texto ficam, e o validador recusa um que não bata com `vars`.
    - **Quando o oficial muda depois da edição:** o texto da pessoa é mantido, com o aviso "o texto oficial mudou"; "Restaurar original" traz o novo. Se o snippet some do oficial, o ajuste fica guardado sem efeito.
    - **Quem quer mudar o oficial de todos** continua pelo conversor (Trilha C) e por um instalador novo (Marco 18). O programa não faz isso.
9. **Segurança da janela:** a página nunca usa `innerHTML` (nem `outerHTML`, `insertAdjacentHTML` ou `document.write`) com texto de snippet. A prévia e o editor montam os elementos um a um e aplicam os estilos por `elemento.style` (CSSOM). A Content-Security-Policy continua com `style-src 'self'`, **sem `'unsafe-inline'`**.
10. **Antes de qualquer código, o Marco 14 verifica no Espanso real** se a formatação chega ao Google Docs. Se fonte, tamanho, cor ou grifo não chegarem, **pare** e traga o resultado para uma sessão com Opus antes do Marco 15.
11. **Importação do Text Blaze com a formatação original (30/11/2026, fora dos marcos).** Revê a decisão 2: o usuário passou a exportação em .docx (`Snippets TextBlaze completos com formatação original`), que traz a formatação de cada trecho, e ela foi importada de forma automática por `scripts/extrair-docx-textblaze.js` + `scripts/converter-textblaze.js`.
    - **Escopo:** as 257 do .docx, ou seja, as 148 das 12 pastas "CDSP - ..." (todas já existiam, e o texto de cada uma ficou **idêntico** ao anterior; 26 ganharam formatação) mais 109 de 11 pastas pessoais de colegas (MAM, Giulia, Maria L., Igor, João Víctor, Janaina, Luciana, Marina, Thays, Yasmim, Aline), que viraram pastas oficiais. Dos 257, 62 saem como `html:` e 195 continuam `replace:`.
    - **Mapeamento:** 9 pt é o padrão da exportação (sem tamanho; os demais vão ao tamanho da lista mais próximo, 24 pt vira 18); preto e cinzas escuros são o padrão (sem cor); só o marca-texto vira grifo (o fundo cinza #f2f0f0 é descartado); "Times" vira Times New Roman e as fontes fora da lista (Arial Unicode MS, Century Gothic) são descartadas; justificado e centralizado viram `text-align`.
    - **Não cabem:** recuos, tabelas (viram parágrafos, em `!jvmul` e `!PesqF`), uma imagem (`!com`) e `{key: enter}` (removido; 37 usos, só nas pastas pessoais).
    - **Um atalho foi renomeado** para desfazer um conflito de prefixo (o validador recusa e o app descartaria a pasta inteira): `!tópicoscompleto.ip` da Luciana virou `!sugtopicoscompletoip`, porque `!topico` da Thays é o começo dele.
    - **Pendente (NÃO VERIFICADO, ESPANSO-NOTAS P14):** o valor de várias linhas dentro de um `html:`. Afeta 6 snippets com `{clipboard}` (`\textrepet`, `\cpft`, `\ms`, `\medper`, `/dpmed`, `/chat`) e 5 com campo de parágrafo (`!8top`, `/pericia`, `/4tema6`, `/tema6pesquisa`, `!jvmul`).
    - **Conhecido:** em `!pcumpt` (pasta pessoal) a abertura e o fechamento de uma lista caem em opções diferentes; com a primeira ligada e a última desligada a lista fica sem fechamento (o Google Docs fecha sozinho no fim).
    - A pasta `snippets-oficiais/` continua fora do git. Para refazer: `node scripts/extrair-docx-textblaze.js <docx> <json>` e depois `node scripts/converter-textblaze.js <json> --renomear <mapa.json>`.

---

## Marco 14: formatação no Espanso real (só verificação)

````text
Leia o CLAUDE.md, o docs/MARCOS.md (inclusive "Marcos 14 a 17: decisões já tomadas") e o docs/ESPANSO-NOTAS.md inteiro (principalmente o roteiro de teste manual do fim e a P12). Execute o MARCO 14.

Objetivo: descobrir, no Espanso real e no Google Docs, o que acontece com cada tipo de formatação em um match `html:`. Este marco NÃO altera o código do app.

Entregas:
1. Numa CÓPIA do motor (roteiro do fim do ESPANSO-NOTAS.md; nunca dentro de vendor\), um arquivo de teste com um match `html:` para cada caso. Use atalhos ;fa a ;fi:
   a. negrito, itálico, sublinhado e tachado (<b>, <i>, <u>, <s>);
   b. cor do texto: <span style="color:#c00000">;
   c. grifo: <span style="background-color:#ffff00">;
   d. fonte: <span style="font-family:'Times New Roman'"> e <span style="font-family:Courier New">;
   e. tamanho: <span style="font-size:14pt"> e <span style="font-size:18pt">;
   f. tudo junto num mesmo span (cor + grifo + fonte + tamanho + negrito);
   g. listas <ol> e <ul> com <li>;
   h. html com um formulário (var form, um campo) e o campo dentro de um <b>. Ao expandir, digite no campo: <teste> & "cia";
   i. html com uma variável date.
2. Rode `espansod.exe match list -j` na cópia e confira que os nove atalhos carregaram (VERIFICADO).
3. Peça ao usuário para digitar cada atalho num documento novo do Google Docs e informar, caso a caso, o que se manteve. Peça também o teste de ;ff no Word (se houver) e no Bloco de Notas (deve sair texto puro).
4. Teste do "Copiar texto": um script Electron temporário, fora do git, que grava com areaTransferencia.escreverFormatado o mesmo HTML do caso f. O usuário cola no Google Docs e informa o resultado.
5. docs/ESPANSO-NOTAS.md, nova pergunta "P13. Formatação em matches html (Google Docs)":
   - uma tabela com os casos a a i, as colunas "Espanso (Docs)", "Copiar texto (Docs)" e "Bloco de Notas", e VERIFICADO / NÃO VERIFICADO em cada linha;
   - o que acontece com <, & e " digitados num campo de formulário dentro do html: aparecem certos, somem ou quebram o texto?
   - a conclusão: quais estilos da lista da decisão 4 funcionam pelos dois caminhos.
6. snippets/exemplos.yml: acrescente um exemplo `html:` com cor, grifo, fonte e tamanho, só com o que funcionou. `npm run validar -- snippets` continua com 0 erros.

Fora do escopo: qualquer alteração em src/; módulo de formatação; editor.

Critérios de aceite:
- npm test passa (nada em src/ mudou).
- A P13 tem a tabela completa, com a confirmação do usuário em cada caso do Google Docs.
- Se algum dos itens cor, grifo, fonte ou tamanho NÃO funcionar pelo Espanso, a resposta final diz isso em destaque e recomenda parar antes do Marco 15.

Commit: "Marco 14: formatação no Espanso verificada (P13)"
````

---

## Marco 15: formatação segura no validador, na Biblioteca e no Inserir

````text
Leia o CLAUDE.md, o docs/MARCOS.md (inclusive "Marcos 14 a 17: decisões já tomadas") e a P13 do docs/ESPANSO-NOTAS.md. Execute o MARCO 15. O Marco 14 precisa estar concluído; respeite o que a P13 concluiu.

Objetivo: uma lista única do que é permitido em snippets formatados, aplicada pelo validador. A Biblioteca passa a mostrar a prévia formatada, e o "Inserir" aceita snippets formatados sem campos.

Entregas:
1. src/shared/formatacao.js (novo, puro: sem DOM, sem fs, sem electron). Carregável também pela página, no mesmo padrão de src/shared/inserir.js (module.exports quando houver `module`; senão, um objeto global):
   - FONTES = ['Arial', 'Times New Roman', 'Calibri', 'Verdana', 'Courier New'] e TAMANHOS_PT = [10, 11, 12, 14, 16, 18]. São as únicas cópias dessas listas;
   - analisarHtml(html): árvore simples { tipo: 'elemento', tag, estilo: {}, filhos } | { tipo: 'texto', valor }, com um tokenizador próprio. Entende as entidades &amp; &lt; &gt; &quot; &#39; &nbsp; e as numéricas. Nunca lança erro com HTML malformado;
   - limparHtml(html) -> { html, removidos: [...] }:
     - mantém só a lista da decisão 4;
     - strong vira b, em vira i;
     - de uma tag desconhecida, tira a tag e mantém o texto. Exceção: script, style, iframe, object, template e head saem COM o conteúdo;
     - tira todos os atributos, exceto o style do span;
     - normaliza cores (rgb(), rgba() opaco, #rgb e os nomes básicos) para #rrggbb;
     - font-family: fica a primeira fonte da lista, sem diferenciar maiúsculas e aspas; se nenhuma estiver na lista, a propriedade sai;
     - font-size: px vira pt (×0,75) e vai para o tamanho da lista mais próximo;
     - um span sem estilo some, e o texto dele fica;
     - {{variavel}} e {{form1.campo}} ficam intactos;
   - conferirHtml(html) -> lista de problemas (tag, atributo ou estilo fora da lista), para o validador;
   - serializarArvore(arvore) -> HTML, escapando o texto (& < > ").
   - Mova para cá o htmlParaTexto do validador, e o validador passa a importá-lo daqui, sem mudar o comportamento.
2. src/shared/validador.js: regra nova `html-nao-permitido` (erro) para saídas `html:` com algo fora da lista. A mensagem cita a tag ou o estilo e a lista permitida. Vale para oficiais e pessoais. `markdown:` continua como está.
3. Prévia formatada na Biblioteca:
   - para snippets do tipo "formatado", src/main/biblioteca.js manda, junto do preview em texto, a árvore de limparHtml (campo previewFormatado), cortada no mesmo tamanho da prévia;
   - a página monta os elementos com createElement, textContent e elemento.style.setProperty, só para propriedades da lista (confira de novo na página com formatacao.js). Nunca use innerHTML.
4. Inserir com formatação:
   - src/shared/inserir.js: um snippet formatado SEM variáveis pode ser inserido;
   - src/main/inserir.js: o pedido aceita `html` opcional. Com html, grava com area.escreverFormatado({ texto, html }); a conferência antes de restaurar a área de transferência continua pelo texto puro;
   - janelaPrincipal.js (biblioteca:inserir) e src/main/biblioteca.js (prepararInsercao) passam o html.
5. Testes:
   - test/formatacao.test.js:
     - tokenizador e entidades;
     - script e style removidos com o conteúdo;
     - strong vira b; rgb() vira hex; px vira pt;
     - fonte fora da lista removida; atributo onclick e href removidos;
     - {{campo}} preservado; HTML malformado não lança;
     - limparHtml(limparHtml(x)) é igual a limparHtml(x);
   - validador: html-nao-permitido com <script>, <img>, style="position:absolute" e font-family fora da lista; html válido com cor, grifo, fonte e tamanho passa;
   - inserir: formatado sem variáveis pode ser inserido, com variáveis não pode; com html, escreverFormatado é chamado;
   - test/principal.test.js: nenhum arquivo de src/renderer usa innerHTML, outerHTML, insertAdjacentHTML ou document.write; a CSP continua sem 'unsafe-inline'.
6. Documentação: CLAUDE.md, seção Snippets: "formatados usam `html:` só com a lista de src/shared/formatacao.js". Na Trilha C deste MARCOS.md, troque a linha sobre html pela mesma regra.

Fora do escopo: editor de formatação (Marco 16); atalhos pessoais formatados (Marco 16); editar oficiais (Marco 17); converter os oficiais existentes.

Critérios de aceite:
- npm test passa.
- npm run validar -- snippets: 0 erros.
- Pasta temporária com um html que tenha <script> e outra com style="position:absolute": npm run validar sai com código 1 e mostra html-nao-permitido.
- npm start: na Biblioteca, o exemplo formatado de snippets/exemplos.yml mostra a prévia com negrito. Para testar cor, grifo, fonte e tamanho, use um arquivo temporário zz-teste-formatacao.yml em snippets-oficiais/ (arquivos iniciados por "_" são ignorados) e apague-o no fim.
- O console da janela (DevTools) não mostra nenhum erro de Content-Security-Policy.
- "Inserir" de um formatado sem campos, num documento do Google Docs, mantém a formatação (o usuário confirma).

Commit: "Marco 15: formatação segura (validador, prévia e Inserir)"
````

---

## Marco 16: editor de formatação e atalhos pessoais formatados

````text
Leia o CLAUDE.md, o docs/MARCOS.md (inclusive "Marcos 14 a 17: decisões já tomadas"), src/shared/formatacao.js, src/shared/pessoais.js e src/renderer/principal/biblioteca.js. Execute o MARCO 16. O Marco 15 precisa estar concluído.

Objetivo: um editor de texto formatado, reutilizável e sem framework, usado no formulário de atalhos pessoais da Biblioteca. O Marco 17 usa o mesmo editor para os oficiais.

Entregas:
1. src/renderer/principal/editor.js (novo): criarEditor(contêiner) -> { obterHtml(), obterTexto(), definirHtml(html), definirTexto(texto), estaVazio(), aoMudar(fn) }.
   - Área contenteditable com uma barra de botões (cada um com aria-label e title em português):
     - Negrito, Itálico e Sublinhado, também por Ctrl+B, Ctrl+I e Ctrl+U;
     - Cor do texto: uma paleta fixa de 8 cores, mais "Automática";
     - Grifo: uma paleta fixa de 6 cores, mais "Sem grifo";
     - Fonte e Tamanho: listas de seleção com FONTES e TAMANHOS_PT de formatacao.js;
     - Lista numerada, Lista com marcadores e Limpar formatação.
   - Aplicar estilo: envolva a seleção em <span> e aplique o estilo por elemento.style (CSSOM). Não use document.execCommand, que está obsoleto e grava atributos style que a CSP bloqueia. Se algo exigir execCommand, explique na resposta e confira que não aparece erro de CSP.
   - Colar: intercepte o evento paste. Leia text/html (se não houver, text/plain), passe por limparHtml e insira os nós montados com createElement e textContent (o mesmo montador da prévia do Marco 15). Nunca use innerHTML.
   - obterHtml(): percorre o DOM do editor, monta a árvore, chama serializarArvore e limparHtml. É o único caminho de saída do editor.
   - O texto {{...}} digitado ou colado fica intacto.
2. Atalhos pessoais formatados:
   - o campo "Texto" do formulário vira o editor;
   - ao salvar SEM nenhuma formatação, grava `replace:` (como hoje); COM formatação, grava `html:`;
   - ao editar um pessoal existente, o editor abre com a formatação dele;
   - src/shared/pessoais.js: validarCamposPessoais aceita { texto } ou { html }. aplicarAlteracaoPessoal grava `html:` e tira o `replace:`, ou o contrário, preservando trigger, label, comentários e os outros matches;
   - src/main/biblioteca.js (salvarPessoal) passa o html recebido da página por limparHtml antes de gravar. O processo principal não confia na página.
3. CLAUDE.md: "(texto simples)" na regra dos pessoais passa a ser "(texto simples ou formatado, com a lista de src/shared/formatacao.js)". Atualize também o texto de ajuda da Biblioteca que diz que pessoais não têm formatação.
4. Testes:
   - pessoais: html grava html:; sem formatação grava replace:; a troca entre um e outro preserva o resto do arquivo; html com <script> chega limpo; um pessoal.yml editado à mão continua lido;
   - test/principal.test.js: editor.js carregado na página; nenhum execCommand (ou, se usado, a justificativa no código).

Fora do escopo: editar oficiais (Marco 17); imagens, links, tabelas, alinhamento, cores livres (fora da paleta).

Como foi feito (desvio do desenho acima, decidido na execução): o editor não lê o DOM para guardar o texto. A verdade é um MODELO em src/shared/editorModelo.js (blocos com trechos formatados, sem DOM, testado em Node; o extrator do .docx do Text Blaze usa o mesmo). O editor.js desenha o modelo, deixa o navegador cuidar da digitação comum (e relê o modelo depois) e faz com o modelo tudo o mais: negrito, cor, listas, Enter, colar, copiar, desfazer e refazer. Saída (obterHtml): modelo -> árvore -> serializarArvore -> limparHtml. O DOM só entra por montagem elemento a elemento, e a leitura do DOM também é por nós (sem as APIs de html proibidas pelo teste do Marco 15). Verificado num Chromium real (Electron, janela oculta): negrito, cor, fonte e tamanho, Ctrl+B com o cursor sem seleção, Enter, desfazer e refazer, colar do Google Docs e de página, listas, copiar; sem erro de Content-Security-Policy.

Critérios de aceite:
- npm test passa.
- Criar um pessoal com cada formatação (negrito, cor, grifo, Times New Roman, 14 pt), digitar o atalho no Google Docs: a formatação aparece (o usuário confirma).
- Um pessoal sem formatação continua gravado como replace: no pessoal.yml.
- Copiar do Google Docs um trecho com negrito, cor e grifo e colar no editor: a formatação fica. Colar de uma página com imagem e link: o texto fica, e a imagem e o link somem.
- O console da janela não mostra nenhum erro de Content-Security-Policy.

Commit: "Marco 16: editor de formatação e atalhos pessoais formatados"
````

---

## Marco 17: ajustes locais nos snippets oficiais (editar e remover)

````text
Leia o CLAUDE.md, o docs/MARCOS.md (inclusive "Marcos 14 a 17: decisões já tomadas", principalmente a decisão 8), a P12 e a P13 do docs/ESPANSO-NOTAS.md, src/shared/pessoais.js, src/main/sincronizacao.js inteiro e src/main/biblioteca.js. Execute o MARCO 17. O Marco 16 precisa estar concluído.

Objetivo: qualquer pessoa edita (nome, atalho, texto e formatação) e remove snippets oficiais pela Biblioteca. A mudança vale SÓ NESTE COMPUTADOR: fica em %APPDATA%\TextCDSP\ajustes-oficiais.json, não vai para as outras pessoas, e nenhuma atualização (dos oficiais ou do programa) a apaga nem a sobrescreve. Não existe "modo administrador" nem pasta de trabalho: quem quer mudar o oficial de todos continua usando o conversor e um instalador novo (Trilha C e Marco 18).

Entregas:
1. src/shared/oficiais.js (novo, puro: sem fs, sem electron; testado com dados em memória):
   - aplicarAlteracaoOficial(conteudoYaml, { triggerOriginal, trigger, label, texto | html }). Usa a API Document do yaml, como pessoais.js. Altera só o match cujo trigger é o original, e nele só trigger, label e a chave de texto (replace ou html; a troca de uma pela outra acontece no mesmo lugar). Preserva o bloco vars e as outras chaves, os comentários, a ordem e os outros matches. Os {{...}} do texto ficam intactos. Só aceita match com exatamente uma das chaves replace e html; os outros (por exemplo, markdown) podem ser removidos, não editados: erro "nao-editavel".
   - removerOficial(conteudoYaml, triggerOriginal): tira só aquele match. Um arquivo que ficar sem matches fica com "matches: []".
   - As duas respeitam a P12 (nenhum bloco literal começa por espaço ou TAB) e conferem por ida e volta: o YAML gerado, lido de novo, dá o mesmo match.
   - impressaoDoMatch(match): sha256 do texto canônico (trigger, label e a chave de texto com o valor) do match oficial. Serve para saber, depois, se o oficial mudou.
   - aplicarAjustes(arquivos, ajustes, validar): arquivos = [{ nome, conteudo }]. Aplica um ajuste por vez, na ordem; cada um só é mantido se o conjunto inteiro continuar válido (validar recebe os arquivos e devolve os erros; no app é validarBiblioteca com os pessoais). Devolve { arquivos, situacao }, com uma linha por ajuste: { arquivo, trigger, acao, estado: "aplicado" | "orfao" | "recusado", desatualizado: boolean, motivo }. "orfao": o arquivo ou o trigger original não existe mais no oficial. "recusado": o ajuste criaria um erro (por exemplo, o oficial novo trouxe um atalho igual ao que a pessoa escolheu). "desatualizado": a impressão do match oficial de hoje é diferente da gravada no ajuste.
2. src/main/ajustes.js (novo): lê e grava ajustes-oficiais.json em userData (app.getPath('userData')).
   - Formato: { "versao": 1, "ajustes": [ { "arquivo": "caminho/relativo.yml", "trigger": "/original", "acao": "editar" | "remover", "novo": { "trigger", "label", "replace" | "html" }, "base": "<impressão do match oficial>" } ] }. No máximo um ajuste por (arquivo, trigger original).
   - Grava de forma atômica (arquivo temporário e renomear) e guarda a versão anterior em ajustes-oficiais.json.bak.
   - Arquivo ausente = nenhum ajuste. Arquivo inválido = nenhum ajuste, um aviso claro no log, e o arquivo NUNCA é apagado nem sobrescrito por leitura.
3. Sincronização (src/main/sincronizacao.js):
   - lê a fonte (a embutida) e valida o conjunto OFICIAL PURO como hoje: um ajuste local nunca bloqueia nem atrasa uma atualização oficial;
   - o cache cache\ultima-valida guarda o oficial PURO, sem ajustes;
   - só depois aplica os ajustes (aplicarAjustes) e grava o resultado em match\oficial\;
   - ajustes órfãos ou recusados não derrubam a sincronização: aparecem na contagem do estado e no log, e continuam guardados no arquivo (se o snippet voltar a existir, o ajuste volta a valer);
   - o hash que decide "nada mudou, não regravar" passa a incluir os ajustes (senão um ajuste novo não seria aplicado);
   - novo método reaplicarAjustes() do sincronizador: refaz match\oficial a partir do cache, sem consultar a fonte. É chamado depois de cada edição, remoção ou restauração;
   - nada é gravado fora de userData e nada é gravado na pasta compartilhada ([PASTA-COMPARTILHADA-DESATIVADA]).
4. Biblioteca e processo principal:
   - todo snippet oficial ganha os botões "Editar" e "Remover". O painel dos detalhes NÃO traz um aviso fixo em todo oficial (retirado a pedido em 01/12/2026): só avisa quando há o que dizer (o oficial mudou depois da edição, ou o formato não pode ser editado). O formulário de edição lembra que a mudança vale só neste computador.
   - Editar abre o formulário do Marco 16 (Nome, Atalho e o editor, com o texto e a formatação do snippet). Diferenças para os pessoais: {{...}} é permitido, e o bloco vars não é alterado. Se a pessoa apagar um {{campo}} que o snippet usa, ou criar um que não existe, o validador recusa, nada é gravado e a tela mostra o motivo. Um oficial replace: abre com cada linha como um parágrafo. Salvar sem formatação e sem mudar o texto não cria ajuste (abrir e salvar sem mexer não muda nada).
   - Remover pede confirmação: "Remover o atalho /x só deste computador? As outras pessoas continuam com ele. Você pode restaurá-lo em Configurações."
   - Snippet editado: etiqueta "Oficial (editado por você)" e botão "Restaurar original". Se estiver desatualizado, o aviso: "O texto oficial mudou depois da sua edição. O seu foi mantido; Restaurar original traz o texto novo."
   - O processo principal acha o snippet pelo id (arquivo e trigger), nunca pelo que a página mandar; passa o html por limparHtml; recusa a edição de um match não editável.
   - Novos canais IPC, todos por somenteDaJanela: oficial:ler (o texto do snippet, só quando a pessoa clica em Editar: a lista tem centenas de snippets com textos grandes e não os carrega), oficial:salvar, oficial:remover, oficial:restaurar (um { arquivo, trigger } ou { todos: true }) e oficial:ajustes (a lista para as Configurações). Depois de cada um, reaplicarAjustes e o aviso biblioteca:mudou.
   - A lista da Biblioteca recebe, em cada oficial: editavel, ajustado ("editado" ou nada) e desatualizado. Os removidos não aparecem.
5. Configurações:
   - sai a opção "Modo administrador" e a frase "ainda não tem efeito". A chave modoAdmin continua aceita em config.json e é ignorada, para não invalidar arquivos que já existem;
   - nova seção "Ajustes nos snippets oficiais": quantos foram editados e quantos removidos; a lista deles (atalho, pasta e estado: aplicado, o oficial mudou, sem correspondente ou recusado com o motivo), com "Restaurar" em cada um e "Restaurar todos" (com confirmação). É a única volta para um oficial removido;
   - use ids e textos novos: os testes da pasta compartilhada desativada proíbem no HTML ativo os ids fonte, escolher, testar e resultado-teste e o texto "Escolher...".
6. Documentos:
   - CLAUDE.md: acrescente ajustes-oficiais.json em "Caminhos na máquina do usuário" e a regra: "Ajustes locais nos oficiais ficam só no computador da pessoa: nunca vão para o GitHub nem para a pasta compartilhada, e a sincronização e as atualizações nunca os apagam."
   - docs/INSTALACAO.md: seção "Ajustar um snippet oficial só no seu computador" (editar, remover, restaurar; o que acontece quando o oficial muda; que isso não chega às outras pessoas).
7. Testes:
   - test/oficiais.test.js: altera só o match pedido e preserva comentários, ordem e os outros matches; vars intactas; replace sem mudança fica idêntico; replace vira html quando há formatação e html volta a replace; trigger duplicado recusado; {{campo}} apagado ou novo recusado; texto começando por TAB não vira bloco literal (P12); match com markdown só pode ser removido; remover o último match deixa "matches: []"; órfão, recusado e desatualizado;
   - test/ajustes.test.js: gravação atômica e .bak; arquivo ausente, vazio e inválido (nunca apagado nem sobrescrito); BOM;
   - test/sincronizacao.test.js: o ajuste vale em match\oficial\; o cache continua PURO; uma versão oficial nova mantém o ajuste (e marca "desatualizado" se o texto oficial mudou); um ajuste recusado ou órfão não impede a atualização oficial; mudar só os ajustes regrava (hash); nada é escrito fora de userData;
   - test/biblioteca.test.js: editar e remover pelo id; a página não escolhe arquivo nem caminho; html perigoso é limpo; abrir e salvar sem mexer não cria ajuste; restaurar um e restaurar todos;
   - test/principal.test.js: a lista de canais inclui os cinco novos; a opção "Modo administrador" saiu do HTML; os ids novos existem e não repetem os proibidos;
   - config: modoAdmin antigo no config.json continua lido sem erro.

Fora do escopo: criar oficiais novos; editar o bloco vars (campos, escolhas, datas) pela interface; enviar os ajustes para as outras pessoas; mudar o oficial de todos pelo programa; publicar (Marco 18).

Critérios de aceite:
- npm test passa.
- Editar um oficial (cor e grifo num trecho) e salvar: a Biblioteca mostra o texto novo e "Oficial (editado por você)". A pasta snippets-oficiais/ do projeto e cache\ultima-valida\ continuam idênticas ao original (compare), e o pessoal.yml não mudou.
- Clicar em "Sincronizar agora": o ajuste continua valendo. Trocar o texto oficial desse snippet na fonte (numa cópia de teste) e sincronizar: o texto da pessoa fica e aparece o aviso "O texto oficial mudou".
- Remover um oficial: some da lista e o Espanso real carrega um atalho a menos (match list -t, P12). Restaurar em Configurações: ele volta e o número de atalhos também.
- Uma edição que quebra a validação não grava nada e mostra o motivo.
- Fechar e abrir o programa (e instalar um instalador novo por cima): os ajustes continuam. Outro usuário do Windows no mesmo computador não os vê.
- Abrir e salvar um oficial sem mexer não cria ajuste.
- No Google Docs, o atalho editado expande com a cor, o grifo e os campos funcionando (o usuário confirma).

Commit: "Marco 17: ajustes locais nos snippets oficiais (editar e remover)"
````

---

## Marco 18: primeira publicação no GitHub e teste de ponta a ponta

````text
Leia o CLAUDE.md, o docs/MARCOS.md (inclusive "Marcos 13 e 18: decisões já tomadas") e o scripts/publicar.js. Execute o MARCO 18. Os Marcos 13 a 17 precisam estar concluídos.

Objetivo: documentar e testar o roteiro de publicação de uma versão nova pelo GitHub Releases, e publicar a 0.2.0, a primeira versão com o botão Analisar.

Entregas:
1. scripts/publicar.js:
   - a mensagem final deixa de dizer "Os apps avisarão na próxima sincronização". Passa a dizer o que fazer em seguida: criar o Release v<versao> no GitHub e anexar os dois arquivos da pasta _instalador.
   - o script continua aceitando qualquer pasta. Não acrescente acesso à rede.
2. package.json: version 0.2.0.
3. CLAUDE.md, "Comandos": o roteiro de publicação, em passos:
   - mudar a versão no package.json e fazer o commit;
   - npm run dist;
   - npm run publicar -- dist\release;
   - criar o Release v<versao> no GitHub (Releases → Draft a new release) e anexar os dois arquivos de dist\release\_instalador\;
   - os apps encontram a versão quando a pessoa clica em Analisar.
4. docs/INSTALACAO.md:
   - seção "Publicar uma versão nova", com o mesmo roteiro, explicada para quem não programa;
   - seção "Atualizar o TextCDSP" para quem usa: Configurações → Atualizações → Analisar → Instalar; o aviso do SmartScreen ("Mais informações" → "Executar assim mesmo"); a 0.1.0 precisa ser trocada pela 0.2.0 à mão.
5. Teste de ponta a ponta. Peça ao usuário cada passo que exija o navegador ou o GitHub:
   a. npm run dist com a 0.2.0 e instalar à mão;
   b. publicar a 0.2.0 no GitHub (npm run publicar -- dist\release, e o Release criado pelo usuário);
   c. no app 0.2.0: Analisar → "Você já está na versão mais recente (0.2.0).";
   d. mudar a versão para 0.2.1, npm run dist, npm run publicar -- dist\release, e o usuário cria o Release v0.2.1;
   e. no app 0.2.0: Analisar → "Versão 0.2.1 disponível." → Instalar → confirmação → o app fecha, instala e reabre;
   f. conferir "Versão instalada: 0.2.1", que os atalhos funcionam e que o pessoal.yml ficou intacto.
   Ao final, volte o package.json para a versão que o usuário escolher como oficial (pergunte) e registre os resultados em docs/PILOTO.md.

Fora do escopo:
- automatizar a criação do Release (gh ou API com token);
- GitHub Actions;
- assinatura digital.

Critérios de aceite:
- npm test passa.
- Os passos c, e e f do item 5 funcionam (o usuário confirma).
- Um Release com o versao.json alterado à mão (sha256 errado): Analisar mostra a versão, Instalar recusa com a mensagem de arquivo que não confere, e nada é executado. Apague esse Release depois.
- docs/INSTALACAO.md e CLAUDE.md descrevem o roteiro novo, e nada nos dois ainda manda publicar na pasta compartilhada como caminho principal.

Commit: "Marco 18: publicação pelo GitHub Releases"
````

---

## Marcos 19 e 20: favoritos e painel rápido

### Decisões já tomadas (02/12/2026)

1. Um favorito é um atalho visual para o MESMO snippet, nunca uma cópia gravada: uma cópia criaria um segundo snippet com o mesmo atalho, e o validador recusaria o conjunto (trigger-duplicado). O snippet aparece nos Favoritos e na pasta de origem.
2. Favoritos valem para oficiais e pessoais, só neste computador (como os ajustes do Marco 17), e ficam na ordem em que foram favoritados.
3. Três estados: ícone ⇄ painel rápido ⇄ janela completa. O clique no ícone abre o painel rápido; a janela completa abre pelo botão do painel e pelo menu do botão direito do ícone.
4. No painel, favoritos (recolhidos por padrão, expansíveis) ficam ACIMA do campo de busca. Favoritos e resultados mostram no máximo 3 itens por vez, com rolagem dentro da área. O painel pode ser redimensionado pela pessoa. **Mudou em 04/12/2026:** a busca fica em cima e os favoritos embaixo; com texto na busca, os favoritos somem e os resultados ocupam o espaço até o rodapé, com os favoritos que combinam em primeiro lugar (ver "Correções e mudanças fora dos marcos").
5. Atalho de teclado global para abrir o painel: fora destes marcos. Feito em 04/12/2026: Alt+Espaço (ver "Correções e mudanças fora dos marcos").
6. (02/12/2026) A janela completa tem as DUAS saídas, em dois botões no fim do menu: "Minimizar para o painel" e "Minimizar para ícone". O botão de minimizar da barra de título e o Esc levam ao painel rápido. A opção "Ao minimizar, transformar a janela num ícone flutuante" continua valendo: desmarcada, a janela vai para a barra de tarefas, como hoje.
7. (02/12/2026) Clicar fora do painel rápido NÃO o fecha: ele fica parado na tela, por cima, enquanto a pessoa trabalha em outro programa. O painel só vira ícone pelo botão "Recolher" (–); o Esc NÃO recolhe o painel (a pessoa pode usá-lo para outra coisa). Inserir um snippet não o fecha.

---

## Marco 19: favoritos

````text
Leia o CLAUDE.md, o docs/MARCOS.md ("Marcos 19 e 20: decisões já tomadas"), src/shared/arvore.js, src/main/biblioteca.js, src/main/ajustes.js e src/renderer/principal/biblioteca.js. Execute o MARCO 19.

Objetivo: a pessoa marca snippets como favoritos; eles aparecem numa pasta "Favoritos", no topo da Biblioteca, e continuam na pasta de origem.

Entregas:
1. src/shared/favoritos.js (puro, com teste): a chave de um snippet ({ arquivo, trigger ORIGINAL }: para um oficial editado pela pessoa, o atalho do oficial; para um pessoal, o atalho dele); ler e validar a lista; favoritar e desfavoritar (sem repetir); trocar o atalho de um pessoal renomeado; cruzar a lista com os snippets visíveis, na ordem em que foram favoritados (os que não existem mais ficam guardados, sem aparecer, e voltam se o snippet voltar).
2. src/main/favoritos.js: favoritos.json em userData ({ "versao": 1, "favoritos": [ { "arquivo", "trigger" } ] }), gravação atômica e .bak, uma operação por vez. Ausente = nenhum favorito. Inválido = nenhum favorito, aviso no log, e o arquivo nunca é apagado nem sobrescrito por leitura.
3. Biblioteca (processo principal): cada snippet traz favorito: true/false; a lista traz a ordem dos favoritos. Renomear um atalho pessoal leva o favorito junto; excluir um pessoal tira o favorito.
4. Canal novo favoritos:alternar ({ id }), por somenteDaJanela, e o preload. O processo principal acha o snippet pelo id.
5. Árvore (src/shared/arvore.js): pasta "Favoritos" no topo (escondida se vazia). Cada item é uma segunda folha do mesmo snippet, com chave própria, para a seleção e as setas não confundirem as duas aparições.
6. Janela: botão "☆ Favoritar" / "★ Remover dos favoritos" no painel do snippet, Ctrl+D faz o mesmo, ★ nos resultados da busca, e a mensagem de confirmação.
7. Documentos: CLAUDE.md (favoritos.json em "Caminhos na máquina do usuário") e docs/INSTALACAO.md.

Testes: favorito nos dois lugares sem nada a mais nos arquivos do Espanso; ordem de favoritar; continua depois de editar o oficial e de renomear o pessoal; sai ao excluir o pessoal; órfão some e volta; arquivo inválido é ignorado e não é apagado; o canal novo na lista de canais; a árvore com as duas folhas e chaves distintas.

Critérios de aceite:
- npm test passa.
- Favoritar um oficial e um pessoal: aparecem em Favoritos e na pasta de origem; fechar e abrir o programa mantém; desfavoritar tira só dos Favoritos.
- Editar o atalho de um oficial favoritado e renomear um pessoal favoritado: continuam nos Favoritos.
- match list -t do Espanso traz o mesmo número de atalhos antes e depois de favoritar.

Commit: "Marco 19: favoritos"
````

---

## Marco 20: painel rápido (entre o ícone e a janela completa)

````text
Leia o CLAUDE.md, o docs/MARCOS.md ("Marcos 19 e 20: decisões já tomadas"), docs/WINDOWS-NOTAS.md (W1), src/main/iconeFlutuante.js, src/main/inserir.js e src/shared/posicaoIcone.js. Execute o MARCO 20. O Marco 19 precisa estar concluído.

Objetivo: um clique no ícone abre um painel pequeno, preso ao ícone, com os favoritos (recolhidos, expansíveis) e uma busca, para inserir ou copiar um snippet sem abrir a janela completa.

Entregas:
1. Verificação primeiro (docs/WINDOWS-NOTAS.md, W7): um painel sem moldura que toma o foco para a busca precisa, ao inserir, devolver o foco ao programa anterior antes do Ctrl+V. Testar esconder e minimizar no Bloco de Notas e no Google Docs; usar o que funcionar.
2. src/main/painelRapido.js: janela sem moldura (inicialmente cerca de 360x440), redimensionável, fora da barra de tarefas, sempre por cima, com as regras de segurança das outras janelas; posicionada junto do ícone e dentro da área de trabalho (posicaoIcone.js).
3. Canais e preload próprios: rapido:listar (lista enxuta: id, atalho, nome, começo do texto, favorito, podeInserir), rapido:inserir, rapido:copiar (o texto é montado no processo principal), rapido:abrir-completo, rapido:fechar e rapido:favoritos-expandido.
4. Página src/renderer/rapido/: favoritos recolhidos por padrão, com seta para expandir (o estado fica em config.json, chave favoritosExpandidos); campo de busca com o cursor; resultados. Favoritos e resultados: no máximo 3 visíveis, com rolagem. Setas e Enter (insere se podeInserir, senão copia e avisa "Copiado: cole com Ctrl+V"). O Esc não recolhe nem fecha o painel. Botões Inserir e Copiar em cada linha; "Abrir TextCDSP completo" no rodapé. Monta tudo elemento a elemento (nunca innerHTML).
5. Ícone: clique abre o painel; menu do botão direito com "Busca rápida", "Abrir TextCDSP" e "Esconder ícone".
   Janela completa: dois botões no fim do menu, "Minimizar para o painel" e "Minimizar para ícone"; o botão de minimizar da barra de título e o Esc levam ao painel (decisão 6).
   Painel: clicar fora não o fecha (decisão 7); só o botão "Recolher" (–) o transforma no ícone, e o Esc não faz isso; inserir não o fecha. Como ele fica parado na tela, ao inserir ele precisa devolver o foco ao programa da pessoa e continuar visível (verificação W7).
6. Documentos: docs/INSTALACAO.md e CLAUDE.md (a janela nova).

Testes: lista enxuta; limite de 5 visíveis; Enter insere ou copia conforme podeInserir; canais do painel; posição junto do ícone com dois monitores e no canto da tela.

Critérios de aceite:
- npm test passa.
- Com o cursor no Google Docs: clicar no ícone, buscar, Enter: o texto entra no Docs, no lugar do cursor (o usuário confirma). O mesmo no Bloco de Notas e no Word.
- Favoritos recolhidos ao abrir pela primeira vez; expandir, fechar e abrir: continuam expandidos.
- Na janela completa, "Minimizar para o painel" (e o minimizar da barra de título, e o Esc) abre o painel; "Minimizar para ícone" leva direto ao ícone.
- Clicar no Word com o painel aberto: o painel continua na tela. Só o botão "Recolher" leva ao ícone; o Esc não.
- Inserir pelo painel com o cursor no Word: o texto entra no Word e o painel continua aberto.

Commit: "Marco 20: painel rápido"
````

---

## Marco 21: Inserir com campos e escolhas

**Feito em 03/12/2026, saiu na versão 0.8.0.** Antes, o Inserir só aceitava atalhos sem variável: os 31 oficiais com campos ou escolhas (de 257) tinham o botão desabilitado.

**Decisões:**
1. O próprio TextCDSP pergunta os campos e monta o texto; não pede ao Espanso que expanda o atalho. O Espanso ignora teclas sintéticas (P7) e não há comando registrado no ESPANSO-NOTAS.md para expandir um atalho por fora.
2. O texto final é o mesmo que o Espanso daria: o valor de um campo entra escapado num `html:` (P13) e cru num `replace:`; o texto de uma escolha entra cru (P14); num `html:`, a quebra de linha de um campo de várias linhas (ou da área de transferência) vira `<br>`, e o resultado inteiro passa por `limparHtml` (só a lista de `formatacao.js` chega ao documento). O `<br>` é uma escolha do TextCDSP: o que o Espanso faz nesse caso continua NÃO VERIFICADO (ESPANSO-NOTAS, P14), e num html uma quebra comum viraria espaço. No teste manual, compare também esse caso.
3. Cada escolha começa na primeira opção ("Não incluir", nos oficiais); cada campo, no valor padrão (`default`).
4. No painel rápido, o Inserir de um atalho com campos abre a janela completa já no formulário (o painel é pequeno: há atalho com 10 escolhas). **Mudou em 04/12/2026:** o formulário abre no próprio painel (ver "Correções e mudanças fora dos marcos").
5. O TextCDSP preenche formulário (campos de texto, texto longo e lista), escolha, data e área de transferência, declarados no próprio atalho. `echo`, `random`, variáveis globais e valores que citam outra variável continuam sem Inserir (nenhum oficial usa hoje).

**O que foi feito:**
- `src/shared/validador.js`: cada snippet ganha `preenchimento` (`possivel`, os campos com rótulo, tipo, padrão e opções, e as variáveis de área de transferência). O rótulo de um campo é o texto antes de `[[campo]]` no layout; o de uma escolha "Não incluir: X / Incluir: X" é X.
- `src/shared/preenchimento.js` (novo): `camposParaAJanela` (sem os textos das opções: a escolha volta pela posição), `validarRespostas` e `montarTextoPreenchido`.
- `src/shared/inserir.js`: `podeInserir` aceita os atalhos preenchíveis; markdown continua de fora.
- `src/main/biblioteca.js`: `prepararCampos`; `prepararInsercao` e `prepararCopia` aceitam `respostas` e leem a área de transferência **antes** de pôr o texto nela.
- Canais novos: `biblioteca:campos` (janela), `janela:preencher` (do processo principal para a janela) e `rapido:preencher` (painel).
- Janela: formulário "Preencher e inserir" no lugar dos detalhes, com Inserir (Ctrl+Enter), Copiar texto e Cancelar (Esc). Montado elemento a elemento.
- Testes: `test/preenchimento.test.js` e os de `biblioteca`, `inserir`, `painelRapido`, `painelRapidoJanela` e `principal` atualizados. Conferido nos 31 oficiais: todos montam, sem perder texto no `limparHtml`.

**Critérios de aceite (teste manual, pendente):** no Google Docs, no Word e no Bloco de Notas, com `!9pforasus` (formulário com texto longo), um atalho de Fora do Fluxo – Medicamentos (escolhas formatadas) e `\ms` (área de transferência): inserir pelo TextCDSP dá o mesmo resultado que digitar o atalho e preencher o formulário do Espanso com as mesmas respostas. Pelo painel rápido, o Inserir abre a janela no formulário e o texto entra no documento em que o cursor estava.

---

## Marco 22: ordem manual das pastas e dos atalhos

**Feito em 03/12/2026, saiu na versão 0.8.0.** Antes, a Biblioteca era sempre alfabética (pastas antes dos arquivos); só os Favoritos tinham a ordem em que foram marcados.

**Decisões (do usuário, 03/12/2026):**
1. A ordem é **só deste computador**, como os favoritos e os ajustes: fica em `%APPDATA%\TextCDSP\ordem.json` (e `.bak`), nunca muda os arquivos do Espanso, não vai para o GitHub nem para outras pessoas, e as atualizações não a apagam.
2. Um item novo (de uma atualização) numa pasta já reordenada entra **no fim**, em ordem alfabética entre os novos.
3. **Mudar de pasta arrastando fica de fora:** só se arrasta entre vizinhos (a mesma pasta ou o mesmo arquivo).
4. A pasta Favoritos fica sempre no topo; dentro dela, arrastar muda a ordem do `favoritos.json`.

**O que foi feito:**
- `src/shared/ordem.js` (novo): o formato `{ versao: 1, ordem: { "<chave da pasta>": ["<chave do filho>", ...] } }`, `mesmosFilhos`, `definirOrdemDaPasta` e `renomearNaOrdem`. Chaves que não mudam: `:raiz`, `pasta:<caminho>`, `arquivo:<categoria>` e `snippet:<arquivo>::<atalho original>` (a mesma dos favoritos).
- `src/shared/arvore.js`: `montarArvore(snippets, favoritos, ordem)` aplica a ordem guardada depois da alfabética (`aplicarOrdem`, `chaveDeOrdem`, `CHAVE_RAIZ`). Uma chave que não existe mais fica guardada e volta a valer se o item voltar.
- `src/main/ordem.js` (novo): leitura e gravação atômica com `.bak`, uma por vez. Arquivo danificado vale como ordem alfabética, aparece no rodapé da Biblioteca e nunca é apagado nem sobrescrito.
- `src/main/biblioteca.js`: a lista traz `ordem` e `erroOrdem`; `moverNaOrdem` confere que a página mandou exatamente os filhos de agora (nada some, nada entra, nada muda de pasta); `restaurarOrdem`; um atalho pessoal renomeado continua no mesmo lugar.
- Canais novos: `ordem:mover` e `ordem:restaurar` (só da janela).
- Janela: alça ⠿ à esquerda de cada linha (arrastar e soltar do próprio navegador, sem dependência nova; o arraste só começa pela alça), uma linha azul onde o item vai cair, **Alt+↑** e **Alt+↓**. Na busca, a alça some.
- Configurações: cartão "Ordem da Biblioteca", com "Voltar à ordem alfabética" (pede confirmação; os favoritos não mudam).
- Testes: `test/ordem.test.js`.

**Critérios de aceite (teste manual, pendente):** arrastar uma pasta, um arquivo, um atalho dentro de um arquivo, um favorito e um atalho pessoal; fechar e abrir o programa e a ordem continua; Alt+↑ e Alt+↓ fazem o mesmo; "Voltar à ordem alfabética" desfaz tudo; o painel rápido mostra os favoritos na ordem nova.

---

## Marco 23: formatação no começo do texto (painel rápido)

**Feito em 04/12/2026, entra na versão 0.9.0.** Primeiro de três marcos de marcações HTML (os outros, a planejar: hyperlinks; títulos e tabelas). Antes, a linha de cada atalho no painel rápido mostrava o começo do texto só em texto puro, mesmo nos snippets formatados.

**Decisões (04/12/2026):**
1. Vale onde existe resumo em texto puro: **o painel rápido**. A lista da Biblioteca não tem linha de resumo (só atalho, nome e pasta), e o detalhe dela já mostra a formatação desde o Marco 15.
2. No resumo de uma linha só entram as marcas que não mudam a altura da linha: negrito, itálico, sublinhado, tachado, cor e grifo. Fonte, tamanho e alinhamento ficam de fora; parágrafos, itens de lista e quebras viram um espaço.
3. A busca continua sobre o texto puro. Snippet sem nenhuma dessas marcas mostra o começo em texto puro, como antes.
4. O construtor da prévia da Biblioteca (`montarFormatado`) não foi mexido; o painel tem o dele, menor, só para essas marcas.

**O que foi feito:**
- `src/shared/painelRapido.js`: `resumoFormatado(arvore, maximo)` achata a árvore limpa da Biblioteca (`previewFormatado`) numa linha, com no máximo 120 caracteres (o mesmo corte e o mesmo "…" do `comeco`), o espaço antes de uma marca fora dela, e null quando não sobra marca. `itemDoPainel` traz `comecoFormatado` (só nos snippets `html:`). `MARCAS_DO_RESUMO` e `ESTILOS_DO_RESUMO` são a lista única do que vale no resumo.
- Página do painel: carrega `formatacao.js`; `montarResumo` cria um elemento por vez, confere de novo a tag e a cor (`normalizarCor`) e aplica a cor com `elemento.style.setProperty`. O texto inteiro do começo fica no `title` (passar o mouse).
- Testes: `test/painelRapido.test.js` e `test/painelRapidoJanela.test.js`.
- Conferido com os 257 snippets oficiais: 62 formatados, 26 com marcas no começo (negrito em 22, cor em 6, itálico em 4, sublinhado em 1). Captura do painel com cor, grifo, itálico e sublinhado sem mudar a altura das linhas.

**Critérios de aceite:** `npm test` passa (876). Teste manual com o programa instalado (pendente): no painel rápido, buscar `!rel` e `!tab` e ver o começo com cor e grifo; um atalho sem formatação continua em cinza; Inserir e Copiar sem mudança.

---

## Marco 24: hyperlinks nos textos formatados

**Feito em 04/12/2026, entra na versão 0.9.0.** Antes, um link colado perdia o endereço (ficava só o texto), o validador recusava `<a>` e os links dos snippets oficiais tinham se perdido na importação do Text Blaze.

**O que foi feito (resumo; o prompt original está logo abaixo):**
- **Passo 0 (P17):** VERIFICADO pelo usuário que o link chega clicável no Google Docs. PJe, Word e Bloco de Notas não foram informados.
- `src/shared/formatacao.js`: `a` na lista, só com `href`; `normalizarEndereco` (http/https completo, até 2000 caracteres, sem espaço, controle, usuário/senha ou `{{variável}}`); `<a>` sem endereço válido, ou dentro de outro link, vira só o texto; `href` escapado ao gravar; `conferirHtml` acusa link sem endereço, endereço recusado, atributo a mais e link dentro de link (vale também para as opções `choice`); `htmlParaTexto` dá "texto (endereço)", ou só o endereço quando o texto já é ele.
- `src/shared/editorModelo.js`: o formato do trecho ganha `link`; trechos vizinhos com o mesmo endereço viram um `<a>` só, por fora das outras marcas; `intervaloDoLink` (o link inteiro em volta do cursor); digitar depois de um link ou dar Enter não estica o link.
- Editor (`src/renderer/principal/editor.js`): botão **Link** e **Ctrl+K**, com uma caixa na própria janela (endereço, Aplicar, Remover link, Cancelar; Enter aplica, Esc fecha). O endereço é conferido antes de aplicar. Na área, o link é um `span` com `data-href`.
- Prévia da Biblioteca e resumo do painel rápido (Marco 23): o link aparece azul e sublinhado, com o endereço no `title`; é um `span`, nunca um `<a>` navegável.
- `scripts/extrair-docx-textblaze.js`: lê `<w:hyperlink r:id>` e `word/_rels/document.xml.rels`; âncora interna e endereço recusado ficam como texto, com aviso.
- **Mudança em relação ao plano (item 5):** o usuário mandou a exportação do Text Blaze em **JSON** (`Text Blaze Export.json`), não o `.docx`. Ela traz cada link como `<a href>` no html do snippet. Em vez de gerar os oficiais de novo, o novo `scripts/aplicar-links-textblaze.js` põe esses links nos `snippets-oficiais/` atuais: acha o mesmo texto no html e nos valores das opções do snippet de mesmo atalho e envolve só esse trecho com `<a href>` (nada mais muda no arquivo; conferido). Resultado: **10 links aplicados em 5 snippets** (`\textrepet`, um deles dentro de uma opção; `\medper` 4; `!jvmul` 1; `!rel` 2; `!demonstracao` 2), 4 âncoras vazias da exportação ignoradas, o validador com 257 snippets e 0 erros antes e depois. Cópia de antes em `snippets-oficiais-copia-20261204-120915\` (fora do git). A exportação em JSON e as cópias entraram no `.gitignore`.
- CLAUDE.md (regra da formatação e o comando novo), `docs/INSTALACAO.md` (como criar um link), `docs/ESPANSO-NOTAS.md` (P17), `docs/PENDENCIAS.md` (item concluído).
- Testes: `test/formatacao.test.js`, `test/editorModelo.test.js`, `test/extrairDocx.test.js`, `test/aplicarLinks.test.js` (novo), `test/painelRapido.test.js`, `test/painelRapidoJanela.test.js`, `test/principal.test.js`. Os testes antigos que usavam `<a href="http://x">` como exemplo de html perigoso passaram a usar `javascript:`.

**Critérios de aceite:**
- `npm test`: passa (900).
- P17: registrada (Google Docs VERIFICADO; o resto NÃO VERIFICADO).
- Editor real (página de teste com o `editor.js` da janela, num Electron à parte): o endereço `javascript:` é recusado com aviso; o link é aplicado só ao trecho marcado; clicar no link não navega; com o cursor no link, a caixa abre com o endereço dele e "Remover link" tira só ele.
- Oficiais: `npm run validar -- snippets-oficiais` sem erro (257); `node scripts/conferir-oficiais.js` aceita.
- **Pendentes (teste manual com o programa instalado):** um atalho pessoal com link, digitado no Google Docs e inserido pelo painel, chega clicável; os oficiais com link (`!rel`, `\medper`) chegam clicáveis; `match list -t` do Espanso real continua com 257 atalhos (P12).

**Plano original:**

**Decisões (do usuário, 04/12/2026):**
1. **Clicar num link dentro do TextCDSP não faz nada.** Na prévia da Biblioteca e no painel rápido, o link aparece azul e sublinhado, com o endereço ao passar o mouse. Ele só é clicável depois de inserido no documento. Nenhuma exceção nova à regra de rede.
2. **Só `http://` e `https://`.** `javascript:`, `data:`, `file:`, `mailto:`, endereço relativo e qualquer outro são recusados.
3. **Em texto puro** (Bloco de Notas, `htmlParaTexto`): "texto (endereço)"; se o texto já é o próprio endereço, só o endereço. (Recomendação adotada; o usuário não respondeu esta.)
4. **Os links dos snippets oficiais são recuperados neste marco**, pelo extrator do `.docx` do Text Blaze. Muda o conteúdo oficial: só chega às pessoas num Release novo.
5. **Nada de variável no endereço.** O `href` precisa estar completo no snippet, para o validador conferir o começo `https://`.

````text
Leia o CLAUDE.md, o docs/MARCOS.md (este marco), docs/ESPANSO-NOTAS.md (P13 e P14), src/shared/formatacao.js,
src/shared/editorModelo.js, src/renderer/principal/editor.js e scripts/extrair-docx-textblaze.js. Execute o MARCO 24.

Objetivo: links clicáveis nos snippets formatados (oficiais e pessoais), do validador ao documento.

Entregas:
0. Verificação primeiro (seção P17 de docs/ESPANSO-NOTAS.md), feita pelo usuário com o kit preparado (motor de teste
   com ;la a ;le, e o script copiar-link.js para o caminho do Inserir/Copiar): o link chega clicável no Google Docs,
   pelo atalho e pelo Ctrl+V? E no PJe, no Word e no Bloco de Notas (texto puro)? Se não chegar clicável no Google
   Docs, PARE e registre.
1. src/shared/formatacao.js: `a` na lista, com um atributo só, `href`; normalizarEndereco (só http/https, até 2000
   caracteres, sem espaço nem caractere de controle, sem usuário/senha, sem {{variável}}); href escapado ao gravar;
   <a> sem href válido vira só o texto (com aviso, como as outras tags removidas). conferirHtml acusa o <a> inválido;
   o validador aplica a mesma regra às opções (choice) de um html:. htmlParaTexto: "texto (endereço)".
2. CLAUDE.md: a lista de formatação permitida ganha `<a href>` (só http/https).
3. Prévia (Biblioteca, montarFormatado) e painel rápido (Marco 23, resumoFormatado/montarResumo): o link aparece como
   texto azul sublinhado, com o endereço no title. NÃO é um <a> navegável na janela (span com classe "link"); a
   janela continua bloqueando navegação.
4. Editor (editorModelo + editor.js): o formato de um trecho ganha `link` (o endereço). Botão "Link" na barra: pede o
   endereço (campo na própria janela, nunca prompt()), aplica ao trecho selecionado; com o cursor num link, permite
   trocar ou remover. Colar mantém o link quando o endereço é válido; senão fica só o texto, com o aviso de sempre.
5. scripts/extrair-docx-textblaze.js: lê <w:hyperlink r:id> e o word/_rels/document.xml.rels (Target, TargetMode
   External), e os trechos de dentro ganham `link` quando o endereço é válido; âncoras internas (w:anchor) e endereços
   inválidos ficam como texto, com aviso. Depois, com o .docx do usuário: extrair, converter (snippets-oficiais/) e
   conferir que o validador aceita tudo e que match list -t traz o mesmo número de atalhos (257).
6. Documentos: docs/INSTALACAO.md (como criar um link no editor) e a linha deste marco.

Testes: endereços aceitos e recusados (javascript:, data:, file:, relativo, com espaço, com {{x}}, longo demais); escape
do href; <a> sem href; htmlParaTexto; choice com <a>; ida e volta pelo editor (aplicar, trocar, remover, colar);
prévia sem <a> navegável; extrator com um .docx mínimo de teste (hyperlink externo, âncora interna, endereço inválido).

Critérios de aceite:
- npm test passa.
- P17 registrada (Google Docs obrigatório; PJe, Word e Bloco de Notas registrados como VERIFICADO ou NÃO VERIFICADO).
- Um atalho pessoal criado no editor com um link: digitado no Google Docs e pelo Inserir, o link chega clicável.
- Na janela, clicar no link da prévia não abre nada.
- Os oficiais gerados de novo trazem os links; npm run validar -- snippets-oficiais sem erro; match list -t igual.

Commit: "Marco 24: hyperlinks nos textos formatados"
````

---

## Marco 25: tabelas nos textos formatados

**Feito em 04/12/2026, entra na versão 0.9.0.** Antes, uma tabela colada virava texto corrido (as células separadas por espaço), o validador recusava `<table>` e o extrator do Text Blaze achatava as tabelas em parágrafos. Na exportação do Text Blaze em JSON há 4 tabelas (nenhuma com célula mesclada), todas de 1 linha (`!jvmul` 3, `!pesqf` 1), e nenhum título.

**O que foi feito (resumo; as decisões e o prompt original estão logo abaixo):**
- **Passo 0 (P18):** VERIFICADO pelas capturas do usuário: a tabela chega como tabela no Google Docs; sem estilo, sem borda (e estreita); com `border:1px solid #000000`, com borda; negrito, cor, link, lista e alinhamento nas células chegam. Daí a decisão 5: a borda fina de uma cor entra na lista, e o editor cria tabelas com borda preta.
- `src/shared/formatacao.js`: `table tr td th` na lista; a limpeza grava sempre `table > tr > td/th` (tira `thead`/`tbody`/`tfoot`), completa linhas curtas com células vazias, desfaz célula mesclada (com aviso), transforma tabela dentro de tabela em texto (células separadas por tabulação) e tabela acima de 30 × 10 em parágrafos; no `td`/`th` só `border`, normalizada para `1px solid #rrggbb` (`normalizarBorda`, que também lê a borda por lado que o Google Docs e o Word colam). `conferirHtml` acusa célula mesclada, borda ou estilo fora da regra, `tr`/`td` fora do lugar, tabela dentro de tabela e tabela grande demais. `htmlParaTexto`: uma linha por `tr`, células separadas por tabulação.
- `src/shared/editorModelo.js`: **cada célula é um bloco** (`tipo: 'celula'`, `tabela`, `linha`, `coluna`, `cabecalho`, `borda`, `alinhamento`), então posições, seleção e desfazer continuam valendo. `inserirTabela`, `adicionarLinha`, `removerLinha`, `adicionarColuna`, `removerColuna`, `apagarTabela`, `celulaVizinha`, `infoDaCelula`. Apagar através de células não junta nada; Enter numa célula quebra a linha dentro dela; colar numa célula vira texto dela; colar uma tabela fora de tabela a põe inteira (com número novo); lista não entra em célula.
- Editor: botão **Tabela** (linhas × colunas, na própria janela), barra de tabela com o cursor numa célula (+ Linha, − Linha, + Coluna, − Coluna, Apagar tabela), **Tab** e **Shift+Tab** entre as células (Tab na última cria uma linha), Backspace/Delete na borda de uma célula não a junta com o vizinho. A posição do cursor passou a ser contada dentro do bloco (`data-b`): contar do começo da área cortava uma linha da tabela ao meio, e a limpeza completava a linha com células vazias.
- Prévia da Biblioteca: a tabela com a borda dela; sem borda, uma grade tracejada clara só na janela. Resumo do painel rápido: células separadas por " | ".
- `scripts/extrair-docx-textblaze.js`: `<w:tbl>` vira tabela (borda de `w:tblBorders`/`w:tcBorders` com linha simples; vários parágrafos numa célula viram linhas dela; `w:gridSpan`/`w:vMerge` com aviso; grande demais ou com tabela dentro continua virando parágrafos).
- **Os 4 oficiais com tabela no Text Blaze não foram mudados** (decisão do plano: perguntar antes). São tabelas de 1 linha em `!jvmul` e `!pesqf`, que hoje estão como parágrafos.
- Testes: `test/formatacao.test.js`, `test/editorModelo.test.js`, `test/extrairDocx.test.js`, `test/painelRapido.test.js`, `test/principal.test.js`.

**Critérios de aceite:**
- `npm test`: passa (921).
- P18: registrada (Google Docs VERIFICADO; Inserir/Copiar, PJe, Word e Bloco de Notas NÃO VERIFICADO).
- Editor real (página de teste com o `editor.js` da janela, num Electron à parte): tabela 2 × 3 pelo botão; texto nas células com Tab e Shift+Tab; Tab na última célula criou a 3ª linha; Backspace no começo de uma célula não juntou; negrito numa célula; + Coluna; uma tabela colada no formato do Google Docs (borda por lado, `colgroup`, `p` com margens) ficou tabela com borda e negrito.
- **Pendentes (teste manual com o programa instalado):** um atalho pessoal com tabela 3 × 3 criada no editor, digitado no Google Docs e inserido pelo painel, chega como tabela com borda; colar uma tabela do Google Docs e do Word no editor; `match list -t` igual.

**Decisões e plano original:**

**Decisões (do usuário, 04/12/2026):**
1. **Títulos ficam fora** (`h1` a `h6` continuam virando negrito com quebra de linha): ninguém usa hoje, e texto grande em negrito já dá o mesmo visual.
2. **Tabela sem célula mesclada.** `colspan` e `rowspan` não entram; uma tabela colada com célula mesclada perde a mesclagem (a célula fica uma só, no lugar da primeira), com aviso.
3. **No editor, criar e editar:** inserir tabela (linhas × colunas), digitar e formatar nas células, Tab e Shift+Tab entre as células, mais e menos linha e coluna, apagar a tabela.
4. **Limite de 30 linhas × 10 colunas.** O que passar disso vira parágrafos, com aviso.
5. A borda depende da P18: se a tabela sem estilo chegar sem borda no Google Docs, entra só `border: 1px solid #rrggbb` no `td` e no `th`; senão, nenhum estilo novo.

````text
Leia o CLAUDE.md, o docs/MARCOS.md (este marco), docs/ESPANSO-NOTAS.md (P13, P14, P17 e P18), src/shared/formatacao.js,
src/shared/editorModelo.js, src/renderer/principal/editor.js e scripts/extrair-docx-textblaze.js. Execute o MARCO 25.

Objetivo: tabelas simples (sem célula mesclada) nos snippets formatados, do validador ao documento.

Entregas:
0. Verificação primeiro (seção P18 de docs/ESPANSO-NOTAS.md), feita pelo usuário com o kit preparado (motor de teste com
   ;ta a ;te, e copiar-tabela.js para o caminho do Inserir/Copiar): a tabela chega como tabela no Google Docs? A borda
   aparece sem estilo (;ta) e com estilo (;tb)? Negrito, cor, link, lista e alinhamento dentro da célula (;tc)? Linha em
   branco em volta (;td)? Célula vazia e quebra de linha na célula (;te)? E no PJe, no Word e no Bloco de Notas? Se não
   chegar como tabela no Google Docs, PARE e registre.
1. src/shared/formatacao.js: table, thead, tbody, tr, td e th na lista, sem atributos (com a P18 pedindo, só
   border: 1px solid #rrggbb no td e no th). Tabela dentro de tabela vira texto; colspan/rowspan saem com aviso; acima de
   30 linhas ou 10 colunas, o excesso vira parágrafos com aviso; tr fora de table e td fora de tr são consertados.
   conferirHtml acusa o que sair da regra (também nas opções choice). htmlParaTexto: uma linha por tr, células separadas
   por tabulação.
2. CLAUDE.md: a lista de formatação permitida ganha as tags de tabela.
3. src/shared/editorModelo.js: bloco novo { tipo: 'tabela', linhas: [[célula]] }, em que cada célula é uma lista de
   blocos (p e li) como os de fora. Operações: inserirTabela(linhas, colunas), inserir e apagar linha e coluna, apagar a
   tabela, ir para a próxima/anterior célula; a ida e volta pelo html; posições que atravessam a tabela (cada célula
   conta como um bloco). Tudo testado em Node.
4. Editor (editor.js): botão "Tabela" (escolher linhas × colunas na própria janela), barra de tabela quando o cursor está
   numa célula (+ linha, − linha, + coluna, − coluna, apagar tabela), Tab/Shift+Tab, colar do Google Docs e do Word.
5. Prévia da Biblioteca e resumo do painel (Marco 23): a prévia mostra a tabela com bordas finas; no resumo de uma linha,
   as células viram texto separado por " | ".
6. scripts/extrair-docx-textblaze.js: <w:tbl> vira tabela (em vez de parágrafos achatados), sem mesclagem
   (w:gridSpan e w:vMerge saem com aviso). Os 4 oficiais com tabela: conferir se vale gerar de novo (pela exportação
   em JSON, como no Marco 24) e pedir ao usuário antes de mudar os oficiais.
7. Documentos: docs/INSTALACAO.md (como criar e editar uma tabela) e a linha deste marco.

Testes: tags aceitas e recusadas, atributos, mesclagem, limites, tabela dentro de tabela, html malformado (tr solto),
htmlParaTexto; o modelo (criar, digitar, inserir/apagar linha e coluna, Tab, apagar a tabela, ida e volta pelo html,
desfazer); colagem do Google Docs e do Word; prévia sem innerHTML; extrator com um .docx mínimo com tabela.

Critérios de aceite:
- npm test passa.
- P18 registrada (Google Docs obrigatório; PJe, Word e Bloco de Notas registrados como VERIFICADO ou NÃO VERIFICADO).
- Um atalho pessoal com uma tabela 3 × 3 criada no editor (com negrito numa célula): digitado no Google Docs e inserido
  pelo painel, chega como tabela.
- Uma tabela colada do Google Docs no editor continua tabela; com célula mesclada, aparece o aviso.
- match list -t do Espanso continua com o mesmo número de atalhos.

Commit: "Marco 25: tabelas nos textos formatados"
````

---

## Marco 26: formulário dos atalhos no TextCDSP (sem o popup do Espanso)

**Feito em 07/12/2026, entra na versão 0.9.0 (a publicar).** Antes, ao digitar um atalho com campos ou escolhas, quem pergunta os campos é o Espanso, numa janela própria (`espansod.exe modulo form`) com o título "espanso" e o ícone do Espanso. O TextCDSP já sabe perguntar os campos e montar o texto (Marco 21, e o formulário no painel rápido de 04/12/2026), mas só quando a pessoa clica em Inserir; ele não vê o que a pessoa digita.

**O que foi feito (resumo; as decisões e o prompt original estão logo abaixo):**
- **Passo 0:** P21 (código-fonte do Espanso 2.4.1 e teste no motor real com o kit `;ga` a `;ge`) e W9 (o painel toma o foco quando o pedido vem do pipe: VERIFICADO no Bloco de Notas, no Google Docs e no Word).
- `src/shared/ganchoPreenchimento.js` (novo): `codigoDoAtalho`, `nomeDoPipe` (um por pasta de dados), `comandoDoGancho` (recusa código ou pipe fora do formato), `lerCodigo`, `precisaDeGancho` (= `precisaPreencher`), `aplicarGancho` (arquivo sem atalho com campos volta idêntico; os textos do gancho entre aspas duplas) e `destinoDoPreenchimento`.
- `src/main/aplicacaoOficiais.js`: depois dos ajustes, o resultado vai para `cache\oficial-em-uso\` e, com o gancho, para `match\oficial\`; o `estado.json` ganha `gancho` (a versão do gancho), e um estado sem ele (versão anterior do app) faz aplicar de novo; restaurar do cache também põe o gancho. `src/main/biblioteca.js` lê `cache\oficial-em-uso\` (sem ela, `match\oficial\`).
- `src/main/canalPreenchimento.js` (novo): o named pipe, aberto antes do motor; um código de 12 hexadecimais por conexão, no máximo 64 bytes e 2 s por conexão, 5 pedidos a cada 2 s.
- `src/main/index.js`: `aoPedirPreenchimento` acha o snippet pelo código e abre os campos conforme a tela; `concluirFormularioDoGancho` devolve o ícone (ou esconde o painel) no fim.
- Painel: `abrirFormulario` e os canais `rapido:abrir-formulario` e `rapido:formulario-fechado`; no formulário aberto pelo gancho, o botão é **Cancelar** e a dica diz "Esc cancela".
- Janela pequena: `src/main/janelaPreenchimento.js`, `src/preload/preenchimento.js` e `src/renderer/preenchimento/` (título TextCDSP, ícone do programa, com moldura, por cima, no centro da tela em que está o mouse; o X é Cancelar).
- `src/renderer/comum/formularioCampos.js` (novo): a montagem dos campos e o teclado, usados pelo painel e pela janela pequena.
- **Correção do foco (07/12/2026, no primeiro teste do usuário):** o formulário abria, mas não dava para digitar sem clicar. Diferente da janela de teste da W9, o painel e a janela pequena apareciam antes de a página carregar e não davam o foco à página. Agora, recém-criados, só aparecem no `ready-to-show`; ao pegar o foco, chamam também `webContents.focus()`; e a página põe o cursor no primeiro campo quando a janela ganha o foco (`focarAoAtivar`). Depois disso, falhava só **no primeiro atalho depois de abrir o programa**: o foco era pedido depois de criar a janela, carregar a página e ler a Biblioteca, e o Windows recusa um pedido de foco que demora. Agora o painel e a janela pequena são criados escondidos ao abrir o programa (`preparar`), e a tela aparece e pega o foco assim que o aviso chega; os campos vêm logo depois (a janela pequena mostra "Abrindo o atalho..." nesse meio-tempo). Ainda falhava no primeiro: o Windows recusa o foco a uma janela que só o pede, mas aceita restaurar uma minimizada (os atalhos seguintes funcionavam porque a janela ficava minimizada depois de inserir). Minimizar e restaurar antes de pedir o foco também não resolveu. Agora um ajudante de foco (`src/main/focador.js`, um PowerShell escondido aberto com o programa, `AttachThreadInput` + `SetForegroundWindow`) traz a janela para a frente quando ela abre pelo atalho digitado (WINDOWS-NOTAS, W9). **Confirmado no teste do usuário (07/12/2026).** Com o foco funcionando, o atalho deixou de ser apagado no painel e no ícone: o Espanso manda os Backspaces que apagam o atalho só depois de o gancho rodar, e eles caíam no painel. Agora a tela aparece sem foco e só o toma 400 ms depois do aviso (ESPANSO-NOTAS, P21).
- Nos 257 oficiais: **27** ganham o gancho (15 mistos, 6 formulários, 6 escolhas); o número de atalhos continua 257. Os 4 com só data ou área de transferência continuam com o Espanso (não abrem janela).
- Testes: `ganchoPreenchimento`, `canalPreenchimento` (com o `cmd` e o pipe de verdade), `janelaPreenchimento`, e os de `aplicacaoOficiais`, `oficiaisPrincipal`, `painelRapidoJanela` e `principal` atualizados.

**Critérios de aceite:**
- `npm test`: passa (956).
- P21 e W9: registradas.
- **Pendentes (teste manual com o programa novo):** os atalhos nas três telas (ícone, painel, janela completa) no Google Docs, no Word e no Bloco de Notas; `match list -t` com 257 atalhos.

**Decisões (do usuário, 07/12/2026):**
1. **Gancho gerado pelo app (aprovado).** Os textos oficiais não mudam (`snippets-oficiais/`, o cache e o validador continuam iguais, e o validador continua recusando `shell` e `script` nas fontes). Só ao gravar `match\oficial\`, **depois** dos ajustes locais, cada atalho que abriria uma janela do Espanso (`form` ou `choice`, e só se o TextCDSP souber preenchê-lo: `preenchimento.possivel`) é trocado por uma versão mínima: o mesmo `trigger`, `replace: "{{textcdsp}}"` e uma variável `shell` (`cmd`) com um comando **fixo** que manda um código (12 caracteres hexadecimais, calculado do arquivo e do atalho) a um *named pipe* local do TextCDSP. O Espanso apaga o atalho e não escreve nada; o TextCDSP acha o snippet pelo código, pergunta os campos e insere pelo Inserir que já existe. Esta é a **única exceção** à regra "nada de `shell` nos oficiais": vale só para o formato exato gerado pelo app, e o CLAUDE.md passa a registrá-la. O pipe é comunicação local, sem rede.
2. **Onde os campos aparecem, conforme a tela:**
   - **Ícone flutuante** (ou só a bandeja): o painel rápido abre direto nos campos; ao Inserir, Copiar ou cancelar, o painel some e o ícone volta (se estava visível).
   - **Painel rápido aberto:** o painel troca a lista pelos campos; ao terminar, volta à lista e continua aberto, como hoje.
   - **Janela completa à vista:** uma janela pequena do próprio TextCDSP, com moldura, título **TextCDSP** e o ícone do programa, no formato do popup antigo (rótulos, campos, Inserir, "Enter insere, Esc cancela"). O popup do Espanso não é mantido: o título "espanso" está fixo no código do `espansod.exe` e o ícone nem é passado ao formulário (ESPANSO-NOTAS, P21), e o programa não pode ser modificado.
3. **Cancelar não devolve o atalho, como no Espanso.** O Espanso apaga o atalho antes de abrir o formulário e não o devolve quando a pessoa cancela (ESPANSO-NOTAS, P21). O TextCDSP faz o mesmo: o Esc (ou Voltar/Cancelar) só fecha os campos, e nada é escrito no documento. (Decidido em 07/12/2026, depois de uma primeira escolha por colar o atalho de volta, feita quando se pensava que o Espanso o deixava na tela.)

````text
Leia o CLAUDE.md, o docs/MARCOS.md (este marco), docs/ESPANSO-NOTAS.md (P7, P12, P13, P14 e P16), docs/WINDOWS-NOTAS.md
(W1, W4, W7 e W8), src/main/aplicacaoOficiais.js, src/shared/oficiais.js, src/main/biblioteca.js, src/shared/preenchimento.js,
src/main/painelRapido.js, src/renderer/rapido/rapido.js, src/main/inserir.js e src/main/index.js. Execute o MARCO 26.

Objetivo: ao digitar um atalho com campos ou escolhas, quem pergunta os campos é o TextCDSP (painel rápido ou uma janela
pequena "TextCDSP"), nunca o popup do Espanso.

Entregas:
0. Verificação primeiro, numa cópia do motor em %TEMP% (roteiro do fim do ESPANSO-NOTAS.md), registrada como P21:
   - um match com variável shell (cmd) de saída vazia apaga o atalho e não escreve nada?
   - aparece janela de cmd? quanto tempo passa entre digitar e o pipe receber o código?
   - se o pipe não existir (TextCDSP fechado), o que o Espanso faz?
   - o título "espanso" do modulo form está fixo no espansod.exe?
   - ao cancelar o formulário do Espanso (Esc), o atalho continua na tela?
   E em docs/WINDOWS-NOTAS.md, W9: o painel toma o foco quando o pedido vem do pipe (o TextCDSP não recebeu a última
   tecla, ao contrário do W8)? Se não tomar, registrar antes de seguir e propor a alternativa.
1. src/shared/ganchoPreenchimento.js (novo, puro, com teste): precisaDeGancho(match), codigoDoAtalho(arquivo, trigger),
   nomeDoPipe(usuario), montarMatchComGancho(match, nomeDoPipe) e ehGanchoDoTextCDSP(match) (reconhece só o formato exato).
2. src/main/aplicacaoOficiais.js: o gancho entra depois dos ajustes, só no que vai para match\oficial\. A Biblioteca, o
   cache e o validador continuam lendo o oficial puro. match list -t continua com o mesmo número de atalhos.
3. src/main/canalPreenchimento.js (novo): servidor do named pipe (node:net). Aceita só um código de 12 hexadecimais por
   conexão, ignora o resto, tem limite de frequência e loga só o atalho.
4. src/main/index.js: aoPedirPreenchimento(codigo) acha o snippet, chama prepararCampos e escolhe o destino pela tela
   (decisão 2). Encerrando ou instalando: ignora e loga.
5. Painel: abrirFormulario({ campos, origem }) e o canal rapido:abrir-formulario (do processo principal para a página);
   com origem "icone", ao terminar o painel volta a ser o ícone.
6. Janela pequena: src/main/janelaPreenchimento.js, src/renderer/preenchimento/ e preload próprio, com as regras de
   segurança de sempre; a montagem dos campos sai de rapido.js para um arquivo usado pelas duas páginas (elemento a
   elemento, nunca innerHTML); inseridor próprio, que esconde essa janela durante a colagem.
7. Cancelar (decisão 3): só fecha os campos (o painel volta à lista, ou ao ícone; a janela pequena some), sem escrever nada no documento.
8. Documentos: CLAUDE.md (a exceção do gancho e as janelas novas), docs/INSTALACAO.md e este marco.

Testes: o gancho (quem precisa, código, formato exato, ajustes continuam valendo), a aplicação dos oficiais com gancho,
o canal (recusa código inválido e excesso), a escolha do destino em cada tela e o cancelar.

Critérios de aceite:
- npm test passa.
- P21 e W9 registradas.
- No Google Docs, no Word e no Bloco de Notas, com !9pforasus (campos), um atalho de Fora do Fluxo (escolhas) e \ms
  (área de transferência), nas três telas (ícone, painel e janela completa): o popup "espanso" não aparece; o texto
  entra no lugar do cursor e é igual ao que o Espanso dava com as mesmas respostas; com o ícone, ele volta no fim;
  cancelar não escreve nada (o atalho fica apagado, como no Espanso).
- match list -t continua com o mesmo número de atalhos.

Commit: "Marco 26: formulário dos atalhos no TextCDSP"
````

---

## Trilha C: conteúdo (em paralelo, a partir do Marco 2)

Use para transformar os textos reais da CDSP em snippets. Pode ser feito com o Sonnet ou com o Opus. Repita por lote de textos.

````text
Leia o CLAUDE.md e veja snippets/exemplos.yml como referência de formato.

Converta os textos abaixo em snippets do Espanso para o arquivo <pasta-fonte>/<pasta>/<categoria>.yml (ex.: Medicamentos/contestacao.yml; até 3 níveis de pastas, e a raiz também vale). Se o arquivo existir, acrescente sem alterar os matches existentes.

Regras:
- Trigger começando por um destes caracteres: / ; ! # = + (lista PREFIXOS_TRIGGER, em src/shared/validador.js), seguido de 2 a 30 letras minúsculas sem acento ou números, curto e fácil de lembrar. Escreva-o sempre entre aspas no YAML ("!cont"): sem aspas, ! e # quebram o arquivo. Nenhum trigger pode ser prefixo de outro com o mesmo caractere inicial, nem dos que já existem na pasta (/cont e ;cont convivem).
- Todo match tem label descritivo.
- Partes variáveis (nome, CNJ, medicamento, datas...) viram campos de formulário. Escolhas entre parágrafos alternativos viram var choice com label curto e id contendo o parágrafo.
- Se o texto tiver formatação (negrito, listas, cor, grifo, fonte, tamanho), use html, só com o que `src/shared/formatacao.js` permite (tags p br b i u s span ol ul li; estilos color, background-color, font-family e font-size das listas fixas). Caso contrário, replace.
- Não altere uma palavra do texto jurídico além de trocar as partes variáveis por campos.
- Ao final, rode npm run validar -- <pasta-fonte> e corrija até 0 erros. Liste os triggers criados numa tabela (trigger, label, campos).

Textos:
<cole aqui os textos, cada um com um título>
````

---

## Prompt de correção (quando um critério de aceite falhar)

Use na mesma sessão em que o marco foi feito:

````text
O critério de aceite "<copie o critério>" falhou.
O que eu fiz: <passos>
O que aconteceu: <comportamento ou mensagem de erro; cole o trecho de logs\app.log se houver>
O esperado: <comportamento>

Encontre a causa antes de alterar o código e me explique em 2 a 3 frases. Corrija alterando apenas o necessário, sem mudar o escopo do marco. Rode de novo todos os critérios de aceite do marco e faça um commit "Marco N: correção - <resumo>".
````
