'use strict';

// Editar, remover e restaurar snippets oficiais só neste computador (src/main/oficiais.js), com o aplicador real.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { criarCaminhos } = require('../src/main/caminhos');
const { criarAplicadorDeOficiais, lerEstado } = require('../src/main/aplicacaoOficiais');
const { carregarBiblioteca: listarBiblioteca, alternarFavorito } = require('../src/main/biblioteca');
const { lerOficial, salvarOficial, removerOficial, restaurarOficial, listarAjustes, corrigirSimbolosAjustes } = require('../src/main/oficiais');
const { lerAjustes } = require('../src/main/ajustes');
const { lerMatchesOficiais } = require('../src/shared/oficiais');

const raiz = path.resolve(__dirname, '..');

const bloco = (trigger, label = 'Rótulo', texto = 'texto') => `  - trigger: "${trigger}"\n    label: "${label}"\n    replace: "${texto}"\n`;
const yml = (...blocos) => `matches:\n${blocos.join('')}`;

const GERAL = [
  'matches:',
  '  - trigger: "/cont"',
  '    label: "Contestação"',
  '    replace: "texto da contestação"',
  '  - trigger: "/hoje"',
  '    label: "Hoje"',
  '    html: "<p>Hoje é <b>hoje</b></p>"',
  '  - trigger: "/campo"',
  '    label: "Com campo"',
  '    replace: "Olá {{nome}}!"',
  '    vars:',
  '      - name: nome',
  '        type: choice',
  '        params:',
  '          values:',
  '            - "Ana"',
  '            - "Beto"',
  '  - trigger: "/md"',
  '    label: "Markdown"',
  '    markdown: "**md**"',
  '',
].join('\n');
const FONTE = { 'Geral.yml': GERAL, 'Pasta/Outro.yml': yml(bloco('/zz', 'Outro', 'zz')) };

function escrever(pasta, arquivos) {
  fs.mkdirSync(pasta, { recursive: true });
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const destino = path.join(pasta, nome);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, conteudo, 'utf8');
  }
}

const impressao = (pasta) => {
  const h = crypto.createHash('sha256');
  const ir = (dir, pre) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (e.isDirectory()) ir(path.join(dir, e.name), `${pre}${e.name}/`);
      else h.update(`${pre}${e.name}\0${fs.readFileSync(path.join(dir, e.name), 'utf8')}\0`);
    }
  };
  ir(pasta, '');
  return h.digest('hex');
};

async function ambiente(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'textcdsp-oficiais-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const caminhos = criarCaminhos({ empacotado: false, appPath: raiz, userData: path.join(base, 'dados') });
  caminhos.snippetsEmbutidos = path.join(base, 'embutida');
  const fonte = path.join(base, 'fonte');
  fs.mkdirSync(caminhos.oficial, { recursive: true });
  escrever(fonte, FONTE);
  fs.mkdirSync(path.dirname(caminhos.pessoalYml), { recursive: true });
  fs.writeFileSync(caminhos.pessoalYml, yml(bloco('/meu', 'Meu', 'meu texto')));
  const log = { info() {}, aviso() {}, erro() {} };
  const aplicador = criarAplicadorDeOficiais({ caminhos, log, obterConfig: () => ({ fonteSnippets: fonte }) });
  await aplicador.aplicar();
  const deps = { reaplicar: () => aplicador.reaplicarAjustes() };
  const lista = async () => (await carregarBiblioteca(caminhos)).snippets;
  const achar = async (trigger) => (await lista()).find((s) => s.trigger === trigger);
  const idDe = async (trigger) => (await achar(trigger)).id;
  // Marco 26: o oficial em uso como a Biblioteca o vê (sem o gancho do formulário; match\oficial\ tem o gancho).
  const lerOficialArquivo = (nome) => fs.readFileSync(path.join(caminhos.oficialEmUso, nome), 'utf8');
  const triggersEm = (nome) => lerMatchesOficiais(lerOficialArquivo(nome)).map((m) => m.trigger);
  return { base, caminhos, fonte, aplicador, deps, lista, achar, idDe, lerOficialArquivo, triggersEm };
}

