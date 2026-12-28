// Adaptador real do PonteRetomar (src/app/ponte-retomar.ts) — processo principal do Electron (só Windows).
//
// O QUE FAZ
//  obraEmAndamento(): varre C:\Users\<você>\Atlas\Obras (só subpastas reais, sem link), lê o PLAN.md de cada uma e devolve a MAIS
//    RECENTE que ainda não chegou a 100% (a mesma regra de estaEmAndamento do front), com nome, % ponderado, etapa em que ficou
//    e quando parou (data de <obra>\.atlas\linha.json, ou do PLAN.md). Nada em andamento => null (o app abre em Minhas obras).
//    Obra com a linha rodando agora NÃO é "parada": não entra.
//  continuar({pasta}): religa a linha do ponto em que parou — igual a religarLinha do front: se a parada era a cota e o Claude já
//    voltou a responder, retoma por PonteCota.retomar (quando houver adaptador de cota); depois PontePainel.continuar (tira a
//    pausa, reafirma o recomendado.json do modo da obra e liga a skill /construir). Ocorrência que exige o cliente não é contornada.
//
// COMO TESTAR (Windows): começar uma obra, fechar o Atlas (ou reiniciar o computador) com ela a meio caminho e abrir o Atlas:
// a primeira tela deve ser a de Retomar com o nome, o % e a etapa; "Continuar obra" religa (o claude volta ao Gerenciador de Tarefas).
// Sem Claude: `node --test app/adaptadores/*.teste.cjs`.
'use strict'
const fs = require('node:fs')
const { caminhoSeguro } = require('../seguro.cjs')
const { NOME_PASTA, lerTexto, lerJson } = require('./obra-fs.cjs')
const { comoDado } = require('./plan-md.cjs')
const { lerPlanoDoTexto } = require('./painel.cjs')
const { CAUSAS_TRAZER } = require('./vez.cjs')
const { religaAoAbrir } = require('./vigia.cjs')

/** Nome da obra = o que vem depois de "# PLAN — " (DADO: normalizado para uma linha). */
function nomeDoPlan(texto, pasta) {
  const m = /^#\s+PLAN\s+[—–-]\s+(.+?)\s*$/m.exec(texto)
  return (m && comoDado(m[1], 160).join(' ').slice(0, 80)) || pasta
}

const mtime = (caminho) => { try { return fs.statSync(caminho).mtimeMs } catch { return 0 } }

/** `deps`: { raiz, painel (real), cota? (PonteCota), construcao (para saber se a linha roda agora) } */
function criarRetomar({ raiz, painel, cota, construcao, fila = null, planoDaNuvem = null, naNuvemAgora = null, contaGithub = null }) {
  return {
    /** Todas as obras paradas (M37: "Continuar todas" no F12), a mais recente primeiro. */
    async paradas() {
      let nomes
      try { nomes = fs.readdirSync(raiz, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.isSymbolicLink() && NOME_PASTA.test(d.name)).map((d) => d.name) } catch { return [] }
      const achadas = []
      for (const pasta of nomes) {
        try {
          if (construcao.linha.rodando(pasta)) continue
          if (fila && fila.naFila(pasta)) continue // M51: espera a vez; quem começa é o vigia, quando a da frente ficar pronta
          const texto = lerTexto(caminhoSeguro(raiz, pasta, 'PLAN.md'))
          if (texto === null) continue
          const p = lerPlanoDoTexto(texto)
          if (!p.milestones.length || !(p.pct < 100)) continue
          const quando = Math.max(mtime(caminhoSeguro(raiz, pasta, '.atlas', 'linha.json')), mtime(caminhoSeguro(raiz, pasta, 'PLAN.md')))
          const prox = p.milestones.find((m) => m.n === p.proximo)
          // ZOE CLINIC (18/12/2026): com a nuvem do GitHub ligada, ela pode ter andado com o computador desligado. O PLAN da main
          // do GitHub (já buscada pelo vigia) diz até onde: a tela mostra isso em vez do 0% daqui. Sem nada a mais: nada muda.
          let nuvem
          if (typeof planoDaNuvem === 'function' && fs.existsSync(caminhoSeguro(raiz, pasta, '.atlas', 'nuvem.json'))) {
            try {
              const t = await planoDaNuvem(pasta)
              const pn = typeof t === 'string' && t.length < 2_000_000 ? lerPlanoDoTexto(t) : null
              if (pn && pn.pct > p.pct) {
                const feito = [...pn.milestones].reverse().find((m) => m.status === 'concluido')
                nuvem = { pct: Math.round(pn.pct), etapa: feito ? { n: feito.n, nome: comoDado(feito.titulo, 80).join(' ').slice(0, 60) || 'Etapa' } : null }
              }
            } catch { /* sem a main do GitHub: mostra o daqui */ }
          }
          // Luiz, 18/12/2026 19h15 (opção A): a nuvem está trabalhando nela AGORA? A tela oferece deixar lá (sem esperar).
          let agoraNaNuvem = false
          if (typeof naNuvemAgora === 'function' && fs.existsSync(caminhoSeguro(raiz, pasta, '.atlas', 'nuvem.json'))) {
            try { agoraNaNuvem = (await naNuvemAgora(pasta)) === true } catch { /* sem servidor: o caminho de antes */ }
          }
          // Luiz (26/12/2026, Igor em ciclo): a última tentativa não conseguiu trazer o que a nuvem fez. A tela já abre dizendo o que
          // fazer, em vez do "Continuar obra" que vai falhar de novo.
          let impedida = null
          if (fs.existsSync(caminhoSeguro(raiz, pasta, '.atlas', 'esperando-vez.json'))) {
            const v = lerJson(caminhoSeguro(raiz, pasta, '.atlas', 'vigia.json'))
            if (v && CAUSAS_TRAZER.includes(v.codigo)) impedida = v.codigo
          }
          let conta = null
          if (typeof contaGithub === 'function') { try { conta = contaGithub(pasta) || null } catch { conta = null } }
          achadas.push({
            quando,
            obra: {
              nome: nomeDoPlan(texto, pasta), pasta, pct: Math.round(p.pct),
              etapa: prox ? { n: prox.n, nome: comoDado(prox.titulo, 80).join(' ').slice(0, 60) || 'Etapa' } : null,
              paradaEm: quando ? new Date(quando).toISOString() : null,
              ...(nuvem ? { nuvem } : {}),
              ...(impedida ? { impedida } : {}),
              // FIO (28/12/2026): trabalhava quando o Atlas fechou: o vigia religa sozinho em até 1 minuto, e a tela diz isso.
              ...(!impedida && !agoraNaNuvem && religaAoAbrir(caminhoSeguro(raiz, pasta), false, Date.now()) ? { religaSozinha: true } : {}),
              ...(conta ? { contaGithub: conta } : {}),
              ...(agoraNaNuvem ? { naNuvemAgora: true } : {}),
            },
          })
        } catch { /* pasta estranha: ignora */ }
      }
      return achadas.sort((x, y) => y.quando - x.quando).slice(0, 50).map((a) => a.obra)
    },

    async obraEmAndamento() {
      const l = await this.paradas()
      return l[0] || null
    },

    async continuar(obra) {
      const pasta = obra && obra.pasta
      const estado = await painel.ler(pasta) // valida a pasta (caminhoSeguro) e lê a parada
      if (estado.parada === 'cota' && cota) {
        const c = await cota.ler(pasta)
        if (c.esgotada && c.renovada) await cota.retomar(pasta)
      }
      await painel.continuar(pasta)
    },
  }
}

module.exports = { criarRetomar, nomeDoPlan }
