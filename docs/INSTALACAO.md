# TextCDSP: como instalar e usar

O TextCDSP coloca atalhos de texto no seu computador. Você digita, por exemplo, `/hoje` e a data aparece escrita, no Google Docs e em qualquer programa do Windows.

## 1. Instalar

1. Dê dois cliques no arquivo `TextCDSP-Setup-` seguido do número da versão (o setor informa onde ele está guardado).
2. Não pede senha de administrador. Espere terminar: o TextCDSP abre sozinho.

### Se aparecer a tela azul "O Windows protegeu o computador"

Isso acontece porque o instalador ainda não tem assinatura digital. Se o arquivo veio da CDSP, siga:

1. Clique em **Mais informações**.
2. Clique em **Executar assim mesmo**.

### Onde fica o ícone

Procure o ícone azul do TextCDSP (um escudo com uma cruz) perto do relógio. Se não aparecer, clique na seta **^** (ícones ocultos). Para deixá-lo sempre à vista, arraste-o para a barra.

Passe o mouse sobre o ícone: deve aparecer **TextCDSP - ativo**.

Quando você abre o TextCDSP (depois de instalar ou atualizar, ou pelo menu Iniciar), a janela do programa abre na **Biblioteca**. Quando ele abre sozinho, ao ligar o computador, a janela não aparece: fica só o **ícone flutuante** na tela (ou só o ícone perto do relógio, se você desligou o ícone flutuante nas Configurações).

> Se já houver outro Espanso instalado no computador, o TextCDSP avisa e não inicia. Feche ou desinstale o outro Espanso e escolha **Retomar** no menu do ícone.

## 2. Os snippets já vêm no programa

Não há nada para configurar. Os atalhos oficiais da CDSP (nomes da equipe, triagem, ofícios, medicamentos, fora do SUS e os demais) **vêm dentro do programa** e são aplicados sozinhos assim que ele abre. Em poucos segundos a Biblioteca lista tudo, em pastas.

Para ver quantos snippets estão em uso, olhe o rodapé da **Biblioteca**. Os atalhos oficiais mudam quando o programa é atualizado (ver "Atualizar o TextCDSP"): você não precisa escolher pasta nenhuma.

## 3. Usar

- Digite o atalho (por exemplo, `/hoje`) em qualquer lugar onde você escreve.
- **Atalho com campos ou escolhas** (por exemplo, `!9pforasus`): ao digitá-lo, o atalho some e os campos aparecem
  numa tela do TextCDSP (não mais na janelinha "espanso"). Onde eles aparecem depende do que está na tela:
  - com o **ícone flutuante** (ou nada na tela): o painel rápido abre direto nos campos e, no fim, volta a ser o ícone;
  - com o **painel rápido** aberto: os campos aparecem no painel, que volta para a lista no fim;
  - com a **janela completa** aberta: uma janela pequena chamada **TextCDSP** aparece no meio da tela.

  Preencha e clique em **Inserir** (ou **Ctrl+Enter**; num campo de uma linha, o **Enter** passa para o próximo e, no
  último, insere): o texto entra onde você digitou o atalho. **Copiar** copia o texto preenchido. **Cancelar** (ou
  **Esc**) fecha sem escrever nada; o atalho digitado não volta, como já acontecia antes.
- Para ver todos os atalhos, dê **dois cliques no ícone da bandeja**, ou escolha **Abrir biblioteca** no menu dele. A seção **Biblioteca** da janela do TextCDSP mostra os atalhos em pastas que abrem e fecham (clique, ou use as setas do teclado: para a direita abre, para a esquerda fecha). Os botões **Expandir todos** e **Recolher todos**, acima da lista, abrem ou fecham todas as pastas de uma vez. Ao digitar na busca, a lista mostra os resultados com o caminho de cada um, e buscar o nome de uma pasta encontra os atalhos dela. Há botões para copiar o atalho ou o texto.

### Inserir um texto direto no documento

Em vez de copiar e colar, o botão **Inserir** põe o texto do atalho **onde estava o cursor**, no programa em que você
estava escrevendo:

