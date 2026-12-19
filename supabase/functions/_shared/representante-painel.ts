// M91 — Painel do representante (Luiz, 04 e 05/12/2026). Ele entra com e-mail e senha, pelo mesmo login do Atlas.
// Quem é representante o SERVIDOR decide: o e-mail confirmado do login tem de ser o e-mail de um representante cadastrado.
// Tudo aqui é só leitura e só da carteira de quem está logado: nenhuma rota recebe o id de outro representante.
import { lerIdiomaFuso } from './representantes.ts'
import type { DepsAdmin } from './admin.ts'
import { base, centavos, chaveMes, contaDe, FAIXA_INICIAL, FAIXAS, linha, mesAnterior } from './representantes.ts'
import { ErroRegra, type Representante } from './tipos.ts'

type DepsRep = Pick<DepsAdmin, 'store' | 'agora' | 'autenticarPortal'>
/** Quantos meses de recebimentos o painel mostra (o mês de agora e os anteriores). */
export const MESES_NO_PAINEL = 24 // Luiz, 13/12/2026: 2 anos de recebimentos

export async function representanteLogado(d: DepsRep, jwt: string): Promise<Representante> {
  const u = await d.autenticarPortal(jwt)
  if (!u) throw new ErroRegra('nao_autenticado', 'Entre de novo com o seu e-mail e a sua senha.', 401)
  const email = u.email.trim().toLowerCase()
  const r = (await d.store.listarRepresentantes()).find((x) => x.email === email)
  if (!r) throw new ErroRegra('nao_representante', 'Esse e-mail não é de um representante do Atlas. Confira se entrou com o mesmo e-mail do seu cadastro.', 403)
  return r
}

export async function euRepresentante(d: DepsRep, jwt: string) {
  const r = await representanteLogado(d, jwt)
  return { nome: r.nome, email: r.email, situacao: r.situacao, idioma: r.idioma === 'en' ? 'en' : 'pt', fuso: r.fuso ?? null }
}

/** M157: o representante troca o idioma no painel (e manda o fuso do aparelho, para os e-mails saírem no horário dele). */
export async function salvarIdioma(d: DepsRep, jwt: string, p: Record<string, unknown>) {
  const r = await representanteLogado(d, jwt)
  const set = lerIdiomaFuso({ idioma: p.idioma, fuso: p.fuso })
  if (!set.idioma) throw new ErroRegra('idioma_invalido', 'Escolha Português ou English.', 400)
  await d.store.atualizarRepresentante(r.id, set)
  return { ok: true }
}

/** Quanto falta, no faturamento bruto deste mês, para o próximo degrau (que vale no mês seguinte). null = já está no mais alto. */
function proximaFaixa(faturouNoMes: number): { faixa: number; falta: number } | null {
  const degraus = [...FAIXAS].sort((a, b) => a[0] - b[0])
  const prox = degraus.find(([piso]) => faturouNoMes < piso)
  return prox ? { faixa: prox[1], falta: centavos(prox[0] - faturouNoMes) } : null
}

/** Início, clientes e recebimentos de quem está logado. */
export async function painelRepresentante(d: DepsRep, jwt: string) {
  const r = await representanteLogado(d, jwt)
  // Os fictícios de teste ligados a ele aparecem só aqui (Luiz, 13/12/2026).
  const b = await base(d, { comTeste: true })
  const c = contaDe(r, b)
  const licDoCliente = new Map(b.licencas.map((l) => [l.cliente_id, l]))
  const carteira = c.carteira.slice(0, 2000)
  const uso = await d.store.usoDasLicencas(carteira.map((cli) => licDoCliente.get(cli.id)?.id).filter((x): x is string => !!x))
  const clientes = await Promise.all(carteira.map(async (cli) => {
    const l = licDoCliente.get(cli.id)
    const u = (l && uso.get(l.id)) || { ultimo: null, obras: 0 }
    const plano = l ? await d.store.planoDaLicenca(l.id) : null
    const pagou = c.pagoNoMes.get(cli.id) ?? 0
    const parte = c.faturou_mes > 0 ? pagou / c.faturou_mes : 0
    return {
      nome: cli.empresa || cli.nome_tratamento, email: cli.email_compra, cidade: cli.cidade ?? null, uf: cli.uf ?? null,
      plano: plano?.plano ?? null, ciclo: plano?.ciclo ?? null,
      situacao: !l || l.status === 'cancelada' ? 'cancelada' : l.status === 'ativa' ? 'em_dia' : l.status,
      pagou_mes: centavos(pagou), rende_mes: centavos(c.recebe_mes * parte),
      desde: l?.comprada_em ? l.comprada_em.toISOString() : null,
      ultimo_uso: u.ultimo ? u.ultimo.toISOString() : null, obras: u.obras, uso: nivelDeUso(u.ultimo, b.agora),
    }
  }))
  const agora = chaveMes(b.agora)
  const entrou = chaveMes(r.criado_em)
  const recebimentos: Array<{ mes: string; faturou: number; liquido: number; faixa: number; valor: number; fechado: boolean; pagantes: number }> = []
  for (let mes = agora, i = 0; i < MESES_NO_PAINEL && mes >= entrou; mes = mesAnterior(mes), i += 1) {
    const m = mes === agora ? c : contaDe(r, b, mes)
    recebimentos.push({ mes, faturou: m.faturou_mes, liquido: m.liquido_mes, faixa: m.faixa, valor: m.recebe_mes, fechado: mes !== agora, pagantes: [...m.pagoNoMes.values()].filter((v) => v > 0).length })
  }
  const l = linha(r, c)
  return {
    representante: {
      nome: l.nome, cidade: l.cidade, uf: l.uf, codigo: l.codigo, link: l.link, situacao: l.situacao, desligado_em: l.desligado_em, recebe_ate: l.recebe_ate,
      clientes: l.clientes, faturou_mes: l.faturou_mes, liquido_mes: l.liquido_mes, fechou_mes_anterior: l.fechou_mes_anterior, faixa: l.faixa, recebe_mes: l.recebe_mes,
      proxima: r.situacao === 'desligado' ? null : proximaFaixa(c.faturou_mes),
    },
    clientes,
    recebimentos,
    // Projeção (13/12/2026): as faixas do programa, para a tela fazer o "e se eu fechar…" com a mesma regra.
    faixas: [...FAIXAS].map(([piso, faixa]) => ({ piso, faixa })).concat([{ piso: 0, faixa: FAIXA_INICIAL }]).sort((a, x) => a.piso - x.piso),
    metas: r.metas ?? { receita: null, clientes: null, reunioes: null },
    modelos: r.modelos ?? null,
  }
}

