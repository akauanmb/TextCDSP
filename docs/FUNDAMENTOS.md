# TextCDSP: guia de leitura e estudo do código

Este guia parte de alguém que já resolve algoritmos em JavaScript e quer entender como esse conhecimento se transforma em um aplicativo completo. O objetivo é conseguir abrir os arquivos, reconhecer o papel de cada função e acompanhar como os dados passam de uma parte do programa para outra.

Use o guia com o código aberto ao lado. Os links levam aos arquivos do repositório; dentro deles, procure os nomes de funções indicados. As referências usam nomes em vez de números de linha para continuarem úteis quando o código crescer. Execute os exemplos de terminal na raiz do projeto.

O retrato aqui é da implementação atual: os oficiais vêm de `snippets-oficiais/`, a escolha de pasta compartilhada está desativada na interface, Inserir já existe e a consulta de novas versões usa o GitHub por solicitação da pessoa. Há comentários antigos sobre marcos e pasta compartilhada no código; confira as chamadas executadas, além dos comentários.

## 1. Do algoritmo ao aplicativo: o que muda

Em um exercício, normalmente você recebe uma entrada, calcula um resultado e encerra. Em um aplicativo, várias funções pequenas continuam fazendo isso, mas outras precisam manter o programa vivo, esperar eventos e lidar com recursos externos.

| Conceito | Como aparece neste projeto | Onde começar |
|---|---|---|
| Transformação de dados | Lista de snippets e consulta viram lista filtrada. | `filtrarSnippets`, em [busca.js](../src/shared/busca.js) |
| Estado | O programa lembra seleção, pastas abertas e situação do motor. | Início de [renderer/principal/biblioteca.js](../src/renderer/principal/biblioteca.js) e de `iniciarAplicativo` em [main/index.js](../src/main/index.js) |
| Evento | Uma função fica registrada para quando houver clique, digitação ou encerramento. | `addEventListener` no renderer; `app.on` no main |
| Operação assíncrona | Ler arquivos ou consultar a rede produz um resultado futuro. | `await fsp.readFile` em [main/biblioteca.js](../src/main/biblioteca.js) |
| Efeito colateral | A função grava arquivo, muda a tela ou inicia um programa. | `gravar` em [config.js](../src/main/config.js) e `iniciar` em [motor.js](../src/main/motor.js) |
| Contrato | Quem chama e quem responde combinam os formatos dos dados. | `prepararCopia`: recebe um pedido e retorna `{ ok, texto, html }` ou uma falha |

Pergunte a cada função: **ela calcula um valor, mantém estado, produz um efeito ou coordena outras funções?** Algumas fazem mais de uma dessas coisas. Identificar isso ajuda a saber onde uma alteração pertence.

## 2. Onde cada JavaScript é executado

JavaScript é a linguagem; o ambiente que o executa determina quais recursos estão disponíveis.

| Parte | Ambiente e responsabilidade | Recursos usados |
|---|---|---|
| `src/main/` | Processo principal do Electron. Coordena o aplicativo e os recursos do computador. | `require`, arquivos, processos, janelas, bandeja, rede |
| `src/renderer/` | Página da interface. Mostra dados e recebe interação. | `window`, `document`, HTML, eventos, CSS |
| `src/preload/` | Ponte controlada entre página e processo principal. | `contextBridge`, `ipcRenderer` |
| `src/shared/` | Cálculo, interpretação e validação, sem acesso a disco, rede ou Electron. | Strings, arrays, objetos, `Map`, `Set`, parsing de YAML |
| `scripts/` | Programas de desenvolvimento executados à parte. | Node.js; alguns scripts específicos usam Electron |

**Node.js** executa JavaScript fora da página e fornece APIs para arquivos e processos. **Electron** reúne o processo principal e páginas em Chromium. Uma janela é criada com `BrowserWindow`; seu conteúdo é HTML/CSS/JS local. O renderer não tem acesso direto a `fs` nem pode usar livremente os recursos do Node: veja `nodeIntegration: false`, `contextIsolation: true` e `sandbox: true` em [janelaPrincipal.js](../src/main/janelaPrincipal.js).

**Espanso** é um executável separado. Ele detecta atalhos digitados em outros aplicativos e faz a expansão. O TextCDSP prepara seus arquivos e controla sua execução; a detecção das teclas não está implementada no renderer nem em `src/shared/`.