// ---------------------------------------------------------------------------
// Ler
// ---------------------------------------------------------------------------

test('lerOficial: texto, nome e atalho para o formulário; html nos formatados; markdown e id inexistente são recusados', async (t) => {
  const a = await ambiente(t);
  const cont = await lerOficial(a.caminhos, { id: await a.idDe('/cont') });
  assert.deepEqual(cont, { ok: true, trigger: '/cont', label: 'Contestação', texto: 'texto da contestação', ajustado: null, desatualizado: false });
  const hoje = await lerOficial(a.caminhos, { id: await a.idDe('/hoje') });
  assert.equal(hoje.html, '<p>Hoje é <b>hoje</b></p>');
  assert.equal('texto' in hoje, false);
  const campo = await lerOficial(a.caminhos, { id: await a.idDe('/campo') });
  assert.equal(campo.texto, 'Olá {{nome}}!', 'os {{...}} aparecem como texto');
  const md = await lerOficial(a.caminhos, { id: await a.idDe('/md') });
  assert.equal(md.ok, false);
  assert.match(md.mensagem, /não pode ser editado/);
  assert.equal((await lerOficial(a.caminhos, { id: 'nao::existe::0' })).ok, false);
  assert.equal((await lerOficial(a.caminhos, {})).ok, false);
  assert.equal((await lerOficial(a.caminhos, { id: await a.idDe('/meu') })).ok, false, 'um pessoal não é oficial');
});

// ---------------------------------------------------------------------------
// Editar
// ---------------------------------------------------------------------------

test('editar: fica só neste computador (fonte, cache e pessoal.yml intactos) e a Biblioteca mostra "editado"', async (t) => {
  const a = await ambiente(t);
  const fonteAntes = impressao(a.fonte);
  const cacheAntes = impressao(a.caminhos.ultimaValida);
  const pessoalAntes = fs.readFileSync(a.caminhos.pessoalYml, 'utf8');
  const r = await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), trigger: '/cont', label: 'Contestação (minha)', texto: 'meu texto\nem duas linhas' }, a.deps);
  assert.deepEqual(r, { ok: true, trigger: '/cont', semMudanca: false });
  assert.match(a.lerOficialArquivo('Geral.yml'), /meu texto/);
  const s = await a.achar('/cont');
  assert.deepEqual([s.label, s.ajustado, s.desatualizado, s.triggerOriginal, s.editavel], ['Contestação (minha)', 'editado', false, '/cont', true]);
  assert.equal(s.previewCompleto, 'meu texto\nem duas linhas');
  assert.equal(impressao(a.fonte), fonteAntes);
  assert.equal(impressao(a.caminhos.ultimaValida), cacheAntes);
  assert.equal(fs.readFileSync(a.caminhos.pessoalYml, 'utf8'), pessoalAntes);
  const [ajuste] = lerAjustes(a.caminhos.ajustesOficiais).ajustes;
  assert.deepEqual([ajuste.arquivo, ajuste.trigger, ajuste.acao, ajuste.novo.label, ajuste.novo.replace], ['Geral.yml', '/cont', 'editar', 'Contestação (minha)', 'meu texto\nem duas linhas']);
  assert.match(ajuste.base, /^[0-9a-f]{64}$/);
});

