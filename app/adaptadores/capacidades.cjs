// O que o sistema do cliente vai ter (quadros Cap*, aprovados pelo Luiz em 29/11/2026): entrada das pessoas, avisos no celular,
// pagamento online e privacidade (LGPD). As instruções de cada uma moram nas skills do kit (.claude/skills/<id>); aqui fica só:
//  - detectar: o que as telas e as regras aprovadas pedem (palavras do protótipo; a pessoa confere e muda na tela Aprovar);
//  - marcarEtapas: a etapa que é SÓ de avisos ou SÓ de pagamento leva a marca (se o dono tirar a capacidade, a etapa sai);
//  - a linha do PLAN e o registro .atlas/capacidades.json (a aba "Usar o sistema" mostra o que o sistema tem).
// A ordem e as dependências são as mesmas de src/kit/capacidades.ts (privacidade sempre junto; pagamento exige entrada).
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaAtlas, gravarAtomico, lerJson } = require('./obra-fs.cjs')

const CAPS = [
  { id: 'login-usuarios', nome: 'Entrada das pessoas', exige: ['lgpd-basico'] },
  { id: 'notificacoes', nome: 'Avisos no celular', exige: ['lgpd-basico'] },
  { id: 'pagamento-cliente', nome: 'Pagamento online', exige: ['login-usuarios', 'lgpd-basico'] },
  { id: 'lgpd-basico', nome: 'Privacidade (LGPD)', exige: [] },
]
const IDS = CAPS.map((c) => c.id)
const RE = {
  'login-usuarios': /\b(login|entrar com|fazer entrada|senha|cadastr\w*|minha conta|criar conta)\b/i,
  notificacoes: /\b(lembrete\w*|notifica\w*|aviso no celular|avisos? (?:aos?|para os?) clientes?|push)\b/i,
  'pagamento-cliente': /\b(pagamento\w*|pagar|pix|cart[aã]o de cr[eé]dito|cobran\w*|checkout|sinal)\b/i,
}

/** Pedido + o que ele exige, na ordem do quadro. A privacidade vem sempre (o sistema guarda dados de pessoas). */
function comDependencias(pedidas) {
  const ok = new Set(['lgpd-basico'])
  const visitar = (id) => { const c = CAPS.find((x) => x.id === id); if (!c || ok.has(id) && id !== 'lgpd-basico') return; ok.add(id); c.exige.forEach(visitar) }
  for (const id of Array.isArray(pedidas) ? pedidas : []) if (typeof id === 'string') visitar(id)
  return IDS.filter((id) => ok.has(id))
}
const escolhaValida = (lista) => comDependencias(Array.isArray(lista) ? lista.filter((x) => IDS.includes(x)) : [])

const ler = (arq) => { try { return fs.readFileSync(arq, 'utf8').slice(0, 400_000) } catch { return '' } }
/** O que as telas e as regras aprovadas (e as etapas) pedem. */
function detectar(cwd, etapas = []) {
  const texto = [ler(path.join(cwd, 'telas.md')), ler(path.join(cwd, 'regras.md')), ...(Array.isArray(etapas) ? etapas : []).map((e) => `${e && e.nome} ${e && e.desc}`)].join('\n')
  return comDependencias(Object.keys(RE).filter((id) => RE[id].test(texto)))
}

/** Marca a etapa que é só de avisos ou só de pagamento (o nome diz). A de "login" nunca: costuma ser a base da obra. */
function marcarEtapas(etapas) {
  return (etapas || []).map((e) => {
    const nome = String((e && e.nome) || '')
    const cap = RE['pagamento-cliente'].test(nome) ? 'pagamento-cliente' : RE.notificacoes.test(nome) ? 'notificacoes' : null
    return cap ? { ...e, cap } : { ...e }
  })
}

/** Linha fixa no PLAN da obra: o que tem (com a skill que a linha segue) e o que ficou fora (a linha não constrói). */
function linhaDoPlan(tem) {
  const t = escolhaValida(tem)
  const fora = CAPS.filter((c) => !t.includes(c.id)).map((c) => c.nome)
  return `Capacidades (o dono escolheu antes de começar): ${CAPS.filter((c) => t.includes(c.id)).map((c) => `${c.nome} (skill ${c.id})`).join(', ')}.${fora.length ? ` Fora desta obra: ${fora.join(', ')}.` : ''}`
}

function criarCapacidades({ raiz }) {
  const arquivo = (pasta) => caminhoSeguro(raiz, String(pasta), '.atlas', 'capacidades.json')
  return {
    gravar(pasta, tem) { pastaAtlas(raiz, String(pasta)); const t = escolhaValida(tem); gravarAtomico(arquivo(pasta), JSON.stringify({ versao: 1, tem: t }) + '\n'); return { tem: t } },
    ler(pasta) {
      let j = null
      try { j = lerJson(arquivo(pasta)) } catch { j = null }
      return j && Array.isArray(j.tem) ? { tem: escolhaValida(j.tem) } : null
    },
  }
}

module.exports = { CAPS, comDependencias, escolhaValida, detectar, marcarEtapas, linhaDoPlan, criarCapacidades }
