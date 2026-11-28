// Regra B (Luiz, 28/11/2026). Parou de pagar o Atlas: o sistema construído CONTINUA para os clientes do dono; a área do dono
// mostra um aviso fixo e, depois de 30 dias, fica limitada (só leitura). A opção C (o sistema inteiro para) foi descartada:
// quem sofreria é o cliente do cliente.
//  - /obras/registrar (credencial do computador): o "Colocar no ar" registra a obra e recebe uma CHAVE pública, que vai
//    para a variável VITE_ATLAS_OBRA do sistema publicado.
//  - /obras/assinatura (público, chamado do navegador do sistema): só "ativa ou não", "limitar ou não" e desde quando.
//    Nenhum dado pessoal sai daqui. Chave desconhecida = ativa (nunca trava por engano).
import { iguais, sha256 } from './cripto.ts'
import { type Deps, ErroRegra, HASH_RE, type Licenca } from './tipos.ts'

export const DIAS_ATE_LIMITAR = 30
const DIA = 86_400_000
const OBRA_RE = /^[a-z0-9][a-z0-9-]{0,79}$/
const CHAVE_RE = /^[a-f0-9]{32}$/
export interface SituacaoAssinaturaObra { ativa: boolean; limitar: boolean; parada_desde: string | null }
const ATIVA: SituacaoAssinaturaObra = { ativa: true, limitar: false, parada_desde: null }

const negado = () => new ErroRegra('negado', 'A licença deste computador não foi reconhecida (ela vale para um computador ativo por vez). Confira no portal do Atlas qual computador está ativo.', 401)

export async function registrarObraPublicada(d: Deps, a: { email: string; computador_hash: string; token_dispositivo: string; obra_id: unknown }) {
  if (typeof a.obra_id !== 'string' || !OBRA_RE.test(a.obra_id)) throw new ErroRegra('obra_invalida', 'Identificação da obra inválida.', 400)
  if (!HASH_RE.test(a.computador_hash ?? '')) throw negado()
  const cliente = await d.store.clientePorEmail((a.email ?? '').trim().toLowerCase())
  const lic = cliente && (await d.store.licencaDoCliente(cliente.id))
  if (!lic) throw negado()
  const ativa = await d.store.ativacaoDoComputador(lic.id, a.computador_hash)
  if (!ativa || !ativa.token_hash || !iguais(await sha256(a.token_dispositivo || '-'), ativa.token_hash)) throw negado()
  const nova = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
  return { chave: await d.store.registrarObraPublicada(lic.id, a.obra_id, nova, d.agora()) }
}

/** Desde quando a assinatura parou (null = está valendo). Atrasada ainda vale: a cobrança está tentando. */
export function paradaDesde(lic: Licenca, agora: Date): Date | null {
  if (lic.tipo === 'cortesia') {
    const v = lic.validade_em ?? null
    return !v || v.getTime() <= agora.getTime() ? (v ?? agora) : null
  }
  if (lic.status === 'cancelada') return lic.cancelada_em ?? agora
  if (lic.status === 'pausada') return lic.pausa_prevista_em && lic.pausa_prevista_em.getTime() <= agora.getTime() ? lic.pausa_prevista_em : agora
  return null
}

export async function assinaturaDaObra(d: Deps, chave: unknown): Promise<SituacaoAssinaturaObra> {
  if (typeof chave !== 'string' || !CHAVE_RE.test(chave)) return ATIVA
  const licId = await d.store.licencaDaObraPublicada(chave)
  const lic = licId ? await d.store.licencaPorId(licId) : null
  if (!lic) return ATIVA
  const agora = d.agora()
  const desde = paradaDesde(lic, agora)
  if (!desde) return ATIVA
  return { ativa: false, limitar: agora.getTime() - desde.getTime() >= DIAS_ATE_LIMITAR * DIA, parada_desde: desde.toISOString() }
}
