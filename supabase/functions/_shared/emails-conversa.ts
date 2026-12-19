// M92 parte 3 — E-mails da conversa marcada pelo site (Luiz, 13/12/2026; e-mail de confirmação aprovado no celular).
// Tudo o que vem do cliente ou do representante é DADO: passa por esc() antes de entrar no HTML.
import { botao, caixa, destaque, esc, moldura, p, rodape } from './emails.ts'
import type { ConversaMarcada, Representante } from './tipos.ts'

export interface EmailMontado { assunto: string; texto: string; html: string }
const BRASILIA = 'America/Sao_Paulo'
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const IDX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as Record<string, number>

/** Um fuso que o Intl conhece (IANA); senão, Brasília. */
export function fusoValido(f: unknown): string | null {
  if (typeof f !== 'string' || !f || f.length > 64) return null
  try { new Intl.DateTimeFormat('en-US', { timeZone: f }); return f } catch { return null }
}
function partes(t: Date, fuso: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t).map((x) => [x.type, x.value]))
  return { dia: Number(p.day), mes: Number(p.month), h: Number(p.hour), min: p.minute, sem: IDX[p.weekday] ?? 0 }
}
/** "Segunda, 14/12, às 15h00" ou "Monday, Dec 14, at 3:00 PM", no fuso de quem vai ler. */
export function quandoConversa(t: Date, idioma: 'pt' | 'en' = 'pt', fuso: string | null = null): string {
  const x = partes(t, fusoValido(fuso) ?? BRASILIA)
  if (idioma === 'en') return `${DAYS[x.sem]}, ${MONTHS[x.mes - 1]} ${x.dia}, at ${((x.h + 11) % 12) + 1}:${x.min} ${x.h < 12 ? 'AM' : 'PM'}`
  return `${DIAS[x.sem]}, ${String(x.dia).padStart(2, '0')}/${String(x.mes).padStart(2, '0')}, às ${x.h}h${x.min}`
}
/** "(horário de Brasília)", "(no seu horário)", "(your local time)" ou "(Brasília time, UTC−3)". */
export function qualFuso(idioma: 'pt' | 'en', fuso: string | null): string {
  const f = fusoValido(fuso)
  if (idioma === 'en') return f ? 'your local time' : 'Brasília time, UTC−3'
  return !f || f === BRASILIA ? 'horário de Brasília' : 'no seu horário'
}
const primeiro = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome
const RESUMO: Array<[keyof NonNullable<ConversaMarcada['resumo']>, string]> = [['negocio', 'Negócio'], ['quer', 'Quer'], ['hoje', 'Hoje'], ['quem_usa', 'Quem usa'], ['nao_pode_faltar', 'Não pode faltar']]
const linhasResumo = (c: ConversaMarcada) => RESUMO.filter(([k]) => c.resumo?.[k]).map(([k, t]) => `${t}: ${c.resumo![k]}`)
const RODAPE = { pt: 'Você recebeu este e-mail porque marcou uma conversa no site do Atlas. Usamos os seus dados só para esta conversa.', en: 'You got this email because you booked a call on the Atlas website. We use your details only for this call.' }
const RESUMO_EN: Record<string, string> = { negocio: 'Business', quer: 'Wants', hoje: 'Today', quem_usa: 'Who uses it', nao_pode_faltar: 'Must have' }
const lang = (c: ConversaMarcada): 'pt' | 'en' => (c.idioma === 'en' ? 'en' : 'pt')
const resumoDo = (c: ConversaMarcada) => (lang(c) === 'en' ? RESUMO.filter(([k]) => c.resumo?.[k]).map(([k]) => `${RESUMO_EN[k]}: ${c.resumo![k]}`) : linhasResumo(c))

function blocoComoVaiSer(r: Representante, en: boolean): string {
  return en
    ? caixa('How it works', [`Who talks to you: ${r.nome}, an Atlas representative.`, 'It is a video call. At the time, just tap “Join the call”.'])
    : caixa('Como vai ser', [`Quem fala com você: ${r.nome}, representante do Atlas.`, 'A conversa é por vídeo. Na hora, é só tocar em “Entrar na chamada”.'])
}

