// M89 — Representantes (Luiz, 04/12/2026). Quem vende o Atlas tem um link e um código próprios.
// Regras fechadas pelo Luiz:
//  · a venda só entra na carteira quando o cliente chega pelo link/código do representante (ou o Luiz liga à mão no admin);
//  · a faixa de cada mês é a que a carteira fechou no mês anterior; no primeiro mês do representante é 20%;
//  · desligado recebe só o que os clientes pagaram até o dia da saída, com o percentual do dia (Luiz, 07/12/2026: o contrato fica
//    só com a indenização da Lei 4.886/65, paga à parte; sem os 12 meses depois da saída);
//  · a carteira é do Atlas: o representante tem direito à participação, não aos clientes.
// Toda função de pessoa começa em `adminLogado`. Nada daqui move dinheiro: a divisão em cada cobrança é o Milestone 90.
import { fusoValido } from './emails-conversa.ts'
import { adminLogado, type DepsAdmin } from './admin.ts'
import { UFS } from './geo.ts'
import { mandarConvite } from './representante-convite.ts'
import { type Cliente, type Deps, ErroRegra, type Licenca, type Pagamento, type Representante, type SituacaoRepresentante } from './tipos.ts'

/** Degraus do programa (PDF "Programa de Representantes Atlas", v3): faturamento mensal da carteira → participação em %. */
export const FAIXAS: ReadonlyArray<readonly [number, number]> = [
  [350_000, 45], [300_000, 42.5], [270_000, 40], [250_000, 37.5], [230_000, 35], [210_000, 32.5], [170_000, 30], [150_000, 27.5], [120_000, 25], [75_000, 22.5],
]
export const FAIXA_INICIAL = 20
export const SITE_REPRESENTANTE = 'https://atlas-ia.app.br/r/'

export const faixaDe = (faturamento: number): number => FAIXAS.find(([piso]) => faturamento >= piso)?.[1] ?? FAIXA_INICIAL

const CODIGO_RE = /^[a-z0-9]{3,20}$/
/** O código como chega da rua (link, formulário, metadata): minúsculo e sem espaço em volta. Fora do formato = nulo. */
export function limparCodigo(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const c = v.trim().toLowerCase()
  return CODIGO_RE.test(c) ? c : null
}

// O mês do programa é o de Brasília (UTC−3, sem horário de verão).
const FUSO_MS = 3 * 3600_000
export const chaveMes = (d: Date) => new Date(d.getTime() - FUSO_MS).toISOString().slice(0, 7)
export const mesAnterior = (chave: string) => {
  const [a, m] = chave.split('-').map(Number)
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
}
export const centavos = (v: number) => Math.round(v * 100) / 100

/**
 * A venda paga chegou com um código. Só liga quem ainda não tem representante nem código guardado.
 * Código de ninguém, de suspenso ou de desligado fica guardado sem carteira: vira "venda sem representante definido" no admin.
 */
export async function atribuirVenda(d: Pick<Deps, 'store' | 'agora'>, clienteId: string, codigoBruto: unknown): Promise<void> {
  const codigo = limparCodigo(codigoBruto)
  if (!codigo) return
  const c = await d.store.clientePorId(clienteId)
  if (!c || c.representante_id || c.representante_codigo) return
  const r = (await d.store.listarRepresentantes()).find((x) => x.codigo === codigo)
  // Convite (07/12/2026): quem ainda não aceitou o contrato não recebe venda pelo link.
  const ativo = r && r.situacao === 'ativo' && !r.convite_pendente ? r : null
  await d.store.ligarRepresentante(clienteId, { representante_id: ativo?.id ?? null, codigo, origem: ativo ? 'link' : null, quando: ativo ? d.agora() : null })
}

