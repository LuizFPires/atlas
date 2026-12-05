// M91 — Painel do representante (Luiz, 04 e 05/12/2026). Ele entra com e-mail e senha, pelo mesmo login do Atlas.
// Quem é representante o SERVIDOR decide: o e-mail confirmado do login tem de ser o e-mail de um representante cadastrado.
// Tudo aqui é só leitura e só da carteira de quem está logado: nenhuma rota recebe o id de outro representante.
import type { DepsAdmin } from './admin.ts'
import { base, centavos, chaveMes, contaDe, FAIXAS, linha, mesAnterior } from './representantes.ts'
import { ErroRegra, type Representante } from './tipos.ts'

type DepsRep = Pick<DepsAdmin, 'store' | 'agora' | 'autenticarPortal'>
/** Quantos meses de recebimentos o painel mostra (o mês de agora e os anteriores). */
export const MESES_NO_PAINEL = 12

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
  return { nome: r.nome, email: r.email, situacao: r.situacao }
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
  const b = await base(d)
  const c = contaDe(r, b)
  const licDoCliente = new Map(b.licencas.map((l) => [l.cliente_id, l]))
  const clientes = await Promise.all(c.carteira.slice(0, 2000).map(async (cli) => {
    const l = licDoCliente.get(cli.id)
    const plano = l ? await d.store.planoDaLicenca(l.id) : null
    const pagou = c.pagoNoMes.get(cli.id) ?? 0
    const parte = c.faturou_mes > 0 ? pagou / c.faturou_mes : 0
    return {
      nome: cli.empresa || cli.nome_tratamento, email: cli.email_compra, cidade: cli.cidade ?? null, uf: cli.uf ?? null,
      plano: plano?.plano ?? null, ciclo: plano?.ciclo ?? null,
      situacao: !l || l.status === 'cancelada' ? 'cancelada' : l.status === 'ativa' ? 'em_dia' : l.status,
      pagou_mes: centavos(pagou), rende_mes: centavos(c.recebe_mes * parte),
    }
  }))
  const agora = chaveMes(b.agora)
  const entrou = chaveMes(r.criado_em)
  const recebimentos: Array<{ mes: string; faturou: number; liquido: number; faixa: number; valor: number; fechado: boolean }> = []
  for (let mes = agora, i = 0; i < MESES_NO_PAINEL && mes >= entrou; mes = mesAnterior(mes), i += 1) {
    const m = mes === agora ? c : contaDe(r, b, mes)
    recebimentos.push({ mes, faturou: m.faturou_mes, liquido: m.liquido_mes, faixa: m.faixa, valor: m.recebe_mes, fechado: mes !== agora })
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
  }
}
