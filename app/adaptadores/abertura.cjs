// Atualizar ao abrir (Luiz, 11/12/2026 09h53): "Usuário clicou para abrir, o Atlas verifica se tem atualização, atualiza e depois
// abre o app." Cada versão nova traz todas as anteriores: várias pendentes = baixar só a mais nova.
//  - Versão nova já baixada: instala na hora e reabre (o instalador reabre o Atlas).
//  - Confere no servidor; sem resposta em 5 s (sem internet, servidor fora) ou sem versão nova: abre normal.
//  - Baixando: mostra a tela com a barra. Passou de 1 minuto: oferece "Internet não está boa. Abrir sem atualizar por
//    enquanto"; o download segue por trás e a versão instala quando o Atlas fechar (ou no "Atualizar agora").
// Com o Atlas já aberto nada disto roda: continua a faixa "Atualizar agora" (NovaVersao.tsx).
'use strict'

const CONFERIR_MS = 5_000
const LENTA_MS = 60_000
const PASSO_MS = 300

/** deps: { atualizador, tela: { mostrar(estado), fechar(), aoPular(cb) }, sair, esperar(ms), agora() }. Devolve 'instalando' | 'abrir'. */
async function atualizarAoAbrir({ atualizador, tela, sair, esperar = (ms) => new Promise((r) => setTimeout(r, ms)), agora = Date.now, conferirMs = CONFERIR_MS, lentaMs = LENTA_MS }) {
  const instalar = (versao) => { tela.mostrar({ fase: 'instalando', versao }); return atualizador.instalarAgora(sair) ? 'instalando' : 'abrir' }
  const abrir = (mostrou) => { if (mostrou) { try { tela.fechar() } catch { /* sem tela */ } } return 'abrir' }
  try {
    const ja = atualizador.pronta()
    if (ja) return instalar(ja.versao)
  } catch { /* segue conferindo */ }

  let resultado = null
  atualizador.verificarEBaixar().then((r) => { resultado = r || { estado: 'erro' } }, () => { resultado = { estado: 'erro' } })
  let pulou = false
  try { tela.aoPular(() => { pulou = true }) } catch { /* sem botão */ }
  const inicio = agora()
  let mostrou = false
  let lenta = false
  for (;;) {
    await esperar(PASSO_MS)
    if (resultado) {
      if (resultado.estado === 'baixada' && resultado.versao) return instalar(resultado.versao)
      return abrir(mostrou)
    }
    if (pulou) return abrir(mostrou)
    const passou = agora() - inicio
    let a = null
    try { a = atualizador.andamento() } catch { a = null }
    if (!a) {
      if (!mostrou && passou >= conferirMs) return 'abrir' // ainda conferindo (rede lenta): abre; a conferência segue por trás
      continue
    }
    const pct = a.total > 0 ? Math.max(1, Math.min(99, Math.round((a.baixados / a.total) * 100))) : 1
    if (!lenta && passou >= lentaMs) lenta = true
    tela.mostrar({ fase: 'baixando', versao: a.versao, pct, ...(lenta ? { lenta: true } : {}) })
    mostrou = true
  }
}

module.exports = { atualizarAoAbrir, CONFERIR_MS, LENTA_MS }
