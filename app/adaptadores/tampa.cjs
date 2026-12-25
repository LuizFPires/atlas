// "O notebook é o canteiro" (prototipo/caminho-novo/TP1Tampa, aprovada pelo Luiz em 24/11/2026). Com a tampa fechada o Windows
// dorme e a obra para; o Atlas só segura o sono por inatividade (powerSaveBlocker). Aqui, com o clique da pessoa, a ação de fechar a
// tampa NA TOMADA vira "não fazer nada" (na bateria continua dormindo, para não esquentar dentro da mochila). O valor de antes fica
// em <userData>\tampa.json e volta sozinho quando não houver obra em construção (main.cjs). Só o powercfg do próprio Windows, sem
// administrador, sempre com argumentos fixos.
'use strict'
const fs = require('node:fs')
const path = require('node:path')


/** Saída do `powercfg /q`: os dois últimos "0x..." são o valor na tomada (CA/AC) e na bateria (CC/DC), em qualquer idioma. */
function valorAtualCa(saida) {
  const v = [...String(saida).matchAll(/:\s*0x([0-9a-f]+)/gi)].map((m) => parseInt(m[1], 16))
  return v.length >= 2 ? v[v.length - 2] : null
}

/** deps: { dadosApp, rodar(args) → {codigo, saida}, plataforma? } */
// Os mesmos ajustes pelos códigos fixos do Windows (alguns Windows não aceitam os apelidos; Luiz, 25/12/2026).
const GUID_BOTOES = '4f971e89-eebd-4455-a8de-9e59040e7347'
const GUID_TAMPA = '5ca83367-6e45-459f-a27b-476b1d01c936'
const RE_GUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
const curta = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 300)

/** deps: { dadosApp, rodar(args) → {codigo, saida}, plataforma? } */
function criarTampa({ dadosApp, rodar, plataforma = process.platform }) {
  const arquivo = path.join(dadosApp, 'tampa.json')
  const lido = () => { try { const j = JSON.parse(fs.readFileSync(arquivo, 'utf8')); return Number.isInteger(j.antes) ? j : null } catch { return null } }
  let falha = { etapa: '', saida: '' }
  // Primeiro pelos apelidos; se o Windows recusar, pelos códigos fixos do esquema ativo.
  const alvos = async () => {
    const lista = [['SCHEME_CURRENT', 'SUB_BUTTONS', 'LIDACTION']]
    const g = await rodar(['/getactivescheme'])
    const m = g.codigo === 0 ? RE_GUID.exec(g.saida) : null
    if (m) lista.push([m[0].toLowerCase(), GUID_BOTOES, GUID_TAMPA])
    return lista
  }
  const lerAntes = async () => {
    for (const [e, sub, conf] of await alvos()) {
      const q = await rodar(['/q', e, sub, conf])
      const v = q.codigo === 0 ? valorAtualCa(q.saida) : null
      if (v !== null) return v
      falha = { etapa: 'ler', saida: curta(q.saida) }
    }
    return null
  }
  const definir = async (valor) => {
    for (const [e, sub, conf] of await alvos()) {
      const a = await rodar(['/setacvalueindex', e, sub, conf, String(valor)])
      if (a.codigo !== 0) { falha = { etapa: 'gravar', saida: curta(a.saida) }; continue }
      const b = await rodar(['/setactive', e])
      if (b.codigo === 0) return true
      falha = { etapa: 'ativar', saida: curta(b.saida) }
    }
    return false
  }
  const naoDeu = () => ({ ok: false, motivo: 'nao-deu', ...(falha.etapa ? { etapa: falha.etapa, saida: falha.saida } : {}) })
  return {
    ajustada: () => lido() !== null,
    async ajustar() {
      if (plataforma !== 'win32') return { ok: false, motivo: 'so-windows' }
      falha = { etapa: '', saida: '' }
      try {
        if (!lido()) {
          const antes = await lerAntes()
          if (antes === null) return naoDeu()
          fs.mkdirSync(dadosApp, { recursive: true })
          fs.writeFileSync(arquivo, JSON.stringify({ versao: 1, antes }) + '\n')
        }
        if (!(await definir(0))) { try { fs.unlinkSync(arquivo) } catch { /* nada */ } return naoDeu() }
        return { ok: true }
      } catch { return naoDeu() }
    },
    async restaurar() {
      const j = lido()
      if (!j || plataforma !== 'win32') return
      if (await definir(j.antes)) { try { fs.unlinkSync(arquivo) } catch { /* nada */ } }
    },
  }
}

module.exports = { criarTampa, valorAtualCa }
