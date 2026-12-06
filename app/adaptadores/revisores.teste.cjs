// Teste do hook do kit que escolhe os revisores da etapa 3 (node --test app/adaptadores/revisores.teste.cjs).
// Decisão do Luiz (24/11/2026): o qa sempre; seguranca e desempenho só quando o milestone mexe no que eles revisam.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { revisoresPara } = require('../../.claude/hooks/revisores.cjs')

// Luiz, 05/12/2026 ("máximo de segurança"; item 4 aprovado sabendo do gasto maior): o seguranca entra em TODA etapa que mexe em
// código. Só aparência pura (estilo, imagem, fonte), documentação e teste ficam sem ele.
test('tela é código (pode buscar e mostrar dados): chama o seguranca', () => {
  assert.deepEqual(revisoresPara(['src/pages/Inicio.tsx', 'src/components/Botao.tsx', 'src/styles/tema.css']), ['qa', 'seguranca'])
  assert.ok(revisoresPara(['src/pages/ListaDeClientes.tsx']).includes('seguranca'))
  assert.ok(revisoresPara(['index.html']).includes('seguranca'))
})

test('só aparência (estilo, imagem, fonte): sem o seguranca', () => {
  assert.ok(!revisoresPara(['src/styles/tema.css', 'public/fundo.jpg', 'public/logo.svg', 'src/fontes/geist.woff2']).includes('seguranca'))
})

test('só documentação e testes: só o qa (mesmo com nome que lembra segurança)', () => {
  assert.deepEqual(revisoresPara(['docs/login.md', 'PLAN.md', 'src/auth/login.test.tsx']), ['qa'])
})

test('login, banco ou dependência nova: chama o seguranca', () => {
  assert.ok(revisoresPara(['src/pages/Login.tsx']).includes('seguranca'))
  assert.ok(revisoresPara(['package.json']).includes('seguranca'))
  assert.ok(revisoresPara(['src/lib/pagamento.ts']).includes('seguranca'))
})

test('banco, listas e imagens: chama o desempenho', () => {
  assert.deepEqual(revisoresPara(['supabase/migrations/0003_agenda.sql']), ['qa', 'seguranca', 'desempenho'])
  assert.ok(revisoresPara(['src/pages/ListaDeClientes.tsx']).includes('desempenho'))
  assert.ok(revisoresPara(['public/fundo.jpg']).includes('desempenho'))
})

test('nada mudou (lista vazia): só o qa', () => {
  assert.deepEqual(revisoresPara([]), ['qa'])
})

// Via expressa (Luiz, 02/12/2026: "achei o tempo muito longo" para um conserto de uma linha). Só com a marca do Atlas no
// milestone E o diff pequeno de verdade E nada que o seguranca revisaria: aí só o fiscal confere. Senão, a revisão de sempre.
const { revisoresExpressa } = require('../../.claude/hooks/revisores.cjs')
const BLOCO = '## Milestone 9 — Pós-obra p003\npeso: 1\n- [ ] Construir\nNotas: VIA EXPRESSA (conserto pequeno)'
test('via expressa: conserto pequeno marcado pelo Atlas → só o fiscal', () => {
  assert.deepEqual(revisoresExpressa(BLOCO, [{ arquivo: 'src/pages/Fotos.tsx', linhas: 6 }, { arquivo: 'src/pages/Fotos.test.tsx', linhas: 30 }]), ['fiscal'])
})
test('via expressa: conserto pequeno que toca em algo de segurança → fiscal e seguranca (sem qa nem desempenho)', () => {
  assert.deepEqual(revisoresExpressa(BLOCO, [{ arquivo: 'api/miniatura.ts', linhas: 2 }]), ['fiscal', 'seguranca'])
})
test('via expressa: sem a marca, diff grande, muitos arquivos ou algo de segurança → revisão de sempre (null)', () => {
  assert.equal(revisoresExpressa(BLOCO.replace('VIA EXPRESSA', 'nada'), [{ arquivo: 'src/a.tsx', linhas: 2 }]), null)
  assert.equal(revisoresExpressa(BLOCO, [{ arquivo: 'src/a.tsx', linhas: 61 }]), null)
  assert.equal(revisoresExpressa(BLOCO, ['a', 'b', 'c', 'd'].map((x) => ({ arquivo: `src/${x}.tsx`, linhas: 1 }))), null)
  assert.equal(revisoresExpressa(BLOCO, [{ arquivo: 'supabase/migrations/1.sql', linhas: 2 }]), null)
  assert.equal(revisoresExpressa(BLOCO, [{ arquivo: 'package.json', linhas: 1 }]), null)
  assert.equal(revisoresExpressa(BLOCO, []), null)
  assert.equal(revisoresExpressa('## Milestone 9 — Base\nNotas: VIA EXPRESSA', [{ arquivo: 'src/a.tsx', linhas: 2 }]), null) // só no pós-obra
})

// Revisão do agente desempenho (06/12/2026): o engenheiro entra pelo que a etapa FAZ, não pelo nome do arquivo.
test('com o conteúdo da etapa em mãos, o desempenho entra só se ela mexe em dados (o nome do arquivo não decide mais)', () => {
  assert.deepEqual(revisoresPara(['src/telas/Agenda.tsx'], { mexe: true }), ['qa', 'seguranca', 'desempenho'])
  assert.deepEqual(revisoresPara(['src/pages/ListaDeClientes.tsx'], { mexe: false }), ['qa', 'seguranca'])
  assert.deepEqual(revisoresPara(['docs/nota.md'], { mexe: false }), ['qa'])
})
