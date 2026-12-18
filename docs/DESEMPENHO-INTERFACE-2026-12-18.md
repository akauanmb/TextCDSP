# Desempenho da interface — etapa 4

Candidata 0.9.27, 18/12/2026. Biblioteca, painel rápido e Meu uso renderizam uma janela de linhas com pequena margem de segurança; a linha focada ou arrastada permanece montada. As coleções lógicas, a busca aproximada, o escopo de perfil e as identidades de favoritos permanecem completos.

## Alterações

- `shared/listaVirtual.js`: alturas medidas, prefixos de posição e busca binária da janela. `renderer/comum/listaVirtual.js`: reaproveitamento de nós por identidade, espaçadores, medição após redimensionamento, âncora de rolagem e preservação do foco. Não mantém milhares de nós escondidos.
- Biblioteca navega pela coleção lógica e usa Home/End/PageUp/PageDown, além das setas e ações anteriores. Tab/Shift+Tab atravessam os limites das linhas montadas. Arraste mantém a origem e rola nas bordas. Atributos ARIA conservam posição, tamanho e descendente ativo.
- `shared/cargaCompartilhada.js` reúne solicitações simultâneas e descarta leituras anteriores a uma invalidação. Biblioteca reaproveita árvore, acervo e detalhes quando os dados não mudam; o painel evita remontagens equivalentes. Aplicar perfil também reconhece a notificação já concluída antes da resposta de salvamento, evitando outra leitura.
- Conteúdo original, HTML, vínculo nativo, inserção e clipboard seguem os caminhos existentes. Nenhum YAML, documento nativo ou dado do perfil instalado foi alterado pelos ensaios.

## Comparação local

Mesmo computador, Electron, tamanho de janela (1100 × 720) e catálogo fictício. Referência anterior: commit `e4dfb77` (0.9.26). Três consultas equivalentes e cinco movimentos por teclado em cada tamanho. Mede JavaScript/DOM com layout forçado; a espera pelos quadros fica fora do cronômetro. Resultados brutos: `tmp/interface/antes.json` e `depois.json`; reprodução: `electron scripts/testes-interface/desempenho.js depois`.

| Medida | 1.000 itens: antes → depois | 5.000 itens: antes → depois |
|---|---:|---:|
| Mediana das três buscas/renderizações | 96,8 → 6,3 ms | 364,2 → 8,6 ms |
| Cinco movimentos por teclado | 687,8 → 11,6 ms | 2.515,7 → 13,2 ms |
| Linhas no DOM | 1.000 → 10 | 5.000 → 10 |
| Linhas adicionadas durante cinco movimentos | 5.000 → 3 | 25.000 → 3 |
| Leituras ao aplicar perfil | 2 → 1 | 2 → 1 |

Após rolar ao fim, permaneceram oito linhas montadas. A primeira linha foi preservada ao mover a seleção. Estas são amostras locais e sintéticas; não representam um fator de aceleração de todo o aplicativo, consumo de memória do processo ou tempo de colagem no Docs. O número exato de nós varia com altura, largura, foco e margem de segurança. A preparação lógica continua considerando o catálogo completo.

## Verificação

`npm test`: 1.124 testes aprovados (seis novos sobre alturas variáveis, janela com 10.000 itens, limites, cargas concorrentes, invalidação e recuperação após erro).

`electron scripts/testes-interface/ensaio.js`: 14 cenários aprovados com 5.000 itens: DOM limitado, último resultado, IDs de copiar/inserir, Home/End/PageUp/PageDown, botão focado durante rolagem, redimensionamento, reordenação entre todos os irmãos, arraste com rolagem nas bordas, Mais utilizados, painel com 50 resultados lógicos, Tab, Shift+Tab, retorno aos favoritos e ausência de exceções. Eventos sintéticos e preloads reais; sem motor ou clipboard do usuário.

76 cenários de regressão Electron aprovados (90 com os 14 novos): perfis, filtros, favoritos de pastas, busca por pasta, Meu uso, catálogo e remoção/restauração; abertura em processos novos com perfil novo, lembrado, temporário e corrompido. Resultados consolidados em `tmp/interface/regressoes.json`.

Instalador local: `dist/TextCDSP-Setup-0.9.27.exe`, sem instalação automática, push ou publicação de Release. A pendência histórica de imagens em colagem no Docs continua separada desta etapa; não há nova afirmação de fidelidade 1:1.
