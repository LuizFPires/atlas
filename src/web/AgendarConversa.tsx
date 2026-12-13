// M92 parte 3 — "Quer conversar com uma pessoa antes de assinar?" (depois dos planos) e a janela de marcar, em 3 passos:
// horário (sugestões que abrem o calendário), dados e 3 perguntas opcionais (faladas ou escritas); depois a confirmação.
// Telas aprovadas pelo Luiz em 13/12/2026 (docs/prototipos/agendar-site). Português e inglês; horários no fuso de quem vê.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { CampoFalado, Icone } from '../ui'
import { codigoDoRepresentante } from './representante-link'
import { criarConversaApi, fusoDoAparelho, hojeNoFuso, localizarHorario, noFuso, quandoLongo, rotuloFuso, type ConversaApi, type Horario, type Marcada, type ResumoCliente } from './conversa-api'
import { QuemAtende, SeletorHorario, type ModoHorario } from './SeletorHorario'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const T = {
  pt: {
    titulo: 'Quer conversar com uma pessoa antes de assinar?', sub: 'Um representante do Atlas tira as suas dúvidas e ajuda a escolher o plano. A conversa não custa nada.',
    agendar: 'Agendar uma conversa', agendarSub: 'com um representante, pessoa de verdade', agora: 'Falar agora no WhatsApp', disponivel: (n: string) => `${n} está disponível agora`,
    zap: 'Oi! Vim pelo site do Atlas e queria conversar antes de assinar.',
    passo: (n: number) => `Passo ${n} de 3`, t1: 'Quando fica melhor para você?', t2: 'Para o representante falar com você', t3: 'Três perguntas rápidas (se quiser)', tok: 'Conversa marcada',
    fechar: 'Fechar', procurando: 'Procurando horários livres…', continuar: 'Continuar', dicaHora: (f: string) => `${f[0].toUpperCase()}${f.slice(1)}. A conversa é por vídeo, e o link chega no seu e-mail.`,
    dados: 'Usamos esses dados só para esta conversa.', nome: 'O seu nome', email: 'O seu e-mail', whats: 'O seu WhatsApp', voltarHora: '← Voltar ao horário',
    eNome: 'Escreva o seu nome.', eEmail: 'Confira o seu e-mail. A confirmação vai para ele.', eWhats: 'Escreva o seu WhatsApp com DDD.',
    render: 'Para a conversa render mais. Você pode responder falando.', pergunta: (i: number, n: number) => `Pergunta ${i} de ${n}`, proxima: 'Próxima pergunta', marcar: 'Marcar a conversa', marcando: 'Marcando…', pular: 'Pular as perguntas',
    perguntas: [['negocio', 'Qual é o seu negócio?', 'ex.: uma loja de roupas'], ['quer', 'O que você quer que o sistema faça?', 'ex.: controlar o estoque'], ['hoje', 'Como você faz isso hoje?', 'ex.: num caderno e numa planilha']] as Array<[keyof ResumoCliente, string, string]>,
    okQuem: 'Quem vai falar com você: ', okRep: ', representante do Atlas.', okVideo: 'A conversa é por vídeo. O link da chamada está no e-mail.', okEmail: 'Mandamos a confirmação para ', okLembrete: ', com um lembrete 1 dia e 1 hora antes.', okMudar: 'Precisa mudar o horário ou remarcar a reunião? O e-mail tem o link para isso.', planos: 'Ver os planos enquanto isso',
    ocupado: 'Esse horário acabou de ser preenchido. Escolha outro, por favor.',
  },
  en: {
    titulo: 'Want to talk to a person before you subscribe?', sub: 'An Atlas representative answers your questions and helps you choose the plan. The call is free.',
    agendar: 'Book a call', agendarSub: 'with a representative, a real person', agora: 'Talk now on WhatsApp', disponivel: (n: string) => `${n} is available now`,
    zap: 'Hi! I came from the Atlas website and would like to talk before subscribing.',
    passo: (n: number) => `Step ${n} of 3`, t1: 'When works best for you?', t2: 'So the representative can reach you', t3: 'Three quick questions (optional)', tok: 'Call booked',
    fechar: 'Close', procurando: 'Looking for open times…', continuar: 'Continue', dicaHora: (f: string) => `Times in ${f}. It is a video call, and the link arrives by email.`,
    dados: 'We use these details only for this call.', nome: 'Your name', email: 'Your email', whats: 'Your WhatsApp', voltarHora: '← Back to the time',
    eNome: 'Please write your name.', eEmail: 'Check your email. The confirmation goes there.', eWhats: 'Write your WhatsApp number with the area code.',
    render: 'So the call is more useful. You can answer by speaking.', pergunta: (i: number, n: number) => `Question ${i} of ${n}`, proxima: 'Next question', marcar: 'Book the call', marcando: 'Booking…', pular: 'Skip the questions',
    perguntas: [['negocio', 'What is your business?', 'e.g. a clothing store'], ['quer', 'What do you want the system to do?', 'e.g. track my stock'], ['hoje', 'How do you do it today?', 'e.g. a notebook and a spreadsheet']] as Array<[keyof ResumoCliente, string, string]>,
    okQuem: 'Who will talk to you: ', okRep: ', Atlas representative.', okVideo: 'It is a video call. The call link is in the email.', okEmail: 'We sent the confirmation to ', okLembrete: ', with a reminder 1 day and 1 hour before.', okMudar: 'Need to change the time or reschedule the meeting? The email has the link for that.', planos: 'See the plans meanwhile',
    ocupado: 'That time was just taken. Please pick another one.',
  },
}

