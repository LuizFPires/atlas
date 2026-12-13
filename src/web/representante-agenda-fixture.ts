// M92 — Agenda em modo demonstração (?fixture) e nos testes: as mesmas regras do servidor, só na memória desta aba.
import type { RepresentanteApi } from './representante-api'
import type { AgendaRep, ConversaRep, DiaAgenda, HorariosRep, ItemAgenda, TravaRep } from './representante-agenda'
import { DIAS_CURTOS, horaBonita } from './representante-agenda'

type MetodosAgenda = Pick<RepresentanteApi, 'agenda' | 'salvarHorarios' | 'salvarSala' | 'disponivel' | 'travar' | 'destravar' | 'marcar' | 'conversa' | 'naoConsigo' | 'trocarHorario' | 'livres'>

const pad = (n: number) => String(n).padStart(2, '0')
const isoDia = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dataDe = (dia: string) => new Date(`${dia}T12:00:00`)
const somar = (dia: string, n: number) => isoDia(new Date(dataDe(dia).getTime() + n * 86_400_000))
const semanaDia = (dia: string) => dataDe(dia).getDay()
const instante = (dia: string, hhmm: string) => `${dia}T${hhmm}:00-03:00`
const segundaDe = (dia: string) => somar(dia, -((semanaDia(dia) + 6) % 7))