/** Confirmação para o cliente (no idioma e no fuso dele): marcou, trocou de horário ou mudou de representante. */
export function montarConfirmacaoConversa(c: ConversaMarcada, r: Representante, linkGerenciar: string, tipo: 'marcada' | 'trocada' | 'passou'): EmailMontado {
  const en = lang(c) === 'en'
  const quando = quandoConversa(c.inicio, lang(c), c.fuso ?? null)
  const fuso = qualFuso(lang(c), c.fuso ?? null)
  const T = en
    ? { titulo: tipo === 'marcada' ? 'Your call is booked' : tipo === 'trocada' ? 'Your time was changed' : 'Your call has a new representative', abertura: tipo === 'marcada' ? `Hi, ${primeiro(c.nome)}! Thanks for wanting to get to know Atlas.` : tipo === 'trocada' ? `Hi, ${primeiro(c.nome)}! The time of your call changed.` : `Hi, ${primeiro(c.nome)}! The representative who was going to talk to you can’t make it. ${primeiro(r.nome)} takes over, at the same time.`, sub: `${quando} (${fuso}), by video.`, pre: `${r.nome}, an Atlas representative, talks to you at this time.`, entrar: 'Join the call', contou: 'What you told us', lembrete: 'We send a reminder 1 day and 1 hour before.', mudar: 'Need to change the time or reschedule the meeting?', botao: 'Change the time or cancel' }
    : { titulo: tipo === 'marcada' ? 'Sua conversa está marcada' : tipo === 'trocada' ? 'Seu horário foi trocado' : 'Sua conversa mudou de representante', abertura: tipo === 'marcada' ? `Oi, ${primeiro(c.nome)}! Obrigado por querer conhecer o Atlas.` : tipo === 'trocada' ? `Oi, ${primeiro(c.nome)}! O horário da sua conversa mudou.` : `Oi, ${primeiro(c.nome)}! O representante que ia falar com você não vai conseguir. ${primeiro(r.nome)} fica no lugar, no mesmo horário.`, sub: `${quando} (${fuso}), por vídeo.`, pre: `${r.nome}, representante do Atlas, fala com você nesse horário.`, entrar: 'Entrar na chamada', contou: 'O que você contou', lembrete: 'Mandamos um lembrete 1 dia antes e 1 hora antes.', mudar: 'Precisa mudar o horário ou remarcar a reunião?', botao: 'Trocar o horário ou desmarcar' }
  const resumo = resumoDo(c)
  const html = moldura({
    lang: en ? 'en-US' : 'pt-BR',
    titulo: T.titulo,
    subtitulo: T.sub,
    preheader: T.pre,
    corpo:
      p(esc(T.abertura))
      + blocoComoVaiSer(r, en)
      + (r.sala_video ? botao(r.sala_video, T.entrar) : '')
      + (resumo.length ? caixa(T.contou, resumo) : '')
      + destaque('relogio', esc(T.lembrete))
      + p(esc(T.mudar), 'margin:0 0 10px')
      + botao(linkGerenciar, T.botao)
      + rodape(RODAPE[en ? 'en' : 'pt']),
  })
  const texto = [T.abertura, '', T.sub, en ? `Who talks to you: ${r.nome}, an Atlas representative.` : `Quem fala com você: ${r.nome}, representante do Atlas.`, r.sala_video ? `${T.entrar}: ${r.sala_video}` : '', '', T.mudar, linkGerenciar].join('\n')
  return { assunto: `${T.titulo}: ${quando}`, texto, html }
}

/** Lembrete para o cliente, 1 dia ou 1 hora antes (no idioma e no fuso dele). */
export function montarLembreteConversa(c: ConversaMarcada, r: Representante, quando: '1d' | '1h'): EmailMontado {
  const en = lang(c) === 'en'
  const q = quandoConversa(c.inicio, lang(c), c.fuso ?? null)
  const fuso = qualFuso(lang(c), c.fuso ?? null)
  const titulo = en ? (quando === '1d' ? 'Your call is tomorrow' : 'Your call starts in 1 hour') : quando === '1d' ? 'Amanhã é a sua conversa' : 'Sua conversa começa em 1 hora'
  const entrar = en ? 'Join the call' : 'Entrar na chamada'
  const naoVai = en ? 'Can’t make it? Use the “Change the time or cancel” button in the confirmation email.' : 'Não vai dar? Use o botão “Trocar o horário ou desmarcar” do e-mail de confirmação.'
  const html = moldura({
    lang: en ? 'en-US' : 'pt-BR',
    titulo,
    subtitulo: en ? `${q} (${fuso}), by video, with ${r.nome}.` : `${q} (${fuso}), por vídeo, com ${r.nome}.`,
    preheader: en ? `${titulo}. At the time, just tap “Join the call”.` : `${titulo}. Na hora, é só tocar em “Entrar na chamada”.`,
    corpo:
      p(esc(en ? `Hi, ${primeiro(c.nome)}! Just a reminder.` : `Oi, ${primeiro(c.nome)}! Passando para lembrar.`))
      + blocoComoVaiSer(r, en)
      + (r.sala_video ? botao(r.sala_video, entrar) : '')
      + p(esc(naoVai))
      + rodape(RODAPE[en ? 'en' : 'pt']),
  })
  return { assunto: `${titulo}: ${q}`, texto: [`${titulo}: ${q}, ${en ? 'with' : 'com'} ${r.nome}.`, r.sala_video ? `${entrar}: ${r.sala_video}` : '', naoVai].join('\n'), html }
}

