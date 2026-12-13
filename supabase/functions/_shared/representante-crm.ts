// M91 parte 2 — CRM do representante (Luiz, 05/12/2026), aproveitando o Pipeflow CRM dele:
// contatos (os "leads"), quadro de negócios (as etapas e a conta da posição ao soltar o cartão vêm do Pipeflow) e histórico.
// Regra que não muda: toda rota começa em `representanteLogado` e toda leitura e escrita leva o id de quem entrou.
// Nenhuma rota aceita o id de outro representante; o que é de outro responde 404, como se não existisse.
import type { DepsAdmin } from './admin.ts'
import { UFS } from './geo.ts'
import { representanteLogado } from './representante-painel.ts'
import { type AtividadeRep, type ContatoRep, ErroRegra, type EtapaNegocioRep, type NegocioRep, type Representante, type SituacaoContatoRep, type TipoAtividadeRep } from './tipos.ts'

type DepsRep = Pick<DepsAdmin, 'store' | 'agora' | 'autenticarPortal'>

/** As colunas do quadro, na ordem. Pipeflow: new, contacted, proposal, negotiation, won, lost; aqui entra "conversa marcada" (agendamento). */
export const ETAPAS_NEGOCIO: readonly EtapaNegocioRep[] = ['novo', 'conversa_marcada', 'conversando', 'proposta', 'negociacao', 'ganho', 'perdido']
export const SITUACOES_CONTATO: readonly SituacaoContatoRep[] = ['novo', 'em_contato', 'convertido', 'perdido']
export const TIPOS_ATIVIDADE: readonly TipoAtividadeRep[] = ['ligacao', 'whatsapp', 'email', 'reuniao', 'nota']
/** Folga entre cartões vizinhos: deixa espaço para soltar no meio sem renumerar a coluna. */
export const PASSO_POSICAO = 1024
const MAX_POR_REPRESENTANTE = 2000

