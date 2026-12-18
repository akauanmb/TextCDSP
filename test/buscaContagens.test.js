'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const B = require('../src/shared/busca'), F = require('../src/shared/filtrosBiblioteca'), P = require('../src/shared/perfil');
const C = require('../src/shared/classificacaoConteudo');
// Oráculo congelado da versão anterior, executado fora dos módulos de produção.
function anterior(nome, dependencias = {}) {
  const contexto = { module: { exports: {} }, require: dep => dependencias[dep] };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'fixtures/busca-contagens', nome + '-0.9.25.txt'), 'utf8'), contexto);
  return contexto.module.exports;
}
const antigoB = anterior('busca'), antigoF = anterior('filtros', { './busca': antigoB, './classificacaoConteudo': C });
const serial = valor => JSON.stringify(valor);
const ids = resultados => resultados.map(({ snippet, ...r }) => ({ ...r, id: snippet.id }));
function amostra() {
  const nomes = ['Ministério Público', 'Competência federal', 'Contestação', 'Procedimento médico', 'Ministério da Saúde', 'Internação psiquiátrica'];
  const pastas = ['Tópicos/19. Tópicos de MEDICAMENTOS/Grupo', 'Tópicos/20. Tópicos de TERAPIAS/ABA', 'Tópicos/Geral', 'Prompts', 'Pessoal'];
  return Array.from({ length: 48 }, (_, n) => {
    const s = { id: String(n), trigger: ';n' + n, label: nomes[n % nomes.length], categoria: pastas[n % pastas.length],
      origem: n % 5 === 4 ? 'pessoal' : 'oficial', preview: 'União e Ministério Público; competência e 2026', favorito: n % 11 === 0 };
    s.filtros = { tipo: ['topicos', 'prompts', 'outros'][n % 3], pecas: n % 8 === 0 ? ['Uso geral'] : n % 3 === 0 ? [] : n % 2 ? ['Contestação', 'Apelação'] : ['Agravo interno'],
      classificacaoPeca: n % 2 ? 'sugerida' : 'revisada', guia: { id: n % 4 ? 'g' + n % 4 : F.SEM_GUIA, nome: 'Guia ' + n % 4 } };
    return s;
  });
}
function conferir(lista, filtros, favoritos = []) {
  const esperado = antigoF.pesquisar(lista, filtros, favoritos), obtido = F.avaliar(lista, filtros, favoritos);
  assert.equal(serial(ids(obtido.resultados)), serial(ids(esperado)), serial(filtros));
  assert.equal(serial(obtido.facetas), serial(antigoF.facetas(lista, filtros)), serial(filtros));
}
test('avaliação combinada equivale à versão anterior em 480 combinações de consulta, facetas, favoritos e perfis', () => {
  const todos = amostra();
  const escopos = [todos, P.selecionar(todos, { funcao: 'Triagem', setores: ['medicamentos'], lembrar: false })];
  for (const lista of escopos) for (const texto of ['', 'Minsterio Publico', 'minxstxrix', 'competencia', ';n11'])
    for (const tipo of ['', 'topicos']) for (const peca of ['', 'Contestação', F.SEM_PECA])
      for (const extra of [{}, { pasta: 'Tópicos' }, { guia: 'g1' }, { guia: 'inexistente' }])
        for (const favoritos of [[], ['11', '0']]) conferir(lista, { texto, tipo, peca, ...extra }, favoritos);
});
test('caches detectam edição textual, classificação e caminhos no mesmo objeto, inclusive arrays e guias', () => {
  const lista = amostra();
  const conferirTudo = () => { for (const filtros of [{}, { texto: 'Ministerio Publico' }, { peca: 'Contestação' }, { pasta: 'Tópicos/Geral' }]) conferir(lista, filtros, ['0']); };
  conferirTudo(); lista[0].label = 'Outro título'; lista[0].preview = 'Texto sem referência'; conferirTudo();
  lista[1].filtros.pecas.push('Uso geral'); conferirTudo();
  lista[2].filtros.guia.nome = 'Guia renomeada'; lista[2].filtros.guia.id = 'renomeada'; conferirTudo();
  lista[3].categoria = 'Pasta nova/Filha'; lista[3].filtros.tipo = 'topicos'; conferirTudo();
  lista[4].filtros.classificacaoPeca = 'revisada'; conferirTudo();
  lista[5].filtros = JSON.parse(JSON.stringify(lista[5].filtros)); conferirTudo();
  lista[5].filtros.guia = { id: 'guia-isolada', nome: 'Guia isolada' }; conferirTudo();
  const guiaAntiga = lista[5].filtros.guia;
  lista[5].filtros.guia = { ...guiaAntiga };
  guiaAntiga.nome = 'Objeto antigo já separado do acervo';
  conferirTudo();
  assert.equal(F.opcoes(lista).guias.find(g => g.id === 'guia-isolada').nome, 'Guia isolada');
  lista[6].id = 'novo-id'; conferirTudo(); lista.splice(7, 1); conferirTudo(); lista.reverse(); conferirTudo();
});
test('trocar favoritos ou função conserva contagens e a qualidade da busca aproximada', () => {
  const lista = amostra(), filtros = { texto: 'Minsterio Publico' };
  conferir(lista, filtros, ['0', '11']); lista[0].favorito = false; lista[12].favorito = true;
  conferir(lista, filtros, ['11', '12']); conferir(lista, filtros, ['12', '11']);
  const resultados = F.pesquisar(lista, filtros, ['12']);
  const perfil = { funcao: 'Minutação', setores: [], lembrar: false };
  assert.equal(serial(ids(P.priorizar(resultados, perfil))), serial(ids(P.priorizar(antigoF.pesquisar(lista, filtros, ['12']), perfil))));
});
test('índices preservam duplicados, metadados inferidos, Uso geral, opções vazias e limites de caminho', () => {
  const lista = amostra(); lista.push({ ...lista[1], label: 'Último duplicado', filtros: { ...lista[1].filtros, pecas: ['Uso geral'] } });
  for (let n = 0; n < 10; n++) delete lista[n].filtros;
  for (const filtros of [{}, { peca: 'Apelação' }, { pasta: 'Tópicos/19. Tópicos de MEDICAMENTOS' }, { peca: F.SEM_PECA }]) conferir(lista, filtros);
  conferir([], {}); conferir(lista, { tipo: 'inexistente', peca: 'Inexistente' });
});
test('consumidores não alteram caches ao modificar uma resposta e consultas expiradas continuam corretas', () => {
  const lista = amostra(); const r = F.avaliar(lista, {});
  r.facetas.tipos[0].total = -1; r.facetas.pecas.length = 0; r.resultados[0].indice = -1; r.resultados.length = 0;
  conferir(lista, {});
  for (let n = 0; n < 30; n++) conferir(lista, { texto: 'consulta ' + n });
  conferir(lista, {}); conferir(lista, { texto: 'Minsterio Publico' });
});
test('neutralidade da correspondência permite reaproveitar texto entre pastas sem mudar a API original', () => {
  const lista = amostra();
  for (const texto of ['', 'Minsterio Publico', '2026', ';n1', 'minxstxrix']) for (const pasta of ['', 'Tópicos', 'Prompts', 'Pessoal']) {
    assert.equal(serial(ids(B.pesquisarSnippets(lista, { texto, pasta, favoritos: ['11', '0'] }))),
      serial(ids(antigoB.pesquisarSnippets(lista, { texto, pasta, favoritos: ['11', '0'] }))));
  }
});

