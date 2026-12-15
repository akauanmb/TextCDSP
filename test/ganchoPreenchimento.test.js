'use strict';

// Marco 26: o gancho que leva o formulário dos atalhos para o TextCDSP (src/shared/ganchoPreenchimento.js).

const test = require('node:test');
const assert = require('node:assert/strict');
const { parse } = require('yaml');
const { validarBiblioteca } = require('../src/shared/validador');
const {
  VERSAO_GANCHO,
  codigoDoAtalho,
  nomeDoPipe,
  comandoDoGancho,
  lerCodigo,
  precisaDeGancho,
  aplicarGancho,
  destinoDoPreenchimento,
} = require('../src/shared/ganchoPreenchimento');

const PIPE = nomeDoPipe('C:\\Users\\pessoa\\AppData\\Roaming\\TextCDSP');

test('trecho nativo sem campos usa o gancho fixo, com o mesmo código da Biblioteca', () => {
  const arquivos=[{nome:'Tópicos/Documento/Atalhos.yml',conteudo:'matches:\n  - trigger: ";nativo"\n    label: "Título"\n    html: "<h2>Título</h2><p>Corpo</p>"\n'}];
  const validacao=validarBiblioteca(arquivos);assert.equal(validacao.erros.length,0);
  assert.equal(precisaDeGancho(validacao.snippets[0]),false);
  const snippets=validacao.snippets.map(s=>({...s,docsNativo:true}));
  const resultado=aplicarGancho(arquivos,snippets,PIPE);assert.equal(resultado.total,1);
  const match=parse(resultado.arquivos[0].conteudo).matches[0];
  assert.equal(match.trigger,';nativo');assert.equal(match.html,undefined);
  assert.equal(match.vars[0].params.cmd,comandoDoGancho(codigoDoAtalho(arquivos[0].nome,';nativo'),PIPE));
});

const COM_CAMPOS = `matches:
  - trigger: "!qualif"
    label: "Qualificação"
    replace: "Nome: {{f.nome}}"
    vars:
      - name: f
        type: form
        params:
          layout: "Nome: [[nome]]"
  - trigger: "!escolha"
    label: "Com escolha"
    html: "<p>{{op}}</p>"
    vars:
      - name: op
        type: choice
        params:
          values:
            - label: "Não incluir"
              id: ""
            - label: "Incluir"
              id: "<b>texto</b>"
  - trigger: "/hoje"
    label: "Data"
    replace: "{{d}}"
    vars:
      - name: d
        type: date
        params:
          format: "%d/%m/%Y"
  - trigger: "/cont"
    label: "Texto simples"
    replace: "Texto"
`;

const SEM_CAMPOS = `matches:
  - trigger: "/ola"
    label: "Olá"
    replace: "Olá!"
`;

function preparar(arquivos) {
  const validacao = validarBiblioteca(arquivos);
  assert.deepEqual(validacao.erros, []);
  return aplicarGancho(arquivos, validacao.snippets, PIPE);
}

test('código: 12 hexadecimais, o mesmo para o mesmo arquivo e atalho, diferente entre arquivos', () => {
  const a = codigoDoAtalho('Medicamentos/a.yml', '!qualif');
  assert.match(a, /^[0-9a-f]{12}$/);
  assert.equal(codigoDoAtalho('Medicamentos/a.yml', '!qualif'), a);
  assert.notEqual(codigoDoAtalho('Medicamentos/b.yml', '!qualif'), a);
  assert.notEqual(codigoDoAtalho('Medicamentos/a.yml', '!qualig'), a);
});

test('pipe: um por pasta de dados, só hexadecimal no nome, sem diferença de maiúsculas', () => {
  assert.match(PIPE, /^\\\\\.\\pipe\\textcdsp-preencher-[0-9a-f]{12}$/);
  assert.equal(nomeDoPipe('C:\\USERS\\PESSOA\\APPDATA\\ROAMING\\TEXTCDSP'), PIPE);
  assert.notEqual(nomeDoPipe('C:\\Users\\outra\\AppData\\Roaming\\TextCDSP'), PIPE);
});

test('comando: fixo, sempre sai com 0, com espaço antes do ">" e recusando código ou pipe fora do formato', () => {
  const codigo = 'abcdef012345';
  assert.equal(comandoDoGancho(codigo, PIPE), `echo abcdef012345 >${PIPE} 2>nul & exit /b 0`);
  assert.throws(() => comandoDoGancho('abc & del x', PIPE));
  assert.throws(() => comandoDoGancho('ABCDEF012345', PIPE));
  assert.throws(() => comandoDoGancho(codigo, '\\\\.\\pipe\\outro'));
  assert.throws(() => comandoDoGancho(codigo, `${PIPE} & calc`));
});