/** Posição do cartão solto entre o vizinho de cima e o de baixo (regra do Pipeflow): só o cartão movido é salvo. */
export function posicaoAoSoltar(acima: number | undefined, abaixo: number | undefined): number {
  if (acima !== undefined && abaixo !== undefined) return (acima + abaixo) / 2
  if (acima !== undefined) return acima + PASSO_POSICAO
  if (abaixo !== undefined) return abaixo - PASSO_POSICAO
  return PASSO_POSICAO
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const ouNulo = (v: unknown, max: number) => texto(v, max) || null
const tem = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

/** Desligado só olha: a parceria acabou, o que ele registrou continua visível para ele. */
function podeEscrever(r: Representante) {
  if (r.situacao === 'desligado') throw new ErroRegra('parceria_encerrada', 'A sua parceria com o Atlas foi encerrada. Você ainda vê os seus contatos e negócios, mas não dá mais para criar nem mudar.', 403)
}
const semContato = () => new ErroRegra('contato_nao_encontrado', 'Não achei esse contato. Volte à lista e abra de novo.', 404)
const semNegocio = () => new ErroRegra('negocio_nao_encontrado', 'Não achei esse negócio. Volte ao quadro e abra de novo.', 404)

const contatoParaFora = (c: ContatoRep) => ({ id: c.id, nome: c.nome, email: c.email, telefone: c.telefone, empresa: c.empresa, cargo: c.cargo, cidade: c.cidade, uf: c.uf, situacao: c.situacao, origem: c.origem, criado_em: c.criado_em })
/** A primeira chegada em cada coluna fica guardada; voltar para uma coluna não troca a data. */
const chegou = (n: NegocioRep, etapa: NegocioRep['etapa'], agora: Date) => (n.etapas_em?.[etapa] ? { ...n.etapas_em } : { ...n.etapas_em, [etapa]: agora.toISOString() })
const negocioParaFora = (n: NegocioRep, contatos: Map<string, ContatoRep>) => {
  const c = n.contato_id ? contatos.get(n.contato_id) : undefined
  return { id: n.id, titulo: n.titulo, valor: n.valor, etapa: n.etapa, prazo: n.prazo, posicao: n.posicao, contato_id: n.contato_id, contato_nome: c?.nome ?? null, contato_empresa: c?.empresa ?? null, criado_em: n.criado_em, etapas_em: n.etapas_em ?? {} }
}

/** Tudo do CRM de quem está logado: contatos (mais novos primeiro) e negócios (na ordem das posições). */
export async function crmDoRepresentante(d: DepsRep, jwt: string) {
  const r = await representanteLogado(d, jwt)
  const [contatos, negocios, ultimos] = await Promise.all([d.store.contatosDoRep(r.id), d.store.negociosDoRep(r.id), d.store.ultimosContatosDoRep(r.id)])
  const mapa = new Map(contatos.map((c) => [c.id, c]))
  return { contatos: contatos.map((c) => ({ ...contatoParaFora(c), ultimo_contato: ultimos.get(c.id)?.toISOString() ?? null })), negocios: negocios.map((n) => negocioParaFora(n, mapa)) }
}

export async function salvarContato(d: DepsRep, jwt: string, p: Record<string, unknown>) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  const set: Partial<Omit<ContatoRep, 'id' | 'representante_id' | 'criado_em' | 'origem'>> = {}
  const novo = typeof p.id !== 'string' || !p.id
  if (novo || tem(p, 'nome')) {
    const nome = texto(p.nome, 80)
    if (nome.length < 2) throw new ErroRegra('nome_invalido', 'Escreva o nome do contato.', 400)
    set.nome = nome
  }
  if (novo || tem(p, 'email')) {
    const email = texto(p.email, 160).toLowerCase()
    if (email && !EMAIL_RE.test(email)) throw new ErroRegra('email_invalido', 'Confira o e-mail: ele precisa ter um @ e um final, como .com.br. Se não souber, deixe em branco.', 400)
    set.email = email || null
  }
  if (novo || tem(p, 'telefone')) { const t = texto(p.telefone, 30); set.telefone = t.length >= 8 ? t : null }
  if (novo || tem(p, 'empresa')) set.empresa = ouNulo(p.empresa, 120)
  if (novo || tem(p, 'cargo')) set.cargo = ouNulo(p.cargo, 60)
  if (novo || tem(p, 'cidade')) set.cidade = ouNulo(p.cidade, 80)
  if (novo || tem(p, 'uf')) { const uf = texto(p.uf, 2).toUpperCase(); set.uf = (UFS as readonly string[]).includes(uf) ? uf : null }
  if (tem(p, 'situacao')) {
    if (!SITUACOES_CONTATO.includes(p.situacao as SituacaoContatoRep)) throw new ErroRegra('situacao_invalida', 'Escolha uma situação da lista: novo, em contato, convertido ou perdido.', 400)
    set.situacao = p.situacao as SituacaoContatoRep
  }
  if (novo) {
    if ((await d.store.contatosDoRep(r.id)).length >= MAX_POR_REPRESENTANTE) throw new ErroRegra('limite_de_contatos', `Você chegou a ${MAX_POR_REPRESENTANTE} contatos. Apague os que não usa mais para cadastrar outros.`, 409)
    const c = await d.store.criarContatoRep({ representante_id: r.id, nome: set.nome as string, email: set.email ?? null, telefone: set.telefone ?? null, empresa: set.empresa ?? null, cargo: set.cargo ?? null, cidade: set.cidade ?? null, uf: set.uf ?? null, situacao: set.situacao ?? 'novo', origem: 'manual', criado_em: d.agora() })
    return { contato: contatoParaFora(c) }
  }
  const c = await d.store.atualizarContatoRep(r.id, p.id as string, set)
  if (!c) throw semContato()
  return { contato: contatoParaFora(c) }
}

