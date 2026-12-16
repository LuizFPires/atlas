// Luiz (16/12/2026 05h42): "vamos avançar somente com pagamento via ASAAS". Quem pagou pelo Asaas cancela, desiste, exclui a conta e
// troca a forma de pagamento pelo Asaas; quem pagou pela Stripe, pela Stripe. A conta de pagamento da LICENÇA decide, nunca o pedido.
import { ErroRegra, type Licenca } from '../tipos.ts'
import type { AsaasApi } from './asaas-api.ts'
import type { DepsPagamento } from './config.ts'

/** O mínimo que cancelar, desistir e excluir precisam, igual para os dois meios. */
export interface CobrancaDaLicenca {
  gateway: 'stripe' | 'asaas'
  /** Para a cobrança. imediato=false: a licença vale até o fim do que já foi pago (encerra_em). */
  cancelarAssinatura(ref: string, imediato: boolean): Promise<{ encerra_em: Date | null }>
  /** Devolve um pagamento (Stripe: payment_intent; Asaas: id da cobrança). */
  reembolsar(pi: string, idem: string): Promise<void>
}

const fechado = (msg: string) => new ErroRegra('gateway_nao_configurado', msg, 503)

/** Assinatura do Asaas = "sub_…"; o resto é parcelamento (anual no cartão), que não renova sozinho. */
export const ehAssinaturaAsaas = (ref: string) => ref.startsWith('sub_')

export async function asaasDaLicenca(d: DepsPagamento, l: Licenca, msg: string): Promise<AsaasApi> {
  const conta = l.conta_gateway_id ? await d.store.contaGateway(l.conta_gateway_id) : null
  if (!conta || conta.gateway !== 'asaas' || !d.asaas || !d.segredosAsaas) throw fechado(msg)
  const chave = await d.segredosAsaas.chave(conta.segredo_ref)
  if (!chave) throw fechado(msg)
  return d.asaas(chave)
}

/** Fim do período pago de uma assinatura do Asaas: o dia do próximo vencimento (meio-dia UTC, para não virar o dia no fuso). */
export const fimDoPeriodo = (proximoVencimento: string) => new Date(`${proximoVencimento}T12:00:00Z`)

export async function cobrancaDaLicenca(d: DepsPagamento, l: Licenca, msg: string): Promise<CobrancaDaLicenca> {
  const conta = l.conta_gateway_id ? await d.store.contaGateway(l.conta_gateway_id) : null
  if (!conta) throw fechado(msg)
  if (conta.gateway === 'asaas') {
    const api = await asaasDaLicenca(d, l, msg)
    return {
      gateway: 'asaas',
      async cancelarAssinatura(ref, imediato) {
        if (ehAssinaturaAsaas(ref)) {
          // Lê o vencimento ANTES de apagar (depois de apagada, o Asaas não diz mais quando seria).
          const a = imediato ? null : await api.lerAssinatura(ref)
          await api.cancelarAssinatura(ref)
          return { encerra_em: a ? fimDoPeriodo(a.nextDueDate) : null }
        }
        // Parcelamento: não renova. Desistir (imediato) apaga as parcelas que ainda não foram pagas; as pagas são devolvidas à parte.
        if (imediato) for (const c of await api.cobrancasDoParcelamento(ref)) if (c.status === 'PENDING' || c.status === 'OVERDUE') await api.excluirCobranca(c.id)
        return { encerra_em: null }
      },
      async reembolsar(pi) { await api.reembolsar(pi) },
    }
  }
  const sk = await d.segredos.chaveSecreta(conta.segredo_ref)
  if (!sk) throw fechado(msg)
  const st = d.stripe(sk)
  return { gateway: 'stripe', cancelarAssinatura: (ref, imediato) => st.cancelarAssinatura(ref, imediato), reembolsar: (pi, idem) => st.reembolsar(pi, idem) }
}
