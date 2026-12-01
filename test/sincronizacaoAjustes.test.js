'use strict';

// Ajustes locais nos oficiais na sincronização (Marco 17): o oficial continua puro; os ajustes entram depois da
// validação, só em match\oficial\; nunca bloqueiam uma atualização oficial e nada sai de userData.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { criarCaminhos } = require('../src/main/caminhos');
const { criarSincronizador, lerFonte, lerEstado } = require('../src/main/sincronizacao');
const { gravarAjustes } = require('../src/main/ajustes');
const { lerMatchesOficiais, impressaoDoMatch } = require('../src/shared/oficiais');

const raiz = path.resolve(__dirname, '..');

const bloco = (trigger, label = 'Rótulo', texto = 'texto') => `  - trigger: "${trigger}"\n    label: "${label}"\n    replace: "${texto}"\n`;
const yml = (...blocos) => `matches:\n${blocos.join('')}`;

function escrever(pasta, arquivos) {
  fs.mkdirSync(pasta, { recursive: true });
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const destino = path.join(pasta, nome);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, conteudo, 'utf8');
  }
}

// Uma impressão de todos os arquivos de uma pasta (para provar que nada mudou).
function impressaoDaPasta(pasta) {
  const hash = crypto.createHash('sha256');
  const percorrer = (dir, prefixo) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (e.isDirectory()) percorrer(path.join(dir, e.name), `${prefixo}${e.name}/`);
      else hash.update(`${prefixo}${e.name}\0${fs.readFileSync(path.join(dir, e.name), 'utf8')}\0`);
    }
  };
  percorrer(pasta, '');
  return hash.digest('hex');
}

const FONTE_INICIAL = {
  'Geral.yml': yml(bloco('/cont', 'Contestação', 'texto da contestação'), bloco('/hoje', 'Hoje', 'hoje')),
  'Pasta/Outro.yml': yml(bloco('/zz', 'Outro', 'zz')),
};

function ambiente(t, arquivosFonte = FONTE_INICIAL) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'textcdsp-sync-ajustes-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const caminhos = criarCaminhos({ empacotado: false, appPath: raiz, userData: path.join(base, 'dados') });
  caminhos.snippetsEmbutidos = path.join(base, 'embutida');
  const fonte = path.join(base, 'fonte');
  fs.mkdirSync(caminhos.oficial, { recursive: true });
  escrever(fonte, arquivosFonte);
  const registro = { info: [], aviso: [], erro: [] };
  const log = { info: (m) => registro.info.push(m), aviso: (m) => registro.aviso.push(m), erro: (m) => registro.erro.push(m) };
  const config = { fonteSnippets: fonte };
  const sincronizador = criarSincronizador({ caminhos, log, obterConfig: () => config });
  const lerOficial = (nome) => fs.readFileSync(path.join(caminhos.oficial, nome), 'utf8');
  const lerCache = (nome) => fs.readFileSync(path.join(caminhos.ultimaValida, nome), 'utf8');
  const triggersDe = (conteudo) => lerMatchesOficiais(conteudo).map((m) => m.trigger);
  return { base, caminhos, fonte, config, registro, sincronizador, lerOficial, lerCache, triggersDe };
}

const baseDe = (conteudo, trigger) => impressaoDoMatch(lerMatchesOficiais(conteudo).find((m) => m.trigger === trigger));
const editar = (arquivo, trigger, novo, conteudoOficial) => ({ arquivo, trigger, acao: 'editar', novo, base: baseDe(conteudoOficial, trigger) });
const remover = (arquivo, trigger) => ({ arquivo, trigger, acao: 'remover' });

// ---------------------------------------------------------------------------

