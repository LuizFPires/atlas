// M92 parte 3 — "Quer conversar com uma pessoa antes de assinar?" (depois dos planos) e a janela de marcar, em 4 passos:
// horário (sugestões que abrem o calendário), dados, 3 perguntas opcionais (faladas ou escritas) e a confirmação.
// Telas aprovadas pelo Luiz em 13/12/2026 (docs/prototipos/agendar-site).
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CampoFalado, Icone } from '../ui'
import { codigoDoRepresentante } from './representante-link'
import { criarConversaApi, quandoLongo, type ConversaApi, type Horario, type Marcada, type ResumoCliente } from './conversa-api'
import { QuemAtende, SeletorHorario, type ModoHorario } from './SeletorHorario'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PERGUNTAS: Array<{ k: keyof ResumoCliente; t: string; ex: string }> = [
  { k: 'negocio', t: 'Qual é o seu negócio?', ex: 'ex.: uma loja de roupas' },
  { k: 'quer', t: 'O que você quer que o sistema faça?', ex: 'ex.: controlar o estoque' },
  { k: 'hoje', t: 'Como você faz isso hoje?', ex: 'ex.: num caderno e numa planilha' },
]
const hojeEmBrasilia = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
const textoZap = 'Oi! Vim pelo site do Atlas e queria conversar antes de assinar.'

// Uma ponte só (criada uma vez): se cada desenho criasse outra, os efeitos buscariam os horários de novo a cada toque.
let ponte: ConversaApi | null = null
const ponteDoSite = () => (ponte ??= criarConversaApi())

export function AgendarConversa({ api = ponteDoSite(), hoje = hojeEmBrasilia() }: { api?: ConversaApi; hoje?: string }) {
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
        <h2 id="cv-t">Quer conversar com uma pessoa antes de assinar?</h2>
        <p className="cv-sub">Um representante do Atlas tira as suas dúvidas e ajuda a escolher o plano. A conversa não custa nada.</p>
        <button type="button" className="cv-op cv-op--on" onClick={() => setAberto(true)}>
          <span className="cv-ini"><span className="cv-bola" aria-hidden="true"><Icone nome="calendario" tamanho={18} /></span><span><b>Agendar uma conversa</b><small>com um representante, pessoa de verdade</small></span></span>
          <Icone nome="seta" tamanho={18} />
        </button>
        {agora && (
          <a className="cv-op" href={`https://wa.me/${agora.whatsapp}?text=${encodeURIComponent(textoZap)}`} target="_blank" rel="noopener noreferrer">
            <span className="cv-ini"><span className="cv-bola" aria-hidden="true"><Icone nome="celular" tamanho={18} /></span><span><b>Falar agora no WhatsApp</b><small><i className="cv-ponto" />{`${agora.nome} está disponível agora`}</small></span></span>
            <Icone nome="seta" tamanho={18} />
          </a>
        )}
      </div>
      {aberto && <JanelaMarcar api={api} hoje={hoje} onFechar={() => setAberto(false)} />}
    </section>
  )
}

type Passo = 1 | 2 | 3 | 'ok'

