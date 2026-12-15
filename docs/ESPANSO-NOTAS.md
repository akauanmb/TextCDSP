# Espanso: fatos verificados

Versão testada: **Espanso 2.4.1** (`Espanso-Win-Portable-x86_64.zip`), fixada em `espanso.lock.json`.
Testado em Windows 11 Pro (10.0.26200) com Node v26.13.0, em 26/11/2026.

Legenda:

- **VERIFICADO**: testado de fato nesta máquina. O comando e a saída estão registrados.
- **NÃO VERIFICADO**: só lido na documentação ou deduzido. Não dependa disso sem testar.

Os marcos seguintes devem usar **somente** o que está aqui.

**Não há BLOQUEIO.** Nenhuma resposta inviabiliza a arquitetura do `CLAUDE.md`. Mas há cinco pontos que mudam a implementação e precisam ser lidos antes dos Marcos 3 e 4:

1. **Primeira execução.** O motor só inicia pelo comando `launcher` se existirem três arquivos em `.espanso-runtime\kvs\`. Veja P3. Além disso, ele recria `match\base.yml` (com um snippet `:shell`) a cada partida em que o arquivo não existe. Veja P1.
2. **Nunca use `service start` no app.** O comando pode registrar o Espanso para iniciar com o Windows e conflitar com um Espanso instalado. Veja P3.
3. **Pipes na saída.** Iniciar ou reiniciar o motor com `stdio` em pipes trava o chamador. Use `stdio: 'ignore'`. Veja P3.
4. **Uma instância por vez.** Duas instâncias do Espanso não convivem na mesma sessão do Windows. Veja P4.
5. **Erro vira janela.** Um YAML com erro em `match/` abre uma janela "Troubleshooting" no usuário. Só aplique arquivos já validados. Veja P9.

---

## P1. Estrutura de pastas e pasta de configuração

**Resposta (VERIFICADO).** O zip extrai uma subpasta única, `espanso-portable\`. Dentro de `vendor\espanso\` o caminho do motor fica:

```
vendor\espanso\VERSAO.txt                      (criado por scripts/baixar-espanso.js)
vendor\espanso\espanso-portable\               <- RAIZ DO MOTOR
    espansod.exe                               executável único (18 MB)
    espanso.cmd                                wrapper (não usar a partir do Node, veja P3)
    START_ESPANSO.bat                          contém: start espansod.exe launcher
    README.txt, setupscript.iss, *.dll         DLLs do runtime C++ (precisam ficar ao lado do exe)
    .espanso\                                  PASTA DE CONFIGURAÇÃO (vazia no zip)
    .espanso-runtime\                          PASTA DE RUNTIME E LOGS (vazia no zip)
```

Pasta de configuração (`.espanso\`), depois que o motor roda:

```
.espanso\config\default.yml        deve existir, senão o motor dá erro (veja abaixo)
.espanso\match\*.yml               snippets (carregados recursivamente, veja P6)
.espanso\match\packages\           criada pelo motor; não usamos
```

Pasta de runtime (`.espanso-runtime\`), depois da primeira execução:

```
espanso.log                        LOG ÚNICO (daemon e worker). Fica travado para escrita enquanto o motor roda; leitura funciona.
espanso-daemon.lock, espanso-worker.lock
kvs\has_completed_wizard, kvs\has_displayed_welcome, kvs\has_selected_auto_start_option   (cada um com o texto "true")
*.ico, *.png                       ícones extraídos pelo motor
```

Comando e saída:

```
> espansod.exe path        (sem config/default.yml)
thread 'main' panicked ... unable to load config: missing config directory      [exit 101]
> espansod.exe path        (com .espanso\config\default.yml)
Config: C:\...\.espanso
Packages: C:\...\.espanso\match\packages
Runtime: C:\...\.espanso-runtime                                                [exit 0]
```

Observações:

- O motor entra no modo portable pela pasta `.espanso\` ao lado do `espansod.exe`. Isso decorre do `README.txt` e da saída de `path`. **NÃO VERIFICADO**: o que acontece se essas pastas não existirem (provavelmente usaria `%APPDATA%\espanso`). Por isso, nunca apague `.espanso\` nem `.espanso-runtime\`.
- Sem `config\default.yml` o comando `path` falha. O app deve sempre gravá-lo.
- **VERIFICADO:** se o `launcher` iniciar com `.espanso\` **vazia** (como vem no zip), o motor gera sozinho o conjunto padrão do Espanso: `config\default.yml` (2138 bytes, quase tudo comentado) e `match\base.yml` (1132 bytes, snippets de exemplo `:espanso`, `:date` e `:shell`). O `:shell` executa comandos, então esse arquivo nunca pode ficar.
- **VERIFICADO: o `launcher` recria `match\base.yml` a cada partida em que ele não existe**, mesmo com outros arquivos em `match\` (apaguei o arquivo e reiniciei: voltou; com `match\` vazia, também). O `config\default.yml` existente é preservado (não foi sobrescrito).
- **VERIFICADO: apagar o `base.yml` não basta.** O que impede a recriação é **existir** um `match\base.yml` nosso. Testei com um arquivo de duas linhas (`# comentário` e `matches: []`): o motor o respeitou, o log não teve erros e o `match list` mostrou só os snippets reais.
- Portanto o `motor.preparar()` deve, **antes** de iniciar o motor: criar `config\` e `match\`; gravar o `default.yml`; e gravar um `match\base.yml` vazio (`matches: []`) no lugar do padrão, regravando-o se o conteúdo for o do Espanso. Isso cumpre o objetivo da regra do `CLAUDE.md` ("remover o base.yml padrão"), mas por substituição, não por remoção. Esse arquivo nunca entra na validação nem na biblioteca.
- Nada foi gravado fora da pasta do motor nesses testes (`%APPDATA%\espanso` e `%LOCALAPPDATA%\espanso` não foram criadas).
- **VERIFICADO (Marco 3):** um arquivo em `match\` **só com comentários** (sem `matches:`), como o `pessoal.yml` inicial, é aceito: nenhum WARN/ERROR no log e nenhum processo `modulo troubleshoot`.

**Para os caminhos do Marco 3:** raiz do motor = `<origem>\espanso-portable`. Config = `<raiz>\.espanso`. Match = `<raiz>\.espanso\match`. Log do motor = `<raiz>\.espanso-runtime\espanso.log`.

---

## P2. Copiar a pasta para outro lugar

**Resposta (VERIFICADO): funciona.** A pasta inteira pode ser copiada. A cópia usa a configuração que estiver dentro dela.

Teste: copiei a pasta do portable para `%TEMP%\teste espanso çã B`, um caminho com espaços e acentos. Nela coloquei uma configuração diferente (só o snippet `/sob`).

```
> espansod.exe path     (na cópia)
Config: C:\Users\...\Temp\teste espanso çã B\.espanso
Runtime: C:\Users\...\Temp\teste espanso çã B\.espanso-runtime
> espansod.exe match list
/sob - so existe na copia B                      <- só o snippet da cópia, nenhum da original
> launcher (com os arquivos kvs, veja P3)  => service status = 0 (ativo) em 289 ms
```

O log da cópia grava os caminhos da própria cópia. O app pode, então, copiar o motor para `%APPDATA%\TextCDSP\engine\` e usar de lá.

Cuidado: o Windows pode devolver o caminho em formato curto (8.3), como `C:\Users\AKAUAN~1\...`, em vez do longo. Ao comparar caminhos, normalize com `fs.realpathSync.native`.

---

## P3. Iniciar, parar, status e reiniciar

Todos usam `espansod.exe` **diretamente**, com a pasta do motor como `cwd`.

**Não use o `espanso.cmd` a partir do Node.** VERIFICADO: via `child_process` ele retorna a saída vazia (stdout e stderr), embora os códigos de saída sejam os mesmos. O `espansod.exe` chamado direto funciona, tanto com pipes quanto com arquivos, para os comandos de curta duração.

| Ação | Comando | Resultado (VERIFICADO) |
|---|---|---|
| **Iniciar** | `espansod.exe launcher` | Ver abaixo. É o que o `START_ESPANSO.bat` usa. **Use este.** |
| **Parar** | `espansod.exe service stop` | Exit 0, 230 ms, encerra launcher, daemon e worker. Se já parado: exit 4, stderr "espanso is not running!". |
| **Status** | `espansod.exe service status` | Exit 0 (stdout "espanso is running") ou exit 4 (stderr "espanso is not running"). 20 ms. |
| **Reiniciar** | `espansod.exe service restart` | Exit 0, ~750 ms. Mata e recria launcher/daemon/worker. Não registra nada no Windows. Veja a atenção sobre stdio abaixo. |
| **Pausar expansões** | `espansod.exe cmd disable` | Exit 0 (o efeito ao digitar não foi verificado, veja abaixo). |
| **Retomar expansões** | `espansod.exe cmd enable` | Exit 0. Com o motor parado: exit 2, stderr "Worker process is not running, please start Espanso first." |
| Alternar | `espansod.exe cmd toggle` | Exit 0. |

Exit codes observados de `service status`: **0 = ativo, 4 = parado**. Qualquer outro valor deve ser tratado como "erro".

**NÃO VERIFICADO:** que `cmd disable` realmente impede a expansão ao digitar (o comando retorna 0, mas não dá para digitar por script; veja P7). Isso precisa de teste manual no Marco 3. O plano alternativo para "Pausar" é `service stop` e `launcher`.

### Iniciar a partir do Node (VERIFICADO)

```js
const filho = spawn(caminhoDoEspansod, ['launcher'], {
  cwd: pastaDoMotor, detached: true, stdio: 'ignore', windowsHide: true,
});
filho.unref();
```

- Retorna na hora (6 ms). `service status` passa a dar 0 em **~300 ms**.
- Fica residente: `launcher` é o processo raiz e tem o `daemon` como filho. O `daemon` tem o `worker` como filho.
- Não abre janela de console (`windowsHide`) e não cria atalho de inicialização.
- Se o Electron morrer sem parar o motor, o `launcher` continua vivo. Por isso o app precisa encerrar motor órfão na inicialização (P4 mostra como achá-lo).

### ATENÇÃO 1: sem `stdio: 'ignore'` o chamador trava

O daemon herda o `stdout` e escreve o log nele. Com `stdio` em pipes, um `spawnSync('service','start')` ficou preso até o timeout de 60 s (`ETIMEDOUT`) e despejou o log inteiro do motor no `stdout`. Vale para `launcher`, `service start` e `service restart`. Use `stdio: 'ignore'` (ou um arquivo) ao iniciar ou reiniciar. Para `stop`, `status`, `cmd` e `match list`, pipes funcionam normalmente.

### ATENÇÃO 2: primeira execução e os arquivos `kvs`

Com `.espanso-runtime\` vazia, o `launcher` **não sobe o daemon**: ficou 6 s residente, sem filhos, sem janela visível e com `service status` = 4. Com os três arquivos abaixo criados antes, ele sobe em 289 ms:

```
.espanso-runtime\kvs\has_completed_wizard
.espanso-runtime\kvs\has_displayed_welcome
.espanso-runtime\kvs\has_selected_auto_start_option
```

Cada um com o texto `true` (4 bytes, sem quebra de linha), exatamente como o próprio motor os grava. É a causa mais provável: o `launcher` espera o assistente de primeira execução. Isso é uma dedução; o fato verificado é que **com os arquivos funciona e sem eles trava**. O `motor.preparar()` deve criá-los quando não existirem.

### ATENÇÃO 3: `service start` registra autostart (não use)

Na primeira execução (sem `kvs`), `service start` imprimiu "service registered correctly!" e criou `espanso.lnk` em `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\`. Isso fez o Espanso iniciar com o Windows por conta própria.

- O nome `espanso.lnk` é o mesmo de uma instalação normal do Espanso. O comando `service check` chegou a avisar "already registered, but it points to another executable". Ou seja, o nosso `service start` poderia sobrescrever o autostart do Espanso do usuário.
- Com os `kvs` já presentes, um segundo `service start` retornou 0 em 236 ms e não criou atalho. Mesmo assim, evite: o `launcher` não tem esse risco.
- `service unregister` remove o atalho (exit 0). Sem registro: exit 1, "entry not found". `service check`: exit 0 se registrado, exit 2 se não.
- O início com o Windows é responsabilidade do **nosso app** (`app.setLoginItemSettings`), nunca do Espanso.

---

## P4. Nome do processo e como diferenciar a nossa instância

**Nome do processo (VERIFICADO):** `espansod.exe`. Há um só executável e vários processos, distinguíveis pelo argumento:

```
espansod.exe launcher
espansod.exe daemon
espansod.exe worker --monitor-daemon [--start-reason config_changed]
espansod.exe modulo troubleshoot     (só aparece com erro de configuração, veja P9)
```

`tasklist /FI "IMAGENAME eq espansod.exe"` mostra só o nome, **sem caminho**. Para saber de qual pasta o processo vem, use o CIM (VERIFICADO, 380-480 ms a partir do Node):

```js
execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  "Get-CimInstance Win32_Process -Filter \"Name='espansod.exe'\" | " +
  'Select-Object ProcessId,ParentProcessId,ExecutablePath,CommandLine | ConvertTo-Json -Compress'],
  { encoding: 'utf8', windowsHide: true });