test('o ajuste vale em match\\oficial\\; o cache e a fonte continuam PUROS; nada sai de userData', async (t) => {
  const a = ambiente(t);
  await a.sincronizador.sincronizar();
  const fonteAntes = impressaoDaPasta(a.fonte);
  await gravarAjustes(a.caminhos, [editar('Geral.yml', '/cont', { trigger: '/cont', label: 'Contestação (minha)', replace: 'meu texto' }, FONTE_INICIAL['Geral.yml'])]);
  const r = await a.sincronizador.reaplicarAjustes();
  assert.equal(r.status, 'atualizado');
  assert.match(a.lerOficial('Geral.yml'), /meu texto/);
  assert.match(a.lerOficial('Geral.yml'), /Contestação \(minha\)/);
  assert.equal(a.lerCache('Geral.yml'), FONTE_INICIAL['Geral.yml'], 'o cache guarda o oficial puro');
  assert.equal(impressaoDaPasta(a.fonte), fonteAntes, 'a fonte não foi tocada');
  assert.equal(a.lerOficial('Pasta/Outro.yml'), FONTE_INICIAL['Pasta/Outro.yml'], 'o outro arquivo ficou igual');
  assert.equal(r.ajustes.aplicados, 1);
  assert.equal(r.totalSnippets, 3);
});

test('remover: some de match\\oficial\\ (o Espanso deixa de ver), continua no cache; restaurar traz de volta', async (t) => {
  const a = ambiente(t);
  await a.sincronizador.sincronizar();
  await gravarAjustes(a.caminhos, [remover('Geral.yml', '/hoje')]);
  let r = await a.sincronizador.reaplicarAjustes();
  assert.deepEqual(a.triggersDe(a.lerOficial('Geral.yml')), ['/cont']);
  assert.deepEqual(a.triggersDe(a.lerCache('Geral.yml')), ['/cont', '/hoje']);
  assert.equal(r.totalSnippets, 2);
  await gravarAjustes(a.caminhos, []);
  r = await a.sincronizador.reaplicarAjustes();
  assert.equal(a.lerOficial('Geral.yml'), FONTE_INICIAL['Geral.yml']);
  assert.equal(r.totalSnippets, 3);
  assert.equal(r.ajustes.total, 0);
});

test('mudar só os ajustes (a fonte igual) regrava: o hash da sincronização inclui os ajustes', async (t) => {
  const a = ambiente(t);
  const primeira = await a.sincronizador.sincronizar();
  const sem = await a.sincronizador.sincronizar();
  assert.equal(sem.aplicadoEm, primeira.aplicadoEm, 'nada mudou: não regravou');
  await gravarAjustes(a.caminhos, [remover('Geral.yml', '/hoje')]);
  const com = await a.sincronizador.sincronizar();
  assert.notEqual(com.aplicadoEm, primeira.aplicadoEm, 'o ajuste novo foi aplicado');
  assert.deepEqual(a.triggersDe(a.lerOficial('Geral.yml')), ['/cont']);
  const igual = await a.sincronizador.sincronizar();
  assert.equal(igual.aplicadoEm, com.aplicadoEm, 'com os mesmos ajustes, de novo não regrava');
  assert.equal(lerEstado(a.caminhos.estado).ajustes.length, 1);
});

test('uma versão oficial nova mantém o ajuste e marca "desatualizado" se o texto oficial mudou', async (t) => {
  const a = ambiente(t);
  await a.sincronizador.sincronizar();
  await gravarAjustes(a.caminhos, [editar('Geral.yml', '/cont', { trigger: '/cont', label: 'Contestação', replace: 'meu texto' }, FONTE_INICIAL['Geral.yml'])]);
  await a.sincronizador.reaplicarAjustes();
  escrever(a.fonte, { 'Geral.yml': yml(bloco('/cont', 'Contestação', 'texto NOVO do oficial'), bloco('/hoje', 'Hoje', 'hoje'), bloco('/novo', 'Novo oficial', 'n')) });
  const r = await a.sincronizador.sincronizar();
  assert.equal(r.status, 'atualizado');
  assert.match(a.lerOficial('Geral.yml'), /meu texto/, 'o texto da pessoa continua');
  assert.deepEqual(a.triggersDe(a.lerOficial('Geral.yml')), ['/cont', '/hoje', '/novo'], 'o snippet novo do oficial chegou');
  assert.match(a.lerCache('Geral.yml'), /texto NOVO do oficial/, 'o cache tem o oficial novo, puro');
  const situacao = lerEstado(a.caminhos.estado).ajustes;
  assert.deepEqual(situacao.map((s) => [s.estado, s.desatualizado]), [['aplicado', true]]);
  assert.equal(r.ajustes.desatualizados, 1);
});