```mermaid
flowchart TB
  Entrada[package.json: main] --> Main[src/main/index.js: composição]
  Main --> Janela[src/main/janelaPrincipal.js: janela e IPC]
  Main --> Sync[src/main/sincronizacao.js: oficiais e cache]
  Main --> Motor[src/main/motor.js: controle do executável]
  Janela <--> Ponte[src/preload/principal.js: API exposta]
  Ponte <--> UI[src/renderer/principal: DOM e estado da tela]
  Janela --> Biblioteca[src/main/biblioteca.js: leitura e gravação]
  Biblioteca --> Shared[src/shared: regras e transformações]
  Sync --> Shared
  UI --> Shared
  Sync --> YAML[Arquivos YAML em uso]
  Motor --> Espanso[Processo Espanso]
  YAML --> Espanso
```

As setas representam dependência ou comunicação. O renderer usa diretamente apenas os módulos compartilhados carregados no HTML; para pedir leitura de disco, passa pela ponte.

### Como os módulos se conectam

No main e nos testes, o padrão é **CommonJS**:

```js
const { validarBiblioteca } = require('../shared/validador');
```

`require` carrega o módulo; a desestruturação pega a propriedade `validarBiblioteca` do objeto exportado por `module.exports`. Um arquivo pode conter funções internas e exportar só as que outras partes precisam chamar. Em [main/biblioteca.js](../src/main/biblioteca.js), `montar` é interna e `carregarBiblioteca` é pública.

Na página, os arquivos são carregados por `<script>` no fim de [index.html](../src/renderer/principal/index.html). A ordem importa: `comum.js` cria `window.CDSPComum` antes de `biblioteca.js` usá-lo. Não há bundler nem framework de interface neste projeto.

Alguns módulos compartilhados, como `busca.js`, verificam se existe `module.exports`: no Node exportam por CommonJS; no navegador publicam um objeto como `window.CDSPBusca`. O mesmo algoritmo pode ser testado no Node e usado na janela.

## 3. Primeiro estudo: um algoritmo que chega à tela

Comece pela busca, pois ela se aproxima do que você já conhece.

### A função pura

Abra [src/shared/busca.js](../src/shared/busca.js) e leia nesta ordem:

1. `normalizar`: converte valores em texto, decompõe acentos com `normalize('NFD')`, remove as marcas e passa para minúsculas.
2. `combina`: reúne `trigger`, `label`, `preview` e `categoria`; verifica se todos os termos aparecem nesse texto.
3. `filtrarSnippets`: separa a consulta em termos e usa `filter` para selecionar snippets.

Trecho real de `filtrarSnippets`:

```js
const termos = normalizar(texto).split(/\s+/).filter(Boolean);
return snippets.filter((s) => combina(s, termos));
```

`filter(Boolean)` remove termos vazios. `every`, usado em `combina`, exige que todas as palavras sejam encontradas; elas podem aparecer em campos diferentes e em qualquer ordem. Uma consulta vazia devolve todos os itens em um novo array.

Experimente em `node`, sem abrir Electron:

```js
const { filtrarSnippets } = require('./src/shared/busca');
const lista = [
  { trigger: '/acao', label: 'Ação judicial', preview: 'Pedido inicial', categoria: 'Modelos' },
  { trigger: '/prazo', label: 'Prazo', preview: 'Cinco dias', categoria: 'Modelos' },
];
filtrarSnippets(lista, { texto: 'ACAO pedido' }).map((s) => s.trigger);
// ['/acao']
```

### Quem chama o algoritmo

Agora abra [src/renderer/principal/biblioteca.js](../src/renderer/principal/biblioteca.js). Siga esta cadeia pelos nomes:

```text
evento input do elemento busca
  → aoMudarBusca()
  → atualizarLista()
  → reconstruirLinhas()
  → filtrarSnippets(dados.snippets, { texto })
  → renderLista()
  → criarItem(linha)
  → elementos inseridos no DOM
```

O algoritmo não sabe que existe uma caixa de busca. Quem lê `$('busca').value` é o renderer; quem decide quais itens combinam é o módulo compartilhado. Alterar o critério da busca e alterar a aparência dos resultados são trabalhos em arquivos diferentes.

Leia junto [test/busca.test.js](../test/busca.test.js). `assert.deepEqual` compara estruturas; `assert.equal` compara valores. Cada teste fornece uma entrada e descreve uma expectativa. Há também um teste que executa o módulo sem CommonJS para conferir sua publicação no navegador.

## 4. Como os dados mudam de forma

Um snippet passa por várias representações: texto YAML, objeto descrito pelo validador, dados enviados à tela e elementos da página.

### Arquivos viram dados em memória

Em [sincronizacao.js](../src/main/sincronizacao.js), `lerFonte(pasta)` percorre diretórios e lê `.yml`. A saída tem esta forma:

```js
[
  {
    nome: 'Modelos/saudacao.yml',
    conteudo: 'matches:\n  - trigger: /ola\n    label: Saudação\n    replace: Olá!\n',
  },
]
```

