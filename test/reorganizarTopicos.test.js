'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { preparar } = require('../scripts/reorganizar-topicos');
const YAML = require('yaml');

const guia = (origem, documento, titulo, nivelOrigem = 2) => ({ origem, documento, titulos: 1, semTopico: [],
  itens: [{ titulo, nivelOrigem, inicio: 0, fim: 2, html: `<h2>${titulo}</h2><p>Texto</p>`, avisos: {} }] });
const externo = { nome: 'Equipe.yml', conteudo: 'matches:\n  - trigger: ";equipe"\n    label: "Equipe"\n    replace: "Original"\n' };

test('reúne várias guias na subpasta do documento, troca só Tópicos e mantém títulos em h2', () => {
  const antigo = { nome: 'Tópicos/Antigo.yml', conteudo: 'matches: []\n' };
  const p = preparar([guia('a.docx', 'Documento A', 'Um', 3), guia('b.docx', 'Documento A', 'Dois'), guia('c.docx', 'Documento B', 'Três')], [externo, antigo]);
  assert.deepEqual(p.externos, [externo]);
  assert.deepEqual(p.arquivos.map((a) => a.nome), ['Tópicos/Documento A/Atalhos.yml', 'Tópicos/Documento B/Atalhos.yml']);
  assert.equal(YAML.parse(p.arquivos[0].conteudo).matches.length, 2);
  assert.equal(p.relatorio.resumo.topicos, 3);
  assert.equal(p.relatorio.resumo.titulos3, 1);
  assert.equal(p.relatorio.resumo.oficiaisExternos, 1);
});
test('não elimina ocorrências repetidas, especialmente quando têm imagens diferentes na fonte', () => {
  const a = guia('a.docx', 'Documento', 'Mesmo título');
  const b = guia('b.docx', 'Documento', 'Mesmo título');
  b.itens[0].avisos['imagem ou objeto não suportado'] = 1;
  const p = preparar([a, b], []);
  assert.equal(p.relatorio.resumo.topicos, 2);
  assert.equal(new Set(p.relatorio.indice.map((i) => i.trigger)).size, 2);
  assert.equal(p.relatorio.duplicados[0].contemImagens, true);
});
test('bloqueia grupo excluído, caminho inválido e ausência da marcação semântica', () => {
  assert.throws(() => preparar([guia('a.docx', '[Arquivados]', 'A')], []), /excluído ou arquivado/);
  assert.throws(() => preparar([guia('a.docx', '../Fora', 'A')], []), /pasta inválido/);
  const a = guia('a.docx', 'Documento', 'A'); a.itens[0].html = '<p>A</p><p>Texto</p>';
  assert.throws(() => preparar([a], []), /Título 2 não foi preservado/);
});
test('preserva atalho anterior quando há correspondência única de texto e não adivinha em caso ambíguo', () => {
  const antigo = { nome: 'Tópicos/Anterior.yml', conteudo: YAML.stringify({ matches: [{ trigger: ';antigo', label: 'A', html: '<p>A</p><p>Texto</p>' }] }) };
  const p = preparar([guia('a.docx', 'Documento', 'A', 3)], [antigo]);
  assert.equal(p.relatorio.indice[0].trigger, ';antigo');
  assert.equal(p.relatorio.resumo.atalhosAnterioresPreservados, 1);
  const outro = { nome: 'Tópicos/Copia.yml', conteudo: YAML.stringify({ matches: [{ trigger: ';outro', label: 'A', html: '<p>A</p><p>Texto</p>' }] }) };
  const ambiguo = preparar([guia('a.docx', 'Documento', 'A')], [antigo, outro]);
  assert.equal(ambiguo.relatorio.resumo.atalhosAnterioresPreservados, 0);
});
