// Outros sinais do aparelho para a trava "um teste grátis por computador" (Luiz, 04/12/2026).
//
// POR QUE EXISTE: o "número da máquina" do Windows (MachineGuid) se troca numa linha do registro. Trocando ele e o e-mail, saía
// outro teste grátis. As peças do aparelho (placa, disco, série) não se trocam assim.
//
// O QUE SAI DO COMPUTADOR: só o sha256 de cada valor (64 letras), e só na ativação. O valor de verdade nunca sai, nunca vai a
// arquivo nem a log. No servidor ele ainda vira HMAC com o segredo de lá. Serve só para o teste grátis; compra nunca é barrada.
//
// O SERVIDOR só barra com DOIS sinais iguais aos de um teste anterior: há placas genéricas com o mesmo número em computadores
// diferentes, e valor genérico de fábrica nem vira sinal (valorServe).
'use strict'
const crypto = require('node:crypto')

const GENERICOS = /^(0+|f+|[0f-]+|1234567890?|default string|to be filled.*|none|n\/?a|not (specified|available|applicable|present)|system serial number|unknown|oem|invalid|chassis serial number|base board serial number|03000200-0400-0500-0006-000700080009)$/i

/** O valor identifica um aparelho? (genérico de fábrica, curto ou repetido demais não serve) */
function valorServe(v) {
  if (typeof v !== 'string') return false
  const t = v.trim().toLowerCase()
  if (t.length < 6 || t.length > 200 || GENERICOS.test(t)) return false
  return new Set(t.replace(/[^a-z0-9]/g, '')).size >= 4
}

/** { uuid, placa, disco, bios } -> até 4 sha256 (um por peça que serve). */
function sinaisDe(pecas) {
  const out = []
  for (const tipo of ['uuid', 'placa', 'disco', 'bios']) {
    const v = pecas && pecas[tipo]
    if (valorServe(v)) out.push(crypto.createHash('sha256').update(`atlas:sinal:${tipo}:${v.trim().toLowerCase()}`).digest('hex'))
  }
  return out
}

const PS = "$ErrorActionPreference='SilentlyContinue';$d=Get-CimInstance Win32_DiskDrive|Sort-Object Index|Select-Object -First 1;[pscustomobject]@{uuid=(Get-CimInstance Win32_ComputerSystemProduct).UUID;placa=(Get-CimInstance Win32_BaseBoard).SerialNumber;disco=$d.SerialNumber;bios=(Get-CimInstance Win32_BIOS).SerialNumber}|ConvertTo-Json -Compress"

/**
 * Lê as peças e devolve os sinais. Nunca lança: falhou, demorou ou não é Windows/Mac = lista vazia (a ativação segue igual).
 * `rodar(cmd, args, { timeoutMs })` -> { codigo, saida }.
 */
async function lerSinais({ plataforma = process.platform, rodar, raizWindows = process.env.SystemRoot || 'C:\\Windows' }) {
  try {
    if (plataforma === 'win32') {
      // Caminho inteiro: não depende do PATH (que o Atlas enxuga) nem de um "powershell" de outra pasta.
      const r = await rodar(`${raizWindows}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS], { timeoutMs: 12_000 })
      if (!r || r.codigo !== 0) return []
      const j = JSON.parse(String(r.saida || '').trim().split(/\r?\n/).filter(Boolean).pop() || 'null')
      return j && typeof j === 'object' ? sinaisDe(j) : []
    }
    if (plataforma === 'darwin') {
      const r = await rodar('/usr/sbin/ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], { timeoutMs: 10_000 })
      const m = r && r.codigo === 0 ? /"IOPlatformSerialNumber"\s*=\s*"([^"]+)"/.exec(String(r.saida || '')) : null
      return m ? sinaisDe({ bios: m[1] }) : []
    }
  } catch { /* sem sinais */ }
  return []
}

module.exports = { sinaisDe, lerSinais, valorServe }
