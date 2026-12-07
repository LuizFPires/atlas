// Revisão geral da obra, no app (Luiz, 07/12/2026: protótipo aprovado com a revisão permanente, "pronto para todos").
//
// O QUE FAZ
//  - estado(pasta): nunca | revisando (passos e % das tarefas do milestone "Revisão geral pNNN" no PLAN) | pronta | em-dia,
//    com o último resultado (gravado pela linha com o hook do kit em .atlas/revisao-geral/resultado.json), quantas mudanças
//    houve depois, o conserto em andamento e se cabe o convite (obra de antes das melhorias, nunca revisada, não dispensada).
//  - iniciar(pasta): vira um pedido de revisão (milestone que só confere; posobra com plano.revisao). Em dia ou já rodando: recusa.
//  - consertar(pasta, ids | 'todos'): os achados escolhidos viram um pedido normal (conserto ou mudança), com o texto como dado.
//  - dispensar(pasta): "Agora não" no convite.
// REGRAS FIXAS (código, não IA): "em dia" = mesmo commit da última revisão; convite = sem a fundação nova (versão < 2); o
// resultado gravado é relido com a mesma régua (classe, id, tamanhos), porque o arquivo mora na obra e pode ter sido mexido.
'use strict'
const { execFile } = require('node:child_process')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaDaObra, pastaAtlas, gravarAtomico, lerTexto, lerJson } = require('./obra-fs.cjs')
const fs = require('node:fs')

