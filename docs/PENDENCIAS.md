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
| Aceitar hyperlinks (a tag `<a>`) nos textos formatados | — | Ver a seção abaixo. |
| Trocar a combinação do atalho do painel rápido (hoje fixa em Alt+Espaço) nas Configurações | — | A detalhar. Útil para quem usa o PowerToys Run, que também usa Alt+Espaço. |

## Aceitar hyperlinks nos textos formatados

Hoje um link colado perde o endereço e fica só o texto, e o validador recusa `<a>` nos oficiais. A lista do que um texto formatado pode ter está no CLAUDE.md (`p br b i u s span ol ul li`), então ampliá-la é decisão de quem mantém o projeto.

Passos, nesta ordem:

1. **Verificar o Espanso.** Num ambiente de teste (roteiro do fim de `docs/ESPANSO-NOTAS.md`), conferir se um `html:` com `<a href="https://...">` chega clicável no Google Docs, no Word e no PJe. Registrar como uma seção nova das notas. Se não funcionar, parar aqui.
2. **Segurança.** Aceitar só endereços `http://` e `https://` (nunca `javascript:` nem outros), e só o atributo `href`.
3. **Lista permitida.** Acrescentar `<a href>` em `src/shared/formatacao.js` e na regra do CLAUDE.md, com teste.
4. **Editor.** Botão "Link" (com o campo do endereço) e manter o link ao colar.
5. **Testes** do validador, da colagem e da ida e volta pelo editor.

## Pendências técnicas

- **Texto embaralhado ao usar vários atalhos seguidos** (relato com `EEEE`, `cccc`, `;;;;`). Não se reproduziu com teclas simuladas, nem no modo atual nem com `backend: Clipboard` (02/12/2026). Falta testar na máquina de quem relatou: Bloco de Notas novo do Windows 11, digitação real, modo atual e modo Colar. Script de teste: `teste-motor.ps1` (pedir a quem o tem).
- **Aviso "Não foi possível se conectar ao servidor de atualizações" na PGE.** Conferir no `app.log` da pessoa a linha "Falha de rede ao consultar o GitHub". Se a rede bloquear o GitHub, pedir a liberação de `api.github.com` e dos downloads de Releases à TI.

## Revisão de código de 02/12/2026 (itens menores)

- A procura automática de versão guarda a hora antes de consultar. Uma falha logo depois de ligar o computador (Wi-Fi ou VPN ainda desconectados) adia a próxima tentativa em 12 horas. Usar um intervalo menor (30 a 60 min) depois de uma falha.
- `lugarDe` (validador) chama de "seus atalhos pessoais" qualquer arquivo chamado `pessoal.yml`, até um oficial vindo de uma pasta "Pessoal" do Text Blaze. Identificar o arquivo pessoal pela origem, não pelo nome.
- `origemGithub.js` decide o tipo de erro comparando o texto de uma mensagem de `releaseGithub.js`. Trocar por um código devolvido por `lerRelease`.
- `scripts/converter-textblaze.js` imprime os avisos de formatação sem o começo da frase (as mensagens de `conferirHtml` agora são complementos). Acrescentar o começo no conversor.
- Sobras da notificação antiga de versão nova: `obterVersaoAvisada`/`aoNovaVersao` em `atualizacao.js`, `versaoAvisada` em `config.js`, `TITULO_NOTIFICACAO`/`corpoNotificacao` em `versaoInstalador.js`, e um comentário de `editor.js` que fala de "detalhe técnico" no aviso de colar. Apagar (com os testes) ou explicar por que ficam.
