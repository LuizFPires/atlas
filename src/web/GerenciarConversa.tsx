// M92 parte 3 — A página do link do e-mail (atlas-ia.app.br/conversa#t=…): trocar o horário (com a mesma pessoa ou com
// outro representante) ou desmarcar. O nome e sobrenome de quem atende aparece em toda tela (Luiz, 13/12/2026).
import { useEffect, useState } from 'react'
import { Icone } from '../ui'
import { criarConversaApi, quandoLongo, type ConversaApi, type ConversaDoLink, type Horario, type Marcada } from './conversa-api'
import { QuemAtende, SeletorHorario, type ModoHorario } from './SeletorHorario'

type Tela = 'menu' | 'trocar' | 'trocado' | 'desmarcar' | 'desmarcada'
const hojeEmBrasilia = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)

function lerToken(): string {
  const m = /[#&]t=([A-Za-z0-9_-]{20,100})/.exec(window.location.hash)
  if (m) {
    try { sessionStorage.setItem('atlas.conversa.token', m[1]) } catch { /* só nesta carga */ }
    window.history.replaceState(null, '', '/conversa') // o token sai do endereço (não fica no histórico nem em print)
    return m[1]
  }
  try { return sessionStorage.getItem('atlas.conversa.token') ?? '' } catch { return '' }
}

// Uma ponte só (criada uma vez): se cada desenho criasse outra, os efeitos buscariam os horários de novo a cada toque.
let ponte: ConversaApi | null = null
const ponteDoSite = () => (ponte ??= criarConversaApi())

export function GerenciarConversa({ api = ponteDoSite(), hoje = hojeEmBrasilia() }: { api?: ConversaApi; hoje?: string }) {
  const [token] = useState(lerToken)
  const [c, setC] = useState<ConversaDoLink | null>(null)
  const [erro, setErro] = useState('')
  const [tela, setTela] = useState<Tela>('menu')
  const [nova, setNova] = useState<Marcada | null>(null)
  useEffect(() => {
    let vivo = true
    if (!token) { Promise.resolve().then(() => vivo && setErro('Este link não vale mais. Se quiser, marque uma conversa nova no site.')); return }
    api.ver(token).then((r) => { if (vivo) { if (r.ok) setC(r); else setErro(r.mensagem) } })
    return () => { vivo = false }
  }, [api, token])
  const quem = c?.representante?.nome

  return (
    <main className="cv-pagina">
      <a href="/" className="cv-marca" aria-label="Atlas, página inicial">ATLAS</a>
      {erro && !c && (
        <>
          <p role="alert" className="v-erro">{erro}</p>
          <a className="v-acao" href="/#conversar">Marcar uma conversa</a>
        </>
      )}
      {!c && !erro && <p role="status" className="cv-sub">Abrindo a sua conversa…</p>}
      {c && tela === 'menu' && (
        <>
          <h1>{`Oi, ${c.nome}. O que você precisa?`}</h1>
          <div className="cv-cartao">
            <span className="cv-rot">Sua conversa</span>
            <p><b>{quandoLongo(c)}</b> (horário de Brasília)</p>
            {quem && <p>{'Com '}<b>{quem}</b>{', por vídeo.'}</p>}
          </div>
          <button type="button" className="cv-op cv-op--on" onClick={() => setTela('trocar')}>
            <span className="cv-ini"><span className="cv-bola" aria-hidden="true"><Icone nome="calendario" tamanho={18} /></span><span><b>Trocar o horário</b><small>escolher outro dia ou outra hora</small></span></span>
            <Icone nome="seta" tamanho={18} />
          </button>
          <button type="button" className="cv-op" onClick={() => setTela('desmarcar')}>
            <span className="cv-ini"><span className="cv-bola" aria-hidden="true"><Icone nome="x" tamanho={18} /></span><span><b>Desmarcar a conversa</b><small>cancelar sem marcar outra</small></span></span>
            <Icone nome="seta" tamanho={18} />
          </button>
          <p className="cv-dica">Este link é só seu e vale até o horário da conversa.</p>
        </>
      )}
      {c && tela === 'trocar' && <Trocar api={api} token={token} c={c} hoje={hoje} onVoltar={() => setTela('menu')} onTrocou={(m) => { setNova(m); setTela('trocado') }} />}
      {c && tela === 'trocado' && nova && (
        <div className="cv-cartao cv-cartao--ok">
          <div className="cv-ini"><span className="cv-check cv-check--grande" aria-hidden="true"><Icone nome="check" tamanho={20} /></span><h1>Horário trocado</h1></div>
          <p><b>{quandoLongo(nova)}</b> (horário de Brasília)</p>
          <p>{'Com '}<b>{nova.representante.nome}</b>{', por vídeo.'}</p>
          <p>{`Mandamos a nova confirmação para o seu e-mail, com o link da chamada. ${quem && quem !== nova.representante.nome ? `${quem.split(' ')[0]} foi avisado.` : `${nova.representante.nome.split(' ')[0]} já foi avisado.`}`}</p>
          <a className="v-acao" href="/#preco">Ver os planos</a>
        </div>
      )}
      {c && tela === 'desmarcar' && <Desmarcar api={api} token={token} c={c} onVoltar={() => setTela('menu')} onDesmarcou={() => setTela('desmarcada')} />}
      {tela === 'desmarcada' && (
        <div className="cv-cartao">
          <h1>Conversa desmarcada</h1>
          <p>{`Tudo certo, ${c?.nome ?? ''}.${quem ? ` ${quem.split(' ')[0]} foi avisado.` : ''}`}</p>
          <p>Quando quiser, é só marcar de novo.</p>
          <a className="v-acao" href="/#conversar">Marcar outro dia</a>
          <a className="v-acao v-acao--contorno" href="/#preco">Ver os planos</a>
        </div>
      )}
    </main>
  )
}

function Trocar({ api, token, c, hoje, onVoltar, onTrocou }: { api: ConversaApi; token: string; c: ConversaDoLink; hoje: string; onVoltar: () => void; onTrocou: (m: Marcada) => void }) {
  const [outros, setOutros] = useState(!c.representante)
  const [hs, setHs] = useState<Horario[] | null>(null)
  const [escolhido, setEscolhido] = useState<Horario | null>(null)
  const [modo, setModo] = useState<ModoHorario>('sugestoes')
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const [versao, setVersao] = useState(0)
  useEffect(() => {
    let vivo = true
    api.horariosTroca(token, outros).then((r) => {
      if (!vivo) return
      if (r.ok) { setHs(r.horarios); setEscolhido(r.horarios[0] ?? null); setModo('sugestoes') } else { setErro(r.mensagem); setHs([]) }
    })
    return () => { vivo = false }
  }, [api, token, outros, versao])
  const mudarAba = (v: boolean) => { if (v !== outros) { setHs(null); setEscolhido(null); setOutros(v) } }
  const trocar = async () => {
    if (!escolhido) return
    setIndo(true)
    const r = await api.trocar(token, escolhido.inicio, escolhido.representante.codigo)
    setIndo(false)
    if (r.ok) onTrocou(r)
    else { setErro(r.mensagem); if (r.erro === 'horario_ocupado') { setHs(null); setVersao((x) => x + 1) } }
  }
  const atual = c.representante
  return (
    <>
      <button type="button" className="cv-link" onClick={onVoltar}>← Voltar</button>
      <span className="cv-rot">Trocar o horário</span>
      <h1>Escolha o novo horário</h1>
      {atual && (
        <div className="cv-abas" role="tablist" aria-label="De quem são os horários">
          <button type="button" role="tab" aria-selected={!outros} className={!outros ? 'on' : ''} onClick={() => mudarAba(false)}>{atual.nome}</button>
          <button type="button" role="tab" aria-selected={outros} className={outros ? 'on' : ''} onClick={() => mudarAba(true)}>Outros representantes</button>
        </div>
      )}
      {!outros && atual && <QuemAtende nome={atual.nome} rotulo="Você está vendo os horários de" nota="a mesma pessoa da sua conversa" />}
      {outros && (
        <div className="cv-cartao">
          <p>Horários de <b>outros representantes</b> do Atlas. Cada horário mostra com quem vai ser.</p>
          {atual && <p className="cv-dica">{`A sua conversa hoje é com ${atual.nome}.`}</p>}
        </div>
      )}
      {erro && <p role="alert" className="v-erro">{erro}</p>}
      <div className="cv-cartao">
        {!hs && <p role="status" className="cv-sub">Procurando horários livres…</p>}
        {hs && <SeletorHorario horarios={hs} hoje={hoje} escolhido={escolhido} onEscolher={setEscolhido} modo={modo} onModo={setModo} />}
        {escolhido && <button type="button" className="v-acao" disabled={indo} onClick={() => void trocar()}>{indo ? 'Trocando…' : `Trocar para ${quandoLongo(escolhido)}`}</button>}
        {escolhido && (atual && escolhido.representante.codigo === atual.codigo
          ? <p className="cv-dica">{`Continua com ${atual.nome}.`}</p>
          : <p className="cv-dica">{'A conversa passa a ser com '}<b>{escolhido.representante.nome}</b>{atual ? `. ${atual.nome.split(' ')[0]} é avisada.` : '.'}</p>)}
      </div>
    </>
  )
}

function Desmarcar({ api, token, c, onVoltar, onDesmarcou }: { api: ConversaApi; token: string; c: ConversaDoLink; onVoltar: () => void; onDesmarcou: () => void }) {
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
      <button type="button" className="cv-link" onClick={onVoltar}>← Voltar</button>
      <h1>Desmarcar a conversa?</h1>
      <div className="cv-cartao">
        <span className="cv-rot">Sua conversa</span>
        <p><b>{quandoLongo(c)}</b> (horário de Brasília)</p>
        {c.representante && <p>{'Com '}<b>{c.representante.nome}</b>{', por vídeo.'}</p>}
      </div>
      <p className="cv-sub">{`${c.representante ? `${c.representante.nome.split(' ')[0]} é avisado` : 'O Atlas é avisado'} e o horário fica livre para outra pessoa.`}</p>
      {erro && <p role="alert" className="v-erro">{erro}</p>}
      <button type="button" className="v-acao v-acao--aviso" disabled={indo} onClick={() => void ir()}>{indo ? 'Desmarcando…' : 'Sim, desmarcar'}</button>
      <button type="button" className="v-acao v-acao--contorno" onClick={onVoltar}>Não, manter a conversa</button>
    </>
  )
}