export interface Base { clientes: Cliente[]; licencas: Licenca[]; pagamentos: Pagamento[]; agora: Date }
interface Conta { clientes: number; faturou_mes: number; taxa_mes: number; liquido_mes: number; pagamentos_sem_taxa: number; fechou_mes_anterior: number; faixa: number; recebe_mes: number; recebe_ate: string | null }
/** A conta de um mês (padrão: o mês de agora). O BRUTO do mês anterior define a faixa; o percentual incide sobre o LÍQUIDO do mês. */
export function contaDe(r: Representante, b: Base, mesPedido?: string): Conta & { carteira: Cliente[]; pagoNoMes: Map<string, number> } {
  const carteira = b.clientes.filter((c) => c.representante_id === r.id && !c.excluido_em)
  const licDoCliente = new Map(b.licencas.map((l) => [l.cliente_id, l.id]))
  const clienteDaLicenca = new Map(carteira.map((c) => [licDoCliente.get(c.id), c.id]))
  const mesAtual = chaveMes(b.agora)
  const mes = mesPedido ?? mesAtual
  const anterior = mesAnterior(mes)
  const pagoNoMes = new Map<string, number>()
  let faturou = 0
  let taxa = 0
  let semTaxa = 0
  let fechou = 0
  const saida = r.situacao === 'desligado' ? r.desligado_em : null
  for (const p of b.pagamentos) {
    const cliente = clienteDaLicenca.get(p.licenca_id)
    if (!cliente || p.status !== 'pago' || !p.pago_em) continue
    if (saida && p.pago_em > saida && chaveMes(p.pago_em) === mes) continue // pago depois da saída: não gera participação
    const k = chaveMes(p.pago_em)
    if (k === mes) {
      faturou += p.valor
      pagoNoMes.set(cliente, (pagoNoMes.get(cliente) ?? 0) + p.valor)
      if (p.taxa_gateway === null || p.taxa_gateway === undefined) semTaxa += 1
      else taxa += Math.min(p.taxa_gateway, p.valor)
    }
    else if (k === anterior) fechou += p.valor
  }
  let faixa: number
  let recebe_ate: string | null = null
  if (r.situacao === 'desligado' && r.desligado_em && mes >= chaveMes(r.desligado_em)) {
    recebe_ate = r.desligado_em.toISOString()
    faixa = mes === chaveMes(r.desligado_em) ? (r.percentual_saida ?? FAIXA_INICIAL) : 0
  } else if (r.situacao === 'desligado' && !r.desligado_em) {
    faixa = 0
  } else {
    faixa = chaveMes(r.criado_em) >= mes ? FAIXA_INICIAL : faixaDe(fechou)
  }
  // Decisão do Luiz (04/12/2026): o BRUTO define a faixa; o percentual é aplicado sobre o LÍQUIDO (bruto − taxa; estorno já ficou de fora).
  const liquido = faturou - taxa
  return { carteira, pagoNoMes, clientes: carteira.length, faturou_mes: centavos(faturou), taxa_mes: centavos(taxa), liquido_mes: centavos(liquido), pagamentos_sem_taxa: semTaxa, fechou_mes_anterior: centavos(fechou), faixa, recebe_mes: centavos((liquido * faixa) / 100), recebe_ate }
}

export const linha = (r: Representante, c: Conta) => ({
  id: r.id, nome: r.nome, cidade: r.cidade, uf: r.uf, email: r.email, telefone: r.telefone, codigo: r.codigo, link: SITE_REPRESENTANTE + r.codigo,
  situacao: r.situacao, idioma: r.idioma === 'en' ? 'en' : 'pt', fuso: r.fuso ?? null, convite_pendente: !!r.convite_pendente, criado_em: r.criado_em, suspenso_em: r.suspenso_em, desligado_em: r.desligado_em, percentual_saida: r.percentual_saida,
  clientes: c.clientes, faturou_mes: c.faturou_mes, taxa_mes: c.taxa_mes, liquido_mes: c.liquido_mes, pagamentos_sem_taxa: c.pagamentos_sem_taxa, fechou_mes_anterior: c.fechou_mes_anterior, faixa: c.faixa, recebe_mes: c.recebe_mes, recebe_ate: c.recebe_ate,
})

export async function base(d: Pick<DepsAdmin, 'store' | 'agora'>, o: { comTeste?: boolean } = {}): Promise<Base> {
  const [clientes, licencas, pagamentos] = await Promise.all([d.store.listarClientes(o), d.store.listarLicencas(o), d.store.listarPagamentos(o)])
  return { clientes, licencas, pagamentos, agora: d.agora() }
}

/** Aba "Representantes": a lista, o resumo e as vendas que chegaram com um código que não é de ninguém. */
export async function listarRepresentantes(d: DepsAdmin, jwt: string) {
  await adminLogado(d, jwt)
  const [reps, b] = await Promise.all([d.store.listarRepresentantes(), base(d)])
  const representantes = reps.map((r) => linha(r, contaDe(r, b))).sort((a, x) => x.faturou_mes - a.faturou_mes || a.nome.localeCompare(x.nome, 'pt-BR'))
  const licDoCliente = new Map(b.licencas.map((l) => [l.cliente_id, l]))
  const pagante = (c: Cliente) => { const l = licDoCliente.get(c.id); return !!l && !c.excluido_em && l.tipo !== 'cortesia' && l.status !== 'cancelada' }
  const conta = (s: SituacaoRepresentante) => reps.filter((r) => r.situacao === s).length
  return {
    representantes,
    resumo: {
      ativos: conta('ativo'), suspensos: conta('suspenso'), desligados: conta('desligado'),
      clientes_carteiras: representantes.reduce((n, r) => n + r.clientes, 0),
      clientes_atlas: b.clientes.filter(pagante).length,
      faturamento_carteiras: centavos(representantes.reduce((n, r) => n + r.faturou_mes, 0)),
      liquido_carteiras: centavos(representantes.reduce((n, r) => n + r.liquido_mes, 0)),
      vai_para_representantes: centavos(representantes.reduce((n, r) => n + r.recebe_mes, 0)),
    },
    sem_representante: b.clientes
      .filter((c) => !c.representante_id && !!c.representante_codigo && !c.excluido_em)
      .map((c) => ({ cliente_id: c.id, nome: c.empresa || c.nome_tratamento, email: c.email_compra, codigo: c.representante_codigo as string })),
  }
}