```

O `wmic` não existe nesta máquina. Cuidados com o JSON: com um só processo o resultado é um objeto, não uma lista; com zero, a saída é vazia.

**Critério para o `detectarOutroEspanso()`:** existe processo `espansod.exe` cujo `ExecutablePath` (normalizado com `realpathSync.native`, sem diferenciar maiúsculas) **não** esteja dentro de `<dados>\engine\`. Esses são "de outro Espanso". Os que estiverem dentro da nossa pasta e sobrarem de uma execução anterior são "motor órfão" e podem ser encerrados.

**Por que o app precisa detectar (VERIFICADO):** duas instâncias não convivem. Com A rodando, ao iniciar B (outra pasta):

- o `launcher` de B terminou em 55 ms com código 101;
- o log de B registrou `unable to initialize IPC server: Acesso negado. (os error 5)` e `unable to register hotkey: ALT+SPACE`.

O motivo é que o pipe nomeado (`\\.\pipe\espansodaemonv2`) e o atalho Alt+Espaço são globais na sessão. Um Espanso instalado normalmente, rodando, impediria o nosso de funcionar (e vice-versa). O que `service status` informa é por pasta de runtime, não global: com A rodando, o status de B dava "parado".

**NÃO VERIFICADO:** o caminho de um Espanso instalado normalmente. Pelo `setupscript.iss` do pacote, o instalador oficial usa `{autopf}\Espanso` com `PrivilegesRequired=lowest` (ou seja, `%LOCALAPPDATA%\Programs\Espanso\`) e o mesmo `espansod.exe`. Por isso o critério acima é por pasta, não por nome de arquivo.

---

## P5. Chaves para desligar ícone e notificações

**Resposta:** as chaves existem em `config\default.yml` e têm os nomes esperados.

```yaml
show_icon: false
show_notifications: false
```

- **VERIFICADO:** as duas cadeias existem no `espansod.exe` (busca no binário) e foram aceitas em `default.yml` sem nenhum aviso no log. Com `show_notifications: true`, o worker registra `unable to find espanso AppUserModelID in the list of registered ones, falling back to Powershell`; com `false`, esse aviso some. Isso mostra que a configuração é lida e muda o comportamento.
- **Documentação oficial** (espanso.org/docs/configuration/options): `show_icon` "if false, avoid showing the espanso icon on the system's tray bar", padrão `true`; `show_notifications` "if false, disable all notifications", padrão `true`. Ambas só valem em `default.yml`.
- **NÃO VERIFICADO:** que o ícone da bandeja realmente não aparece. Não há como checar por API; confira visualmente (inclusive na área oculta, no "^" da bandeja) no teste do Marco 3.
- **VERIFICADO:** chave desconhecida em `default.yml` (testei `chave_inventada: 123`) é ignorada, sem erro nem aviso. Erros de digitação em chaves, portanto, não são detectados.
- **NÃO VERIFICADO (só documentação):** `toggle_key` vem desligada por padrão. `auto_restart` é `true` por padrão. (`search_shortcut`: ver P16.)
- **VERIFICADO:** mesmo com `show_notifications: false`, um erro de configuração abre uma janela do módulo "Troubleshooting" (P9). Essas chaves não a impedem.

---

## P6. Subpastas de `match/` e arquivos iniciados por `_`

**Resposta (VERIFICADO), via `espansod.exe match list` e confirmado no daemon:**

| Caso | Carregado? |
|---|---|
| `match\oficial\x.yml` | **Sim** |
| `match\oficial\sub\y.yml` (sub-subpasta) | **Sim** (recursivo) |
| `match\_ignorado.yml` | Não |
| `match\oficial\_z.yml` | Não |
| `match\_pasta\q.yml` (arquivo normal dentro de pasta iniciada por `_`) | **Sim** |
| `match\oficial\w.yaml` | Sim (aceita `.yaml`) |
| `match\oficial\v.txt` | Não |
| `match\pessoal.yml.bak` e `match\pessoal.yml.tmp` (com YAML válido dentro; testado no Marco 5) | Não (só `.yml` e `.yaml` são lidos) |

Conclusões:

- A regra do `_` vale só para o **nome do arquivo**. Uma **pasta** iniciada por `_` não é ignorada.
- **Para o Marco 4:** pastas temporárias dentro de `match/` (`oficial.novo/`, `oficial.antigo/`) seriam carregadas se o Espanso as lesse no meio da troca. Prefira montar a pasta nova **fora** de `match/` (por exemplo em `<dados>\cache\`, no mesmo volume) e só depois renomeá-la para `match\oficial`. Evite também criá-la dentro de `.espanso\`, que o motor vigia por inteiro (P7). Na troca que testei (criar `oficial.novo`, renomear, apagar `oficial.antigo`, tudo em milissegundos) houve só uma recarga, mas não dependa disso.
- A ordem em que o Espanso lista os matches não é estável.

**Marco 10 (árvore de pastas, VERIFICADO):** numa cópia do motor, a pasta `match\oficial\` montada pela própria sincronização (`substituirPasta`) com `exemplos.yml`, `Medicamentos\contestacao.yml`, `Medicamentos\Recursos\agravo.yml` e `Medicamentos\Recursos\Agravos\interno.yml` (três níveis de subpastas) foi lida inteira: `espansod.exe match list -t` devolveu `/hoje`, `/cont`, `/agravo` e `/interno`. As pastas `_historico` e `_pasta` da fonte não são copiadas (a sincronização as ignora), então o Espanso nunca as vê. Que os atalhos de cada nível **expandem ao digitar** continua **NÃO VERIFICADO** até o teste manual.

---

## P7. Recarga automática ao mudar arquivos de `match/`

**Resposta (VERIFICADO): recarrega sozinho, em ~1,5 s.**

Com o daemon rodando, medi o tempo até o log registrar `configuration change detected, restarting worker process...`:

| Ação em `match\` | Recarga detectada em |
|---|---|
| criar `oficial\p7.yml` | 1526 ms |
| alterar o arquivo | 1575 ms |
| criar `pessoal.yml` | 1561 ms |
| apagar `oficial\p7.yml` | 1649 ms |
| criar `oficial\_ign.yml` (arquivo `_`) | 1550 ms |
| trocar a pasta `oficial` (renomear) | 1676 ms |

Detalhes:

- Cada mudança reinicia o **worker** (o daemon continua). O log mostra `exiting worker process...` e depois `spawning the worker process...`.
- Às vezes o evento vem duas vezes (duas recargas seguidas, com ~1 s entre elas). É inofensivo.
- Até um arquivo iniciado por `_` dispara a recarga (o filtro vale só na leitura).
- O watcher vigia `.espanso\` inteira, inclusive `config\default.yml`. Mudar uma chave lá também reinicia o worker.
- **NÃO VERIFICADO:** que o snippet novo expande ao digitar. O Espanso ignora teclas sintéticas (a opção `win32_exclude_orphan_events` é `true` por padrão) e eu não consigo digitar por script. Confirme no teste manual: alterar um snippet e ver o efeito no Google Docs em ~2 s.
- Quando o motor está parado, nada recarrega. Ele lê tudo ao iniciar.

---

## P8. Chaves desconhecidas e `label`

**Resposta (VERIFICADO):**

- **`label` é aceito.** `match list -j` retorna o campo `"label": "Rotulo A"`. Sem `label`, retorna `"label": null`. Também aparece na busca do Espanso (Alt+Espaço).
- **Chave desconhecida num match (ex.: `categoria: x`) é ignorada em silêncio.** Sem erro e sem aviso: nem no `match list` (exit 0, stderr vazio) nem no log do daemon. O match carrega normalmente e o campo é descartado (`categoria` não aparece no JSON).
- Consequência: o Espanso não avisa de erros de digitação em nomes de chaves (`replce`, `trigers`). A regra de validação do Marco 2 precisa rejeitá-los. Nos oficiais, o conjunto de chaves permitido é definido pelo nosso validador.

---

## P9. Arquivo YAML inválido: efeito nos outros e onde aparece o erro

**Resposta (VERIFICADO):** os outros arquivos continuam funcionando, e o erro aparece **só no log** (e numa janela).

| Defeito | Resultado |
|---|---|
| YAML com sintaxe quebrada (indentação errada, `[` aberto) | O **arquivo inteiro** é descartado. Os demais carregam. |
| Match sem `replace`/`html`/`markdown` | Só **aquele match** é descartado. Os outros matches do mesmo arquivo carregam. |
| Dois matches com o mesmo trigger (em arquivos diferentes) | **Ambos** carregam, sem aviso. Não se sabe qual vence. |
| Um trigger prefixo de outro (`/dup` e `/dupla`) | Ambos carregam, sem aviso. |
| Var com `type` inexistente | O match carrega. O erro só apareceria ao expandir. |

Onde o erro aparece:

- **Log** (`.espanso-runtime\espanso.log`), com arquivo, linha e coluna, uma vez para o daemon e outra para o worker:
  ```
  [WARN] ------- detected some errors in the configuration: -------
  [WARN] >>> ...\.espanso\match\oficial\quebrado.yml
  [ERROR] unable to load match group ...\quebrado.yml
      0: failed to parse YAML match group
      1: did not find expected '-' indicator at line 3 column 4, while parsing a block collection at line 2 column 3
  [ERROR] match triggered by "triggers: [\"/bad2\"]" does not produce any effect. Did you forget the 'replace' field?
  ```
- **CLI:** `espansod.exe match list` **não** mostra erro algum (pula o defeito em silêncio, exit 0).
- **Janela:** o módulo `espansod.exe modulo troubleshoot` sobe como processo e, na primeira ocorrência, apareceu uma janela visível chamada "Troubleshooting", mesmo com `show_notifications: false`. Não consegui reproduzir a janela visível numa segunda ocorrência, mas o processo `modulo troubleshoot` voltou a aparecer.

**Consequência para o app:** nunca deixe o Espanso ler um arquivo não validado. Um erro em `pessoal.yml` (editado à mão) também exibiria essa janela ao usuário. Os conflitos de trigger (duplicado, prefixo) não são detectados pelo Espanso e dependem inteiramente do nosso validador.

---

## P10. Listar matches ou validar sem iniciar o daemon

**Resposta (VERIFICADO): listar sim; validar não.**

`espansod.exe match list` funciona **sem o daemon**, lê a pasta de configuração do portable e retorna exit 0 em ~25 ms:

```
> espansod.exe match list
/cont - Trata-se de ação de obrigação de fazer ajuizada em face do ESTADO DE MATO GROSSO, ...
/hoje - Cuiabá-MT, {{data}}.
...
```

Opções (do `--help`): `-j/--json` (saída JSON com `triggers`, `replace` e `label`; testado só com matches `replace`), `-t/--only-triggers`, `-n/--preserve-newlines`, `--class`, `--exec`, `--title`. A opção é `-t`, não `--onlytriggers`.

Não existe comando de validação: erros de arquivo são pulados em silêncio (P9). Por isso a validação é responsabilidade do `src/shared/validador.js`.

Outros subcomandos do `--help` (não usados): `cmd`, `edit`, `env-path`, `log`, `package`, `path`, `service`, `stats`, `workaround`. `service register` e `env-path` alteram o Windows (autostart e PATH). **Não os use.**

---

## P11. Atalhos iniciados por `;` `!` `#` `=` `+`

**Resposta:** o Espanso **carrega** os seis caracteres (`/ ; ! # = +`) como início de trigger (VERIFICADO). Que cada um **expande ao digitar** está **NÃO VERIFICADO** até o teste manual do Marco 9.

**Como verifiquei (VERIFICADO):** numa cópia do motor em `%TEMP%` (como no roteiro de teste manual, sem tocar em `vendor\`), com `config\default.yml` do app, um `base.yml` vazio e um arquivo `match\prefixos.yml` com um match por caractere (`/ola`, `;ola`, `!ola`, `#ola`, `=ola`, `+ola`, todos entre aspas). Comando e resultado:

```
> espansod.exe match list -j        (exit 0)
[ { "triggers": ["/ola"], "replace": "texto-barra", "label": "Barra" },
  { "triggers": [";ola"], ... }, { "triggers": ["!ola"], ... }, { "triggers": ["#ola"], ... },
  { "triggers": ["=ola"], ... }, { "triggers": ["+ola"], ... } ]
```

`match list -t` também devolveu os seis triggers. Nenhum foi descartado, e a cópia foi apagada ao final.

**Não subi o daemon neste teste:** havia um TextCDSP instalado em execução na máquina, com o `espansod.exe` dele (P4: um segundo Espanso não inicia). O `match list` não precisa do daemon (P10), então a carga ficou verificada. O efeito ao digitar fica para o teste manual.

**Cuidado com o YAML: escreva o atalho sempre entre aspas.** Verificado com o validador:

| Atalho no arquivo, sem aspas | Resultado |
|---|---|
| `trigger: !ola` | Erro: o `!` abre uma *tag* do YAML. O match fica sem trigger (`trigger-ausente`). |
| `trigger: #ola` | Erro: o `#` começa um comentário. O match fica sem trigger (`trigger-ausente`). |
| `trigger: ;ola`, `=ola`, `+ola`, `/ola` | Funcionam, mas use aspas em todos, por padrão. |

O app grava o atalho pessoal sempre entre aspas duplas, então o problema só existe em arquivo escrito à mão. O modelo do `pessoal.yml` avisa disso.

**Por que estes seis e não outros** (decisão do Marco 9, ver `docs/MARCOS.md`): ficam fora as teclas mortas do teclado ABNT2 e do US-Internacional (`´ ` ~ ^ ¨ ' "`), que esperam a tecla seguinte; `- . , : _ & ? %`, comuns dentro de palavras, números e endereços; `@`, que abre o menu de menções do Google Docs; `\` (caminhos) e `*` (formatação automática). A lista está em `PREFIXOS_TRIGGER`, em `src/shared/validador.js`.

**Para confirmar no teste manual (Google Docs e Bloco de Notas):** criar `;ola`, `!ola`, `#ola`, `=ola` e `+ola` pela Biblioteca e digitar cada um. O que não expandir sai de `PREFIXOS_TRIGGER` e é registrado aqui.

**Atualização de 27/11/2026: `-` e `\` também.** Os atalhos antigos do Text Blaze (112 de 148) começam por `-` (nomes da equipe) e `\` (triagem, ofícios...), e os dois entraram em `PREFIXOS_TRIGGER`. **VERIFICADO** na mesma cópia do motor: `match list -j` devolveu `-ola`, `\ola` e `\dois` (o JSON mostra a barra como `\\`), escritos nos três jeitos que o YAML aceita (`"-ola"`, `'\ola'` e `"\\dois"`). **NÃO VERIFICADO:** que expandem ao digitar, e o efeito do `-` no meio de palavras com hífen e do `\` em caminhos de arquivo (os riscos que levaram a deixá-los de fora da lista no Marco 9). No YAML escrito à mão, `"\ola"` (UMA barra entre aspas duplas) é **erro de YAML**; use aspas simples ou duas barras.

---

## P12. Um bloco literal cujo texto começa por TAB derruba o arquivo inteiro

**Resposta (VERIFICADO):** o leitor de YAML do Espanso interpreta de outro jeito, e **descarta o arquivo inteiro**, um bloco literal (`|`) cuja primeira linha de texto começa por TAB, quando a linha seguinte começa por espaço. A biblioteca `yaml` do projeto (e o validador) leem esse mesmo arquivo sem problema, então **o validador não detecta**, e o Espanso não avisa (P9).

**Como apareceu:** os 148 snippets convertidos do Text Blaze passaram no validador com 0 erros e 0 avisos, mas `espansod.exe match list -j` devolveu **138**. Os 10 que faltavam eram todos os snippets de **dois arquivos inteiros**. Isolando cada snippet, só 3 quebravam (`\textrepet`, `\cbaf` e `/pedmed`), mas um erro derruba os outros do mesmo arquivo. Bisseção do `\cbaf`: o texto da opção "Incluir" tem como 1ª linha `<TAB>texto...` e como 2ª linha ` texto...` (um espaço no começo).

| Caso, num bloco literal | Espanso |
|---|---|
| 1ª linha começa por TAB, 2ª linha começa por espaço | **Descarta o arquivo inteiro** |
| O mesmo texto entre aspas duplas (`"...\n..."`) | Carrega |
| TAB no começo da 2ª linha; linha só com TAB; TAB no meio da linha; linha mais recuada; TAB e espaços misturados; 1ª linha com espaço e indicador de recuo (`|2`) | Carregam (nove casos mínimos) |

**Consequências:**

- O conversor do Text Blaze (`scripts/converter-textblaze.js`) usa bloco literal **só** para texto que não começa por espaço em branco; os outros vão entre aspas duplas.
- **A conferência confiável é contar:** depois de gerar ou editar os snippets oficiais, `espansod.exe match list -t` numa cópia do motor (ver o roteiro abaixo) deve listar **o mesmo número** de atalhos do validador. Número menor = algum arquivo foi descartado.
- Quem editar à mão um YAML oficial deve evitar começar um bloco literal por TAB ou por espaço.

**Outro defeito, da biblioteca `yaml` (não do Espanso):** um texto com uma linha só de espaço (`" \n "`) escrito entre aspas duplas com dobra de linha volta, ao reler, com uma barra de verdade no lugar da linha. O conversor usa `doubleQuotedAsJSON` para evitar, e confere por ida e volta cada arquivo antes de gravar.

---

## P13. Formatação em matches `html` (Google Docs)

**Resposta (VERIFICADO em 30/11/2026, Google Docs): negrito, itálico, sublinhado, tachado, cor, grifo, fonte, tamanho, listas e variáveis chegam, tanto pelo Espanso quanto pelo "Copiar texto".** Nada precisou de ajuste: a lista da decisão 4 dos Marcos 14 a 17 (`b i u s span ol ul li`; `color`, `background-color`, `font-family`, `font-size`) funciona inteira.

**Como verifiquei:** numa cópia do motor em `%TEMP%` (roteiro do fim deste arquivo; `vendor\` intocado), com nove matches `html:` de `;fa` a `;fi`. O TextCDSP instalado foi fechado antes (P4) e a cópia foi apagada ao final. `espansod.exe match list -t` e `-j` listaram os nove (exit 0), o log não teve nenhum `ERROR` ou `WARN`, e o validador do projeto deu 9 snippets, 0 erros. Os atalhos foram digitados num documento novo do Google Docs. O "Copiar texto" foi reproduzido por um script Electron temporário (fora do git) que chama `areaTransferencia.escreverFormatado` com o html do caso f, colado com Ctrl+V.

| Caso | Marcação testada | Espanso (Docs) | Copiar texto (Docs) | Bloco de Notas |
|---|---|---|---|---|
| a. negrito, itálico, sublinhado, tachado | `<b> <i> <u> <s>` | VERIFICADO: os quatro | NÃO VERIFICADO (não testado isolado) | NÃO VERIFICADO (só o `;ff`) |
| b. cor do texto | `<span style="color:#c00000">` e `#0000ff` | VERIFICADO | VERIFICADO (azul, no 2º parágrafo) | NÃO VERIFICADO (só o `;ff`) |
| c. grifo | `<span style="background-color:#ffff00">` e `#00ff00` | VERIFICADO | NÃO VERIFICADO (só dentro do caso f) | NÃO VERIFICADO (só o `;ff`) |
| d. fonte | `font-family:'Times New Roman'`, `Courier New`, `Arial` | VERIFICADO: as três | VERIFICADO (Times e Courier New) | NÃO VERIFICADO (só o `;ff`) |
| e. tamanho | `font-size:14pt` e `18pt` | VERIFICADO: os dois | VERIFICADO (14 pt e 18 pt) | NÃO VERIFICADO (só o `;ff`) |
| f. tudo num mesmo `span` | cor + grifo + fonte + tamanho + `<b>` | VERIFICADO | VERIFICADO | VERIFICADO: texto puro |
| g. listas | `<ol>` e `<ul>` com `<li>` | VERIFICADO | NÃO VERIFICADO | NÃO VERIFICADO |
| h. formulário, campo dentro de `<b>` e de um `span` com cor | `{{form1.campo}}` | VERIFICADO | não se aplica | NÃO VERIFICADO |
| i. variável `date` dentro do html | `{{data}}` em `<b>` e em `span` com cor | VERIFICADO | não se aplica | NÃO VERIFICADO |

**Caracteres especiais num campo de formulário (caso h): VERIFICADO.** O texto `<teste> & "cia"` digitado no campo apareceu no Google Docs exatamente como digitado, em negrito (e, na segunda ocorrência, em azul). Não somem, não quebram o texto e não são tratados como tag. O resultado vem do relato do usuário ("tudo certo"). Isso vale para o que a pessoa digita no formulário. O html que o app grava (Marco 15 em diante) deve escapar `<`, `>` e `&` no texto ao serializar; isso é decisão de projeto, não foi testado aqui.

**Word (VERIFICADO só com o `;ff`, por relato do usuário):** a formatação chegou, **menos o tamanho**. Sem importância para este projeto: o setor não usa o Word. A causa não foi investigada.

**Bloco de Notas (VERIFICADO só com o `;ff`):** entrou como **texto puro**, sem tags. O motivo provável é que o Espanso põe o texto puro na área de transferência junto do html (dedução; não inspecionei a área de transferência).

**Observações:**

- `match list -j` mostra o conteúdo de um match `html:` sob a chave `"replace"`, com as tags. O JSON **não distingue** `html:` de `replace:`; só o que aparece ao digitar mostra a diferença.
- Um `html:` em bloco dobrado (`>-`) junta as linhas com um espaço (visível no caso g: `...</p> <ol>...`). Não houve efeito visível no Google Docs.
- **NÃO VERIFICADO:** itálico, sublinhado e tachado pelo "Copiar texto"; listas pelo "Copiar texto"; grifo isolado pelo "Copiar texto" (foi verificado dentro do caso f); outros programas além do Google Docs, do Bloco de Notas e do Word (o PJe, por exemplo); o `Inserir` (usa o mesmo caminho do "Copiar texto", mas não foi exercitado, e só passa a aceitar html no Marco 15).

**Conclusão para os Marcos 15 a 17:** a lista de estilos permitidos da decisão 4 pode ser adotada sem corte. Nenhum motivo para parar antes do Marco 15.

---

## P14. Escolhas com html, alinhamento, linha em branco e listas (Google Docs)

**Resposta (VERIFICADO em 30/11/2026, Google Docs): o valor de uma variável `choice` entra no html SEM escape (pode ter tags, inclusive um pedaço desequilibrado que fecha e abre `<p>`), o `text-align` do `<p>` funciona nos quatro valores, e uma linha em branco precisa ser `<p>&nbsp;</p>`: `<p><br></p>` e `<p></p>` NÃO geram linha em branco.**

**Como verifiquei:** numa cópia do motor em `%TEMP%` (roteiro do fim deste arquivo, com o TextCDSP instalado fechado, P4), dez matches `html:` de `;ta` a `;tj`. O validador do projeto aceitou e o `match list -t` listou os dez, sem `ERROR` ou `WARN` no log. O usuário digitou cada atalho num documento novo do Google Docs. A cópia foi apagada ao final.

| Caso | O que foi testado | Resultado no Google Docs |
|---|---|---|
| `;ta` | `choice` cujo valor é `<b>negrito</b> e <span style="color:#c00000">vermelho</span>` | VERIFICADO: negrito e vermelho, sem nenhuma tag escrita |
| `;tb` | `choice` cujo valor atravessa parágrafos: `fim do primeiro</p><p style="text-align:center">B2...` | VERIFICADO: três parágrafos, o do meio centralizado |
| `;tc` | `<p style="text-align:...">` com `justify`, `center`, `right` e `left`; justificado com `<b>` e `<span>` dentro | VERIFICADO: os quatro alinhamentos |
| `;td` | `<p><br></p>` entre dois parágrafos; quatro `&nbsp;` no começo de um parágrafo | **NÃO gera linha em branco** (`<p><br></p>`); o recuo por `&nbsp;` VERIFICADO |
| `;te` | `<ul>` com sublista `<ul>` dentro de `<li>`, e `<ol>` | VERIFICADO |
| `;tf` | `<p>&nbsp;</p>` | VERIFICADO: linha em branco |
| `;tg` | `<br>` solto entre dois `<p>` | VERIFICADO: linha em branco |
| `;th` | `<br><br>` dentro do mesmo `<p>` | VERIFICADO: linha em branco |
| `;ti` | `<p></p>` | **NÃO gera linha em branco** |
| `;tj` | `<p>&nbsp;<br></p>` | VERIFICADO: linha em branco |

**Consequências para o projeto:**

- Uma linha em branco no html é sempre `<p>&nbsp;</p>` (é o que o extrator `scripts/extrair-docx-textblaze.js` grava).
- Cada opção de um `{formtoggle}` do Text Blaze pode ser um pedaço de html (com formatação). Como o valor entra cru no html, o validador também confere as opções (`choice`) de um match `html:` com a mesma lista (regra `html-nao-permitido`).
- `text-align` (`left`, `center`, `right`, `justify`) entrou na lista de `src/shared/formatacao.js`, só no `<p>`.
- Contraste com a P13: um texto digitado num campo de **formulário** (`<teste> & "cia"`) aparece como digitado, ou seja, o valor de um campo é escapado; o de uma `choice` não é.

**NÃO VERIFICADO:** o valor de **várias linhas** dentro de um match `html:`, tanto do `{clipboard}` quanto de um campo de parágrafo (`multiline: true`) de formulário. Num html uma quebra de linha comum colapsa num espaço, e não se sabe se o Espanso a converte em `<br>`. Isso afeta os snippets formatados que usam `{clipboard}` ou campo de parágrafo (a lista está no resultado da importação do Text Blaze, em `docs/MARCOS.md`). Testar com um texto de várias linhas na área de transferência.

---

## P15. Backspace e `backspace_limit`

**O problema (relatado em 03/12/2026):** a pessoa digita `/comandoimaginario123`, apaga até sobrar só a `/` e completa com um atalho que existe (`/pres`). Nada acontece.

**Resposta: o motor não lê a tela; ele guarda um histórico das últimas teclas e o Backspace volta um passo nesse histórico. O tamanho do histórico é a chave `backspace_limit` de `config\default.yml`, padrão 5.** Depois de 5 Backspaces o histórico fica vazio e os seguintes não fazem nada. A `/` continua na tela, mas o motor não a tem mais, e `pres` sozinho não forma `/pres`.

- **Código-fonte da v2.4.1 (tag `v2.4.1` no GitHub, lido em 03/12/2026):**
  - `espanso-engine/src/process/middleware/matcher.rs`: cada tecla empilha um estado (`matcher_states.push_back`) e, passando de `max_history_size`, descarta o mais antigo (`pop_front`). O Backspace só faz `matcher_states.pop_back()`; com o histórico vazio, não faz nada. Setas, Home, End, PageUp, PageDown, Esc e clique do mouse apagam o histórico inteiro (`matcher_states.clear()`). O Enter não está nessa lista.
  - `espanso/src/cli/worker/config.rs`: `max_history_size()` devolve `self.default().backspace_limit()`, ou seja, o valor do `default.yml` (um config por aplicativo não muda isso).
  - `espanso-config/src/config/resolve.rs`: `self.parsed.backspace_limit.unwrap_or(5)` (padrão 5). Em `mod.rs`: "Maximum number of backspace presses espanso keeps track of."
- **VERIFICADO:** a cadeia `backspace_limit` existe no `espansod.exe` da 2.4.1 (busca no binário, 4 ocorrências), assim como a mensagem `popping the last matcher state` do trecho acima.
- **Conta:** para apagar N teclas e manter o que vem antes, o histórico precisa ter N + 1 estados. Com `backspace_limit: 50`, apagar até 49 teclas funciona.
- **Limite que não muda:** clique, setas, Home, End etc. entre a `/` e o resto continuam apagando o histórico. Nesses casos, a pessoa precisa digitar o atalho inteiro de novo.

**No projeto:** `src/main/motor.js` grava `backspace_limit: 50` no `default.yml` a cada partida.

**NÃO VERIFICADO:** o efeito ao digitar com o motor rodando (o TextCDSP instalado estava aberto nesta máquina, P4). Teste manual: com a versão nova instalada, digitar `/comandoimaginario123`, apagar até sobrar a `/`, digitar `pres` e conferir que `/pres` expande; conferir também que o log do motor não tem `WARN` ou `ERROR` sobre a chave.

---

## P16. Desligar a busca do Espanso (Alt+Espaço) com `search_shortcut: off`

**Por que importa:** o TextCDSP passa a usar o Alt+Espaço para abrir o painel rápido (`src/main/atalhoGlobal.js`). O atalho é global na sessão (P4): se o Espanso continuasse a registrá-lo, os dois disputariam a mesma combinação.

**Resposta: `search_shortcut: off` no `default.yml` desliga a busca. A comparação é exata: só `off` ou `OFF` (nem `Off`, nem com espaços). Sem a chave, o padrão é `ALT+SPACE`.**

- **Código-fonte da v2.4.1 (tag `v2.4.1` no GitHub, lido em 04/12/2026):**
  - `espanso-config/src/config/resolve.rs`, `fn search_shortcut`: `Some("OFF" | "off") => None`, qualquer outro texto vira a combinação, e `None => Some("ALT+SPACE")`.
  - `espanso-detect/src/win32/mod.rs`, `Source::initialize()`: quando o Windows recusa um atalho, o Espanso só registra `error!("unable to register hotkey: {}", hk)` e continua. **Uma combinação ocupada não derruba o worker:** só aquele atalho fica sem efeito.
- **VERIFICADO:** a cadeia `search_shortcut` existe no `espansod.exe` da 2.4.1 (busca no binário, 4 ocorrências), assim como `unable to register hotkey`.
- **No projeto:** `src/main/motor.js` grava `search_shortcut: off` no `default.yml` a cada partida, e o TextCDSP só registra o Alt+Espaço depois de o motor partir (`src/main/index.js`). Se outro programa já usa a combinação (PowerToys Run, um Espanso instalado), o registro do TextCDSP falha, fica um aviso no `app.log` e o painel continua abrindo pelo ícone.

**NÃO VERIFICADO:** o efeito com o motor rodando (o TextCDSP instalado estava aberto nesta máquina, P4). Teste manual com a versão nova instalada: apertar Alt+Espaço no Bloco de Notas abre o painel rápido do TextCDSP, e não a busca do Espanso; o log do motor não tem `unable to register hotkey: ALT+SPACE`. O foco do painel está em docs/WINDOWS-NOTAS.md, W8.

---

## P17. Links (`<a href>`) em matches `html` (Marco 24)

**Resposta (VERIFICADO em 04/12/2026, Google Docs, por relato do usuário): o link chega clicável.** Foi a condição para fazer o Marco 24.

**Como foi testado:** motor de teste numa cópia em `%TEMP%` (o TextCDSP instalado fechado, P4), com `search_shortcut: off` e cinco matches `html:`: `;la` link simples, `;lb` link em negrito e link dentro de um `span` com cor, `;lc` link num item de lista, `;ld` texto igual ao endereço, `;le` dois links separados por `<p>&nbsp;</p>`. Os endereços eram `https://www.gov.br/saude/pt-br` e `https://www.tjmt.jus.br`. O caminho do Inserir e do Copiar foi testado com um script Electron temporário que chama `areaTransferencia.escreverFormatado` com um html com dois links (um deles em negrito) e o texto puro "texto (endereço)", colado com Ctrl+V.

**Resultado relatado:** "sim", o link chega clicável no Google Docs.

**NÃO VERIFICADO (o usuário não informou):** cada um dos cinco casos separadamente; o PJe, o Word e o Bloco de Notas; o que o próprio Espanso põe como texto puro de um link (no Bloco de Notas, P13). O texto puro do Inserir e do Copiar é o do TextCDSP ("texto (endereço)", `htmlParaTexto`).

---

## P18. Tabelas em matches `html` (Marco 25)

**Resposta (VERIFICADO em 04/12/2026, Google Docs, pelas capturas do usuário): a tabela chega como tabela. Sem estilo, ela chega SEM borda; com `border:1px solid #000000` em cada célula, com borda.**

**Como foi testado:** motor de teste numa cópia em `%TEMP%` (o TextCDSP instalado fechado, P4), cinco matches `html:` digitados num documento novo do Google Docs:

| Caso | O que foi testado | Resultado no Google Docs |
|---|---|---|
| `;ta` | tabela 2 × 2 sem estilo, entre dois parágrafos | Tabela **sem borda**; as colunas ficaram estreitas e "Medicamento" quebrou no meio ("Medicament/o") |
| `;tb` | a mesma tabela com `border:1px solid #000000` em cada `td` | Tabela **com borda**, colunas do tamanho do texto |
| `;tc` | `thead`/`tbody`, `th`, negrito, cor, link, lista e `<p style="text-align:center">` nas células | Tudo chegou: `th` em negrito e centralizado, negrito, vermelho, link azul, lista com marcadores, centralizado |
| `;td` | tabela 3 × 3 entre `<p>&nbsp;</p>` | Tabela (sem borda) com as linhas em branco em volta |
| `;te` | célula com `<br>`, célula vazia, célula com `&nbsp;` | Chegaram certas (sem borda) |

**Consequências para o projeto:** a borda fina de uma cor (`1px solid #rrggbb`) entra na lista, só no `td` e no `th`; o editor cria tabelas com borda preta por padrão (sem ela, a tabela fica invisível e estreita no Docs).

**NÃO VERIFICADO:** o caminho do Inserir/Copiar (`copiar-tabela.js` não foi relatado); PJe, Word e Bloco de Notas.

---

## P19. Recuo por tabulação no começo do parágrafo

**Resposta (VERIFICADO em 04/12/2026, Google Docs, pelas capturas do usuário): uma tabulação no html dá o recuo de um Tab do Docs, nas três formas testadas; em texto simples (`replace:`), a tabulação NÃO dá recuo.**

| Caso | Forma | Resultado |
|---|---|---|
| `;ra` | `<span style="white-space:pre-wrap">&#9;</span>` (como o Text Blaze) | Recuo de um Tab |
| `;rb` | o caractere TAB solto no texto do `<p>` | Recuo de um Tab |
| `;rc` | `&#9;` | Recuo de um Tab |
| `;rd` | quatro `&nbsp;` | Recuo menor que um Tab |
| `;re` | TAB em `replace:` | **Sem recuo** |

**No projeto:** a tabulação é gravada como `&#9;` (`escaparTexto`, em `src/shared/formatacao.js`), nunca como TAB cru no YAML (P12). O editor deixou de trocar a tabulação por quatro `&nbsp;`. O caminho do Inserir/Copiar (`copiar-recuo.js`) não foi relatado: NÃO VERIFICADO.

**Por que os oficiais não tinham recuo:** o Text Blaze grava o recuo como uma tabulação no começo da linha; a exportação em `.docx`, usada para gerar os oficiais, não trazia essas tabulações (o extrator lê `<w:tab/>` quando existe). A exportação em JSON traz; `scripts/aplicar-recuos-textblaze.js` as recupera.

---

## P20. Espaço entre parágrafos (`<p>`) no Google Docs

**Observado em 04/12/2026 (capturas da P19), NÃO VERIFICADO a fundo:** entre dois `<p>` vindos do TextCDSP, o Google Docs põe um espaço a mais que o Text Blaze não põe (compare `;ra` com `;re`). O Text Blaze grava cada parágrafo com `margin:0px !important;padding:0px !important`. Hipótese: o Docs transforma a margem padrão do `<p>` em espaço depois do parágrafo.

**Teste preparado (no mesmo kit da P18): `;pa` (como hoje), `;pb` (`margin:0`), `;pc` (como o Text Blaze) e `;pd` (linhas separadas por `<br>`).** Se `;pb` ou `;pc` tirarem o espaço, a decisão é aceitar `margin:0` no `<p>` (só esse valor) e gravá-lo em todo parágrafo.

---

## P21. Formulário, variável `shell` e cancelar (Marco 26)

**Pergunta:** o que o Espanso 2.4.1 faz com o título e o ícone do formulário, com uma variável `shell` e com o atalho digitado quando o formulário é cancelado?

**Fonte: só o código-fonte da tag `v2.4.1`** (github.com/espanso/espanso, lido em 07/12/2026). Nada disto foi testado no motor; cada item é **VERIFICADO NO CÓDIGO, NÃO TESTADO**.

- **Título do formulário fixo.** `espanso/src/gui/modulo/form.rs`, `ModuloFormUI::show`: `title: "espanso"`. Não há chave de configuração para mudar. A estrutura passada ao `modulo form` (`title, layout, fields, max_form_width, max_form_height`) **não tem ícone**. O `formv2.ico` que `espanso/src/icon.rs` grava em `.espanso-runtime\` (só se o arquivo não existir) não é usado por esse adaptador. Ou seja: título e ícone do popup não mudam sem modificar o programa.
- **`shell` no Windows** (`espanso-render/src/extension/shell.rs` e `util.rs`):
  - shells aceitos: `cmd` (`cmd /C <cmd>`), `powershell` (padrão no Windows), `pwsh`, `wsl`, `wsl2` e outros de Linux;
  - o processo sobe com `creation_flags(0x08000000)` (`CREATE_NO_WINDOW`): sem janela de console;
  - **sem tempo-limite**: o Espanso espera o comando terminar (`command.output()`);
  - **código de saída diferente de 0 é erro**, e um erro de renderização faz o Espanso **escrever no documento** `[Espanso]: An error occurred during rendering, please examine the logs for more information.` (`render.rs`). O que sai em stderr com saída 0 é ignorado; o stdout é aparado (`trim`).
- **Ordem: o atalho é apagado ANTES do formulário.** `espanso-engine/src/process/default.rs` põe `CauseCompensateMiddleware` antes de `RenderMiddleware`; em `cause.rs`, ao escolher o match, sai primeiro um `TriggerCompensation` (apagar o atalho) e só depois a renderização (onde o formulário aparece).
- **Cancelar não devolve o atalho.** Em `render.rs`, um formulário cancelado (`RendererError::Aborted`) vira `NOOP` e interrompe a cadeia, sem desfazer o `TriggerCompensation`. Pelo código, **hoje cancelar deixa o atalho apagado**. Não li o executor do `TriggerCompensation`: confirmar com um teste (digitar `!9pforasus` e apertar Esc no formulário).
- **Texto vazio:** `render.rs` não trata texto vazio de forma especial; o atalho é apagado do mesmo jeito (a compensação não depende do texto). Não li o injetor com texto vazio: NÃO VERIFICADO.

**VERIFICADO em 07/12/2026, só o `cmd` (sem o Espanso), com `node` chamando `cmd /C` como o Espanso chama:**

| Comando | Saída | stdout |
|---|---|---|
| `rem nada` | 0 | vazio |
| `echo gb>\\.\pipe\<sem ninguém ouvindo> 2>nul & exit /b 0` | 0 | vazio |
| `echo gc>\\.\pipe\<sem ninguém ouvindo>` (sem a proteção) | **1** | vazio |
| `echo ge>\\.\pipe\<com um servidor node:net ouvindo> 2>nul & exit /b 0` | 0 | vazio; o servidor recebeu `"ge \r\n"` em 24 ms, e o `cmd` terminou em 26 ms |

O servidor recebe um espaço e `\r\n` depois do código (o `echo` leva o espaço antes do `2>nul`): ele precisa aparar o que recebe.

**VERIFICADO em 07/12/2026 no motor real (cópia em `%TEMP%`, Bloco de Notas, relato do usuário e `espanso.log`):** o kit fica fora do git (`teste-gancho.yml` com `;ga` a `;ge`, `ouvinte.js` e `preparar.ps1`).
- `;ga` (saída vazia) e `;gb` (pipe sem ninguém, com a proteção): **o atalho é apagado e nada é escrito.** Nenhum erro no log.
- `;gc` (pipe sem ninguém, sem a proteção): **o Espanso escreveu a mensagem de erro no texto, no lugar do atalho**, e o log tem `shell command exited with code: exit code: 1` e `error during rendering`. A proteção (`2>nul & exit /b 0`) é obrigatória.
- `;gd` (formulário do Espanso): abriu o popup; cancelado, o log registra `rendering was aborted by extension: form`.
- `;ge` (gancho para o `ouvinte.js`): a janela de teste do TextCDSP apareceu.
- **Queda sem explicação na primeira rodada:** cerca de 2 min depois de subir, o worker caiu (`thread 'engine thread' panicked at 'capacity overflow'`, seguido de `received unexpected exit code from worker -1073740791, exiting`), e o motor parou de expandir. Não se sabe qual atalho foi digitado por último. Na segunda rodada, com todos os atalhos de novo, não houve queda. **Não reproduzido**; a vigia do TextCDSP já reinicia o motor quando ele cai. Se voltar a acontecer, anotar o último atalho digitado.

**NÃO VERIFICADO:** se, com o formulário do Espanso aberto e depois do Esc, o atalho continua na tela (o código diz que não); o tempo entre digitar e o aviso chegar; o foco da janela no `;ge` (W9); o Google Docs e o Word.

**Observado em 07/12/2026 (teste do usuário com o TextCDSP):** o atalho é apagado **depois** de o gancho rodar, por
Backspaces mandados ao programa que estiver em foco. Quando o TextCDSP passou a tomar o foco assim que o aviso chegava
(W9), os Backspaces caíram no painel e o atalho ficou no documento. Isso contradiz a leitura do código acima ("apagado
antes do formulário"): a compensação sai antes da renderização na cadeia de eventos, mas as teclas só são mandadas depois.
Por isso a tela dos campos aparece sem foco e só toma o foco 400 ms depois do aviso (`ESPERA_PARA_O_ESPANSO_APAGAR_MS`,
`src/main/index.js`). Se o atalho continuar no documento em algum computador mais lento, aumente essa espera.

**Consequências para o Marco 26:**
- o comando do gancho precisa **sempre** sair com 0 (por exemplo, `... 2>nul & exit /b 0`), senão, com o TextCDSP fechado ou o pipe ocupado, o Espanso escreve a mensagem de erro no documento;
- **formato final** (`comandoDoGancho`): `echo <código> >\\.\pipe\textcdsp-preencher-<...> 2>nul & exit /b 0`. O espaço antes do `>` é obrigatório: sem ele, um código terminado em dígito (`...a5>`) seria lido pelo `cmd` como redirecionamento do descritor 5. VERIFICADO por `test/canalPreenchimento.test.js` (código terminado em `5`, `cmd /C` real, saída 0 e o código entregue ao pipe);
- o servidor do pipe precisa ler o código e fechar a conexão na hora: o Espanso fica parado esperando o `cmd`;
- o popup do Espanso não pode ser renomeado nem ganhar o ícone do TextCDSP: a janela pequena do próprio TextCDSP (decisão 2 do marco) é o único caminho.

---

## Roteiro de teste manual (a partir do zero)

Use uma **cópia**, para não sujar `vendor\`: qualquer comando rodado de dentro de `vendor\` (até `service status`) grava log e pastas em `.espanso\` e `.espanso-runtime\`. Se isso acontecer, apague `vendor\` e rode `npm run baixar-espanso`. Não funciona com outro Espanso rodando (feche o instalado, se houver).

```powershell
npm run baixar-espanso
$T = "$env:TEMP\teste-espanso"
Copy-Item -Recurse vendor\espanso\espanso-portable $T

# 1) configuração mínima (obrigatória; a pasta do zip vem vazia)
New-Item -ItemType Directory "$T\.espanso\config","$T\.espanso\match" -Force | Out-Null
Set-Content "$T\.espanso\config\default.yml" "show_icon: false`nshow_notifications: false`nbackspace_limit: 50"
# sem este arquivo, o motor cria um base.yml com os exemplos do Espanso, inclusive o :shell (P1)
Set-Content -Encoding utf8 "$T\.espanso\match\base.yml" "# reservado`nmatches: []"

# 2) snippets de teste
Copy-Item snippets\exemplos.yml "$T\.espanso\match\exemplos.yml"

# 3) evita o travamento da primeira execução (P3, atenção 2)
New-Item -ItemType Directory "$T\.espanso-runtime\kvs" -Force | Out-Null
foreach ($f in 'has_completed_wizard','has_displayed_welcome','has_selected_auto_start_option') {
  [IO.File]::WriteAllText("$T\.espanso-runtime\kvs\$f", 'true')
}

# 4) iniciar (volta na hora; o motor fica rodando em segundo plano)
Start-Process "$T\espansod.exe" -ArgumentList 'launcher' -WorkingDirectory $T -WindowStyle Hidden

# conferir (no PowerShell o "| Out-String" é necessário, senão a saída não aparece)
& "$T\espansod.exe" service status | Out-String      # "espanso is running"
& "$T\espansod.exe" match list | Out-String          # lista os 6 triggers

# 5) parar e limpar quando terminar
& "$T\espansod.exe" service stop | Out-Null
Remove-Item -Recurse -Force $T
```

Depois de iniciar, abra o Google Docs e teste os seis atalhos do `docs\TESTE-MANUAL.md` (`/cont`, `/hoje`, `/prazo`, `/qualif`, `/prelim`, `/fmt`). Se houver um Espanso instalado e rodando, o do teste não inicia (P4).

---

## P22. Recuo do parágrafo inteiro (`margin-left`) no Google Docs

**Pergunta:** num match `html:`, o Google Docs respeita o recuo do parágrafo inteiro (`margin-left` no `<p>`), como os botões Aumentar e Diminuir recuo do Word? Era a condição para o recuo de parágrafo do editor (aprovado em 09/12/2026).

**Resposta (VERIFICADO em 09/12/2026, Google Docs, pelas capturas do usuário): sim. `margin-left` dá o recuo em todas as linhas do parágrafo, em pt, px e cm; `padding-left` não dá recuo.**

**Como foi testado:** kit fora do git em `%TEMP%\textcdsp-kit-recuo\` (cópia do portable com `search_shortcut: off`, `base.yml` vazio e os `kvs`; `iniciar.cmd`, `parar.cmd` e `LEIA-ME.txt`), com o TextCDSP fechado (P4). O `match list` da cópia listou os 10 casos (P12). Cada caso tem um parágrafo sem recuo antes e depois.

| Caso | Forma | Resultado no Google Docs |
|---|---|---|
| `;ma` | `margin-left:36pt` num parágrafo de várias linhas | Todas as linhas começam no recuo |
| `;mb` | `margin-left:72pt` | O dobro do `;ma` |
| `;mc` | `margin-left:48px` | Igual ao `;ma` |
| `;md` | `margin-left:1.27cm` | Igual ao `;ma` |
| `;me` | `margin-left:36pt` e `&#9;` no começo | A 1ª linha entra um Tab além do recuo; as outras ficam no recuo |
| `;mf` | escada 0, 36, 72, 108, 36 e 0 pt | Cada parágrafo no seu nível; o recuo não passa para o seguinte |
| `;mg` | `padding-left:36pt` | **Sem recuo** |
| `;mh` | `text-align:justify;margin-left:36pt` | Recuo e justificado juntos |
| `;mi` | `margin-left:288pt` (oito níveis) | **NÃO VERIFICADO** (não apareceu nas capturas) |
| `;mj` | lista com três níveis | Os três níveis chegaram |

**No projeto:** `margin-left` entra na lista do `<p>` (`src/shared/formatacao.js`), sempre gravado em múltiplos de 36 pt, de 36 a 288 pt (`normalizarRecuo`; na colagem, qualquer unidade vira o nível mais próximo). O editor tem os botões Aumentar e Diminuir recuo; num item de lista eles mudam o nível da sublista, que passa a ir até o terceiro.

**NÃO VERIFICADO:** os oito níveis (`;mi`); o caminho do Inserir/Copiar; PJe, Word e Bloco de Notas.

---

## P23. Fundo do parágrafo e bordas do parágrafo no Google Docs

**Pergunta:** num match `html:`, o Google Docs respeita o fundo do parágrafo inteiro (`background-color` no `<p>`) e as bordas do parágrafo (`border-top`, `border-bottom`, `border-left`, `border-right`, `border`)? Era a condição do plano de fundo de parágrafo e linhas de borda nos títulos (textos do site da CDSP: citações em fundo cinza, títulos entre duas linhas, quadros "INSERIR PRINT").

**Resposta (VERIFICADO em 14/12/2026, Google Docs, pelas capturas do usuário, em duas rodadas): sim, os dois chegam. O fundo do `<p>` é uma faixa da largura do parágrafo (não um grifo atrás das letras) e as bordas do `<p>` são linhas da largura do parágrafo, de margem a margem.**

**Como foi testado:** kit fora do git em `%TEMP%\textcdsp-kit-borda\` (cópia do motor do kit da P22, só com `teste-borda.yml`; `iniciar.cmd`, `parar.cmd` e `LEIA-ME.txt`), com o TextCDSP fechado (P4). O `match list -t` da cópia listou os 13 casos (P12; `;bh` e `;bi` entraram na segunda rodada). Cada caso tem um parágrafo comum antes e depois.

| Caso | Forma | Resultado no Google Docs |
|---|---|---|
| `;fa` | `background-color:#f2f2f2` num parágrafo de várias linhas | Faixa cinza da largura toda, em todas as linhas |
| `;fb` | três parágrafos seguidos com o mesmo fundo | **Um bloco cinza contínuo** (o espaço entre eles também fica cinza) |
| `;fc` | fundo, `margin-left:72pt` e justificado | A faixa começa **no recuo**, não na margem; justificado mantido |
| `;fd` | grifo cinza no `span` (o que já existia) | Não se distingue na captura (o `#f2f2f2` é muito claro); sem importância, era só comparação |
| `;ba` | `border-top` e `border-bottom` `1px solid #000000` num título | Linha abaixo vista; a de cima não aparece na captura porque o título caiu no topo da página (ver `;bh`) |
| `;bb` | os quatro lados | Caixa de margem a margem, texto centralizado |
| `;bc` | dois parágrafos seguidos com a mesma caixa | **Uma caixa com uma linha entre os dois** (sem espaço entre elas) |
| `;bd` | linhas com `padding:4pt` | Linhas um pouco mais afastadas do texto que sem o padding |
| `;be` | fundo `#fff2cc` e caixa `#2e75b5` | Os dois chegam, com as cores certas |
| `;bf` | `0.75pt`, `1px`, `2px` e a forma curta `border` | `0.75pt` e `1px` iguais; `2px` sem diferença clara; `border:1px solid` vira caixa com os quatro lados |
| `;bg` | tabela 1×1 com borda (plano B, P18) | Caixa só do tamanho do texto (a do `;bb` ocupa a largura toda) |
| `;bh` | o título do `;ba` longe do topo da página | **As duas linhas aparecem** |
| `;bi` | caixa de três parágrafos sem linha no meio (topo e lados no primeiro, só os lados no do meio, base e lados no último) | **Não forma uma caixa:** as linhas dos lados se interrompem no espaço entre os parágrafos |

Em todos os casos os parágrafos de referência ficaram normais; o espaço entre parágrafos é o de sempre (P20).

**No projeto (14/12/2026):** fundo e bordas entraram na lista do `<p>` (`src/shared/formatacao.js`): `background-color` em `#rrggbb` (branco sai) e cada lado como `1px solid #rrggbb` (`normalizarLadoDaBorda`; na colagem, `border`, `background` e as formas do Word e do Docs viram isso). O editor tem os botões Fundo e Bordas (linhas acima e abaixo, caixa, sem borda). Parágrafos seguidos com o mesmo fundo já viram um bloco, e a linha em branco no meio é gravada com o fundo. Parágrafos seguidos com a mesma caixa ficam com uma linha entre eles (o grupo com borda do Word, uma caixa só sem linha no meio, não tem equivalente: `;bi`); para um quadro de vários parágrafos, use parágrafos com caixa (como no `;bc`) ou a tabela 1×1.

**NÃO VERIFICADO:** o caminho do Inserir/Copiar; PJe, Word e Bloco de Notas.

---

## P24. Notas de rodapé e sobrescrito no Google Docs

**Pergunta:** num match `html:`, o Google Docs cria uma nota de rodapé de verdade (o número no texto e o texto da nota no pé da página, renumerados pelo Docs) a partir de um html colado? Se não, ele mantém o número em sobrescrito? Era a condição para trazer as 42 notas de rodapé dos textos do site da CDSP.

**Resposta (VERIFICADO em 14/12/2026, Google Docs, pelas capturas do usuário): não há nota de verdade. Nem o formato que o Word põe na área de transferência nem o html do próprio Docs viram nota: o texto da nota fica logo abaixo, como parágrafo comum. O sobrescrito chega pela tag `<sup>` (pequeno e no alto, como o do Docs); por `vertical-align:super` o texto sobe, mas fica do tamanho normal.**

**Como foi testado:** kit fora do git em `%TEMP%\textcdsp-kit-nota\` (cópia do motor do kit da P23, só com `teste-nota.yml`; `iniciar.cmd`, `parar.cmd` e `LEIA-ME.txt`), com o TextCDSP fechado (P4). O `match list -t` da cópia listou os 5 casos (P12). O `;nd` foi digitado duas vezes nas capturas, sem diferença entre as duas.

| Caso | Forma | Resultado no Google Docs |
|---|---|---|
| `;na` | nota no formato do Word (`mso-footnote-id`, `mso-element:footnote-list`, comentários `<![if !supportFootnotes]>`) | **Não é nota:** "[1]" solto no texto, sem sobrescrito; o `<hr>` vira linha horizontal e a nota fica abaixo, como parágrafo comum. Nenhum texto estranho dos comentários condicionais |
| `;nb` | nota no formato do html do Docs (`<sup><a href="#ftnt1">[1]</a></sup>` e a lista no fim) | **Não é nota:** "[1]" em sobrescrito no texto; linha horizontal e a nota abaixo, como parágrafo comum |
| `;nc` | `<sup>1</sup>` e `7<sup>o</sup>` | **Sobrescrito de verdade:** pequeno e no alto |
| `;nd` | `<span style="vertical-align:super">` | Sobe, mas **fica do tamanho normal** (grande demais) |
| `;ne` | número entre colchetes (forma de hoje) | Como esperado: "[1]" no texto, a nota como parágrafo comum e o "7º" normal |

**No projeto (14/12/2026):** nota de rodapé de verdade não é possível pelo Espanso (o Docs não a cria a partir de colagem). O possível é o número em sobrescrito e o texto das notas no fim do tópico; quem usa o tópico pode transformar o trecho em nota à mão no Docs (Inserir > Nota de rodapé). A tag `sup` entrou na lista de `formatacao.js`; o `vertical-align:super` colado vira `sup` (o estilo não é gravado, porque no Docs ele não diminui o texto), e `baseline` e `sub` não são sobrescrito (`sub` continua fora da lista). O editor tem o botão x² (Ctrl+.).

**NÃO VERIFICADO:** o caminho do Inserir/Copiar; PJe, Word e Bloco de Notas; `<sub>` (subscrito), que não foi testado.

---

## P25. Estilo Título 2 no Google Docs

**Correção em 15/12/2026 (0.9.9):** a preservação do nível de título não comprova a preservação visual. Foram corrigidas perdas do fundo/bordas da célula e dos parágrafos dentro de células. A lista permitida de `td`/`th` passa a incluir fundo e bordas por lado. A importação conserva o local original do estilo, sem pintar títulos que não têm destaque na fonte. A conferência dos 1.266 tópicos compara também a assinatura visual de título/célula e uma auditoria independente verifica 2.414 propriedades diretamente nos XML. O editor foi ensaiado com verificação de estilos computados no DOM, edição e desfazer. Esta correção não é um novo ensaio de colagem no Google Docs; a evidência anterior de transporte de `<h2>` continua abaixo.

**Atualização de 15/12/2026 (0.9.8):** a nova importação do Drive converte os Títulos 2 e 3 da fonte em `<h2>`, conforme pedido do usuário. Os 1.266 tópicos foram conferidos pelo modelo do editor e por `montarTextoParaCopia`, preservando o texto visível, os endereços dos links e um Título 2 por tópico. O ensaio anterior no Docs continua sendo a evidência do transporte de `<h2>`; esta atualização não depende de uma tag `h3` nem habilita esse nível no editor.

**Pergunta:** HTML com `<h2>` inserido pelo Espanso ou pela área de transferência do TextCDSP chega ao Google Docs como estilo **Título 2**, reconhecido pelo seletor de estilos e pela estrutura de tópicos?

**Resposta (VERIFICADO em 14/12/2026): sim, nos três caminhos ensaiados, quando o HTML mantém a tag `<h2>`.** O seletor de estilos do Docs mostrou **Título 2** em cada um dos nove títulos (três casos por caminho). Os parágrafos comuns depois dos títulos continuaram como **Texto normal**.

| Caso | Copiar e colar | Inserir | Atalho digitado |
|---|---|---|---|
| `<h2>` simples | Título 2 | Título 2 | Título 2 |
| `<h2>` centralizado, com borda inferior e texto Times New Roman, 12 pt, azul e negrito | Título 2; fonte e tamanho mantidos | Título 2; fonte e tamanho mantidos | Título 2; fonte e tamanho mantidos |
| `<h2>` numa célula de tabela 1×1 com borda, seguido de parágrafo comum na mesma célula | Título 2 | Título 2 | Título 2 |

**Como foi testado:** documento exclusivo `TextCDSP — teste de Título 2 — 14-12-2026` no Google Docs (`https://docs.google.com/document/d/1VIglr7nQPWWuKhAq7RitfxGV1JSAR7D1qCz7ylMXmh8/edit`). A janela Electron temporária em `tmp/teste-titulo2/` chamou os módulos reais `src/main/areaTransferencia.js` (Copiar) e `src/main/inserir.js` (Inserir), recebendo HTML sintético preservado, sem passar pela limpeza/validação da Biblioteca. Para cada título, a conferência foi feita selecionando a entrada da estrutura de tópicos e lendo o seletor de estilos do Docs. O caso formatado permaneceu Times New Roman 12 pt; os casos sem fonte/tamanho explícitos usaram Arial 17 pt naquele documento de teste.

**Atalho:** cópia isolada do Espanso 2.4.1 em `tmp/teste-titulo2/motor/`, com configuração mínima conforme P3 e o match `;htdois`, carregado por `match list -t`. O usuário fechou manualmente o TextCDSP antes de iniciar a cópia e digitou o atalho manualmente no documento. As teclas enviadas pela automação não dispararam a expansão; isso não foi tratado como falha do HTML. A expansão manual produziu os três títulos, conferidos pela interface. O motor isolado foi encerrado ao final.

**Controle com o código atual:** a mesma amostra passou por `formatacao.limparHtml` antes da cópia. Os três parágrafos chegaram como **Texto normal** e não ganharam entradas na estrutura de tópicos. Em memória, as três tags `<h2>` viraram zero após a limpeza e após a conversão pelo modelo do editor; `conferirHtml` rejeitou `<h2>`. Portanto, o transporte para o Docs funciona, mas o suporte a títulos no importador, validador, limpeza e editor **ainda não foi implementado**. Este teste não comprova que os snippets oficiais atuais preservem Título 2.

**Limites:** não verificados os demais níveis de título, colagem no meio de um parágrafo existente, estilos personalizados do documento de destino, Word e PJe. Evidências e resultados estruturados em `output/teste-titulo2/resultado.json`; o ensaio não alterou os snippets oficiais.

**Implementação posterior ao ensaio (14/12/2026, 0.9.6 a publicar):** `<h2>` passou a integrar a lista permitida, com os mesmos estilos de parágrafo do `<p>`. O importador reconhece `Heading2` e estilos derivados dele. O modelo e o editor conservam o nível do título, inclusive nos parágrafos de uma célula; o seletor **Estilo do parágrafo** permite **Texto normal / Título 2**. Enter no fim do título volta a Texto normal; uma quebra `<br>` continua no mesmo título. Os demais níveis não foram habilitados. A atualização dos tópicos usa `scripts/atualizar-titulos-topicos.js`, que exige igualdade de texto, conserva os atalhos/rótulos/categorias e cria uma cópia dos arquivos antes de gravar. Ajustes locais de oficiais continuam tendo precedência no computador do usuário: um snippet com ajuste local pode continuar exibindo a redação/formatação ajustada até esse ajuste ser revisto.