export async function apagarContato(d: DepsRep, jwt: string, p: { id?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  if (typeof p.id !== 'string' || !(await d.store.apagarContatoRep(r.id, p.id))) throw semContato()
  return { ok: true }
}

async function contatoDele(d: DepsRep, r: Representante, id: unknown): Promise<ContatoRep> {
  const c = typeof id === 'string' ? (await d.store.contatosDoRep(r.id)).find((x) => x.id === id) : undefined
  if (!c) throw semContato()
  return c
}
const atividadeParaFora = (a: AtividadeRep) => ({ id: a.id, tipo: a.tipo, descricao: a.descricao, ocorreu_em: a.ocorreu_em, arquivada_em: a.arquivada_em ?? null })

/** Luiz, 13/12/2026 (17h12): a anotação resolvida vai para "Arquivadas" (arquivar: true) e volta quando ele quiser (false). */
export async function arquivarAtividade(d: DepsRep, jwt: string, p: { id?: unknown; arquivar?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  const a = typeof p.id === 'string' ? await d.store.arquivarAtividadeRep(r.id, p.id, p.arquivar === false ? null : d.agora()) : null
  if (!a) throw new ErroRegra('atividade_nao_encontrada', 'Não achei essa anotação. Volte à lista e tente de novo.', 404)
  return { atividade: atividadeParaFora(a) }
}

export async function historicoDoContato(d: DepsRep, jwt: string, p: { id?: unknown }) {
  const r = await representanteLogado(d, jwt)
  const c = await contatoDele(d, r, p.id)
  return { contato: contatoParaFora(c), atividades: (await d.store.atividadesDoContatoRep(r.id, c.id)).map(atividadeParaFora) }
}

export async function criarAtividade(d: DepsRep, jwt: string, p: { contato_id?: unknown; tipo?: unknown; descricao?: unknown; ocorreu_em?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  const c = await contatoDele(d, r, p.contato_id)
  if (!TIPOS_ATIVIDADE.includes(p.tipo as TipoAtividadeRep)) throw new ErroRegra('tipo_invalido', 'Escolha o tipo: ligação, WhatsApp, e-mail, reunião ou nota.', 400)
  const descricao = texto(p.descricao, 2000)
  if (!descricao) throw new ErroRegra('descricao_invalida', 'Escreva o que aconteceu, com as suas palavras.', 400)
  const agora = d.agora()
  let quando = agora
  if (p.ocorreu_em !== undefined && p.ocorreu_em !== null && p.ocorreu_em !== '') {
    quando = new Date(String(p.ocorreu_em))
    // Aceita o passado e uma folga de um dia (fuso); o histórico é do que já aconteceu.
    if (Number.isNaN(quando.getTime()) || quando.getTime() > agora.getTime() + 24 * 3600_000 || quando.getUTCFullYear() < 2020) throw new ErroRegra('data_invalida', 'Confira a data: o histórico guarda o que já aconteceu.', 400)
  }
  const a = await d.store.criarAtividadeRep({ representante_id: r.id, contato_id: c.id, tipo: p.tipo as TipoAtividadeRep, descricao, ocorreu_em: quando })
  return { atividade: atividadeParaFora(a) }
}

/** "297", 297, "297,00" e "1.297,50" valem; negativo, texto e valor absurdo não. */
function lerValor(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) : v === undefined || v === null || v === '' ? 0 : NaN
  if (!Number.isFinite(n) || n < 0 || n > 9_999_999_999) throw new ErroRegra('valor_invalido', 'Confira o valor: use só números, como 297 ou 297,00.', 400)
  return Math.round(n * 100) / 100
}
function lerEtapa(v: unknown): EtapaNegocioRep {
  if (!ETAPAS_NEGOCIO.includes(v as EtapaNegocioRep)) throw new ErroRegra('etapa_invalida', 'Escolha uma etapa do quadro.', 400)
  return v as EtapaNegocioRep
}
function lerPrazo(v: unknown): string | null {
  if (v === undefined || v === null || v === '') return null
  const s = String(v)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(new Date(`${s}T12:00:00Z`).getTime())) throw new ErroRegra('prazo_invalido', 'Confira o prazo: escolha o dia no calendário.', 400)
  return s
}
const fimDaColuna = (negocios: NegocioRep[], etapa: EtapaNegocioRep, menosId?: string) =>
  posicaoAoSoltar(negocios.filter((n) => n.etapa === etapa && n.id !== menosId).reduce<number | undefined>((m, n) => (m === undefined || n.posicao > m ? n.posicao : m), undefined), undefined)

export async function salvarNegocio(d: DepsRep, jwt: string, p: Record<string, unknown>) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  const [contatos, negocios] = await Promise.all([d.store.contatosDoRep(r.id), d.store.negociosDoRep(r.id)])
  const mapa = new Map(contatos.map((c) => [c.id, c]))
  const novo = typeof p.id !== 'string' || !p.id
  const atual = novo ? undefined : negocios.find((n) => n.id === p.id)
  if (!novo && !atual) throw semNegocio()
  const set: Partial<Omit<NegocioRep, 'id' | 'representante_id' | 'criado_em'>> = {}
  if (novo || tem(p, 'titulo')) {
    const titulo = texto(p.titulo, 100)
    if (titulo.length < 2) throw new ErroRegra('titulo_invalido', 'Dê um nome ao negócio, como "Plano Team da Loja da Ju".', 400)
    set.titulo = titulo
  }
  if (novo || tem(p, 'valor')) set.valor = lerValor(p.valor)
  if (tem(p, 'etapa')) set.etapa = lerEtapa(p.etapa)
  if (novo || tem(p, 'prazo')) set.prazo = lerPrazo(p.prazo)
  if (novo || tem(p, 'contato_id')) {
    const id = p.contato_id === undefined || p.contato_id === null || p.contato_id === '' ? null : String(p.contato_id)
    if (id && !mapa.has(id)) throw semContato()
    set.contato_id = id
  }
  if (novo) {
    if (negocios.length >= MAX_POR_REPRESENTANTE) throw new ErroRegra('limite_de_negocios', `Você chegou a ${MAX_POR_REPRESENTANTE} negócios. Apague os antigos para criar outros.`, 409)
    const etapa = set.etapa ?? 'novo'
    const n = await d.store.criarNegocioRep({ representante_id: r.id, contato_id: set.contato_id ?? null, titulo: set.titulo as string, valor: set.valor ?? 0, etapa, prazo: set.prazo ?? null, posicao: fimDaColuna(negocios, etapa), criado_em: d.agora(), etapas_em: { [etapa]: d.agora().toISOString() } })
    return { negocio: negocioParaFora(n, mapa) }
  }
  // Mudou de etapa pelo formulário: vai para o fim da coluna nova. Mesma etapa: a posição fica.
  if (set.etapa && atual && set.etapa !== atual.etapa) { set.posicao = fimDaColuna(negocios, set.etapa, atual.id); set.etapas_em = chegou(atual, set.etapa, d.agora()) }
  const n = await d.store.atualizarNegocioRep(r.id, p.id as string, set)
  if (!n) throw semNegocio()
  return { negocio: negocioParaFora(n, mapa) }
}

