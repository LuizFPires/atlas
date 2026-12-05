// Teste da construção de verdade (Luiz, 03/12/2026): as regras que protegem as contas. O teste só apaga o que ele mesmo criou
// (nome começando por "atlas-teste-"), nunca uma obra de verdade do Luiz. node --test app/autoteste-construcao.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { ehDoTeste, nomeDoTeste, vercelParaApagar, reposParaApagar, supabaseParaApagar, kitMarcado, etapasDoTeste } = require('../scripts/autoteste-construcao.cjs')
const { validarResposta } = require('./adaptadores/kit.cjs')
const { montarPlanMd, validarPlanNovo } = require('./adaptadores/plan-md.cjs')

test('só nomes do teste: atlas-teste-<data>, nunca uma obra de verdade', () => {
  assert.equal(ehDoTeste('atlas-teste-2612030317'), true)
  for (const n of ['atlas-ia', 'almox', 'atlas-teste', 'atlas-teste-', 'meu-atlas-teste-1', 'Atlas-Teste-1', null, 42]) assert.equal(ehDoTeste(n), false, String(n))
})

test('o nome da obra do teste vale como pasta e como endereço da Vercel', () => {
  const n = nomeDoTeste(new Date('2026-12-03T06:17:00Z'))
  assert.equal(n, 'atlas-teste-2612030617')
  assert.ok(ehDoTeste(n))
  assert.match(n, /^[a-z0-9]([a-z0-9-]{1,46}[a-z0-9])$/)
})

test('Vercel (conta principal do Luiz): só os projetos do teste saem', () => {
  const lista = { projects: [{ name: 'atlas-ia', id: '1' }, { name: 'atlas-teste-2612020317', id: '2' }, { name: 'almox', id: '3' }, { name: 'atlas-teste-x', id: '4' }] }
  assert.deepEqual(vercelParaApagar(lista), ['atlas-teste-2612020317', 'atlas-teste-x'])
  assert.deepEqual(vercelParaApagar(null), [])
})

test('GitHub: só repositórios do teste e só na conta de teste', () => {
  const repos = [
    { name: 'atlas-teste-1', owner: { login: 'Atlas-Teste' } },
    { name: 'atlas-teste-2', owner: { login: 'LuizFPires' } },
    { name: 'barbearia', owner: { login: 'Atlas-Teste' } },
  ]
  assert.deepEqual(reposParaApagar(repos, 'Atlas-Teste'), ['Atlas-Teste/atlas-teste-1'])
  assert.deepEqual(reposParaApagar(repos, 'LuizFPires'), [], 'a conta principal nunca entra na limpeza')
})

test('Supabase: só projetos da organização "Atlas Teste" (a conta separada)', () => {
  const orgs = [{ id: 'o1', slug: 'abc', name: 'Atlas Teste' }, { id: 'o2', slug: 'def', name: 'Luiz' }]
  const projetos = [{ id: 'aaaaaaaaaaaa', organization_id: 'o1', name: 'qualquer' }, { id: 'bbbbbbbbbbbb', organization_id: 'o2', name: 'atlas-teste-1' }, { ref: 'cccccccccccc', organization_slug: 'abc', name: 'atlas-teste-2' }]
  assert.deepEqual(supabaseParaApagar(projetos, orgs, 'Atlas Teste'), ['aaaaaaaaaaaa', 'cccccccccccc'])
  assert.deepEqual(supabaseParaApagar(projetos, orgs, 'Outra'), [], 'sem a organização do teste, nada sai')
})

test('o kit do repositório sai marcado como o servidor entrega (o app aceita)', () => {
  const arquivos = [
    { caminho: '.claude/agents/qa.md', conteudo: '---\nname: qa\n---\nRevise.' },
    { caminho: '.claude/hooks/etapa.cjs', conteudo: '#!/usr/bin/env node\nconsole.log(1)\n' },
    { caminho: '.claude/hooks/hooks.json', conteudo: '{"hooks":{}}' },
    { caminho: '.claude/skills/construir/SKILL.md', conteudo: '# Construir' },
  ]
  const v = validarResposta(kitMarcado(arquivos, 'marca-do-teste-123'))
  assert.equal(v.arquivos.length, 4)
  assert.ok(v.arquivos[1].conteudo.startsWith('#!/usr/bin/env node\n'))
})

test('a obra do teste tem uma etapa só e o PLAN passa no porteiro do painel', () => {
  const e = etapasDoTeste()
  assert.equal(e.length, 1)
  assert.ok(validarPlanNovo(montarPlanMd('Barbearia do teste', e)).ok)
  // 05/12/2026: a etapa do teste traz as entregas, como o plano de verdade (o PLAN cita o projeto da obra e a linha o escreve).
  const md = montarPlanMd('Barbearia do teste', e)
  assert.match(md, /^spec: projeto\.md, regras\.md, telas\.md$/m)
  assert.match(md, /^- \[ \] O dono entra com e-mail e senha$/m)
})

test('o teste usa as mesmas versões da Vercel e do Supabase que o Atlas instala no cliente', () => {
  const fs = require('node:fs'); const path = require('node:path')
  const cli = fs.readFileSync(path.join(__dirname, 'adaptadores', 'contas-cli.cjs'), 'utf8')
  const v = /const VERSOES = \{ vercel: '(\d+)', supabase: '(\d+)'/.exec(cli)
  assert.ok(v, 'VERSOES em contas-cli.cjs')
  const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'autoteste-construcao.yml'), 'utf8')
  assert.match(wf, new RegExp(`vercel@${v[1]} supabase@${v[2]}`))
  assert.doesNotMatch(wf, /version: latest/)
})