`nome` é um caminho relativo com `/`; `conteudo` ainda é uma string. `lerFonte` cuida de disco, ordenação e filtros de arquivos. Ela não decide se um atalho é válido. O limite de três níveis de pastas é verificado pelo validador; a leitura tem uma trava de profundidade própria, maior.

### YAML vira uma descrição de snippet

Em [validador.js](../src/shared/validador.js), comece pela função exportada `validarBiblioteca` no fim do arquivo e entre nas auxiliares conforme forem chamadas:

| Função ou trecho | Papel no cálculo |
|---|---|
| `lerArquivo` | Usa `yaml.parseDocument`, interpreta a estrutura e conserva informações de linha. |
| Coleta de `globalVars` em `validarBiblioteca` | Reúne variáveis globais antes dos matches, permitindo referências entre arquivos. |
| `validarVariavel` | Confere tipo e parâmetros; rejeita tipos não permitidos, incluindo `shell` e `script`. |
| `validarMatch` | Confere propriedades de um match e monta sua descrição para o app. |
| `verificarConflitosOficiais` | Detecta duplicatas com `Map` e compara atalhos para encontrar prefixos. |
| `verificarConflitosPessoais` | Acrescenta avisos de conflito com pessoais recebidos nas opções. |

A saída é `{ erros, avisos, snippets }`. Um problema traz `arquivo`, `linha`, `regra` e `mensagem`; a interface consegue apresentá-lo sem interpretar uma mensagem técnica por conta própria.

Um snippet descrito traz propriedades como `trigger`, `label`, `arquivo`, `categoria`, `tipo`, `formato`, `saida`, `campos`, `datas` e `temVariaveis`. `tipo` classifica o conteúdo para o app; `formato` identifica a saída, como `replace`, `html` ou `markdown`. Procure `contexto.snippets.push` para ver a construção completa.

**Validar não é aplicar.** O validador retorna dados e diagnósticos, podendo haver snippets junto de erros. Quem chama deve decidir se pode prosseguir. Na sincronização, `validacao.erros.length > 0` impede a gravação dos oficiais.

Experimento no REPL do Node:

```js
const { validarBiblioteca } = require('./src/shared/validador');
const r = validarBiblioteca([{
  nome: 'estudo.yml',
  conteudo: 'matches:\n  - trigger: /ola\n    label: Saudação\n    replace: Olá!\n',
}]);
r.erros; // []
r.snippets[0]; // examine tipo, formato, saida e preview
```

Depois troque `/ola` por `ola` e examine `erros`. Acrescente outro match com o mesmo trigger e localize `trigger-duplicado` em [test/validador.test.js](../test/validador.test.js).

### Dados de domínio viram dados para a interface

Abra [src/main/biblioteca.js](../src/main/biblioteca.js):

```text
montar(caminhos, agora)
  → lerOficiais + lerPessoalTexto
  → lerPessoais + validarBiblioteca
  → itens com duas partes: bruto e visivel

carregarBiblioteca(caminhos, opcoes)
  → chama montar
  → devolve a representação visível e informações auxiliares
```

`bruto` conserva os dados necessários para preparar cópia e inserção. `visivel` contém o contrato da tela: `id`, origem, rótulo, prévias e permissão de edição. A criação de `id` combina arquivo, trigger e contador de repetição. Esse identificador permite pedir uma operação sobre um item sem enviar seu conteúdo inteiro.

Observe uma distinção: ao sincronizar, os pessoais recebidos em `{ pessoais }` servem para avisos. Ao montar a Biblioteca, os matches pessoais legíveis também entram na lista que será descrita pelo validador. Leia os argumentos de cada chamada para entender qual uso está ocorrendo.

## 5. HTML, DOM e estado: como a interface é construída

Leia [index.html](../src/renderer/principal/index.html), [estilo.css](../src/renderer/principal/estilo.css), [comum.js](../src/renderer/principal/comum.js) e os trechos de renderização em [biblioteca.js](../src/renderer/principal/biblioteca.js).

- **HTML** define a estrutura inicial: seções, busca, lista e painel, com identificadores `id`.
- **CSS** define a apresentação: cores, dimensões e classes como `ativo`.
- **DOM** é a representação da página em objetos que o JavaScript pode consultar e alterar.

Em `comum.js`, `$` é um atalho para `document.getElementById`. A função `el(tag, atributos, ...filhos)` cria um elemento, preenche texto e atributos, registra cliques e acrescenta filhos. Procure seu uso em `criarItem`: um objeto passa a ser um `<li>` com elementos `<span>`.

`textContent` coloca uma string como texto. `append` adiciona nós. `replaceChildren` substitui os filhos de um elemento. Esses métodos ligam os objetos JavaScript à tela.

