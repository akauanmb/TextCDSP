'use strict';
const fs = require('node:fs');
const path = require('node:path');
const P = require('../shared/perfil');

function criarPerfil({ arquivo, log, aoMudar = () => {} }) {
  let atual = P.PADRAO(), erroLeitura = '';
  if (arquivo) {
    try {
      const salvo = JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, ''));
      if (salvo.versao !== 1 || !P.validar(salvo.perfil)) throw Error('Perfil inválido');
      if (salvo.perfil.lembrar) atual = P.normalizar(salvo.perfil);
    } catch (erro) {
      if (erro.code !== 'ENOENT') {
        erroLeitura = 'Não foi possível ler o perfil salvo. O arquivo foi preservado.';
        log?.aviso(erroLeitura, erro);
      }
    }
  }
  const ler = () => ({ perfil: P.normalizar(atual), erro: erroLeitura });
  function salvar(entrada) {
    if (!P.validar(entrada)) return { ok: false, mensagem: 'Selecione uma função e subsetores válidos.' };
    if (erroLeitura) return { ok: false, mensagem: erroLeitura };
    const novo = P.normalizar(entrada);
    try {
      if (arquivo) {
        // Sem lembrar, o disco guarda só o padrão; a seleção dura até encerrar o aplicativo.
        const persistido = novo.lembrar ? novo : P.PADRAO();
        fs.mkdirSync(path.dirname(arquivo), { recursive: true });
        fs.writeFileSync(arquivo + '.tmp', JSON.stringify({ versao: 1, perfil: persistido }, null, 2) + '\n');
        fs.renameSync(arquivo + '.tmp', arquivo);
      }
    } catch (erro) {
      try { fs.rmSync(arquivo + '.tmp', { force: true }); } catch {}
      log?.aviso('Não foi possível salvar o perfil.', erro);
      return { ok: false, mensagem: 'Não foi possível salvar o perfil. Sua seleção anterior foi mantida.' };
    }
    atual = novo; aoMudar();
    return { ok: true, ...ler() };
  }
  return { ler, salvar };
}
module.exports = { criarPerfil };
