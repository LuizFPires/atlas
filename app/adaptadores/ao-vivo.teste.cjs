// node --test app/adaptadores/ao-vivo.teste.cjs — Luiz (01/12/2026): a construção não abria navegador nenhum, então "repetir o passo
// do cliente no sistema de verdade" não tinha como acontecer (caso do Rafael: miniaturas em branco só com dados reais). O kit ganha
// .claude/hooks/ao-vivo.cjs: abre o sistema num navegador de verdade (Edge/Chrome do computador, perfil novo e vazio), faz os passos
// e conta o que quebrou: erros na página, chamadas com erro, imagens que não carregaram, e um print.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
const { execFile } = require('node:child_process')

const HOOK = path.join(__dirname, '..', '..', '.claude', 'hooks', 'ao-vivo.cjs')
const { acharNavegador } = require(HOOK)

const PAGINA = `<!doctype html><html><head><title>Banco de imagens</title></head><body>
<input placeholder="Buscar desenhos"><button onclick="buscar()">Buscar</button><div id="r"></div>
<script>
console.error('falhou ao montar a galeria')
function buscar(){ const t=document.querySelector('input').value
  fetch('/api/miniatura?u=thumb').then(r=>{ document.getElementById('r').innerHTML='<p>Resultados para '+t+'</p><img src="/api/miniatura?u=thumb" alt="mini">' }) }
</script></body></html>`

function servidor() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      if (req.url.startsWith('/api/miniatura')) { res.writeHead(400, { 'content-type': 'application/json' }); res.end('{"erro":"endereco"}'); return }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(PAGINA)
    }).listen(0, '127.0.0.1', () => ok(s))
  })
}
const rodar = (args, cwd) => new Promise((ok) => execFile(process.execPath, [HOOK, ...args], { cwd, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd }, timeout: 120_000 }, (e, out, err) => ok({ codigo: e ? e.code : 0, out, err })))

test('abre o sistema, faz os passos do cliente e conta o que quebrou (erro na página, chamada 400, imagem em branco) com print', { skip: !acharNavegador() && 'sem Edge/Chrome neste computador' }, async () => {
  const s = await servidor()
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
  fs.writeFileSync(path.join(obra, 'passos.json'), JSON.stringify([{ escrever: { campo: 'Buscar desenhos', texto: 'cachorro' } }, { clicar: 'Buscar' }, { esperar: 1500 }]))
  const r = await rodar([`http://127.0.0.1:${s.address().port}/`, '--passos', 'passos.json'], obra)
  s.close()
  assert.equal(r.codigo, 0, r.err)
  assert.match(r.out, /Resultados para cachorro/)
  assert.match(r.out, /falhou ao montar a galeria/)
  assert.match(r.out, /400 .*\/api\/miniatura/)
  assert.match(r.out, /Imagens que não carregaram: 1/)
  const dir = r.out.match(/Relatório: (\S+)/)[1]
  const rel = JSON.parse(fs.readFileSync(path.join(obra, dir, 'relatorio.json'), 'utf8'))
  assert.equal(rel.passos.every((p) => p.ok), true)
  assert.ok(fs.statSync(path.join(obra, dir, 'tela-final.png')).size > 1000)
})

test('passo que não acha o botão diz qual foi, sem travar', { skip: !acharNavegador() && 'sem Edge/Chrome neste computador' }, async () => {
  const s = await servidor()
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
  fs.writeFileSync(path.join(obra, 'p.json'), JSON.stringify([{ clicar: 'Comprar agora' }]))
  const r = await rodar([`http://127.0.0.1:${s.address().port}/`, '--passos', 'p.json'], obra)
  s.close()
  assert.equal(r.codigo, 0, r.err)
  assert.match(r.out, /Comprar agora.*NÃO ACHEI/)
})

test('sem endereço válido, explica e não abre nada', async () => {
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
  const r = await rodar(['file:///etc/passwd'], obra)
  assert.notEqual(r.codigo, 0)
  assert.match(r.out + r.err, /endereço/i)
})

// Guilherme (03/12/2026): a linha pediu "credenciais de teste" ao cliente. Agora o passo diz QUAL conta de teste usar e o ao-vivo
// cria a conta na hora (contas-teste.cjs), digita e-mail e senha, e apaga no fim. A senha não sai no resumo nem no relatório.
test('entra com conta de teste criada na hora, sem mostrar a senha, e apaga a conta no fim', { skip: !acharNavegador() && 'sem Edge/Chrome neste computador' }, async () => {
  const { vistoria, resumo } = require(HOOK)
  const SENHA = 'Senha-Secreta-De-Teste-123'
  const LOGIN = `<!doctype html><html><body><input placeholder="E-mail"><input type="password" placeholder="Senha">
<button onclick="entrar()">Entrar</button><p id="r"></p><script>
function entrar(){ const [e,s]=document.querySelectorAll('input'); document.getElementById('r').textContent = s.value==='${SENHA}' ? 'Painel do gestor: '+e.value : 'Senha errada' }
</script></body></html>`
  const s = await new Promise((ok) => { const x = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(LOGIN) }).listen(0, '127.0.0.1', () => ok(x)) })
  const pedidos = []; let apagou = 0
  const criarContas = async (papeis) => { pedidos.push(papeis); return { contas: { gestor: { email: 'teste-atlas-gestor-abc123@example.com', senha: SENHA } }, apagar: async () => { apagou++; return [] } } }
  const r = await vistoria(`http://127.0.0.1:${s.address().port}/`, [
    { escrever: { campo: 'E-mail', conta: 'gestor' } }, { escrever: { campo: 'Senha', senhaDa: 'gestor' } }, { clicar: 'Entrar' },
  ], { criarContas })
  s.close()
  const txt = resumo(r)
  assert.deepEqual(pedidos, [['gestor']])
  assert.equal(apagou, 1)
  assert.match(txt, /Painel do gestor: teste-atlas-gestor-abc123@example\.com/)
  assert.match(txt, /senha da conta de teste "gestor"/)
  assert.doesNotMatch(txt, new RegExp(SENHA))
  assert.doesNotMatch(JSON.stringify(r.rel), new RegExp(SENHA))
})

