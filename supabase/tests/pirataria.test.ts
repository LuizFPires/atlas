// @vitest-environment node
// Rodada de estresse contra pirataria (Luiz, 04/12/2026): "simule situações de usuário tentando clonar o Atlas, usar o instalador do
// link do e-mail, repassar o link, reaproveitar o link sem pagar". Cada teste é uma família de ataque, com milhares de variações
// geradas. Roda só contra a memória (StoreMemoria): nunca toca o servidor de verdade.
import { describe, expect, it } from 'vitest'
import { confirmarAtivacao, JANELA_LIMITE_MS, MAX_TENTATIVAS_JANELA, solicitarCodigoPeloLink } from '../functions/_shared/ativacao.ts'
import { gerarLink, VALIDADE_LINK_MS } from '../functions/_shared/links.ts'
import { entregarKit } from '../functions/_shared/kit.ts'
import { verificar } from '../functions/_shared/verificar.ts'
import { validarInstancia } from '../functions/_shared/instancia.ts'
import { COMPUTADORES } from '../functions/_shared/planos.ts'
import { H1, H2, montar, TOKEN } from './helpers.ts'

const email = 'ana@loja.com'
/** Gerador determinístico (os mesmos "ataques" a cada rodada). */
function semente(n: number) { let s = n >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s } }
// Os bits ALTOS do gerador (os baixos se repetem a cada 16 chamadas e dariam sempre o mesmo "computador").
const hex = (r: () => number, tam = 64) => Array.from({ length: tam }, () => (r() >>> 28).toString(16)).join('')
const ate = (r: () => number, n: number) => Math.floor((r() / 2 ** 32) * n)
const KIT = async () => [{ caminho: '.claude/agents/fiscal.md', conteudo: '---\nname: fiscal\n---\ncorpo' }]

describe('link do e-mail repassado ou reaproveitado', () => {
  it('quem recebe o link repassado e chuta o código: em 48 h cabem poucas tentativas e nenhuma ativa (o código vai para o e-mail do dono)', async () => {
    const m = montar()
    const { token } = await gerarLink(m.deps, email)
    const r = semente(7)
    let chutes = 0, ativou = 0, barrado = 0
    const fim = m.deps.agora().getTime() + VALIDADE_LINK_MS
    while (m.deps.agora().getTime() < fim) {
      await solicitarCodigoPeloLink(m.deps, token, `ip-${r()}`).catch(() => {})
      for (let i = 0; i < 12; i++) {
        const certo = m.emails.at(-1)
        let chute = String(ate(r, 1_000_000)).padStart(6, '0')
        if (chute === certo) chute = String((Number(chute) + 1) % 1_000_000).padStart(6, '0') // o atacante não vê o e-mail do dono
        try { await confirmarAtivacao(m.deps, { email: '', codigo: chute, token, computador_hash: hex(r) }); ativou++ } catch (e) { chutes++; if ((e as { status?: number }).status === 429) barrado++ }
      }
      m.avancar(JANELA_LIMITE_MS + 1)
    }
    expect(ativou).toBe(0)
    expect(m.store.ativacoes).toHaveLength(0)
    // O teto de chutes "de verdade" (que chegam a comparar o código) por janela de 15 min.
    const validos = chutes - barrado
    expect(validos).toBeLessThanOrEqual(Math.ceil(VALIDADE_LINK_MS / JANELA_LIMITE_MS) * MAX_TENTATIVAS_JANELA)
    expect(barrado).toBeGreaterThan(0)
  })

  it('link já usado: 3.000 computadores diferentes tentando de novo, com ou sem o código certo, nenhum entra', async () => {
    const m = montar()
    const { token } = await gerarLink(m.deps, email)
    await solicitarCodigoPeloLink(m.deps, token, 'ip-dono')
    await confirmarAtivacao(m.deps, { email: '', codigo: m.emails.at(-1)!, token, computador_hash: H1 })
    const r = semente(11)
    for (let i = 0; i < 3000; i++) {
      await expect(confirmarAtivacao(m.deps, { email: i % 2 ? email : '', codigo: m.emails.at(-1)!, token, computador_hash: hex(r) })).rejects.toMatchObject({ codigo: 'link_usado' })
    }
    expect(m.store.ativacoes).toHaveLength(1)
  })

  it('link vencido, cortado, com letras trocadas ou inventado: 4.000 variações, nenhuma vale', async () => {
    const m = montar()
    const { token } = await gerarLink(m.deps, email)
    const r = semente(13)
    for (let i = 0; i < 4000; i++) {
      const p = ate(r, token.length)
      const falso = i % 4 === 0 ? token.slice(0, p) : i % 4 === 1 ? token.slice(0, p) + (token[p] === 'a' ? 'b' : 'a') + token.slice(p + 1) : i % 4 === 2 ? hex(r, token.length) : `${token}${hex(r, 1 + ate(r, 8))}`
      if (falso === token) continue
      await expect(solicitarCodigoPeloLink(m.deps, falso, `ip-${i}`)).rejects.toMatchObject({ codigo: 'link_invalido' })
    }
    m.avancar(VALIDADE_LINK_MS + 1)
    await expect(solicitarCodigoPeloLink(m.deps, token, 'ip-tarde')).rejects.toMatchObject({ codigo: 'link_expirado' })
    expect(m.emails).toHaveLength(0)
  })

  it('link de uma licença cancelada (parou de pagar) não ativa computador novo', async () => {
    const m = montar()
    const { token } = await gerarLink(m.deps, email)
    await solicitarCodigoPeloLink(m.deps, token, 'ip')
    m.store.licencas[0].status = 'cancelada'
    await expect(confirmarAtivacao(m.deps, { email: '', codigo: m.emails.at(-1)!, token, computador_hash: H1 })).rejects.toMatchObject({ codigo: 'assinatura_encerrada' })
  })
})

