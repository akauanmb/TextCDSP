# Desempenho do catálogo — 18/12/2026

Versão candidata 0.9.25. Mesmos 1.586 oficiais e hora de referência fixa, em processos novos, sem usar perfil instalado ou iniciar Espanso.

| Operação do backend | Antes | Depois |
|---|---:|---:|
| Primeira carga no processo | 6952.40 ms | 5426.29 ms |
| Média das duas cargas seguintes | 5794.74 ms | 12.34 ms |
| Resposta da lista em JSON | 35,198,619 bytes | 1,841,186 bytes |
| Mediana do preparo de três cópias | 4647.68 ms | 5.94 ms |
| Detalhe individual sob demanda | Já incluído na lista | 6.27–15.28 ms |

A lista diminuiu 94.77%. A primeira leitura ainda interpreta e valida as fontes; o maior ganho está no reaproveitamento. São três cargas e três cópias por versão, sem estimativa de percentis. Os tempos variam com CPU/disco e não representam abrir a janela, iniciar o Windows ou colar no Docs. Volume serializado não é RAM. Snapshots de memória dos JSON não têm coleta de lixo controlada e não fundamentam promessa de redução da memória total.

## Implementação

- `src/main/catalogo.js`: núcleo compartilhado, carga concorrente única, revisão e assinatura por arquivos/diretórios. Verifica mtime/ctime/tamanho/inode, alterações externas e assinatura antes/depois da construção. Gravações pessoais/aplicação invalidam explicitamente. Transação de pastas em andamento recusa leitura intermediária. Retenção limitada por conjunto de caminhos.
- `src/main/biblioteca.js`: separa conteúdo imutável de favoritos/ordem/perfil. Listagem padrão omite texto integral, árvore formatada, campos e fonte pessoal de edição. `detalhada:true` é opção interna de auditoria/testes e não é exposta no IPC. Copiar, Inserir e Campos reutilizam o núcleo, resolvendo datas/respostas/clipboard na ação.
- `src/main/docsNativos.js`: índice reutilizado durante uma construção e detecção adicional de substituições. Recorte e formatos nativos mantidos.
- `biblioteca:detalhes`: somente da janela principal, por ID/revisão. Cache visual de 20 itens; respostas atrasadas não substituem seleção ou formulário.
- `rapido:resumos`: somente do painel, até 50 IDs por pedido, resumos dos itens visíveis e cache de 100. Preserva negrito/cor/grifo; valores dinâmicos não são reutilizados entre cargas.

Busca aproximada, facetas e virtualização não foram alteradas. Favoritos, perfis e ordem continuam nos formatos existentes.

## Validação

1.110 testes Node e 70 cenários Electron: seis catálogo, 11 perfis, dez Meu uso, 17 filtros, oito remoção/restauração, oito pastas favoritas e dez busca/pastas. Cobrem concorrência, edição externa de mesmo tamanho/mtime, novos arquivos, origem removida, invalidação durante carga, erro e transação pendente.

Hashes dos metadados e detalhes dos 1.586 snippets iguais aos da versão anterior, além das três cópias amostradas. Ensaio nativo fictício confere payload/HTML de Copiar/Inserir, Título 2, fonte, recuo, bordas, editor pessoal, resposta atrasada, repetição após falha e remetente não autorizado.

Os ensaios simulam clipboard/inserção e não substituem conferência física no Docs. A pendência histórica de imagens permanece.

O novo ensaio inicialmente gravou um índice fictício nos recursos do projeto por erro de isolamento. O índice foi restaurado da cópia do instalador 0.9.24, conferido byte a byte, e as 168 guias originais verificadas intactas. O arquivo fictício adicional foi removido. O ensaio foi corrigido e ganhou asserção para impedir recursos fora do perfil temporário. Comparação e ensaio foram repetidos com sucesso.

## Reprodução e evidências

`node scripts/testes-catalogo/desempenho.js antes` na versão anterior gera `tmp/catalogo/antes.json`; `node scripts/testes-catalogo/desempenho.js depois` compara hashes e gera `depois.json`. Guardam métricas e hashes, sem exportar textos.

`electron scripts/testes-catalogo/ensaio.js` usa páginas/IPC reais com dados isolados; evidências em `tmp/catalogo/interface.json`, `detalhes.png` e `painel.png`.

Instalador candidato: `dist/TextCDSP-Setup-0.9.25.exe`, sem instalação automática ou Release.