test('sem como criar a conta de teste: diz o motivo e manda seguir sem pedir login ao cliente', { skip: !acharNavegador() && 'sem Edge/Chrome neste computador' }, async () => {
  const { vistoria, resumo } = require(HOOK)
  const s = await servidor()
  const criarContas = async () => { throw new Error('A obra ainda não tem banco publicado (faça o Colocar no ar): sem banco, não há onde criar a conta de teste.') }
  const r = await vistoria(`http://127.0.0.1:${s.address().port}/`, [{ escrever: { campo: 'Buscar desenhos', conta: 'gestor' } }], { criarContas })
  s.close()
  const txt = resumo(r)
  assert.match(txt, /ainda não tem banco publicado/)
  assert.match(txt, /nunca peça login ao cliente/i)
})

// 10ª rodada do teste de verdade (03/12/2026): para conferir a mudança no computador a linha juntou "(npx vite preview &) ; sleep 3;
// node ao-vivo.cjs ..." num comando só, que o Atlas nega, e o pedido do cliente travou em 75%. Agora o servidor sobe sozinho em
// segundo plano (ferramenta do Bash) e o ao-vivo ESPERA o endereço local responder (até 60 s), sem "sleep".
test('endereço local que ainda está subindo: espera responder em vez de falhar', { skip: !acharNavegador() && 'sem Edge/Chrome neste computador' }, async () => {
  const porta = await new Promise((ok) => { const t = http.createServer().listen(0, '127.0.0.1', () => { const p = t.address().port; t.close(() => ok(p)) }) })
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
  let s
  setTimeout(() => { s = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end('<!doctype html><title>Agenda</title><p>Agenda do dia</p>') }).listen(porta, '127.0.0.1') }, 4000)
  const r = await rodar([`http://127.0.0.1:${porta}/`], obra)
  s && s.close()
  assert.equal(r.codigo, 0, r.out + r.err)
  assert.match(r.out, /Agenda do dia/)
})

// Luiz (06/12/2026, revisão do agente qa): quando o navegador não abre, a obra segue, mas o dono precisa ler o que houve, o que o
// Atlas já está fazendo e o que basta ele fazer ("não estou conseguindo abrir o navegador. Basta isso para eu avançar").
test('sem Edge nem Chrome: a falha vem marcada e o aviso ao dono diz o que basta fazer, sem parar a obra', async () => {
  const { vistoria, avisoDeNaoAbriu } = require(HOOK)
  let erro = null
  try { await vistoria('http://localhost:1', [], { navegador: null }) } catch (e) { erro = e }
  assert.equal(erro && erro.codigo, 'sem-navegador')
  const t = avisoDeNaoAbriu(erro)
  assert.match(t, /^NÃO DEU PARA ABRIR: sem-navegador\nAVISO AO DONO: /)
  const aviso = t.split('AVISO AO DONO: ')[1].split('\n')[0]
  assert.match(aviso, /^Não estou conseguindo abrir o navegador para testar o seu sistema na tela/)
  assert.match(aviso, /A obra não parou/)
  assert.match(aviso, /Basta instalar o Google Chrome/)
  assert.match(aviso, /google\.com\/chrome/)
  assert.match(aviso, /tento de novo sozinho/)
  assert.ok(aviso.length < 420)
  assert.ok(!/abra o notebook|suporte|atendente|terminal|comando/i.test(aviso))
})

test('navegador existe mas não abriu desta vez: o dono não precisa fazer nada, e o aviso diz isso', () => {
  const { avisoDeNaoAbriu } = require(HOOK)
  const t = avisoDeNaoAbriu(new Error('connect ECONNREFUSED 127.0.0.1:9222'))
  assert.match(t, /^NÃO DEU PARA ABRIR: navegador-nao-abriu\nAVISO AO DONO: /)
  const aviso = t.split('AVISO AO DONO: ')[1].split('\n')[0]
  assert.match(aviso, /Você não precisa fazer nada/)
  assert.match(aviso, /A obra não parou/)
  assert.match(aviso, /tento de novo sozinho/)
  assert.ok(!/ECONNREFUSED/.test(aviso))
  assert.match(t, /PARA A LINHA: connect ECONNREFUSED/)
})
