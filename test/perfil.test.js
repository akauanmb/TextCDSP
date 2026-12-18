'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const P = require('../src/shared/perfil'), { criarPerfil } = require('../src/main/perfil');
const F = require('../src/shared/filtrosBiblioteca');
const selecionado = { funcao: 'Minutação', setores: ['medicamentos', 'terapias'], lembrar: true };
function ambiente(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'textcdsp-perfil-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return path.join(pasta, 'perfil.json');
}
const snippet = (id, categoria, extra = {}) => ({ id, trigger: ';' + id, categoria, label: 'Ministério Público', origem: 'oficial', preview: 'Texto', ...extra });
test('perfil padrão e validação recusam setores/funções desconhecidos sem alterar entrada', () => {
  assert.deepEqual(P.normalizar(null), P.PADRAO());
  for (const v of [null, [], {}, { ...selecionado, funcao: '__proto__' }, { ...selecionado, setores: ['inexistente'] }, { ...selecionado, lembrar: 'sim' }]) assert.equal(P.validar(v), false);
  assert.deepEqual(P.normalizar({ ...selecionado, setores: ['terapias', 'terapias'] }).setores, ['terapias']);
  assert.equal(P.resumo(P.PADRAO()), 'Geral · Toda a CDSP');
});
test('setor vem da pasta temática principal, sem inferência pelo título ou corpo', () => {
  for (const [caminho, setor] of [
    ['Tópicos/19. Tópicos de MEDICAMENTOS/MEDICAMENTOS FORA DO SUS', 'medicamentos'],
    ['Tópicos/20. Tópicos de TERAPIAS/ABA', 'terapias'], ['Tópicos/21.1. Valores Home Care 2025', 'home-care'],
    ['Tópicos/22. Tópicos de INTERNAÇÃO PSIQUIÁTRICA/Provas', 'internacao'], ['Tópicos/23. Tópicos de TFD', 'tfd'],
    ['Tópicos/24. Tópicos de FORA DO SUS', 'fora-sus'], ['Tópicos/25.1. Valores SIGTAP 2026/A - C', 'procedimentos'],
    ['CDSP - Saúde Coletiva', 'saude-coletiva'], ['CDSP - Administrativo', 'administrativo'],
    ['CDSP - Medicamentos', 'medicamentos'], ['Tópicos/02. Preliminares das contestações', ''],
  ]) assert.equal(P.setorDoCaminho(caminho), setor, caminho);
});
test('múltiplos setores formam união e preservam conteúdo comum, pessoal e sem classificação', () => {
  const lista = [snippet('med', 'CDSP - Medicamentos'), snippet('ter', 'Tópicos/20. Tópicos de TERAPIAS'),
    snippet('proc', 'CDSP - Procedimentos'), snippet('geral', 'CDSP - Geral'), snippet('novo', 'Pasta nova'),
    snippet('pessoal', 'Pessoal', { origem: 'pessoal' })];
  const antes = JSON.stringify(lista);
  assert.deepEqual(P.selecionar(lista, selecionado).map(s => s.id), ['med', 'ter', 'geral', 'novo', 'pessoal']);
  assert.deepEqual(P.selecionar(lista, P.PADRAO()), lista);
  assert.equal(JSON.stringify(lista), antes);
  assert.equal(P.selecionar(lista, selecionado)[0], lista[0]);
});
test('função prioriza resultados equivalentes, preservando qualidade, favoritos e conteúdo', () => {
  const lista = [snippet('outro', 'CDSP - Geral'), snippet('topico', 'Tópicos/02. Preliminares'),
    snippet('fav', 'CDSP - Geral', { favorito: true }), snippet('triagem', 'CDSP - Triagem jurídica')];
  lista.forEach(s => { s.filtros = F.metadadosDoSnippet(s); });
  const originais = F.pesquisar(lista, { texto: 'Minsterio Publico' }, ['fav']);
  const ordenados = P.priorizar(originais, selecionado);
  assert.deepEqual(ordenados.map(r => r.snippet.id), ['fav', 'topico', 'outro', 'triagem']);
  assert.deepEqual(P.priorizar(originais, { ...selecionado, funcao: 'Triagem' }).map(r => r.snippet.id), ['fav', 'triagem', 'outro', 'topico']);
  const exato = { snippet: lista[0], aproximada: false, alteracoes: 0, prioridadeCampo: 0 };
  assert.equal(P.priorizar([...originais, exato], selecionado)[0], exato);
});
test('lembrar restaura a seleção em nova instância; favoritos e outros arquivos permanecem intactos', t => {
  const arquivo = ambiente(t), fav = path.join(path.dirname(arquivo), 'favoritos.json');
  const conteudo = '{"versao":2,"itens":[{"tipo":"pasta","chave":"pasta:Tópicos"}]}';
  fs.writeFileSync(fav, conteudo); let avisos = 0;
  const p = criarPerfil({ arquivo, aoMudar: () => avisos++ });
  assert.deepEqual(p.ler().perfil, P.PADRAO()); assert(p.salvar(selecionado).ok);
  assert.deepEqual(criarPerfil({ arquivo }).ler().perfil, selecionado);
  assert.equal(fs.readFileSync(fav, 'utf8'), conteudo); assert.equal(avisos, 1);
  const copia = p.ler().perfil; copia.setores.push('procedimentos'); assert.deepEqual(p.ler().perfil, selecionado);
});
test('desmarcar lembrar apaga a preferência anterior e mantém seleção apenas na sessão atual', t => {
  const arquivo = ambiente(t), p = criarPerfil({ arquivo });
  assert(p.salvar(selecionado).ok);
  const temporario = { ...selecionado, setores: ['procedimentos'], lembrar: false };
  assert(p.salvar(temporario).ok); assert.deepEqual(p.ler().perfil, temporario);
  assert.deepEqual(criarPerfil({ arquivo }).ler().perfil, P.PADRAO());
  assert.doesNotMatch(fs.readFileSync(arquivo, 'utf8'), /procedimentos|Minutação/);
});
test('pedido inválido, corrupção e falha de gravação preservam disco e perfil anterior', t => {
  const arquivo = ambiente(t), p = criarPerfil({ arquivo }); p.salvar(selecionado);
  const antes = fs.readFileSync(arquivo, 'utf8'); assert.equal(p.salvar({}).ok, false);
  assert.equal(fs.readFileSync(arquivo, 'utf8'), antes);
  fs.mkdirSync(arquivo + '.tmp');
  assert.equal(p.salvar({ ...selecionado, setores: [] }).ok, false); assert.deepEqual(p.ler().perfil, selecionado);
  assert.equal(fs.readFileSync(arquivo, 'utf8'), antes);
  fs.writeFileSync(arquivo, '{corrompido'); const invalido = criarPerfil({ arquivo });
  assert(invalido.ler().erro); assert.equal(invalido.salvar(selecionado).ok, false);
  assert.equal(fs.readFileSync(arquivo, 'utf8'), '{corrompido');
});
