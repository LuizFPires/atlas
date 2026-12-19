// Agenda do representante em grade, como o Google Agenda (Luiz, 13/12/2026, proposta 1 aprovada):
// Dia, Semana e Mês; "Hoje" e setas; conversa marcada em verde, travado hachurado; "Travar" liga o modo travar, em que
// ele toca ou arrasta nos horários (ou toca no dia, no topo, para o dia inteiro) e confirma na barra de baixo.
// Desenho: docs/prototipos/agenda-representante (?o=1).
import { fusoDaTela, localDaTela } from '../i18n/formato'
import { useEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react'
import { Icone } from '../ui'
import type { RepresentanteApi } from './representante-api'
import { GavetaHorario } from './RepresentanteAgendaGaveta'
import { DIAS_CURTOS, diaDaSemana, diaMes, diasPorExtenso, horaBonita, horaParaHHMM, mesLongo, segundaDe, somarDias, type AgendaRep, type DiaAgenda, type ItemAgenda, type PedidoTrava } from './representante-agenda'

export type Vista = 'dia' | 'semana' | 'mes'
const minutosDe = (hora: string) => { const [h, m] = hora.split('h').map(Number); return h * 60 + (m || 0) }
const horaDoIso = (iso: string) => new Date(iso).toLocaleTimeString(localDaTela(), { timeZone: fusoDaTela(), hour: 'numeric', minute: '2-digit' }).replace(':', 'h')
const primeiro = (n: string) => n.split(' ')[0]
const NOMES_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** A janela que a vista pede ao servidor. */
export function janelaDa(vista: Vista, foco: string) {
  if (vista === 'dia') return { de: foco, dias: 1 }
  if (vista === 'semana') return { de: segundaDe(foco), dias: 7 }
  const primeiroDoMes = `${foco.slice(0, 8)}01`
  return { de: somarDias(primeiroDoMes, -((diaDaSemana(primeiroDoMes) + 6) % 7)), dias: 42 }
}

/**
 * Transforma os horários escolhidos no modo travar em pedidos ao servidor: o dia todo quando todos os livres do dia
 * foram escolhidos e não há conversa nele (dias seguidos viram um pedido só); senão, um pedido por trecho seguido de horas.
 */
export function pedidosDeTrava(dias: DiaAgenda[], escolhidos: Set<string>): PedidoTrava[] {
  const inteiros: string[] = []
  const pedidos: PedidoTrava[] = []
  for (const d of dias) {
    const livres = d.itens.filter((i) => i.tipo === 'livre')
    const sel = livres.filter((i) => escolhidos.has(i.inicio))
    if (!sel.length) continue
    if (sel.length === livres.length && !d.itens.some((i) => i.tipo === 'marcada')) { inteiros.push(d.dia); continue }
    let ini: ItemAgenda | null = null
    let ult: ItemAgenda | null = null
    const fechar = () => {
      if (ini && ult) { const fim = minutosDe(ult.hora) + 60; pedidos.push({ de: d.dia, das: horaParaHHMM(ini.hora), ate_hora: `${String(Math.floor(fim / 60)).padStart(2, '0')}:${String(fim % 60).padStart(2, '0')}` }) }
      ini = null; ult = null
    }
    for (const it of d.itens) {
      if (escolhidos.has(it.inicio) && it.tipo === 'livre') {
        if (ult && minutosDe(it.hora) - minutosDe(ult.hora) === 60) ult = it
        else { fechar(); ini = it; ult = it }
      } else fechar()
    }
    fechar()
  }
  // Dias inteiros seguidos viram um pedido só ("de … até …").
  const ordem = [...inteiros].sort()
  const blocos: PedidoTrava[] = []
  for (const dia of ordem) {
    const b = blocos.at(-1)
    if (b && somarDias(b.ate ?? b.de, 1) === dia) b.ate = dia
    else blocos.push({ de: dia })
  }
  return [...blocos, ...pedidos]
}

export function GradeAgenda({ api, podeMexer, onAbrirConversa, onMeusHorarios, onSala, aviso, setAviso }: { api: RepresentanteApi; podeMexer: boolean; onAbrirConversa: (id: string) => void; onMeusHorarios: () => void; onSala?: () => void; aviso: string; setAviso: (s: string) => void }) {
  const [vista, setVista] = useState<Vista>(() => (typeof window !== 'undefined' && window.innerWidth < 700 ? 'dia' : 'semana'))
  const [foco, setFoco] = useState<string | null>(null)
  const [hoje, setHoje] = useState<string | null>(null)
  const [ag, setAg] = useState<AgendaRep | null>(null)
  const [erro, setErro] = useState('')
  const [versao, setVersao] = useState(0)
  const [travando, setTravando] = useState(false)
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set())
  const [indo, setIndo] = useState(false)
  const [destravar, setDestravar] = useState<{ id: string; texto: string } | null>(null)
  const [gaveta, setGaveta] = useState<{ item: ItemAgenda; dia: DiaAgenda } | null>(null)
  const arrasto = useRef<{ marcar: boolean } | null>(null)

  useEffect(() => {
    let vivo = true
    api.agenda(foco ? janelaDa(vista, foco) : undefined).then((r) => {
      if (!vivo) return
      if (!r.ok) { setErro(r.mensagem); return }
      setErro('')
      setAg(r)
      if (!foco) {
        const h = r.hoje ?? r.semana.de
        setHoje(h)
        // Luiz, 13/12/2026 (domingo): a semana aberta já tinha passado inteira. Sem horário livre nela, abre na próxima.
        const temLivre = r.semana.dias.some((d) => d.itens.some((i) => i.tipo === 'livre'))
        setFoco(temLivre ? h : somarDias(segundaDe(h), 7))
      }
    })
    return () => { vivo = false }
  }, [api, vista, foco, versao])

  const dias = ag?.semana.dias ?? []
  const naVista = useMemo(() => {
    if (!foco) return dias
    const j = janelaDa(vista, foco)
    const ate = somarDias(j.de, j.dias - 1)
    return dias.filter((d) => d.dia >= j.de && d.dia <= ate)
  }, [dias, vista, foco])

  const andar = (n: number) => {
    if (!foco) return
    if (vista === 'dia') setFoco(somarDias(foco, n))
    else if (vista === 'semana') setFoco(somarDias(foco, 7 * n))
    else { const [a, m] = foco.split('-').map(Number); const d = new Date(Date.UTC(a, m - 1 + n, 1)); setFoco(d.toISOString().slice(0, 10)) }
  }
  const alternar = (inicio: string, marcar?: boolean) => setEscolhidos((s) => { const n = new Set(s); const vai = marcar ?? !n.has(inicio); if (vai) n.add(inicio); else n.delete(inicio); return n })
  const alternarDia = (d: DiaAgenda) => {
    const livres = d.itens.filter((i) => i.tipo === 'livre').map((i) => i.inicio)
    if (!livres.length) return
    setEscolhidos((s) => { const n = new Set(s); const todos = livres.every((x) => n.has(x)); livres.forEach((x) => (todos ? n.delete(x) : n.add(x))); return n })
  }
  const sairDoModo = () => { setTravando(false); setEscolhidos(new Set()) }
  const disponivel = async () => {
    if (!ag) return
    const r = await api.disponivel(!ag.disponivel_ate)
    if (r.ok) setAg({ ...ag, disponivel_ate: r.disponivel_ate }); else setErro(r.mensagem)
  }
  const travar = async () => {
    const pedidos = pedidosDeTrava(dias, escolhidos)
    if (!pedidos.length) return
    setIndo(true)
    for (const p of pedidos) {
      // Horários escolhidos são só os livres: conversa marcada nunca entra num pedido. Se o servidor ainda assim achar uma
      // (alguém marcou agora), ela fica com o representante ("manter").
      let r = await api.travar(p)
      if (r.ok && r.precisa_decidir) r = await api.travar({ ...p, conflitos: 'manter' })
      if (!r.ok) { setIndo(false); setErro(r.mensagem); setVersao((v) => v + 1); return }
    }
    setIndo(false)
    const n = escolhidos.size
    sairDoModo()
    setAviso(n === 1 ? 'Travado. Esse horário não aparece mais no site.' : `Travado. Esses ${n} horários não aparecem mais no site.`)
    setVersao((v) => v + 1)
  }
  const pedirDestravar = (it: ItemAgenda, d: DiaAgenda) => {
    const t = ag?.travas.find((x) => x.id === it.trava_id)
    if (!t) return
    const texto = t.das !== '0h00' || t.ate_hora !== '0h00' ? `${diaMes(t.de)}, das ${t.das} às ${t.ate_hora}` : t.de === t.ate ? `${NOMES_DIA[diaDaSemana(d.dia)]}, ${diaMes(t.de)}, o dia inteiro` : `de ${diaMes(t.de)} a ${diaMes(t.ate)}`
    setDestravar({ id: t.id, texto: t.motivo ? `${texto}, ${t.motivo}` : texto })
  }
  const confirmarDestravar = async () => {
    if (!destravar) return
    const r = await api.destravar(destravar.id)
    setDestravar(null)
    if (r.ok) { setAviso('Destravado.'); setVersao((v) => v + 1) } else setErro(r.mensagem)
  }

  // Arrastar para escolher vários horários (mouse e dedo). O toque simples também escolhe.
  const noInicio = (e: PE<HTMLElement>, inicio: string) => {
    if (!travando) return
    e.preventDefault()
    const marcar = !escolhidos.has(inicio)
    arrasto.current = { marcar }
    alternar(inicio, marcar)
    try { (e.target as HTMLElement).releasePointerCapture?.(e.pointerId) } catch { /* sem captura */ }
  }
  const noMovimento = (e: PE<HTMLElement>) => {
    if (!arrasto.current) return
    const alvo = document.elementFromPoint?.(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]')
    const ini = alvo?.dataset.slot
    if (ini) alternar(ini, arrasto.current.marcar)
  }
  const fimArrasto = () => { arrasto.current = null }

  const titulo = !foco ? '' : vista === 'dia' ? `${NOMES_DIA[diaDaSemana(foco)][0].toUpperCase()}${NOMES_DIA[diaDaSemana(foco)].slice(1)}, ${Number(foco.slice(8))} de ${mesLongo(foco)}` : vista === 'semana' ? (() => { const s = segundaDe(foco); const f = somarDias(s, 6); return `${Number(s.slice(8))} a ${Number(f.slice(8))} de ${mesLongo(f)}` })() : `${mesLongo(foco)[0].toUpperCase()}${mesLongo(foco).slice(1)} de ${foco.slice(0, 4)}`

  return (
    <>
      <div className="gr-barra">
        <h1>Agenda</h1>
        <span className="gr-esp" />
        <button type="button" className="ad-botao gr-pq" onClick={() => hoje && setFoco(hoje)}>Hoje</button>
        <button type="button" className="ad-botao gr-pq" aria-label="Anterior" onClick={() => andar(-1)}><Icone nome="seta-esquerda" tamanho={16} /></button>
        <button type="button" className="ad-botao gr-pq" aria-label="Próximo" onClick={() => andar(1)}><Icone nome="seta" tamanho={16} /></button>
        <b className="gr-titulo" aria-live="polite">{titulo}</b>
        <div className="gr-seg" role="group" aria-label="Ver por">
          {(['dia', 'semana', 'mes'] as const).map((v) => <button key={v} type="button" aria-pressed={vista === v} className={vista === v ? 'on' : ''} onClick={() => setVista(v)}>{v === 'dia' ? 'Dia' : v === 'semana' ? 'Semana' : 'Mês'}</button>)}
        </div>
        {podeMexer && <button type="button" className={`ad-botao gr-pq gr-travar-btn ${travando ? 'gr-on' : ''}`} aria-pressed={travando} onClick={() => (travando ? sairDoModo() : setTravando(true))}><Icone nome="cadeado" tamanho={16} /> Travar</button>}
        {podeMexer && <button type="button" className="ad-botao gr-pq" onClick={onMeusHorarios}><Icone nome="relogio" tamanho={16} /> Meus horários</button>}
      </div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {aviso && <p role="status" className="ad-aviso-msg">{aviso}</p>}
      {ag && !ag.sala_video && (
        <section className="ad-card ag-alerta" aria-label="Falta a sua sala de vídeo">
          <div className="ag-cab"><span className="ag-bola ag-bola--aviso" aria-hidden="true"><Icone nome="alerta" tamanho={16} /></span><b>Falta a sua sala de vídeo</b></div>
          <p className="ad-p">Salve o link da sua sala (Google Meet, Zoom ou Teams). Sem ela, o site não marca conversas com você. Até 3 pessoas entram juntas na mesma chamada.</p>
          {podeMexer && <button type="button" className="ad-botao ad-botao--lime" onClick={onSala ?? onMeusHorarios}>Salvar a minha sala</button>}
        </section>
      )}
      {ag && (
        <div className={`gr-disp${ag.disponivel_ate ? ' gr-disp--on' : ''}`}>
          <button type="button" role="switch" aria-checked={!!ag.disponivel_ate} aria-labelledby="gr-disp-t" className="ag-chave" disabled={!podeMexer} onClick={() => void disponivel()}><i /></button>
          <span><b id="gr-disp-t">Estou disponível agora</b> <span className="ad-mute2">{ag.disponivel_ate ? `Ligado até ${horaDoIso(ag.disponivel_ate)}. O site mostra “Falar agora no WhatsApp” com o seu nome.` : 'Desliga sozinho em 2 horas.'}</span></span>
        </div>
      )}
      {travando && <div className="gr-modo" role="note"><Icone nome="cadeado" tamanho={16} /><span><b>Modo travar.</b> {naVista.some((d) => d.itens.some((i) => i.tipo === 'livre'))
        ? 'Toque ou arraste nos horários livres. Toque no dia, no topo, para escolher o dia inteiro.'
        : `Aqui não sobrou horário livre para travar. Toque na seta → para ver ${vista === 'dia' ? 'o próximo dia' : vista === 'mes' ? 'o próximo mês' : 'a próxima semana'}.`}</span></div>}
      {!ag && !erro && <p role="status" className="ad-mute">Carregando a sua agenda…</p>}

      {ag && foco && vista === 'dia' && (
        <div className="gr-tira" role="group" aria-label="Dias da semana">
          {Array.from({ length: 7 }, (_, i) => somarDias(segundaDe(foco), i)).map((d) => (
            <button key={d} type="button" aria-pressed={d === foco} className={`gr-tdia${d === foco ? ' on' : ''}`} onClick={() => setFoco(d)}>{DIAS_CURTOS[diaDaSemana(d)]}<b>{Number(d.slice(8))}</b></button>
          ))}
        </div>
      )}

      {ag && foco && vista !== 'mes' && (
        <Grade dias={naVista} hoje={hoje} agora={ag.agora ?? null} travando={travando} escolhidos={escolhidos} podeMexer={podeMexer}
          onSlot={noInicio} onMover={noMovimento} onFim={fimArrasto} onTeclaSlot={(i) => alternar(i)} onDia={alternarDia}
          onConversa={onAbrirConversa} onTravado={pedirDestravar} onLivre={(item, dia) => setGaveta({ item, dia })} />
      )}
      {ag && foco && vista === 'mes' && (
        <Mes dias={dias} foco={foco} hoje={hoje} travando={travando} escolhidos={escolhidos} onDia={(d) => { if (travando) alternarDia(d); else { setFoco(d.dia); setVista('dia') } }} />
      )}

      {ag && (
        <div className="gr-leg">
          <span><i className="gr-li gr-li--m" />Conversa marcada (até 3 pessoas)</span>
          <span><i className="gr-li gr-li--t" />Travado</span>
          <span><i className="gr-li gr-li--f" />Fora do seu horário</span>
          <span><i className="gr-li" />Livre</span>
        </div>
      )}
      {ag && <p className="ad-mute2">{`Você atende ${diasPorExtenso(ag.horarios.dias)}, das ${horaBonita(ag.horarios.inicio)} às ${horaBonita(ag.horarios.fim)}.${(ag.horarios.pausas ?? []).map((p) => ` Pausa das ${horaBonita(p.das)} às ${horaBonita(p.ate)}.`).join('')} Para mudar, toque em “Meus horários”.`}</p>}

      {travando && (
        <div className="gr-flut" role="region" aria-label="Horários escolhidos para travar">
          <b>{escolhidos.size === 0 ? 'Escolha os horários' : escolhidos.size === 1 ? '1 horário escolhido' : `${escolhidos.size} horários escolhidos`}</b>
          <button type="button" className="ad-botao" onClick={sairDoModo}>Cancelar</button>
          <button type="button" className="ad-botao ad-botao--lime" disabled={!escolhidos.size || indo} onClick={() => void travar()}>{indo ? 'Travando…' : 'Travar'}</button>
        </div>
      )}
      {podeMexer && !travando && <button type="button" className="gr-fab" aria-label="Travar horários" onClick={() => setTravando(true)}><Icone nome="cadeado" tamanho={22} /></button>}

      {gaveta && ag && (
        <GavetaHorario api={api} item={gaveta.item} dia={gaveta.dia} fimDoDia={ag.horarios.fim}
          onFechar={(mudou, msg) => { setGaveta(null); if (msg) setAviso(msg); if (mudou) setVersao((v) => v + 1) }} />
      )}
      {destravar && (
        <div role="alertdialog" aria-label="Destravar?" className="ad-card ad-rep-confirma gr-confirma">
          <b>Destravar?</b>
          <p className="ad-p">{`O horário travado (${destravar.texto}) volta a ficar livre e o site pode oferecer de novo.`}</p>
          <div className="ad-linha">
            <button type="button" className="ad-botao ad-botao--lime" onClick={() => void confirmarDestravar()}>Sim, destravar</button>
            <button type="button" className="ad-botao" onClick={() => setDestravar(null)}>Não</button>
          </div>
        </div>
      )}
    </>
  )
}