test('editar: o formulário reabre com a edição; trocar o atalho mantém o original no ajuste (um ajuste só)', async (t) => {
  const a = await ambiente(t);
  await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), trigger: '/cont', label: 'C', texto: 'um' }, a.deps);
  const id1 = await a.idDe('/cont');
  const reabre = await lerOficial(a.caminhos, { id: id1 });
  assert.deepEqual([reabre.texto, reabre.ajustado], ['um', 'editado']);
  const r = await salvarOficial(a.caminhos, { id: id1, trigger: '/outrocont', label: 'C', texto: 'dois' }, a.deps);
  assert.equal(r.ok, true);
  const ajustes = lerAjustes(a.caminhos.ajustesOficiais).ajustes;
  assert.equal(ajustes.length, 1, 'continua um ajuste só');
  assert.deepEqual([ajustes[0].trigger, ajustes[0].novo.trigger], ['/cont', '/outrocont']);
  assert.deepEqual(a.triggersEm('Geral.yml'), ['/outrocont', '/hoje', '/campo', '/md']);
  const s = await a.achar('/outrocont');
  assert.deepEqual([s.ajustado, s.triggerOriginal], ['editado', '/cont']);
  assert.equal(await a.achar('/cont'), undefined);
  // E dá para editar de novo pelo atalho novo.
  assert.equal((await salvarOficial(a.caminhos, { id: s.id, trigger: '/outrocont', label: 'C', texto: 'três' }, a.deps)).ok, true);
  assert.equal(lerAjustes(a.caminhos.ajustesOficiais).ajustes.length, 1);
});

test('editar: replace vira html (com formatação) e o html volta a replace', async (t) => {
  const a = await ambiente(t);
  const r = await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), trigger: '/cont', label: 'Contestação', html: '<p>texto <b>forte</b></p>' }, a.deps);
  assert.equal(r.ok, true);
  assert.equal((await a.achar('/cont')).tipo, 'formatado');
  const volta = await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), trigger: '/cont', label: 'Contestação', texto: 'texto simples' }, a.deps);
  assert.equal(volta.ok, true);
  assert.equal((await a.achar('/cont')).tipo, 'texto');
});

test('editar sem mudar nada (o mesmo atalho, nome e texto) não cria ajuste; depois de editar, voltar ao oficial remove o ajuste', async (t) => {
  const a = await ambiente(t);
  const igual = { trigger: '/cont', label: 'Contestação', texto: 'texto da contestação' };
  const r = await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), ...igual }, a.deps);
  assert.deepEqual(r, { ok: true, trigger: '/cont', semMudanca: true });
  assert.equal(fs.existsSync(a.caminhos.ajustesOficiais), false, 'nenhum arquivo de ajustes foi criado');
  await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), ...igual, texto: 'mudei' }, a.deps);
  assert.equal(lerAjustes(a.caminhos.ajustesOficiais).ajustes.length, 1);
  const volta = await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), ...igual }, a.deps);
  assert.equal(volta.semMudanca, true);
  assert.equal(lerAjustes(a.caminhos.ajustesOficiais).ajustes.length, 0);
  assert.equal(a.lerOficialArquivo('Geral.yml'), GERAL, 'o oficial voltou, byte a byte');
  assert.equal((await a.achar('/cont')).ajustado, null);
});

test('editar: o espaço sem quebra do oficial não conta como mudança (o editor troca por espaço comum)', async (t) => {
  const a = await ambiente(t);
  escrever(a.fonte, { 'Geral.yml': GERAL.replace('texto da contestação', 'texto\u00a0da contestação') });
  await a.aplicador.aplicar();
  const r = await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), trigger: '/cont', label: 'Contestação', texto: 'texto da contestação' }, a.deps);
  assert.equal(r.semMudanca, true);
});

// ---------------------------------------------------------------------------
// Recusas: nada é gravado
// ---------------------------------------------------------------------------

const semAjustes = (a) => assert.equal(fs.existsSync(a.caminhos.ajustesOficiais), false, 'nada foi guardado');

