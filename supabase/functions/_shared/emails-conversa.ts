// M92 parte 3 — E-mails da conversa marcada pelo site (Luiz, 13/12/2026; e-mail de confirmação aprovado no celular).
// Tudo o que vem do cliente ou do representante é DADO: passa por esc() antes de entrar no HTML.
import { botao, caixa, destaque, esc, moldura, p, rodape } from './emails.ts'
import type { ConversaMarcada, Representante } from './tipos.ts'

export interface EmailMontado { assunto: string; texto: string; html: string }
const FUSO_MS = 3 * 3600_000
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

/** "Segunda, 14/12, às 15h00" (horário de Brasília). */
export function quandoConversa(t: Date): string {
  const x = new Date(t.getTime() - FUSO_MS)
  const dd = String(x.getUTCDate()).padStart(2, '0')
  const mm = String(x.getUTCMonth() + 1).padStart(2, '0')
  return `${DIAS[x.getUTCDay()]}, ${dd}/${mm}, às ${x.getUTCHours()}h${String(x.getUTCMinutes()).padStart(2, '0')}`
}
const primeiro = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome
const RESUMO: Array<[keyof NonNullable<ConversaMarcada['resumo']>, string]> = [['negocio', 'Negócio'], ['quer', 'Quer'], ['hoje', 'Hoje'], ['quem_usa', 'Quem usa'], ['nao_pode_faltar', 'Não pode faltar']]
const linhasResumo = (c: ConversaMarcada) => RESUMO.filter(([k]) => c.resumo?.[k]).map(([k, t]) => `${t}: ${c.resumo![k]}`)
const RODAPE_CLIENTE = 'Você recebeu este e-mail porque marcou uma conversa no site do Atlas. Usamos os seus dados só para esta conversa.'

function blocoComoVaiSer(r: Representante): string {
  return caixa('Como vai ser', [`Quem fala com você: ${r.nome}, representante do Atlas.`, 'A conversa é por vídeo. Na hora, é só tocar em “Entrar na chamada”.'])
}

/** Confirmação para o cliente: marcou, trocou de horário ou mudou de representante. */
export function montarConfirmacaoConversa(c: ConversaMarcada, r: Representante, linkGerenciar: string, tipo: 'marcada' | 'trocada' | 'passou'): EmailMontado {
  const quando = quandoConversa(c.inicio)
  const titulo = tipo === 'marcada' ? 'Sua conversa está marcada' : tipo === 'trocada' ? 'Seu horário foi trocado' : 'Sua conversa mudou de representante'
  const abertura = tipo === 'marcada' ? `Oi, ${primeiro(c.nome)}! Obrigado por querer conhecer o Atlas.`
    : tipo === 'trocada' ? `Oi, ${primeiro(c.nome)}! O horário da sua conversa mudou.`
    : `Oi, ${primeiro(c.nome)}! O representante que ia falar com você não vai conseguir. ${primeiro(r.nome)} fica no lugar, no mesmo horário.`
  const resumo = linhasResumo(c)
  const html = moldura({
    titulo,
    subtitulo: `${quando} (horário de Brasília), por vídeo.`,
    preheader: `${r.nome}, representante do Atlas, fala com você nesse horário.`,
    corpo:
      p(esc(abertura))
      + blocoComoVaiSer(r)
      + (r.sala_video ? botao(r.sala_video, 'Entrar na chamada') : '')
      + (resumo.length ? caixa('O que você contou', resumo) : '')
      + destaque('relogio', 'Mandamos um lembrete 1 dia antes e 1 hora antes.')
      + p(esc('Precisa mudar o horário ou remarcar a reunião?'), 'margin:0 0 10px')
      + botao(linkGerenciar, 'Trocar o horário ou desmarcar')
      + rodape(RODAPE_CLIENTE),
  })
  const texto = [abertura, '', `${quando} (horário de Brasília), por vídeo.`, `Quem fala com você: ${r.nome}, representante do Atlas.`, r.sala_video ? `Entrar na chamada: ${r.sala_video}` : '', '', 'Precisa mudar o horário ou remarcar a reunião?', linkGerenciar].filter((l) => l !== null).join('\n')
  return { assunto: `${titulo}: ${quando}`, texto, html }
}

/** Lembrete para o cliente, 1 dia ou 1 hora antes. */
export function montarLembreteConversa(c: ConversaMarcada, r: Representante, quando: '1d' | '1h'): EmailMontado {
  const q = quandoConversa(c.inicio)
  const titulo = quando === '1d' ? 'Amanhã é a sua conversa' : 'Sua conversa começa em 1 hora'
  const html = moldura({
    titulo,
    subtitulo: `${q} (horário de Brasília), por vídeo, com ${r.nome}.`,
    preheader: `${titulo}. Na hora, é só tocar em “Entrar na chamada”.`,
    corpo:
      p(esc(`Oi, ${primeiro(c.nome)}! Passando para lembrar.`))
      + blocoComoVaiSer(r)
      + (r.sala_video ? botao(r.sala_video, 'Entrar na chamada') : '')
      + p(esc('Não vai dar? Use o botão “Trocar o horário ou desmarcar” do e-mail de confirmação.'))
      + rodape(RODAPE_CLIENTE),
  })
  return { assunto: `${titulo}: ${q}`, texto: [`${titulo}: ${q}, com ${r.nome}.`, r.sala_video ? `Entrar na chamada: ${r.sala_video}` : '', 'Para trocar ou desmarcar, use o link do e-mail de confirmação.'].join('\n'), html }
}

/** Ninguém livre no horário (o representante não pôde e não havia outro): o cliente escolhe outro horário. */
export function montarSemRepresentante(c: ConversaMarcada, linkGerenciar: string): EmailMontado {
  const q = quandoConversa(c.inicio)
  const html = moldura({
    titulo: 'Precisamos remarcar a sua conversa',
    subtitulo: `O horário de ${q} não vai dar certo.`,
    preheader: 'Escolha outro horário em um toque.',
    corpo: p(esc(`Oi, ${primeiro(c.nome)}! O representante que ia falar com você teve um imprevisto, e nenhum outro está livre nesse horário. Desculpe.`))
      + botao(linkGerenciar, 'Escolher outro horário')
      + rodape(RODAPE_CLIENTE),
  })
  return { assunto: 'Precisamos remarcar a sua conversa', texto: `O horário de ${q} não vai dar certo. Escolha outro: ${linkGerenciar}`, html }
}

export type AvisoRep = 'nova' | 'trocou' | 'desmarcou' | 'saiu'
/** Aviso para o representante: alguém marcou, trocou, desmarcou ou foi para outro representante. */
export function montarAvisoRepresentante(tipo: AvisoRep, c: ConversaMarcada, r: Representante): EmailMontado {
  const q = quandoConversa(c.inicio)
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
