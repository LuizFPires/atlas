// node --test app/adaptadores/supabase-login.teste.cjs — Luiz (03/12/2026, opção 1): "Não podemos depender do usuário criar uma chave
// no Supabase". O Atlas faz o MESMO login automático da ferramenta oficial do Supabase (supabase login): abre a página do painel,
// a pessoa entra na conta e digita o código curto que aparece; o Supabase cria a chave e manda cifrada só para este computador.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { criarSupabaseLogin } = require('./supabase-login.cjs')

const CHAVE = 'sbp_' + 'b'.repeat(40)
/** O lado do Supabase: cifra a chave para a chave pública que veio no endereço (ECDH P-256 + AES-256-GCM, tag no fim). */
function supabaseFalso({ codigo = 'ab12cd34', chave = CHAVE, status = 200 } = {}) {
  const pedidos = []
  const buscar = async (url) => {
    pedidos.push(url)
    const u = new URL(url)
    if (status !== 200 || u.searchParams.get('device_code') !== codigo) return { ok: false, status: status === 200 ? 404 : status, json: async () => ({}), text: async () => 'not found' }
    const srv = crypto.createECDH('prime256v1'); srv.generateKeys()
    const segredo = srv.computeSecret(Buffer.from(buscar.publica, 'hex'))
    const nonce = crypto.randomBytes(12)
    const c = crypto.createCipheriv('aes-256-gcm', segredo, nonce)
    const corpo = Buffer.concat([c.update(chave, 'utf8'), c.final()])
    return { ok: true, status: 200, json: async () => ({ access_token: corpo.toString('hex') + c.getAuthTag().toString('hex'), public_key: srv.getPublicKey('hex', 'uncompressed'), nonce: nonce.toString('hex') }) }
  }
  return { buscar, pedidos }
}
function montar(o = {}) {
  const sb = supabaseFalso(o)
  const guardadas = []
  let t = Date.parse('2026-12-03T22:00:00Z')
  const login = criarSupabaseLogin({ buscar: sb.buscar, guardarChave: async (c) => { guardadas.push(c); return { ok: true } }, agora: () => t, computador: 'notebook do zé!' })
  return { login, sb, guardadas, passar: (ms) => { t += ms } }
}

test('iniciar: endereço do painel do Supabase com a sessão, o nome da chave e a chave pública (nada secreto)', () => {
  const { login } = montar()
  const { url } = login.iniciar()
  const u = new URL(url)
  assert.equal(u.origin + u.pathname, 'https://supabase.com/dashboard/cli/login')
  assert.match(u.searchParams.get('session_id'), /^[0-9a-f-]{36}$/)
  assert.match(u.searchParams.get('token_name'), /^atlas_notebook-do-ze_\d+$/)
  assert.match(u.searchParams.get('public_key'), /^04[0-9a-f]{128}$/)
})

test('confirmar com o código certo: decifra a chave e guarda (pelo mesmo caminho que confere com o Supabase)', async () => {
  const { login, sb, guardadas } = montar()
  const { url } = login.iniciar()
  sb.buscar.publica = new URL(url).searchParams.get('public_key')
  assert.deepEqual(await login.confirmar(' AB12cd34 '.toLowerCase()), { ok: true })
  assert.deepEqual(guardadas, [CHAVE])
  assert.match(sb.pedidos[0], /^https:\/\/api\.supabase\.com\/platform\/cli\/login\/[0-9a-f-]{36}\?device_code=ab12cd34$/)
  assert.deepEqual(await login.confirmar('ab12cd34'), { ok: false, motivo: 'sem-pedido' }, 'cada entrada vale uma vez')
})

test('código errado, formato estranho, sem começar e tempo esgotado: motivos claros, nada guardado', async () => {
  const { login, sb, guardadas, passar } = montar()
  assert.deepEqual(await login.confirmar('ab12cd34'), { ok: false, motivo: 'sem-pedido' })
  const { url } = login.iniciar()
  sb.buscar.publica = new URL(url).searchParams.get('public_key')
  assert.deepEqual(await login.confirmar('errado99'), { ok: false, motivo: 'codigo' })
  assert.deepEqual(await login.confirmar('../x?y=1'), { ok: false, motivo: 'codigo' })
  assert.equal(sb.pedidos.length, 1, 'formato estranho nem sai do computador')
  passar(16 * 60_000)
  assert.deepEqual(await login.confirmar('ab12cd34'), { ok: false, motivo: 'sem-pedido' })
  assert.deepEqual(guardadas, [])
})

