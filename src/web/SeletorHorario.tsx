// M92 parte 3 — Escolher o dia e o horário (Luiz, 13/12/2026: "C com A"): 3 sugestões prontas e, em
// "Escolher outro dia e horário", o calendário do mês com as horas em manhã e tarde. O nome e sobrenome de quem
// atende aparece sempre: em cada sugestão e no destaque "Quem vai falar com você". Português e inglês.
import { useState } from 'react'
import { Icone } from '../ui'
import { iniciais, quandoLongo, sugestoes, type Horario } from './conversa-api'

const MESES = { pt: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] }
const SEMANA = { pt: ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'], en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'] }
const T = {
  pt: { quem: 'Quem vai falar com você', rep: 'representante do Atlas', vazio: 'Nenhum horário livre nos próximos 30 dias. Tente de novo mais tarde.', sugestoes: 'Sugestões de horário', com: 'com', outro: 'Escolher outro dia e horário', antes: 'Mês anterior', depois: 'Próximo mês', manha: 'Manhã', tarde: 'Tarde', livres: 'Horários livres do dia', dica: 'Toque em um dia destacado para ver os horários.', voltar: '← Voltar às sugestões' },
  en: { quem: 'Who will talk to you', rep: 'Atlas representative', vazio: 'No open times in the next 30 days. Please try again later.', sugestoes: 'Suggested times', com: 'with', outro: 'Pick another day and time', antes: 'Previous month', depois: 'Next month', manha: 'Morning', tarde: 'Afternoon', livres: 'Open times that day', dica: 'Tap a highlighted day to see the times.', voltar: '← Back to the suggestions' },
}
const horaNum = (h: Horario) => h.h24 ?? Number(h.hora.split('h')[0])

export function QuemAtende({ nome, rotulo, nota, en = false }: { nome: string; rotulo?: string; nota?: string; en?: boolean }) {
  const t = T[en ? 'en' : 'pt']
  return (
    <div className="cv-quem">
      <span className="cv-av" aria-hidden="true">{iniciais(nome)}</span>
      <span><span className="cv-rot">{rotulo ?? t.quem}</span><b>{nome}</b><small>{nota ?? t.rep}</small></span>
    </div>
  )
}