function Grade({ dias, hoje, agora, travando, escolhidos, podeMexer, onSlot, onMover, onFim, onTeclaSlot, onDia, onConversa, onTravado, onLivre }: {
  dias: DiaAgenda[]; hoje: string | null; agora: string | null; travando: boolean; escolhidos: Set<string>; podeMexer: boolean
  onSlot: (e: PE<HTMLElement>, inicio: string) => void; onMover: (e: PE<HTMLElement>) => void; onFim: () => void; onTeclaSlot: (inicio: string) => void
  onDia: (d: DiaAgenda) => void; onConversa: (id: string) => void; onTravado: (it: ItemAgenda, d: DiaAgenda) => void; onLivre: (it: ItemAgenda, d: DiaAgenda) => void
}) {
  // As linhas são as horas que aparecem em algum dia da vista (horário de atendimento e conversas).
  const horas = [...new Set(dias.flatMap((d) => d.itens.map((i) => i.hora)))].sort((a, b) => minutosDe(a) - minutosDe(b))
  if (!horas.length) return <p className="ad-mute2">Nenhum horário de atendimento nestes dias. Mude em “Meus horários”.</p>
  const agoraMin = agora ? minutosDe(horaDoIso(agora)) : null
  return (
    <div className={`gr-grade${travando ? ' gr-grade--travando' : ''}`} style={{ gridTemplateColumns: `52px repeat(${dias.length}, minmax(${dias.length > 1 ? 96 : 0}px, 1fr))` }} onPointerMove={onMover} onPointerUp={onFim} onPointerLeave={onFim} role="grid" aria-label="Horários">
      <div className="gr-cab gr-canto" />
      {dias.map((d) => {
        const rot = `${DIAS_CURTOS[diaDaSemana(d.dia)]} ${Number(d.dia.slice(8))}`
        return travando && d.itens.some((i) => i.tipo === 'livre')
          ? <button key={d.dia} type="button" className={`gr-cab${d.dia === hoje ? ' gr-hoje' : ''}`} aria-label={`Escolher o dia inteiro: ${rot}`} onClick={() => onDia(d)}>{DIAS_CURTOS[diaDaSemana(d.dia)]}<b>{Number(d.dia.slice(8))}</b></button>
          : <div key={d.dia} className={`gr-cab${d.dia === hoje ? ' gr-hoje' : ''}`}>{DIAS_CURTOS[diaDaSemana(d.dia)]}<b>{Number(d.dia.slice(8))}</b></div>
      })}
      {horas.map((h) => (
        <Linha key={h} hora={h} dias={dias} hoje={hoje} agoraMin={agoraMin} travando={travando} escolhidos={escolhidos} podeMexer={podeMexer}
          onSlot={onSlot} onTeclaSlot={onTeclaSlot} onConversa={onConversa} onTravado={onTravado} onLivre={onLivre} />
      ))}
    </div>
  )
}

