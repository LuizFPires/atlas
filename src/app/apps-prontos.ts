// M82 — apps prontos dentro do Atlas: o lado do app. As chamadas passam pelo processo principal (fetchPelaPonte), com a
// credencial deste computador; o servidor acha a licença por ela (nunca pelo que a tela manda).
import { cabecalhoDispositivo, lerAtivacao } from './ativacao-api'
import type { PonteDesktop } from './ponte'

export type SegmentoApp = 'barbearia' | 'restaurante' | 'mercearia' | 'academia'
export interface SituacaoApps { valor: number; moeda: 'brl' | 'usd'; inclusos: number; inclusos_usados: number; meus: Array<{ segmento: SegmentoApp; origem: 'compra' | 'incluso' }>; /** os que já podem ser pegos ou comprados (os outros: em breve) */ disponiveis?: SegmentoApp[]; /** administrador do Atlas */ admin?: boolean }
export interface PonteAppsProntos {
  situacao(): Promise<SituacaoApps>
  /** Pega um app incluso no plano anual. */
  pegar(segmento: SegmentoApp): Promise<SituacaoApps>
  /** Abre o pagamento único; devolve o endereço da página da Stripe. */
  comprar(segmento: SegmentoApp): Promise<string>
}

const MSG_REDE = 'Não consegui falar com o servidor do Atlas agora. Confira a internet e tente de novo.'

export function criarAppsProntosApi(ponte: Pick<PonteDesktop, 'cofre' | 'hashComputador'>, api: string, contaId: string | null, f: typeof fetch = fetch): PonteAppsProntos {
  const base = api.replace(/[/]+$/, '')
  const chamar = async <T,>(rota: string, extra: Record<string, unknown> = {}): Promise<T> => {
    const ativ = await lerAtivacao(ponte.cofre)
    if (!ativ) throw new Error('Este computador ainda não está ativado.')
    let r: Response
    try {
      r = await f(`${base}${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(await cabecalhoDispositivo(ponte.cofre)) }, body: JSON.stringify({ email: ativ.email, computador_hash: await ponte.hashComputador(), ...extra }) })
    } catch { throw new Error(MSG_REDE) }
    const corpo = (await r.json().catch(() => null)) as Record<string, unknown> | null
    if (!r.ok || !corpo) throw new Error(typeof corpo?.mensagem === 'string' ? corpo.mensagem : MSG_REDE)
    return corpo as T
  }
  return {
    situacao: () => chamar<SituacaoApps>('/apps-prontos/situacao'),
    pegar: (segmento) => chamar<SituacaoApps>('/apps-prontos/pegar', { segmento }),
    comprar: async (segmento) => {
      const r = await chamar<{ url?: unknown }>('/apps-prontos/comprar', { segmento, conta_id: contaId })
      if (typeof r.url !== 'string' || !/^https:\/\/checkout\.stripe\.com\//.test(r.url)) throw new Error(MSG_REDE)
      return r.url
    },
  }
}

/** Demonstração e testes: tudo em memória; comprar devolve uma página de pagamento de mentira e o app vira seu na hora. */
export function criarAppsProntosFixture(inicio: SituacaoApps = { valor: 590, moeda: 'brl', inclusos: 1, inclusos_usados: 0, meus: [], disponiveis: ['barbearia', 'restaurante', 'mercearia', 'academia'] }): PonteAppsProntos {
  let s: SituacaoApps = { ...inicio, meus: [...inicio.meus] }
  return {
    situacao: async () => s,
    pegar: async (segmento) => {
      if (s.inclusos_usados >= s.inclusos) throw new Error('Você já pegou os apps inclusos no seu plano. Os próximos são comprados aqui mesmo.')
      s = { ...s, inclusos_usados: s.inclusos_usados + 1, meus: [...s.meus, { segmento, origem: 'incluso' }] }
      return s
    },
    comprar: async (segmento) => `https://checkout.stripe.com/c/pay/demo-${segmento}`,
  }
}