### O estado existe antes da renderização

No início de `renderer/principal/biblioteca.js`, observe:

| Variável | O que representa |
|---|---|
| `dados` | Última biblioteca recebida do main. |
| `arvore` | Hierarquia de pastas, arquivos e snippets. |
| `abertos` | `Set` de chaves dos nós expandidos. |
| `linhas` | Linhas que devem aparecer agora, considerando árvore e busca. |
| `cursor` e `selecionadoId` | Linha marcada e snippet selecionado; uma pasta pode ter cursor sem ter snippet selecionado. |
| `formulario` | Modo, valores e erros do formulário aberto, ou `null`. |

O padrão é **evento → alteração de estado → reconstrução dos dados visíveis → alteração do DOM**. Como não há framework, as chamadas de atualização são explícitas. Alterar `selecionadoId` sozinho não redesenha o painel.

Para estudar recursão em um caso real, abra [arvore.js](../src/shared/arvore.js): `montarArvore` organiza os itens; `linhasVisiveis` percorre os nós abertos e produz uma lista com níveis; `chavesDosAncestrais` encontra as pastas que precisam abrir para revelar um snippet. Confira entradas e saídas em [test/arvore.test.js](../test/arvore.test.js).

### Texto formatado também é tratado como dados

Em [formatacao.js](../src/shared/formatacao.js), siga `analisarHtml` → `limparNos` → `limparArvore`; depois veja `serializarArvore` e `limparHtml`. O módulo interpreta HTML, aplica a lista de tags e estilos permitidos e pode gerar HTML limpo ou uma árvore de nós.

`montarPreviewFormatado`, no main, prepara uma árvore limitada para a prévia. `montarFormatado`, no renderer, constrói os elementos um por um e confere tags e estilos novamente. O conteúdo dos snippets não é atribuído a `innerHTML`, evitando que texto armazenado se torne código executado na janela.

## 6. Como uma função da janela chega ao disco: IPC

**IPC** significa comunicação entre processos. Uma chamada JavaScript comum usa funções no mesmo ambiente; aqui a página envia um pedido ao processo principal e espera uma resposta.

Estude o caso de listar a biblioteca nestes arquivos:

1. [renderer/principal/biblioteca.js](../src/renderer/principal/biblioteca.js), função `recarregar`: `dados = await api.listar()`.
2. [preload/principal.js](../src/preload/principal.js), propriedade `listar`: chama `ipcRenderer.invoke('biblioteca:listar')`.
3. [main/janelaPrincipal.js](../src/main/janelaPrincipal.js), registro `ipcMain.handle('biblioteca:listar', ...)`: chama `carregarBiblioteca`.

`api` vem de `window.CDSPComum.api`, que aponta para `window.textcdsp`. Este objeto é exposto pelo preload com `contextBridge.exposeInMainWorld`. São nomes diferentes ao longo da mesma ligação.

```text
renderer: await api.listar()
  → preload: invoke('biblioteca:listar')
  → main: handler protegido por somenteDaJanela
  → carregarBiblioteca(caminhos, ...)
  → objeto de resposta atravessa a ponte
  → renderer: dados recebe a resposta e a árvore é reconstruída
```

O objeto recebido não é uma referência compartilhada ao estado do main. Pense em mensagens com dados serializáveis. `somenteDaJanela` verifica se o emissor é o `webContents` da janela autorizada. A função de domínio confere se o pedido faz sentido; uma proteção não substitui a outra.

Há comunicação no sentido contrário: `notificarMudanca` envia `biblioteca:mudou` com `webContents.send`; o preload registra um ouvinte por `ipcRenderer.on`; o renderer registra `api.aoMudar`. O aviso pede uma releitura, sem transportar a biblioteca inteira.

### Acompanhe uma gravação completa

Siga estas funções sem pular a volta da resposta:

```text
renderer/biblioteca.js: salvarFormulario
  → preload/principal.js: salvarPessoal
  → janelaPrincipal.js: canal pessoal:salvar
  → main/biblioteca.js: salvarPessoal → emFila
  → shared/pessoais.js: validarCamposPessoais e aplicarAlteracaoPessoal
  → main/biblioteca.js: simulação de conflitos e gravarPessoal
  → janelaPrincipal.js: notificarMudanca, se resposta.ok
  → renderer: trata sucesso ou conserva formulário com os erros
```

Em [pessoais.js](../src/shared/pessoais.js), `aplicarAlteracaoPessoal` recebe YAML e uma operação e devolve **novo texto YAML**. Ela usa a árvore do documento da biblioteca `yaml` para preservar comentários; não grava nada. `gravarPessoal`, no main, faz backup, escreve um temporário e renomeia para o destino.

