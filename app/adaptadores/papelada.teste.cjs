'use strict'
// Papelada do GitHub por código, sem IA (Luiz, 06/12/2026, revisão do agente despachante: "Aprovado os 5 itens", 07h23).
// Antes, numa obra nova, ninguém criava o repositório por regra fixa: o mestre de obras improvisava no meio do caminho.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { preparar, resposta, garantirGitignore, nomeDoRepo } = require('../../.claude/hooks/papelada.cjs')

const pasta = (nome = 'barbearia') => { const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'papelada-')), nome); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'PLAN.md'), '# PLAN\n'); return d }
/** Computador de mentira: responde aos comandos pela tabela; o que não está na tabela dá certo e vazio. */
function maquina(tabela = {}) {
  const feitos = []
  const rodar = (cmd, args) => {
    const linha = [cmd, ...args].join(' ')
    feitos.push(linha)
    for (const [chave, r] of Object.entries(tabela)) if (linha.startsWith(chave)) return typeof r === 'function' ? r(linha) : r
    return { ok: true, saida: '' }
  }
  return { rodar, feitos }
}
const NOVA = { 'git rev-parse --show-toplevel': { ok: false, saida: 'fatal: not a git repository' }, 'git rev-parse --verify HEAD': { ok: false, saida: '' }, 'git remote get-url origin': { ok: false, saida: '' }, 'gh api user': { ok: true, saida: 'joana\n' }, 'gh api repos/': { ok: false, saida: 'Not Found' }, 'git rev-parse --abbrev-ref HEAD': { ok: true, saida: 'main\n' }, 'git ls-files': { ok: true, saida: '' } }

test('obra nova: cria o repositório local, protege, guarda a primeira versão e cria o cofre PRIVADO, nessa ordem', () => {
  const d = pasta()
  const m = maquina(NOVA)
  const r = preparar(d, { rodar: m.rodar })
  assert.equal(r.estado, 'pronta')
  assert.equal(r.repo, 'joana/barbearia')
  assert.equal(r.privado, true)
  const ordem = ['git init -b main', 'git add -A', 'git commit -m chore: estrutura inicial do projeto', 'gh repo create barbearia --private --source . --remote origin --push'].map((c) => m.feitos.indexOf(c))
  assert.ok(ordem.every((i) => i >= 0), m.feitos.join(' | '))
  assert.deepEqual([...ordem].sort((a, b) => a - b), ordem)
  assert.ok(!m.feitos.some((c) => /--public|force|--no-verify/.test(c)))
  assert.match(fs.readFileSync(path.join(d, '.gitignore'), 'utf8'), /^planilha\/$/m)
  assert.match(resposta(r), /^papelada: pronta\. Repositório joana\/barbearia \(privado\), base main\./)
})

test('o que nunca sobe: a lista entra no .gitignore sem repetir e sem apagar o que já estava', () => {
  const d = pasta()
  fs.writeFileSync(path.join(d, '.gitignore'), 'node_modules/\nmeu-rascunho/\n')
  assert.equal(garantirGitignore(d), true)
  const linhas = fs.readFileSync(path.join(d, '.gitignore'), 'utf8').split('\n')
  for (const l of ['meu-rascunho/', 'node_modules/', '.env', '.env.*', '!.env.example', '.atlas/', 'planilha/', 'arquivos-do-cliente/']) assert.equal(linhas.filter((x) => x === l).length, 1, l)
  assert.equal(garantirGitignore(d), false)
})

test('repositório de uma pasta ACIMA nunca é usado: a obra ganha o dela', () => {
  const d = pasta()
  const m = maquina({ ...NOVA, 'git rev-parse --show-toplevel': { ok: true, saida: path.dirname(d) + '\n' } })
  assert.equal(preparar(d, { rodar: m.rodar }).estado, 'pronta')
  assert.ok(m.feitos.includes('git init -b main'))
})

test('obra que já tem o cofre ligado: não cria nada e diz como está', () => {
  const d = pasta()
  const m = maquina({ 'git rev-parse --show-toplevel': { ok: true, saida: d + '\n' }, 'git remote get-url origin': { ok: true, saida: 'https://github.com/joana/barbearia.git\n' }, 'gh repo view': { ok: true, saida: '{"nameWithOwner":"joana/barbearia","visibility":"PRIVATE"}' }, 'git rev-parse --abbrev-ref HEAD': { ok: true, saida: 'main\n' }, 'git rev-parse --abbrev-ref @{u}': { ok: true, saida: 'origin/main\n' } })
  const r = preparar(d, { rodar: m.rodar })
  assert.equal(r.estado, 'pronta')
  assert.equal(r.repo, 'joana/barbearia')
  assert.ok(!m.feitos.some((c) => /^git init|^gh repo create|^git push/.test(c)))
})