test('sem internet não é código errado; resposta que não decifra ou não é chave do Supabase não é guardada', async () => {
  const fora = criarSupabaseLogin({ buscar: async () => { throw new Error('ENOTFOUND') }, guardarChave: async () => ({ ok: true }) })
  fora.iniciar()
  assert.deepEqual(await fora.confirmar('ab12cd34'), { ok: false, motivo: 'sem-internet' })
  const m = montar({ chave: 'não é chave' })
  m.sb.buscar.publica = new URL(m.login.iniciar().url).searchParams.get('public_key')
  assert.deepEqual(await m.login.confirmar('ab12cd34'), { ok: false, motivo: 'resposta' })
  assert.deepEqual(m.guardadas, [])
})

// Luiz (04/12/2026): "o Atlas sozinho não consegue resolver tudo? Sem precisar do usuário clicar, colar, abrir página?" O cliente só
// entra na conta dele: o Atlas lê o código que o site mostra (no endereço ou no texto da página) e confirma sozinho.
const { codigosDaPagina, criarLeitorDeCodigo } = require('./supabase-login.cjs')
const PAG = 'https://supabase.com/dashboard/cli/login'

test('códigos da página: o do endereço vem primeiro; do texto, só o que parece código; fora da página de entrada, nada', () => {
  assert.deepEqual(codigosDaPagina(`${PAG}?device_code=ab12cd34`, ''), ['ab12cd34'])
  assert.deepEqual(codigosDaPagina(`${PAG}?session_id=x`, 'Your Supabase Account is being authorized\nEnter this verification code in your terminal\n9f3a1c0e\nDashboard Docs'), ['9f3a1c0e'])
  assert.deepEqual(codigosDaPagina(`${PAG}?device_code=ab12cd34`, 'código 9f3a1c0e'), ['ab12cd34', '9f3a1c0e'])
  assert.deepEqual(codigosDaPagina('https://supabase.com/dashboard/sign-in', '9f3a1c0e'), [])
  assert.deepEqual(codigosDaPagina('https://evil.example/dashboard/cli/login?device_code=ab12cd34', '9f3a1c0e'), [])
  assert.deepEqual(codigosDaPagina(`${PAG}?device_code=<script>`, 'Continue with GitHub Dashboard authorized'), [])
  assert.ok(codigosDaPagina(PAG, Array.from({ length: 40 }, (_, i) => `a1b2c3d${i % 10}`).join(' ')).length <= 4)
})

test('leitor: confirma sozinho o código da página, uma vez por código, e avisa quando liga', async () => {
  const tentados = []
  let ligou = 0
  const leitor = criarLeitorDeCodigo({ confirmar: async (c) => { tentados.push(c); return c === '9f3a1c0e' ? { ok: true } : { ok: false, motivo: 'codigo' } }, aoLigar: () => { ligou++ } })
  await leitor.olhar(`${PAG}?session_id=x`, 'Entre na sua conta')
  assert.deepEqual(tentados, [])
  await leitor.olhar(`${PAG}?device_code=ab12cd34`, 'verification code 9f3a1c0e')
  await leitor.olhar(`${PAG}?device_code=ab12cd34`, 'verification code 9f3a1c0e')
  assert.deepEqual(tentados, ['ab12cd34', '9f3a1c0e'])
  assert.equal(ligou, 1)
  assert.deepEqual(leitor.situacao(), { ligado: true })
})

test('leitor: desiste depois de poucas tentativas erradas (não fica batendo no Supabase) e não tenta de novo sem internet no mesmo segundo', async () => {
  let n = 0
  const leitor = criarLeitorDeCodigo({ confirmar: async () => { n++; return { ok: false, motivo: 'codigo' } }, aoLigar: () => {} })
  for (let i = 0; i < 30; i++) await leitor.olhar(`${PAG}?device_code=aaaa${1000 + i}`, '')
  assert.ok(n <= 6, String(n))
  assert.deepEqual(leitor.situacao(), { ligado: false })
})

test('leitor: a pessoa entrou e o Supabase a levou para o painel (não para o código): o Atlas volta à página do código, no máximo 2 vezes', async () => {
  let voltas = 0
  const leitor = criarLeitorDeCodigo({ confirmar: async () => ({ ok: false, motivo: 'codigo' }), aoLigar: () => {}, voltar: () => { voltas++ } })
  await leitor.olhar('https://supabase.com/dashboard/sign-in', '')
  assert.equal(voltas, 0, 'ainda entrando: não mexe')
  await leitor.olhar('https://supabase.com/dashboard/organizations', '')
  await leitor.olhar('https://supabase.com/dashboard/org/abc', '')
  await leitor.olhar('https://supabase.com/dashboard/projects', '')
  assert.equal(voltas, 2)
  await leitor.olhar('https://github.com/login', '')
  assert.equal(voltas, 2)
})
