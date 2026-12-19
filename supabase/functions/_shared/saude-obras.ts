// Saúde das obras e onde o cliente trava (Luiz, 18/12/2026; canvas AdminSaude e AdminFunil aprovados, "SIM" 19/12 05h54).
// O computador do dono manda um RETRATO de cada obra (em que etapa chegou e quando, e o que o vigia achou por regra fixa); o
// servidor junta com o que já sabe (as travas de cota, o último retrato, a versão dos outros computadores) e o admin lê.
// Mesma auth das travas (e-mail + computador + token do dispositivo); a licença vem do servidor, nunca do corpo.
import { adminLogado, type DepsAdmin } from './admin.ts'
import { limparTexto } from './status-obras.ts'
import { licencaDoDispositivo } from './travas.ts'
import { type Deps, ErroRegra, type SaudeObra } from './tipos.ts'

/** As etapas da obra, na ordem. "Contas" fica dentro de "Começar": as contas são ligadas antes de a obra começar. */
export const ETAPAS = ['ideia', 'estilo', 'nome', 'telas', 'comecar', 'construcao', 'noar'] as const
export const NOMES_ETAPAS: Record<string, string> = { ideia: 'Ideia', estilo: 'Estilo', nome: 'Nome', telas: 'Telas', comecar: 'Contas e começar', construcao: 'Construção', noar: 'No ar' }
const ALERTAS = ['nuvem-nao-ligou', 'nuvem-falhou', 'esperando-dono', 'conta-caida'] as const
const MAX_OBRAS = 300
const DIA = 24 * 3600_000
const HORA = 3600_000
const invalido = () => new ErroRegra('saude_invalida', 'Retrato das obras inválido.', 400)

function data(v: unknown, agora: Date): string | null {
  if (typeof v !== 'string') return null
  const t = Date.parse(v)
  if (Number.isNaN(t) || t > agora.getTime() + 5 * 60_000 || t < Date.UTC(2025, 0, 1)) return null
  return new Date(t).toISOString()
}

/** Confere o lote inteiro: formato errado recusa tudo; etapa ou alerta que o servidor não conhece é ignorado. */
export function validarSaude(entrada: unknown, versao: unknown, agora: Date): { obras: Array<Omit<SaudeObra, 'licenca_id'>>; versao: string } {
  if (typeof versao !== 'string' || !/^\d{1,4}(\.\d{1,6}){0,3}$/.test(versao)) throw invalido()
  if (!Array.isArray(entrada) || entrada.length > MAX_OBRAS) throw invalido()
  const obras = entrada.map((x) => {
    if (!x || typeof x !== 'object') throw invalido()
    const o = x as Record<string, unknown>
    if (typeof o.obra_id !== 'string' || !/^[\w.-]{1,64}$/.test(o.obra_id) || o.obra_id.includes('..')) throw invalido()
    const etapasBrutas = o.etapas && typeof o.etapas === 'object' && !Array.isArray(o.etapas) ? o.etapas as Record<string, unknown> : {}
    const etapas: Record<string, string> = {}
    for (const e of ETAPAS) { const d = data(etapasBrutas[e], agora); if (d) etapas[e] = d }
    const alertas = (Array.isArray(o.alertas) ? o.alertas : []).slice(0, 10).flatMap((a) => {
      const y = a && typeof a === 'object' ? a as Record<string, unknown> : {}
      const desde = data(y.desde, agora)
      if (!(ALERTAS as readonly string[]).includes(String(y.tipo)) || !desde) return []
      const detalhe = typeof y.detalhe === 'string' && /^[a-z0-9-]{1,40}$/.test(y.detalhe) ? y.detalhe : undefined
      return [{ tipo: String(y.tipo), desde, ...(detalhe ? { detalhe } : {}) }]
    })
    return { obra_id: o.obra_id, obra_nome: limparTexto(o.obra_nome, 80) || o.obra_id, etapas, alertas, versao, atualizado_em: agora }
  })
  return { obras, versao }
}

export async function enviarSaude(d: Deps, a: { email: unknown; computador_hash: unknown; token_dispositivo: string; obras: unknown; versao: unknown }) {
  const lic = await licencaDoDispositivo(d, a, 'saude', 60)
  const { obras } = validarSaude(a.obras, a.versao, d.agora())
  await d.store.salvarSaude(obras.map((o) => ({ ...o, licenca_id: lic.id })))
  return { ok: true as const, gravadas: obras.length }
}