O formato `{ ok: false, erros: ... }` representa falhas esperadas que o formulário sabe apresentar. Exceções com `throw` e rejeições de Promise representam outro caminho de falha, capturado por `try/catch`. Leia ambos: retornar normalmente não significa que a operação teve sucesso.

## 7. Assincronia e concorrência: por que a ordem importa

Uma `Promise` representa a conclusão futura de uma operação. Uma função `async` sempre retorna uma Promise. `await` suspende a continuação daquela função até o resultado ficar disponível; não bloqueia sozinho todo o aplicativo. Enquanto uma leitura está pendente, outros eventos podem ser processados. Um cálculo longo e síncrono pode bloquear o processo em que roda.

Observe em [index.js](../src/main/index.js):

```js
obterConfig: () => configuracao,
```

Isso passa uma **função**, que poderá consultar a configuração atual mais tarde. `obterConfig: configuracao` passaria o valor naquele momento e quebraria o contrato esperado. As funções criadas dentro de `iniciarAplicativo` conservam acesso às variáveis desse escopo: isso é uma **closure**.

O padrão aparece em `criarSincronizador`, `criarMotor` e `criarInseridor`: cada fábrica recebe dependências, mantém variáveis privadas e retorna um objeto de funções. É uma forma de organizar serviços com estado sem usar classes.

### Três estratégias para pedidos sobrepostos

| Local | Estratégia | Motivo |
|---|---|---|
| `emFila` em [main/biblioteca.js](../src/main/biblioteca.js) | Encadeia tarefas com `.then`; a próxima espera a anterior. | Duas gravações não devem ler a mesma versão e uma apagar a alteração da outra. |
| `sincronizar` em [sincronizacao.js](../src/main/sincronizacao.js) | Se já existe execução, retorna a mesma Promise. | Pedidos simultâneos podem compartilhar o resultado em curso. |
| `inserir` em [main/inserir.js](../src/main/inserir.js) | Se está ocupado, devolve `{ ok: false, ignorado: true }`. | Duas inserções disputariam janela, foco e área de transferência. |

Leia `.finally` e `finally`: eles liberam as marcas de execução mesmo quando ocorre falha. Sem isso, um erro poderia deixar o recurso permanentemente ocupado.

Em `comTempoMaximo`, da sincronização, `Promise.race` disputa a operação com um prazo. A rejeição por prazo não cancela automaticamente a operação original. No download de `origemGithub.js`, há um `AbortController` para solicitar cancelamento do trabalho de rede.

## 8. Persistência e sincronização: do cálculo ao estado em uso

Comece por [caminhos.js](../src/main/caminhos.js), função `criarCaminhos`. Ela recebe valores do ambiente e devolve um objeto de caminhos. Observe `empacotado ? ... : ...`: a origem dos recursos muda entre desenvolvimento e instalação; os dados modificáveis ficam em `%APPDATA%\TextCDSP`.

| Local | Papel |
|---|---|
| `snippets-oficiais/` no programa | Fonte embutida dos oficiais, incluída no instalador e fora do Git. |
| `engine/espanso-portable/.espanso/match/oficial/` nos dados do usuário | Oficiais efetivamente lidos pelo Espanso. |
| `pessoal.yml` ao lado de `oficial/` | Dados pessoais; a troca dos oficiais não o sobrescreve. |
| `cache/ultima-valida/` | Cópia de recuperação dos oficiais. |
| `cache/estado.json` | Hash e metadados da sincronização. |
| `config.json` | Preferências persistidas. |

Os estados em memória e em disco têm durações diferentes: `abertos` desaparece ao destruir a página; `config.json` continua existindo quando o programa fecha. Ler traz uma fotografia dos dados para a memória; gravar exige uma operação explícita.

Em [config.js](../src/main/config.js), compare `ler`, `validarEntrada` e `gravar`: carregar preferências, conferir o pedido da tela e persistir são tarefas distintas. `PADROES` fornece valores para configurações ausentes; a escrita usa temporário e renomeação.

### Leia a sincronização em duas passagens

Em [sincronizacao.js](../src/main/sincronizacao.js), leia primeiro `criarSincronizador` e sua função interna `executar`, procurando as decisões:

1. Escolher a fonte: pasta configurada tem precedência; na ausência dela, usa a embutida existente.
2. `lerFonte`: obter arquivos; indisponibilidade mantém a versão em uso.
3. Recusar fonte sem `.yml` e calcular `calcularHash`.
4. Se o hash coincide com o estado salvo e ainda há YAML oficial, encerrar sem reaplicar.
5. `validarBiblioteca`: erros impedem a aplicação; avisos são conservados.
6. `substituirPasta`: trocar os oficiais.
7. Atualizar cache e `estado.json`; publicar o estado por `aoMudar`.