function Linha({ hora, dias, hoje, agoraMin, travando, escolhidos, podeMexer, onSlot, onTeclaSlot, onConversa, onTravado, onLivre }: {
  hora: string; dias: DiaAgenda[]; hoje: string | null; agoraMin: number | null; travando: boolean; escolhidos: Set<string>; podeMexer: boolean
  onSlot: (e: PE<HTMLElement>, inicio: string) => void; onTeclaSlot: (inicio: string) => void; onConversa: (id: string) => void; onTravado: (it: ItemAgenda, d: DiaAgenda) => void; onLivre: (it: ItemAgenda, d: DiaAgenda) => void
}) {
  const m = minutosDe(hora)
  return (
    <>
      <div className="gr-hr">{hora.replace('h00', 'h')}</div>
      {dias.map((d) => {
        const it = d.itens.find((i) => i.hora === hora)
        const linhaAgora = d.dia === hoje && agoraMin !== null && agoraMin >= m && agoraMin < m + 60 ? <i className="gr-agora" style={{ top: `${((agoraMin - m) / 60) * 100}%` }} aria-hidden="true" /> : null
        const rot = `${DIAS_CURTOS[diaDaSemana(d.dia)]} ${diaMes(d.dia)} ${hora}`
        if (!it) return <div key={d.dia} className="gr-cel gr-fora">{linhaAgora}</div>
        if (it.tipo === 'marcada') {
          const p = it.pessoas ?? 1
          return (
            <div key={d.dia} className="gr-cel">
              <button type="button" className="gr-ev" onClick={() => it.conversa_id && onConversa(it.conversa_id)}>
                {p > 1 ? `${hora} · ${primeiro(it.nome ?? '')} +${p - 1}` : `${hora} · ${primeiro(it.nome ?? '')}`}
                <small>{p >= (it.vagas ?? 3) ? `cheio · ${p} de ${it.vagas ?? 3}` : `${p} de ${it.vagas ?? 3}`}</small>
              </button>
              {linhaAgora}
            </div>
          )
        }
        if (it.tipo === 'travado') {
          return (
            <div key={d.dia} className="gr-cel">
              {podeMexer && !travando
                ? <button type="button" className="gr-trav" aria-label={`Travado: ${rot}${it.motivo ? ` (${it.motivo})` : ''}. Destravar`} onClick={() => onTravado(it, d)}><Icone nome="cadeado" tamanho={12} /> {it.motivo || 'travado'}</button>
                : <span className="gr-trav"><Icone nome="cadeado" tamanho={12} /> {it.motivo || 'travado'}</span>}
              {linhaAgora}
            </div>
          )
        }
        if (it.tipo === 'passou') return <div key={d.dia} className="gr-cel gr-passou">{linhaAgora}</div>
        const sel = escolhidos.has(it.inicio)
        return (
          <div key={d.dia} className="gr-cel">
            {travando
              ? <button type="button" data-slot={it.inicio} aria-label={`Travar ${rot}`} aria-pressed={sel} className={`gr-livre${sel ? ' gr-sel' : ''}`} onPointerDown={(e) => onSlot(e, it.inicio)} onClick={(e) => { if (e.detail === 0) onTeclaSlot(it.inicio) }}>{sel ? `${hora} · travar` : ''}</button>
              : podeMexer
                ? <button type="button" className="gr-livre gr-livre--toca" aria-label={`Livre: ${rot}`} onClick={() => onLivre(it, d)}><span className="gr-mais" aria-hidden="true">+</span></button>
                : <span className="gr-livre" aria-label={`Livre: ${rot}`} />}
            {linhaAgora}
          </div>
        )
      })}
    </>
  )
}

