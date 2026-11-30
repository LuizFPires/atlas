'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarSistemaExistente, inventariar, montarPlanTrazido, guardarConfigClaude, listarArquivos } = require('./sistema-existente.cjs')
const { validarPlanObra } = require('./plan-md.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-sist-'))
const escrever = (raiz, rel, txt = 'x') => { const p = path.join(raiz, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, txt) }

// Luiz, 29/11/2026 (protótipo TrazerOlhando aprovado): o Atlas mostra com que foi feito, banco, hospedagem, telas, testes, o que cuida e o que fica de fora.
test('inventário: React + Vite + Supabase + Vercel, telas e testes, só as contas que o sistema usa', () => {
  const inv = inventariar({
    pacote: { dependencies: { react: '1', '@supabase/supabase-js': '2' }, devDependencies: { vite: '5', typescript: '5' } },
    arquivos: ['vercel.json', 'src/pages/Agenda.tsx', 'src/pages/Clientes.tsx', 'src/pages/FinanceiroPage.tsx', 'src/pages/Agenda.test.tsx', 'src/ui/Botao.tsx', 'src/lib/x.spec.ts', 'supabase/migrations/001.sql'],
  })
  assert.deepEqual(inv.stack, ['React', 'Vite', 'TypeScript'])
  assert.equal(inv.banco, 'Supabase')
  assert.equal(inv.hospedagem, 'Vercel')
  assert.equal(inv.telas, 3)
  assert.deepEqual(inv.nomesTelas, ['Agenda', 'Clientes', 'Financeiro'])
  assert.equal(inv.testes, 2)
  assert.deepEqual(inv.contas, ['github', 'supabase', 'hosp'])
  assert.deepEqual(inv.avisos, [])
})
test('inventário: o que o Atlas não cobre vira aviso (Fly.io, Firebase, Netlify), sem recusar', () => {
  const inv = inventariar({ pacote: { dependencies: { next: '14', firebase: '10', resend: '3' } }, arquivos: ['fly.toml', 'netlify.toml', 'app/agenda/page.tsx'] })
  assert.equal(inv.stack[0], 'Next.js')
  assert.equal(inv.banco, 'Firebase')
  assert.equal(inv.avisos.length, 2, 'o Fly.io agora o Atlas cobre (29/11/2026): vira conta, não aviso')
  assert.deepEqual(inv.contas, ['github', 'resend', 'fly'])
  assert.deepEqual(inv.nomesTelas, ['Agenda'])
})
test('inventário: robô no Fly.io (fly.toml na raiz, em robo/ ou worker/) vira a conta do Fly.io; em outro lugar, aviso', () => {
  assert.ok(inventariar({ pacote: { dependencies: { react: '18' } }, arquivos: ['robo/fly.toml'] }).contas.includes('fly'))
  const longe = inventariar({ pacote: { dependencies: { react: '18' } }, arquivos: ['infra/deploy/fly.toml'] })
  assert.ok(!longe.contas.includes('fly'))
  assert.match(longe.avisos[0], /Fly\.io/)
})
test('PLAN da obra trazida: formato do painel, um milestone, tudo marcado (obra pronta)', () => {
  const md = montarPlanTrazido('Agenda <da> Barbearia', { stack: ['React'], banco: 'Supabase', hospedagem: 'Vercel', telas: 2, testes: 5, nomesTelas: ['Agenda', '## Clientes'] }, new Date(2026, 10, 29))
  assert.ok(validarPlanObra(md).ok, JSON.stringify(validarPlanObra(md).erros))
  assert.doesNotMatch(md, /- \[ \]/)
  assert.match(md, /- \[x\] Tela: Agenda/)
  assert.match(md, /- \[x\] Tela: Clientes/) // marcação do sistema vira dado
  assert.doesNotMatch(md, /<da>/)
  assert.match(md, /Trazido em 29\/11\/2026/)
})
test('as instruções do Claude Code que vieram no sistema vão para .atlas/trazido (a linha não roda com config de projeto)', () => {
  const d = tmp()
  escrever(d, 'CLAUDE.md'); escrever(d, '.claude/settings.json'); escrever(d, 'apps/web/CLAUDE.md'); escrever(d, 'src/App.tsx')
  assert.deepEqual(guardarConfigClaude(d).sort(), ['.claude', 'CLAUDE.md', 'apps/web/CLAUDE.md'])
  assert.ok(!fs.existsSync(path.join(d, 'CLAUDE.md')) && !fs.existsSync(path.join(d, '.claude')) && !fs.existsSync(path.join(d, 'apps/web/CLAUDE.md')))
  assert.ok(fs.existsSync(path.join(d, '.atlas/trazido/claude-original/CLAUDE.md')))
  assert.ok(fs.existsSync(path.join(d, 'src/App.tsx')))
})
test('trazer de uma pasta: copia sem node_modules nem links, nunca mexe no original, nome livre', async () => {
  const raiz = tmp(); const orig = tmp()
  escrever(orig, 'package.json', '{"dependencies":{"react":"1"}}'); escrever(orig, 'src/pages/Agenda.tsx'); escrever(orig, 'node_modules/x/index.js')
  try { fs.symlinkSync('/etc', path.join(orig, 'fora')) } catch { /* sem link no sistema */ }
  fs.mkdirSync(path.join(raiz, path.basename(orig).toLowerCase()), { recursive: true }) // já existe uma com o mesmo nome
  const dialog = { showOpenDialog: async () => ({ canceled: false, filePaths: [orig] }) }
  const s = criarSistemaExistente({ raiz, dialog })
  const { token } = await s.escolherPasta()
  const r = await s.trazer({ tipo: 'pasta', token })
  assert.match(r.pasta, /-2$/)
  const dir = path.join(raiz, r.pasta)
  assert.ok(fs.existsSync(path.join(dir, 'src/pages/Agenda.tsx')))
  assert.ok(!fs.existsSync(path.join(dir, 'node_modules')))
  assert.ok(!fs.existsSync(path.join(dir, 'fora')))
  assert.ok(fs.existsSync(path.join(orig, 'node_modules/x/index.js'))) // original intacto
  await assert.rejects(s.trazer({ tipo: 'pasta', token }), /token-invalido/) // token é de uso único
  const a = await s.adotar(r.pasta, 'Agenda')
  assert.deepEqual(a.nomesTelas, ['Agenda'])
  assert.ok(validarPlanObra(fs.readFileSync(path.join(dir, 'PLAN.md'), 'utf8')).ok)
  assert.ok(fs.existsSync(path.join(dir, '.atlas/trazido.json')))
})
test('a pasta das obras (ou algo dentro dela) não pode ser trazida', async () => {
  const raiz = tmp()
  const s = criarSistemaExistente({ raiz, dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [raiz] }) } })
  await assert.rejects(s.escolherPasta(), /pasta-das-obras/)
})
test('GitHub: só aceita "dono/nome" e clona para uma pasta nova das obras', async () => {
  const raiz = tmp()
  const chamadas = []
  const exec = (_gh, args, _o, cb) => { chamadas.push(args); if (args[1] === 'clone') fs.mkdirSync(args[3], { recursive: true }); cb(null, '[]') }
  const s = criarSistemaExistente({ raiz, exec })
  await assert.rejects(s.trazer({ tipo: 'github', repo: '../../etc' }), /repo-invalido/)
  const r = await s.trazer({ tipo: 'github', repo: 'LuizFPires/agenda-barbearia-ze' })
  assert.equal(r.pasta, 'agenda-barbearia-ze')
  assert.deepEqual(chamadas.at(-1).slice(0, 3), ['repo', 'clone', 'LuizFPires/agenda-barbearia-ze'])
})
test('lista de arquivos para no limite', () => {
  const d = tmp()
  for (let i = 0; i < 5; i++) escrever(d, `a${i}.txt`)
  assert.equal(listarArquivos(d, 3).length, 3)
})
