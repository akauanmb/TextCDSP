const fs=require('fs');
const p='CLAUDE.md';let s=fs.readFileSync(p,'utf8');
s=s.replace('`p br b i u s sup span ol ul li a table tr td th`','`p h2 br b i u s sup span ol ul li a table tr td th`');
const marcador='  - Os pessoais ficam';
if(!s.includes(marcador))throw Error('Marcador ausente no CLAUDE.md');
s=s.replace(marcador,'  - **Título 2 (14/12/2026, P25):** a tag `h2` mantém o nível semântico de Título 2 no Google Docs. Aceita os mesmos estilos de parágrafo do `p`; os estilos de texto ficam em `span` interno. A importação reconhece Heading2 e estilos derivados; o editor preserva a marcação, inclusive em parágrafos de células, e oferece Texto normal / Título 2. Os outros níveis de título continuam fora da lista.\n'+marcador);
fs.writeFileSync(p,s);