test('recusa: atalho igual ao de outro snippet, ou que é o começo dele, aparece em "trigger"', async (t) => {
  const a = await ambiente(t);
  const id = await a.idDe('/cont');
  const duplicado = await salvarOficial(a.caminhos, { id, trigger: '/zz', label: 'x', texto: 'y' }, a.deps);
  assert.equal(duplicado.ok, false);
  assert.match(duplicado.erros.trigger, /\/zz/);
  const prefixo = await salvarOficial(a.caminhos, { id, trigger: '/ho', label: 'x', texto: 'y' }, a.deps);
  assert.equal(prefixo.ok, false);
  assert.ok(prefixo.erros.trigger);
  const fora = await salvarOficial(a.caminhos, { id, trigger: '@cont', label: 'x', texto: 'y' }, a.deps);
  assert.equal(fora.ok, false);
  assert.ok(fora.erros.trigger);
  semAjustes(a);
});

test('recusa: atalho que conflita com um atalho PESSOAL', async (t) => {
  const a = await ambiente(t);
  const r = await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), trigger: '/meu', label: 'x', texto: 'y' }, a.deps);
  assert.equal(r.ok, false);
  assert.ok(r.erros.trigger);
  semAjustes(a);
});

test('recusa: apagar o {{campo}} que o snippet usa, ou criar um que não existe, é recusado com o motivo no texto', async (t) => {
  const a = await ambiente(t);
  const id = await a.idDe('/campo');
  const apagado = await salvarOficial(a.caminhos, { id, trigger: '/campo', label: 'Com campo', texto: 'Olá sem campo' }, a.deps);
  assert.equal(apagado.ok, false);
  assert.match(apagado.erros.texto, /nome/);
  const criado = await salvarOficial(a.caminhos, { id, trigger: '/campo', label: 'Com campo', texto: 'Olá {{nome}} e {{outro}}' }, a.deps);
  assert.equal(criado.ok, false);
  assert.match(criado.erros.texto, /outro/);
  semAjustes(a);
  // Mexer no texto mantendo o campo vale, e o bloco vars fica como estava.
  const ok = await salvarOficial(a.caminhos, { id, trigger: '/campo', label: 'Com campo', texto: 'Oi {{nome}}, tudo bem?' }, a.deps);
  assert.equal(ok.ok, true);
  assert.match(a.lerOficialArquivo('Geral.yml'), /- name: nome\n {8}type: choice/);
});

test('recusa: nome vazio, texto vazio e atalho vazio', async (t) => {
  const a = await ambiente(t);
  const id = await a.idDe('/cont');
  assert.ok((await salvarOficial(a.caminhos, { id, trigger: '/cont', label: '  ', texto: 'x' }, a.deps)).erros.label);
  assert.ok((await salvarOficial(a.caminhos, { id, trigger: '/cont', label: 'x', texto: ' \n ' }, a.deps)).erros.texto);
  assert.ok((await salvarOficial(a.caminhos, { id, trigger: '/cont', label: 'x', html: '<p>&nbsp;</p>' }, a.deps)).erros.texto);
  assert.ok((await salvarOficial(a.caminhos, { id, trigger: '', label: 'x', texto: 'x' }, a.deps)).erros.trigger);
  semAjustes(a);
});

