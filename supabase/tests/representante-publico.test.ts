// @vitest-environment node
// Luiz (12/12/2026, 21h50, proposta aprovada): o site mostra "Você está sendo atendido por <nome>" e confirma o código digitado na compra.
// Rota pública: só o código entra; só nome, cidade e UF saem, e só de representante ativo que já aceitou o convite.
import { describe, expect, it } from 'vitest'
import { chamar, comDoisClientes } from './helpers-portal.ts'

async function montar() {
  const m = await comDoisClientes()
  const base = { email: 'rep@x.com', telefone: '11999990000', situacao: 'ativo', convite_pendente: false, criado_em: m.deps.agora() }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const reps = (m.store as any).representantes as any[]
  reps.push({ ...base, id: 'r1', nome: 'Luiz Pires', cidade: 'Belo Horizonte', uf: 'MG', codigo: 'luiz10' })
  reps.push({ ...base, id: 'r2', nome: 'Ana Souza', cidade: 'Recife', uf: 'PE', codigo: 'ana', email: 'ana@x.com', situacao: 'suspenso' })
  reps.push({ ...base, id: 'r3', nome: 'Bia Lima', cidade: 'Natal', uf: 'RN', codigo: 'bia', email: 'bia@x.com', convite_pendente: true })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (corpo: object): Promise<any> => { const r = await chamar(m.ctx({}), '/representante-publico', null, corpo); return { status: r.status, cache: r.headers.get('Cache-Control'), ...(await r.json()) } }
  return { post }
}

describe('representante pelo código (público)', () => {
  it('ativo: devolve só nome, cidade e UF (sem e-mail, telefone ou id)', async () => {
    const { post } = await montar()
    const r = await post({ codigo: ' LUIZ10 ' })
    expect(r).toMatchObject({ status: 200, ok: true, nome: 'Luiz Pires', cidade: 'Belo Horizonte', uf: 'MG' })
    expect(JSON.stringify(r)).not.toMatch(/rep@x\.com|11999990000|"r1"/)
    expect(r.cache).toBe('no-store')
  })
  it('código de ninguém, suspenso, convite pendente ou fora do formato: a mesma resposta "não achei"', async () => {
    const { post } = await montar()
    for (const codigo of ['ninguem', 'ana', 'bia', 'a b', '', 12]) {
      const r = await post({ codigo })
      expect(r).toEqual({ status: 200, cache: 'no-store', ok: false })
    }
  })
  it('limita por IP: quem tenta adivinhar códigos é barrado', async () => {
    const { post } = await montar()
    let barrado = false
    for (let i = 0; i < 70 && !barrado; i++) barrado = (await post({ codigo: `x${i}abc` })).status === 429
    expect(barrado).toBe(true)
  })
})
