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
  fs.writeFileSync(path.join(obra, 'p.json'), JSON.stringify([{ clicar: 'Ver detalhes' }]))
  const r = await rodar([`http://127.0.0.1:${s.address().port}/`, '--passos', 'p.json'], obra)
  s.close()
  assert.equal(r.codigo, 0, r.err)
  assert.match(r.out, /Ver detalhes.*NÃO ACHEI/)
})

// Luiz (27/12/2026 09h03, FIO): a tela de entrada carregou devagar, o testador procurou o campo uma vez só e desistiu, e o Atlas disse
// "Mostrou erro" de uma tela perfeita. Como uma pessoa faria, ele espera o campo e o botão aparecerem.
test('tela que demora a mostrar o campo e o botão: espera aparecer em vez de desistir', { skip: !acharNavegador() && 'sem Edge/Chrome neste computador' }, async () => {
  const s = http.createServer((_q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(`<!doctype html><title>x</title><div id="a">Carregando</div><script>setTimeout(() => { document.getElementById('a').innerHTML = '<label>E-mail <input name="email"></label>' }, 4000); setTimeout(() => { document.getElementById('a').insertAdjacentHTML('beforeend', '<button onclick="document.title=1">Entrar</button>') }, 8000)</script>`) })
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok))
  try {
    const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
    const r = await rodar([`http://127.0.0.1:${s.address().port}/`, '--passos-json', JSON.stringify([{ escrever: { campo: 'E-mail', texto: 'a@b.c' } }, { clicar: 'Entrar' }])], obra)
    const rel = JSON.parse(fs.readFileSync(path.join(obra, r.out.match(/Relatório: (\S+)/)[1], 'relatorio.json'), 'utf8'))
    assert.deepEqual(rel.passos.map((x) => x.ok), [true, true])
  } finally { s.closeAllConnections?.(); s.close() }
})

test('servidor que só aceita o endereço no ar: sai separado, dito que não é defeito', { skip: !acharNavegador() && 'sem Edge/Chrome neste computador' }, async () => {
  const fora = http.createServer((_q, r) => { r.end('{}') }) // sem Access-Control-Allow-Origin
  await new Promise((ok) => fora.listen(0, '127.0.0.1', ok))
  const s = http.createServer((_q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(`<!doctype html><title>x</title><p>Pronto</p><script>fetch('http://127.0.0.1:${fora.address().port}/status').catch(() => {})</script>`) })
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok))
  try {
    const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
    const r = await rodar([`http://127.0.0.1:${s.address().port}/`, '--passos-json', '[{"print":"tela"}]'], obra)
    const rel = JSON.parse(fs.readFileSync(path.join(obra, r.out.match(/Relatório: (\S+)/)[1], 'relatorio.json'), 'utf8'))
    assert.deepEqual(rel.errosNaPagina, [])
    assert.equal(rel.soNoAr.length, 1)
    assert.match(r.out, /só aceita o endereço no ar.*não é defeito/)
  } finally { for (const x of [s, fora]) { x.closeAllConnections?.(); x.close() } }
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

// Luiz (07/12/2026, 05h36: "2"): o pedido de mudança fez 13 testes na tela e cada um montava o sistema de novo e abria o
// computador e depois o celular. Sem perder conferência: não monta de novo quando nada mudou, e as duas telas abrem juntas.
const obraQueConta = () => {
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-cache-'))
  fs.writeFileSync(path.join(obra, 'package.json'), JSON.stringify({ name: 'o', private: true, scripts: { build: 'node montar.js' } }))
  fs.writeFileSync(path.join(obra, 'montar.js'), "const fs=require('fs');fs.appendFileSync('vezes.log','x');fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html','<!doctype html><p>'+fs.readFileSync('src/a.txt','utf8')+'</p>')")
  fs.mkdirSync(path.join(obra, 'src'))
  fs.writeFileSync(path.join(obra, 'src', 'a.txt'), 'um')
  fs.writeFileSync(path.join(obra, '.gitignore'), 'vezes.log\ndist\n')
  require('node:child_process').execFileSync('git', ['init', '-q'], { cwd: obra })
  return obra
}
const vezes = (obra) => fs.readFileSync(path.join(obra, 'vezes.log'), 'utf8').length