test('o processo principal não confia na página: html perigoso é limpo; id inexistente, de um pessoal ou sem id é recusado; caminhos mandados são ignorados', async (t) => {
  const a = await ambiente(t);
  const id = await a.idDe('/cont');
  const sujo = '<p onclick="mal()">oi <script>alert(1)</script><a href="javascript:alert(1)">l</a><img src="x.png"><span style="position:fixed;color:#c00000">c</span></p>';
  const r = await salvarOficial(a.caminhos, { id, trigger: '/cont', label: 'Contestação', html: sujo, arquivo: '../../fora.yml', caminho: 'C:\\Windows\\x.yml' }, a.deps);
  assert.equal(r.ok, true);
  const gravado = fs.readFileSync(a.caminhos.ajustesOficiais, 'utf8');
  assert.doesNotMatch(gravado, /script|onclick|href|img|position|fora\.yml|Windows/);
  assert.match(gravado, /color:#c00000/);
  assert.equal(lerAjustes(a.caminhos.ajustesOficiais).ajustes[0].arquivo, 'Geral.yml', 'o arquivo vem do snippet, não da página');
  for (const entrada of [{ trigger: '/x', label: 'x', texto: 'y' }, { id: 'nao::existe::0', trigger: '/x', label: 'x', texto: 'y' }, { id: await a.idDe('/meu'), trigger: '/x', label: 'x', texto: 'y' }, null]) {
    assert.equal((await salvarOficial(a.caminhos, entrada, a.deps)).ok, false);
  }
  assert.equal(fs.existsSync(path.join(a.base, 'fora.yml')), false);
});

test('um markdown não pode ser editado (só removido)', async (t) => {
  const a = await ambiente(t);
  const r = await salvarOficial(a.caminhos, { id: await a.idDe('/md'), trigger: '/md', label: 'x', texto: 'y' }, a.deps);
  assert.equal(r.ok, false);
  assert.match(r.erros.geral, /não pode ser editado/);
});

// ---------------------------------------------------------------------------
// Remover e restaurar
// ---------------------------------------------------------------------------

test('remover: some da Biblioteca e do match\\oficial\\, continua no cache; as outras pessoas não são afetadas (a fonte é a mesma)', async (t) => {
  const a = await ambiente(t);
  const fonteAntes = impressao(a.fonte);
  const r = await removerOficial(a.caminhos, { id: await a.idDe('/hoje') }, a.deps);
  assert.deepEqual(r, { ok: true, trigger: '/hoje' });
  assert.equal(await a.achar('/hoje'), undefined);
  assert.deepEqual(a.triggersEm('Geral.yml'), ['/cont', '/campo', '/md']);
  assert.match(fs.readFileSync(path.join(a.caminhos.ultimaValida, 'Geral.yml'), 'utf8'), /"\/hoje"/);
  assert.equal(impressao(a.fonte), fonteAntes);
  assert.deepEqual(lerAjustes(a.caminhos.ajustesOficiais).ajustes, [{ arquivo: 'Geral.yml', trigger: '/hoje', acao: 'remover' }]);
});

test('remover também vale para o que não pode ser editado (markdown) e para o último de um arquivo', async (t) => {
  const a = await ambiente(t);
  assert.equal((await removerOficial(a.caminhos, { id: await a.idDe('/md') }, a.deps)).ok, true);
  assert.equal((await removerOficial(a.caminhos, { id: await a.idDe('/zz') }, a.deps)).ok, true);
  assert.deepEqual(a.triggersEm('Pasta/Outro.yml'), []);
  assert.equal(a.lerOficialArquivo('Pasta/Outro.yml'), 'matches: []\n');
});

test('remover um snippet que estava editado: a remoção vale no lugar da edição (usa o atalho ORIGINAL)', async (t) => {
  const a = await ambiente(t);
  await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), trigger: '/novocont', label: 'C', texto: 'x' }, a.deps);
  const r = await removerOficial(a.caminhos, { id: await a.idDe('/novocont') }, a.deps);
  assert.equal(r.ok, true);
  assert.deepEqual(lerAjustes(a.caminhos.ajustesOficiais).ajustes, [{ arquivo: 'Geral.yml', trigger: '/cont', acao: 'remover' }]);
  assert.deepEqual(a.triggersEm('Geral.yml'), ['/hoje', '/campo', '/md']);
});

