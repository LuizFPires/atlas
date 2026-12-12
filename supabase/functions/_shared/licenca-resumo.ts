// /licenca/resumo — o que o app instalado precisa para mostrar o contador do teste: tipo da licença e até quando vale.
// Só responde para o computador ativado (mesma credencial do /verificar). Não libera nem bloqueia nada: quem decide se a obra
// pode rodar continua sendo o /verificar. Aqui é só leitura, e a recusa é sempre genérica.
import { registrarSessao } from './radar.ts'
import { iguais, sha256 } from './cripto.ts'
import { situacaoDaEntrega } from './entrega.ts'
import { faltaCidade } from './cidade-cliente.ts'
import { type Deps, ErroRegra, HASH_RE } from './tipos.ts'

export interface ResumoLicenca {
  tipo: 'paga' | 'cortesia'
  /** 'degustacao' = teste grátis self-service; null = compra ou cortesia do gestor. */
  origem: 'degustacao' | null
  /** Cortesia: até quando vale (ISO). Paga: null. */
  validade_em: string | null
  /** Cortesia cujo prazo passou (ou sem prazo gravado), mesmo que a licença já tenha sido encerrada. */
  vencida: boolean
  /** Paga nos 7 dias de arrependimento: quando a entrega em produção libera (ISO). Nulo quando já liberou ou não se aplica. */
  entrega_libera_em?: string | null
  /** Planos (28/11/2026): paga com a assinatura parada (pausada por falta de pagamento, ou encerrada) = o Atlas trava e só oferece contratar de novo. */
  parada?: boolean
  /** Plano da licença paga: limites dentro do Atlas. */
  plano?: 'start' | 'team' | 'master'
  /** Luiz, 11/12/2026: o cliente ainda não disse a cidade (o app pergunta uma vez; quem já tem nunca é perguntado). */
  falta_cidade?: boolean
  /** Hora do servidor (ISO): o app conta os dias a partir dela, não do relógio do computador. */
  agora: string
}

const negado = () => new ErroRegra('negado', 'A licença deste computador não foi reconhecida (ela vale para um computador ativo por vez). Confira no portal do Atlas qual computador está ativo.', 401)

export async function resumoDaLicenca(d: Deps, a: { email: string; computador_hash: string; token_dispositivo: string; sessao?: unknown }): Promise<ResumoLicenca> {
  if (!HASH_RE.test(a.computador_hash ?? '')) throw negado()
  const cliente = await d.store.clientePorEmail((a.email ?? '').trim().toLowerCase())
  const lic = cliente && (await d.store.licencaDoCliente(cliente.id))
  if (!lic) throw negado()
  const ativa = await d.store.ativacaoDoComputador(lic.id, a.computador_hash)
  const hashToken = await sha256(a.token_dispositivo || '-')
  if (!ativa || ativa.computador_hash !== a.computador_hash || !ativa.token_hash || !iguais(hashToken, ativa.token_hash)) throw negado()
  await registrarSessao(d, lic.id, a.computador_hash, a.sessao)

  const agora = d.agora()
  const falta_cidade = await faltaCidade(d, cliente)
  if (lic.tipo !== 'cortesia') {
    const e = situacaoDaEntrega(lic, agora)
    const { plano } = await d.store.planoDaLicenca(lic.id)
    return { tipo: 'paga', origem: null, validade_em: null, vencida: false, entrega_libera_em: e.liberada ? null : e.libera_em, parada: lic.status === 'pausada' || lic.status === 'cancelada', plano, falta_cidade, agora: agora.toISOString() }
  }
  const validade = lic.validade_em ?? null
  return {
    tipo: 'cortesia',
    origem: lic.origem === 'degustacao' ? 'degustacao' : null,
    validade_em: validade ? validade.toISOString() : null,
    vencida: !validade || validade.getTime() <= agora.getTime(),
    falta_cidade,
    agora: agora.toISOString(),
  }
}
