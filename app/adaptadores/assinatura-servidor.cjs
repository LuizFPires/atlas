// Confere a assinatura do servidor de licenças (Ed25519) com a chave PÚBLICA embutida no Atlas na hora de empacotar.
// Contra pirataria (Luiz, 04/12/2026): um servidor falso consegue responder "licença em dia", mas não consegue ASSINAR como o
// servidor de verdade, porque a chave privada (ATLAS_SIGN_SK) nunca sai de lá. Espelha supabase/functions/_shared/verificar-publico.ts.
//
// O texto assinado inclui o computador e o prazo: a resposta de um computador não serve em outro, e uma resposta boa guardada
// não serve dias depois. A folga de 24 h no prazo é para o relógio errado do computador não derrubar cliente em dia.
//
// LIMITE HONESTO: quem alterar os arquivos do Atlas instalado pode tirar esta conferência. Isso é assunto do lacre do pacote.
'use strict'
const crypto = require('node:crypto')

const FOLGA_RELOGIO_MS = 24 * 60 * 60_000

const payload = (r, hash) => `${r.pode_construir}|${r.motivo}|${r.licenca_id}|${hash}|${r.valido_ate}`

/** A chave pública crua (32 bytes) em base64. */
function chaveValida(chave) {
  if (typeof chave !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(chave)) return false
  return Buffer.from(chave, 'base64').length === 32
}

/** true só se `resposta` foi assinada pelo servidor dono de `chave`, para ESTE computador (`hash`), e ainda está no prazo. */
function confere(dados) { return motivoDaRecusa(dados) === null }

/**
 * Por que a resposta não vale: null (vale), 'assinatura' (não é do servidor de verdade, ou é de outro computador) ou 'relogio'
 * (a assinatura é boa, mas o prazo não bate com a hora deste computador: relógio errado em mais de 24 h, ou resposta velha).
 * 'relogio' continua NÃO liberando; só serve para dizer ao dono o motivo certo, em vez de "confira a sua licença".
 */
function motivoDaRecusa({ chave, resposta, hash, agora = new Date() }) {
  try {
    if (!chaveValida(chave) || !resposta || typeof resposta !== 'object') return 'assinatura'
    if (typeof resposta.assinatura !== 'string' || !/^[A-Za-z0-9_-]{80,90}$/.test(resposta.assinatura)) return 'assinatura'
    const ate = Date.parse(resposta.valido_ate)
    if (!Number.isFinite(ate)) return 'assinatura'
    const pk = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(chave, 'base64').toString('base64url') }, format: 'jwk' })
    if (!crypto.verify(null, Buffer.from(payload(resposta, hash)), pk, Buffer.from(resposta.assinatura, 'base64url'))) return 'assinatura'
    return Math.abs(ate - agora.getTime()) > FOLGA_RELOGIO_MS ? 'relogio' : null
  } catch { return 'assinatura' }
}

module.exports = { confere, motivoDaRecusa, chaveValida, payload, FOLGA_RELOGIO_MS }