test('montarObra: nada mudou desde a última montagem → não monta de novo e diz que reaproveitou', () => {
  const { montarObra } = require(HOOK)
  const obra = obraQueConta()
  const a = montarObra(obra)
  assert.equal(a.ok, true); assert.equal(!!a.reaproveitada, false)
  const b = montarObra(obra)
  assert.equal(b.ok, true); assert.equal(b.reaproveitada, true)
  assert.equal(b.pasta, path.join(obra, 'dist'))
  assert.equal(vezes(obra), 1)
})

test('montarObra: mudou um arquivo da obra → monta de novo (nunca testa versão velha)', () => {
  const { montarObra } = require(HOOK)
  const obra = obraQueConta()
  montarObra(obra)
  fs.writeFileSync(path.join(obra, 'src', 'a.txt'), 'dois')
  const b = montarObra(obra)
  assert.equal(!!b.reaproveitada, false)
  assert.equal(vezes(obra), 2)
  assert.match(fs.readFileSync(path.join(obra, 'dist', 'index.html'), 'utf8'), /dois/)
})

test('montarObra: arquivo novo, arquivo apagado ou configuração do banco diferente → monta de novo', () => {
  const { montarObra } = require(HOOK)
  const obra = obraQueConta()
  montarObra(obra)
  fs.writeFileSync(path.join(obra, 'src', 'b.txt'), 'novo')
  montarObra(obra); assert.equal(vezes(obra), 2)
  fs.rmSync(path.join(obra, 'src', 'b.txt'))
  montarObra(obra); assert.equal(vezes(obra), 3)
  montarObra(obra, { VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co' }); assert.equal(vezes(obra), 4)
  assert.equal(montarObra(obra, { VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co' }).reaproveitada, true)
})

test('montarObra: a montagem sumiu ou foi mexida por fora → monta de novo', () => {
  const { montarObra } = require(HOOK)
  const obra = obraQueConta()
  montarObra(obra)
  fs.writeFileSync(path.join(obra, 'dist', 'index.html'), '<p>mexido por fora</p>')
  montarObra(obra); assert.equal(vezes(obra), 2)
  fs.rmSync(path.join(obra, 'dist'), { recursive: true })
  montarObra(obra); assert.equal(vezes(obra), 3)
})

test('montarObra: obra sem git → monta sempre (sem como saber o que mudou, não arrisca versão velha)', () => {
  const { montarObra } = require(HOOK)
  const obra = obraQueConta()
  fs.rmSync(path.join(obra, '.git'), { recursive: true })
  montarObra(obra)
  assert.equal(!!montarObra(obra).reaproveitada, false)
  assert.equal(vezes(obra), 2)
})

test('montarObra: montagem que falhou não fica guardada como boa', () => {
  const { montarObra } = require(HOOK)
  const obra = obraQueConta()
  fs.rmSync(path.join(obra, 'src', 'a.txt'))
  assert.equal(montarObra(obra).ok, false)
  assert.equal(montarObra(obra).ok, false)
  assert.equal(vezes(obra), 2)
})

test('montarObra: a marca da montagem não guarda configuração do banco, só um resumo embaralhado', () => {
  const { montarObra } = require(HOOK)
  const obra = obraQueConta()
  montarObra(obra, { VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', VITE_SUPABASE_ANON_KEY: 'chave-publica-123' })
  const marca = fs.readFileSync(path.join(obra, '.atlas', 'ao-vivo', 'montagem.json'), 'utf8')
  assert.ok(!/abcdefghijklmnopqrst|chave-publica-123/.test(marca))
})

test('nasDuasTelas: computador e celular abrem juntos e a resposta sai na ordem de sempre (computador, depois celular)', async () => {
  const { nasDuasTelas } = require(HOOK)
  const eventos = []
  const fazer = async (celular) => { eventos.push(`ini-${celular}`); await new Promise((r) => setTimeout(r, celular ? 20 : 60)); eventos.push(`fim-${celular}`); return `tela-${celular}` }
  const r = await nasDuasTelas([false, true], fazer)
  assert.deepEqual(eventos.slice(0, 2), ['ini-false', 'ini-true'])
  assert.deepEqual(r.map((x) => x.valor), ['tela-false', 'tela-true'])
})

test('nasDuasTelas: uma tela que não abriu não esconde o resultado da outra', async () => {
  const { nasDuasTelas } = require(HOOK)
  const r = await nasDuasTelas([false, true], async (celular) => { if (!celular) throw new Error('não abriu'); return 'celular ok' })
  assert.equal(r[0].erro.message, 'não abriu')
  assert.equal(r[1].valor, 'celular ok')
})

test('carimbos: cada tela ganha uma pasta de relatório diferente, e a do celular fica por último (é o print mais recente)', () => {
  const { carimbos } = require(HOOK)
  const c = carimbos(2, new Date('2026-12-07T08:40:00.999Z'))
  assert.deepEqual(c, ['2026-12-07T08-40-00-999Z', '2026-12-07T08-40-01-000Z'])
})

test('--os-dois: os dois relatórios ficam em pastas diferentes e a saída traz computador antes do celular', { skip: !acharNavegador() && 'sem Edge/Chrome neste computador' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-duas-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Loja</title><h1>Agenda do dia</h1>')
  const r = await rodar(['--local', '--os-dois', '--passos-json', '[{"ir":"/"},{"print":"agenda"}]'], dir)
  assert.equal(r.codigo, 0, r.out)
  const pastas = [...r.out.matchAll(/Relatório: (\S+)/g)].map((m) => m[1])
  assert.equal(pastas.length, 2)
  assert.notEqual(pastas[0], pastas[1])
  assert.ok(pastas[0] < pastas[1])
  assert.ok(r.out.indexOf('(tela de celular)') > r.out.indexOf('Relatório: ' + pastas[0]))
})

// Revisão do agente fiscal (Luiz, 06/12/2026: "Aprovo os 5 e vamos de opção A", 09h36).
const semNavFiscal = !acharNavegador() && 'sem Edge/Chrome neste computador'
const PAGINA_PERIGO = `<!doctype html><html><head><title>Pedidos</title></head><body><p id="s">nada</p>
<button onclick="document.getElementById('s').textContent='APAGOU'">Apagar pedido</button>
<button onclick="document.getElementById('s').textContent='ENVIOU'">Enviar lembrete por WhatsApp</button>
<button onclick="document.getElementById('s').textContent='SALVOU'">Salvar</button></body></html>`
const servirTexto = (html) => new Promise((ok) => { const s = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html) }).listen(0, '127.0.0.1', () => ok(s)) })

// 4. O teste roda no banco de verdade do dono: nunca apagar registro real nem mandar cobrança ou mensagem a uma pessoa de verdade.
test('botão que apaga, cobra ou manda mensagem a alguém: o fiscal PARA antes de clicar e diz por quê; "Salvar" segue normal', { skip: semNavFiscal }, async () => {
  const s = await servirTexto(PAGINA_PERIGO)
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
  try {
    fs.writeFileSync(path.join(obra, 'p.json'), JSON.stringify([{ clicar: 'Apagar pedido' }, { clicar: 'Enviar lembrete por WhatsApp' }, { clicar: 'Salvar' }]))
    const r = await rodar([`http://127.0.0.1:${s.address().port}/`, '--passos', 'p.json'], obra)
    assert.match(r.out, /Passo 1: .*PAREI antes de clicar em "Apagar pedido"/)
    assert.match(r.out, /Passo 2: .*PAREI antes de clicar em "Enviar lembrete por WhatsApp"/)
    assert.match(r.out, /Passo 3: clicar em "Salvar" → ok/)
    assert.match(r.out, /SALVOU/)
    assert.ok(!/APAGOU|ENVIOU/.test(r.out))
  } finally { s.close() }
})

test('com "seguro": true (dado que a própria conta de teste criou neste teste), o clique acontece', { skip: semNavFiscal }, async () => {
  const s = await servirTexto(PAGINA_PERIGO)
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
  try {
    fs.writeFileSync(path.join(obra, 'p.json'), JSON.stringify([{ clicar: 'Apagar pedido', seguro: true }]))
    const r = await rodar([`http://127.0.0.1:${s.address().port}/`, '--passos', 'p.json'], obra)
    assert.match(r.out, /APAGOU/)
  } finally { s.close() }
})

test('quais botões são perigosos: apagar, cobrar e avisar gente de verdade; salvar, entrar, buscar e "Enviar" de formulário, não', () => {
  const { passoPerigoso } = require(HOOK)
  for (const t of ['Apagar', 'Excluir cliente', 'Remover item', 'Deletar', 'Pagar agora', 'Cobrar', 'Finalizar compra', 'Enviar lembrete', 'Enviar por WhatsApp', 'Mandar mensagem', 'Disparar e-mails', 'Cancelar agendamento', 'Estornar']) assert.equal(passoPerigoso(t), true, t)
  for (const t of ['Salvar', 'Entrar', 'Buscar', 'Enviar', 'Cancelar', 'Novo pedido', 'Fechar', 'Agendar', 'Filtrar por pagamento']) assert.equal(passoPerigoso(t), false, t)
})

// 1. Um comando só: monta o sistema, abre daqui mesmo, faz os passos e fecha. Sem servidor em segundo plano.
function obraQueMonta() {
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-local-'))
  fs.writeFileSync(path.join(obra, 'package.json'), JSON.stringify({ name: 'o', private: true, scripts: { build: 'node montar.js' } }))
  fs.writeFileSync(path.join(obra, 'montar.js'), "const fs=require('fs');fs.mkdirSync('dist/assets',{recursive:true});fs.writeFileSync('dist/index.html','<!doctype html><html><head><title>Obra local</title><script src=\"/assets/a.js\"></script></head><body><h1 id=t>inicio</h1></body></html>');fs.writeFileSync('dist/assets/a.js','document.addEventListener(\"DOMContentLoaded\",()=>{if(location.pathname===\"/agenda\")document.getElementById(\"t\").textContent=\"tela da agenda\"})')")
  return obra
}
test('--local: monta, serve a pasta montada daqui mesmo (com as rotas do sistema) e fecha tudo no fim', { skip: semNavFiscal }, async () => {
  const obra = obraQueMonta()
  fs.writeFileSync(path.join(obra, 'p.json'), JSON.stringify([{ ir: '/agenda' }]))
  const r = await rodar(['--local', '--passos', 'p.json'], obra)
  assert.equal(r.codigo, 0, r.out + r.err)
  assert.match(r.out, /Sistema ao vivo: http:\/\/127\.0\.0\.1:\d+/)
  assert.match(r.out, /Passo 1: ir para \/agenda → ok/)
  assert.match(r.out, /tela da agenda/)
  assert.match(r.out, /Erros na página: 0/)
})

test('--local: se o sistema não monta, diz que é defeito da obra (com o fim da saída) e não abre navegador', async () => {
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-local-'))
  fs.writeFileSync(path.join(obra, 'package.json'), JSON.stringify({ name: 'o', private: true, scripts: { build: 'node -e "console.error(\'erro TS2304 no arquivo x\');process.exit(1)"' } }))
  const r = await rodar(['--local'], obra)
  assert.notEqual(r.codigo, 0)
  assert.match(r.out, /O sistema não montou/)
  assert.match(r.out, /TS2304/)
  assert.ok(!/NÃO DEU PARA ABRIR/.test(r.out))
})

// 5. Sempre nos dois tamanhos, numa chamada só.
test('--os-dois: confere no computador e em tela de celular na mesma chamada (monta uma vez só)', { skip: semNavFiscal }, async () => {
  const obra = obraQueMonta()
  const r = await rodar(['--local', '--os-dois'], obra)
  assert.equal(r.codigo, 0, r.out + r.err)
  assert.equal((r.out.match(/^Sistema ao vivo: /gm) || []).length, 2)
  assert.equal((r.out.match(/\(tela de celular\)/g) || []).length, 1)
})

// 2. O "antes" e o "depois" fazem exatamente os mesmos passos.
test('--pedido: os passos do "antes" ficam guardados e o "depois" repete os mesmos sem precisar escrever de novo', { skip: semNavFiscal }, async () => {
  const s = await servirTexto(PAGINA_PERIGO)
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
  try {
    const url = `http://127.0.0.1:${s.address().port}/`
    fs.writeFileSync(path.join(obra, 'p.json'), JSON.stringify([{ clicar: 'Salvar' }]))
    const antes = await rodar([url, '--passos', 'p.json', '--pedido', 'p007', '--momento', 'reproduzir'], obra)
    assert.match(antes.out, /Passos guardados para o "depois"/)
    fs.rmSync(path.join(obra, 'p.json'))
    const depois = await rodar([url, '--pedido', 'p007', '--momento', 'confirmar'], obra)
    assert.match(depois.out, /Mesmos passos do "antes": sim/)
    assert.match(depois.out, /Passo 1: clicar em "Salvar" → ok/)
    fs.writeFileSync(path.join(obra, 'outro.json'), JSON.stringify([{ clicar: 'Buscar' }]))
    const diferente = await rodar([url, '--passos', 'outro.json', '--pedido', 'p007', '--momento', 'confirmar'], obra)
    assert.match(diferente.out, /ATENÇÃO: os passos do "depois" são diferentes dos do "antes"/)
    const semAntes = await rodar([url, '--pedido', '../x', '--momento', 'confirmar'], obra)
    assert.match(semAntes.out, /pedido inválido/i)
  } finally { s.close() }
})

// 06/12/2026 (teste pago das 13h45): o qa e o fiscal escreviam o arquivo de passos com "echo > arquivo && node …" e a obra NEGAVA o
// comando (só comando simples é liberado). Resultado: nenhum teste na tela. Agora os passos vão na própria linha do comando.
test('--passos-json: os passos vão na própria linha do comando, sem arquivo (um comando simples, que a obra libera)', { skip: semNavFiscal }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-json-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Loja</title><h1>Agenda do dia</h1>')
  const r = await rodar(['--local', '--os-dois', '--passos-json', '[{"ir":"/"},{"print":"agenda"}]'], dir)
  assert.equal(r.codigo, 0, r.out)
  assert.match(r.out, /Passo 1: ir para \//)
  assert.equal((r.out.match(/Relatório: /g) || []).length, 2)
})

test('--passos-json com --pedido e --momento reproduzir: guarda os passos para o "depois", igual ao arquivo', { skip: semNavFiscal }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-json-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Loja</title><h1>Agenda</h1>')
  const antes = await rodar(['--local', '--passos-json', '[{"esperar":50}]', '--pedido', 'p007', '--momento', 'reproduzir'], dir)
  assert.equal(antes.codigo, 0, antes.out)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, '.atlas', 'ao-vivo', 'passos-p007.json'), 'utf8')), [{ esperar: 50 }])
  const depois = await rodar(['--local', '--pedido', 'p007', '--momento', 'confirmar'], dir)
  assert.match(depois.out, /Mesmos passos do "antes": sim/)
})

