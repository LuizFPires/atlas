// Melhoria no login (caminho 2 aprovado pelo Luiz em 07/12/2026, depois do Guilherme: "o link que chega por e-mail já nasce
// expirado"). Obras construídas antes de 07/12 mandam LINK por e-mail para entrar ou criar a senha nova; o link morre antes do
// clique (o antivírus do e-mail gasta) e não abre em outro aparelho. O Atlas acha essas obras sozinho (pelo código, no-ar.cjs:
// jeitoDoLogin) e oferece, num cartão, um pedido de mudança já escrito. O dono só toca em "Aplicar" (ou "Agora não": volta em 7 dias).
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const TEXTO_PEDIDO = 'Melhoria no login: hoje o sistema manda um link por e-mail para entrar e para criar a senha nova, e esse link pode chegar vencido (o antivírus do e-mail gasta o link antes) ou não abrir em outro aparelho. Troque o link por um código de 6 números que chega no e-mail e a pessoa digita na tela de entrada. Vale para entrar, para o "esqueci a senha" e para confirmar o cadastro.'
const ESPERA_MS = 7 * 86_400_000

function criarMelhoriaLogin({ agora = () => new Date() } = {}) {
  const arquivo = (dir) => path.join(dir, '.atlas', 'melhoria-login.json')
  return {
    estado(dir) {
      let jeito = null
      try { jeito = require('./no-ar.cjs').jeitoDoLogin(dir) } catch { jeito = null }
      if (jeito !== 'link') return { mostrar: false }
      try {
        const d = Date.parse(JSON.parse(fs.readFileSync(arquivo(dir), 'utf8')).dispensadoEm)
        if (Number.isFinite(d) && agora().getTime() - d < ESPERA_MS) return { mostrar: false }
      } catch { /* nunca dispensou */ }
      return { mostrar: true, texto: TEXTO_PEDIDO }
    },
    dispensar(dir) {
      fs.mkdirSync(path.join(dir, '.atlas'), { recursive: true })
      fs.writeFileSync(arquivo(dir), JSON.stringify({ dispensadoEm: agora().toISOString() }) + '\n')
      return { ok: true }
    },
  }
}

module.exports = { criarMelhoriaLogin, TEXTO_PEDIDO }
