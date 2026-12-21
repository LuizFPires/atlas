// Depois de publicar, o Atlas entra no sistema NO AR como o dono e confere se ele chega ao painel.
//
// POR QUE EXISTE (Guilherme, 04/12/2026): o dono do sistema ficou trancado para fora ("Falta ativar o seu cadastro... peça ao
// dono") e o Atlas tinha dito "resolvido" sem entrar como ele. As regras do kit pedem isso aos agentes; esta conferência é do
// próprio Atlas e não depende de agente nenhum.
//
// COMO FAZ
//  1. Cria no banco da obra uma conta de teste igual à que o Atlas dá ao dono: só `app_metadata.papel = 'dono'`, sem cadastro em
//     nenhuma outra tabela, e-mail @example.com (não manda e-mail para ninguém), senha sorteada que não sai daqui.
//  2. Abre o endereço no ar num navegador escondido, escreve o e-mail e a senha na tela de entrada e toca em Entrar.
//  3. Lê a tela: a marca `data-atlas="painel-dono"` (regra do kit) = entrou. Frase de beco sem saída ("falta ativar", "aguardando
//     liberação", "peça ao dono", "acesso negado"...) = TRANCADO. Sem tela de entrada, sem navegador, sem conseguir entrar =
//     não deu para conferir (nunca reprova por isso).
//  4. Apaga a conta de teste, sempre.
//
// O dado do cliente não sai do computador dele: a tela é lida aqui e só o resultado (uma frase de até 300 letras) segue adiante.
'use strict'
const crypto = require('node:crypto')

const RE_MARCA = /data-atlas\s*=\s*["']painel-dono["']/i
// Frases de quem está do lado de fora. Curtas de propósito: melhor deixar passar um caso estranho do que reprovar um painel de verdade.
// João, 21/12/2026: "não tem acesso... fale com o dono" também é beco sem saída.
const RE_TRANCADO = /falta ativar|aguardando (a )?(libera|aprova|ativa)|pendente de (libera|aprova|ativa)|ainda n[ãa]o foi (liberad|aprovad|ativad)|pe[çc]a ao (dono|administrador|gestor|respons[áa]vel)|n[ãa]o tem permiss[ãa]o|sem permiss[ãa]o|acesso negado|acesso n[ãa]o (liberado|autorizado)|n[ãa]o tem acesso|sem acesso|n[ãa]o autorizad|(fale|converse|entre em contato) com o (dono|administrador|gestor|respons[áa]vel)|procure o (dono|administrador|gestor|respons[áa]vel)/i

const TELA_CURTA = 1500

const textoDe = (html) => String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()

/** Lê o que o navegador devolveu. `passos`: [e-mail, e-mail (outro rótulo), senha, entrar, esperar]. */
function lerResultado({ html, passos }) {
  const p = Array.isArray(passos) ? passos : []
  if (RE_MARCA.test(String(html || ''))) return { resultado: 'entrou', detalhe: '' }
  const texto = textoDe(html)
  const m = RE_TRANCADO.exec(texto)
  // Sem a marca (sistema antigo), só reprova tela CURTA: um painel de verdade pode ter "3 pedidos aguardando aprovação" no meio.
  if (m && texto.length <= TELA_CURTA) {
    const ini = Math.max(0, texto.lastIndexOf('.', m.index) + 1, m.index - 120)
    return { resultado: 'trancado', detalhe: texto.slice(ini, ini + 300).trim() }
  }
  if (!p[0] && !p[1]) return { resultado: 'nao-conferiu', detalhe: 'sem-tela-de-entrada' }
  if (/<input[^>]+type\s*=\s*["']?password/i.test(String(html || ''))) return { resultado: 'nao-conferiu', detalhe: 'nao-entrou' }
  return { resultado: 'entrou', detalhe: 'sem-marca' }
}

/**
 * @param {{ ref: string, secreta: string, endereco: string, authSupabase: Function, capturar: Function }} a
 * @returns {Promise<{ resultado: 'entrou' | 'trancado' | 'nao-conferiu', detalhe: string }>}
 */
async function conferirDono({ ref, secreta, endereco, authSupabase, capturar }) {
  const email = `teste-atlas-dono-${crypto.randomBytes(3).toString('hex')}@example.com`
  const senha = `${crypto.randomBytes(18).toString('base64url')}aA1!`
  let id = null
  try {
    const u = await authSupabase(ref, 'POST', '/auth/v1/admin/users', { email, password: senha, email_confirm: true, app_metadata: { papel: 'dono', role: 'dono', atlas_teste: true }, user_metadata: { nome: 'Teste Atlas (dono)', name: 'Teste Atlas (dono)' } }, secreta)
    id = u && typeof u.id === 'string' && /^[0-9a-f-]{36}$/.test(u.id) ? u.id : null
  } catch { return { resultado: 'nao-conferiu', detalhe: 'conta-de-teste' } }
  if (!id) return { resultado: 'nao-conferiu', detalhe: 'conta-de-teste' }
  try {
    const r = await capturar({ url: endereco, passos: [
      { escrever: { campo: 'E-mail', texto: email } }, { escrever: { campo: 'Email', texto: email } },
      { escrever: { campo: 'Senha', texto: senha } }, { clicar: 'Entrar' }, { esperar: 6000 },
    ] })
    return lerResultado(r || {})
  } catch (e) {
    const m = String((e && e.message) || '')
    return { resultado: 'nao-conferiu', detalhe: m === 'sem-navegador' || m === 'navegador-nao-abriu' ? 'sem-navegador' : 'navegador' }
  } finally {
    try { await authSupabase(ref, 'DELETE', `/auth/v1/admin/users/${id}`, undefined, secreta) } catch { /* a faxina das contas de teste do kit apaga depois (e-mail teste-atlas-…, atlas_teste) */ }
  }
}

module.exports = { conferirDono, lerResultado }
