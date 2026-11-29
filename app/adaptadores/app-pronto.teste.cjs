'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarObras } = require('./obras.cjs')
const { criarAppPronto } = require('./app-pronto.cjs')

const ARQUIVOS = [
  { caminho: 'src/App.tsx', conteudo: '// aviso\nexport default 1\n' },
  { caminho: 'PLAN.md', conteudo: '# Plano\n- [x] Agenda\n' },
  { caminho: 'public/icone.png', conteudo: Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64'), base64: true },
  { caminho: 'CLAUDE.md', conteudo: 'instrução que não pode ficar' },
  { caminho: '.claude/agents/x.md', conteudo: 'kit' },
]

function montar({ resposta = { status: 200, corpo: JSON.stringify({ segmento: 'barbearia', marca_dagua: 'm1', arquivos: ARQUIVOS }) }, cofre = JSON.stringify({ token: 'tok', email: 'ana@loja.com', nome: 'Ana' }) } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-pronto-'))
  const chamadas = []
  const servidor = { postar: async (rota, corpo, cab) => { chamadas.push({ rota, corpo, cab }); if (resposta instanceof Error) throw resposta; return resposta } }
  const p = criarAppPronto({ raiz, obras: criarObras({ raiz }), servidor, cofre: { ler: async () => cofre }, hash: () => 'a'.repeat(64) })
  return { raiz, p, chamadas }
}

test('monta o app pronto como obra nova: pede ao servidor com a credencial e grava os arquivos (imagem em binário)', async () => {
  const { raiz, p, chamadas } = montar()
  const r = await p.montar('barbearia', 'Barbearia do Zé')
  assert.deepEqual(r, { pasta: 'barbearia-do-ze', nome: 'Barbearia do Zé' })
  assert.deepEqual(chamadas[0].rota, '/apps-prontos/entregar')
  assert.deepEqual(chamadas[0].corpo, { email: 'ana@loja.com', computador_hash: 'a'.repeat(64), segmento: 'barbearia' })
  assert.equal(chamadas[0].cab['X-Atlas-Dispositivo'], 'tok')
  assert.equal(fs.readFileSync(path.join(raiz, 'barbearia-do-ze', 'src', 'App.tsx'), 'utf8'), '// aviso\nexport default 1\n')
  assert.deepEqual([...fs.readFileSync(path.join(raiz, 'barbearia-do-ze', 'public', 'icone.png'))], [0x89, 0x50, 0x4e, 0x47])
})

test('instruções de agente (CLAUDE.md, .claude) nunca entram na obra: o kit vem por obra', async () => {
  const { raiz, p } = montar()
  await p.montar('barbearia', 'Zé')
  assert.equal(fs.existsSync(path.join(raiz, 'ze', 'CLAUDE.md')), false)
  assert.equal(fs.existsSync(path.join(raiz, 'ze', '.claude')), false)
})

test('nome repetido vira outra pasta; caminho perigoso recusa tudo e não deixa pasta pela metade', async () => {
  const { raiz, p } = montar()
  await p.montar('barbearia', 'Zé')
  assert.equal((await p.montar('barbearia', 'Zé')).pasta, 'ze-2')
  for (const caminho of ['../fora.txt', '/abs.txt', 'a\\b.txt', 'C:/x.txt']) {
    const m = montar({ resposta: { status: 200, corpo: JSON.stringify({ arquivos: [{ caminho: 'ok.txt', conteudo: '1' }, { caminho, conteudo: 'x' }] }) } })
    await assert.rejects(() => m.p.montar('barbearia', 'Ruim'), /app-invalido/)
    assert.deepEqual(fs.readdirSync(m.raiz), [])
  }
  assert.ok(fs.existsSync(path.join(raiz, 'ze')))
})

test('recusa do servidor vira a mensagem dele; sem ativação, sem internet', async () => {
  const em = montar({ resposta: { status: 409, corpo: JSON.stringify({ erro: 'app_em_preparo', mensagem: 'Este app pronto ainda está sendo preparado.' }) } })
  await assert.rejects(() => em.p.montar('barbearia', 'Zé'), /ainda está sendo preparado/)
  assert.deepEqual(fs.readdirSync(em.raiz), [])
  await assert.rejects(() => montar({ cofre: null }).p.montar('barbearia', 'Zé'), /nao-ativado/)
  await assert.rejects(() => montar({ resposta: new Error('sem-conexao') }).p.montar('barbearia', 'Zé'), /sem-conexao/)
  await assert.rejects(() => montar().p.montar('loterica', 'Zé'), /segmento-invalido/)
})

test('mandar a obra para a prateleira: rascunho, cada arquivo (imagem em base64) e publicar; segredo, agente e ligação com o ar ficam de fora', async () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-envio-'))
  const g = (c, v) => { const f = path.join(raiz, 'barbearia', ...c.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, v) }
  g('src/App.tsx', 'export default 1'); g('public/icone.png', Buffer.from([0x89, 0x50])); g('PLAN.md', '# p')
  g('CLAUDE.md', 'x'); g('.claude/agents/a.md', 'x'); g('.env', 'SEGREDO=1'); g('.env.local', 'x'); g('.vercel/project.json', '{}'); g('.atlas/no-ar.json', '{}'); g('node_modules/a/index.js', 'x'); g('dist/index.html', 'x'); g('.git/HEAD', 'x')
  const chamadas = []
  const servidor = { postar: async (rota, corpo) => { chamadas.push({ rota, corpo }); return { status: 200, corpo: JSON.stringify(rota.endsWith('publicar') ? { segmento: 'barbearia', arquivos: 3 } : { ok: true }) } } }
  const p = criarAppPronto({ raiz, obras: criarObras({ raiz }), servidor, cofre: { ler: async () => JSON.stringify({ token: 'tok', email: 'luiz@x.com' }) }, hash: () => 'a'.repeat(64) })
  const r = await p.enviarParaPrateleira('barbearia', 'barbearia')
  assert.deepEqual(r, { segmento: 'barbearia', arquivos: 3 })
  assert.equal(chamadas[0].rota, '/apps-prontos/envio/iniciar')
  assert.equal(chamadas.at(-1).rota, '/apps-prontos/envio/publicar')
  const enviados = chamadas.filter((c) => c.rota === '/apps-prontos/envio/arquivo').map((c) => [c.corpo.caminho, c.corpo.base64])
  assert.deepEqual(enviados.sort(), [['PLAN.md', false], ['public/icone.png', true], ['src/App.tsx', false]])
  assert.ok(chamadas.every((c) => c.corpo.segmento === 'barbearia' && c.corpo.computador_hash === 'a'.repeat(64)))
})

test('mandar para a prateleira: recusa do servidor (não é o administrador) vira a frase dele e nada é publicado', async () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-envio-'))
  fs.mkdirSync(path.join(raiz, 'b')); fs.writeFileSync(path.join(raiz, 'b', 'a.ts'), 'x')
  const chamadas = []
  const servidor = { postar: async (rota) => { chamadas.push(rota); return { status: 403, corpo: JSON.stringify({ erro: 'so_admin', mensagem: 'Só o administrador do Atlas manda apps para a prateleira.' }) } } }
  const p = criarAppPronto({ raiz, obras: criarObras({ raiz }), servidor, cofre: { ler: async () => JSON.stringify({ token: 'tok', email: 'x@x.com' }) }, hash: () => 'a'.repeat(64) })
  await assert.rejects(() => p.enviarParaPrateleira('b', 'barbearia'), /Só o administrador/)
  assert.deepEqual(chamadas, ['/apps-prontos/envio/iniciar'])
})