// Uma ponte só (criada uma vez): se cada desenho criasse outra, os efeitos buscariam os horários de novo a cada toque.
let ponte: ConversaApi | null = null
const ponteDoSite = () => (ponte ??= criarConversaApi())

export function AgendarConversa({ api = ponteDoSite(), en = false, fuso = fusoDoAparelho(), hoje }: { api?: ConversaApi; en?: boolean; fuso?: string; hoje?: string }) {
  const t = T[en ? 'en' : 'pt']
  const [aberto, setAberto] = useState(false)
  const [agora, setAgora] = useState<{ nome: string; whatsapp: string } | null>(null)
  useEffect(() => {
    let vivo = true
    api.falarAgora(codigoDoRepresentante()).then((r) => { if (vivo && r.ok && r.disponivel && r.nome && r.whatsapp) setAgora({ nome: r.nome, whatsapp: r.whatsapp }) })
    return () => { vivo = false }
  }, [api])
  return (
    <section id="conversar" className="v-sec cv-sec" aria-labelledby="cv-t">
      <div className="cv-cartao">
        <h2 id="cv-t">{t.titulo}</h2>
        <p className="cv-sub">{t.sub}</p>
        <button type="button" className="cv-op cv-op--on" onClick={() => setAberto(true)}>
          <span className="cv-ini"><span className="cv-bola" aria-hidden="true"><Icone nome="calendario" tamanho={18} /></span><span><b>{t.agendar}</b><small>{t.agendarSub}</small></span></span>
          <Icone nome="seta" tamanho={18} />
        </button>
        {agora && (
          <a className="cv-op" href={`https://wa.me/${agora.whatsapp}?text=${encodeURIComponent(t.zap)}`} target="_blank" rel="noopener noreferrer">
            <span className="cv-ini"><span className="cv-bola" aria-hidden="true"><Icone nome="celular" tamanho={18} /></span><span><b>{t.agora}</b><small><i className="cv-ponto" />{t.disponivel(agora.nome)}</small></span></span>
            <Icone nome="seta" tamanho={18} />
          </a>
        )}
      </div>
      {aberto && <JanelaMarcar api={api} en={en} fuso={fuso} hoje={hoje ?? hojeNoFuso(fuso)} onFechar={() => setAberto(false)} />}
    </section>
  )
}

type Passo = 1 | 2 | 3 | 'ok'