test('um ajuste que não cabe mais NÃO bloqueia a atualização oficial: fica recusado, guardado, e o oficial novo vale', async (t) => {
  const a = ambiente(t);
  await a.sincronizador.sincronizar();
  await gravarAjustes(a.caminhos, [editar('Geral.yml', '/hoje', { trigger: '/meuatalho', label: 'Hoje', replace: 'hoje' }, FONTE_INICIAL['Geral.yml'])]);
  await a.sincronizador.reaplicarAjustes();
  assert.deepEqual(a.triggersDe(a.lerOficial('Geral.yml')), ['/cont', '/meuatalho']);
  // O oficial novo traz um snippet com o mesmo atalho que a pessoa escolheu.
  escrever(a.fonte, { 'Geral.yml': yml(bloco('/cont'), bloco('/hoje', 'Hoje', 'hoje')), 'Novo.yml': yml(bloco('/meuatalho', 'Do oficial', 'oficial')) });
  const r = await a.sincronizador.sincronizar();
  assert.equal(r.status, 'atualizado', 'a atualização oficial foi aplicada');
  assert.equal(r.totalSnippets, 4, '/cont, /hoje, /zz e o /meuatalho novo do oficial');
  assert.deepEqual(a.triggersDe(a.lerOficial('Geral.yml')), ['/cont', '/hoje'], 'o ajuste recusado não valeu');
  assert.deepEqual(a.triggersDe(a.lerOficial('Novo.yml')), ['/meuatalho']);
  assert.equal(lerEstado(a.caminhos.estado).ajustes[0].estado, 'recusado');
  assert.equal(r.ajustes.recusados, 1);
  assert.ok(a.registro.aviso.some((m) => /Ajuste local ignorado .*\/hoje/.test(m)), 'o log diz o que foi ignorado');
  // O ajuste continua guardado: se o conflito sumir, ele volta a valer.
  escrever(a.fonte, { 'Geral.yml': yml(bloco('/cont'), bloco('/hoje', 'Hoje', 'hoje')) });
  fs.rmSync(path.join(a.fonte, 'Novo.yml'));
  await a.sincronizador.sincronizar();
  assert.deepEqual(a.triggersDe(a.lerOficial('Geral.yml')), ['/cont', '/meuatalho']);
});

test('ajuste de um snippet que sumiu do oficial fica "orfao" e a sincronização segue normal', async (t) => {
  const a = ambiente(t);
  await a.sincronizador.sincronizar();
  await gravarAjustes(a.caminhos, [remover('Geral.yml', '/hoje')]);
  await a.sincronizador.reaplicarAjustes();
  escrever(a.fonte, { 'Geral.yml': yml(bloco('/cont')), 'Pasta/Outro.yml': FONTE_INICIAL['Pasta/Outro.yml'] });
  const r = await a.sincronizador.sincronizar();
  assert.equal(r.status, 'atualizado');
  assert.equal(r.ajustes.orfaos, 1);
  assert.equal(lerEstado(a.caminhos.estado).ajustes[0].estado, 'orfao');
});

test('reaplicarAjustes() não consulta a fonte: funciona com a fonte indisponível, a partir do cache', async (t) => {
  const a = ambiente(t);
  await a.sincronizador.sincronizar();
  fs.rmSync(a.fonte, { recursive: true, force: true });
  await gravarAjustes(a.caminhos, [remover('Geral.yml', '/hoje')]);
  const r = await a.sincronizador.reaplicarAjustes();
  assert.equal(r.status, 'atualizado');
  assert.deepEqual(a.triggersDe(a.lerOficial('Geral.yml')), ['/cont']);
  // E uma sincronização normal, com a fonte fora do ar, continua "offline" mantendo o que está em uso.
  assert.equal((await a.sincronizador.sincronizar()).status, 'offline');
  assert.deepEqual(a.triggersDe(a.lerOficial('Geral.yml')), ['/cont']);
});

