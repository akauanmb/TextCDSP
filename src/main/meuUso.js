'use strict';
const fs = require('node:fs'), path = require('node:path');
const U = require('../shared/meuUso'), { chaveDoSnippet } = require('../shared/favoritos');
let fila = Promise.resolve();
const pendentes = new Set();
function aplicarMudanca(token, evento) {
  if (token.chave?.arquivo !== evento.arquivo || token.chave?.trigger !== evento.de) return;
  if (evento.para === null) token.excluido = true;
  else token.chave = { ...token.chave, trigger: evento.para };
}
function mudarPessoal(caminhos, arquivo, de, para) {
  const evento = { arquivo, de, para };
  for (const token of pendentes) if (token.caminho === caminhos.uso) {
    token.eventos.push(evento); aplicarMudanca(token, evento);
  }
  return alterar(caminhos, dados => para === null ? U.remover(dados, { arquivo, trigger: de }) : U.renomear(dados, arquivo, de, para));
}
function ler(caminhos) {
  if (!caminhos.uso) return { dados: U.vazio(), erro: null };
  try { return U.lerUso(fs.readFileSync(caminhos.uso, 'utf8')); }
  catch (e) { return e.code === 'ENOENT' ? { dados: U.vazio(), erro: null } : { dados: U.vazio(), erro: 'Não foi possível ler o histórico de uso.' }; }
}
function alterar(caminhos, mudar) {
  const tarefa = async () => {
    if (!caminhos.uso) return { ok: true };
    const lido = ler(caminhos); if (lido.erro) return { ok: false, mensagem: lido.erro };
    const novo = mudar(lido.dados);
    if (JSON.stringify(novo) === JSON.stringify(lido.dados)) return { ok: true };
    const temporario = caminhos.uso + '.tmp';
    try {
      await fs.promises.mkdir(path.dirname(caminhos.uso), { recursive: true });
      await fs.promises.copyFile(caminhos.uso, caminhos.usoBak).catch(e => { if (e.code !== 'ENOENT') throw e; });
      await fs.promises.writeFile(temporario, U.serializarUso(novo), 'utf8');
      await fs.promises.rename(temporario, caminhos.uso);
      return { ok: true };
    } catch { await fs.promises.rm(temporario, { force: true }).catch(() => {}); return { ok: false, mensagem: 'Não foi possível salvar o histórico de uso.' }; }
  };
  const execucao = fila.then(tarefa, tarefa); fila = execucao.catch(() => {}); return execucao;
}
function resumo(caminhos) {
  const { dados, erro } = ler(caminhos);
  return { erro, temRecentes: dados.recentes.length > 0, temContagens: dados.itens.some(i => i.copias + i.insercoes > 0) };
}
function limpar(caminhos, pedido) {
  if (!['recentes', 'contagens'].includes(pedido?.tipo)) return Promise.resolve({ ok: false, mensagem: 'Escolha o que deseja limpar.' });
  return alterar(caminhos, pedido.tipo === 'recentes' ? U.limparRecentes : U.zerarContagens);
}
// Captura identidade antes de copiar/inserir. Registra só após execução bem-sucedida;
// falhas no histórico nunca transformam uma ação concluída em falha de cópia/inserção.
async function executarRegistrando({ caminhos, pedido, acao, preparar, executar, aoMudar = () => {}, log }) {
  const token = { caminho: caminhos.uso, chave: null, eventos: [], excluido: false }; pendentes.add(token);
  try {
    const preparo = await preparar(snippet => {
      token.chave = chaveDoSnippet(snippet); for (const evento of token.eventos) aplicarMudanca(token, evento);
    });
    if (!preparo.ok) return preparo;
    const resultado = await executar(preparo);
    if (resultado?.ok && token.chave && !(acao === 'copiar' && pedido.modo === 'atalho')) {
      try {
        const r = await alterar(caminhos, dados => token.excluido ? dados : U.registrar(dados, token.chave, acao));
        if (r.ok) aoMudar(); else log?.aviso?.(r.mensagem);
      } catch (e) { log?.aviso?.('Não foi possível registrar o uso.', e); }
    }
    return resultado;
  } finally { pendentes.delete(token); }
}
module.exports = { ler, alterar, resumo, limpar, executarRegistrando, mudarPessoal };
