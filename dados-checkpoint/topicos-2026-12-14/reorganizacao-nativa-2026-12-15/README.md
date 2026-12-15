# Reorganização nativa — 15/12/2026

Estado: biblioteca aplicada e candidato 0.9.10 compilado; validação manual das imagens no Docs ainda pendente. Não declarar fidelidade 1:1 concluída antes dela.

98 guias atuais, 28 documentos, 1.209 tópicos (1.116 Títulos 2 e 93 Títulos 3), todos inseridos como Título 2. Os 300 oficiais externos permanecem idênticos. O tópico federal ausente no Drive foi removido por orientação do usuário. Excluídos e arquivados não entram.

Para restaurar num clone: copiar oficiais-ativos/ para snippets-oficiais/ e docs-nativos/ para docs-nativos/ na raiz do projeto. Os caminhos da raiz são ignorados pelo Git e usados pelo build. fontes.json relaciona cada DOCX e captura à guia do Drive. As capturas gzip conservam o conteúdo nativo e o HTML original, incluindo imagens incorporadas.

auditoria.json confere texto, posições e 133.915 registros de estilo diretamente contra os recortes das fontes, alterando apenas o nível do título para 2. Isso não certifica a renderização de imagens no destino. A conferência bruta dos DOCX coincidiu em 93/98 guias; as cinco diferenças de exportação estão preservadas em fontes-conferencia.json. A importação segue a cópia nativa e o HTML atual do Drive, cujos títulos coincidiram nas 98 guias.

A prova automatizada no Docs confirmou fonte, recuo de primeira linha de 35,45 pt, borda de 0,5 pt, Título 2 e uma nota de rodapé real. As imagens ficaram vazias na colagem nativa pela automação, inclusive no controle copiado diretamente da fonte. HTML com as imagens incorporadas funcionou no mesmo documento. O ensaio Windows confirma que os dois formatos nativos e sua restauração chegam íntegros ao clipboard. Falta a colagem física para verificar o comportamento real.

Relatório completo: relatorio.json; grupos de texto repetido: duplicados.md; material sem Título 2/3: campo semTopico de relatorio.json. Sete guias sem títulos compatíveis não viraram atalhos.

Não publicar Release nem afirmar conclusão da fidelidade 1:1 enquanto a imagem estiver pendente. O instalador não foi instalado automaticamente.
