'use strict'
// Conferência do projeto da obra por regra fixa (revisão do agente revisor; Luiz, 05/12/2026: "siga assim").
const test = require('node:test')
const assert = require('node:assert/strict')
const { conferirProjeto, telasDoTelasMd } = require('../../.claude/hooks/projeto-conferir.cjs')

const TELAS = [{ nome: 'Vendas', caminho: 'prototipo/versoes/v001/telas/vendas.html' }, { nome: 'Estoque', caminho: 'prototipo/versoes/v001/telas/estoque.html' }]
const BOM = ['# Projeto da obra — Loja', '', '## O que o sistema guarda', '- **Produtos** (`produtos`): nome, cor', '', '## Quem pode ver e mudar', '- **Dono**: vê e muda tudo', '- **Quem não entrou**: não vê nada', '', '## Regras', '- **R1.** O estoque nunca fica abaixo de zero. Exemplo: tem 2, vender 3 → não deixa.', '- **R2.** A vendedora vê as vendas dela (suposição do Atlas)', '', '## O que cada tela usa', '- **Vendas** (`prototipo/versoes/v001/telas/vendas.html`): usa Produtos; regras R1', '- **Estoque**: usa Produtos'].join('\n')

test('projeto completo passa, e as suposições do Atlas são listadas', () => {
  const r = conferirProjeto(BOM, TELAS)
  assert.deepEqual(r.faltas, [])
  assert.equal(r.ok, true)
  assert.deepEqual(r.suposicoes, ['R2. A vendedora vê as vendas dela'])
})

test('falta uma parte, ou a parte está vazia: diz qual', () => {
  const r = conferirProjeto(BOM.replace(/## Quem pode ver e mudar[\s\S]*?(?=## Regras)/, '## Quem pode ver e mudar\n\n'), TELAS)
  assert.equal(r.ok, false)
  assert.ok(r.faltas.some((f) => /Quem pode ver e mudar/.test(f)), r.faltas.join(' | '))
  assert.ok(conferirProjeto('', TELAS).faltas.length >= 4)
})

test('tela aprovada que não aparece em "O que cada tela usa" é falta (vale o nome ou o arquivo)', () => {
  const r = conferirProjeto(BOM.replace('- **Estoque**: usa Produtos', ''), TELAS)
  assert.deepEqual(r.faltas, ['A tela "Estoque" não aparece em "O que cada tela usa".'])
  assert.deepEqual(conferirProjeto(BOM, [...TELAS, { nome: 'Fiado', caminho: 'prototipo/versoes/v001/telas/fiado.html' }]).faltas, ['A tela "Fiado" não aparece em "O que cada tela usa".'])
})

test('regra sem número, número repetido e regra de limite sem exemplo são faltas', () => {
  const semNumero = conferirProjeto(BOM.replace('- **R2.** A vendedora', '- A vendedora'), TELAS)
  assert.ok(semNumero.faltas.some((f) => /sem número/.test(f)))
  const repetida = conferirProjeto(BOM.replace('**R2.**', '**R1.**'), TELAS)
  assert.ok(repetida.faltas.some((f) => /R1 aparece mais de uma vez/.test(f)))
  const semExemplo = conferirProjeto(BOM.replace(' Exemplo: tem 2, vender 3 → não deixa.', ''), TELAS)
  assert.deepEqual(semExemplo.faltas, ['A regra R1 fala de limite ou de número e não tem exemplo.'])
})

test('não dizer o que quem não entrou pode ver é falta (segurança)', () => {
  const r = conferirProjeto(BOM.replace('- **Quem não entrou**: não vê nada\n', ''), TELAS)
  assert.deepEqual(r.faltas, ['"Quem pode ver e mudar" não diz o que vê quem ainda não entrou no sistema.'])
})

test('projeto comprido demais é falta; as faltas vêm em no máximo 12 linhas', () => {
  const grande = BOM + '\n' + Array.from({ length: 200 }, (_, i) => `- **Tela ${i}**: x`).join('\n')
  assert.ok(conferirProjeto(grande, TELAS).faltas.some((f) => /linhas/.test(f)))
  assert.ok(conferirProjeto('', Array.from({ length: 40 }, (_, i) => ({ nome: `T${i}`, caminho: `p/t${i}.html` }))).faltas.length <= 12)
})

test('telas.md do Atlas vira a lista de telas (nome e arquivo)', () => {
  const md = '# Telas do sistema\n\nGerado pelo Atlas.\n\n1. Vendas (celular): prototipo/versoes/v001/telas/vendas.html\n2. Estoque da loja (computador): prototipo/versoes/v001/telas/estoque.html · veio da aba "Estoque" da planilha\n'
  assert.deepEqual(telasDoTelasMd(md), [{ nome: 'Vendas', caminho: 'prototipo/versoes/v001/telas/vendas.html' }, { nome: 'Estoque da loja', caminho: 'prototipo/versoes/v001/telas/estoque.html' }])
  assert.deepEqual(telasDoTelasMd(''), [])
})
