// M92 — Agenda do representante e conversa marcada (telas r1, r2 e r3 aprovadas pelo Luiz em 04/12/2026).
// A agenda da semana, "Estou disponível agora", "Meus horários", travar horários ou dias e a tela da conversa marcada.
import { useEffect, useState, type FormEvent } from 'react'
import { Icone } from '../ui'
import type { RepresentanteApi } from './representante-api'
import { GradeAgenda } from './RepresentanteAgendaGrade'
import { DIAS_CURTOS, diaMes, horaBonita, linkWhatsapp, type ConversaRep, type DetalheConversa, type HorarioLivre, type HorariosRep } from './representante-agenda'

type Tela = { qual: 'agenda' } | { qual: 'horarios' } | { qual: 'conversa'; id: string }

const HORAS = Array.from({ length: 33 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`) // 06:00 … 22:00
const primeiro = (nome: string) => nome.split(' ')[0]

export function Agenda({ api, podeMexer }: { api: RepresentanteApi; podeMexer: boolean }) {
  const [tela, setTela] = useState<Tela>({ qual: 'agenda' })
  const [aviso, setAviso] = useState('')
  const voltar = (msg = '') => { setAviso(msg); setTela({ qual: 'agenda' }) }
  if (tela.qual === 'horarios') return <MeusHorarios api={api} onVoltar={voltar} />
  if (tela.qual === 'conversa') return <Conversa api={api} id={tela.id} podeMexer={podeMexer} onVoltar={voltar} />
  // Luiz, 13/12/2026: a agenda é uma grade como a do Google Agenda (Dia, Semana e Mês) e trava tocando nos horários.
  return <GradeAgenda api={api} podeMexer={podeMexer} aviso={aviso} setAviso={setAviso} onAbrirConversa={(id) => setTela({ qual: 'conversa', id })} onMeusHorarios={() => setTela({ qual: 'horarios' })} />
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
          <span className="ad-rotulo ag-caixa">Em Novos clientes</span>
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
