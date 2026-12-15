'use strict';
// Protótipo isolado. Não é usado na biblioteca nem na expansão de atalhos.
// Validado no primeiro tópico de Esclarecimentos; não certifica os outros documentos.
const MIME = 'application/x-vnd.google-docs-document-slice-clip+wrapped';
function recortar(envelope, inicio, fim) {
  const entrada = typeof envelope === 'string' ? JSON.parse(envelope) : envelope;
  const dados = JSON.parse(entrada.data);
  const r = dados.resolved;
  if (typeof r?.dsl_spacers !== 'string' || !Array.isArray(r.dsl_styleslices) || !Array.isArray(r.dsl_metastyleslices)) throw Error('Estrutura nativa não reconhecida.');
  const texto = r.dsl_spacers;
  if (!Number.isInteger(inicio) || !Number.isInteger(fim) || inicio < 0 || fim <= inicio || fim > texto.length || (inicio && texto[inicio - 1] !== '\n') || texto[fim - 1] !== '\n') throw Error('O recorte deve conter parágrafos completos.');
  for (const campo of ['dsl_entitypositionmap','dsl_entitymap','dsl_entitytypemap','dsl_relateddocslices','dsl_nestedmodelmap','dsl_drawingrevisionaccesstokenmap']) {
    if (r[campo] && Object.keys(r[campo]).length) throw Error('Objetos nativos exigem validação específica; o protótipo não os converte.');
  }
  r.dsl_spacers = texto.slice(inicio, fim);
  for (const grupo of [r.dsl_styleslices, r.dsl_metastyleslices]) {
    for (const fatia of grupo) {
      if (!Array.isArray(fatia.stsl_styles)) throw Error('Fatia de estilos inválida.');
      if (fatia.stsl_styles.length > 1) {
        const anterior = fatia.stsl_styles;
        fatia.stsl_styles = anterior.slice(inicio, fim);
        // Estilos de texto/link persistem até a próxima mudança; estilos de parágrafo
        // estão na quebra final e precisam continuar exatamente nessa posição.
        if (['text','link','language'].includes(fatia.stsl_type) && !fatia.stsl_styles[0]) {
          for (let i = Math.min(inicio, anterior.length - 1); i >= 0; i--) {
            if (anterior[i]) {fatia.stsl_styles[0] = structuredClone(anterior[i]);break;}
          }
        }
      }
    }
  }
  const paragrafos = r.dsl_styleslices.find(s => s.stsl_type === 'paragraph')?.stsl_styles;
  const primeiraQuebra = r.dsl_spacers.indexOf('\n');
  const titulo = paragrafos?.[primeiraQuebra];
  if (![2,3].includes(titulo?.ps_hd)) throw Error('O recorte deve começar em Título 2 ou 3.');
  titulo.ps_hd = 2; // Única alteração de estilo solicitada pelo usuário.
  // Não grava identificadores/acessos efêmeros edi, edrk, dih ou o ID da cópia.
  return JSON.stringify({data:JSON.stringify(dados),dct:'kix',ds:false,cses:false,sm:'other',si:''});
}
module.exports = { MIME, recortar };
