// node --test app/adaptadores/conferir-dono.teste.cjs
// Guilherme, 04/12/2026: dono do sistema dele, trancado para fora ("Falta ativar o seu cadastro... peça ao dono"), e o Atlas
// tinha dito "resolvido". Luiz, no mesmo dia: "1. Sim" para o próprio Atlas, depois de publicar, entrar no sistema no ar como
// o dono e reprovar se ele não chegar ao painel.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { conferirDono, lerResultado } = require('./conferir-dono.cjs')

const UUID = '11111111-2222-3333-4444-555555555555'
function montar({ html, passos = [true, false, true, true, true], criar = { status: 200, id: UUID }, capturarErro = null } = {}) {
  const chamadas = []
  const authSupabase = async (ref, metodo, caminho, corpo) => {
    chamadas.push({ metodo, caminho, corpo })
    if (metodo === 'POST') { if (criar.status !== 200) throw new Error('auth-' + criar.status); return { id: criar.id, email: corpo.email } }
    if (metodo === 'GET') return { users: [] }
    return {}
  }
  const vistos = []
  const capturar = async (a) => { vistos.push(a); if (capturarErro) throw new Error(capturarErro); return { html, passos, endereco: a.url } }
  return { chamadas, vistos, rodar: () => conferirDono({ ref: 'abcdefghij1234567890', secreta: 'chave-secreta', endereco: 'https://ponto.vercel.app', authSupabase, capturar }) }
}

test('o dono chega ao painel (marca data-atlas="painel-dono"): entrou; a conta de teste nasce só com o papel dono e é apagada no fim', async () => {
  const m = montar({ html: '<html><body><main data-atlas="painel-dono"><h1>Painel</h1></main></body></html>' })
  assert.deepEqual(await m.rodar(), { resultado: 'entrou', detalhe: '' })
  const criou = m.chamadas.find((c) => c.metodo === 'POST')
  assert.match(criou.corpo.email, /^teste-atlas-dono-[0-9a-f]{6}@example\.com$/)
  assert.deepEqual(criou.corpo.app_metadata, { papel: 'dono', role: 'dono', atlas_teste: true })
  assert.equal(criou.corpo.email_confirm, true)
  assert.ok(criou.corpo.password.length >= 24)
  assert.equal(m.chamadas.at(-1).metodo, 'DELETE')
  assert.equal(m.chamadas.at(-1).caminho, `/auth/v1/admin/users/${UUID}`)
  // entra pela tela de verdade, com o e-mail e a senha da conta de teste
  const passos = m.vistos[0].passos
  assert.equal(m.vistos[0].url, 'https://ponto.vercel.app')
  assert.equal(passos[0].escrever.texto, criou.corpo.email)
  assert.ok(passos.some((p) => p.escrever && p.escrever.campo === 'Senha' && p.escrever.texto === criou.corpo.password))
  assert.ok(passos.some((p) => p.clicar === 'Entrar'))
})

test('o caso do Guilherme: o dono entra e vê "Falta ativar o seu cadastro... peça ao dono" = trancado, com a frase que ele viu', async () => {
  const m = montar({ html: '<html><body><div><b>Falta ativar o seu cadastro</b><p>Para ver o seu dia e o seu histórico, o gestor precisa ativar o seu cadastro de funcionário. Fale com ele. Se você é administrador ou gestor, peça ao dono (administrador master) para liberar o seu acesso em Liberar acessos.</p></div></body></html>' })
  const r = await m.rodar()
  assert.equal(r.resultado, 'trancado')
  assert.match(r.detalhe, /Falta ativar o seu cadastro/)
  assert.ok(r.detalhe.length <= 300)
  assert.equal(m.chamadas.at(-1).metodo, 'DELETE') // apaga a conta de teste mesmo reprovando
})

test('outras frases de beco sem saída também reprovam', () => {
  for (const frase of ['Aguardando liberação do administrador', 'Seu acesso ainda não foi liberado', 'Você não tem permissão para ver esta página', 'Acesso negado', 'Peça ao administrador para liberar', 'Conta pendente de aprovação'])
    assert.equal(lerResultado({ html: `<body><p>${frase}</p></body>`, passos: [true, false, true, true, true] }).resultado, 'trancado', frase)
})