Um **hash** é um resumo calculado a partir de bytes. Aqui inclui nomes e conteúdos ordenados, para a ordem de leitura do diretório não causar mudanças falsas. Detecta diferença de conteúdo; não substitui validação.

Na segunda passagem, estude `substituirPasta`: preparar uma pasta temporária, mover a anterior, colocar a nova no destino e limpar a antiga. Se uma etapa falhar, tenta restaurar a anterior e repete certos renomes que podem falhar transitoriamente no Windows.

O código chama isso de troca atômica, mas a sequência envolve vários renomes: há um intervalo entre remover o destino anterior e colocar o novo. A restauração também pode falhar. Entenda a proteção concreta e seus limites, sem interpretar o nome como uma transação garantida contra qualquer interrupção. Cache e metadados são atualizados depois; suas falhas são registradas separadamente.

As pastas temporárias ficam fora de `match/`, pois o Espanso lê YAML nas subpastas desse diretório. O comportamento de um programa externo determina, assim, a estrutura do código JavaScript.

Leia [test/sincronizacao.test.js](../test/sincronizacao.test.js), especialmente as falhas ao renomear. A função recebe `renomear` como parâmetro opcional para o teste provocar uma falha sem depender de um acidente real no disco.

## 9. Integrações externas: motor, inserção e atualização

### Controlar outro processo

Em [motor.js](../src/main/motor.js), leia `preparar`, `iniciar`, `status`, `parar` e `detectarOutroEspanso`.

`preparar` organiza a cópia portable e seus arquivos. `iniciar` usa `spawn` para executar o launcher; `status` consulta um comando de curta duração por `execFile`. A função traduz o código de saída em estados que o restante do aplicativo entende.

O retorno de `spawn` é um objeto de processo, não o resultado final do comando. Eventos como `error` e consultas posteriores de status ajudam a saber o que aconteceu. `stdio: 'ignore'`, `windowsHide` e `unref` controlam aspectos da execução externa; não são regras de expansão de snippets.

Consulte [ESPANSO-NOTAS.md](ESPANSO-NOTAS.md) para entender a evidência por trás dos comandos e arquivos usados. A implementação interna do mecanismo de expansão do Espanso não está em `src/`.

### Preparar conteúdo e produzir um efeito

Para Copiar e Inserir, acompanhe:

| Etapa | Onde estudar |
|---|---|
| Conferir pedido, reler item pelo `id` e preparar saída | `prepararCopia` e `prepararInsercao` em [main/biblioteca.js](../src/main/biblioteca.js) |
| Resolver datas e representar campos como `[campo]` na cópia | `montarTextoParaCopia` em [textoCopia.js](../src/shared/textoCopia.js), com [datas.js](../src/shared/datas.js) |
| Decidir quais snippets podem ser inseridos | `podeInserir` em [shared/inserir.js](../src/shared/inserir.js) |
| Guardar e escrever formatos da área de transferência | [areaTransferencia.js](../src/main/areaTransferencia.js) |
| Coordenar minimizar, esperar, escrever, colar e restaurar | `criarInseridor` em [main/inserir.js](../src/main/inserir.js) |

O main refaz a consulta pelo `id` e a conferência de inserção. A interface pode estar desatualizada; não basta ela ter habilitado o botão anteriormente.

Em `janelaPrincipal.js`, o handler de `biblioteca:inserir` dispara `inserirTexto(...).catch(...)` e responde `{ ok: true }` sem esperar o fim da inserção. Aqui, `ok` confirma que o pedido foi aceito após o preparo; não prova que o texto já foi colado. Falhas posteriores usam notificação.

Em `main/inserir.js`, `colarComCtrlV` executa um comando fixo do PowerShell. O texto do snippet vai pela área de transferência. Depois, `deveRestaurarAreaDeTransferencia` compara o conteúdo atual com o inserido: se a pessoa copiou outra coisa nesse intervalo, a restauração não apaga a cópia nova.

### Consultar e instalar nova versão

Leia [origemGithub.js](../src/main/origemGithub.js), [atualizacao.js](../src/main/atualizacao.js), [releaseGithub.js](../src/shared/releaseGithub.js), [versaoInstalador.js](../src/shared/versaoInstalador.js) e [semver.js](../src/shared/semver.js).

A origem busca metadados e baixa o arquivo; os módulos compartilhados interpretam esses dados e comparam versões; o atualizador coordena verificação e preparo. `prepararInstalacao` baixa para um arquivo parcial, confere SHA-256 e renomeia a cópia aprovada. Em `index.js`, `pedirInstalacao` obtém confirmação na interface, abre o instalador e encerra o aplicativo.

