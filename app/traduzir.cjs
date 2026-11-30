// M31: o processo principal também fala inglês com quem comprou em inglês. As telas traduzem sozinhas (src/i18n/traduzir-dom.ts);
// aqui ficam os textos que não passam por tela nenhuma: o aviso do Windows/Mac e o aviso no celular. Mesmo dicionário das telas
// (src/i18n/en/app.json, que vai junto no instalador) e a mesma regra: frase exata ou frase com pedaços variáveis ({0}).
'use strict'

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Devolve uma função que troca o texto pelo inglês do dicionário (ou devolve o mesmo texto, se não houver). */
function criarTradutor(dic) {
  const exatos = new Map()
  const padroes = []
  for (const [pt, en] of Object.entries(dic)) {
    const chave = pt.replace(/\s+/g, ' ').trim()
    if (!/\{\d\}/.test(chave)) { exatos.set(chave, en); continue }
    const ordem = []
    const fonte = chave.split(/(\{\d\})/).map((p) => { const m = /^\{(\d)\}$/.exec(p); if (!m) return escapar(p); ordem.push(Number(m[1])); return '(.+?)' }).join('')
    padroes.push({ re: new RegExp(`^${fonte}$`, 's'), ordem, en })
  }
  padroes.sort((a, b) => b.re.source.length - a.re.source.length)
  return (texto) => {
    const s = String(texto ?? '')
    const nucleo = s.replace(/\s+/g, ' ').trim()
    if (exatos.has(nucleo)) return exatos.get(nucleo)
    for (const p of padroes) {
      const m = p.re.exec(nucleo)
      if (!m) continue
      const vals = []
      p.ordem.forEach((i, k) => { vals[i] = m[k + 1] })
      return p.en.replace(/\{(\d)\}/g, (_, i) => vals[Number(i)] ?? '')
    }
    return s
  }
}

let tradutorEn = null
function tradutor() {
  if (tradutorEn) return tradutorEn
  let dic = {}
  try { dic = require('../src/i18n/en/app.json') } catch { /* sem dicionário: fica em português */ }
  tradutorEn = criarTradutor(dic)
  return tradutorEn
}

/** Em inglês, troca pelo dicionário; em português, devolve como está. */
const traduzirSe = (idioma, texto) => (idioma === 'en' ? tradutor()(texto) : String(texto ?? ''))

module.exports = { criarTradutor, traduzirSe }
