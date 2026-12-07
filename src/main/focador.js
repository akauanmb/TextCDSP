'use strict';

// Marco 26 (docs/WINDOWS-NOTAS.md, W9): traz uma janela do TextCDSP para a frente COM o foco, quando a pessoa está
// escrevendo em outro programa e digita um atalho com campos.
//
// Por quê: o Windows recusa o foco a um programa em segundo plano que só o pede. No teste do usuário (07/12/2026), o
// painel e a janela pequena apareciam sem o foco mesmo com show(), focus(), webContents.focus() e minimizar/restaurar.
// O caminho conhecido é ligar, por um instante, a fila de entrada do ajudante à do programa que está na frente
// (AttachThreadInput) e então chamar SetForegroundWindow.
//
// Como: um powershell.exe fica aberto (escondido) enquanto o TextCDSP roda, com uma classe C# compilada uma vez
// (Add-Type). Ele recebe pela entrada padrão só o número da janela (HWND, só dígitos) e responde "ok" ou "falhou".
// O comando é FIXO (EncodedCommand); nada de snippet ou da pessoa entra nele. Sem rede.

const { spawn } = require('node:child_process');

const TEMPO_MAXIMO_RESPOSTA_MS = 1500;

const CODIGO_CSHARP = `
using System;
using System.Runtime.InteropServices;
public static class FocoTextCDSP {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr janela, IntPtr processo);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint de, uint para, bool ligar);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr janela);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr janela);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr janela);
  public static bool Focar(long valor) {
    IntPtr alvo = new IntPtr(valor);
    if (!IsWindow(alvo)) return false;
    IntPtr frente = GetForegroundWindow();
    if (frente == alvo) return true;
    uint eu = GetCurrentThreadId();
    uint daFrente = GetWindowThreadProcessId(frente, IntPtr.Zero);
    uint doAlvo = GetWindowThreadProcessId(alvo, IntPtr.Zero);
    bool ligouFrente = daFrente != 0 && daFrente != eu && AttachThreadInput(eu, daFrente, true);
    bool ligouAlvo = doAlvo != 0 && doAlvo != eu && doAlvo != daFrente && AttachThreadInput(eu, doAlvo, true);
    try {
      BringWindowToTop(alvo);
      SetForegroundWindow(alvo);
    } finally {
      if (ligouAlvo) AttachThreadInput(eu, doAlvo, false);
      if (ligouFrente) AttachThreadInput(eu, daFrente, false);
    }
    return GetForegroundWindow() == alvo;
  }
}
`;

// Lê uma linha por vez; só aceita dígitos. Responde uma linha por pedido.
const SCRIPT_POWERSHELL = [
  "$ErrorActionPreference = 'Stop'",
  `Add-Type -TypeDefinition @'${CODIGO_CSHARP}'@`,
  "[Console]::Out.WriteLine('pronto')",
  '[Console]::Out.Flush()',
  'while ($true) {',
  '  $linha = [Console]::In.ReadLine()',
  '  if ($null -eq $linha) { break }',
  "  if ($linha -match '^[0-9]{1,20}$') {",
  "    try { $ok = [FocoTextCDSP]::Focar([long]$linha) } catch { $ok = $false }",
  "    if ($ok) { [Console]::Out.WriteLine('ok') } else { [Console]::Out.WriteLine('falhou') }",
  '  } else {',
  "    [Console]::Out.WriteLine('falhou')",
  '  }',
  '  [Console]::Out.Flush()',
  '}',
].join('\n');

const ARGUMENTOS_POWERSHELL = Object.freeze([
  '-NoProfile',
  '-NonInteractive',
  '-ExecutionPolicy', 'Bypass',
  '-WindowStyle', 'Hidden',
  '-EncodedCommand', Buffer.from(SCRIPT_POWERSHELL, 'utf16le').toString('base64'),
]);