function JanelaMarcar({ api, hoje, onFechar }: { api: ConversaApi; hoje: string; onFechar: () => void }) {
  const [passo, setPasso] = useState<Passo>(1)
  const [hs, setHs] = useState<Horario[] | null>(null)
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
      if (!r.ok) { setErro(r.mensagem); setHs([]); return }
      setHs(r.horarios)
      setEscolhido(r.horarios[0] ?? null)
    })
    return () => { vivo = false }
  }, [api, versao])
  useEffect(() => { ref.current?.scrollTo?.({ top: 0 }) }, [passo])

  const continuarDados = (e: FormEvent) => {
    e.preventDefault()
    if (!nome.trim()) return setErro('Escreva o seu nome.')
    if (!EMAIL_RE.test(email.trim())) return setErro('Confira o seu e-mail. A confirmação vai para ele.')
    if (zap.replace(/\D/g, '').length < 10) return setErro('Escreva o seu WhatsApp com DDD.')
    setErro('')
    setPasso(3)
  }
  const marcar = async (comResumo: boolean) => {
    if (!escolhido) return
    setIndo(true)
    const resumo = comResumo ? Object.fromEntries(Object.entries(respostas).filter(([, v]) => v && v.trim()).map(([k, v]) => [k, v!.trim()])) as ResumoCliente : {}
    const r = await api.marcar({ inicio: escolhido.inicio, codigo: escolhido.representante.codigo, nome: nome.trim(), email: email.trim(), whatsapp: zap.trim(), resumo: Object.keys(resumo).length ? resumo : null })
    setIndo(false)
    if (!r.ok) {
      setErro(r.mensagem)
      if (r.erro === 'horario_ocupado') { setPasso(1); setVersao((v) => v + 1) }
      return
    }
    setMarcada(r)
    setPasso('ok')
  }

  const titulo = passo === 1 ? 'Quando fica melhor para você?' : passo === 2 ? 'Para o representante falar com você' : passo === 3 ? 'Três perguntas rápidas (se quiser)' : 'Conversa marcada'
  return (
    <div className="v-fundo" onClick={onFechar}>
      <div ref={ref} className={`v-modal cv-modal${passo === 'ok' ? ' cv-modal--ok' : ''}`} role="dialog" aria-modal="true" aria-labelledby="cv-modal-t" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="cv-x" aria-label="Fechar" onClick={onFechar}><Icone nome="x" tamanho={18} /></button>
        {passo !== 'ok' && <div className="cv-passos" aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} className={n <= passo ? 'on' : ''} />)}</div>}
        {passo !== 'ok' && <span className="cv-rot cv-rot--lima">{`Passo ${passo} de 3`}</span>}
        {passo === 'ok' && <span className="cv-check cv-check--grande" aria-hidden="true"><Icone nome="check" tamanho={20} /></span>}
        <h2 id="cv-modal-t">{titulo}</h2>
        {erro && <p role="alert" className="v-erro">{erro}</p>}

        {passo === 1 && (
          <>
            {!hs && <p role="status" className="cv-sub">Procurando horários livres…</p>}
            {hs && <SeletorHorario horarios={hs} hoje={hoje} escolhido={escolhido} onEscolher={setEscolhido} modo={modo} onModo={setModo} />}
            {escolhido && <QuemAtende nome={escolhido.representante.nome} />}
            {escolhido && <button type="button" className="v-acao" onClick={() => { setErro(''); setPasso(2) }}>{modo === 'calendario' ? `${quandoLongo(escolhido)} · Continuar` : 'Continuar'}</button>}
            <p className="cv-dica">Horário de Brasília. A conversa é por vídeo, e o link chega no seu e-mail.</p>
          </>
        )}

        {passo === 2 && (
          <form onSubmit={continuarDados} noValidate className="cv-form">
            <p className="cv-sub">Usamos esses dados só para esta conversa.</p>
            <CampoFalado rotulo="O seu nome" valor={nome} onChange={setNome} autoComplete="name" placeholder="Juliana Reis" />
            <CampoFalado rotulo="O seu e-mail" type="email" valor={email} onChange={setEmail} autoComplete="email" placeholder="voce@empresa.com.br" />
            <CampoFalado rotulo="O seu WhatsApp" valor={zap} onChange={setZap} autoComplete="tel" placeholder="(31) 90000-0000" />
            <button type="submit" className="v-acao">Continuar</button>
            <button type="button" className="cv-link" onClick={() => { setErro(''); setPasso(1) }}>← Voltar ao horário</button>
          </form>
        )}

        {passo === 3 && (
          <div className="cv-form">
            <p className="cv-sub">Para a conversa render mais. Você pode responder falando.</p>
            <span className="cv-rot">{`Pergunta ${pergunta + 1} de ${PERGUNTAS.length}`}</span>
            <CampoFalado key={PERGUNTAS[pergunta].k} rotulo={PERGUNTAS[pergunta].t} valor={respostas[PERGUNTAS[pergunta].k] ?? ''} onChange={(v) => setRespostas({ ...respostas, [PERGUNTAS[pergunta].k]: v })} placeholder={PERGUNTAS[pergunta].ex} />
            {pergunta < PERGUNTAS.length - 1
              ? <button type="button" className="v-acao" onClick={() => setPergunta(pergunta + 1)}>Próxima pergunta</button>
              : <button type="button" className="v-acao" disabled={indo} onClick={() => void marcar(true)}>{indo ? 'Marcando…' : 'Marcar a conversa'}</button>}
            <button type="button" className="v-acao v-acao--contorno" disabled={indo} onClick={() => void marcar(false)}>Pular as perguntas</button>
          </div>
        )}

        {passo === 'ok' && marcada && (
          <div className="cv-form">
            <p><b>{quandoLongo(marcada)}</b> (horário de Brasília)</p>
            <p>{'Quem vai falar com você: '}<b>{marcada.representante.nome}</b>{', representante do Atlas.'}</p>
            <p>A conversa é por vídeo. O link da chamada está no e-mail.</p>
            <p>{'Mandamos a confirmação para '}<b>{marcada.email ?? email.trim().toLowerCase()}</b>{', com um lembrete 1 dia e 1 hora antes.'}</p>
            <p>Precisa mudar o horário ou remarcar a reunião? O e-mail tem o link para isso.</p>
            <a className="v-acao" href="#preco" onClick={onFechar}>Ver os planos enquanto isso</a>
          </div>
        )}
      </div>
    </div>
  )
}