1. Com o cursor no lugar certo (no Google Docs, no Word, no e-mail...), abra o TextCDSP (ícone da bandeja ou ícone
   flutuante).
2. Na **Biblioteca**, escolha o atalho e clique em **Inserir** (ou aperte **Ctrl+Enter**). O **Enter** sozinho continua
   só copiando o texto.
3. A janela do TextCDSP sai da frente por um instante (nenhuma outra tela aparece), o foco volta para o seu documento
   e o texto entra. Leva cerca de
   meio segundo. Em seguida, a janela do TextCDSP **volta, com o cursor nela**, para você escolher o próximo atalho
   (clique no documento para continuar escrevendo nele). O que você tinha copiado antes (por exemplo, um trecho para
   colar depois) **volta** à área de transferência.

Detalhes que valem saber:

- Negrito, cor, grifo, fonte e tamanho do texto formatado são mantidos nos programas que aceitam formatação, como o
  Google Docs (nos outros, entra o texto puro).
- **Atalhos com campos ou escolhas:** o **Inserir** abre um formulário no lugar dos detalhes, com um campo para cada
  coisa a preencher e uma lista para cada escolha. Cada escolha começa na primeira opção (nos oficiais, "Não
  incluir"); cada campo começa no valor padrão dele, se tiver. Preencha e clique em **Inserir** (ou **Ctrl+Enter**). O
  botão **Copiar texto** do formulário copia o texto já preenchido; **Cancelar** (ou **Esc**) fecha o formulário. O
  resultado é o mesmo de digitar o atalho no documento e preencher o formulário do próprio atalho.
- Atalhos com a data de hoje ou com o que você copiou (área de transferência) entram direto, sem formulário.
- Pelo **painel rápido**, o Inserir de um atalho com campos abre o formulário **no próprio painel**: preencha os campos e as escolhas e clique em **Inserir** (ou aperte **Ctrl+Enter**; num campo de uma linha, o **Enter** passa para o próximo e, no último, insere). **Copiar** copia o texto já preenchido; **Voltar** (ou **Esc**) volta para a lista.
- **Programas abertos como administrador não recebem o texto.** O Windows não deixa um programa comum mandar teclas a
  um programa elevado. Nesse caso o texto **não entra** e nada avisa. Use **Copiar texto** e cole com Ctrl+V.
- Se o texto não puder ser colado, aparece a notificação "Não foi possível inserir. O texto foi copiado: use Ctrl+V".
- Fique com o cursor no documento enquanto a janela se minimiza: se você trocar de programa nesse meio segundo, o texto
  entra no programa em que você estiver.

### A janela do TextCDSP e o ícone flutuante

A **Biblioteca** e as **Configurações** ficam numa só janela, com um menu à esquerda para trocar de uma para a outra. Trocar de seção não perde o que você estava digitando.

Ao **minimizar** a janela (o botão da barra de título, o botão **Minimizar para ícone** no fim do menu, ou a tecla **Esc**), ela some e aparece um **ícone pequeno e redondo**, sempre à vista, no canto da tela:

- **Esc** na janela leva ao **painel rápido**, já com o cursor nele: um segundo **Esc** transforma o painel no ícone, sem precisar clicar. **Shift+Esc** vai direto ao ícone.

- **Clique** no ícone para abrir a janela de novo, na seção em que ela estava.
- **Arraste** o ícone para onde quiser. O programa lembra o lugar. Ele não tira o cursor do programa em que você está escrevendo.
- **Botão direito** no ícone: **Abrir TextCDSP** ou **Esconder ícone**. Com o ícone escondido, a janela continua acessível pelo ícone da bandeja.
- Para a janela minimizar para a barra de tarefas como qualquer outra, desmarque **Ao minimizar, transformar a janela num ícone flutuante** em **Configurações**.
- O botão **X** da janela só a fecha: o programa continua na bandeja e o ícone flutuante não aparece.
- Abrir o TextCDSP de novo pelo menu Iniciar, com ele já rodando, traz a janela para a frente.
- De qualquer programa, aperte **Alt+Espaço**: o **painel rápido** abre com o cursor na busca. Digite parte do nome ou do atalho e aperte **Enter** para inserir no lugar em que você estava escrevendo. Com o painel já aberto, o **Alt+Espaço** só devolve o cursor à busca. No painel, a busca fica em cima e os **Favoritos** embaixo. Enquanto você digita na busca, os Favoritos saem da tela para dar lugar aos resultados, e os seus favoritos que combinam com o que você digitou aparecem primeiro. O painel sai da tela e vira o ícone pelo botão **Recolher (–)** ou pela tecla **Esc** (com os campos de um atalho abertos, o Esc fecha só os campos). Se outro programa já usa o Alt+Espaço (o PowerToys, por exemplo), o atalho não funciona, mas o painel continua abrindo pelo clique no ícone.

### Favoritos

Para ter à mão os atalhos que você mais usa, clique na **estrela (☆)** ao lado de um deles, na lista da Biblioteca ou no painel rápido (ou marque-o na Biblioteca e aperte **Ctrl+D**). A estrela fica **amarela (★)**. Ele aparece na pasta **Favoritos**, no topo da lista, e **continua também na pasta de origem**: é o mesmo atalho nos dois lugares, não uma cópia. Editar, copiar ou inserir por qualquer um dos dois dá no mesmo.

- Os favoritos ficam na ordem em que você os marcou.
- Para tirar um, clique de novo na estrela amarela (ou **Ctrl+D** de novo). Ele sai só dos Favoritos.
- Valem para os snippets oficiais e para os seus atalhos pessoais. Se você mudar o atalho de um deles, ele continua favorito. Um oficial que você remover sai dos Favoritos e volta se você o restaurar.
- Os favoritos são só deste computador: não chegam às outras pessoas, e as atualizações não os apagam.

### Mudar a ordem das pastas e dos atalhos

À esquerda de cada pasta, arquivo e atalho da Biblioteca há uma alça **⠿**. Segure o botão do mouse sobre ela e arraste para cima ou para baixo: uma linha azul mostra onde o item vai ficar. Pelo teclado, marque o item e use **Alt+↑** e **Alt+↓**.

- A ordem muda só **entre vizinhos** (dentro da mesma pasta ou do mesmo arquivo): não dá para levar um atalho para outra pasta.
- A pasta **Favoritos** fica sempre no topo, mas os favoritos dentro dela podem ser arrastados.
- Durante a busca a alça some: a lista de resultados não tem pastas.
- A ordem vale **só neste computador** e as atualizações não a apagam. Um atalho novo, que chegue numa atualização, entra no **fim** da pasta dele.
- Para desfazer tudo: **Configurações → Ordem da Biblioteca → Voltar à ordem alfabética**. Os favoritos continuam na ordem deles.

## 4. Criar um atalho pessoal

1. Abra a seção **Biblioteca** e clique em **Novo atalho pessoal**, abaixo da lista.
2. Preencha:
   - **Atalho:** por exemplo, `/ola` ou `;ola`. Começa com um destes caracteres: `/` `;` `!` `#` `=` `+` `-` `\`, seguido de 2 a 30 letras minúsculas (sem acento) ou números. Se você digitar só `ola`, o programa acrescenta o `/`.
   - **Nome:** como o atalho aparece na lista.
   - **Texto:** o que será inserido. Pode ter várias linhas.
3. Clique em **Salvar**. Em poucos segundos o atalho já funciona.

**Link no texto:** marque o trecho que vai virar link e clique em **Link** na barra de formatação (ou aperte **Ctrl+K**). Digite o endereço completo, começando por `https://` (ou `http://`), e aperte **Enter** ou **Aplicar**. Para trocar ou tirar um link, ponha o cursor nele, clique em **Link** e mude o endereço ou clique em **Remover link**. Colar um texto com link (do Google Docs, por exemplo) mantém o link. Dentro do TextCDSP o link aparece azul e sublinhado, mas não abre nada; ele vira um link clicável no documento em que você inserir o texto. Onde não há formatação (o Bloco de Notas, por exemplo), ele entra como "texto (endereço)".

**Tabela no texto:** clique em **Tabela** na barra de formatação, escolha as linhas e as colunas (até 30 × 10) e clique em **Inserir**. A tabela já vem com borda fina preta. Escreva nas células (negrito, cor e link valem dentro delas) e passe para a próxima com **Tab** (**Shift+Tab** volta; Tab na última célula cria uma linha nova). Com o cursor numa célula aparece a barra **Tabela:** com **+ Linha**, **− Linha**, **+ Coluna**, **− Coluna** e **Apagar tabela**. Colar uma tabela do Google Docs ou do Word mantém a tabela; células mescladas viram células simples. Onde não há formatação, cada linha da tabela entra numa linha, com as células separadas por tabulação.

Outros caracteres, como `@`, `.` ou as teclas de acento (`´` `` ` `` `~` `^`), não podem abrir um atalho: o Google Docs e o teclado dão outro uso a eles. A janela recusa e mostra a lista dos permitidos.

**Cuidado com o `-` e o `\`:** os atalhos antigos da equipe usam os dois (`-ot`, `\triag`), por isso eles são aceitos. Mas o `-` aparece no meio de palavras com hífen e o `\` em caminhos de arquivo, então um atalho como `-ale` pode disparar no meio de uma palavra (por exemplo, "extra-alegre"), e um `\` num caminho como `C:\pasta\ale` também. Se isso atrapalhar, troque o atalho.

O atalho não pode ser igual ao início de outro atalho com o mesmo caractere inicial (por exemplo, `/ola` e `/olamundo`). Atalhos que começam por caracteres diferentes não se atrapalham: `/ola` e `;ola` podem existir juntos. O texto não pode conter `{{` nem `}}`. Se algo estiver errado, a janela avisa ao lado do campo.

Se você escrever o atalho direto no arquivo `pessoal.yml`, ponha-o **sempre entre aspas** (`trigger: "!ola"`). Sem aspas, `!` e `#` quebram o arquivo. Para um atalho que começa com a barra invertida, use **aspas simples** (`trigger: '\ola'`) ou duas barras entre aspas duplas (`trigger: "\\ola"`): com uma só barra entre aspas duplas, o arquivo fica com erro.

Para mudar ou apagar, selecione o atalho na lista e clique em **Editar** ou **Excluir**. Para mudar ou remover um snippet **oficial** só no seu computador, veja "Ajustar um snippet oficial só no seu computador", logo abaixo.

## Ajustar um snippet oficial só no seu computador

Os snippets oficiais podem ser **editados** e **removidos** por qualquer pessoa, mas a mudança vale **só neste computador**. Ela não chega às outras pessoas e não muda o oficial.

**Editar:**
1. Na **Biblioteca**, selecione o snippet oficial e clique em **Editar**.
2. Mude o **Atalho**, o **Nome** ou o **Texto** (com a mesma formatação dos atalhos pessoais: negrito, cor, grifo, fonte, tamanho e listas).
3. Clique em **Salvar**. O snippet passa a aparecer como **Oficial (editado por você)** e o atalho já funciona com o texto novo.

Se o snippet tem **campos** (um `{{campo}}` no texto), mexa só no texto em volta: o programa **recusa** a alteração se você apagar um campo que o snippet usa ou criar um que ele não tem, e mostra o motivo. O atalho também não pode ser igual ao de outro snippet (oficial ou pessoal) nem o começo dele. Se nada for alterado, nada é guardado.

Os snippets em formato antigo (`markdown`) não podem ser editados, só removidos.

**Remover:** selecione o snippet, clique em **Remover** e confirme. Ele some da lista e deixa de funcionar **só aqui**; as outras pessoas continuam com ele.

**Voltar ao original:**
- um snippet editado: abra-o e clique em **Restaurar original**;
- um snippet removido, ou vários ao mesmo tempo: em **Configurações**, na seção **Ajustes nos snippets oficiais**, clique em **Restaurar** no ajuste, ou em **Restaurar todos ao original**.

**Quando os snippets oficiais forem atualizados:** a sua edição ou remoção é mantida. Se o texto oficial mudou depois da sua edição, o programa avisa ("O texto oficial mudou depois da sua edição"): o seu texto continua valendo, e **Restaurar original** traz o texto novo. Se o oficial passar a ter um atalho igual ao que você escolheu, ou se o snippet deixar de existir, o seu ajuste fica guardado **sem efeito** e aparece em Configurações com o motivo. Um ajuste nunca atrasa nem impede uma atualização dos oficiais.

Os ajustes ficam no arquivo `ajustes-oficiais.json`, na pasta `%APPDATA%\TextCDSP`. Reinstalar ou atualizar o programa **não** os apaga; apagar essa pasta apaga (ver "Desinstalar"). Não edite o arquivo à mão: se ele ficar com erro, o programa o ignora, **não o apaga**, e avisa nas Configurações.

## 5. Atualizar o TextCDSP

O TextCDSP **procura sozinho** uma versão nova **duas vezes por dia** (a primeira, uns 2 minutos depois de abrir, e depois a cada 12 horas). Quando há uma versão nova, a janela do TextCDSP se abre em **Configurações → Atualizações** com a pergunta **"Existe uma nova versão do TextCDSP (X.Y.Z). Deseja instalar agora?"**:

- **Instalar agora:** o programa baixa o instalador, confere o arquivo, fecha, instala e abre de novo (veja o passo 3 abaixo).
- **Depois:** nada muda. A pergunta volta na próxima procura, e você pode instalar a qualquer hora pelo menu do ícone da bandeja (**Instalar versão X.Y.Z**) ou pelas Configurações.

O programa **nunca instala sem a sua confirmação**. Se a procura automática falhar (sem internet, por exemplo), nada aparece na tela: ela tenta de novo na vez seguinte.

Para procurar na hora, sem esperar:

1. Abra a seção **Configurações** e role até **Atualizações**. Ali aparece a **Versão instalada**.
2. Clique em **Analisar**. O programa consulta o GitHub e mostra uma destas respostas:
   - **"Você já está na versão mais recente (X.Y.Z)."** Nada a fazer.
   - **"Versão X.Y.Z disponível."**, com as notas da versão, se houver. Aparece o botão **Instalar**.
   - **"Não foi possível encontrar as atualizações do TextCDSP."** O endereço das atualizações sumiu (o repositório foi renomeado, ficou privado ou o Release foi apagado): avise quem mantém o programa.
   - **"Não foi possível se conectar ao servidor de atualizações."** O computador não conseguiu chegar ao GitHub (sem internet, ou a rede bloqueia o endereço `api.github.com`). O motivo técnico fica no log (`%APPDATA%\TextCDSP\logs\app.log`, linha "Falha de rede ao consultar o GitHub"). Se a internet funciona normalmente, mostre essa linha à TI.
3. Para atualizar, clique em **Instalar versão X.Y.Z** e confirme em **Instalar agora**. O programa baixa o instalador, **confere se o arquivo é o mesmo que foi publicado** (se não for, recusa e não executa nada), fecha, instala e abre de novo. Durante esse intervalo os atalhos ficam parados.

Seus atalhos pessoais, as suas edições nos snippets oficiais e as configurações são mantidos.

**Aviso do Windows (SmartScreen).** O instalador ainda não tem assinatura digital, então o Windows pode mostrar a tela azul **"O Windows protegeu o computador"**. Clique em **Mais informações** e depois em **Executar assim mesmo**. Isso é esperado.

**Versões antigas:** a versão **0.1.0** (e as 0.1.x anteriores à 0.2.0) **não tem** o botão Analisar. Para sair delas, instale a **0.2.0 à mão**: rode o `TextCDSP-Setup-0.2.0.exe` por cima do programa instalado (ele fecha o TextCDSP, atualiza e abre de novo). Depois da 0.2.0, as atualizações passam pelo botão.

## 6. Desinstalar

1. Abra **Configurações do Windows**, depois **Aplicativos** e **Aplicativos instalados**.
2. Procure **TextCDSP** e escolha **Desinstalar**.

Seus atalhos pessoais ficam guardados no computador, na pasta `%APPDATA%\TextCDSP` (cole esse endereço na barra do Explorador de Arquivos para abrir). Para apagar tudo de vez, apague essa pasta depois de desinstalar.

## Publicar uma versão nova

Esta seção é para **quem mantém o TextCDSP** (quem gera o instalador). Quem só usa o programa não precisa dela: para atualizar, veja "Atualizar o TextCDSP".

A versão nova chega às pessoas por um **Release no GitHub**, no repositório público `akauanmb/TextCDSP`. O Release é uma página com dois arquivos anexados: o instalador (`.exe`) e o `versao.json`, que diz a versão, o nome do instalador e uma "impressão digital" (sha256) dele. O programa usa essa impressão para ter certeza de que o arquivo baixado é o mesmo que foi publicado. **Os snippets oficiais vão dentro do instalador e ficam públicos junto com ele.** Os programas instalados procuram o Release sozinhos duas vezes por dia, e na hora quando alguém clica em **Analisar**: em até 12 horas depois de publicar, todo mundo recebe a pergunta "Deseja instalar agora?".

**Antes de começar:** confira que `npm test` passa e que o instalador de teste anterior (se houver) já foi testado.

1. **Mude a versão.** No arquivo `package.json`, troque o número em `"version"` (por exemplo, de `0.2.0` para `0.2.1`) e faça o commit. A versão tem de ser **maior** que a do último Release: é assim que os programas sabem que há novidade.
2. **Gere o instalador.** No terminal, na pasta do projeto: `npm run dist`. Leva alguns minutos e cria `dist\TextCDSP-Setup-<versão>.exe`. **Os snippets oficiais vão sempre junto:** o comando confere a pasta `snippets-oficiais\` antes de começar (ela existe, tem arquivos `.yml` e passa no validador) e confere de novo, antes de criar o `.exe`, que os mesmos arquivos entraram no programa. Se algo falhar, ele para com **"BUILD INTERROMPIDO"** e não gera instalador nenhum. A pasta `snippets-oficiais\` não vem com o repositório (ela tem nomes da equipe): num computador novo, gere-a com `node scripts/converter-textblaze.js <arquivo.json>` ou copie-a de quem gerou o último instalador. Se os textos mudaram no Text Blaze, gere a pasta de novo **antes** do `npm run dist`.
3. **Prepare os arquivos do Release.** Rode `npm run publicar -- dist\release`. O comando pergunta as **notas** da versão (uma linha, opcional; aparecem para quem clicar em Analisar), copia o instalador para `dist\release\_instalador\` e grava o `versao.json`. No fim, ele mostra o **caminho completo dos dois arquivos** e o que fazer no GitHub. Ele **não usa a internet**: só prepara os arquivos.
4. **Crie o Release no GitHub.**
   1. Abra https://github.com/akauanmb/TextCDSP/releases e clique em **Draft a new release**.
   2. Em **Choose a tag**, digite `v<versão>` (por exemplo, `v0.2.1`) e clique em **Create new tag**.
   3. Em **Release title**, escreva `TextCDSP <versão>`.
   4. Arraste para a área **Attach binaries** os **dois** arquivos de `dist\release\_instalador\`: o `TextCDSP-Setup-<versão>.exe` e o `versao.json`. Anexe só esses dois, e só os da versão nova (se a pasta tiver o `.exe` de uma versão anterior, não o anexe).
   5. Espere os dois terminarem de subir (o `.exe` tem mais de 100 MB) e marque **Set as the latest release**. Não marque "pre-release" nem salve como rascunho: o programa só enxerga o último Release **publicado**.
   6. Clique em **Publish release**.
5. **Confira.** Num computador com o TextCDSP instalado, abra Configurações → Atualizações → **Analisar**. Deve aparecer **"Versão <versão> disponível."**. No computador de quem acabou de instalar a versão nova, deve aparecer "Você já está na versão mais recente".

**Se algo der errado:**
- **`npm run dist` para com "BUILD INTERROMPIDO" (ou um erro sobre os snippets oficiais):** a pasta `snippets-oficiais\` não existe, está vazia ou tem um snippet com erro. A mensagem diz qual é o caso; para a lista completa dos erros, rode `npm run validar -- snippets-oficiais`. Corrija e rode `npm run dist` de novo.
- **"Não foi possível encontrar as atualizações do TextCDSP."** Não há Release publicado (está como rascunho ou pré-lançamento), ou o repositório foi renomeado ou ficou privado. O `app.log` registra "O endereço das atualizações não foi encontrado (404)".
- **"A versão nova foi publicada com um problema e não pode ser instalada."** Falta um dos dois anexos ou o `versao.json` está errado. O motivo exato fica no `app.log` (por exemplo, "O último Release não tem o arquivo versao.json"): edite o Release e corrija os anexos.
- **"O arquivo da atualização chegou diferente do original e, por segurança, não foi instalado."** (O `app.log` diz "não confere com o sha256 publicado".) O `.exe` anexado não é o mesmo que gerou o `versao.json` (por exemplo, você rodou `npm run dist` de novo depois do `npm run publicar`). Rode `npm run publicar -- dist\release` outra vez e troque os **dois** anexos do Release. **Nada é executado** nesse caso: o programa recusa antes.
- **O comando recusa porque "a pasta já anuncia uma versão maior":** a pasta `dist\release` guarda a última versão preparada. Se você quer mesmo preparar uma versão menor (por exemplo, para refazer um teste), apague a pasta `dist\release` e rode de novo.
- **Publicou errado?** Em Releases, abra o Release e use **Delete** (ou edite os anexos). Quem já instalou a versão não é afetado.

## Para quem administra a pasta compartilhada (desativado por enquanto)

> **Esta seção só vale se a pasta compartilhada for reativada.** Hoje os snippets oficiais vêm embutidos no programa (pasta `snippets-oficiais` do projeto, gerada por `scripts/converter-textblaze.js`), e a Biblioteca mostra uma pasta para cada pasta antiga do Text Blaze. A opção de escolher uma pasta saiu das Configurações, e o código dela continua no projeto, comentado.

A pasta de snippets pode ter **subpastas**, e a Biblioteca mostra a mesma organização, com pastas que abrem e fecham (cada pasta e cada arquivo mostram quantos snippets têm). Exemplo:

```
Pasta de snippets\
  exemplos.yml                      (na raiz)
  Medicamentos\
    contestacao.yml
    Recursos\
      agravo.yml
  _historico\                       (ignorada)
```

- **Até 3 níveis de subpastas.** `Medicamentos\Recursos\Agravos\interno.yml` está dentro do limite. Um arquivo em 4 níveis ou mais é um erro (`caminho-profundo`): a pasta inteira deixa de ser aplicada e os computadores continuam com a versão anterior, até você mover o arquivo.
- **O que é ignorado:** arquivos que começam com `_`, pastas que começam com `_` ou `.` (por exemplo `_historico` e `_instalador`) e tudo que não termina em `.yml`.
- **Os atalhos valem para a pasta toda.** Dois atalhos iguais, ou um que seja o começo de outro (`/cont` e `/contestacao`), são erro mesmo estando em pastas diferentes. A mensagem diz os dois caminhos.
- **Mover um arquivo de pasta** não tem efeito além da organização: na aplicação seguinte ele sai do lugar antigo e aparece no novo. (Se a pasta for reativada, a sincronização periódica e o item "Atualizar snippets" da bandeja, retirados em 02/12/2026, precisam voltar.)
- Antes de publicar, confira com `npm run validar -- <pasta>`: ele lê as subpastas do mesmo jeito que o programa.
- Os atalhos pessoais não têm pastas: ficam todos na pasta **Pessoal**, no fim da lista.

## Se algo não funcionar

- **O atalho não expande:** passe o mouse no ícone. Se disser **pausado** ou **erro**, clique com o botão direito e escolha **Retomar**.
- **O ícone sumiu:** abra **TextCDSP** pelo menu Iniciar. Se você escolheu **Sair**, ele só volta quando for aberto de novo.
- **Quer falar com a TI:** clique com o botão direito no ícone, escolha **Abrir pasta de logs** e envie o arquivo `app.log`.
- **Versão e licenças:** clique com o botão direito no ícone e escolha **Sobre o TextCDSP**.