export type ModoHorario = 'sugestoes' | 'calendario'
export function SeletorHorario({ horarios, hoje, escolhido, onEscolher, modo, onModo, en = false }: { horarios: Horario[]; hoje: string; escolhido: Horario | null; onEscolher: (h: Horario | null) => void; modo: ModoHorario; onModo: (m: ModoHorario) => void; en?: boolean }) {
  const t = T[en ? 'en' : 'pt']
  const meses = MESES[en ? 'en' : 'pt']
  const sug = sugestoes(horarios, hoje, en)
  const primeiroMes = (escolhido ?? horarios[0])?.dia.slice(0, 7) ?? hoje.slice(0, 7)
  const [mes, setMes] = useState(primeiroMes)
  const [dia, setDia] = useState<string | null>(escolhido?.dia ?? null)
  if (!horarios.length) return <p className="cv-vazio">{t.vazio}</p>

  if (modo === 'sugestoes') {
    return (
      <>
        <div className="cv-lista" role="radiogroup" aria-label={t.sugestoes}>
          {sug.map(({ rotulo, h }) => {
            const on = escolhido?.inicio === h.inicio
            return (
              <button key={h.inicio} type="button" role="radio" aria-checked={on} className={`cv-op${on ? ' cv-op--on' : ''}`} onClick={() => onEscolher(h)}>
                <span><span className="cv-rot">{rotulo}</span><b>{quandoLongo(h, en)}</b><small>{`${t.com} ${h.representante.nome}`}</small></span>
                {on && <span className="cv-check" aria-hidden="true"><Icone nome="check" tamanho={16} /></span>}
              </button>
            )
          })}
        </div>
        <button type="button" className="v-acao v-acao--contorno" onClick={() => { onModo('calendario'); setDia(null); onEscolher(null) }}>{t.outro}</button>
      </>
    )
  }

  const mesesComHorario = [...new Set(horarios.map((h) => h.dia.slice(0, 7)))].sort()
  const [ano, m] = mes.split('-').map(Number)
  const nomeMes = `${meses[m - 1][0].toUpperCase()}${meses[m - 1].slice(1)}`
  const primeiroDiaSemana = new Date(Date.UTC(ano, m - 1, 1)).getUTCDay()
  const diasNoMes = new Date(Date.UTC(ano, m, 0)).getUTCDate()
  const livres = new Set(horarios.filter((h) => h.dia.startsWith(mes)).map((h) => h.dia))
  const doDia = dia ? horarios.filter((h) => h.dia === dia) : []
  const i = mesesComHorario.indexOf(mes)
  const varios = new Set(doDia.map((x) => x.representante.codigo)).size > 1
  const hora = (h: Horario) => {
    const on = escolhido?.inicio === h.inicio
    return <button key={h.inicio} type="button" role="radio" aria-checked={on} className={`cv-hora${on ? ' cv-hora--on' : ''}`} onClick={() => onEscolher(h)}>{h.hora}{varios && <small>{h.representante.nome.split(' ').map((p, k) => (k ? `${p[0]}.` : p)).join(' ')}</small>}</button>
  }
  return (
    <>
      <div className="cv-mes">
        <b>{`${nomeMes} ${ano}`}</b>
        <span>
          <button type="button" className="cv-seta" aria-label={t.antes} disabled={i <= 0} onClick={() => { setMes(mesesComHorario[i - 1]); setDia(null) }}>‹</button>
          <button type="button" className="cv-seta" aria-label={t.depois} disabled={i < 0 || i >= mesesComHorario.length - 1} onClick={() => { setMes(mesesComHorario[i + 1]); setDia(null) }}>›</button>
        </span>
      </div>
      <div className="cv-cal" role="grid" aria-label={en ? `${nomeMes} ${ano}` : `${nomeMes} de ${ano}`}>
        {SEMANA[en ? 'en' : 'pt'].map((d, k) => <span key={`s${k}`} className="cv-cal-sem" aria-hidden="true">{d}</span>)}
        {Array.from({ length: primeiroDiaSemana }, (_, k) => <span key={`v${k}`} />)}
        {Array.from({ length: diasNoMes }, (_, k) => {
          const d = `${mes}-${String(k + 1).padStart(2, '0')}`
          const rot = en ? `${meses[m - 1]} ${k + 1}` : `${k + 1} de ${meses[m - 1]}`
          return livres.has(d)
            ? <button key={d} type="button" className={`cv-dia${dia === d ? ' cv-dia--on' : ''}`} aria-label={rot} aria-pressed={dia === d} onClick={() => { setDia(d); if (escolhido?.dia !== d) onEscolher(null) }}>{k + 1}</button>
            : <span key={d} className="cv-dia cv-dia--off">{k + 1}</span>
        })}
      </div>
      {dia && (
        <div className="cv-horas" role="radiogroup" aria-label={t.livres}>
          {doDia.some((h) => horaNum(h) < 12) && <><span className="cv-turno">{t.manha}</span><div className="cv-grade">{doDia.filter((h) => horaNum(h) < 12).map(hora)}</div></>}
          {doDia.some((h) => horaNum(h) >= 12) && <><span className="cv-turno">{t.tarde}</span><div className="cv-grade">{doDia.filter((h) => horaNum(h) >= 12).map(hora)}</div></>}
        </div>
      )}
      {!dia && <p className="cv-dica">{t.dica}</p>}
      <button type="button" className="cv-link" onClick={() => { onModo('sugestoes'); onEscolher(sug[0]?.h ?? null) }}>{t.voltar}</button>
    </>
  )
}