const naoAchou = () => new ErroRegra('representante_nao_encontrado', 'Não achei esse representante. Volte à lista e abra de novo.', 404)
async function acharRep(d: DepsAdmin, id: unknown): Promise<Representante> {
  const r = typeof id === 'string' ? (await d.store.listarRepresentantes()).find((x) => x.id === id) : undefined
  if (!r) throw naoAchou()
  return r
}

/** Tela de um representante: os dados dele, a carteira e os clientes (até 500). */
export async function verRepresentante(d: DepsAdmin, jwt: string, p: { id?: unknown }) {
  await adminLogado(d, jwt)
  const r = await acharRep(d, p.id)
  const b = await base(d)
  const c = contaDe(r, b)
  const licDoCliente = new Map(b.licencas.map((l) => [l.cliente_id, l]))
  const clientes = await Promise.all(c.carteira.slice(0, 500).map(async (cli) => {
    const l = licDoCliente.get(cli.id)
    const plano = l ? await d.store.planoDaLicenca(l.id) : null
    const situacao = !l || l.status === 'cancelada' ? 'cancelada' : l.status === 'ativa' ? 'em_dia' : l.status
    return { cliente_id: cli.id, nome: cli.empresa || cli.nome_tratamento, email: cli.email_compra, plano: plano?.plano ?? null, ciclo: plano?.ciclo ?? null, pagou_mes: centavos(c.pagoNoMes.get(cli.id) ?? 0), situacao, origem: cli.representante_origem ?? null }
  }))
  return { representante: linha(r, c), clientes }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** M157: o idioma ('pt' | 'en') e o fuso (IANA) que chegaram; inválido = erro claro (undefined = não mexe). */
export function lerIdiomaFuso(p: { idioma?: unknown; fuso?: unknown }): { idioma?: 'pt' | 'en'; fuso?: string | null } {
  const out: { idioma?: 'pt' | 'en'; fuso?: string | null } = {}
  if (p.idioma !== undefined && p.idioma !== null && p.idioma !== '') {
    if (p.idioma !== 'pt' && p.idioma !== 'en') throw new ErroRegra('idioma_invalido', 'Escolha Português ou English.', 400)
    out.idioma = p.idioma
  }
  if (p.fuso !== undefined) {
    if (p.fuso === null || p.fuso === '') out.fuso = null
    else if (!fusoValido(p.fuso)) throw new ErroRegra('fuso_invalido', 'Esse fuso não existe. Escolha um da lista.', 400)
    else out.fuso = p.fuso as string
  }
  return out
}

export async function criarRepresentante(d: DepsAdmin, jwt: string, p: { nome?: unknown; cidade?: unknown; uf?: unknown; email?: unknown; telefone?: unknown; codigo?: unknown; idioma?: unknown; fuso?: unknown }) {
  await adminLogado(d, jwt)
  const nome = texto(p.nome, 80)
  if (nome.length < 2) throw new ErroRegra('nome_invalido', 'Escreva o nome do representante.', 400)
  const email = texto(p.email, 160).toLowerCase()
  if (!EMAIL_RE.test(email)) throw new ErroRegra('email_invalido', 'Confira o e-mail: ele precisa ter um @ e um final, como .com.br.', 400)
  const codigo = limparCodigo(p.codigo)
  if (!codigo) throw new ErroRegra('codigo_invalido', 'O código precisa ter de 3 a 20 letras ou números, sem espaço e sem acento. Exemplo: marina.', 400)
  const uf = texto(p.uf, 2).toUpperCase()
  const telefone = texto(p.telefone, 30)
  const lingua = lerIdiomaFuso(p)
  const r = await d.store.criarRepresentante({ ...lingua, nome, cidade: texto(p.cidade, 80) || null, uf: (UFS as readonly string[]).includes(uf) ? uf : null, email, telefone: telefone.length >= 8 ? telefone : null, codigo, criado_em: d.agora() })
  if (r === 'codigo_em_uso') throw new ErroRegra('codigo_em_uso', 'Esse código já é de outro representante. Escolha outro.', 409)
  if (r === 'email_em_uso') throw new ErroRegra('email_em_uso', 'Esse e-mail já é de outro representante.', 409)
  // Convite (07/12/2026): o representante recebe o e-mail, lê o contrato, aceita e cria a senha. O login nasce no aceite.
  const convite_enviado = await mandarConvite(d, r)
  const novo = (await d.store.listarRepresentantes()).find((x) => x.id === r.id) ?? r
  return { representante: linha(novo, contaDe(novo, await base(d))), convite_enviado }
}

/** M157: o admin muda o idioma e o fuso do representante. */
export async function mudarIdiomaRepresentante(d: DepsAdmin, jwt: string, p: { id?: unknown; idioma?: unknown; fuso?: unknown }) {
  await adminLogado(d, jwt)
  const id = texto(p.id, 64)
  const set = lerIdiomaFuso(p)
  const r = id ? await d.store.atualizarRepresentante(id, set) : null
  if (!r) throw new ErroRegra('nao_encontrado', 'Esse representante não existe mais.', 404)
  return { representante: linha(r, contaDe(r, await base(d))) }
}

/** M91: cria de novo o login do painel (quando a criação falhou na hora do cadastro). Não muda senha nem apaga nada. */
export async function prepararLogin(d: DepsAdmin, jwt: string, p: { id?: unknown }) {
  await adminLogado(d, jwt)
  const r = await acharRep(d, p.id)
  if (!d.criarLoginRepresentante) return { login_pronto: false }
  try { await d.criarLoginRepresentante(r.email); return { login_pronto: true } } catch { return { login_pronto: false } }
}

/** Suspender (para de receber vendas novas), reativar, ou desligar (definitivo: guarda o percentual do dia). */
export async function mudarSituacao(d: DepsAdmin, jwt: string, p: { id?: unknown; situacao?: unknown }) {
  await adminLogado(d, jwt)
  const r = await acharRep(d, p.id)
  const para = p.situacao
  if (para !== 'ativo' && para !== 'suspenso' && para !== 'desligado') throw new ErroRegra('situacao_invalida', 'Escolha ativar, suspender ou desligar.', 400)
  if (r.situacao === 'desligado') throw new ErroRegra('ja_desligado', 'Esse representante já foi desligado. Para ele voltar a vender, crie um cadastro novo.', 409)
  const agora = d.agora()
  const b = await base(d)
  const set: Partial<Pick<Representante, 'situacao' | 'suspenso_em' | 'desligado_em' | 'percentual_saida'>> = para === 'desligado'
    ? { situacao: para, desligado_em: agora, percentual_saida: contaDe(r, b).faixa }
    : para === 'suspenso' ? { situacao: para, suspenso_em: agora } : { situacao: para, suspenso_em: null }
  const novo = await d.store.atualizarRepresentante(r.id, set)
  if (!novo) throw naoAchou()
  return { representante: linha(novo, contaDe(novo, b)) }
}

/** Ligar um cliente a um representante à mão (pelo e-mail da compra). `id` nulo = deixar sem representante e tirar da lista de pendentes. */
export async function ligarCliente(d: DepsAdmin, jwt: string, p: { id?: unknown; email?: unknown }) {
  await adminLogado(d, jwt)
  const r = p.id === null || p.id === undefined || p.id === '' ? null : await acharRep(d, p.id)
  const c = await d.store.clientePorEmail(texto(p.email, 160).toLowerCase())
  if (!c || c.excluido_em) throw new ErroRegra('cliente_nao_encontrado', 'Não achei cliente com esse e-mail. Confira se é o mesmo e-mail da compra.', 404)
  await d.store.ligarRepresentante(c.id, r ? { representante_id: r.id, codigo: r.codigo, origem: 'manual', quando: d.agora() } : { representante_id: null, codigo: null, origem: null, quando: null })
  return { ok: true }
}

/**
 * Luiz (12/12/2026): o site mostra "Você está sendo atendido por <nome>" e confirma o código digitado na compra.
 * Público: só nome, cidade e UF, e só de quem está ativo e já aceitou o convite. Qualquer outro caso tem a MESMA resposta.
 */
export async function representantePublico(d: Pick<Deps, 'store'>, p: { codigo?: unknown }): Promise<{ ok: true; nome: string; cidade: string; uf: string } | { ok: false }> {
  const codigo = limparCodigo(p.codigo)
  if (!codigo) return { ok: false }
  const r = (await d.store.listarRepresentantes()).find((x) => x.codigo === codigo)
  if (!r || r.situacao !== 'ativo' || r.convite_pendente) return { ok: false }
  return { ok: true, nome: r.nome, cidade: r.cidade ?? '', uf: r.uf ?? '' }
}
