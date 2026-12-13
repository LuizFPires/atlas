// M92 parte 3 — Escolher o dia e o horário (Luiz, 13/12/2026: "C com A"): 3 sugestões prontas e, em
// "Escolher outro dia e horário", o calendário do mês com as horas em manhã e tarde. O nome e sobrenome de quem
// atende aparece sempre: em cada sugestão e no destaque "Quem vai falar com você".
import { useState } from 'react'
import { Icone } from '../ui'
import { iniciais, quandoLongo, sugestoes, type Horario } from './conversa-api'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const horaNum = (h: Horario) => Number(h.hora.split('h')[0])

export function QuemAtende({ nome, rotulo = 'Quem vai falar com você', nota = 'representante do Atlas' }: { nome: string; rotulo?: string; nota?: string }) {
  return (
    <div className="cv-quem">
      <span className="cv-av" aria-hidden="true">{iniciais(nome)}</span>
      <span><span className="cv-rot">{rotulo}</span><b>{nome}</b><small>{nota}</small></span>
    </div>
  )
}

export type ModoHorario = 'sugestoes' | 'calendario'
export function SeletorHorario({ horarios, hoje, escolhido, onEscolher, modo, onModo }: { horarios: Horario[]; hoje: string; escolhido: Horario | null; onEscolher: (h: Horario | null) => void; modo: ModoHorario; onModo: (m: ModoHorario) => void }) {
  const setModo = onModo
  const sug = sugestoes(horarios, hoje)
  const primeiroMes = (escolhido ?? horarios[0])?.dia.slice(0, 7) ?? hoje.slice(0, 7)
  const [mes, setMes] = useState(primeiroMes)
  const [dia, setDia] = useState<string | null>(escolhido?.dia ?? null)
  if (!horarios.length) return <p className="cv-vazio">Nenhum horário livre nos próximos 30 dias. Tente de novo mais tarde.</p>

  if (modo === 'sugestoes') {
    return (
      <>
        <div className="cv-lista" role="radiogroup" aria-label="Sugestões de horário">
          {sug.map(({ rotulo, h }) => {
            const on = escolhido?.inicio === h.inicio
            return (
              <button key={h.inicio} type="button" role="radio" aria-checked={on} className={`cv-op${on ? ' cv-op--on' : ''}`} onClick={() => onEscolher(h)}>
                <span><span className="cv-rot">{rotulo}</span><b>{quandoLongo(h)}</b><small>{`com ${h.representante.nome}`}</small></span>
                {on && <span className="cv-check" aria-hidden="true"><Icone nome="check" tamanho={16} /></span>}
              </button>
            )
          })}
        </div>
        <button type="button" className="v-acao v-acao--contorno" onClick={() => { setModo('calendario'); setDia(null); onEscolher(null) }}>Escolher outro dia e horário</button>
      </>
    )
  }

  const meses = [...new Set(horarios.map((h) => h.dia.slice(0, 7)))].sort()
  const [ano, m] = mes.split('-').map(Number)
  const primeiroDiaSemana = new Date(Date.UTC(ano, m - 1, 1)).getUTCDay()
  const diasNoMes = new Date(Date.UTC(ano, m, 0)).getUTCDate()
  const livres = new Set(horarios.filter((h) => h.dia.startsWith(mes)).map((h) => h.dia))
  const doDia = dia ? horarios.filter((h) => h.dia === dia) : []
  const i = meses.indexOf(mes)
  const hora = (h: Horario) => {
    const on = escolhido?.inicio === h.inicio
    const varios = new Set(doDia.map((x) => x.representante.codigo)).size > 1
    return <button key={h.inicio} type="button" role="radio" aria-checked={on} className={`cv-hora${on ? ' cv-hora--on' : ''}`} onClick={() => onEscolher(h)}>{h.hora}{varios && <small>{h.representante.nome.split(' ').map((p, k) => (k ? `${p[0]}.` : p)).join(' ')}</small>}</button>
  }
  return (
    <>
      <div className="cv-mes">
        <b>{`${MESES[m - 1][0].toUpperCase()}${MESES[m - 1].slice(1)} ${ano}`}</b>
        <span>
          <button type="button" className="cv-seta" aria-label="Mês anterior" disabled={i <= 0} onClick={() => { setMes(meses[i - 1]); setDia(null) }}>‹</button>
          <button type="button" className="cv-seta" aria-label="Próximo mês" disabled={i < 0 || i >= meses.length - 1} onClick={() => { setMes(meses[i + 1]); setDia(null) }}>›</button>
        </span>
      </div>
      <div className="cv-cal" role="grid" aria-label={`${MESES[m - 1][0].toUpperCase()}${MESES[m - 1].slice(1)} de ${ano}`}>
        {SEMANA.map((d, k) => <span key={`s${k}`} className="cv-cal-sem" aria-hidden="true">{d}</span>)}
        {Array.from({ length: primeiroDiaSemana }, (_, k) => <span key={`v${k}`} />)}
        {Array.from({ length: diasNoMes }, (_, k) => {
          const d = `${mes}-${String(k + 1).padStart(2, '0')}`
          return livres.has(d)
            ? <button key={d} type="button" className={`cv-dia${dia === d ? ' cv-dia--on' : ''}`} aria-label={`${k + 1} de ${MESES[m - 1]}`} aria-pressed={dia === d} onClick={() => { setDia(d); if (escolhido?.dia !== d) onEscolher(null) }}>{k + 1}</button>
            : <span key={d} className="cv-dia cv-dia--off">{k + 1}</span>
        })}
      </div>
      {dia && (
        <div className="cv-horas" role="radiogroup" aria-label="Horários livres do dia">
          {doDia.some((h) => horaNum(h) < 12) && <><span className="cv-turno">Manhã</span><div className="cv-grade">{doDia.filter((h) => horaNum(h) < 12).map(hora)}</div></>}
          {doDia.some((h) => horaNum(h) >= 12) && <><span className="cv-turno">Tarde</span><div className="cv-grade">{doDia.filter((h) => horaNum(h) >= 12).map(hora)}</div></>}
        </div>
      )}
      {!dia && <p className="cv-dica">Toque em um dia destacado para ver os horários.</p>}
      <button type="button" className="cv-link" onClick={() => { setModo('sugestoes'); onEscolher(sug[0]?.h ?? null) }}>← Voltar às sugestões</button>
    </>
  )
}
