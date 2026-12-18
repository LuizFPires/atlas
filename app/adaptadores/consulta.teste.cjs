// Teste do adaptador de consulta das etapas feitas (node --test app/adaptadores/*.teste.cjs).
// Luiz (18/12/2026 05h15 e 05h42): tocar numa etapa já feita mostra o que foi decidido, sem refazer nada.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarConsulta } = require('./consulta.cjs')
const { blocoDoCliente: bloco } = require('./projeto-comum.cjs')

function montar() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-cons-'))
  const obra = path.join(raiz, 'obra')
  fs.mkdirSync(obra)
  const gravar = (rel, conteudo) => { const p = path.join(obra, ...rel.split('/')); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, conteudo) }
  return { raiz, obra, gravar, c: criarConsulta({ raiz }) }
}

const DS = ['# Design system da obra', '', '## Jeito de usar: Cofre', '', 'Estilo: Cofre. Topo escuro e folha clara', '', '## Cores', '- fundo: #F3F3F8', '- topo: #141420 (texto #FFFFFF)', '- destaque: #6D5CF2 (texto #FFFFFF) — só para a ação principal'].join('\n')

test('ideia: devolve o que o cliente contou e quando', async () => {
  const { c, gravar } = montar()
  gravar('prototipo/relato.md', 'Quero um app para a minha mesa de bolsa.')
  const r = await c.ler('obra', 'ideia')
  assert.equal(r.relato, 'Quero um app para a minha mesa de bolsa.')
  assert.match(r.quando, /^\d{4}-\d{2}-\d{2}T/)
})

test('visual escolhido entre os jeitos: nome, cores e as telas do celular guardadas', async () => {
  const { c, gravar } = montar()
  gravar('design-system.md', DS)
  gravar('estilo/jeito.json', JSON.stringify({ k: 6, nome: 'Cofre' }))
  for (const n of [1, 2, 3, 4, 5]) gravar(`estilo/telas/celular-${n}.html`, `<div>tela ${n}</div>`)
  gravar('estilo/telas/computador-1.html', '<div>pc</div>')
  const r = await c.ler('obra', 'estilo')
  assert.equal(r.tipo, 'jeito')
  assert.equal(r.nome, 'Cofre')
  assert.deepEqual(r.cores, { fundo: '#f3f3f8', topo: '#141420', destaque: '#6d5cf2' })
  assert.deepEqual(r.telas.map((t) => t.nome), ['celular-1', 'celular-2', 'celular-3', 'celular-4', 'celular-5'])
  assert.equal(r.telas[0].html, '<div>tela 1</div>')
})

test('visual: vale o design system mais novo (quem mudou o visual gravou design-system-2.md)', async () => {
  const { c, gravar, obra } = montar()
  gravar('design-system.md', DS)
  gravar('design-system-2.md', DS.replace('Cofre. Topo', 'Vitrine. Fotos').replace('#6D5CF2', '#C9A14A'))
  const velho = new Date(Date.now() - 60_000)
  fs.utimesSync(path.join(obra, 'design-system.md'), velho, velho)
  const r = await c.ler('obra', 'estilo')
  assert.equal(r.nome, 'Vitrine')
  assert.equal(r.cores.destaque, '#c9a14a')
})

test('visual: identidade própria do cliente aparece como identidade, sem telas', async () => {
  const { c, gravar } = montar()
  gravar('design-system.md', '# Design system da obra\n\nOrigem: identidade visual que o cliente já tem.\n')
  const r = await c.ler('obra', 'estilo')
  assert.equal(r.tipo, 'identidade')
  assert.deepEqual(r.telas, [])
})

test('nome: nome, slogan e o ícone escolhido', async () => {
  const { c, gravar } = montar()
  gravar('marca/marca.md', ['# Marca da obra', '', '> regra', '', 'Origem: nome sugerido pelo Atlas e escolhido pelo cliente.', '', '## Nome', ...bloco('Pregão'), '', '## Slogan', ...bloco('Cada sinal no lugar certo.'), '', '## Logo', '- ícone do Atlas: grafico', ''].join('\n'))
  const r = await c.ler('obra', 'batismo')
  assert.equal(r.nome, 'Pregão')
  assert.equal(r.slogan, 'Cada sinal no lugar certo.')
  assert.deepEqual(r.logo, { tipo: 'icone', id: 'grafico' })
})

test('nome: logo do cliente vem como imagem pequena; SVG e arquivo fora da pasta marca não', async () => {
  const { c, gravar } = montar()
  gravar('marca/logo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  gravar('marca/marca.md', ['## Nome', ...bloco('Zé'), ''].join('\n') + '\n## Logo\n- arquivo: marca/logo.png\n')
  const r = await c.ler('obra', 'batismo')
  assert.equal(r.logo.tipo, 'imagem')
  assert.match(r.logo.dataUrl, /^data:image\/png;base64,/)
  gravar('marca/marca.md', ['## Nome', ...bloco('Zé'), ''].join('\n') + '\n## Logo\n- arquivo: marca/../../segredo.png\n')
  assert.equal((await c.ler('obra', 'batismo')).logo, null)
})

test('nada guardado ainda: null; etapa ou obra inválida: erro', async () => {
  const { c } = montar()
  assert.equal(await c.ler('obra', 'estilo'), null)
  assert.equal(await c.ler('obra', 'batismo'), null)
  assert.equal(await c.ler('obra', 'ideia'), null)
  await assert.rejects(c.ler('obra', 'contas'), /etapa-invalida/)
  await assert.rejects(c.ler('../fora', 'ideia'), /obra-invalida/)
})
