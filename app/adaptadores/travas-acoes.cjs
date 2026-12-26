// Ações das fichas de trava (prototipo/caminho-novo/T1Travas, aprovada pelo Luiz em 24/11/2026).
//  - SITE_DA_TRAVA: o site oficial de cada trava (fixo aqui; a tela só diz o tipo). Abre ao lado, no navegador do Atlas.
//  - deixarPublico(pasta): só com a trava "minutos do GitHub" aberta e depois da confirmação na tela. Projeto público não gasta
//    minutos. Grava <obra>\.atlas\visibilidade.json ({ publico: true, desde }) para lembrar de voltar.
//    A data em que os minutos voltam vai junto (ate): é até quando o dono aceitou.
//  - revisar(pastas): ao abrir o Atlas e de hora em hora. Chegou a data (ou, sem data, a trava do GitHub fechou): volta para PRIVADO
//    sozinha. Antes da data não volta, mesmo com a ocorrência resolvida: público, o GitHub confere de graça, e voltar traria a trava de novo;
//    se falhar, tenta na próxima revisão (nunca esquece, porque o arquivo só some depois de voltar).
'use strict'
const fs = require('node:fs')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaDaObra, pastaAtlas, gravarAtomico, lerJson } = require('./obra-fs.cjs')
const { tipoDaTrava, publicoAte } = require('./travas.cjs')

const SITE_DA_TRAVA = {
  'supabase-dormindo': 'https://supabase.com/dashboard/projects',
  'github-minutos': 'https://github.com/settings/billing/spending_limit',
  'vercel-limite': 'https://vercel.com/account/plans',
}

/** deps: { raiz, rodarGh(args, cwd) → {codigo}, agora? } */
function criarTravasAcoes({ raiz, rodarGh, agora = () => new Date() }) {
  const arquivo = (pasta) => caminhoSeguro(raiz, pasta, '.atlas', 'visibilidade.json')
  const livroDe = (pasta) => lerJson(caminhoSeguro(raiz, pasta, 'docs', 'ocorrencias.json'))
  const minutosAbertos = (pasta) => {
    const l = livroDe(pasta)
    return !!(l && Array.isArray(l.ocorrencias) && l.ocorrencias.some((o) => tipoDaTrava(o) === 'github-minutos'))
  }
  const self = {
    publico: (pasta) => { const v = lerJson(arquivo(pasta)); return !!(v && v.publico === true) },

    async deixarPublico(pasta) {
      const cwd = pastaDaObra(raiz, pasta)
      if (!minutosAbertos(pasta)) throw new Error('sem-trava')
      const r = await rodarGh(['repo', 'edit', '--visibility', 'public', '--accept-visibility-change-consequences'], cwd)
      if (r.codigo !== 0) throw new Error('gh-falhou')
      pastaAtlas(raiz, pasta)
      gravarAtomico(arquivo(pasta), JSON.stringify({ versao: 1, publico: true, desde: agora().toISOString(), ate: publicoAte(null, livroDe(pasta)) }) + '\n')
      return { ok: true }
    },

    async revisar(pastas) {
      for (const pasta of pastas) {
        try {
          if (!self.publico(pasta)) continue
          const ate = publicoAte(lerJson(arquivo(pasta)), livroDe(pasta))
          if (ate ? agora() < new Date(ate) : minutosAbertos(pasta)) continue
          const r = await rodarGh(['repo', 'edit', '--visibility', 'private', '--accept-visibility-change-consequences'], pastaDaObra(raiz, pasta))
          if (r.codigo === 0) fs.unlinkSync(arquivo(pasta))
        } catch { /* tenta na próxima revisão */ }
      }
    },
  }
  return self
}

module.exports = { criarTravasAcoes, SITE_DA_TRAVA }