test('reaplicarAjustes() sem cache ainda faz uma sincronização completa', async (t) => {
  const a = ambiente(t);
  await gravarAjustes(a.caminhos, [remover('Geral.yml', '/hoje')]);
  const r = await a.sincronizador.reaplicarAjustes();
  assert.equal(r.status, 'atualizado');
  assert.deepEqual(a.triggersDe(a.lerOficial('Geral.yml')), ['/cont']);
  assert.deepEqual(a.triggersDe(a.lerCache('Geral.yml')), ['/cont', '/hoje']);
});

test('arquivo de ajustes inválido: o oficial segue puro, há um aviso no log e o arquivo NÃO é tocado', async (t) => {
  const a = ambiente(t);
  fs.writeFileSync(a.caminhos.ajustesOficiais, '{ isto não é json');
  const r = await a.sincronizador.sincronizar();
  assert.equal(r.status, 'atualizado');
  assert.equal(a.lerOficial('Geral.yml'), FONTE_INICIAL['Geral.yml']);
  assert.ok(a.registro.aviso.some((m) => /ajustes dos snippets oficiais está com erro/.test(m)));
  assert.equal(fs.readFileSync(a.caminhos.ajustesOficiais, 'utf8'), '{ isto não é json');
  assert.equal(fs.existsSync(a.caminhos.ajustesOficiaisBak), false);
});

test('a sincronização nunca escreve nem apaga o ajustes-oficiais.json (nem a pessoal.yml)', async (t) => {
  const a = ambiente(t);
  fs.mkdirSync(path.dirname(a.caminhos.pessoalYml), { recursive: true });
  fs.writeFileSync(a.caminhos.pessoalYml, 'matches:\n  - trigger: "/meu"\n    label: "Meu"\n    replace: "meu"\n');
  await gravarAjustes(a.caminhos, [remover('Geral.yml', '/hoje')]);
  const ajustesAntes = fs.readFileSync(a.caminhos.ajustesOficiais, 'utf8');
  const pessoalAntes = fs.readFileSync(a.caminhos.pessoalYml, 'utf8');
  for (let k = 0; k < 3; k += 1) {
    escrever(a.fonte, { 'Geral.yml': yml(bloco('/cont', 'C', `versão ${k}`), bloco('/hoje')) });
    await a.sincronizador.sincronizar();
  }
  await a.sincronizador.reaplicarAjustes();
  assert.equal(fs.readFileSync(a.caminhos.ajustesOficiais, 'utf8'), ajustesAntes);
  assert.equal(fs.readFileSync(a.caminhos.pessoalYml, 'utf8'), pessoalAntes);
  assert.equal(fs.existsSync(a.caminhos.ajustesOficiaisBak), false);
});

test('sincronizar e reaplicar ao mesmo tempo: uma de cada vez, sem erro e com o resultado certo', async (t) => {
  const a = ambiente(t);
  await a.sincronizador.sincronizar();
  await gravarAjustes(a.caminhos, [remover('Geral.yml', '/hoje')]);
  const resultados = await Promise.all([a.sincronizador.sincronizar(), a.sincronizador.reaplicarAjustes(), a.sincronizador.reaplicarAjustes()]);
  for (const r of resultados) assert.equal(r.status, 'atualizado');
  assert.deepEqual(a.triggersDe(a.lerOficial('Geral.yml')), ['/cont']);
  assert.equal(a.registro.erro.length, 0);
  assert.deepEqual((await lerFonte(a.caminhos.oficial)).map((f) => f.nome), ['Geral.yml', 'Pasta/Outro.yml']);
  assert.equal(fs.existsSync(a.caminhos.stagingOficial), false, 'sem pasta temporária sobrando');
});

test('um oficial puro inválido continua barrando a atualização, mesmo com ajustes', async (t) => {
  const a = ambiente(t);
  await a.sincronizador.sincronizar();
  await gravarAjustes(a.caminhos, [remover('Geral.yml', '/hoje')]);
  await a.sincronizador.reaplicarAjustes();
  escrever(a.fonte, { 'Geral.yml': 'matches:\n  - trigger: "sem-barra"\n    label: "x"\n    replace: "y"\n' });
  const r = await a.sincronizador.sincronizar();
  assert.equal(r.status, 'erro-na-fonte');
  assert.deepEqual(a.triggersDe(a.lerOficial('Geral.yml')), ['/cont'], 'a versão anterior (com o ajuste) foi mantida');
});