/** Ninguém livre no horário (o representante não pôde e não havia outro): o cliente escolhe outro horário. */
export function montarSemRepresentante(c: ConversaMarcada, linkGerenciar: string): EmailMontado {
  const en = lang(c) === 'en'
  const q = quandoConversa(c.inicio, lang(c), c.fuso ?? null)
  const titulo = en ? 'We need to reschedule your call' : 'Precisamos remarcar a sua conversa'
  const html = moldura({
    lang: en ? 'en-US' : 'pt-BR',
    titulo,
    subtitulo: en ? `${q} won’t work out.` : `O horário de ${q} não vai dar certo.`,
    preheader: en ? 'Pick another time in one tap.' : 'Escolha outro horário em um toque.',
    corpo: p(esc(en ? `Hi, ${primeiro(c.nome)}! The representative who was going to talk to you had an issue, and nobody else is free at that time. Sorry.` : `Oi, ${primeiro(c.nome)}! O representante que ia falar com você teve um imprevisto, e nenhum outro está livre nesse horário. Desculpe.`))
      + botao(linkGerenciar, en ? 'Pick another time' : 'Escolher outro horário')
      + rodape(RODAPE[en ? 'en' : 'pt']),
  })
  return { assunto: titulo, texto: en ? `${q} won’t work out. Pick another time: ${linkGerenciar}` : `O horário de ${q} não vai dar certo. Escolha outro: ${linkGerenciar}`, html }
}

export type AvisoRep = 'nova' | 'trocou' | 'desmarcou' | 'saiu'
/** Aviso para o representante: alguém marcou, trocou, desmarcou ou foi para outro representante. */
export function montarAvisoRepresentante(tipo: AvisoRep, c: ConversaMarcada, r: Representante): EmailMontado {
  if (r.idioma === 'en') return avisoRepEn(tipo, c, r)
  const q = quandoConversa(c.inicio, 'pt', r.fuso ?? null)
  const quem = c.nome
  const titulo = tipo === 'nova' ? 'Nova conversa marcada' : tipo === 'trocou' ? 'Uma conversa mudou de horário' : tipo === 'desmarcou' ? 'Uma conversa foi desmarcada' : 'Uma conversa foi para outro representante'
  const frase = tipo === 'nova' ? `${quem} marcou uma conversa com você: ${q}.`
    : tipo === 'trocou' ? `${quem} trocou o horário. Agora é ${q}.`
    : tipo === 'desmarcou' ? `${quem} desmarcou a conversa de ${q}. O horário ficou livre.`
    : `${quem} escolheu outro representante. A conversa de ${q} saiu da sua agenda.`
  const resumo = tipo === 'nova' || tipo === 'trocou' ? linhasResumo(c) : []
  const html = moldura({
    titulo,
    subtitulo: frase,
    preheader: frase,
    corpo: p(esc(`Oi, ${primeiro(r.nome)}!`))
      + (resumo.length ? caixa(`O que ${primeiro(quem)} contou`, resumo) : '')
      + (tipo === 'nova' && !r.sala_video ? destaque('relogio', esc('Salve o link da sua sala de vídeo em “Meus horários”. Sem ele, o cliente não recebe o link da chamada.')) : '')
      + botao('https://atlas-ia.app.br/representante#/agenda', 'Abrir a minha agenda')
      + rodape('Aviso automático do painel do representante do Atlas.'),
  })
  return { assunto: `${titulo}: ${quem}, ${q}`, texto: `${frase}\nAbrir a agenda: https://atlas-ia.app.br/representante#/agenda`, html }
}

/** M157 (Luiz, 13/12/2026): o aviso para o representante em inglês, no fuso dele. O resumo é o que o cliente escreveu (DADO). */
function avisoRepEn(tipo: AvisoRep, c: ConversaMarcada, r: Representante): EmailMontado {
  const q = quandoConversa(c.inicio, 'en', r.fuso ?? null)
  const z = qualFuso('en', r.fuso ?? null)
  const quem = c.nome
  const titulo = tipo === 'nova' ? 'New meeting booked' : tipo === 'trocou' ? 'A meeting changed time' : tipo === 'desmarcou' ? 'A meeting was canceled' : 'A meeting went to another representative'
  const frase = tipo === 'nova' ? `${quem} booked a meeting with you: ${q} (${z}).`
    : tipo === 'trocou' ? `${quem} changed the time. It's now ${q} (${z}).`
    : tipo === 'desmarcou' ? `${quem} canceled the meeting on ${q} (${z}). The time is free again.`
    : `${quem} chose another representative. The meeting on ${q} left your calendar.`
  const resumo = tipo === 'nova' || tipo === 'trocou' ? RESUMO.filter(([k]) => c.resumo?.[k]).map(([k]) => `${RESUMO_EN[k]}: ${c.resumo![k]}`) : []
  const html = moldura({
    titulo,
    subtitulo: frase,
    preheader: frase,
    corpo: p(esc(`Hi, ${primeiro(r.nome)}!`))
      + (resumo.length ? caixa(`What ${primeiro(quem)} told us`, resumo) : '')
      + (tipo === 'nova' && !r.sala_video ? destaque('relogio', esc('Save your video room link in “My hours”. Without it, the client doesn’t get the call link.')) : '')
      + botao('https://atlas-ia.app.br/representante#/agenda', 'Open my calendar')
      + rodape('Automatic notice from the Atlas representative panel.'),
  })
  return { assunto: `${titulo}: ${quem}, ${q}`, texto: `${frase}\nOpen my calendar: https://atlas-ia.app.br/representante#/agenda`, html }
}
