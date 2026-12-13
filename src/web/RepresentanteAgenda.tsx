// M92 — Agenda do representante e conversa marcada (telas r1, r2 e r3 aprovadas pelo Luiz em 04/12/2026).
// A agenda da semana, "Estou disponível agora", "Meus horários", travar horários ou dias e a tela da conversa marcada.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Icone } from '../ui'
import type { RepresentanteApi } from './representante-api'
import { DIAS_CURTOS, diaMes, diasPorExtenso, horaBonita, linkWhatsapp, type AgendaRep, type ConversaRep, type DetalheConversa, type HorarioLivre, type HorariosRep, type PedidoTrava } from './representante-agenda'

type Tela = { qual: 'agenda' } | { qual: 'horarios' } | { qual: 'travar' } | { qual: 'conversa'; id: string }

const HORAS = Array.from({ length: 33 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`) // 06:00 … 22:00
const horaDoIso = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: 'numeric', minute: '2-digit' }).replace(':', 'h')
const primeiro = (nome: string) => nome.split(' ')[0]

export function Agenda({ api, podeMexer }: { api: RepresentanteApi; podeMexer: boolean }) {
  const [tela, setTela] = useState<Tela>({ qual: 'agenda' })
  const [aviso, setAviso] = useState('')
  const voltar = (msg = '') => { setAviso(msg); setTela({ qual: 'agenda' }) }
  if (tela.qual === 'horarios') return <MeusHorarios api={api} onVoltar={voltar} />
  if (tela.qual === 'travar') return <Travar api={api} onVoltar={voltar} />
  if (tela.qual === 'conversa') return <Conversa api={api} id={tela.id} podeMexer={podeMexer} onVoltar={voltar} />
  return <Semana api={api} podeMexer={podeMexer} aviso={aviso} setAviso={setAviso} abrir={setTela} />
}

function Semana({ api, podeMexer, aviso, setAviso, abrir }: { api: RepresentanteApi; podeMexer: boolean; aviso: string; setAviso: (s: string) => void; abrir: (t: Tela) => void }) {
  const [ag, setAg] = useState<AgendaRep | null>(null)
  const [erro, setErro] = useState('')
  const [semana, setSemana] = useState<string | undefined>(undefined)
  const [versao, setVersao] = useState(0)
  const carregar = useCallback(() => setVersao((v) => v + 1), [])
  useEffect(() => {
    let vivo = true
    api.agenda(semana).then((r) => {
      if (!vivo) return
      if (r.ok) { setAg(r); setErro('') } else setErro(r.mensagem)
    })
    return () => { vivo = false }
  }, [api, semana, versao])
  const mudarSemana = (dias: number) => {
    if (!ag) return
    const d = new Date(`${ag.semana.de}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() + dias)
    setSemana(d.toISOString().slice(0, 10))
  }
  const disponivel = async () => {
    if (!ag) return
    const r = await api.disponivel(!ag.disponivel_ate)
    if (r.ok) setAg({ ...ag, disponivel_ate: r.disponivel_ate }); else setErro(r.mensagem)
  }
  const destravar = async (id: string) => {
    const r = await api.destravar(id)
    if (r.ok) { setAviso('Destravado.'); carregar() } else setErro(r.mensagem)
  }
  return (
    <>
      <div className="ad-titulo"><h1>A sua agenda de conversas</h1><span className="ad-mute">quem marca pelo site fala com você</span></div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {aviso && <p role="status" className="ad-aviso-msg">{aviso}</p>}
      {!ag && !erro && <p role="status" className="ad-mute">Carregando a sua agenda…</p>}
      {ag && (
        <div className="ag-coluna">
          {!ag.sala_video && (
            <section className="ad-card ag-alerta" aria-label="Falta a sua sala de vídeo">
              <div className="ag-cab"><span className="ag-bola ag-bola--aviso" aria-hidden="true"><Icone nome="alerta" tamanho={16} /></span><b>Falta a sua sala de vídeo</b></div>
              <p className="ad-p">Salve o link da sua sala (Google Meet, Zoom ou Teams). Sem ela, o site não marca conversas com você. Até 3 pessoas entram juntas na mesma chamada.</p>
              {podeMexer && <button type="button" className="ad-botao ad-botao--lime" onClick={() => abrir({ qual: 'horarios' })}>Salvar a minha sala</button>}
            </section>
          )}
          <div className={`ad-card ag-disp${ag.disponivel_ate ? ' ag-disp--on' : ''}`}>
            <div>
              <b id="ag-disp-t">Estou disponível agora</b>
              <p className="ad-p">{ag.disponivel_ate ? `Ligado até ${horaDoIso(ag.disponivel_ate)}. O site mostra “Falar agora no WhatsApp” com o seu nome.` : 'O site mostra “Falar agora no WhatsApp” com o seu nome. Desliga sozinho em 2 horas.'}</p>
            </div>
            <button type="button" role="switch" aria-checked={!!ag.disponivel_ate} aria-labelledby="ag-disp-t" className="ag-chave" disabled={!podeMexer} onClick={() => void disponivel()}><i /></button>
          </div>

          <section className="ad-card" aria-labelledby="ag-prox-t">
            <div className="ag-cab"><span className="ag-bola" aria-hidden="true"><Icone nome="relogio" tamanho={16} /></span><b id="ag-prox-t">Próximas conversas</b></div>
            {ag.proximas.length === 0 && <p className="ad-mute2">Nenhuma conversa marcada ainda. Quando alguém marcar pelo site, ela aparece aqui e no seu quadro de Propostas.</p>}
            <div className="ag-lista">
              {ag.proximas.map((c, i) => (
                <button key={c.id} type="button" className={`ag-op${i === 0 ? ' ag-op--on' : ''}`} onClick={() => abrir({ qual: 'conversa', id: c.id })}>
                  <b>{`${c.semana_dia}, ${diaMes(c.dia)} · ${c.hora}`}</b>
                  <span>{[c.nome, c.resumo?.negocio, 'marcou pelo site'].filter(Boolean).join(' · ')}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="ad-card" aria-label="Esta semana">
            <div className="ag-cab ag-cab--entre">
              <b>Esta semana</b>
              <span className="ag-nav">
                <button type="button" className="ad-link" aria-label="Semana anterior" onClick={() => mudarSemana(-7)}>←</button>
                <span className="ad-num">{`${diaMes(ag.semana.de)} a ${diaMes(ag.semana.ate)}`}</span>
                <button type="button" className="ad-link" aria-label="Próxima semana" onClick={() => mudarSemana(7)}>→</button>
              </span>
            </div>
            {ag.semana.dias.filter((d) => d.atende || d.itens.length > 0).map((d) => (
              <div key={d.dia} className="ag-dia">
                <span className="ag-dia-n"><span className="ad-num">{d.semana_dia}</span><b>{d.dia.slice(8, 10)}</b></span>
                <span className="ag-slots">
                  {d.dia_inteiro_travado
                    ? <span className="ag-slot ag-slot--travado">dia inteiro travado</span>
                    : d.itens.map((it) => it.tipo === 'marcada'
                      ? <button key={it.inicio} type="button" className="ag-slot ag-slot--marcada" onClick={() => it.conversa_id && abrir({ qual: 'conversa', id: it.conversa_id })}>{(it.pessoas ?? 1) > 1 ? `${it.hora} · ${primeiro(it.nome ?? '')} +${(it.pessoas ?? 1) - 1} (${it.pessoas} de ${it.vagas ?? 3})` : `${it.hora} · ${primeiro(it.nome ?? '')}`}</button>
                      : <span key={it.inicio} className={`ag-slot ag-slot--${it.tipo}`}>{it.tipo === 'travado' ? `${it.hora} · travado` : it.hora}</span>)}
                </span>
              </div>
            ))}
            <p className="ad-mute2">Verde: conversa marcada. Tracejado: travado por você. O resto está livre, e o site pode oferecer.</p>
          </section>

          {ag.travas.length > 0 && (
            <section className="ad-card" aria-label="Horários travados">
              <b>Horários travados</b>
              <div className="ag-lista">
                {ag.travas.map((t) => (
                  <div key={t.id} className="ag-trava">
                    <span>{t.das !== '0h00' || t.ate_hora !== '0h00' ? `${diaMes(t.de)}, das ${t.das} às ${t.ate_hora}` : t.de === t.ate ? `${diaMes(t.de)}, o dia inteiro` : `${diaMes(t.de)} a ${diaMes(t.ate)}`}</span>
                    {podeMexer && <button type="button" className="ad-link" aria-label={`Destravar ${diaMes(t.de)}`} onClick={() => void destravar(t.id)}>Destravar</button>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {podeMexer && (
            <div className="ag-botoes">
              <button type="button" className="ad-botao ad-botao--lime" onClick={() => abrir({ qual: 'travar' })}>Travar horário ou dia</button>
              <button type="button" className="ad-botao" onClick={() => abrir({ qual: 'horarios' })}>Meus horários</button>
            </div>
          )}
          <p className="ad-mute2">{`Em “Meus horários” você diz os dias e as horas em que atende. Hoje: ${diasPorExtenso(ag.horarios.dias)}, das ${horaBonita(ag.horarios.inicio)} às ${horaBonita(ag.horarios.fim)}.`}</p>
        </div>
      )}
    </>
  )
}

function MeusHorarios({ api, onVoltar }: { api: RepresentanteApi; onVoltar: (msg?: string) => void }) {
  const [h, setH] = useState<HorariosRep | null>(null)
  const [sala, setSala] = useState('')
  const [salaAntes, setSalaAntes] = useState('')
  const [erro, setErro] = useState('')
  useEffect(() => { void api.agenda().then((r) => { if (r.ok) { setH(r.horarios); setSala(r.sala_video ?? ''); setSalaAntes(r.sala_video ?? '') } else setErro(r.mensagem) }) }, [api])
  const alternar = (d: number) => h && setH({ ...h, dias: h.dias.includes(d) ? h.dias.filter((x) => x !== d) : [...h.dias, d] })
  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    if (!h) return
    if (sala.trim() !== salaAntes) {
      const rs = await api.salvarSala(sala.trim())
      if (!rs.ok) { setErro(rs.mensagem); return }
    }
    const r = await api.salvarHorarios(h)
    if (r.ok) onVoltar('Horários salvos.'); else setErro(r.mensagem)
  }
  return (
    <>
      <button type="button" className="ad-link" onClick={() => onVoltar()}>← Voltar à agenda</button>
      <div className="ad-titulo"><h1>Meus horários</h1><span className="ad-mute">os dias e as horas em que você atende</span></div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {h && (
        <form className="ad-card ag-coluna" onSubmit={salvar}>
          <span className="ad-rotulo">DIAS</span>
          <div className="ag-dias" role="group" aria-label="Dias em que você atende">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} type="button" className="ag-chip" aria-pressed={h.dias.includes(d)} onClick={() => alternar(d)}>{DIAS_CURTOS[d]}</button>)}
          </div>
          <div className="ag-par">
            <label className="ad-campo"><span>Começo</span><select value={h.inicio} onChange={(e) => setH({ ...h, inicio: e.target.value })}>{HORAS.map((x) => <option key={x} value={x}>{horaBonita(x)}</option>)}</select></label>
            <label className="ad-campo"><span>Fim</span><select value={h.fim} onChange={(e) => setH({ ...h, fim: e.target.value })}>{HORAS.map((x) => <option key={x} value={x}>{horaBonita(x)}</option>)}</select></label>
          </div>
          <p className="ad-mute2">Cada conversa dura 1 hora. O site só oferece horários dentro destes, e nunca os que você travar.</p>
          <span className="ad-rotulo">SALA DE VÍDEO</span>
          <label className="ad-campo"><span>Link da sua sala de vídeo</span><input type="url" inputMode="url" value={sala} placeholder="https://meet.google.com/abc-defg-hij" onChange={(e) => setSala(e.target.value)} /></label>
          <p className="ad-mute2">Um link fixo (Google Meet, Zoom ou Teams). Ele vai no e-mail de confirmação de quem marcar. Até 3 pessoas entram juntas na mesma chamada.</p>
          <button type="submit" className="ad-botao ad-botao--lime">Salvar meus horários</button>
        </form>
      )}
    </>
  )
}

type Modo = 'horario' | 'dia' | 'dias'
const OPCOES: Array<{ id: Modo; nome: string; ex: string }> = [
  { id: 'horario', nome: 'Um horário', ex: 'exemplo: quinta, das 14h00 às 16h00' },
  { id: 'dia', nome: 'Um dia inteiro', ex: 'exemplo: a sexta toda' },
  { id: 'dias', nome: 'Vários dias seguidos', ex: 'exemplo: férias ou viagem' },
]

function Travar({ api, onVoltar }: { api: RepresentanteApi; onVoltar: (msg?: string) => void }) {
  const [modo, setModo] = useState<Modo>('dia')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [das, setDas] = useState('14:00')
  const [ateHora, setAteHora] = useState('16:00')
  const [conflito, setConflito] = useState<ConversaRep[] | null>(null)
  const [escolha, setEscolha] = useState<'manter' | 'passar'>('manter')
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const pedido = (): PedidoTrava => (modo === 'horario' ? { de, das, ate_hora: ateHora } : modo === 'dia' ? { de } : { de, ate })
  const rotulo = modo === 'dias' && de && ate ? `Travar de ${diaMes(de)} a ${diaMes(ate)}` : modo === 'horario' && de ? `Travar ${diaMes(de)}, das ${horaBonita(das)} às ${horaBonita(ateHora)}` : de ? `Travar ${diaMes(de)}` : 'Travar'
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    if (!de || (modo === 'dias' && !ate)) { setErro('Escolha o dia (ou os dias) que você quer travar.'); return }
    setIndo(true)
    const r = await api.travar({ ...pedido(), ...(conflito ? { conflitos: escolha } : {}) })
    setIndo(false)
    if (!r.ok) { setErro(r.mensagem); return }
    if (r.precisa_decidir) { setConflito(r.conversas); return }
    const passou = r.passadas.length
    const semNinguem = r.passadas.filter((p) => !p.para).length
    onVoltar(['Travado.', r.mantidas ? `${r.mantidas === 1 ? 'A conversa marcada continua' : `As ${r.mantidas} conversas marcadas continuam`} com você.` : '', passou ? `${passou === 1 ? 'A conversa marcada passou' : `${passou} conversas passaram`} para outro representante, e o cliente recebe um aviso por e-mail.` : '', semNinguem ? `${semNinguem === 1 ? 'Uma ficou' : `${semNinguem} ficaram`} sem representante livre; o Atlas cuida dela.` : ''].filter(Boolean).join(' '))
  }
  const muda = (f: () => void) => { f(); setConflito(null) }
  return (
    <>
      <button type="button" className="ad-link" onClick={() => onVoltar()}>← Voltar à agenda</button>
      <div className="ad-titulo"><h1>Travar a agenda</h1><span className="ad-mute">horário travado nunca é oferecido no site</span></div>
      <form className="ag-coluna" onSubmit={enviar}>
        <span className="ad-rotulo">O QUE VOCÊ QUER TRAVAR?</span>
        <div className="ag-lista" role="radiogroup" aria-label="O que você quer travar?">
          {OPCOES.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={modo === o.id} className={`ag-op${modo === o.id ? ' ag-op--on' : ''}`} onClick={() => muda(() => setModo(o.id))}>
              <b>{o.nome}</b><span>{o.ex}</span>
            </button>
          ))}
        </div>
        {modo === 'dias' ? (
          <div className="ag-par">
            <label className="ad-campo"><span>Do dia</span><input type="date" value={de} onChange={(e) => muda(() => setDe(e.target.value))} /></label>
            <label className="ad-campo"><span>Até o dia</span><input type="date" value={ate} onChange={(e) => muda(() => setAte(e.target.value))} /></label>
          </div>
        ) : (
          <label className="ad-campo"><span>Dia</span><input type="date" value={de} onChange={(e) => muda(() => setDe(e.target.value))} /></label>
        )}
        {modo === 'horario' && (
          <div className="ag-par">
            <label className="ad-campo"><span>Das</span><select value={das} onChange={(e) => muda(() => setDas(e.target.value))}>{HORAS.map((x) => <option key={x} value={x}>{horaBonita(x)}</option>)}</select></label>
            <label className="ad-campo"><span>Até</span><select value={ateHora} onChange={(e) => muda(() => setAteHora(e.target.value))}>{HORAS.map((x) => <option key={x} value={x}>{horaBonita(x)}</option>)}</select></label>
          </div>
        )}
        {conflito && (
          <div className="ad-card ag-alerta" role="group" aria-label={conflito.length === 1 ? 'Você tem 1 conversa marcada nesses dias' : `Você tem ${conflito.length} conversas marcadas nesses dias`}>
            <div className="ag-cab"><span className="ag-bola ag-bola--aviso" aria-hidden="true"><Icone nome="alerta" tamanho={16} /></span><b>{conflito.length === 1 ? 'Você tem 1 conversa marcada nesses dias' : `Você tem ${conflito.length} conversas marcadas nesses dias`}</b></div>
            <p className="ad-p">{conflito.map((c) => `${diaMes(c.dia)} · ${c.hora} · ${c.nome}`).join('\n')}</p>
            <div className="ag-lista" role="radiogroup" aria-label="O que fazer com elas?">
              <button type="button" role="radio" aria-checked={escolha === 'manter'} className={`ag-op${escolha === 'manter' ? ' ag-op--on' : ''}`} onClick={() => setEscolha('manter')}>
                <b>{conflito.length === 1 ? 'Manter essa conversa' : `Manter essas ${conflito.length}`}</b><span>Você atende, e o resto fica travado.</span>
              </button>
              <button type="button" role="radio" aria-checked={escolha === 'passar'} className={`ag-op${escolha === 'passar' ? ' ag-op--on' : ''}`} onClick={() => setEscolha('passar')}>
                <b>Passar para outro representante</b><span>O cliente é avisado por e-mail, no mesmo horário.</span>
              </button>
            </div>
          </div>
        )}
        <div className="ad-card ag-sel">
          <b>O que acontece ao travar</b>
          <p className="ad-p">Nesse tempo, o site não oferece nenhum horário seu. Quem pedir uma conversa vai para o próximo representante da fila. Você pode destravar quando quiser.</p>
        </div>
        {erro && <p role="alert" className="ad-erro">{erro}</p>}
        <button type="submit" className="ad-botao ad-botao--lime" disabled={indo}>{indo ? 'Travando…' : rotulo}</button>
      </form>
    </>
  )
}

const LINHAS_RESUMO: Array<[keyof NonNullable<ConversaRep['resumo']>, string]> = [['negocio', 'Negócio'], ['quer', 'Quer'], ['hoje', 'Hoje'], ['quem_usa', 'Quem usa'], ['nao_pode_faltar', 'Não pode faltar']]

function Conversa({ api, id, podeMexer, onVoltar }: { api: RepresentanteApi; id: string; podeMexer: boolean; onVoltar: (msg?: string) => void }) {
  const [d, setD] = useState<DetalheConversa | null>(null)
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [livres, setLivres] = useState<HorarioLivre[] | null>(null)
  const [aviso, setAviso] = useState('')
  useEffect(() => { void api.conversa(id).then((r) => (r.ok ? setD(r) : setErro(r.mensagem))) }, [api, id])
  const passar = async () => {
    const r = await api.naoConsigo(id)
    if (!r.ok) { setErro(r.mensagem); setConfirmar(false); return }
    const nome = d ? primeiro(d.conversa.nome) : 'o cliente'
    onVoltar(r.para ? `A conversa com ${nome} passou para ${r.para}.` : `Nenhum representante está livre nesse horário. O Atlas avisa ${nome} e cuida do novo horário.`)
  }
  const abrirTroca = async () => {
    const r = await api.livres()
    if (r.ok) setLivres(r.livres); else setErro(r.mensagem)
  }
  const trocar = async (l: HorarioLivre) => {
    const r = await api.trocarHorario(id, l.inicio)
    if (!r.ok) { setErro(r.mensagem); return }
    if (d) setD({ ...d, conversa: r.conversa })
    setLivres(null)
    setAviso(`Horário trocado para ${l.semana_dia}, ${diaMes(l.dia)} às ${l.hora}. A ${d ? primeiro(d.conversa.nome) : 'pessoa'} recebe um aviso por e-mail.`)
  }
  if (!d) return (
    <>
      <button type="button" className="ad-link" onClick={() => onVoltar()}>← Voltar à agenda</button>
      {erro ? <p role="alert" className="ad-erro">{erro}</p> : <p role="status" className="ad-mute">Abrindo a conversa…</p>}
    </>
  )
  const c = d.conversa
  const resumo = LINHAS_RESUMO.filter(([k]) => c.resumo?.[k])
  return (
    <>
      <button type="button" className="ad-link" onClick={() => onVoltar()}>← Voltar à agenda</button>
      <div className="ad-titulo"><h1>{c.nome}</h1><span className="ad-mute">{`Conversa marcada · ${c.semana_dia}, ${diaMes(c.dia)}, às ${c.hora}`}</span></div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {aviso && <p role="status" className="ad-aviso-msg">{aviso}</p>}
      <div className="ag-coluna">
        <div className="ad-card">
          <span className="ad-rotulo ag-caixa">{`Resumo que a ${primeiro(c.nome)} passou`}</span>
          {resumo.length ? <dl className="ag-resumo">{resumo.map(([k, t]) => <div key={k}><dt>{t}:</dt> <dd>{c.resumo?.[k]}</dd></div>)}</dl> : <p className="ad-p">{`${primeiro(c.nome)} preferiu não responder as perguntas antes da conversa.`}</p>}
          <p className="ad-mute2">{[c.email, c.whatsapp, c.cidade && c.uf ? `${c.cidade}, ${c.uf}` : c.cidade].filter(Boolean).join(' · ')}</p>
        </div>
        {(d.no_mesmo_horario?.length ?? 0) > 0 && (
          <section className="ad-card" aria-label="Também nesta chamada">
            <span className="ad-rotulo ag-caixa">Também nesta chamada</span>
            {d.no_mesmo_horario!.map((o) => <p key={o.id} className="ad-p"><b>{o.nome}</b>{o.resumo?.negocio ? ` · ${o.resumo.negocio}` : ''}{` · ${o.whatsapp}`}</p>)}
          </section>
        )}
        <div className="ad-card">
          <div className="ag-cab"><span className="ag-bola" aria-hidden="true"><Icone nome="celular" tamanho={16} /></span><b>Na hora da conversa</b></div>
          {d.sala_video && <a className="ad-botao ad-botao--lime" href={d.sala_video} target="_blank" rel="noopener noreferrer">Entrar na sala de vídeo</a>}
          <p className="ad-mute2">Até 3 pessoas na mesma chamada de vídeo. Todas recebem o mesmo link no e-mail de confirmação.</p>
          <a className={`ad-botao${d.sala_video ? '' : ' ad-botao--lime'}`} href={linkWhatsapp(c.whatsapp, d.mensagem_whatsapp)} target="_blank" rel="noopener noreferrer">Chamar no WhatsApp</a>
          <a className="ad-botao" href={linkWhatsapp(c.whatsapp, d.mensagem_link)} target="_blank" rel="noopener noreferrer">Mandar o meu link de venda</a>
          <p className="ad-mute2">{`A mensagem já vai escrita, com o seu link ${d.link_venda.replace(/^https:\/\//, '')}. Você pode mudar o texto antes de enviar.`}</p>
        </div>
        <div className="ad-card ag-sel">
          <div className="ag-cab"><span className="ag-bola" aria-hidden="true"><Icone nome="link" tamanho={16} /></span><b>A venda só é sua pelo seu link</b></div>
          <p className="ad-p">{`Se ${primeiro(c.nome)} assinar pelo seu link (ou digitar o seu código na compra), entra na sua carteira sozinha. Se assinar direto no site, sem o link, a venda não fica com você.`}</p>
        </div>
        <div className="ad-card">
          <span className="ad-rotulo ag-caixa">Em Propostas</span>
          <p className="ad-p">Esta conversa já está no seu quadro, na coluna Conversa marcada. Depois de falar, arraste o cartão para a coluna certa.</p>
        </div>
        {livres && (
          <div className="ad-card" role="group" aria-label="Escolha o novo horário">
            <b>Escolha o novo horário</b>
            {livres.length === 0 && <p className="ad-mute2">Você não tem horário livre nos próximos 14 dias. Mude “Meus horários” ou destrave algum dia.</p>}
            <div className="ag-slots">{livres.slice(0, 30).map((l) => <button key={l.inicio} type="button" className="ag-slot ag-slot--livre" onClick={() => void trocar(l)}>{`${l.semana_dia}, ${diaMes(l.dia)} às ${l.hora}`}</button>)}</div>
          </div>
        )}
        {confirmar && (
          <div role="alertdialog" aria-label="Passar a conversa?" className="ad-card ad-rep-confirma">
            <b>Passar a conversa?</b>
            <p className="ad-p">{`A conversa com ${primeiro(c.nome)} vai para o próximo representante da fila, no mesmo horário. ${primeiro(c.nome)} recebe um aviso por e-mail.`}</p>
            <div className="ad-linha">
              <button type="button" className="ad-botao ad-botao--aviso" onClick={() => void passar()}>Sim, passar</button>
              <button type="button" className="ad-botao" onClick={() => setConfirmar(false)}>Não, eu atendo</button>
            </div>
          </div>
        )}
        {podeMexer && !confirmar && (
          <div className="ag-botoes">
            <button type="button" className="ad-botao" onClick={() => void abrirTroca()}>Trocar o horário</button>
            <button type="button" className="ad-botao ad-botao--aviso" onClick={() => setConfirmar(true)}>Não consigo atender</button>
          </div>
        )}
        <p className="ad-mute2">“Não consigo atender” passa a conversa para o próximo representante da fila, no mesmo horário.</p>
      </div>
    </>
  )
}
