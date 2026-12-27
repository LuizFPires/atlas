// M96 — A vez da obra, lado do computador (07/12/2026).
//
// O QUE FAZ
//  Com a nuvem do GitHub ligada, o computador só liga a linha de produção de uma obra quando está com a VEZ dela no servidor do
//  Atlas (supabase/functions/_shared/vez.ts). Assim o computador e a nuvem nunca mexem na mesma obra ao mesmo tempo.
//  - podeLigar(pasta): síncrono, para o religar da construção (construcao.cjs). Responde pelo que foi guardado na última conversa
//    com o servidor; a vez guardada vale VALE_MS (a batida é a cada minuto; se o computador dormiu, pergunta de novo).
//  - pedir(pasta): pede a vez. Com a nuvem trabalhando, o servidor marca a nuvem para devolver no fim do passo e o computador espera.
//  - bater(pastas, parar): batida de ponto das linhas rodando; a que perdeu a vez (ex.: o notebook dormiu e a nuvem assumiu) é parada.
//  - soltar(pasta): no fim da linha.
//  Nuvem desligada nesta licença, ou obra ainda sem repositório no GitHub: nada muda (pode ligar, sem perguntar a ninguém).
//  Sem internet ou servidor fora: o computador segue. É seguro porque a nuvem nunca pega uma obra sem o servidor dar a vez.
//
// O id da obra na vez é tirado do repositório do GitHub (dono/nome, sem diferença de maiúsculas): o computador lê do `origin`
// e a nuvem do GITHUB_REPOSITORY, e os dois chegam ao mesmo número sem combinar nada antes.
'use strict'
const crypto = require('node:crypto')
const { CHAVE_COFRE, enderecoDaApi } = require('./licenca.cjs')

const VALE_MS = 2.5 * 60_000
const PARTE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})$/

/** 'https://github.com/dono/repo(.git)' ou 'git@github.com:dono/repo(.git)' -> 'dono/repo'. Qualquer outra coisa: null. */
function repoDoRemoto(url) {
  if (typeof url !== 'string') return null
  const m = url.trim().match(/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/)
  if (!m || !PARTE.test(m[1]) || !PARTE.test(m[2]) || m[1].includes('..') || m[2].includes('..')) return null
  return `${m[1]}/${m[2]}`
}

/** O repositório do origin lido direto do .git/config da obra (sem rodar o git, que pode estar ocupado pela linha). */
function repoDaPasta(dirObra) {
  let txt
  try { txt = require('node:fs').readFileSync(require('node:path').join(dirObra, '.git', 'config'), 'utf8') } catch { return null }
  if (txt.length > 200_000) return null
  let naOrigin = false
  for (const linha of txt.split(/\r?\n/)) {
    const sec = linha.match(/^\s*\[(.+)\]\s*$/)
    if (sec) { naOrigin = /^remote\s+"origin"$/.test(sec[1].trim()); continue }
    const m = naOrigin && linha.match(/^\s*url\s*=\s*(\S+)\s*$/)
    if (m) return repoDoRemoto(m[1])
  }
  return null
}

/** Luiz (26/12/2026 07h48): a conta do GitHub onde a obra está guardada (o dono do repositório), para a tela dizer o nome dela. */
function contaDoRepo(repo) {
  const dono = typeof repo === 'string' ? repo.split('/')[0] : ''
  return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(dono) ? dono : null
}

function idDaObra(repo) {
  return 'g' + crypto.createHash('sha256').update(String(repo).toLowerCase()).digest('hex').slice(0, 32)
}

/** POST ao servidor do Atlas com a credencial da ativação deste computador (cabeçalho, nunca o corpo). Lança se não der. */
function criarChamada({ cofre, hashComputador, api = process.env.ATLAS_API_URL, buscar = globalThis.fetch }) {
  return async (rota, corpo) => {
    const b = enderecoDaApi(api)
    if (!b || typeof buscar !== 'function') throw new Error('servidor-indisponivel')
    let g = null
    try { g = JSON.parse((await cofre.ler(CHAVE_COFRE)) || 'null') } catch { g = null }
    if (!g || typeof g.token !== 'string' || !g.token) throw new Error('servidor-indisponivel')
    const r = await buscar(`${b}${rota}`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20_000),
      headers: { 'Content-Type': 'application/json', 'X-Atlas-Dispositivo': g.token },
      body: JSON.stringify({ email: typeof g.email === 'string' ? g.email : '', computador_hash: await hashComputador(), ...corpo }),
    })
    if (!r.ok) throw new Error(`servidor-${r.status}`)
    return r.json()
  }
}

