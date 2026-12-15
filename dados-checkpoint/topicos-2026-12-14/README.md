# Dados para retomar a importação de tópicos

**Atualização de 15/12/2026:** a reorganização foi concluída. A biblioteca mais recente e os relatórios finais estão em `resultado-reorganizacao-2026-12-15/`. Os 120 YAML em `oficiais-ativos/` na raiz desta pasta são o backup histórico; o resultado final contém 55 YAML e 1.566 snippets.

Cópia versionada por pedido e confirmação expressa do usuário em 14/12/2026.
O roteiro completo está em `docs/CHECKPOINT-TOPICOS-DRIVE-2026-12-14.md`, na raiz do repositório.

- `docx-drive/`: 98 DOCX exportados pelo navegador do ChatGPT. São as fontes da nova importação.
- `oficiais-ativos/`: 120 YAML e 1.576 snippets da biblioteca atual, ainda anterior à nova organização.
- `extracoes/`: JSON da separação preliminar da nova fonte e da extração da fonte fragmentada antiga.
- `relatorios/`: auditoria, importação e remoções anteriores, além das verificações de Título 2.
- `manifesto-sha256.json`: inventário dos 232 arquivos de dados, com tamanho e SHA-256.

A regra `.gitattributes` preserva os bytes desta pasta, sem converter quebras de linha no clone.

A nova importação não foi aplicada. O separador ainda precisa incluir todos os Títulos 3, conforme autorizado pelo usuário.
Não reintroduzir material histórico excluído ou arquivado existente nas extrações e relatórios.

O instalador usa `snippets-oficiais/`, na raiz do projeto. A cópia `oficiais-ativos/` não muda esse caminho.
Em outro clone, restaurá-la somente se `snippets-oficiais/` não existir; se já existir, comparar antes para preservar alterações locais.
Os nomes de arquivos DOCX terminam no UUID da exportação; o separador remove esse sufixo para agrupar por documento.