test('restaurar um removido (e um editado): volta ao oficial; restaurar todos zera os ajustes', async (t) => {
  const a = await ambiente(t);
  await removerOficial(a.caminhos, { id: await a.idDe('/hoje') }, a.deps);
  await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), trigger: '/cont', label: 'C', texto: 'mudei' }, a.deps);
  assert.equal(listarAjustes(a.caminhos).ajustes.length, 2);
  const um = await restaurarOficial(a.caminhos, { arquivo: 'Geral.yml', trigger: '/hoje' }, a.deps);
  assert.deepEqual(um, { ok: true, restaurados: 1 });
  assert.ok(await a.achar('/hoje'));
  assert.equal((await a.achar('/cont')).ajustado, 'editado');
  const todos = await restaurarOficial(a.caminhos, { todos: true }, a.deps);
  assert.deepEqual(todos, { ok: true, restaurados: 1 });
  assert.equal(a.lerOficialArquivo('Geral.yml'), GERAL);
  assert.deepEqual(listarAjustes(a.caminhos), { invalido: false, mensagem: '', ajustes: [] });
  assert.equal((await restaurarOficial(a.caminhos, { todos: true }, a.deps)).ok, false, 'nada mais para restaurar');
  assert.equal((await restaurarOficial(a.caminhos, { arquivo: 'Geral.yml', trigger: '/nada' }, a.deps)).ok, false);
  assert.equal((await restaurarOficial(a.caminhos, { arquivo: 5 }, a.deps)).ok, false);
  assert.equal((await restaurarOficial(a.caminhos, null, a.deps)).ok, false);
});

// ---------------------------------------------------------------------------
// Listar e arquivo inválido
// ---------------------------------------------------------------------------

test('listarAjustes: mostra o estado de cada um; um oficial novo que conflita deixa o ajuste "recusado" sem bloquear', async (t) => {
  const a = await ambiente(t);
  await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), trigger: '/atalhonovo', label: 'C', texto: 'x' }, a.deps);
  await removerOficial(a.caminhos, { id: await a.idDe('/hoje') }, a.deps);
  let lista = listarAjustes(a.caminhos).ajustes;
  assert.deepEqual(lista.map((x) => [x.acao, x.trigger, x.triggerNovo, x.estado]), [['editar', '/cont', '/atalhonovo', 'aplicado'], ['remover', '/hoje', null, 'aplicado']]);
  escrever(a.fonte, { 'Novo.yml': yml(bloco('/atalhonovo', 'Do oficial', 'oficial')) });
  const r = await a.aplicador.aplicar();
  assert.equal(r.status, 'atualizado');
  lista = listarAjustes(a.caminhos).ajustes;
  assert.equal(lista[0].estado, 'recusado');
  assert.match(lista[0].motivo, /\/atalhonovo/);
  assert.equal(lista[1].estado, 'aplicado');
  assert.ok(await a.achar('/cont'), 'o /cont voltou a ser o oficial');
  assert.equal(lerEstado(a.caminhos.estado).ajustes.length, 2);
});

test('arquivo de ajustes inválido: nenhuma operação grava, a mensagem manda corrigir o arquivo, e ele não é tocado', async (t) => {
  const a = await ambiente(t);
  fs.writeFileSync(a.caminhos.ajustesOficiais, '{ quebrado');
  const e = await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), trigger: '/cont', label: 'C', texto: 'x' }, a.deps);
  assert.equal(e.ok, false);
  assert.match(e.erros.geral, /suas edições nos snippets oficiais está danificado.*Nada foi alterado\. Avise o responsável/);
  assert.equal((await removerOficial(a.caminhos, { id: await a.idDe('/hoje') }, a.deps)).ok, false);
  assert.equal((await restaurarOficial(a.caminhos, { todos: true }, a.deps)).ok, false);
  assert.equal(fs.readFileSync(a.caminhos.ajustesOficiais, 'utf8'), '{ quebrado');
  const lista = listarAjustes(a.caminhos);
  assert.equal(lista.invalido, true);
  assert.deepEqual(lista.ajustes, []);
});

test('duas edições ao mesmo tempo não se perdem (uma de cada vez)', async (t) => {
  const a = await ambiente(t);
  const [cont, hoje, campo] = [await a.idDe('/cont'), await a.idDe('/hoje'), await a.idDe('/campo')];
  const rs = await Promise.all([
    salvarOficial(a.caminhos, { id: cont, trigger: '/cont', label: 'C', texto: 'um' }, a.deps),
    removerOficial(a.caminhos, { id: hoje }, a.deps),
    salvarOficial(a.caminhos, { id: campo, trigger: '/campo', label: 'Campo', texto: 'Oi {{nome}}' }, a.deps),
  ]);
  assert.deepEqual(rs.map((r) => r.ok), [true, true, true]);
  assert.equal(lerAjustes(a.caminhos.ajustesOficiais).ajustes.length, 3);
});

