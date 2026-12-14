// Travas recentes no admin (Luiz, 01/12/2026): o diário do Eduardo mostrou 4 horas da obra religando sem avançar e a cota do Claude
// acabando 11 vezes em 5 dias, sem ninguém ver. O computador manda as PARADAS do diário (resumidas e limpas); o painel do Luiz lista
// por obra. Mesma auth do status das obras (e-mail + computador + token do dispositivo); a licença vem do servidor, nunca do corpo.
import { adminLogado, type DepsAdmin } from './admin.ts'
import { iguais, sha256 } from './cripto.ts'
import { limparTexto } from './status-obras.ts'
import { type Deps, ErroRegra, HASH_RE, type TipoTrava, type TravaObra } from './tipos.ts'

export const MAX_TRAVAS_LOTE = 100
const TIPOS: TipoTrava[] = ['parada', 'defeito', 'pedido', 'retomada', 'entrega']
const DIA = 24 * 60 * 60_000
const invalido = () => new ErroRegra('travas_invalidas', 'Paradas da obra inválidas.', 400)

/** Valida o lote inteiro: tipo desconhecido é ignorado (o diário tem outros tipos); formato errado recusa tudo. */
export function validarTravas(entrada: unknown, agora: Date): Array<Omit<TravaObra, 'licenca_id'>> {
  if (!Array.isArray(entrada) || entrada.length > MAX_TRAVAS_LOTE) throw invalido()
  const saida: Array<Omit<TravaObra, 'licenca_id'>> = []
  for (const x of entrada) {
    if (!x || typeof x !== 'object') throw invalido()
    const o = x as Record<string, unknown>
    if (typeof o.obra_id !== 'string' || !/^[\w.-]{1,64}$/.test(o.obra_id) || o.obra_id.includes('..')) throw invalido()
    const em = typeof o.em === 'string' ? new Date(o.em) : new Date(NaN)
    if (Number.isNaN(em.getTime()) || em.getTime() > agora.getTime() + 5 * 60_000) throw invalido()
    if (!TIPOS.includes(o.tipo as TipoTrava)) continue
    const texto = limparTexto(o.texto, 300)
    if (!texto) continue
    saida.push({ obra_id: o.obra_id, obra_nome: limparTexto(o.obra_nome, 80), tipo: o.tipo as TipoTrava, texto, em })
  }
  return saida
}

/** O computador ativo da licença (e-mail + computador + token do dispositivo), com limite de envios por hora. Devolve a licença. */
export async function licencaDoDispositivo(d: Deps, a: { email: unknown; computador_hash: unknown; token_dispositivo: string }, evento: string, porHora: number): Promise<{ id: string }> {
  const negado = () => new ErroRegra('nao_autorizado', 'A licença não foi reconhecida neste computador (ela vale para um computador ativo por vez). Confira no portal do Atlas qual computador está ativo.', 403)
  if (typeof a.computador_hash !== 'string' || !HASH_RE.test(a.computador_hash)) throw negado()
  if (typeof a.email !== 'string') throw negado()
  const cliente = await d.store.clientePorEmail(a.email.trim().toLowerCase())
  const lic = cliente && !cliente.excluido_em ? await d.store.licencaDoCliente(cliente.id) : null
  if (!cliente || !lic) throw negado()
  const ativa = await d.store.ativacaoDoComputador(lic.id, a.computador_hash)
  const hashToken = await sha256(a.token_dispositivo || '-')
  if (!ativa || ativa.computador_hash !== a.computador_hash || !ativa.token_hash || !iguais(hashToken, ativa.token_hash)) throw negado()
  if (!(await d.store.tentarEvento(`${evento}:${lic.id}`, porHora, 60 * 60_000, d.agora()))) {
    throw new ErroRegra('muitas_solicitacoes', 'Muitas atualizações seguidas. Espere uns 10 minutos e tente de novo.', 429)
  }
  return lic
}

export async function enviarTravas(d: Deps, a: { email: unknown; computador_hash: unknown; token_dispositivo: string; eventos: unknown }) {
  const lic = await licencaDoDispositivo(d, a, 'travas', 120)
  const linhas = validarTravas(a.eventos, d.agora())
  if (linhas.length) await d.store.registrarTravas(linhas.map((l) => ({ ...l, licenca_id: lic.id })))
  // Guardadas por até 30 dias (política de privacidade): cada envio apaga as antigas daquela licença.
  await d.store.apagarTravasAntes(lic.id, new Date(d.agora().getTime() - 30 * DIA))
  return { ok: true as const, gravadas: linhas.length }
}

const COTA = /cota|limite do (seu )?plano|plano do claude/i

/** Painel do Luiz: obras com paradas nos últimos 7 dias, a mais recente primeiro. */
export async function painelTravas(d: DepsAdmin, jwt: string) {
  await adminLogado(d, jwt)
  const desde = new Date(d.agora().getTime() - 7 * DIA)
  const [eventos, clientes, licencas] = await Promise.all([d.store.travasRecentes(desde, 2000), d.store.listarClientes(), d.store.listarLicencas()])
  const nome = (licencaId: string) => { const l = licencas.find((x) => x.id === licencaId); const c = l ? clientes.find((x) => x.id === l.cliente_id) : null; return c ? (c.nome_tratamento || c.email_compra) : 'cliente' }
  type Grupo = { licenca_id: string; obra_id: string; obra_nome: string; cliente: string; paradas: number; sem_avanco: number; cota: number; defeitos: number; pedidos: number; retomadas: number; ultima_em: Date; ultimas: Array<{ tipo: TipoTrava; texto: string; em: Date }> }
  const grupos = new Map<string, Grupo>()
  for (const e of [...eventos].sort((a, b) => b.em.getTime() - a.em.getTime())) {
    const k = `${e.licenca_id}|${e.obra_id}`
    const g = grupos.get(k) ?? { licenca_id: e.licenca_id, obra_id: e.obra_id, obra_nome: e.obra_nome || e.obra_id, cliente: nome(e.licenca_id), paradas: 0, sem_avanco: 0, cota: 0, defeitos: 0, pedidos: 0, retomadas: 0, ultima_em: e.em, ultimas: [] }
    if (e.tipo === 'parada') { g.paradas++; if (COTA.test(e.texto)) g.cota++; else g.sem_avanco++ }
    else if (e.tipo === 'defeito') g.defeitos++
    else if (e.tipo === 'pedido') g.pedidos++
    else if (e.tipo === 'retomada') g.retomadas++
    if (g.ultimas.length < 8) g.ultimas.push({ tipo: e.tipo, texto: e.texto, em: e.em })
    grupos.set(k, g)
  }
  const obras = [...grupos.values()].sort((a, b) => b.ultima_em.getTime() - a.ultima_em.getTime())
  return { obras, total_7d: eventos.filter((e) => e.tipo !== 'retomada' && e.tipo !== 'entrega').length }
}