export type NivelDeUso = 'muito_ativo' | 'ativo' | 'pouco_uso' | 'parado'
/** Uso do Atlas pelo último sinal das obras: até 1 dia, muito ativo; até 7, ativo; até 21, pouco uso; depois (ou nunca), parado. */
export function nivelDeUso(ultimo: Date | null, agora: Date): NivelDeUso {
  if (!ultimo) return 'parado'
  const dias = (agora.getTime() - ultimo.getTime()) / 86_400_000
  return dias <= 1 ? 'muito_ativo' : dias <= 7 ? 'ativo' : dias <= 21 ? 'pouco_uso' : 'parado'
}

const META_MAX = { receita: 10_000_000, clientes: 10_000, reunioes: 10_000 }
/** Metas do mês do representante. Vazio apaga aquela meta. */
export async function salvarMetas(d: DepsRep, jwt: string, p: Record<string, unknown>) {
  const r = await representanteLogado(d, jwt)
  const ler = (k: keyof typeof META_MAX): number | null => {
    const v = p[k]
    if (v === undefined || v === null || v === '') return null
    const n = typeof v === 'number' ? v : Number(String(v).replace(/\./g, '').replace(',', '.'))
    if (!Number.isFinite(n) || n < 0 || n > META_MAX[k]) throw new ErroRegra('meta_invalida', 'Confira a meta: use só números, como 1500 ou 4.')
    return k === 'receita' ? Math.round(n * 100) / 100 : Math.round(n)
  }
  const metas = { receita: ler('receita'), clientes: ler('clientes'), reunioes: ler('reunioes') }
  await d.store.atualizarRepresentante(r.id, { metas })
  return { metas }
}

/** Modelos de mensagem (Luiz, 13/12/2026, 14h22): até 20, título até 40 letras e texto até 1000. A lista toda é salva de uma vez. */
export async function salvarModelos(d: DepsRep, jwt: string, p: Record<string, unknown>) {
  const r = await representanteLogado(d, jwt)
  const invalido = () => new ErroRegra('modelo_invalido', 'Confira os modelos: cada um precisa de um título (até 40 letras) e de um texto (até 1.000 letras), e cabem até 20.')
  if (!Array.isArray(p.modelos) || p.modelos.length > 20) throw invalido()
  const modelos = p.modelos.map((x: unknown) => {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    const titulo = typeof o.titulo === 'string' ? o.titulo.trim() : ''
    const texto = typeof o.texto === 'string' ? o.texto.trim() : ''
    if (!titulo || titulo.length > 40 || !texto || texto.length > 1000) throw invalido()
    const id = typeof o.id === 'string' && /^[\w-]{1,40}$/.test(o.id) ? o.id : `m-${crypto.randomUUID().slice(0, 8)}`
    return { id, titulo, texto }
  })
  await d.store.atualizarRepresentante(r.id, { modelos })
  return { modelos }
}

/** Análises (Luiz, 13/12/2026, 14h24): as reuniões de cada mês (as canceladas não contam), nos últimos 24 meses. */
export async function analisesRepresentante(d: DepsRep, jwt: string) {
  const r = await representanteLogado(d, jwt)
  const agora = chaveMes(d.agora())
  let primeiro = agora
  for (let i = 1; i < MESES_NO_PAINEL; i += 1) primeiro = mesAnterior(primeiro)
  const desde = new Date(`${primeiro}-01T03:00:00Z`) // meia-noite em Brasília
  const cont = new Map<string, number>()
  for (const c of await d.store.conversasDoRep(r.id, desde)) {
    if (c.situacao === 'cancelada') continue
    const mes = chaveMes(c.inicio)
    cont.set(mes, (cont.get(mes) ?? 0) + 1)
  }
  return { reunioes: [...cont.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([mes, quantas]) => ({ mes, quantas })) }
}
