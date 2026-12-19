'use strict'
// Saúde das obras e onde o cliente trava (Luiz, 18/12/2026; canvas AdminSaude e AdminFunil aprovados; "SIM" 19/12 05h54).
// O retrato de cada obra para o admin, por REGRA FIXA e só com o que a pasta já mostra:
//  - etapas: até onde a obra chegou e quando (a hora em que o arquivo de cada etapa nasceu);
//  - alertas: o que travou em silêncio (nuvem que não ligou, conta caída, obra esperando o dono), com "desde" guardado fora da
//    obra (sobrevive a fechar o Atlas).
// Nada de texto do cliente, código ou segredo sai daqui.
const fs = require('node:fs')
const path = require('node:path')
const { caminhoSeguro } = require('../seguro.cjs')

const nasceu = (st) => (st.birthtimeMs && st.birthtimeMs > 0 ? st.birthtimeMs : st.mtimeMs)

function criarRetratos({ raiz, arquivoVistos, agora = () => new Date() }) {
  const stat = (...p) => { try { const s = fs.lstatSync(caminhoSeguro(raiz, ...p)); return s.isSymbolicLink() ? null : s } catch { return null } }
  const nomes = (...p) => { try { return fs.readdirSync(caminhoSeguro(raiz, ...p)) } catch { return [] } }
  const maisCedo = (pasta, sub, filtro) => {
    let t = null
    for (const n of nomes(pasta, ...sub).filter(filtro)) { const s = stat(pasta, ...sub, n); if (s) t = t === null ? nasceu(s) : Math.min(t, nasceu(s)) }
    return t
  }
  const iso = (t) => (t === null || t === undefined ? null : new Date(t).toISOString())

  const lerVistos = () => { try { const j = JSON.parse(fs.readFileSync(arquivoVistos, 'utf8')); return j && typeof j === 'object' ? j : {} } catch { return {} } }
  const gravarVistos = (v) => { try { fs.mkdirSync(path.dirname(arquivoVistos), { recursive: true }); const tmp = `${arquivoVistos}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(v)); fs.renameSync(tmp, arquivoVistos) } catch { /* só perde o "desde" */ } }

  return {
    /** Até onde a obra chegou e quando. Ordem: ideia, estilo, nome, telas, comecar (contas ligadas e PLAN.md), construcao, noar. */
    etapas(pasta) {
      pasta = String(pasta)
      const e = {}
      const dir = stat(pasta)
      if (!dir || !dir.isDirectory()) return e
      e.ideia = iso(nasceu(dir))
      const estilo = maisCedo(pasta, [], (n) => /^design-system(-\d+)?\.md$/i.test(n))
      if (estilo !== null) e.estilo = iso(estilo)
      const nome = maisCedo(pasta, ['marca'], (n) => /^marca(-\d+)?\.md$/i.test(n))
      if (nome !== null) e.nome = iso(nome)
      const telas = [maisCedo(pasta, ['prototipo', 'versoes'], () => true), maisCedo(pasta, ['prototipo', 'telas'], (n) => /\.html?$/i.test(n))].filter((x) => x !== null)
      if (telas.length) e.telas = iso(Math.min(...telas))
      const plano = stat(pasta, 'PLAN.md')
      if (plano) e.comecar = iso(nasceu(plano))
      const obra = [stat(pasta, '.atlas', 'fundacao.json'), stat(pasta, '.atlas', 'roteiro.json')].filter(Boolean).map(nasceu)
      if (obra.length) e.construcao = iso(Math.min(...obra))
      try {
        const reg = JSON.parse(fs.readFileSync(caminhoSeguro(raiz, pasta, '.atlas', 'no-ar.json'), 'utf8'))
        if (reg && !reg.quebrado && typeof reg.endereco === 'string' && reg.endereco) {
          const q = typeof reg.quando === 'string' && !Number.isNaN(Date.parse(reg.quando)) ? Date.parse(reg.quando) : nasceu(stat(pasta, '.atlas', 'no-ar.json'))
          e.noar = iso(q)
        }
      } catch { /* ainda não foi ao ar */ }
      return e
    },

    /**
     * O que travou em silêncio. `s`: { nuvem (situacaoDaLigacao), erroNuvem, noar ({ fase, motivo }), esperandoDesde (iso) }.
     * "desde": a primeira vez que este computador viu o alerta (guardado em arquivoVistos); some quando o problema some.
     */
    alertas(pasta, s = {}) {
      pasta = String(pasta)
      const achados = []
      if (['ligando', 'sem-app', 'sem-claude', 'sem-github'].includes(s.nuvem)) achados.push({ tipo: 'nuvem-nao-ligou', ...(s.nuvem !== 'ligando' ? { detalhe: s.nuvem } : {}) })
      if (s.nuvem === 'falhou') achados.push({ tipo: 'nuvem-falhou', ...(typeof s.erroNuvem === 'string' && /^[a-z0-9-]{1,40}$/.test(s.erroNuvem) ? { detalhe: s.erroNuvem } : {}) })
      if (s.noar && s.noar.fase === 'erro' && /conta|chave|token|login|autoriz|sem-acesso|nao-ligad/i.test(String(s.noar.motivo || ''))) achados.push({ tipo: 'conta-caida' })
      const vistos = lerVistos()
      const daObra = vistos[pasta] && typeof vistos[pasta] === 'object' ? vistos[pasta] : {}
      const novo = {}
      const saida = achados.map((a) => {
        const desde = typeof daObra[a.tipo] === 'string' && !Number.isNaN(Date.parse(daObra[a.tipo])) ? daObra[a.tipo] : agora().toISOString()
        novo[a.tipo] = desde
        return { tipo: a.tipo, desde, ...(a.detalhe ? { detalhe: a.detalhe } : {}) }
      })
      if (typeof s.esperandoDesde === 'string' && !Number.isNaN(Date.parse(s.esperandoDesde))) saida.push({ tipo: 'esperando-dono', desde: new Date(s.esperandoDesde).toISOString() })
      if (JSON.stringify(novo) !== JSON.stringify(daObra)) { if (Object.keys(novo).length) vistos[pasta] = novo; else delete vistos[pasta]; gravarVistos(vistos) }
      return saida
    },
  }
}

module.exports = { criarRetratos }