export function agendaFixture(contatoDe: (id: string) => { nome: string; telefone: string | null } | undefined = () => undefined): MetodosAgenda {
  const ok = <T extends object>(v: T) => Promise.resolve({ ok: true as const, ...v })
  let horarios: HorariosRep = { dias: [1, 2, 3, 4, 5], inicio: '09:00', fim: '17:00' }
  let disponivelAte: string | null = null
  let sala: string | null = null
  let seq = 0
  // O próximo dia útil a partir de amanhã: a conversa da Juliana às 15h00 e a do Paulo no dia seguinte útil.
  let d1 = somar(isoDia(new Date()), 1)
  while ([0, 6].includes(semanaDia(d1))) d1 = somar(d1, 1)
  let d2 = somar(d1, 1)
  while ([0, 6].includes(semanaDia(d2))) d2 = somar(d2, 1)
  const conversa = (id: string, dia: string, hora: string, nome: string, resumo: ConversaRep['resumo']): ConversaRep => ({ id, inicio: instante(dia, hora), dia, hora: horaBonita(hora), semana_dia: DIAS_CURTOS[semanaDia(dia)], nome, email: `${id}@exemplo.com.br`, whatsapp: '(31) 90000-0000', cidade: 'Belo Horizonte', uf: 'MG', resumo, negocio_id: 'n2' })
  let conversas: ConversaRep[] = [
    conversa('c-juliana', d1, '15:00', 'Juliana Reis', { negocio: 'loja de roupas', quer: 'sistema de estoque', hoje: 'caderno e planilha', quem_usa: '3 pessoas', nao_pode_faltar: 'aviso de peça acabando e lista do que mais vende' }),
    conversa('c-renata', d1, '15:00', 'Renata Lopes', { negocio: 'ateliê' }),
    conversa('c-paulo', d2, '10:00', 'Paulo Mendes', { negocio: 'oficina' }),
  ]
  // Um horário já travado (dia seguinte útil, 16h00) para mostrar e destravar.
  let travas: TravaRep[] = [{ id: 't-0', inicio: instante(d2, '16:00'), fim: instante(d2, '17:00'), de: d2, ate: d2, das: '16h00', ate_hora: '17h00' }]
  const travado = (ini: string) => travas.some((t) => ini >= t.inicio && ini < t.fim)
  const slots = (dia: string) => {
    if (!horarios.dias.includes(semanaDia(dia))) return []
    const fora: string[] = []
    for (let h = Number(horarios.inicio.slice(0, 2)); h + 1 <= Number(horarios.fim.slice(0, 2)); h++) fora.push(`${pad(h)}:${horarios.inicio.slice(3, 5)}`)
    return fora
  }
  const diaDaSemana = (dia: string): DiaAgenda => {
    const s = slots(dia)
    const cs = conversas.filter((c) => c.dia === dia)
    const horas = [...new Set([...s, ...cs.map((c) => c.inicio.slice(11, 16))])].sort()
    const itens: ItemAgenda[] = horas.map((h) => {
      const ini = instante(dia, h)
      const juntas = cs.filter((x) => x.inicio === ini)
      const c = juntas[0]
      const tr = travas.find((t) => ini >= t.inicio && ini < t.fim)
      return c ? { inicio: ini, hora: horaBonita(h), tipo: 'marcada', nome: c.nome, conversa_id: c.id, pessoas: juntas.length, vagas: 3 } : tr ? { inicio: ini, hora: horaBonita(h), tipo: 'travado', trava_id: tr.id, motivo: tr.motivo ?? null } : { inicio: ini, hora: horaBonita(h), tipo: new Date(ini) < new Date() ? 'passou' : 'livre' }
    })
    return { dia, semana_dia: DIAS_CURTOS[semanaDia(dia)], atende: s.length > 0, dia_inteiro_travado: s.length > 0 && s.every((h) => travado(instante(dia, h))), itens }
  }
  const livresDe = (excluir?: string) => {
    const fora: Array<{ inicio: string; dia: string; semana_dia: string; hora: string }> = []
    for (let i = 0; i < 14; i++) {
      const dia = somar(isoDia(new Date()), i)
      for (const h of slots(dia)) {
        const ini = instante(dia, h)
        if (new Date(ini).getTime() > Date.now() + 3600_000 && !travado(ini) && conversas.filter((c) => c.id !== excluir && c.inicio === ini).length < 3) fora.push({ inicio: ini, dia, semana_dia: DIAS_CURTOS[semanaDia(dia)], hora: horaBonita(h) })
      }
    }
    return fora
  }
  return {
    agenda(janela) {
      // Na demonstração, "hoje" é o dia da conversa da Juliana (assim a semana aberta sempre tem conversas).
      const de = typeof janela === 'object' ? janela.de : segundaDe(janela ?? d1)
      const n = typeof janela === 'object' ? janela.dias : 7
      const ag: AgendaRep = {
        hoje: d1, agora: instante(d1, '08:00'),
        horarios, sala_video: sala, capacidade: 3, disponivel_ate: disponivelAte && new Date(disponivelAte) > new Date() ? disponivelAte : null, tem_whatsapp: true,
        semana: { de, ate: somar(de, n - 1), dias: Array.from({ length: n }, (_, i) => diaDaSemana(somar(de, i))) },
        proximas: [...conversas].sort((a, b) => a.inicio.localeCompare(b.inicio)), travas: [...travas],
      }
      return ok(ag)
    },
    salvarHorarios(h) { horarios = h; return ok({ horarios }) },
    salvarSala(s) { if (s && !/^https:\/\//.test(s)) return Promise.resolve({ ok: false as const, mensagem: 'Cole o link da sua sala de vídeo, começando com https://.' }); sala = s || null; return ok({ sala_video: sala }) },
    disponivel(ligado) { disponivelAte = ligado ? new Date(Date.now() + 2 * 3600_000).toISOString() : null; return ok({ disponivel_ate: disponivelAte }) },
    travar(p) {
      const inicio = p.das ? instante(p.de, p.das) : instante(p.de, '00:00')
      const fim = p.ate_hora ? instante(p.de, p.ate_hora) : instante(somar(p.ate ?? p.de, 1), '00:00')
      const dentro = conversas.filter((c) => c.inicio >= inicio && c.inicio < fim)
      if (dentro.length && !p.conflitos) return ok({ precisa_decidir: true as const, conversas: dentro })
      if (p.conflitos === 'passar') conversas = conversas.filter((c) => !dentro.includes(c))
      const t: TravaRep = { id: `t-${++seq}`, inicio, fim, de: p.de, ate: p.ate ?? p.de, das: p.das ? horaBonita(p.das) : '0h00', ate_hora: p.ate_hora ? horaBonita(p.ate_hora) : '0h00', motivo: p.motivo?.trim().slice(0, 60) || null }
      travas = [...travas, t]
      return ok({ trava: t, mantidas: p.conflitos === 'manter' ? dentro.length : 0, passadas: p.conflitos === 'passar' ? dentro.map((c) => ({ id: c.id, para: 'Caio' })) : [] })
    },
    destravar(id) { travas = travas.filter((t) => t.id !== id); return ok({}) },
    marcar(p) {
      const quem = p.contato_id ? contatoDe(p.contato_id) : p.nome?.trim() ? { nome: p.nome.trim(), telefone: p.whatsapp?.trim() || null } : undefined
      if (!quem) return Promise.resolve({ ok: false as const, mensagem: 'Escreva o nome de quem vai conversar com você.' })
      const dia = p.inicio.slice(0, 10)
      const hora = p.inicio.slice(11, 16)
      const c: ConversaRep = { ...conversa(`c-${++seq}`, dia, hora, quem.nome, null), email: '', whatsapp: quem.telefone ?? '' }
      conversas = [...conversas, c]
      return ok({ conversa: c, mensagem_whatsapp: `Oi, ${quem.nome.split(' ')[0]}! Aqui é Marina, do Atlas. Combinamos de conversar ${c.semana_dia.toLowerCase()}, às ${c.hora}. Até lá!` })
    },
    conversa(id) {
      const c = conversas.find((x) => x.id === id)
      if (!c) return Promise.resolve({ ok: false as const, mensagem: 'Não achei essa conversa. Volte à agenda e abra de novo.' })
      const link = 'https://atlas-ia.app.br/r/marina'
      const primeiro = c.nome.split(' ')[0]
      return ok({ conversa: c, no_mesmo_horario: conversas.filter((x) => x.id !== c.id && x.inicio === c.inicio), sala_video: sala, link_venda: link, mensagem_whatsapp: `Oi, ${primeiro}! Aqui é Marina, do Atlas. Combinamos de conversar ${c.semana_dia.toLowerCase()}, às ${c.hora}. Quando quiser assinar, use o meu link: ${link}`, mensagem_link: `Oi, ${primeiro}! Este é o meu link do Atlas. Assinando por ele, eu continuo te acompanhando: ${link}` })
    },
    naoConsigo(id) { conversas = conversas.filter((c) => c.id !== id); return ok({ para: 'Caio' }) },
    trocarHorario(id, inicio) {
      const livre = livresDe(id).find((l) => l.inicio === inicio)
      const c = conversas.find((x) => x.id === id)
      if (!c || !livre) return Promise.resolve({ ok: false as const, mensagem: 'Esse horário não está livre na sua agenda. Escolha outro.' })
      const nova: ConversaRep = { ...c, inicio, dia: livre.dia, hora: livre.hora, semana_dia: livre.semana_dia }
      conversas = conversas.map((x) => (x.id === id ? nova : x))
      return ok({ conversa: nova })
    },
    livres() { return ok({ livres: livresDe() }) },
  }
}
