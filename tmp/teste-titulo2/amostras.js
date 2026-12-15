'use strict';
const criar = (rota) => `<p>INICIO ${rota} — parágrafo normal.</p><h2>${rota} A TITULO SIMPLES</h2><p>Corpo A — texto normal após o título.</p><h2 style="text-align:center;border-bottom:1px solid #000000"><span style="font-family:Times New Roman;font-size:12pt;color:#000080"><b>${rota} B TITULO FORMATADO</b></span></h2><p>Corpo B — texto normal após o título formatado.</p><table><tr><td style="border:1px solid #000000"><h2>${rota} C TITULO NA TABELA</h2><p>Corpo da célula — texto normal.</p></td></tr></table><p>FIM ${rota} — parágrafo normal.</p>`;
module.exports = { criar };