// 07/12/2026 (teste pago das 21h18 de 06/12): em pedido de MUDANÇA o fiscal confere só depois, então não existe "antes".
// A frase antiga ("Não achei os passos do antes… diga isso no resultado") soava como falha e o fiscal foi chamado duas vezes.
test('--momento confirmar sem "antes" guardado e com passos: é o normal do pedido de mudança, sem frase de falha', { skip: semNavFiscal }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-mud-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Loja</title><h1>Agenda</h1>')
  const r = await rodar(['--local', '--passos-json', '[{"esperar":50}]', '--pedido', 'p001', '--momento', 'confirmar'], dir)
  assert.equal(r.codigo, 0, r.out)
  assert.doesNotMatch(r.out, /Não achei os passos/)
  assert.match(r.out, /Pedido de mudança: não houve conferência antes, valem os passos escritos agora\./)
})

test('--momento confirmar sem "antes" guardado e SEM passos: não abre nada e diz como escrever os passos', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-mud-'))
  const r = await rodar(['--local', '--pedido', 'p001', '--momento', 'confirmar'], dir)
  assert.equal(r.codigo, 2, r.out)
  assert.match(r.out, /Faltam os passos: este pedido não tem passos guardados\. Escreva com --passos-json/)
})

test('--passos-json que não é uma lista em JSON: diz o que fazer e não abre nada', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-json-'))
  const r = await rodar(['--local', '--passos-json', '{ir: /}'], dir)
  assert.equal(r.codigo, 2)
  assert.match(r.out, /--passos-json precisa ser uma lista em JSON/)
})