const COTA = /cota|limite do (seu )?plano|plano do claude/i
const versaoNum = (v: string) => v.split('.').reduce((n, p) => n * 100_000 + (Number(p) || 0), 0)
const DETALHES_NUVEM: Record<string, string> = {
  'nuvem-segredo': 'O GitHub recusou a chave da nuvem: pedir para religar o GitHub',
  'nuvem-workflow': 'O GitHub não aceitou o arquivo da nuvem',
  'nuvem-sem-github': 'A obra ainda não foi para o GitHub',
  'nuvem-claude-nao-autorizou': 'Falta autorizar o Claude para a nuvem',
  'sem-app': 'Falta liberar o app do Atlas no GitHub',
  'sem-claude': 'Falta autorizar o Claude para a nuvem',
  'sem-github': 'A obra ainda não foi para o GitHub',
}

type Achado = { licenca_id: string; obra_id: string; obra_nome: string; cliente: string; tipo: string; texto: string; desde: string; detalhe: string; gravidade: 'atencao' | 'vigiar' }

/** Painel do Luiz: o que travou em silêncio, por regra fixa. "Atenção" primeiro, o mais antigo antes. */
export async function painelSaude(d: DepsAdmin, jwt: string) {
  await adminLogado(d, jwt)
  const agora = d.agora()
  const [retratos, travas, clientes, licencas] = await Promise.all([d.store.saudeRecentes(new Date(agora.getTime() - 30 * DIA), 5000), d.store.travasRecentes(new Date(agora.getTime() - 7 * DIA), 5000), d.store.listarClientes(), d.store.listarLicencas()])
  const nome = (licencaId: string) => { const l = licencas.find((x) => x.id === licencaId); const c = l ? clientes.find((x) => x.id === l.cliente_id) : null; return c ? (c.nome_tratamento || c.email_compra) : 'cliente' }
  const recentes = retratos.filter((r) => agora.getTime() - r.atualizado_em.getTime() <= 7 * DIA)
  const maior = recentes.reduce((m, r) => (versaoNum(r.versao) > versaoNum(m) ? r.versao : m), '0')
  const achados: Achado[] = []
  for (const r of retratos) {
    const base = { licenca_id: r.licenca_id, obra_id: r.obra_id, obra_nome: r.obra_nome, cliente: nome(r.licenca_id) }
    const idade = (iso: string) => agora.getTime() - Date.parse(iso)
    for (const a of r.alertas) {
      if (a.tipo === 'nuvem-nao-ligou') achados.push({ ...base, tipo: a.tipo, texto: 'Nuvem escolhida, mas a obra nunca ligou', desde: a.desde, detalhe: a.detalhe && DETALHES_NUVEM[a.detalhe] ? DETALHES_NUVEM[a.detalhe] : 'O aviso "ligar agora" já aparece para ele', gravidade: idade(a.desde) >= DIA ? 'atencao' : 'vigiar' })
      else if (a.tipo === 'nuvem-falhou') achados.push({ ...base, tipo: a.tipo, texto: 'A nuvem do GitHub não ligou', desde: a.desde, detalhe: (a.detalhe && DETALHES_NUVEM[a.detalhe]) || 'O Atlas tenta de novo sozinho', gravidade: 'atencao' })
      else if (a.tipo === 'esperando-dono') achados.push({ ...base, tipo: a.tipo, texto: 'Parada esperando o dono', desde: a.desde, detalhe: 'Uma pergunta ou aprovação sem resposta', gravidade: idade(a.desde) >= 2 * DIA ? 'atencao' : 'vigiar' })
      else if (a.tipo === 'conta-caida') achados.push({ ...base, tipo: a.tipo, texto: 'Uma conta caiu: o colocar no ar falha', desde: a.desde, detalhe: 'Pedir para religar a conta', gravidade: 'atencao' })
    }
    const pronta = !!r.etapas.noar
    if (!pronta && agora.getTime() - r.atualizado_em.getTime() > 24 * HORA) {
      achados.push({ ...base, tipo: 'sem-sinal', texto: 'Sem sinal do computador', desde: r.atualizado_em.toISOString(), detalhe: r.etapas.construcao ? 'Obra no meio da construção' : 'Obra antes da construção', gravidade: 'vigiar' })
    }
    if (r.versao && versaoNum(r.versao) < versaoNum(maior)) {
      achados.push({ ...base, tipo: 'versao-antiga', texto: `Versão do Atlas antiga (${r.versao})`, desde: r.atualizado_em.toISOString(), detalhe: agora.getTime() - r.atualizado_em.getTime() > DIA ? 'O computador não abriu o Atlas desde então' : 'O Atlas atualiza quando abrir de novo', gravidade: 'vigiar' })
    }
    const cotas = travas.filter((t) => t.licenca_id === r.licenca_id && t.obra_id === r.obra_id && t.tipo === 'parada' && COTA.test(t.texto))
    if (cotas.length >= 3) {
      const primeira = cotas.reduce((m, t) => (t.em < m ? t.em : m), cotas[0].em)
      achados.push({ ...base, tipo: 'cota', texto: `A cota acabou ${cotas.length} vezes nesta semana`, desde: primeira.toISOString(), detalhe: 'Talvez valha sugerir um plano maior do Claude', gravidade: 'vigiar' })
    }
  }
  achados.sort((a, b) => (a.gravidade === b.gravidade ? Date.parse(a.desde) - Date.parse(b.desde) : a.gravidade === 'atencao' ? -1 : 1))
  const obrasCom = (g: 'atencao' | 'vigiar') => new Set(achados.filter((a) => a.gravidade === g).map((a) => `${a.licenca_id}|${a.obra_id}`))
  const atencao = obrasCom('atencao')
  const vigiar = new Set([...obrasCom('vigiar')].filter((k) => !atencao.has(k)))
  return { resumo: { atencao: atencao.size, vigiar: vigiar.size, saudaveis: retratos.length - atencao.size - vigiar.size, ativas: retratos.length }, obras: achados }
}