/** O número (HWND) de uma BrowserWindow, como texto de dígitos; null se não der. */
function numeroDaJanela(janela) {
  try {
    const bytes = janela.getNativeWindowHandle();
    const valor = bytes.length >= 8 ? bytes.readBigUInt64LE(0) : BigInt(bytes.readUInt32LE(0));
    return valor > 0n ? valor.toString() : null;
  } catch {
    return null;
  }
}

/**
 * @param {object} p
 * @param {object} p.log
 * @param {typeof spawn} [p.executar]
 * @param {number} [p.tempoMaximoMs]
 */
function criarFocador({ log, executar = spawn, tempoMaximoMs = TEMPO_MAXIMO_RESPOSTA_MS }) {
  let processo = null;
  let pronto = false;
  let sobra = '';
  const esperando = []; // resolvedores, na ordem dos pedidos
  let aoFicarPronto = [];

  function encerrarPendentes() {
    while (esperando.length > 0) esperando.shift()(false);
    for (const r of aoFicarPronto) r(false);
    aoFicarPronto = [];
  }

  function receberLinha(linha) {
    if (linha === 'pronto') {
      pronto = true;
      for (const r of aoFicarPronto) r(true);
      aoFicarPronto = [];
      return;
    }
    const resolver = esperando.shift();
    if (resolver) resolver(linha === 'ok');
  }

  /** Abre o ajudante (uma vez). Não espera ele ficar pronto. */
  function iniciar() {
    if (processo) return;
    let proprio;
    try {
      proprio = executar('powershell.exe', [...ARGUMENTOS_POWERSHELL], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    } catch (erro) {
      log.aviso('Não foi possível abrir o ajudante de foco; os campos dos atalhos podem abrir sem o cursor', erro);
      return;
    }
    processo = proprio;
    pronto = false;
    sobra = '';
    proprio.stdout.setEncoding('utf8');
    proprio.stdout.on('data', (pedaco) => {
      sobra += pedaco;
      let fim;
      while ((fim = sobra.indexOf('\n')) !== -1) {
        const linha = sobra.slice(0, fim).trim();
        sobra = sobra.slice(fim + 1);
        if (linha) receberLinha(linha);
      }
    });
    proprio.on('error', (erro) => log.aviso('O ajudante de foco falhou', erro));
    proprio.on('exit', (codigo) => {
      if (processo === proprio) {
        processo = null;
        pronto = false;
      }
      encerrarPendentes();
      if (codigo !== 0 && codigo !== null) log.aviso(`O ajudante de foco terminou (código ${codigo})`);
    });
    if (proprio.stdin) proprio.stdin.on('error', () => {});
  }

  function esperarPronto() {
    if (pronto) return Promise.resolve(true);
    if (!processo) return Promise.resolve(false);
    return new Promise((resolver) => aoFicarPronto.push(resolver));
  }

  /**
   * Traz a janela para a frente com o foco. Devolve true se ela ficou na frente. Nunca lança; sem o ajudante, false.
   * @param {import('electron').BrowserWindow} janela
   */
  async function focar(janela) {
    const numero = numeroDaJanela(janela);
    if (!numero) return false;
    if (!processo) iniciar();
    const comTempo = (promessa) => Promise.race([promessa, new Promise((r) => setTimeout(() => r(false), tempoMaximoMs))]);
    if (!(await comTempo(esperarPronto()))) return false;
    if (!processo || !processo.stdin) return false;
    const resposta = new Promise((resolver) => esperando.push(resolver));
    try {
      processo.stdin.write(`${numero}\n`);
    } catch {
      return false;
    }
    return comTempo(resposta);
  }

  function parar() {
    const proprio = processo;
    processo = null;
    pronto = false;
    encerrarPendentes();
    if (!proprio) return;
    try {
      proprio.stdin.end();
    } catch {
      // já fechado
    }
    try {
      proprio.kill();
    } catch {
      // já saiu
    }
  }

  return { iniciar, focar, parar };
}

module.exports = { criarFocador, numeroDaJanela, ARGUMENTOS_POWERSHELL, SCRIPT_POWERSHELL };
