// Confere a licença ENQUANTO a obra roda (Luiz, 04/12/2026, "Sim para 3").
//
// POR QUE EXISTE: bloquear a licença no painel do admin, ou desligar um computador em Minha conta, só valia na próxima vez que
// a obra começasse (o kit é pedido ao servidor no começo de cada rodada). Uma obra já rodando seguia até parar sozinha, às
// vezes por horas.
//
// O QUE FAZ: de tempos em tempos, se há obra rodando, pergunta ao servidor (licenca.cjs, com a assinatura conferida). Só a
// resposta "negado" conta, e só DUAS seguidas param a obra (uma pode ser um soluço). Sem internet ou servidor fora do ar NUNCA
// param a obra: quem está em dia não pode ser punido por uma queda do servidor.
//
// LIMITE HONESTO: quem corta o acesso do Atlas ao servidor não recebe o "negado" e a rodada atual segue; a próxima rodada não
// começa, porque o kit só vem do servidor.
'use strict'

const TEXTO = 'A obra parou: o Atlas não conseguiu confirmar a sua licença neste computador. Abra Minha conta, no site do Atlas, para conferir a sua assinatura e os computadores ligados. Nada do que já foi construído se perde.'

/** `deps`: { licenca ({verificar}), construcao ({trabalhando, linha:{parar}}), anotar(pasta, texto) }. */
function criarVigiaLicenca({ licenca, construcao, anotar = () => {} }) {
  let negadas = 0
  return {
    /** 'ocioso' | 'ok' | 'sem-resposta' | 'conferir-de-novo' | 'parou' */
    async conferir() {
      const pastas = construcao.trabalhando()
      if (!pastas.length) { negadas = 0; return 'ocioso' }
      let r = null
      try { r = await licenca.verificar() } catch { r = null }
      if (r && r.ok === true) { negadas = 0; return 'ok' }
      if (!r || r.motivo !== 'negado') return 'sem-resposta'
      negadas++
      if (negadas < 2) return 'conferir-de-novo'
      negadas = 0
      for (const p of construcao.trabalhando()) {
        try { construcao.linha.parar(p) } catch { /* já parou */ }
        try { anotar(p, TEXTO) } catch { /* sem diário */ }
      }
      return 'parou'
    },
  }
}

module.exports = { criarVigiaLicenca, TEXTO }