function Mes({ dias, foco, hoje, travando, escolhidos, onDia }: { dias: DiaAgenda[]; foco: string; hoje: string | null; travando: boolean; escolhidos: Set<string>; onDia: (d: DiaAgenda) => void }) {
  const mes = foco.slice(0, 7)
  return (
    <div className="gr-mes" role="grid" aria-label={`${mesLongo(foco)} de ${foco.slice(0, 4)}`}>
      {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => <span key={d} className="gr-mes-sem" aria-hidden="true">{d}</span>)}
      {dias.slice(0, 42).map((d) => {
        const marcadas = d.itens.filter((i) => i.tipo === 'marcada')
        const pessoas = marcadas.reduce((s, i) => s + (i.pessoas ?? 1), 0)
        const livres = d.itens.filter((i) => i.tipo === 'livre')
        const sel = livres.length > 0 && livres.every((i) => escolhidos.has(i.inicio))
        const rot = `${Number(d.dia.slice(8))} de ${mesLongo(d.dia)}${marcadas.length ? `, ${marcadas.length === 1 ? '1 conversa' : `${marcadas.length} conversas`}` : ''}${d.dia_inteiro_travado ? ', travado' : ''}`
        return (
          <button key={d.dia} type="button" aria-label={rot} aria-pressed={travando ? sel : undefined} disabled={travando && !livres.length}
            className={`gr-mdia${d.dia.slice(0, 7) !== mes ? ' gr-mdia--fora' : ''}${d.dia === hoje ? ' gr-mdia--hoje' : ''}${d.dia_inteiro_travado ? ' gr-mdia--trav' : ''}${sel ? ' gr-mdia--sel' : ''}`} onClick={() => onDia(d)}>
            <b>{Number(d.dia.slice(8))}</b>
            {pessoas > 0 && <span className="gr-pts">{Array.from({ length: Math.min(marcadas.length, 4) }, (_, k) => <i key={k} />)}</span>}
          </button>
        )
      })}
    </div>
  )
}
