# Pendências do TextCDSP

Lista do que falta decidir ou fazer, fora dos marcos de `docs/MARCOS.md`. Prazo: **CP** = curto prazo, **MP** = médio prazo, **LP** = longo prazo. Ao concluir um item, apague-o daqui e registre no commit.

## Pedidos e ideias

| Item | Prazo | Situação |
|---|---|---|
| Ver a respeito de reescrita | CP | A detalhar. |
| Implementar formatação: parte faltante | — | A detalhar: o que falta da formatação. |
| Adicionar setor no primeiro uso | LP | A detalhar. |
| Abrir já com interface | CP | A detalhar. |
| Vídeo no YouTube / manual, com acesso pela própria interface do aplicativo | — | A detalhar: onde fica o botão e se o vídeo é público. Abrir um endereço da internet a partir do app é uma exceção nova à regra de rede do CLAUDE.md. |
| Publicar na Microsoft Store, para atualização automática e homologação institucional | CP/MP | A detalhar. Muda o instalador (hoje NSIS, por usuário) e a forma de atualizar (hoje pelo GitHub). |
| Trocar a combinação do atalho do painel rápido (hoje fixa em Alt+Espaço) nas Configurações | — | A detalhar. Útil para quem usa o PowerToys Run, que também usa Alt+Espaço. |
| Espaço a mais entre parágrafos no Google Docs (P20) | CP | Visto nas capturas da P19: o Docs põe espaço entre os `<p>` do TextCDSP; o Text Blaze grava `margin:0`. Teste preparado (`;pa` a `;pd`, no kit do Marco 25). Se `margin:0` resolver, aceitar só esse valor no `<p>` e gravá-lo em todo parágrafo. |
| Células mescladas em tabelas (`colspan`) | — | Decidido em 14/12/2026: **só se for pedido pelos usuários**. Até lá, o conversor dos textos do site transforma a linha de título mesclada (8 das 9 tabelas com mesclagem; todas são horizontais) num parágrafo em negrito e centralizado logo acima da tabela, e desfaz as outras células juntas (o conteúdo fica na primeira célula). Se for pedido: teste no Google Docs (`colspan` vindo do Espanso), `colspan` no `td`/`th` em `formatacao.js`, o modelo do editor e os botões + Coluna e − Coluna com células mescladas, e os botões Mesclar e Desfazer mesclagem. Sem `rowspan`. |
| Tabelas dos oficiais `!jvmul` e `!pesqf` | — | No Text Blaze são tabelas de 1 linha (caixas); nos oficiais viraram parágrafos. Com o Marco 25 dá para recuperá-las; perguntar antes. |

## Pendências técnicas

- **Texto embaralhado ao usar vários atalhos seguidos** (relato com `EEEE`, `cccc`, `;;;;`). Não se reproduziu com teclas simuladas, nem no modo atual nem com `backend: Clipboard` (02/12/2026). Falta testar na máquina de quem relatou: Bloco de Notas novo do Windows 11, digitação real, modo atual e modo Colar. Script de teste: `teste-motor.ps1` (pedir a quem o tem).
- **Aviso "Não foi possível se conectar ao servidor de atualizações" na PGE.** Conferir no `app.log` da pessoa a linha "Falha de rede ao consultar o GitHub". Se a rede bloquear o GitHub, pedir a liberação de `api.github.com` e dos downloads de Releases à TI.

## Revisão de código de 02/12/2026 (itens menores)

- A procura automática de versão guarda a hora antes de consultar. Uma falha logo depois de ligar o computador (Wi-Fi ou VPN ainda desconectados) adia a próxima tentativa em 12 horas. Usar um intervalo menor (30 a 60 min) depois de uma falha.
- `lugarDe` (validador) chama de "seus atalhos pessoais" qualquer arquivo chamado `pessoal.yml`, até um oficial vindo de uma pasta "Pessoal" do Text Blaze. Identificar o arquivo pessoal pela origem, não pelo nome.
- `origemGithub.js` decide o tipo de erro comparando o texto de uma mensagem de `releaseGithub.js`. Trocar por um código devolvido por `lerRelease`.
- `scripts/converter-textblaze.js` imprime os avisos de formatação sem o começo da frase (as mensagens de `conferirHtml` agora são complementos). Acrescentar o começo no conversor.
- Sobras da notificação antiga de versão nova: `obterVersaoAvisada`/`aoNovaVersao` em `atualizacao.js`, `versaoAvisada` em `config.js`, `TITULO_NOTIFICACAO`/`corpoNotificacao` em `versaoInstalador.js`, e um comentário de `editor.js` que fala de "detalhe técnico" no aviso de colar. Apagar (com os testes) ou explicar por que ficam.
