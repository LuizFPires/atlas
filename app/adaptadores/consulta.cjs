// Consulta das etapas já feitas (Luiz, 18/12/2026 05h15 e 05h42): quem toca numa etapa anterior na faixa de cima vê o que
// foi decidido (a ideia contada, o visual escolhido, o nome e a logo), sem nada ser refeito. Só lê arquivos da obra.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaDaObra } = require('./obra-fs.cjs')

const MAX_TEXTO = 200_000
const MAX_TELA = 200_000
const MAX_LOGO = 1_000_000
const COR = /#[0-9a-f]{6}\b/i
const TIPOS_LOGO = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }

function arquivo(caminho) {
  try {
    const st = fs.lstatSync(caminho)
    return st.isFile() && !st.isSymbolicLink() ? st : null
  } catch { return null }
}

function lerTexto(caminho, max = MAX_TEXTO) {
  const st = arquivo(caminho)
  if (!st || st.size > max) return null
  return { texto: fs.readFileSync(caminho, 'utf8'), quando: st.mtime.toISOString() }
}

/** O que está entre as marcas de conteúdo do cliente logo abaixo de um título "## X" (linhas "- " sem o traço). */
function blocoDepois(md, titulo) {
  const i = md.indexOf(`\n## ${titulo}\n`)
  const resto = i < 0 ? (md.startsWith(`## ${titulo}\n`) ? md : null) : md.slice(i + 1)
  if (!resto) return ''
  const linhas = resto.split('\n').slice(1)
  const fim = linhas.findIndex((l) => l.startsWith('## '))
  return (fim < 0 ? linhas : linhas.slice(0, fim))
    .filter((l) => l.startsWith('- '))
    .map((l) => l.slice(2)).join('\n').trim()
}

function lerIdeia(raiz, pasta) {
  const r = lerTexto(caminhoSeguro(raiz, pasta, 'prototipo', 'relato.md'))
  return r && r.texto.trim() ? { relato: r.texto.trim(), quando: r.quando } : null
}

/** O design system em uso é o mais novo da raiz da obra (escolher de novo grava design-system-2.md, sem apagar o anterior). */
function designSystemAtual(dirObra) {
  let nomes
  try { nomes = fs.readdirSync(dirObra) } catch { return null }
  const candidatos = nomes.filter((n) => /^design-system(-\d{1,3})?\.md$/.test(n))
    .map((n) => ({ n, st: arquivo(path.join(dirObra, n)) })).filter((x) => x.st)
    .sort((a, b) => b.st.mtimeMs - a.st.mtimeMs)
  return candidatos[0] ? path.join(dirObra, candidatos[0].n) : null
}

function lerVisual(raiz, pasta) {
  const ds = designSystemAtual(caminhoSeguro(raiz, pasta))
  const lido = ds && lerTexto(ds)
  if (!lido) return null
  const md = lido.texto
  if (/^Origem: identidade visual que o cliente já tem/m.test(md)) return { tipo: 'identidade', nome: '', de: '', cores: null, telas: [], quando: lido.quando }
  const estilo = md.match(/^Estilo: ([^.\n]{1,40})\.\s*([^\n]{0,160})$/m)
  const cor = (k) => { const m = md.match(new RegExp(`^- ${k}: (#[0-9a-fA-F]{6})`, 'm')); return m ? m[1].toLowerCase() : null }
  const [fundo, topo, destaque] = [cor('fundo'), cor('topo'), cor('destaque')]
  let jeito = null
  const j = lerTexto(caminhoSeguro(raiz, pasta, 'estilo', 'jeito.json'), 10_000)
  if (j) { try { const o = JSON.parse(j.texto); if (Number.isInteger(o.k) && typeof o.nome === 'string') jeito = o } catch { /* jeito.json estragado: segue sem */ } }
  const telas = []
  if (jeito) {
    for (let n = 1; n <= 5; n++) {
      const t = lerTexto(caminhoSeguro(raiz, pasta, 'estilo', 'telas', `celular-${n}.html`), MAX_TELA)
      if (t) telas.push({ nome: `celular-${n}`, html: t.texto })
    }
  }
  return {
    tipo: jeito ? 'jeito' : 'estilo',
    nome: (estilo ? estilo[1] : jeito?.nome ?? '').trim().slice(0, 40),
    de: estilo ? estilo[2].trim().slice(0, 160) : '',
    cores: fundo && topo && destaque && COR.test(fundo) ? { fundo, topo, destaque } : null,
    telas,
    quando: lido.quando,
  }
}

function lerMarca(raiz, pasta) {
  const lido = lerTexto(caminhoSeguro(raiz, pasta, 'marca', 'marca.md'))
  if (!lido) return null
  const md = lido.texto
  const nome = blocoDepois(md, 'Nome').split('\n')[0].trim().slice(0, 60)
  if (!nome || nome === '(sem nome)') return null
  const slogan = blocoDepois(md, 'Slogan').split('\n')[0].trim().slice(0, 140)
  let logo = null
  const icone = md.match(/^- ícone do Atlas: ([a-z0-9-]{1,40})$/m)
  const arq = md.match(/^- arquivo: marca\/([^\n/\\]{1,120})$/m)
  if (icone) logo = { tipo: 'icone', id: icone[1] }
  else if (arq && !arq[1].includes('..')) {
    const tipo = TIPOS_LOGO[path.extname(arq[1]).toLowerCase()]
    const caminho = caminhoSeguro(raiz, pasta, 'marca', arq[1])
    const st = tipo && arquivo(caminho)
    if (st && st.size <= MAX_LOGO) logo = { tipo: 'imagem', dataUrl: `data:${tipo};base64,${fs.readFileSync(caminho).toString('base64')}` }
  }
  return { nome, slogan: slogan === '(sem slogan)' ? '' : slogan, logo, quando: lido.quando }
}

/** `deps`: { raiz }. */
function criarConsulta({ raiz }) {
  return {
    async ler(pasta, etapa) {
      pastaDaObra(raiz, pasta)
      if (etapa === 'ideia') return lerIdeia(raiz, pasta)
      if (etapa === 'estilo') return lerVisual(raiz, pasta)
      if (etapa === 'batismo') return lerMarca(raiz, pasta)
      throw new Error('etapa-invalida')
    },
  }
}

module.exports = { criarConsulta }
