// Pagamento no "Colocar no ar" (30/11/2026): sem a conta ligada, só o "Colocar no ar" espera; com ela, webhook e segredos.
// node --test app/adaptadores/no-ar-pagamento.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarNoAr } = require('./no-ar.cjs')

function obra({ cobra = true } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'noar-pag-'))
  const cwd = path.join(raiz, 'agenda')
  fs.mkdirSync(path.join(cwd, 'supabase', 'migrations'), { recursive: true })
  fs.mkdirSync(path.join(cwd, '.atlas'), { recursive: true })
  fs.writeFileSync(path.join(cwd, '.env.example'), 'VITE_SUPABASE_URL=\nVITE_SUPABASE_ANON_KEY=\n')
  if (cobra) fs.writeFileSync(path.join(cwd, '.atlas', 'capacidades.json'), JSON.stringify({ versao: 1, tem: ['login-usuarios', 'pagamento-cliente', 'lgpd-basico'] }))
  return { raiz, cwd }
}
const cofreMem = () => { const m = new Map([['contas/supabase', 'sbp_' + 'a'.repeat(40)]]); return { ler: async (k) => m.get(k) ?? null, guardar: async (k, v) => { m.set(k, v) } } }
function deps(pag) {
  const vercel = []
  return { vercel, d: {
    cofre: cofreMem(),
    vercel: async (args) => { vercel.push(args); return { codigo: 0, saida: '' } },
    supabase: async () => ({ codigo: 0, saida: '' }),
    git: async () => ({ codigo: 0, saida: 'https://github.com/ze/agenda.git\n' }),
    apiSupabase: async (m, c) => {
      if (c === '/v1/organizations') return [{ id: 'x', slug: 'ze-org' }]
      if (m === 'POST' && c === '/v1/projects') return { id: 'abcdefghijklmnopqrst' }
      if (c === '/v1/projects/abcdefghijklmnopqrst') return { status: 'ACTIVE_HEALTHY' }
      if (c.includes('/api-keys')) return [{ name: 'anon', api_key: 'A'.repeat(40) }]
      return []
    },
    sondar: async () => (!vercel.some((v) => v[0] === 'deploy') ? { status: 404, cabecalhos: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' }, corpo: '' } : { status: 200, cabecalhos: {}, corpo: '<html></html>' }),
    perguntar: async () => '{"laudo":"aprovado","bloqueia":[]}',
    corrigir: async () => {}, esperar: async () => {},
    pagamento: pag,
  } }
}
const pagFalso = ({ ligado = true, teste = false, falha = null } = {}) => {
  const chamadas = []
  return { chamadas, situacao: async () => ({ ligado, gateway: ligado ? 'asaas' : null, teste }), preparar: async (pasta, ref) => { chamadas.push({ pasta, ref }); if (falha) throw new Error(falha); return { gateway: 'asaas', teste } } }
}

// Luiz, 08/12/2026: "colocar no ar sem cobrança e depois o usuário liga quando quiser a cobrança".
test('obra que cobra e a conta de pagamento não ligada: vai ao ar sem cobrança (fase de teste) e diz como ligar depois', async () => {
  const { raiz } = obra()
  const pag = pagFalso({ ligado: false })
  const n = criarNoAr({ raiz, ...deps(pag).d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  const e = n.estado('agenda')
  assert.equal(e.fase, 'noar', JSON.stringify(e.erro))
  assert.equal(pag.chamadas.length, 0)
  assert.ok(e.avisos.some((a) => /sem cobrança/.test(a) && /Ligar a cobrança/.test(a)))
})

test('obra que cobra com a conta ligada: liga os pagamentos no banco pronto; em modo de teste, avisa', async () => {
  const { raiz } = obra()
  const pag = pagFalso({ teste: true })
  const n = criarNoAr({ raiz, ...deps(pag).d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  const e = n.estado('agenda')
  assert.equal(e.fase, 'noar', JSON.stringify(e.erro))
  assert.deepEqual(pag.chamadas, [{ pasta: 'agenda', ref: 'abcdefghijklmnopqrst' }])
  assert.ok(e.avisos.some((a) => /modo de teste/.test(a)))
})

test('o gateway recusou a chave: para com motivo próprio (religar a conta)', async () => {
  const { raiz } = obra()
  const n = criarNoAr({ raiz, ...deps(pagFalso({ falha: 'pagamento-401' })).d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  assert.deepEqual(n.estado('agenda').erro, { passo: 'banco', motivo: 'pagamento-recusada' })
})

test('obra que não cobra: nada de pagamento', async () => {
  const { raiz } = obra({ cobra: false })
  const pag = pagFalso({ ligado: false })
  const n = criarNoAr({ raiz, ...deps(pag).d })
  await n.iniciar('agenda', 'agenda-ze')
  await n._esperar('agenda')
  assert.equal(n.estado('agenda').fase, 'noar')
  assert.equal(pag.chamadas.length, 0)
})

test('conferirAntes: diz se a obra cobra e se a conta está ligada', async () => {
  const { raiz } = obra()
  const a = await criarNoAr({ raiz, ...deps(pagFalso({ ligado: false })).d }).conferirAntes('agenda')
  assert.equal(a.precisaPagamento, true)
  assert.equal(a.pagamentoLigado, false)
  assert.equal(a.pagamentoGateway, null)
})