`criarOrigemGithub` recebe `buscar` por parâmetro. No aplicativo, `index.js` fornece `net.fetch`; nos testes, uma função falsa devolve respostas preparadas. Isso é **injeção de dependência**: o módulo sabe qual operação precisa, mas quem o monta escolhe a implementação. A consulta é acionada pelo pedido da pessoa; o temporizador de sincronização de snippets não consulta o GitHub.

## 10. Agora leia o ponto de entrada: quem liga tudo

Abra [package.json](../package.json): `main` aponta para `src/main/index.js`; `npm start` executa `electron .`, que usa essa entrada. O programa prepara serviços, registra eventos e permanece aguardando trabalho.

Em [src/main/index.js](../src/main/index.js), faça estas paradas:

1. **Antes de `iniciarAplicativo`:** caminho dos dados e trava de instância única. Uma segunda instância encerra em vez de montar outro aplicativo.
2. **Começo de `iniciarAplicativo`:** criação de caminhos, log, motor e configuração. Liste as variáveis persistentes desse escopo.
3. **Chamadas `criarAtualizador`, `criarSincronizador`, `criarInseridor` e `criarJanelaPrincipal`:** observe objetos e callbacks passados. Aqui serviços independentes ganham conexões concretas.
4. **`definirEstado`, `exclusivo`, `tentarIniciar` e `arrancar`:** estado do motor, proteção contra ações sobrepostas e ordem de partida. `arrancar` prepara o motor e tenta restaurar o cache antes de iniciar a expansão.
5. **`app.whenReady().then(...)`:** cria a bandeja, arranca o motor e instala temporizadores. A sincronização é disparada depois da tentativa de partida.
6. **`vigiar`:** consulta periodicamente o motor e decide quando tentar reiniciá-lo.
7. **`before-quit`:** impede a saída imediata, limpa temporizadores, para o motor, destrói recursos e solicita saída novamente. `encerrando` evita repetir a rotina.

`aoMudar`, `aoFalhar` e `aoAbrir` são callbacks: funções entregues a outro módulo para ele chamar na ocasião apropriada. O sincronizador não precisa importar a janela; chama `aoMudar`, e a função fornecida por `index.js` decide atualizar a bandeja e notificar a Biblioteca. Isso reduz o conhecimento que um módulo precisa ter dos demais.

Complete a leitura com [bandeja.js](../src/main/bandeja.js), [iconeFlutuante.js](../src/main/iconeFlutuante.js), [preload/icone.js](../src/preload/icone.js) e [renderer/icone/icone.js](../src/renderer/icone/icone.js). O ícone flutuante tem sua própria página e ponte. Seus cálculos de posição ficam em [posicaoIcone.js](../src/shared/posicaoIcone.js).

## 11. Teste seu entendimento sem depender da interface

Use os testes existentes como exemplos executáveis de contratos. Comece pelo teste, preveja o resultado e depois leia a implementação. Para rodar um grupo:

```powershell
node --test test/busca.test.js
node --test test/validador.test.js
node --test test/biblioteca.test.js
node --test test/inseridor.test.js
npm test
```

| Tipo de teste | O que consegue mostrar | Exemplo |
|---|---|---|
| Função pura | Entrada e saída, sem abrir app nem tocar em dados pessoais. | [busca.test.js](../test/busca.test.js), [formatacao.test.js](../test/formatacao.test.js) |
| Arquivos temporários | Resultado de leituras, gravações e trocas de pasta. | [biblioteca.test.js](../test/biblioteca.test.js), [sincronizacao.test.js](../test/sincronizacao.test.js) |
| Dependências substituídas por funções falsas | Ordem das operações e comportamento diante de falhas preparadas. | [inseridor.test.js](../test/inseridor.test.js), [origemGithub.test.js](../test/origemGithub.test.js) |
| Estrutura da interface | Presença de ligações e restrições esperadas nos arquivos. | [principal.test.js](../test/principal.test.js) |

Em `inseridor.test.js`, leia `ambiente`: ele cria uma área de transferência falsa e registra operações em um array. O parâmetro `esperar` avança um relógio lógico; o teste não espera os milissegundos reais nem envia teclas ao Windows. Ele confere a coordenação, mas não demonstra por si só que foco e colagem funcionam em outro aplicativo. Para isso, veja [TESTE-MANUAL.md](TESTE-MANUAL.md) e [WINDOWS-NOTAS.md](WINDOWS-NOTAS.md).

### Exercícios de leitura e pequenas alterações

Faça alterações de estudo em uma branch própria. Use strings em memória e pastas temporárias como laboratório.