// ---------------------------------------------------------------------------
// Aspas e símbolos gravados como "&ldquo;" nas edições dos oficiais: "Corrigir"
// ---------------------------------------------------------------------------

test('corrigirSimbolosAjustes: conserta a edição gravada com "&ldquo;" como texto, e o oficial em uso passa a ter “', async (t) => {
  const a = await ambiente(t);
  // O defeito antigo: o editor guardava o nome do caractere como texto (no html, "&amp;ldquo;").
  const r = await salvarOficial(a.caminhos, { id: await a.idDe('/hoje'), trigger: '/hoje', label: 'Hoje', html: '<p>o STJ fixou &amp;ldquo;tese&amp;rdquo;</p>' }, a.deps);
  assert.equal(r.ok, true);
  assert.equal((await carregarBiblioteca(a.caminhos)).simbolosComDefeito, 1);

  assert.deepEqual(await corrigirSimbolosAjustes(a.caminhos, a.deps), { ok: true, corrigidos: 1 });
  const ajuste = lerAjustes(a.caminhos.ajustesOficiais).ajustes.find((x) => x.trigger === '/hoje');
  assert.equal(ajuste.novo.html, '<p>o STJ fixou “tese”</p>');
  assert.match(a.lerOficialArquivo('Geral.yml'), /o STJ fixou “tese”/);
  assert.equal((await carregarBiblioteca(a.caminhos)).simbolosComDefeito, 0);
  // Sem nada a corrigir, não grava de novo.
  assert.deepEqual(await corrigirSimbolosAjustes(a.caminhos, a.deps), { ok: true, corrigidos: 0 });
});

// ---------------------------------------------------------------------------
// Favoritos (Marco 19) com ajustes nos oficiais
// ---------------------------------------------------------------------------

test('favoritos: o oficial favoritado continua favorito depois de a pessoa trocar o atalho; removido some, restaurado volta', async (t) => {
  const a = await ambiente(t);
  assert.equal((await alternarFavorito(a.caminhos, { id: await a.idDe('/cont') })).favorito, true);

  // trocar o atalho do oficial pela Biblioteca (ajuste local)
  const r = await salvarOficial(a.caminhos, { id: await a.idDe('/cont'), trigger: '/contestar', label: 'Contestação', texto: 'texto da contestação' }, a.deps);
  assert.equal(r.ok, true);
  let lista = await carregarBiblioteca(a.caminhos);
  assert.equal(lista.snippets.find((s) => s.trigger === '/contestar').favorito, true);
  assert.equal(lista.favoritos.length, 1);

  // remover só deste computador: some dos favoritos, mas fica guardado
  assert.equal((await removerOficial(a.caminhos, { id: await a.idDe('/contestar') }, a.deps)).ok, true);
  lista = await carregarBiblioteca(a.caminhos);
  assert.deepEqual(lista.favoritos, []);
  assert.equal(JSON.parse(fs.readFileSync(a.caminhos.favoritos, 'utf8')).favoritos.length, 1);

  // restaurar: volta, e continua favorito
  assert.equal((await restaurarOficial(a.caminhos, { arquivo: 'Geral.yml', trigger: '/cont' }, a.deps)).ok, true);
  lista = await carregarBiblioteca(a.caminhos);
  assert.equal(lista.snippets.find((s) => s.trigger === '/cont').favorito, true);
  assert.equal(lista.favoritos.length, 1);
});
function carregarBiblioteca(caminhos, opcoes = {}) { return listarBiblioteca(caminhos, { ...opcoes, detalhada: true }); }