describe('uma licença em mais computadores do que o plano deixa', () => {
  it('cada plano aceita só o seu número de computadores; o seguinte é recusado, mesmo com link e código válidos', async () => {
    for (const [plano, limite] of Object.entries(COMPUTADORES)) {
      const m = montar()
      m.store.licencas[0].plano = plano as never
      const r = semente(17)
      for (let i = 0; i < limite + 3; i++) {
        const { token } = await gerarLink(m.deps, email)
        await solicitarCodigoPeloLink(m.deps, token, `ip-${plano}-${i}`)
        const p = confirmarAtivacao(m.deps, { email: '', codigo: m.emails.at(-1)!, token, computador_hash: hex(r) })
        if (i < limite) await p
        else await expect(p).rejects.toMatchObject({ codigo: 'outro_computador' })
        m.avancar(JANELA_LIMITE_MS + 1)
      }
      expect(await m.store.ativacoesAtivas('l1')).toHaveLength(limite)
    }
  })
})

describe('credencial forjada: abrir o Atlas, pegar o kit ou validar a instalação sem ser o computador ativado', () => {
  it('5.000 combinações de e-mail, computador e segredo inventados: nenhuma libera a construção nem o kit', async () => {
    const m = montar()
    await m.ativar(H1)
    const r = semente(19)
    let liberou = 0, kit = 0
    for (let i = 0; i < 5000; i++) {
      const a = {
        email: i % 3 === 0 ? email : `x${ate(r, 1e9)}@y.com`,
        computador_hash: i % 5 === 0 ? H1 : hex(r),
        token_dispositivo: i % 7 === 0 ? TOKEN : hex(r, 43),
      }
      const legitimo = a.email === email && a.computador_hash === H1 && a.token_dispositivo === TOKEN
      if (legitimo) continue
      if ((await verificar(m.deps, a)).pode_construir) liberou++
      try { await entregarKit(m.deps, KIT, { ...a, obra_id: 'obra1' }); kit++ } catch { /* negado */ }
    }
    expect(new Set(Array.from({ length: 200 }, () => hex(r))).size).toBe(200) // os "computadores" inventados são mesmo diferentes
    expect([liberou, kit]).toEqual([0, 0])
    expect(m.store.entregas ?? []).toHaveLength(0)
  })

  it('licença pausada, atrasada sem carência, cancelada ou cortesia vencida: o computador certo também não recebe o kit', async () => {
    for (const status of ['pausada', 'atrasada', 'cancelada'] as const) {
      const m = montar(status)
      await m.ativar(H1)
      await expect(entregarKit(m.deps, KIT, { email, computador_hash: H1, token_dispositivo: TOKEN, obra_id: 'obra1' })).rejects.toMatchObject({ status: 403 })
    }
    const c = montar()
    Object.assign(c.store.licencas[0], { tipo: 'cortesia', validade_em: new Date(c.deps.agora().getTime() - 1000) })
    await c.ativar(H1)
    await expect(entregarKit(c.deps, KIT, { email, computador_hash: H1, token_dispositivo: TOKEN, obra_id: 'obra1' })).rejects.toMatchObject({ status: 403 })
  })

  it('o kit entregue sai sempre com o nome e a marca do cliente no topo de cada arquivo', async () => {
    const m = montar()
    await m.ativar(H1)
    const k = await entregarKit(m.deps, KIT, { email, computador_hash: H1, token_dispositivo: TOKEN, obra_id: 'obra1' })
    expect(k.arquivos.every((f) => f.conteudo.includes(k.marca_dagua) && f.conteudo.includes('Ana'))).toBe(true)
  })

  it('cópia do segredo em outro computador: a conferência da instalação recusa e o Radar registra', async () => {
    const m = montar()
    await m.ativar(H1)
    const r = semente(23)
    for (let i = 0; i < 50; i++) {
      await expect(validarInstancia(m.deps, { email, computador_hash: hex(r), token_dispositivo: TOKEN, uf: 'SP' })).resolves.toEqual({ ok: false, motivo: 'outra_instancia' })
    }
    await expect(validarInstancia(m.deps, { email, computador_hash: H2, token_dispositivo: hex(r, 43), uf: 'SP' })).rejects.toMatchObject({ status: 403 })
  })
})

// O que o servidor NÃO tem como ver (fica documentado aqui para não parecer protegido): o "computador" é um número que o próprio
// Atlas calcula na máquina do cliente (MachineGuid do Windows). Quem copiar esse número E o segredo guardado para outro computador
// aparece, para o servidor, como o mesmo computador. Só o Radar (regiões distantes) dá sinal.
describe('limite conhecido: clone completo (número do computador + segredo)', () => {
  it('o servidor aceita, porque não distingue as duas máquinas', async () => {
    const m = montar()
    await m.ativar(H1)
    const clone = { email, computador_hash: H1, token_dispositivo: TOKEN }
    expect((await verificar(m.deps, clone)).pode_construir).toBe(true)
    await expect(validarInstancia(m.deps, { ...clone, uf: 'AM' })).resolves.toEqual({ ok: true })
  })
})
