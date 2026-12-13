// M92 parte 3 — A página do link do e-mail (atlas-ia.app.br/conversa#t=…): trocar o horário (com a mesma pessoa ou com
// outro representante) ou desmarcar. O nome e sobrenome de quem atende aparece em toda tela (Luiz, 13/12/2026).
// O idioma é o de quem marcou; os horários aparecem no fuso de quem está vendo.
import { useEffect, useMemo, useState } from 'react'
import { Icone } from '../ui'
import { criarConversaApi, fusoDoAparelho, hojeNoFuso, localizarHorario, noFuso, quandoLongo, rotuloFuso, type ConversaApi, type ConversaDoLink, type Horario, type Marcada } from './conversa-api'
import { QuemAtende, SeletorHorario, type ModoHorario } from './SeletorHorario'

type Tela = 'menu' | 'trocar' | 'trocado' | 'desmarcar' | 'desmarcada'
const primeiro = (n: string) => n.split(' ')[0]
const T = {
  pt: {
    vencido: 'Este link não vale mais. Se quiser, marque uma conversa nova no site.', marcarNova: 'Marcar uma conversa', abrindo: 'Abrindo a sua conversa…', marca: 'Atlas, página inicial',
    oi: (n: string) => `Oi, ${n}. O que você precisa?`, sua: 'Sua conversa', com: 'Com ', porVideo: ', por vídeo.',
    trocar: 'Trocar o horário', trocarSub: 'escolher outro dia ou outra hora', desmarcar: 'Desmarcar a conversa', desmarcarSub: 'cancelar sem marcar outra', soSeu: 'Este link é só seu e vale até o horário da conversa.',
    trocado: 'Horário trocado', novaConf: 'Mandamos a nova confirmação para o seu e-mail, com o link da chamada.', avisado: (n: string) => `${n} foi avisado.`, planos: 'Ver os planos',
    desmarcada: 'Conversa desmarcada', tudoCerto: (n: string) => `Tudo certo, ${n}.`, quando: 'Quando quiser, é só marcar de novo.', outroDia: 'Marcar outro dia',
    voltar: '← Voltar', rotTrocar: 'Trocar o horário', escolha: 'Escolha o novo horário', abas: 'De quem são os horários', outros: 'Outros representantes',
    vendo: 'Você está vendo os horários de', mesma: 'a mesma pessoa da sua conversa', deOutros: <>Horários de <b>outros representantes</b> do Atlas. Cada horário mostra com quem vai ser.</>, hoje: (n: string) => `A sua conversa hoje é com ${n}.`,
    procurando: 'Procurando horários livres…', trocando: 'Trocando…', trocarPara: (q: string) => `Trocar para ${q}`, continua: (n: string) => `Continua com ${n}.`, passa: 'A conversa passa a ser com ', eAvisada: (n: string) => `. ${n} é avisada.`,
    perguntaDesmarcar: 'Desmarcar a conversa?', avisoDesmarcar: (n: string | null) => `${n ? `${n} é avisado` : 'O Atlas é avisado'} e o horário fica livre para outra pessoa.`, desmarcando: 'Desmarcando…', sim: 'Sim, desmarcar', nao: 'Não, manter a conversa',
    ocupado: 'Esse horário acabou de ser preenchido. Escolha outro, por favor.',
  },
  en: {
    vencido: 'This link is no longer valid. If you want, book a new call on the website.', marcarNova: 'Book a call', abrindo: 'Opening your call…', marca: 'Atlas, home page',
    oi: (n: string) => `Hi, ${n}. What do you need?`, sua: 'Your call', com: 'With ', porVideo: ', by video.',
    trocar: 'Change the time', trocarSub: 'pick another day or time', desmarcar: 'Cancel the call', desmarcarSub: 'cancel without booking another', soSeu: 'This link is only yours and is valid until the time of the call.',
    trocado: 'Time changed', novaConf: 'We sent the new confirmation to your email, with the call link.', avisado: (n: string) => `${n} was notified.`, planos: 'See the plans',
    desmarcada: 'Call canceled', tudoCerto: (n: string) => `All set, ${n}.`, quando: 'Whenever you want, just book again.', outroDia: 'Book another day',
    voltar: '← Back', rotTrocar: 'Change the time', escolha: 'Pick the new time', abas: 'Whose times', outros: 'Other representatives',
    vendo: 'You are seeing the times of', mesma: 'the same person from your call', deOutros: <>Times of <b>other Atlas representatives</b>. Each time shows who it is with.</>, hoje: (n: string) => `Your call today is with ${n}.`,
    procurando: 'Looking for open times…', trocando: 'Changing…', trocarPara: (q: string) => `Change to ${q}`, continua: (n: string) => `Still with ${n}.`, passa: 'The call will be with ', eAvisada: (n: string) => `. ${n} is notified.`,
    perguntaDesmarcar: 'Cancel the call?', avisoDesmarcar: (n: string | null) => `${n ? `${n} is notified` : 'Atlas is notified'} and the time opens up for someone else.`, desmarcando: 'Canceling…', sim: 'Yes, cancel', nao: 'No, keep the call',
    ocupado: 'That time was just taken. Please pick another one.',
  },
}