test('--help (ou -h): mostra como usar em um comando só e não abre nada', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-json-'))
  const r = await rodar(['--help'], dir)
  assert.equal(r.codigo, 0)
  assert.match(r.out, /--passos-json/)
  assert.match(r.out, /um comando só/)
  assert.doesNotMatch(r.out, /Sem endereço válido/)
})

// Pente-fino de 06/12/2026: a montagem do "--local" recebe as configurações públicas do banco (senão a tela com login não abre).
test('montarObra: as configurações públicas chegam à montagem e nada é gravado em arquivo', () => {
  const { montarObra } = require(HOOK)
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-env-'))
  fs.writeFileSync(path.join(obra, 'package.json'), JSON.stringify({ name: 'o', private: true, scripts: { build: 'node montar.js' } }))
  fs.writeFileSync(path.join(obra, 'montar.js'), "const fs=require('fs');fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html','<!doctype html><p>'+(process.env.VITE_SUPABASE_URL||'SEM BANCO')+'</p>')")
  assert.equal(montarObra(obra).ok, true)
  assert.match(fs.readFileSync(path.join(obra, 'dist', 'index.html'), 'utf8'), /SEM BANCO/)
  assert.equal(montarObra(obra, { VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co' }).ok, true)
  assert.match(fs.readFileSync(path.join(obra, 'dist', 'index.html'), 'utf8'), /abcdefghijklmnopqrst\.supabase\.co/)
  assert.deepEqual(fs.readdirSync(obra).filter((n) => n.startsWith('.env')), [])
})

test('--local numa obra que ainda não foi ao ar: avisa em frase pronta que as telas com login não abrem agora (não é defeito)', { skip: semNavFiscal }, async () => {
  const obra = obraQueMonta()
  const r = await rodar(['--local', '--passos-json', '[{"esperar":50}]'], obra)
  assert.equal(r.codigo, 0, r.out + r.err)
  assert.match(r.out, /SEM BANCO AINDA: esta obra ainda não foi colocada no ar/)
  assert.match(r.out, /não é defeito/)
})

// Teste pago de 06/12/2026 (15h15): {"ir":"/"} respondia "NÃO ACHEI o que fazer", embora a tela inicial abrisse.
test('{"ir":"/"} abre a tela inicial do próprio sistema (não é passo falho)', { skip: semNavFiscal }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-raiz-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Loja</title><h1>Entrar</h1>')
  const r = await rodar(['--local', '--passos-json', '[{"ir":"/"},{"ir":"/agenda?dia=1"}]'], dir)
  assert.match(r.out, /Passo 1: ir para \/ → ok/)
  assert.match(r.out, /Passo 2: ir para \/agenda\?dia=1 → ok/)
  assert.doesNotMatch(r.out, /NÃO ACHEI/)
})

// Banco de amostra (Luiz, 06/12/2026, 16h29): antes de a obra ir ao ar, o "--local" monta o sistema com os registros de exemplo
// e a conta de teste do papel vira a conta de amostra; o qa passa a ver as telas de dentro, não só a entrada.
function obraComAmostra() {
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-amostra-'))
  fs.mkdirSync(path.join(obra, 'src', 'lib'), { recursive: true })
  fs.writeFileSync(path.join(obra, 'src', 'lib', 'amostra.ts'), 'export function criarBancoDeAmostra() {}\n')
  fs.writeFileSync(path.join(obra, 'src', 'lib', 'supabase.ts'), "const amostra = import.meta.env.VITE_ATLAS_AMOSTRA === '1'\n")
  fs.writeFileSync(path.join(obra, 'package.json'), JSON.stringify({ name: 'o', private: true, scripts: { build: 'node montar.js' } }))
  // "Sistema" de mentira: com a amostra ligada, a entrada aceita a conta de amostra e mostra a agenda; sem ela, diz "Sem banco".
  const pagina = "<!doctype html><html><head><title>Obra</title></head><body><h1 id=t></h1><div id=f><label>E-mail<input aria-label='E-mail' id=e></label><label>Senha<input aria-label='Senha' id=s type=password></label><button id=b>Entrar</button></div><script>var A=__AMOSTRA__;document.getElementById('t').textContent=A?'Entrar':'Sem banco';if(!A)document.getElementById('f').remove();else document.getElementById('b').onclick=function(){var e=document.getElementById('e').value,s=document.getElementById('s').value;var m=e.split('@');if(m[1]==='amostra.test'&&s==='amostra-atlas'){document.getElementById('t').textContent='Agenda do dia ('+m[0]+')';document.getElementById('f').remove()}else{document.getElementById('t').textContent='E-mail ou senha errados'}}</script></body></html>"
  fs.writeFileSync(path.join(obra, 'montar.js'), `const fs=require('fs');fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html',${JSON.stringify(pagina)}.replace('__AMOSTRA__',process.env.VITE_ATLAS_AMOSTRA==='1'?'true':'false'))`)
  return obra
}
const PASSOS_DONO = '[{"escrever":{"campo":"E-mail","conta":"dono"}},{"escrever":{"campo":"Senha","senhaDa":"dono"}},{"clicar":"Entrar"},{"esperar":300}]'

test('obra com banco de amostra que ainda não foi ao ar: o --local liga a amostra e a conta de teste entra de verdade', { skip: semNavFiscal }, async () => {
  const obra = obraComAmostra()
  const r = await rodar(['--local', '--passos-json', PASSOS_DONO], obra)
  assert.equal(r.codigo, 0, r.out + r.err)
  assert.match(r.out, /AMOSTRA: esta obra ainda não foi colocada no ar/)
  assert.match(r.out, /registros de exemplo/)
  assert.doesNotMatch(r.out, /SEM BANCO AINDA/)
  assert.match(r.out, /conta de teste "dono" \(dono@amostra\.test\)/)
  assert.match(r.out, /Agenda do dia \(dono\)/)
  assert.doesNotMatch(r.out + r.err, /amostra-atlas/, 'a senha da amostra não aparece na saída')
})

test('obra SEM banco de amostra (fundação antiga) que ainda não foi ao ar: continua o aviso SEM BANCO AINDA', { skip: semNavFiscal }, async () => {
  const obra = obraComAmostra()
  fs.rmSync(path.join(obra, 'src', 'lib', 'amostra.ts'))
  const r = await rodar(['--local', '--passos-json', '[{"esperar":50}]'], obra)
  assert.match(r.out, /SEM BANCO AINDA/)
  assert.match(r.out, /Sem banco/)
  assert.doesNotMatch(r.out, /AMOSTRA: esta obra/)
})

test('a senha da conta de amostra é a mesma no teste na tela e na fundação', () => {
  const peca = fs.readFileSync(path.join(__dirname, 'fundacao-pecas', 'amostra.ts'), 'utf8')
  const hook = fs.readFileSync(HOOK, 'utf8')
  const daPeca = /SENHA_DA_AMOSTRA = '([^']+)'/.exec(peca)[1]
  assert.equal(/SENHA_DA_AMOSTRA = '([^']+)'/.exec(hook)[1], daPeca)
})