/**
 * Por que não deu para trazer do GitHub (Igor, 26/12/2026: o GitHub tinha saído do computador e a tela mandava fechar programas).
 * Só o código fixo vai à tela; o erro do git vai ao diário e à Ajuda.
 */
function causaDoGit(erro) {
  const t = String(erro || '')
  if (/could not read (username|password)|authentication failed|terminal prompts disabled|repository .*not found|invalid (username|credentials)|bad credentials|returned error: 40[13]|gh auth login/i.test(t)) return 'trazer-sem-github'
  if (/could not resolve|failed to connect|couldn't connect|connection (timed out|was reset|refused)|network is unreachable|operation timed out|recv failure|unable to access/i.test(t)) return 'trazer-sem-internet'
  if (/index\.lock|\.lock'|unable to (unlink|create|write)|permission denied|being used by another process|device or resource busy/i.test(t)) return 'main-atrasada'
  return 'trazer-falhou'
}
const CAUSAS_TRAZER = ['trazer-sem-github', 'trazer-sem-internet', 'main-atrasada', 'trazer-falhou']

/** deps: { cofre, hashComputador, api, buscar, ligada (a nuvem está ligada nesta licença?), repoDe (pasta -> 'dono/repo'|null), agora,
 *  estado (estado-obra.cjs: trazer/guardar/puxar), dirDe (pasta -> pasta completa da obra) } */
function criarVez({ cofre, hashComputador, api = process.env.ATLAS_API_URL, buscar = globalThis.fetch, ligada = () => false, repoDe = () => null, agora = () => new Date(), estado = null, dirDe = (p) => p }) {
  const guardada = new Map() // pasta -> { pega, com, devolver, em }
  // Uma linha termina e outra começa em seguida (FIO, 27/12/2026): quem pede depois espera o "soltar" em andamento, e o soltar que
  // já tem alguém pedindo atrás dele guarda o estado, mas não entrega a vez (chegaria atrasado e derrubaria a linha nova).
  const pedidos = new Map() // pasta -> quantas vezes pediram a vez
  const soltando = new Map() // pasta -> promessa do soltar em andamento
  const ativa = (pasta) => { try { return ligada() === true && !!obraDe(pasta) } catch { return false } }
  const obraDe = (pasta) => { try { const r = repoDe(pasta); return r ? idDaObra(r) : null } catch { return null } }

  const postar = criarChamada({ cofre, hashComputador, api, buscar })
  const chamar = (rota, pasta, lugar = 'computador') => postar(`/nuvem/vez/${rota}`, { obra_id: obraDe(pasta), lugar })

  return {
    podeLigar(pasta) {
      if (!ativa(pasta)) return true
      const v = guardada.get(pasta)
      return !!(v && v.pega && agora().getTime() - v.em < VALE_MS)
    },
    estado(pasta) { return guardada.get(pasta) || null },
    async pedir(pasta) {
      if (!ativa(pasta)) return { pega: true, com: 'computador', devolver: false }
      pedidos.set(pasta, (pedidos.get(pasta) || 0) + 1)
      if (soltando.has(pasta)) { try { await soltando.get(pasta) } catch { /* o soltar já trata os erros dele */ } }
      let r
      try {
        const x = await chamar('pegar', pasta)
        r = { pega: x.pega === true, com: x.com === 'nuvem' ? 'nuvem' : 'computador', devolver: x.devolver === true }
      } catch {
        r = { pega: true, com: 'computador', devolver: false, semServidor: true }
      }
      // Pegou a vez: antes de liberar a linha, traz do GitHub o que a nuvem pode ter feito (estado da obra e a main).
      // Falhou ao trazer: ainda não libera (a linha trabalharia num ponto velho); tenta de novo no minuto seguinte.
      if (r.pega && !r.semServidor && estado) {
        try {
          await estado.trazer(dirDe(pasta), 'computador')
          const p = await estado.puxar(dirDe(pasta))
          // TALKIN (15/12/2026): a main daqui ficou para trás da do GitHub e não deu para trazer. Ligar agora faria a linha refazer
          // o que a nuvem já fez (e criar uma segunda versão por cima). Não libera; tenta de novo no minuto seguinte.
          if (p && p.atrasada === true) r = { pega: false, com: 'computador', devolver: false, trazendo: true, motivo: 'main-atrasada', causa: 'main-atrasada' }
        } catch (e) {
          // Igor (25/12/2026): não é "main atrasada"; é o git que falhou ao buscar. Guarda o erro (curto) para a tela e a Ajuda.
          // O texto do git vem em `detalhe`; a mensagem é só o código ("estado-git"), que não diz nada.
          const erro = String((e && (e.detalhe || e.message)) || e || '').replace(/\s+/g, ' ').slice(0, 300)
          r = { pega: false, com: 'computador', devolver: false, trazendo: true, motivo: 'trazer-falhou', causa: causaDoGit(erro), erro }
        }
      }
      guardada.set(pasta, { ...r, em: agora().getTime() })
      return r
    },
    /** Luiz, 18/12/2026 19h15: quem está com a obra AGORA, sem pegar nem pedir de volta. null: sem nuvem ou sem servidor. */
    async ver(pasta) {
      if (!ativa(pasta)) return null
      try {
        const x = await chamar('ver', pasta)
        const com = x && (x.com === 'nuvem' || x.com === 'computador') ? x.com : null
        return { com, devolvendo: !!(x && x.devolvendo === true) }
      } catch { return null }
    },
    /** Luiz, 18/12/2026: o que a última conversa disse (null sem conversa). A construção usa para avisar main-atrasada. */
    situacao(pasta) { const g = guardada.get(pasta); return g ? { ...g } : null },
    async bater(pastas, parar) {
      for (const pasta of pastas) {
        if (!ativa(pasta)) continue
        let x
        try { x = await chamar('bater', pasta) } catch { continue } // sem servidor: segue; a nuvem não pega sem ele
        if (x && x.com_a_obra === true) guardada.set(pasta, { pega: true, com: 'computador', devolver: false, em: agora().getTime() })
        else if (x && x.com_a_obra === false) {
          // Ninguém com a obra, e a última confirmação é de agora há pouco (a nuvem não teve tempo de andar): pega de volta.
          const g = guardada.get(pasta)
          if (g && g.pega && agora().getTime() - g.em < VALE_MS) {
            try {
              const p = await chamar('pegar', pasta)
              if (p && p.pega === true) { guardada.set(pasta, { pega: true, com: 'computador', devolver: false, em: agora().getTime() }); continue }
            } catch { continue } // sem servidor: segue; confere na próxima batida
          }
          guardada.set(pasta, { pega: false, com: 'nuvem', devolver: false, em: agora().getTime() })
          try { parar(pasta) } catch { /* segue para as outras */ }
        }
      }
    },
    async soltar(pasta) {
      const tinha = guardada.get(pasta)
      guardada.delete(pasta)
      if (!ativa(pasta) || !tinha) return
      const vez = pedidos.get(pasta)
      const indo = (async () => {
        // Entrega guardando antes: a nuvem, se pegar depois, continua do ponto exato.
        if (estado && tinha.pega) { try { await estado.guardar(dirDe(pasta), 'computador') } catch { /* a nuvem traz o último guardado */ } }
        if (pedidos.get(pasta) !== vez) return // já pediram de novo: a obra continua aqui
        try { await chamar('soltar', pasta) } catch { /* a vez vence sozinha em 3 minutos */ }
      })()
      soltando.set(pasta, indo)
      try { await indo } finally { if (soltando.get(pasta) === indo) soltando.delete(pasta) }
    },
    /** Guardar fora da linha (fechar o Atlas, o computador indo dormir, um pedido de mudança novo). Nunca enquanto a nuvem
     *  está com a obra: aí quem guarda é ela, e o computador sobrescreveria o trabalho dela. */
    async guardar(pastas) {
      if (!estado) return
      for (const pasta of pastas) {
        if (!ativa(pasta)) continue
        let com
        try { com = (await chamar('ver', pasta)).com } catch { continue } // sem servidor: não dá para saber; não arrisca
        if (com === 'nuvem') continue
        try { await estado.guardar(dirDe(pasta), 'computador') } catch { /* tenta na próxima */ }
      }
    },
  }
}

module.exports = { contaDoRepo, causaDoGit, CAUSAS_TRAZER, criarChamada, criarVez, idDaObra, repoDoRemoto, repoDaPasta, VALE_MS }