// João, 21/12/2026 15h53: o dono entrou e viu "Essa conta não tem acesso ao sistema, fale com o dono"; a conferência deixou passar.
test('o caso do João: "essa conta não tem acesso ao sistema, fale com o dono" e frases parecidas reprovam', () => {
  for (const frase of ['Essa conta não tem acesso ao sistema, fale com o dono', 'Você não tem acesso a esta área', 'Conta sem acesso. Procure o administrador.', 'Entre em contato com o responsável para liberar', 'Usuário não autorizado', 'Fale com o gestor'])
    assert.equal(lerResultado({ html: `<body><p>${frase}</p></body>`, passos: [true, false, true, true, true] }).resultado, 'trancado', frase)
})

test('entrou e não achei beco sem saída, mas o sistema é antigo (sem a marca): passa, anotando que foi sem a marca', async () => {
  const m = montar({ html: '<html><body><h1>Bem-vindo</h1><nav>Funcionários · Relatórios</nav></body></html>' })
  assert.deepEqual(await m.rodar(), { resultado: 'entrou', detalhe: 'sem-marca' })
})

test('não deu para conferir (sem tela de entrada, continuou na tela de senha, navegador não abriu, banco recusou a conta): nunca reprova por isso', async () => {
  assert.deepEqual(await montar({ html: '<body>Site institucional</body>', passos: [false, false, false, false, true] }).rodar(), { resultado: 'nao-conferiu', detalhe: 'sem-tela-de-entrada' })
  assert.deepEqual(await montar({ html: '<body><form><input type="email"><input type="password"><button>Entrar</button></form></body>' }).rodar(), { resultado: 'nao-conferiu', detalhe: 'nao-entrou' })
  const semNav = montar({ html: '', capturarErro: 'sem-navegador' })
  assert.deepEqual(await semNav.rodar(), { resultado: 'nao-conferiu', detalhe: 'sem-navegador' })
  assert.equal(semNav.chamadas.at(-1).metodo, 'DELETE')
  const recusou = montar({ html: '', criar: { status: 422 } })
  assert.deepEqual(await recusou.rodar(), { resultado: 'nao-conferiu', detalhe: 'conta-de-teste' })
  assert.equal(recusou.vistos.length, 0)
})

test('painel de verdade com "aguardando aprovação" no meio de muito conteúdo (sistema antigo, sem a marca) não é reprovado', () => {
  const painel = '<body><h1>Painel</h1>' + '<p>Funcionário de exemplo, entrada 08:00, saída 17:00, tudo certo no dia.</p>'.repeat(40) + '<p>3 pedidos aguardando aprovação</p></body>'
  assert.deepEqual(lerResultado({ html: painel, passos: [true, false, true, true, true] }), { resultado: 'entrou', detalhe: 'sem-marca' })
})

test('a senha da conta de teste nunca aparece no resultado', async () => {
  const m = montar({ html: '<body>Acesso negado</body>' })
  const r = await m.rodar()
  const senha = m.chamadas.find((c) => c.metodo === 'POST').corpo.password
  assert.ok(!JSON.stringify(r).includes(senha))
})

test('o "Colocar no ar" usa esta conferência depois de criar o acesso do dono, e o trancado vira correção automática', () => {
  const fs = require('node:fs'); const path = require('node:path')
  const noAr = fs.readFileSync(path.join(__dirname, 'no-ar.cjs'), 'utf8')
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.cjs'), 'utf8')
  assert.match(main, /conferirDono: \(a\) => require\('\.\/adaptadores\/conferir-dono\.cjs'\)\.conferirDono\(/)
  assert.match(noAr, /if \(acesso !== 'pulado'\) await passoDono\(pasta, e, endereco\)/)
  assert.match(noAr, /throw Object\.assign\(new Error\('dono-nao-entra'\), \{ passo: 'acesso'/)
  assert.match(noAr, /'dono-nao-entra': \(det, e\) =>/)
  assert.ok(noAr.indexOf("acesso = await passoAcesso(pasta, e)") < noAr.indexOf("await passoDono(pasta, e, endereco)"))
})
