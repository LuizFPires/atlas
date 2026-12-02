// Socorro ao abrir (Luiz, 02/12/2026, caso do Matheus: uma versão com erro parava o Atlas antes da atualização automática
// começar, e o cliente teve de baixar o instalador de novo). O main.cjs liga a atualização ANTES de todo o resto e, se algo
// quebrar enquanto o Atlas abre, este módulo busca a versão nova e instala na hora (o Atlas fecha e o instalador reabre).
// Sem versão nova (ou sem internet), mostra o erro em português e fecha. Depois que o Atlas abriu (inicioOk), não age.
'use strict'

const LIMITE_MS = 3 * 60_000

/** deps: { atualizador ({ verificarEBaixar, instalarAgora }), sair(), avisar(titulo, detalhe), limiteMs? } */
function criarSocorro({ atualizador, sair, avisar, limiteMs = LIMITE_MS }) {
  let abrindo = true
  let tratando = false
  return {
    abrindo: () => abrindo,
    inicioOk() { abrindo = false },
    /** 'instalando' | 'sem-correcao' | 'ja-tratando' | 'ignorado' */
    async falhou(erro) {
      if (!abrindo) return 'ignorado'
      if (tratando) return 'ja-tratando'
      tratando = true
      let limite
      try {
        await Promise.race([
          Promise.resolve().then(() => atualizador.verificarEBaixar()),
          new Promise((ok) => { limite = setTimeout(ok, limiteMs) }),
        ])
      } catch { /* sem internet ou servidor fora: segue para o aviso */ } finally { clearTimeout(limite) }
      try { if (atualizador.instalarAgora(sair)) return 'instalando' } catch { /* segue para o aviso */ }
      const detalhe = String((erro && (erro.stack || erro.message)) || erro || '').slice(0, 1500)
      try {
        avisar('O Atlas não conseguiu abrir',
          `Aconteceu um erro ao abrir o Atlas e ainda não há uma versão corrigida para baixar. Suas obras estão guardadas e não se perdem. Tente abrir de novo daqui a alguns minutos: assim que a correção sair, o Atlas se atualiza sozinho ao abrir.\n\nDetalhe para a Ajuda do Atlas:\n${detalhe}`)
      } catch { /* sem tela: só fecha */ }
      sair()
      return 'sem-correcao'
    },
  }
}

module.exports = { criarSocorro, LIMITE_MS }