test('texto é avaliado uma vez entre resultados, contagens e mudanças de faceta/favoritos', t => {
  const lista = amostra(), original = B.corresponderSnippets;
  const medir = t.mock.method(B, 'corresponderSnippets', (...args) => original(...args));
  F.opcoes(lista); F.reconciliarCondicoes(lista, { tipo: 'topicos' });
  assert.equal(medir.mock.callCount(), 0);
  F.avaliar(lista, { texto: 'Minsterio Publico' });
  F.facetas(lista, { texto: 'Minsterio Publico' });
  F.pesquisar(lista, { texto: 'Minsterio Publico' }, ['0']);
  F.avaliar(lista, { texto: 'Minsterio Publico', peca: 'Contestação' }, ['11']);
  F.avaliar(lista, { texto: 'Minsterio Publico', pasta: 'Tópicos' }, ['11']);
  assert.equal(medir.mock.callCount(), 1);
  lista[0].preview = 'Texto alterado'; F.avaliar(lista, { texto: 'Minsterio Publico' });
  assert.equal(medir.mock.callCount(), 2);
});

test('inferência acompanha arquivo e atalho original, e uma classificação reservada mantém a regra anterior', () => {
  const lista = [{ id: 'x', arquivo: 'Reunião 10-04 - Curso IA.yml', trigger: ';x', triggerOriginal: '/csugest', categoria: 'Prompts', preview: '' }];
  conferir(lista, {});
  lista[0].triggerOriginal = '/desconhecido'; conferir(lista, {});
  lista[0].arquivo = 'Outro.yml'; conferir(lista, {});
  lista[0].filtros = { tipo: 'outros', pecas: [F.SEM_PECA], classificacaoPeca: 'revisada', guia: { id: F.SEM_GUIA, nome: 'Sem guia' } };
  conferir(lista, {});
});
