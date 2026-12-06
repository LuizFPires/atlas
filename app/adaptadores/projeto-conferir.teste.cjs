'use strict'
// Conferência do projeto da obra por regra fixa, sem IA (Luiz, 05/12/2026, revisão do agente revisor: "siga assim", 21h31).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { conferirProjeto, conferirPasta } = require('../../.claude/hooks/projeto-conferir.cjs')

const BOM = ['# Projeto da obra — Loja', '', '## O que o sistema guarda', '- **Produtos** (`produtos`): nome, preço, quantas peças tem', '- **Vendas** (`vendas`): quem vendeu, quando, valor', '', '## Quem pode ver e mudar', '- **Dono**: vê e muda tudo', '- **Quem não entrou**: não vê nada', '', '## Regras', '- **R1.** O estoque nunca fica abaixo de zero. Exemplo: tem 2, vender 3 → não deixa.', '- **R2.** Só o dono muda os preços.', '', '## O que cada tela usa', '- **Vendas** (`prototipo/versoes/v001/telas/vendas.html`): usa Produtos e Vendas; regras R1', '- **Estoque** (`prototipo/versoes/v001/telas/estoque.html`): usa Produtos; regras R2', ''].join('\n')
const TELAS = ['prototipo/versoes/v001/telas/vendas.html', 'prototipo/versoes/v001/telas/estoque.html']

test('projeto completo passa limpo', () => {
  assert.deepEqual(conferirProjeto(BOM, TELAS), { bloqueia: [], ressalvas: [], suposicoes: 0 })
})

test('parte faltando ou vazia bloqueia, dizendo qual', () => {
  const r = conferirProjeto(BOM.replace(/## Quem pode ver e mudar[\s\S]*?## Regras/, '## Regras'), TELAS)
  assert.equal(r.bloqueia.length, 1)
  assert.match(r.bloqueia[0], /Quem pode ver e mudar/)
  assert.equal(conferirProjeto('', TELAS).bloqueia.length >= 4, true)
})

test('tela aprovada que não aparece em "O que cada tela usa" bloqueia', () => {
  const r = conferirProjeto(BOM, [...TELAS, 'prototipo/versoes/v001/telas/fiado.html'])
  assert.equal(r.bloqueia.length, 1)
  assert.match(r.bloqueia[0], /fiado\.html/)
})

test('regra sem número bloqueia; número repetido ou pulado bloqueia; regra citada numa tela e que não existe bloqueia', () => {
  assert.match(conferirProjeto(BOM.replace('- **R2.** Só o dono', '- Só o dono'), TELAS).bloqueia.join(' '), /sem número/)
  assert.match(conferirProjeto(BOM.replace('- **R2.**', '- **R1.**'), TELAS).bloqueia.join(' '), /repetid/)
  assert.match(conferirProjeto(BOM.replace('regras R2', 'regras R7'), TELAS).bloqueia.join(' '), /R7/)
})

test('regra de conta ou de bloqueio sem exemplo é ressalva (não bloqueia); suposições do Atlas são contadas', () => {
  const r = conferirProjeto(BOM.replace(' Exemplo: tem 2, vender 3 → não deixa.', '').replace('- **Dono**: vê e muda tudo', '- **Dono**: vê e muda tudo (suposição do Atlas)'), TELAS)
  assert.deepEqual(r.bloqueia, [])
  assert.equal(r.ressalvas.length, 1)
  assert.match(r.ressalvas[0], /R1.*exemplo/i)
  assert.equal(r.suposicoes, 1)
})

test('quem pode ver e mudar: precisa dizer o que quem NÃO entrou vê, e ter pelo menos dois papéis', () => {
  const r = conferirProjeto(BOM.replace('- **Quem não entrou**: não vê nada', '- **Vendedora**: vê só as vendas dela'), TELAS)
  assert.equal(r.bloqueia.length, 1)
  assert.match(r.bloqueia[0], /quem não entrou/i)
  const um = conferirProjeto(BOM.replace('- **Quem não entrou**: não vê nada\n', ''), TELAS)
  assert.match(um.bloqueia.join(' '), /só há um papel/)
})

test('arquivo grande demais vira ressalva (o construtor lê inteiro a cada etapa)', () => {
  const r = conferirProjeto(BOM + '\n' + Array.from({ length: 200 }, () => 'linha a mais').join('\n'), TELAS)
  assert.match(r.ressalvas.join(' '), /120 linhas/)
})

test('na pasta da obra: lê projeto.md e as telas do protótipo aprovado; sem projeto.md, bloqueia', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proj-'))
  assert.match(conferirPasta(dir).bloqueia.join(' '), /projeto\.md não existe/)
  fs.mkdirSync(path.join(dir, 'prototipo', 'versoes', 'v001'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'prototipo', 'atual.json'), '{"atual":1}')
  fs.writeFileSync(path.join(dir, 'prototipo', 'versoes', 'v001', 'versao.json'), JSON.stringify({ telas: [{ id: 'vendas', nome: 'Vendas' }, { id: 'estoque', nome: 'Estoque' }, { id: 'fiado', nome: 'Fiado' }] }))
  fs.writeFileSync(path.join(dir, 'projeto.md'), BOM)
  const r = conferirPasta(dir)
  assert.equal(r.bloqueia.length, 1)
  assert.match(r.bloqueia[0], /fiado\.html/)
})