function JanelaMarcar({ api, en, fuso, hoje, onFechar }: { api: ConversaApi; en: boolean; fuso: string; hoje: string; onFechar: () => void }) {
  const t = T[en ? 'en' : 'pt']
  const [passo, setPasso] = useState<Passo>(1)
  const [brutos, setBrutos] = useState<Horario[] | null>(null)
  const hs = useMemo(() => brutos?.map((h) => localizarHorario(h, en, fuso)) ?? null, [brutos, en, fuso])
  const [escolhido, setEscolhido] = useState<Horario | null>(null)
  const [erro, setErro] = useState('')
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [zap, setZap] = useState('')
  const [pergunta, setPergunta] = useState(0)
  const [respostas, setRespostas] = useState<ResumoCliente>({})
  const [indo, setIndo] = useState(false)
  const [marcada, setMarcada] = useState<Marcada | null>(null)
  const [versao, setVersao] = useState(0)
  const [modo, setModo] = useState<ModoHorario>('sugestoes')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let vivo = true
    api.horarios(codigoDoRepresentante()).then((r) => {
      if (!vivo) return
      if (!r.ok) { setErro(r.mensagem); setBrutos([]); return }
      setBrutos(r.horarios)
      setEscolhido(r.horarios[0] ? localizarHorario(r.horarios[0], en, fuso) : null)
    })
    return () => { vivo = false }
  }, [api, versao, en, fuso])
  useEffect(() => { ref.current?.scrollTo?.({ top: 0 }) }, [passo])

  const continuarDados = (e: FormEvent) => {
    e.preventDefault()
    if (!nome.trim()) return setErro(t.eNome)
    if (!EMAIL_RE.test(email.trim())) return setErro(t.eEmail)
    if (zap.replace(/\D/g, '').length < 10) return setErro(t.eWhats)
    setErro('')
    setPasso(3)
  }
  const marcar = async (comResumo: boolean) => {
    if (!escolhido) return
    setIndo(true)
    const resumo = comResumo ? Object.fromEntries(Object.entries(respostas).filter(([, v]) => v && v.trim()).map(([k, v]) => [k, v!.trim()])) as ResumoCliente : {}
    const r = await api.marcar({ inicio: escolhido.inicio, codigo: escolhido.representante.codigo, nome: nome.trim(), email: email.trim(), whatsapp: zap.trim(), resumo: Object.keys(resumo).length ? resumo : null, idioma: en ? 'en' : 'pt', fuso })
    setIndo(false)
    if (!r.ok) {
      // A mensagem do servidor é em português; no inglês, os casos que a pessoa resolve sozinha têm texto próprio.
      setErro(r.erro === 'horario_ocupado' ? t.ocupado : r.mensagem)
      if (r.erro === 'horario_ocupado') { setPasso(1); setModo('sugestoes'); setVersao((v) => v + 1) }
      return
    }
    setMarcada(r)
    setPasso('ok')
  }

  const titulo = passo === 1 ? t.t1 : passo === 2 ? t.t2 : passo === 3 ? t.t3 : t.tok
  const [k, pTexto, pEx] = t.perguntas[pergunta]
  const okQuando = marcada ? quandoLongo({ ...marcada, ...noFuso(marcada.quando, en, fuso) }, en) : ''
  return (
    <div className="v-fundo" onClick={onFechar}>
      <div ref={ref} className={`v-modal cv-modal${passo === 'ok' ? ' cv-modal--ok' : ''}`} role="dialog" aria-modal="true" aria-labelledby="cv-modal-t" lang={en ? 'en-US' : undefined} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="cv-x" aria-label={t.fechar} onClick={onFechar}><Icone nome="x" tamanho={18} /></button>
        {passo !== 'ok' && <div className="cv-passos" aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} className={n <= passo ? 'on' : ''} />)}</div>}
        {passo !== 'ok' && <span className="cv-rot cv-rot--lima">{t.passo(passo)}</span>}
        {passo === 'ok' && <span className="cv-check cv-check--grande" aria-hidden="true"><Icone nome="check" tamanho={20} /></span>}
        <h2 id="cv-modal-t">{titulo}</h2>
        {erro && <p role="alert" className="v-erro">{erro}</p>}

        {passo === 1 && (
          <>
            {!hs && <p role="status" className="cv-sub">{t.procurando}</p>}
            {hs && <SeletorHorario horarios={hs} hoje={hoje} escolhido={escolhido} onEscolher={setEscolhido} modo={modo} onModo={setModo} en={en} />}
            {escolhido && <QuemAtende nome={escolhido.representante.nome} en={en} />}
            {escolhido && <button type="button" className="v-acao" onClick={() => { setErro(''); setPasso(2) }}>{modo === 'calendario' ? `${quandoLongo(escolhido, en)} · ${t.continuar}` : t.continuar}</button>}
            <p className="cv-dica">{t.dicaHora(rotuloFuso(en, fuso))}</p>
          </>
        )}

        {passo === 2 && (
          <form onSubmit={continuarDados} noValidate className="cv-form">
            <p className="cv-sub">{t.dados}</p>
            <CampoFalado rotulo={t.nome} valor={nome} onChange={setNome} autoComplete="name" placeholder="Juliana Reis" en={en} />
            <CampoFalado rotulo={t.email} type="email" valor={email} onChange={setEmail} autoComplete="email" placeholder={en ? 'you@company.com' : 'voce@empresa.com.br'} en={en} />
            <CampoFalado rotulo={t.whats} valor={zap} onChange={setZap} autoComplete="tel" placeholder={en ? '+1 555 000 0000' : '(31) 90000-0000'} en={en} />
            <button type="submit" className="v-acao">{t.continuar}</button>
            <button type="button" className="cv-link" onClick={() => { setErro(''); setPasso(1) }}>{t.voltarHora}</button>
          </form>
        )}

        {passo === 3 && (
          <div className="cv-form">
            <p className="cv-sub">{t.render}</p>
            <span className="cv-rot">{t.pergunta(pergunta + 1, t.perguntas.length)}</span>
            <CampoFalado key={k} rotulo={pTexto} valor={respostas[k] ?? ''} onChange={(v) => setRespostas({ ...respostas, [k]: v })} placeholder={pEx} en={en} />
            {pergunta < t.perguntas.length - 1
              ? <button type="button" className="v-acao" onClick={() => setPergunta(pergunta + 1)}>{t.proxima}</button>
              : <button type="button" className="v-acao" disabled={indo} onClick={() => void marcar(true)}>{indo ? t.marcando : t.marcar}</button>}
            <button type="button" className="v-acao v-acao--contorno" disabled={indo} onClick={() => void marcar(false)}>{t.pular}</button>
          </div>
        )}

        {passo === 'ok' && marcada && (
          <div className="cv-form">
            <p><b>{okQuando}</b>{` (${rotuloFuso(en, fuso)})`}</p>
            <p>{t.okQuem}<b>{marcada.representante.nome}</b>{t.okRep}</p>
            <p>{t.okVideo}</p>
            <p>{t.okEmail}<b>{marcada.email ?? email.trim().toLowerCase()}</b>{t.okLembrete}</p>
            <p>{t.okMudar}</p>
            <a className="v-acao" href="#preco" onClick={onFechar}>{t.planos}</a>
          </div>
        )}
      </div>
    </div>
  )
}