test('nome repetido: NÃO cria, não mexe no que existe e devolve a pergunta pronta, com a explicação e dois nomes livres (Luiz: parar e perguntar)', () => {
  const d = pasta()
  const m = maquina({ ...NOVA, 'gh api repos/': (l) => ({ ok: /repos\/joana\/barbearia(-2)? /.test(l + ' '), saida: '' }) })
  const r = preparar(d, { rodar: m.rodar })
  assert.equal(r.estado, 'nome-repetido')
  assert.deepEqual(r.sugestoes, ['barbearia-3', 'barbearia-app'])
  assert.ok(!m.feitos.some((c) => /^gh repo create|^git push/.test(c)))
  const t = resposta(r)
  assert.match(t, /^papelada: nome repetido\. Nada foi criado no GitHub\./)
  assert.match(t, /Você já tem no seu GitHub um repositório \(o cofre onde o código fica guardado\) chamado "barbearia"/)
  assert.match(t, /Dois cofres não podem ter o mesmo nome/)
  assert.match(t, /não muda o nome do seu sistema/)
  assert.match(t, /^OPÇÃO 1: Chamar de barbearia-3 \| [^|]+ \| [^|]+ \| [^|]+ \(recomendada\)$/m)
  assert.match(t, /^OPÇÃO 2: Chamar de barbearia-app \| [^|]+ \| [^|]+ \| [^|]+$/m)
  assert.match(t, /papelada\.cjs --nome /)
})

test('com o nome que o dono escolheu, cria com esse nome', () => {
  const d = pasta()
  const m = maquina(NOVA)
  const r = preparar(d, { rodar: m.rodar, nome: 'Barbearia 3!' })
  assert.equal(r.repo, 'joana/barbearia-3')
  assert.ok(m.feitos.includes('gh repo create barbearia-3 --private --source . --remote origin --push'))
})

test('GitHub desligado: para antes de mexer e o aviso diz o que basta o dono fazer', () => {
  const d = pasta()
  const m = maquina({ 'gh auth status': { ok: false, saida: 'You are not logged into any GitHub hosts' } })
  const r = preparar(d, { rodar: m.rodar })
  assert.equal(r.estado, 'parou')
  assert.equal(r.motivo, 'github-desligado')
  assert.ok(!m.feitos.some((c) => /^git init|^git add|^gh repo create/.test(c)))
  const t = resposta(r)
  assert.match(t, /^papelada: parou\.\nAVISO AO DONO: O GitHub está desligado neste computador/)
  assert.match(t, /Basta ligar de novo na tela As contas, no botão Ligar/)
  assert.ok(!/terminal|comando|gh auth/i.test(t.split('AVISO AO DONO: ')[1].split('\n')[0]))
})

test('arquivo com segredo ou dado do cliente já guardado no histórico, sem cofre ainda: não envia', () => {
  const d = pasta()
  const m = maquina({ ...NOVA, 'git rev-parse --show-toplevel': { ok: true, saida: d + '\n' }, 'git rev-parse --verify HEAD': { ok: true, saida: 'abc' }, 'git ls-files': { ok: true, saida: '.env\nplanilha/vendas.xlsx\n' } })
  const r = preparar(d, { rodar: m.rodar })
  assert.equal(r.estado, 'falhou')
  assert.match(r.passo, /segredo|dado do cliente/)
  assert.ok(!m.feitos.some((c) => /^gh repo create|^git push/.test(c)))
  assert.match(resposta(r), /^papelada: falhou/)
  assert.match(resposta(r), /despachante/)
})

test('comando que falha no meio: diz o passo e o fim da saída, curto', () => {
  const d = pasta()
  const m = maquina({ ...NOVA, 'gh repo create': { ok: false, saida: 'x\n'.repeat(300) + 'HTTP 422: name already exists' } })
  const r = preparar(d, { rodar: m.rodar })
  assert.equal(r.estado, 'falhou')
  assert.match(r.saida, /HTTP 422/)
  assert.ok(r.saida.length <= 600)
})

test('nome do cofre: letras minúsculas, números e hífen', () => {
  assert.equal(nomeDoRepo('Açaí & Cia — nº 1'), 'acai-cia-n-1')
  assert.equal(nomeDoRepo('../..//etc'), 'etc')
  assert.equal(nomeDoRepo('   '), 'obra')
})

test('a resposta do dono pode voltar com o botão inteiro ("Chamar de barbearia-3"): o nome é só o fim', () => {
  const d = pasta()
  const m = maquina(NOVA)
  assert.equal(preparar(d, { rodar: m.rodar, nome: 'Chamar de barbearia-3' }).repo, 'joana/barbearia-3')
})

test('a pergunta do nome repetido vira botões na tela do Atlas (o leitor de opções do app entende as linhas como vieram)', () => {
  const { opcoesDaFala } = require('./construcao.cjs')
  const t = resposta({ estado: 'nome-repetido', nome: 'barbearia', login: 'joana', sugestoes: ['barbearia-2', 'barbearia-app'] })
  const fala = t.split('\n').slice(1, -1).join('\n') // o que o mestre de obras repassa: a explicação e as opções
  const ops = opcoesDaFala(fala)
  assert.equal(ops.length, 2)
  assert.equal(ops[0].rotulo, 'Chamar de barbearia-2')
  assert.equal(ops[0].recomendada, true)
  assert.equal(ops[1].rotulo, 'Chamar de barbearia-app')
})

// Luiz (10/12/2026 21h07, obra Talkin): escolheu "talkin-app", a linha recomeçou, rodou a papelada sem --nome e perguntou de novo.
test('a escolha do nome do cofre fica gravada na obra e vale mesmo quando a papelada roda de novo sem --nome', () => {
  const d = pasta()
  fs.mkdirSync(path.join(d, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(d, '.atlas', 'nome-do-cofre.json'), JSON.stringify({ nome: 'barbearia-3' }))
  const m = maquina(NOVA)
  assert.equal(preparar(d, { rodar: m.rodar }).repo, 'joana/barbearia-3')
})
