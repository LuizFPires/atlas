// M92 — Agenda do representante e conversa marcada (telas r1, r2 e r3 aprovadas pelo Luiz em 04/12/2026).
// A agenda da semana, "Estou disponível agora", "Meus horários", travar horários ou dias e a tela da conversa marcada.
import { useEffect, useState, type FormEvent } from 'react'
import { CampoFalado, Icone } from '../ui'
import { diaDoRetorno, ETAPAS, etapaDe, retornoPorExtenso, type EtapaNegocio } from './representante-crm'
import type { RepresentanteApi } from './representante-api'
import { GradeAgenda } from './RepresentanteAgendaGrade'
import { DIAS_CURTOS, diaMes, horaBonita, linkWhatsapp, type ConversaRep, type DetalheConversa, type HorarioLivre, type HorariosRep } from './representante-agenda'

type Tela = { qual: 'agenda' } | { qual: 'horarios' } | { qual: 'sala' } | { qual: 'conversa'; id: string }

const HORAS = Array.from({ length: 33 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`) // 06:00 … 22:00
const primeiro = (nome: string) => nome.split(' ')[0]

export function Agenda({ api, podeMexer }: { api: RepresentanteApi; podeMexer: boolean }) {
  const [tela, setTela] = useState<Tela>({ qual: 'agenda' })
  const [aviso, setAviso] = useState('')
  const voltar = (msg = '') => { setAviso(msg); setTela({ qual: 'agenda' }) }
  const [grade, setGrade] = useState(0)
  const fecharGaveta = (msg?: string) => { setTela({ qual: 'agenda' }); if (msg) { setAviso(msg); setGrade((g) => g + 1) } }

  // Luiz, 13/12/2026: a agenda é uma grade como a do Google Agenda (Dia, Semana e Mês) e trava tocando nos horários.
  return (
    <>
      <GradeAgenda key={grade} api={api} podeMexer={podeMexer} aviso={aviso} setAviso={setAviso} onAbrirConversa={(id) => setTela({ qual: 'conversa', id })} onMeusHorarios={() => setTela({ qual: 'horarios' })} onSala={() => setTela({ qual: 'sala' })} />
      {tela.qual === 'horarios' && <MeusHorarios api={api} onFechar={fecharGaveta} />}
      {tela.qual === 'sala' && <SuaSala api={api} onFechar={fecharGaveta} />}
      {/* Luiz, 13/12/2026 (14h32): a conversa abre numa gaveta lateral, com a agenda atrás. */}
      {tela.qual === 'conversa' && <Conversa api={api} id={tela.id} podeMexer={podeMexer} onVoltar={(msg) => { voltar(msg); if (msg) setGrade((g) => g + 1) }} />}
    </>
  )
}

/** Luiz, 13/12/2026: "Meus horários" é uma gaveta à direita, com a agenda atrás. Intervalos quebram o dia (almoço, treino). */
function MeusHorarios({ api, onFechar }: { api: RepresentanteApi; onFechar: (msg?: string) => void }) {
  const [h, setH] = useState<HorariosRep | null>(null)
  const [sala, setSala] = useState('')
  const [salaAntes, setSalaAntes] = useState('')
  const [erro, setErro] = useState('')
  useEffect(() => { void api.agenda().then((r) => { if (r.ok) { setH({ ...r.horarios, pausas: r.horarios.pausas ?? [] }); setSala(r.sala_video ?? ''); setSalaAntes(r.sala_video ?? '') } else setErro(r.mensagem) }) }, [api])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])
  const alternar = (d: number) => h && setH({ ...h, dias: h.dias.includes(d) ? h.dias.filter((x) => x !== d) : [...h.dias, d] })
  const pausas = h?.pausas ?? []
  const mudarPausa = (i: number, campo: 'das' | 'ate', v: string) => h && setH({ ...h, pausas: pausas.map((p, j) => (j === i ? { ...p, [campo]: v } : p)) })
  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    if (!h) return
    if (sala.trim() !== salaAntes) {
      const rs = await api.salvarSala(sala.trim())
      if (!rs.ok) { setErro(rs.mensagem); return }
    }
    const r = await api.salvarHorarios(h)
    if (r.ok) onFechar('Horários salvos.'); else setErro(r.mensagem)
  }
  return (
    <div className="ag-gaveta-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <aside className="ag-gaveta" role="dialog" aria-modal="true" aria-label="Meus horários">
        <div className="ag-gaveta-topo"><h2>Meus horários</h2><button type="button" className="ad-gaveta-x" aria-label="Fechar" onClick={() => onFechar()}><Icone nome="x" tamanho={18} /></button></div>
        <p className="ad-mute2">Os dias e as horas em que você atende.</p>
        {erro && <p role="alert" className="ad-erro">{erro}</p>}
        {!h && !erro && <p role="status" className="ad-mute">Carregando…</p>}
        {h && (
          <form className="ag-coluna" onSubmit={salvar}>
            <span className="ad-rotulo">DIAS</span>
            <div className="ag-dias" role="group" aria-label="Dias em que você atende">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} type="button" className="ag-chip" aria-pressed={h.dias.includes(d)} onClick={() => alternar(d)}>{DIAS_CURTOS[d]}</button>)}
            </div>
            <div className="ag-par">
              <label className="ad-campo"><span>Começo</span><select value={h.inicio} onChange={(e) => setH({ ...h, inicio: e.target.value })}>{HORAS.map((x) => <option key={x} value={x}>{horaBonita(x)}</option>)}</select></label>
              <label className="ad-campo"><span>Fim</span><select value={h.fim} onChange={(e) => setH({ ...h, fim: e.target.value })}>{HORAS.map((x) => <option key={x} value={x}>{horaBonita(x)}</option>)}</select></label>
            </div>
            <span className="ad-rotulo">INTERVALOS</span>
            <p className="ad-mute2">Almoço, treino, buscar os filhos… Nesses horários o site não marca conversa. Valem para todos os dias marcados.</p>
            {pausas.map((p, i) => (
              <div key={i} className="ag-intervalo" role="group" aria-label={`Intervalo ${i + 1}`}>
                <label className="ad-campo"><span>Das</span><select value={p.das} onChange={(e) => mudarPausa(i, 'das', e.target.value)}>{HORAS.map((x) => <option key={x} value={x}>{horaBonita(x)}</option>)}</select></label>
                <label className="ad-campo"><span>Até</span><select value={p.ate} onChange={(e) => mudarPausa(i, 'ate', e.target.value)}>{HORAS.map((x) => <option key={x} value={x}>{horaBonita(x)}</option>)}</select></label>
                <button type="button" className="ad-gaveta-x ag-intervalo-x" aria-label="Tirar este intervalo" onClick={() => setH({ ...h, pausas: pausas.filter((_, j) => j !== i) })}><Icone nome="x" tamanho={16} /></button>
              </div>
            ))}
            {pausas.length < 4 && <button type="button" className="ad-botao ag-mais" aria-label="Acrescentar um intervalo" onClick={() => setH({ ...h, pausas: [...pausas, { das: '12:00', ate: '13:00' }] })}><Icone nome="mais" tamanho={16} />Intervalo (almoço, treino…)</button>}
            <p className="ad-mute2">Cada conversa dura 1 hora. O site só oferece horários dentro destes, fora dos intervalos e dos que você travar.</p>
            <span className="ad-rotulo">SALA DE VÍDEO</span>
            <label className="ad-campo"><span>Link da sua sala de vídeo</span><input type="url" inputMode="url" value={sala} placeholder="https://meet.google.com/abc-defg-hij" onChange={(e) => setSala(e.target.value)} /></label>
            <p className="ad-mute2">Um link fixo (Google Meet, Zoom ou Teams). Ele vai no e-mail de confirmação de quem marcar. Até 3 pessoas entram juntas na mesma chamada.</p>
            <button type="submit" className="ad-botao ad-botao--lime">Salvar meus horários</button>
          </form>
        )}
      </aside>
    </div>
  )
}

/** Luiz, 13/12/2026 (12h49): "Salvar a minha sala" abre só o campo da sala, já com o cursor nele. */
function SuaSala({ api, onFechar }: { api: RepresentanteApi; onFechar: (msg?: string) => void }) {
  const [sala, setSala] = useState('')
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])
  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    setIndo(true)
    const r = await api.salvarSala(sala.trim())
    setIndo(false)
    if (r.ok) onFechar('Sala salva. O site já pode marcar conversas com você.'); else setErro(r.mensagem)
  }
  return (
    <div className="ag-gaveta-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <aside className="ag-gaveta" role="dialog" aria-modal="true" aria-label="Sua sala de vídeo">
        <div className="ag-gaveta-topo"><h2>Sua sala de vídeo</h2><button type="button" className="ad-gaveta-x" aria-label="Fechar" onClick={() => onFechar()}><Icone nome="x" tamanho={18} /></button></div>
        <p className="ad-mute2">Um link fixo (Google Meet, Zoom ou Teams). Ele vai no e-mail de confirmação de quem marcar. Até 3 pessoas entram juntas na mesma chamada.</p>
        {erro && <p role="alert" className="ad-erro">{erro}</p>}
        <form className="ag-coluna" onSubmit={salvar}>
          <label className="ad-campo"><span>Link da sua sala de vídeo</span><input type="url" inputMode="url" autoFocus required value={sala} placeholder="https://meet.google.com/abc-defg-hij" onChange={(e) => setSala(e.target.value)} /></label>
          <button type="submit" className="ad-botao ad-botao--lime" disabled={indo || !sala.trim()}>{indo ? 'Salvando…' : 'Salvar a sala'}</button>
        </form>
      </aside>
    </div>
  )
}

const RETORNOS_CONVERSA: ReadonlyArray<{ nome: string; dias: number }> = [{ nome: 'Amanhã', dias: 1 }, { nome: 'Em 3 dias', dias: 3 }, { nome: 'Em 1 semana', dias: 7 }, { nome: 'Em 15 dias', dias: 15 }]

/** Luiz, 13/12/2026: depois da reunião, o representante anota ali mesmo e o cartão do funil anda (etapa e retorno). */
function DepoisDaConversa({ api, c }: { api: RepresentanteApi; c: ConversaRep }) {
  const [notas, setNotas] = useState('')
  const [etapa, setEtapa] = useState<EtapaNegocio>('conversando')
  const [prazo, setPrazo] = useState('')
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState('')
  const [indo, setIndo] = useState(false)
  const guardar = async () => {
    setIndo(true); setErro(''); setFeito('')
    const falha = (m: string) => { setIndo(false); setErro(m) }
    const crm = await api.crm()
    if (!crm.ok) return falha(crm.mensagem)
    const n = crm.negocios.find((x) => x.id === c.negocio_id) ?? null
    let contatoId = n?.contato_id ?? null
    if (!contatoId) {
      const ct = await api.salvarContato({ nome: c.nome, email: c.email, telefone: c.whatsapp })
      if (!ct.ok) return falha(ct.mensagem)
      contatoId = ct.contato.id
    }
    const r = await api.salvarNegocio(n ? { id: n.id, titulo: n.titulo, valor: String(n.valor), etapa, prazo: prazo || n.prazo, contato_id: contatoId } : { titulo: c.nome, valor: '0', etapa, prazo: prazo || null, contato_id: contatoId })
    if (!r.ok) return falha(r.mensagem)
    if (notas.trim()) {
      const a = await api.criarAtividade({ contato_id: contatoId, tipo: 'reuniao', descricao: notas.trim() })
      if (!a.ok) return falha(a.mensagem)
    }
    setIndo(false)
    setNotas('')
    setFeito(`Anotado. ${primeiro(c.nome)} está em ${etapaDe(etapa).nome} no seu funil de vendas.`)
  }
  return (
    <section className="ad-card ag-depois" aria-label="Depois da conversa">
      <span className="ad-rotulo ag-caixa">Depois da conversa</span>
      <CampoFalado rotulo="Como foi a conversa?" valor={notas} onChange={setNotas} placeholder="O que ela quer, o que ficou combinado…" />
      <span className="ad-mute2">Vai para o histórico do contato.</span>
      <b className="ag-sub">Em que pé ficou</b>
      <div className="nc-chips">{ETAPAS.filter((e) => e.id !== 'novo' && e.id !== 'conversa_marcada').map((e) => <button key={e.id} type="button" className={`nc-chip ${e.classe}`} aria-pressed={etapa === e.id} onClick={() => setEtapa(e.id)}><span className="crm-ponto" aria-hidden="true" />{e.nome}</button>)}</div>
      <b className="ag-sub">Quando falar de novo</b>
      <div className="nc-chips">{RETORNOS_CONVERSA.map((x) => { const dia = diaDoRetorno(x.dias); return <button key={x.nome} type="button" className="nc-chip" aria-pressed={prazo === dia} onClick={() => setPrazo(prazo === dia ? '' : dia)}>{x.nome}</button> })}</div>
      {prazo && <span className="ad-mute2">{`${retornoPorExtenso(prazo)}. O cartão avisa no dia.`}</span>}
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {feito && <p role="status" className="ad-mute">{feito}</p>}
      <button type="button" className="ad-botao ad-botao--lime" disabled={indo} onClick={() => void guardar()}>Guardar no funil</button>
    </section>
  )
}

const LINHAS_RESUMO: Array<[keyof NonNullable<ConversaRep['resumo']>, string]> = [['negocio', 'Negócio'], ['quer', 'Quer'], ['hoje', 'Hoje'], ['quem_usa', 'Quem usa'], ['nao_pode_faltar', 'Não pode faltar']]

function GavetaConversa({ titulo, cabeca, onFechar, children }: { titulo: string; cabeca?: React.ReactNode; onFechar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])
  return (
    <div className="ag-gaveta-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <aside className="ag-gaveta ag-gaveta--larga" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="ag-gaveta-topo">{cabeca ?? <h2>{titulo}</h2>}<button type="button" className="ad-gaveta-x" aria-label="Fechar" onClick={onFechar}><Icone nome="x" tamanho={18} /></button></div>
        {children}
      </aside>
    </div>
  )
}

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
    <GavetaConversa titulo="Conversa marcada" onFechar={() => onVoltar()}>
      {erro ? <p role="alert" className="ad-erro">{erro}</p> : <p role="status" className="ad-mute">Abrindo a conversa…</p>}
    </GavetaConversa>
  )
  const c = d.conversa
  const resumo = LINHAS_RESUMO.filter(([k]) => c.resumo?.[k])
  return (
    <GavetaConversa titulo={`Conversa com ${c.nome}`} cabeca={<div><h2>{c.nome}</h2><span className="ad-mute">{`Conversa marcada · ${c.semana_dia}, ${diaMes(c.dia)}, às ${c.hora}`}</span></div>} onFechar={() => onVoltar()}>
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
        {podeMexer ? <DepoisDaConversa api={api} c={c} /> : (
          <div className="ad-card">
            <span className="ad-rotulo ag-caixa">No seu funil de vendas</span>
            <p className="ad-p">Esta conversa está no seu funil de vendas, na coluna Conversa marcada.</p>
          </div>
        )}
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
    </GavetaConversa>
  )
}