const CLASSES = ['consertar', 'melhorar']
const QUEM = ['seguranca', 'qa', 'desempenho', 'fiscal']
const ID = /^r\d{1,2}$/
const COMMIT = /^[0-9a-f]{40}$/
const linha = (t, max) => String(t ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim()
const TEXTO_PEDIDO = 'Revisão geral do sistema inteiro'

function contarPeloGit(dir, commit) {
  return new Promise((ok) => {
    execFile('git', ['rev-list', '--count', `${commit}..HEAD`], { cwd: dir, timeout: 20000 }, (e, out) => {
      const n = Number(String(out || '').trim())
      ok(e || !Number.isInteger(n) ? null : n)
    })
  })
}

/** Lê o resultado gravado e aplica de novo a régua. null se não há ou não presta. */
function lerResultado(arquivo) {
  const j = lerJson(arquivo)
  if (!j || j.versao !== 1 || !Array.isArray(j.achados)) return null
  const em = typeof j.em === 'string' && !Number.isNaN(Date.parse(j.em)) ? new Date(j.em).toISOString() : null
  if (!em) return null
  const achados = j.achados.filter((a) => a && ID.test(String(a.id)) && CLASSES.includes(a.classe) && QUEM.includes(a.quem) && linha(a.titulo, 90))
    .slice(0, 12).map((a) => ({ id: String(a.id), classe: a.classe, quem: a.quem, titulo: linha(a.titulo, 90), explica: linha(a.explica, 240), ...(linha(a.onde, 160) ? { onde: linha(a.onde, 160) } : {}) }))
  const ordem = [...achados.filter((a) => a.classe === 'consertar'), ...achados.filter((a) => a.classe === 'melhorar')]
  const certo = (Array.isArray(j.certo) ? j.certo : []).map((c) => linha(c, 60)).filter(Boolean).slice(0, 12)
  return { em, commit: COMMIT.test(String(j.commit)) ? j.commit : null, achados: ordem, certo }
}

/** O milestone da revisão em aberto no PLAN (o último "Revisão geral pNNN" com tarefa por marcar). */
function revisaoAberta(plan) {
  if (!plan) return null
  const blocos = plan.split(/^(?=## )/m).filter((b) => /^##\s+(?:Milestone\s+|M)\d+\s*[—–:-]\s*Revisão geral p\d{3}\b/i.test(b))
  const b = blocos[blocos.length - 1]
  if (!b) return null
  const tarefas = b.split(/\r?\n/).map((l) => /^- \[( |x|X)\] (.*)$/.exec(l)).filter(Boolean)
  if (!tarefas.length || tarefas.every((t) => t[1] !== ' ')) return null
  const passos = tarefas.map((t) => ({ nome: t[2].split(':')[0].replace(/\s*\(fiscal\)\s*$/i, '').trim(), feito: t[1] !== ' ' }))
  return { passos, pct: Math.round((100 * passos.filter((p) => p.feito).length) / passos.length) }
}

function criarRevisaoGeral({ raiz, posobra, contarMudancas = null, agora = () => new Date() }) {
  const dirDe = (pasta) => pastaDaObra(raiz, String(pasta))
  const arq = (pasta, nome) => caminhoSeguro(raiz, String(pasta), '.atlas', 'revisao-geral', nome)
  const garantirDir = (pasta) => {
    pastaAtlas(raiz, String(pasta))
    const d = caminhoSeguro(raiz, String(pasta), '.atlas', 'revisao-geral')
    try { fs.mkdirSync(d) } catch (e) { if (e.code !== 'EEXIST') throw e }
  }
  const contar = contarMudancas || ((pasta, commit) => contarPeloGit(dirDe(pasta), commit))

  async function estado(pasta) {
    pasta = String(pasta)
    dirDe(pasta)
    const noPlan = revisaoAberta(lerTexto(caminhoSeguro(raiz, pasta, 'PLAN.md')))
    // Pedida com a obra trabalhando, a revisão espera na fila do pós-obra até a linha parar: já conta como "revisando".
    const fila = lerJson(caminhoSeguro(raiz, pasta, 'posobra', 'fila.json'))
    const naFila = !noPlan && Array.isArray(fila) && fila.some((x) => x && x.revisao === true)
    const aberta = noPlan || (naFila ? { passos: ['Segurança', 'Qualidade', 'Desempenho', 'Telas', 'Guardar o resultado'].map((nome) => ({ nome, feito: false })), pct: 0 } : null)
    const ultima = lerResultado(arq(pasta, 'resultado.json'))
    const mudancasDesde = ultima && ultima.commit ? await contar(pasta, ultima.commit) : null
    const c = lerJson(arq(pasta, 'conserto.json'))
    const conserto = c && /^p\d{3,4}$/.test(String(c.pedido)) ? { pedido: String(c.pedido), em: String(c.em || '') } : null
    const fund = lerJson(caminhoSeguro(raiz, pasta, '.atlas', 'fundacao.json'))
    const antiga = !fund || !(Number(fund.versao) >= 2)
    const dispensado = !!lerJson(arq(pasta, 'dispensado.json'))
    const situacao = aberta ? 'revisando' : !ultima ? 'nunca' : mudancasDesde === 0 ? 'em-dia' : 'pronta'
    return {
      situacao,
      ...(aberta ? { passos: aberta.passos, pct: aberta.pct } : {}),
      ...(naFila ? { naFila: true } : {}),
      ...(ultima ? { ultima } : {}),
      mudancasDesde,
      ...(conserto ? { conserto } : {}),
      convite: situacao === 'nunca' && antiga && !dispensado,
    }
  }

  return {
    estado,

    async iniciar(pasta) {
      pasta = String(pasta)
      const e = await estado(pasta)
      if (e.situacao === 'revisando') throw new Error('revisao-em-andamento')
      if (e.situacao === 'em-dia') throw new Error('revisao-em-dia')
      return posobra.executar(pasta, { tipo: 'mudar', texto: TEXTO_PEDIDO, prints: [] }, {
        entendi: 'Você quer que os especialistas do Atlas confiram o sistema inteiro. Eles só olham e testam; nada muda sem você aprovar. Vou:',
        passos: ['Conferir a segurança', 'Conferir a qualidade e as regras do negócio', 'Conferir o desempenho', 'Percorrer as telas principais no computador e no celular'],
        minutos: 30, revisao: true,
      })
    },

    async consertar(pasta, ids) {
      pasta = String(pasta)
      const e = await estado(pasta)
      if (!e.ultima) throw new Error('revisao-sem-resultado')
      const escolhidos = ids === 'todos' ? e.ultima.achados : (Array.isArray(ids) ? ids : []).map(String).map((id) => e.ultima.achados.find((a) => a.id === id))
      if (!escolhidos.length || escolhidos.some((a) => !a)) throw new Error('revisao-sem-achado')
      const texto = ['Consertar o que a revisão geral achou:', ...escolhidos.map((a, i) => `${i + 1}) ${a.titulo}. ${a.explica}${a.onde ? ` (onde: ${a.onde})` : ''}`)].join('\n')
      const tipo = escolhidos.some((a) => a.classe === 'consertar') ? 'quebrou' : 'mudar'
      const r = await posobra.executar(pasta, { tipo, texto, prints: [] }, {
        entendi: 'Você quer consertar o que a revisão geral achou. Vou:', passos: escolhidos.slice(0, 8).map((a) => a.titulo), minutos: Math.min(120, 15 + 10 * escolhidos.length),
      })
      if (r && /^p\d{3,4}$/.test(String(r.id))) {
        garantirDir(pasta)
        gravarAtomico(arq(pasta, 'conserto.json'), JSON.stringify({ pedido: r.id, ids: escolhidos.map((a) => a.id), em: agora().toISOString() }) + '\n')
      }
      return r
    },

    async dispensar(pasta) {
      pasta = String(pasta)
      dirDe(pasta)
      garantirDir(pasta)
      gravarAtomico(arq(pasta, 'dispensado.json'), JSON.stringify({ em: agora().toISOString() }) + '\n')
      return true
    },
  }
}

module.exports = { criarRevisaoGeral, lerResultado, revisaoAberta, TEXTO_PEDIDO }
