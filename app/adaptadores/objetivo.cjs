// Agente de sucesso, parte 1 (Luiz, 27/12/2026): o objetivo da obra ("quando você vai dizer que funcionou?") e a prova de que ele foi
// cumprido. O FIO chegou a "100%, no ar e funcionando" sem entender uma mensagem: agora só o dono, testando de verdade, diz que funciona.
// Guarda em <obra>\.atlas\objetivo.json = { versao, texto, em, prova: { em, commit } | null, falhou: { em } | null }. O texto é DADO.
'use strict'
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaAtlas, pastaDaObra, gravarAtomico, lerJson } = require('./obra-fs.cjs')

const MAX_TEXTO = 300
const limpo = (t) => String(t ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, MAX_TEXTO)
const data = (v) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null)

/** `deps`: { raiz, agora, diario } */
function criarObjetivo({ raiz, agora = () => new Date(), diario = null }) {
  const arquivo = (pasta) => caminhoSeguro(raiz, pasta, '.atlas', 'objetivo.json')
  const noAr = (pasta) => { const r = lerJson(caminhoSeguro(raiz, pasta, '.atlas', 'no-ar.json')) || {}; return { commit: typeof r.commit === 'string' ? r.commit : null, em: data(r.quando), endereco: typeof r.endereco === 'string' } }
  const ler = (pasta) => {
    pastaDaObra(raiz, pasta)
    const o = lerJson(arquivo(pasta)) || {}
    const prova = o.prova && data(o.prova.em) ? { em: o.prova.em, commit: typeof o.prova.commit === 'string' ? o.prova.commit : null } : null
    const p = noAr(pasta)
    return {
      texto: limpo(o.texto), provadoEm: prova ? prova.em : null,
      // Publicou outra versão depois do teste: continua valendo, mas a tela sugere testar de novo.
      mudouDepois: !!(prova && prova.commit && p.commit && prova.commit !== p.commit),
      falhouEm: o.falhou && data(o.falhou.em) ? o.falhou.em : null, publicadoEm: p.em,
    }
  }
  const gravar = (pasta, dados) => { pastaAtlas(raiz, pasta); gravarAtomico(arquivo(pasta), JSON.stringify({ versao: 1, ...dados }) + '\n') }
  const cru = (pasta) => lerJson(arquivo(pasta)) || {}
  const anotar = (pasta, tipo, texto) => { if (diario) { try { diario.registrar(pastaDaObra(raiz, pasta), { tipo, texto }) } catch { /* o diário é extra */ } } }
  return {
    async ler(pasta) { return ler(String(pasta)) },
    async gravar(pasta, texto) {
      pasta = String(pasta); pastaDaObra(raiz, pasta)
      const t = limpo(texto)
      if (t.length < 3) throw new Error('objetivo-vazio')
      const o = cru(pasta)
      // Mudou o objetivo: a prova antiga era de outra coisa.
      if (limpo(o.texto) !== t) gravar(pasta, { texto: t, em: agora().toISOString(), prova: null, falhou: null })
      return ler(pasta)
    },
    /** O dono testou o sistema no ar: funcionou, ou não. */
    async provar(pasta, funcionou) {
      pasta = String(pasta); pastaDaObra(raiz, pasta)
      const o = cru(pasta)
      if (!limpo(o.texto)) throw new Error('objetivo-vazio')
      const p = noAr(pasta)
      if (!p.endereco) throw new Error('sem-publicacao')
      const em = agora().toISOString()
      gravar(pasta, { texto: limpo(o.texto), em: data(o.em) || em, prova: funcionou === true ? { em, commit: p.commit } : null, falhou: funcionou === true ? null : { em } })
      anotar(pasta, funcionou === true ? 'entrega' : 'defeito', funcionou === true ? 'Você testou e funcionou: o objetivo está cumprido.' : 'Você testou e ainda não funcionou.')
      return ler(pasta)
    },
  }
}
module.exports = { criarObjetivo, MAX_TEXTO }
