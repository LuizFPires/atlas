'use strict'
// Luiz, 18/12/2026 (canvas AdminSaude e AdminFunil, aprovado; "SIM" 19/12 05h54): o retrato de cada obra para o admin, por regra
// fixa, só com o que a pasta da obra já mostra. Nada de texto do cliente, código ou segredo.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarRetratos } = require('./saude-obra.cjs')

function obra() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'saude-'))
  fs.mkdirSync(path.join(raiz, 'agenda'))
  return { raiz, dir: path.join(raiz, 'agenda') }
}
const escrever = (dir, rel, txt = 'x') => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), txt) }

test('etapas: cada uma pelo que a pasta mostra, com a hora; o que não existe não aparece', () => {
  const { raiz, dir } = obra()
  const r = criarRetratos({ raiz, arquivoVistos: path.join(raiz, 'vistos.json') })
  assert.deepEqual(Object.keys(r.etapas('agenda')), ['ideia'])
  escrever(dir, 'design-system.md'); escrever(dir, 'marca/marca.md'); escrever(dir, 'prototipo/versoes/v001/index.html')
  escrever(dir, 'PLAN.md'); escrever(dir, '.atlas/fundacao.json', '{}')
  escrever(dir, '.atlas/no-ar.json', JSON.stringify({ endereco: 'https://agenda.vercel.app', quando: '2026-12-10T12:00:00.000Z' }))
  const e = r.etapas('agenda')
  assert.deepEqual(Object.keys(e), ['ideia', 'estilo', 'nome', 'telas', 'comecar', 'construcao', 'noar'])
  assert.equal(e.noar, '2026-12-10T12:00:00.000Z')
  for (const v of Object.values(e)) assert.ok(!Number.isNaN(Date.parse(v)))
  escrever(dir, '.atlas/no-ar.json', JSON.stringify({ endereco: 'https://agenda.vercel.app', quebrado: true }))
  assert.equal(r.etapas('agenda').noar, undefined) // site fora do ar não conta
})

test('alertas: guardam desde quando foram vistos (sobrevive a fechar o Atlas) e somem quando o problema some', () => {
  const { raiz } = obra()
  let agora = new Date('2026-12-18T10:00:00Z')
  const vistos = path.join(raiz, 'vistos.json')
  const r = criarRetratos({ raiz, arquivoVistos: vistos, agora: () => agora })
  assert.deepEqual(r.alertas('agenda', { nuvem: 'ligando' }), [{ tipo: 'nuvem-nao-ligou', desde: '2026-12-18T10:00:00.000Z' }])
  agora = new Date('2026-12-19T10:00:00Z')
  const r2 = criarRetratos({ raiz, arquivoVistos: vistos, agora: () => agora })
  assert.deepEqual(r2.alertas('agenda', { nuvem: 'sem-app' }), [{ tipo: 'nuvem-nao-ligou', desde: '2026-12-18T10:00:00.000Z', detalhe: 'sem-app' }])
  assert.deepEqual(r2.alertas('agenda', { nuvem: 'falhou', erroNuvem: 'nuvem-segredo', noar: { fase: 'erro', motivo: 'vercel-sem-chave' }, esperandoDesde: '2026-12-17T08:00:00.000Z' }).map((a) => a.tipo), ['nuvem-falhou', 'conta-caida', 'esperando-dono'])
  assert.deepEqual(r2.alertas('agenda', { nuvem: 'ligada' }), [])
  assert.deepEqual(r2.alertas('agenda', { nuvem: 'ligando' })[0].desde, '2026-12-19T10:00:00.000Z') // começou de novo
  assert.deepEqual(r2.alertas('agenda', { nuvem: 'so-computador', noar: { fase: 'erro', motivo: 'build-falhou' } }), []) // erro da obra não é conta caída
})