/** Onde o cliente trava: das obras que começaram nos últimos `dias`, quantas chegaram a cada etapa e quanto tempo cada uma levou. */
export async function painelFunil(d: DepsAdmin, jwt: string, dias: unknown) {
  await adminLogado(d, jwt)
  const n = dias === 7 || dias === 90 ? dias : 30
  const agora = d.agora()
  const desde = agora.getTime() - n * DIA
  const retratos = (await d.store.saudeRecentes(new Date(agora.getTime() - 180 * DIA), 10_000)).filter((r) => r.etapas.ideia && Date.parse(r.etapas.ideia) >= desde)
  const total = retratos.length
  const pct = (x: number) => (total ? Math.round((x / total) * 100) : 0)
  const etapas = ETAPAS.map((id, i) => {
    const chegaram = retratos.filter((r) => r.etapas[id]).length
    const prox = ETAPAS[i + 1]
    const tempos = prox ? retratos.filter((r) => r.etapas[id] && r.etapas[prox]).map((r) => Date.parse(r.etapas[prox]) - Date.parse(r.etapas[id])).filter((t) => t >= 0) : []
    return { id, nome: NOMES_ETAPAS[id], chegaram, pct: pct(chegaram), tempo_medio_ms: tempos.length ? Math.round(tempos.reduce((a, b) => a + b, 0) / tempos.length) : null }
  })
  let maisParam: { id: string; de_cada_100: number } | null = null
  for (let i = 1; i < etapas.length; i++) {
    const perda = etapas[i - 1].pct - etapas[i].pct
    if (perda > 0 && (!maisParam || perda > maisParam.de_cada_100)) maisParam = { id: etapas[i].id, de_cada_100: perda }
  }
  const comTempo = etapas.filter((e) => e.tempo_medio_ms !== null)
  const maisDemora = comTempo.length ? comTempo.reduce((m, e) => ((e.tempo_medio_ms ?? 0) > (m.tempo_medio_ms ?? 0) ? e : m)) : null
  const desistencias = retratos.filter((r) => {
    if (r.etapas.noar || r.etapas.construcao) return false
    const ultima = Math.max(...Object.values(r.etapas).map((x) => Date.parse(x)))
    return agora.getTime() - ultima > 7 * DIA
  }).length
  return { dias: n, total, etapas, mais_param: maisParam, mais_demora: maisDemora ? { id: maisDemora.id, ms: maisDemora.tempo_medio_ms } : null, desistencias }
}