1. **Busca:** preveja resultados com acentos, duas palavras e texto vazio. Em um teste de estudo, distribua palavras entre rótulo e prévia para explicar `every`.
2. **Árvore:** desenhe a saída de `montarArvore` para três snippets em duas pastas. Compare `linhasVisiveis` com todos os nós fechados e com uma pasta aberta.
3. **Validação:** crie strings YAML com trigger inválido, duplicata e prefixo. Identifique onde cada regra é produzida e quem impediria a aplicação.
4. **Interface:** altere um rótulo estático em `index.html`; depois localize um criado por `el` em `renderDetalhes`. Explique por que editar o HTML inicial não altera todos os textos.
5. **Gravação:** acompanhe um erro de `validarCamposPessoais` até `formulario.erros` no renderer. Identifique propriedades que precisam coincidir entre as camadas.
6. **Concorrência:** use os testes para explicar a diferença entre enfileirar gravações, compartilhar sincronização e ignorar uma segunda inserção.
7. **Composição:** encontre onde `index.js` fornece `esconderJanela` ao inseridor. Substitua mentalmente por uma função falsa que registra a chamada; reconheça a técnica em `inseridor.test.js`.

Para abrir o app, os comandos são `npm install`, `npm run baixar-espanso` e `npm start`, conforme a preparação disponível. O desenvolvimento usa o mesmo `%APPDATA%\TextCDSP` do app instalado: não cria dados isolados de estudo automaticamente. Saia do TextCDSP instalado e de outro Espanso antes de iniciar. Os exemplos em memória e testes temporários permitem estudar sem essa disputa.

## 12. Índice para voltar ao código depois

| Quero entender ou alterar… | Comece por… | Depois acompanhe… |
|---|---|---|
| O que uma busca encontra | `shared/busca.js`: `filtrarSnippets` | `renderer/principal/biblioteca.js`: `reconstruirLinhas` |
| Como pastas viram linhas | `shared/arvore.js`: `montarArvore`, `linhasVisiveis` | Estado `abertos` e `renderLista` no renderer |
| Quais atalhos são aceitos | `shared/validador.js`: `PREFIXOS_TRIGGER`, `validarMatch` | `shared/pessoais.js` e `test/prefixos.test.js` |
| Como um YAML é interpretado | `shared/validador.js`: `lerArquivo`, `validarBiblioteca` | `main/biblioteca.js`: `montar` |
| Como editar pessoais preservando comentários | `shared/pessoais.js`: `aplicarAlteracaoPessoal` | `main/biblioteca.js`: `salvarPessoal`, `gravarPessoal`, `emFila` |
| Como texto e datas são preparados | `shared/textoCopia.js`: `montarTextoParaCopia` | `shared/datas.js` e `main/biblioteca.js`: `prepararCopia` |
| Qual HTML é permitido | `shared/formatacao.js`: `conferirHtml`, `limparArvore` | `renderer/principal/biblioteca.js`: `montarFormatado` |
| Como expor uma operação à janela | `preload/principal.js`: funções expostas | Handler em `main/janelaPrincipal.js`, validação no main e chamada no renderer |
| Como preferências são salvas | `main/config.js`: `validarEntrada`, `gravar` | `main/index.js`: `salvarConfiguracao`; `renderer/principal/configuracoes.js` |
| Como oficiais chegam ao motor | `main/sincronizacao.js`: `executar`, `substituirPasta` | `main/caminhos.js` e callback `aoMudar` em `main/index.js` |
| Como o motor inicia e para | `main/motor.js`: `iniciar`, `parar`, `status` | `main/index.js`: `arrancar`, `vigiar`, `before-quit` |
| Como Inserir cola | `main/biblioteca.js`: `prepararInsercao` | `main/inserir.js`, `main/areaTransferencia.js` e `minimizarEAguardar` |
| Como novas versões são obtidas | `main/origemGithub.js`: `lerVersao`, `baixar` | `main/atualizacao.js`: `verificar`, `prepararInstalacao` |
| Como gerar oficiais a partir do Text Blaze | `scripts/converter-textblaze.js` | `test/converterTextblaze.test.js` |
| Como o executável é distribuído | `package.json`: `scripts`, `build.files`, `extraResources`, `nsis` | `scripts/baixar-espanso.js`, `scripts/publicar.js`, `build/installer.nsh` |

Os caminhos abreviados da tabela partem de `src/`, exceto os que começam por `scripts/`, `test/`, `build/` e `package.json`.

Para cada trecho estudado, tente escrever cinco respostas: **quem chama, o que entra, o que sai, qual estado ou recurso muda e como a falha chega a quem chamou**. Quando consegue responder e localizar os testes correspondentes, você já está lendo o aplicativo como um conjunto de partes conectadas.