/** Arrastar e soltar (ou o botão "Mover"): a tela calcula a posição pela média dos vizinhos e só este cartão é salvo. */
export async function moverNegocio(d: DepsRep, jwt: string, p: { id?: unknown; etapa?: unknown; posicao?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  const etapa = lerEtapa(p.etapa)
  if (typeof p.posicao !== 'number' || !Number.isFinite(p.posicao) || Math.abs(p.posicao) > 1e12) throw new ErroRegra('posicao_invalida', 'Não consegui guardar o lugar do cartão. Solte de novo.', 400)
  const atual = typeof p.id === 'string' ? (await d.store.negociosDoRep(r.id)).find((x) => x.id === p.id) : undefined
  const n = atual ? await d.store.atualizarNegocioRep(r.id, atual.id, { etapa, posicao: p.posicao, ...(etapa !== atual.etapa ? { etapas_em: chegou(atual, etapa, d.agora()) } : {}) }) : null
  if (!n) throw semNegocio()
  return { negocio: negocioParaFora(n, new Map((await d.store.contatosDoRep(r.id)).map((c) => [c.id, c]))) }
}

export async function apagarNegocio(d: DepsRep, jwt: string, p: { id?: unknown }) {
  const r = await representanteLogado(d, jwt)
  podeEscrever(r)
  if (typeof p.id !== 'string' || !(await d.store.apagarNegocioRep(r.id, p.id))) throw semNegocio()
  return { ok: true }
}

/** Anotações em cartões (Luiz, 13/12/2026, 14h22): as 300 atividades mais novas dele, com o nome e a empresa do contato. */
export async function anotacoesDoRepresentante(d: DepsRep, jwt: string) {
  const r = await representanteLogado(d, jwt)
  const [contatos, atividades] = await Promise.all([d.store.contatosDoRep(r.id), d.store.atividadesDoRep(r.id, 300)])
  const mapa = new Map(contatos.map((c) => [c.id, c]))
  return { atividades: atividades.map((a) => ({ ...atividadeParaFora(a), contato_id: a.contato_id, contato_nome: mapa.get(a.contato_id)?.nome ?? null, contato_empresa: mapa.get(a.contato_id)?.empresa ?? null })) }
}