function lerToken(): string {
  const m = /[#&]t=([A-Za-z0-9_-]{20,100})/.exec(window.location.hash)
  if (m) {
    try { sessionStorage.setItem('atlas.conversa.token', m[1]) } catch { /* só nesta carga */ }
    window.history.replaceState(null, '', '/conversa') // o token sai do endereço (não fica no histórico nem em print)
    return m[1]
  }
  try { return sessionStorage.getItem('atlas.conversa.token') ?? '' } catch { return '' }
}

// Uma ponte só (criada uma vez): se cada desenho criasse outra, os efeitos buscariam de novo a cada toque.
let ponte: ConversaApi | null = null
const ponteDoSite = () => (ponte ??= criarConversaApi())

export function GerenciarConversa({ api = ponteDoSite(), fuso = fusoDoAparelho(), hoje, en: enPadrao = false }: { api?: ConversaApi; fuso?: string; hoje?: string; en?: boolean }) {
  const [token] = useState(lerToken)
  const [c, setC] = useState<ConversaDoLink | null>(null)
  const [erro, setErro] = useState('')
  const [tela, setTela] = useState<Tela>('menu')
  const [nova, setNova] = useState<Marcada | null>(null)
  const en = c ? c.idioma === 'en' : enPadrao
  const t = T[en ? 'en' : 'pt']
  useEffect(() => {
    let vivo = true
    if (!token) { Promise.resolve().then(() => vivo && setErro(T[enPadrao ? 'en' : 'pt'].vencido)); return }
    api.ver(token).then((r) => { if (vivo) { if (r.ok) setC(r); else setErro(r.erro === 'link_vencido' && enPadrao ? T.en.vencido : r.mensagem) } })
    return () => { vivo = false }
  }, [api, token, enPadrao])
  const quem = c?.representante?.nome
  const quando = (iso: string) => `${quandoLongo({ ...noFuso(iso, en, fuso) }, en)}`

  return (
    <main className="cv-pagina" lang={en ? 'en-US' : undefined}>
      <a href={en ? '/en' : '/'} className="cv-marca" aria-label={t.marca}>ATLAS</a>
      {erro && !c && (
        <>
          <p role="alert" className="v-erro">{erro}</p>
          <a className="v-acao" href={en ? '/en#conversar' : '/#conversar'}>{t.marcarNova}</a>
        </>
      )}
      {!c && !erro && <p role="status" className="cv-sub">{t.abrindo}</p>}
      {c && tela === 'menu' && (
        <>
          <h1>{t.oi(c.nome)}</h1>
          <div className="cv-cartao">
            <span className="cv-rot">{t.sua}</span>
            <p><b>{quando(c.quando)}</b>{` (${rotuloFuso(en, fuso)})`}</p>
            {quem && <p>{t.com}<b>{quem}</b>{t.porVideo}</p>}
          </div>
          <button type="button" className="cv-op cv-op--on" onClick={() => setTela('trocar')}>
            <span className="cv-ini"><span className="cv-bola" aria-hidden="true"><Icone nome="calendario" tamanho={18} /></span><span><b>{t.trocar}</b><small>{t.trocarSub}</small></span></span>
            <Icone nome="seta" tamanho={18} />
          </button>
          <button type="button" className="cv-op" onClick={() => setTela('desmarcar')}>
            <span className="cv-ini"><span className="cv-bola" aria-hidden="true"><Icone nome="x" tamanho={18} /></span><span><b>{t.desmarcar}</b><small>{t.desmarcarSub}</small></span></span>
            <Icone nome="seta" tamanho={18} />
          </button>
          <p className="cv-dica">{t.soSeu}</p>
        </>
      )}
      {c && tela === 'trocar' && <Trocar api={api} token={token} c={c} en={en} fuso={fuso} hoje={hoje ?? hojeNoFuso(fuso)} onVoltar={() => setTela('menu')} onTrocou={(m) => { setNova(m); setTela('trocado') }} />}
      {c && tela === 'trocado' && nova && (
        <div className="cv-cartao cv-cartao--ok">
          <div className="cv-ini"><span className="cv-check cv-check--grande" aria-hidden="true"><Icone nome="check" tamanho={20} /></span><h1>{t.trocado}</h1></div>
          <p><b>{quando(nova.quando)}</b>{` (${rotuloFuso(en, fuso)})`}</p>
          <p>{t.com}<b>{nova.representante.nome}</b>{t.porVideo}</p>
          <p>{`${t.novaConf} ${t.avisado(primeiro(quem && quem !== nova.representante.nome ? quem : nova.representante.nome))}`}</p>
          <a className="v-acao" href={en ? '/en#preco' : '/#preco'}>{t.planos}</a>
        </div>
      )}
      {c && tela === 'desmarcar' && <Desmarcar api={api} token={token} c={c} en={en} fuso={fuso} onVoltar={() => setTela('menu')} onDesmarcou={() => setTela('desmarcada')} />}
      {tela === 'desmarcada' && (
        <div className="cv-cartao">
          <h1>{t.desmarcada}</h1>
          <p>{`${t.tudoCerto(c?.nome ?? '')}${quem ? ` ${t.avisado(primeiro(quem))}` : ''}`}</p>
          <p>{t.quando}</p>
          <a className="v-acao" href={en ? '/en#conversar' : '/#conversar'}>{t.outroDia}</a>
          <a className="v-acao v-acao--contorno" href={en ? '/en#preco' : '/#preco'}>{t.planos}</a>
        </div>
      )}
    </main>
  )
}

function Trocar({ api, token, c, en, fuso, hoje, onVoltar, onTrocou }: { api: ConversaApi; token: string; c: ConversaDoLink; en: boolean; fuso: string; hoje: string; onVoltar: () => void; onTrocou: (m: Marcada) => void }) {
  const t = T[en ? 'en' : 'pt']
  const [outros, setOutros] = useState(!c.representante)
  const [brutos, setBrutos] = useState<Horario[] | null>(null)
  const hs = useMemo(() => brutos?.map((h) => localizarHorario(h, en, fuso)) ?? null, [brutos, en, fuso])
  const [escolhido, setEscolhido] = useState<Horario | null>(null)
  const [modo, setModo] = useState<ModoHorario>('sugestoes')
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const [versao, setVersao] = useState(0)
  useEffect(() => {
    let vivo = true
    api.horariosTroca(token, outros).then((r) => {
      if (!vivo) return
      if (r.ok) { setBrutos(r.horarios); setEscolhido(r.horarios[0] ? localizarHorario(r.horarios[0], en, fuso) : null); setModo('sugestoes') } else { setErro(r.mensagem); setBrutos([]) }
    })
    return () => { vivo = false }
  }, [api, token, outros, versao, en, fuso])
  const mudarAba = (v: boolean) => { if (v !== outros) { setBrutos(null); setEscolhido(null); setOutros(v) } }
  const trocar = async () => {
    if (!escolhido) return
    setIndo(true)
    const r = await api.trocar(token, escolhido.inicio, escolhido.representante.codigo)
    setIndo(false)
    if (r.ok) onTrocou(r)
    else { setErro(r.erro === 'horario_ocupado' ? t.ocupado : r.mensagem); if (r.erro === 'horario_ocupado') { setBrutos(null); setVersao((x) => x + 1) } }
  }
  const atual = c.representante
  return (
    <>
      <button type="button" className="cv-link" onClick={onVoltar}>{t.voltar}</button>
      <span className="cv-rot">{t.rotTrocar}</span>
      <h1>{t.escolha}</h1>
      {atual && (
        <div className="cv-abas" role="tablist" aria-label={t.abas}>
          <button type="button" role="tab" aria-selected={!outros} className={!outros ? 'on' : ''} onClick={() => mudarAba(false)}>{atual.nome}</button>
          <button type="button" role="tab" aria-selected={outros} className={outros ? 'on' : ''} onClick={() => mudarAba(true)}>{t.outros}</button>
        </div>
      )}
      {!outros && atual && <QuemAtende nome={atual.nome} rotulo={t.vendo} nota={t.mesma} en={en} />}
      {outros && (
        <div className="cv-cartao">
          <p>{t.deOutros}</p>
          {atual && <p className="cv-dica">{t.hoje(atual.nome)}</p>}
        </div>
      )}
      {erro && <p role="alert" className="v-erro">{erro}</p>}
      <div className="cv-cartao">
        {!hs && <p role="status" className="cv-sub">{t.procurando}</p>}
        {hs && <SeletorHorario horarios={hs} hoje={hoje} escolhido={escolhido} onEscolher={setEscolhido} modo={modo} onModo={setModo} en={en} />}
        {escolhido && <button type="button" className="v-acao" disabled={indo} onClick={() => void trocar()}>{indo ? t.trocando : t.trocarPara(quandoLongo(escolhido, en))}</button>}
        {escolhido && (atual && escolhido.representante.codigo === atual.codigo
          ? <p className="cv-dica">{t.continua(atual.nome)}</p>
          : <p className="cv-dica">{t.passa}<b>{escolhido.representante.nome}</b>{atual ? t.eAvisada(primeiro(atual.nome)) : '.'}</p>)}
      </div>
    </>
  )
}

function Desmarcar({ api, token, c, en, fuso, onVoltar, onDesmarcou }: { api: ConversaApi; token: string; c: ConversaDoLink; en: boolean; fuso: string; onVoltar: () => void; onDesmarcou: () => void }) {
  const t = T[en ? 'en' : 'pt']
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const ir = async () => {
    setIndo(true)
    const r = await api.desmarcar(token)
    setIndo(false)
    if (r.ok) onDesmarcou(); else setErro(r.mensagem)
  }
  return (
    <>
      <button type="button" className="cv-link" onClick={onVoltar}>{t.voltar}</button>
      <h1>{t.perguntaDesmarcar}</h1>
      <div className="cv-cartao">
        <span className="cv-rot">{t.sua}</span>
        <p><b>{quandoLongo(noFuso(c.quando, en, fuso), en)}</b>{` (${rotuloFuso(en, fuso)})`}</p>
        {c.representante && <p>{t.com}<b>{c.representante.nome}</b>{t.porVideo}</p>}
      </div>
      <p className="cv-sub">{t.avisoDesmarcar(c.representante ? primeiro(c.representante.nome) : null)}</p>
      {erro && <p role="alert" className="v-erro">{erro}</p>}
      <button type="button" className="v-acao v-acao--aviso" disabled={indo} onClick={() => void ir()}>{indo ? t.desmarcando : t.sim}</button>
      <button type="button" className="v-acao v-acao--contorno" onClick={onVoltar}>{t.nao}</button>
    </>
  )
}