test('lerCodigo: apara o espaço e o \\r\\n do cmd; recusa o que não for exatamente 12 hexadecimais', () => {
  assert.equal(lerCodigo('abcdef012345 \r\n'), 'abcdef012345');
  assert.equal(lerCodigo('ABCDEF012345'), 'abcdef012345');
  for (const ruim of ['', 'abc', 'abcdef0123456', 'abcdef01234g', 'abcdef012345 x', null, undefined]) assert.equal(lerCodigo(ruim), null, String(ruim));
});

test('quem ganha o gancho: campos e escolhas; data sozinha e texto simples continuam com o Espanso', () => {
  const { snippets } = validarBiblioteca([{ nome: 'a.yml', conteudo: COM_CAMPOS }]);
  const porTrigger = Object.fromEntries(snippets.map((s) => [s.trigger, precisaDeGancho(s)]));
  assert.deepEqual(porTrigger, { '!qualif': true, '!escolha': true, '/hoje': false, '/cont': false });
});

test('aplicarGancho: troca só os atalhos com campos, mantém o trigger e o nome, e o resto fica como estava', () => {
  const { arquivos, total } = preparar([{ nome: 'a.yml', conteudo: COM_CAMPOS }]);
  assert.equal(total, 2);
  const matches = parse(arquivos[0].conteudo).matches;
  assert.equal(matches.length, 4);
  const [qualif, escolha, hoje, cont] = matches;
  assert.deepEqual(qualif, {
    trigger: '!qualif',
    label: 'Qualificação',
    replace: '{{textcdsp}}',
    vars: [{ name: 'textcdsp', type: 'shell', params: { shell: 'cmd', cmd: comandoDoGancho(codigoDoAtalho('a.yml', '!qualif'), PIPE) } }],
  });
  assert.equal(escolha.html, undefined, 'o html sai: o gancho não escreve nada');
  assert.equal(escolha.vars[0].params.cmd, comandoDoGancho(codigoDoAtalho('a.yml', '!escolha'), PIPE));
  assert.deepEqual(hoje, parse(COM_CAMPOS).matches[2]);
  assert.deepEqual(cont, parse(COM_CAMPOS).matches[3]);
});

test('aplicarGancho: arquivo sem atalho com campos volta idêntico (o mesmo texto)', () => {
  const entrada = [{ nome: 'b.yml', conteudo: SEM_CAMPOS }, { nome: 'Pasta/a.yml', conteudo: COM_CAMPOS }];
  const { arquivos } = preparar(entrada);
  assert.equal(arquivos[0], entrada[0]);
  assert.equal(arquivos[1].nome, 'Pasta/a.yml');
  assert.match(arquivos[1].conteudo, new RegExp(codigoDoAtalho('Pasta/a.yml', '!qualif')));
});

test('o resultado com gancho nunca passa no validador como fonte (shell continua proibido nos oficiais)', () => {
  const { arquivos } = preparar([{ nome: 'a.yml', conteudo: COM_CAMPOS }]);
  const r = validarBiblioteca(arquivos);
  assert.ok(r.erros.some((e) => /shell/i.test(e.mensagem)), JSON.stringify(r.erros));
});

test('o comando gravado no YAML volta igual ao ler (as barras do pipe não se perdem)', () => {
  const { arquivos } = preparar([{ nome: 'a.yml', conteudo: COM_CAMPOS }]);
  const cmd = parse(arquivos[0].conteudo).matches[0].vars[0].params.cmd;
  assert.ok(cmd.includes(PIPE));
  assert.ok(!/\t/.test(arquivos[0].conteudo), 'nenhum TAB cru no YAML (P12)');
  assert.match(arquivos[0].conteudo, /- trigger: "!qualif"\n {4}label: "Qualificação"\n {4}replace: "\{\{textcdsp\}\}"/, 'textos entre aspas duplas');
  assert.match(arquivos[0].conteudo, /cmd: "echo [0-9a-f]{12} >\\\\\\\\\.\\\\pipe\\\\textcdsp-preencher-[0-9a-f]{12} 2>nul & exit \/b 0"/);
});

test('destino: janela completa > painel > ícone > bandeja; encerrando ou instalando, ignora', () => {
  assert.equal(destinoDoPreenchimento({ janelaCompletaVisivel: true, painelVisivel: true, iconeVisivel: true }), 'janela');
  assert.equal(destinoDoPreenchimento({ painelVisivel: true, iconeVisivel: true }), 'painel');
  assert.equal(destinoDoPreenchimento({ iconeVisivel: true }), 'icone');
  assert.equal(destinoDoPreenchimento({}), 'bandeja');
  assert.equal(destinoDoPreenchimento({ encerrando: true, janelaCompletaVisivel: true }), 'ignorar');
  assert.equal(destinoDoPreenchimento({ instalando: true }), 'ignorar');
});

test('versão do gancho é um número (o aplicador refaz match\\oficial\\ quando ela muda)', () => {
  assert.equal(typeof VERSAO_GANCHO, 'number');
});
