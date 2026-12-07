'use strict';

// Marco 26: o named pipe por onde o gancho (src/shared/ganchoPreenchimento.js) avisa que a pessoa digitou um atalho com
// campos. O Espanso roda `cmd /C echo <código> >\\.\pipe\textcdsp-preencher-<...>` e espera o cmd terminar, sem
// tempo-limite (docs/ESPANSO-NOTAS.md, P21): por isso cada conexão é lida e fechada na hora.
//
// Regras:
//   - aceita só um código de 12 hexadecimais por conexão (lerCodigo); o resto é ignorado e vai ao log, sem o conteúdo;
//   - no máximo 64 bytes por conexão e 2 s de vida;
//   - no máximo LIMITE_PEDIDOS pedidos a cada JANELA_LIMITE_MS (o que passar é ignorado);
//   - comunicação local (named pipe), sem rede.

const net = require('node:net');
const { lerCodigo } = require('../shared/ganchoPreenchimento');

const TAMANHO_MAXIMO = 64;
const VIDA_MAXIMA_MS = 2000;
const LIMITE_PEDIDOS = 5;
const JANELA_LIMITE_MS = 2000;

/**
 * @param {object} p
 * @param {string} p.pipe                      nomeDoPipe(caminhos.dados)
 * @param {object} p.log
 * @param {(codigo: string) => void} p.aoCodigo  um código válido chegou
 * @param {() => number} [p.agora]
 * @param {typeof net.createServer} [p.criarServidor]
 */
function criarCanalPreenchimento({ pipe, log, aoCodigo, agora = Date.now, criarServidor = net.createServer }) {
  let servidor = null;
  let recentes = [];

  function receber(texto) {
    const codigo = lerCodigo(texto);
    if (!codigo) {
      log.aviso('Pedido de preenchimento recusado: o que chegou pelo pipe não é um código de atalho');
      return;
    }
    const instante = agora();
    recentes = recentes.filter((t) => instante - t < JANELA_LIMITE_MS);
    if (recentes.length >= LIMITE_PEDIDOS) {
      log.aviso('Pedidos de preenchimento demais em pouco tempo; este foi ignorado');
      return;
    }
    recentes.push(instante);
    try {
      aoCodigo(codigo);
    } catch (erro) {
      log.erro('Falha ao tratar um pedido de preenchimento', erro);
    }
  }

  function tratarConexao(conexao) {
    let recebido = '';
    let encerrada = false;
    const encerrar = () => {
      if (encerrada) return;
      encerrada = true;
      clearTimeout(limite);
      conexao.destroy();
    };
    const limite = setTimeout(encerrar, VIDA_MAXIMA_MS);
    conexao.setEncoding('latin1');
    conexao.on('data', (pedaco) => {
      recebido += pedaco;
      if (recebido.length > TAMANHO_MAXIMO) {
        log.aviso('Pedido de preenchimento recusado: grande demais');
        recebido = '';
        encerrar();
      }
    });
    conexao.on('end', () => {
      if (encerrada) return;
      const texto = recebido;
      encerrar();
      receber(texto);
    });
    conexao.on('error', () => encerrar());
  }

  /** Começa a ouvir. Devolve uma promessa que se resolve com true (ouvindo) ou false (falhou; motivo no log). */
  function iniciar() {
    if (servidor) return Promise.resolve(true);
    return new Promise((resolver) => {
      const proprio = criarServidor(tratarConexao);
      proprio.once('error', (erro) => {
        log.erro('Não foi possível abrir o canal do formulário dos atalhos; os atalhos com campos não abrirão o formulário', erro);
        if (servidor === proprio) servidor = null;
        resolver(false);
      });
      proprio.listen(pipe, () => {
        servidor = proprio;
        log.info('Canal do formulário dos atalhos aberto');
        resolver(true);
      });
    });
  }

  function parar() {
    if (!servidor) return;
    servidor.close();
    servidor = null;
  }

  return { iniciar, parar, receber };
}

module.exports = { criarCanalPreenchimento, TAMANHO_MAXIMO, LIMITE_PEDIDOS, JANELA_LIMITE_MS };
