// Luiz, 13/12/2026 (12h48): tocar num horário livre da grade abre esta gaveta, como no Google Agenda.
// Duas coisas: marcar uma reunião (alguém da carteira ou alguém novo) ou travar o horário com um motivo (almoço, treino…).
// O motivo é só dele: o site nunca mostra. Nome e WhatsApp são campos curtos de cadastro: sem microfone (regra do Luiz).
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Icone } from '../ui'
import type { RepresentanteApi } from './representante-api'
import { diaDaSemana, diaMes, horaBonita, horaParaHHMM, linkWhatsapp, type DiaAgenda, type ItemAgenda } from './representante-agenda'
import type { Contato } from './representante-crm'

const NOMES_DIA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const MOTIVOS = ['Almoço', 'Treino', 'Médico', 'Família', 'Compromisso']
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const primeiro = (n: string) => n.split(' ')[0]

type Quem = { tipo: 'contato'; c: Contato } | { tipo: 'novo'; nome: string }

export function GavetaHorario({ api, item, dia, fimDoDia, onFechar }: { api: RepresentanteApi; item: ItemAgenda; dia: DiaAgenda; fimDoDia: string; onFechar: (mudou: boolean, aviso?: string) => void }) {
  const [aba, setAba] = useState<'reuniao' | 'travar'>('reuniao')
  const [mudou, setMudou] = useState(false)
  const fechar = () => onFechar(mudou)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar(mudou) }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar, mudou])
  const titulo = `${NOMES_DIA[diaDaSemana(dia.dia)]}, ${diaMes(dia.dia)} · ${item.hora}`
  return (
    <div className="ag-gaveta-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) fechar() }}>
      <aside className="ag-gaveta" role="dialog" aria-modal="true" aria-label="Este horário">
        <div className="ag-gaveta-topo"><h2>{titulo}</h2><button type="button" className="ad-gaveta-x" aria-label="Fechar" onClick={fechar}><Icone nome="x" tamanho={18} /></button></div>
        <div className="gh-abas" role="tablist" aria-label="O que fazer neste horário">
          <button type="button" role="tab" aria-selected={aba === 'reuniao'} className={aba === 'reuniao' ? 'on' : ''} onClick={() => setAba('reuniao')}><Icone nome="pessoas" tamanho={16} />Marcar reunião</button>
          <button type="button" role="tab" aria-selected={aba === 'travar'} className={aba === 'travar' ? 'on' : ''} onClick={() => setAba('travar')}><Icone nome="cadeado" tamanho={16} />Travar</button>
        </div>
        {aba === 'reuniao'
          ? <MarcarReuniao api={api} inicio={item.inicio} onMarcou={() => setMudou(true)} />
          : <TravarHorario api={api} item={item} dia={dia} fimDoDia={fimDoDia} onTravou={(aviso) => onFechar(true, aviso)} />}
      </aside>
    </div>
  )
}

function MarcarReuniao({ api, inicio, onMarcou }: { api: RepresentanteApi; inicio: string; onMarcou: () => void }) {
  const [contatos, setContatos] = useState<Contato[] | null>(null)
  const [busca, setBusca] = useState('')
  const [quem, setQuem] = useState<Quem | null>(null)
  const [zap, setZap] = useState('')
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const [feito, setFeito] = useState<{ nome: string; telefone: string; mensagem: string } | null>(null)
  useEffect(() => { void api.crm().then((r) => { if (r.ok) setContatos(r.contatos); else setContatos([]) }) }, [api])
  const achados = useMemo(() => {
    const b = semAcento(busca.trim())
    if (b.length < 2 || !contatos) return []
    return contatos.filter((c) => semAcento(`${c.nome} ${c.empresa ?? ''}`).includes(b)).slice(0, 5)
  }, [busca, contatos])
  const igual = achados.some((c) => semAcento(c.nome) === semAcento(busca.trim()))

  const marcar = async (e: FormEvent) => {
    e.preventDefault()
    if (!quem) return
    setIndo(true)
    setErro('')
    const r = await api.marcar(quem.tipo === 'contato' ? { inicio, contato_id: quem.c.id } : { inicio, nome: quem.nome, whatsapp: zap.trim() || undefined })
    setIndo(false)
    if (!r.ok) { setErro(r.mensagem); return }
    onMarcou()
    setFeito({ nome: r.conversa.nome, telefone: quem.tipo === 'contato' ? quem.c.telefone ?? '' : zap.trim(), mensagem: r.mensagem_whatsapp })
  }

  if (feito) {
    return (
      <div className="ag-coluna">
        <p role="status" className="ad-aviso-msg">{`Reunião marcada com ${primeiro(feito.nome)}. Ela já está na agenda e no seu funil, em “Conversa marcada”.`}</p>
        {feito.telefone
          ? <a className="ad-botao ad-botao--lime gh-zap" href={linkWhatsapp(feito.telefone, feito.mensagem)} target="_blank" rel="noreferrer"><Icone nome="whatsapp" tamanho={16} />{`Avisar ${primeiro(feito.nome)} no WhatsApp`}</a>
          : <p className="ad-mute2">{`Sem WhatsApp na ficha. Mande esta mensagem para ${primeiro(feito.nome)}: “${feito.mensagem}”`}</p>}
      </div>
    )
  }

  return (
    <form className="ag-coluna" onSubmit={marcar}>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {!quem && (
        <>
          <label className="ad-campo"><span>Com quem?</span><input type="search" value={busca} placeholder="Nome de alguém da sua carteira" autoComplete="off" onChange={(e) => setBusca(e.target.value)} /></label>
          {busca.trim().length >= 2 && (
            <div className="gh-lista">
              {achados.map((c) => (
                <button key={c.id} type="button" className="gh-pessoa" onClick={() => setQuem({ tipo: 'contato', c })}>
                  <b>{c.nome}</b>{c.empresa && <span className="ad-mute2">{c.empresa}</span>}
                </button>
              ))}
              {!igual && <button type="button" className="gh-pessoa gh-novo" onClick={() => setQuem({ tipo: 'novo', nome: busca.trim() })}><Icone nome="mais" tamanho={16} />{`Alguém novo: ${busca.trim()}`}</button>}
            </div>
          )}
          {busca.trim().length < 2 && <p className="ad-mute2">Escreva o nome. Se a pessoa ainda não está na sua carteira, ela entra agora.</p>}
        </>
      )}
      {quem && (
        <>
          <div className="gh-escolhido">
            <span><span className="ad-mute2">Com</span> <b>{quem.tipo === 'contato' ? quem.c.nome : quem.nome}</b>{quem.tipo === 'novo' && <span className="ad-mute2"> (novo na carteira)</span>}</span>
            <button type="button" className="ad-link" onClick={() => { setQuem(null); setZap('') }}>Trocar</button>
          </div>
          {quem.tipo === 'novo' && <label className="ad-campo"><span>WhatsApp (opcional)</span><input type="tel" inputMode="tel" value={zap} placeholder="(31) 99999-9999" onChange={(e) => setZap(e.target.value)} /></label>}
          <p className="ad-mute2">A reunião dura 1 hora, na sua sala de vídeo. Quem avisa a pessoa é você: depois de marcar, a mensagem do WhatsApp sai pronta.</p>
          <button type="submit" className="ad-botao ad-botao--lime" disabled={indo}>{indo ? 'Marcando…' : 'Marcar a reunião'}</button>
        </>
      )}
    </form>
  )
}

function TravarHorario({ api, item, dia, fimDoDia, onTravou }: { api: RepresentanteApi; item: ItemAgenda; dia: DiaAgenda; fimDoDia: string; onTravou: (aviso: string) => void }) {
  const das = horaParaHHMM(item.hora)
  const opcoes = useMemo(() => {
    const fora: string[] = []
    for (let m = minutos(das) + 60; m <= Math.max(minutos(fimDoDia), minutos(das) + 60); m += 60) fora.push(hhmm(m))
    return fora
  }, [das, fimDoDia])
  const [ate, setAte] = useState(opcoes[0])
  const [inteiro, setInteiro] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const travar = async (e: FormEvent) => {
    e.preventDefault()
    setIndo(true)
    setErro('')
    const pedido = inteiro ? { de: dia.dia, motivo: motivo.trim() || undefined } : { de: dia.dia, das, ate_hora: ate, motivo: motivo.trim() || undefined }
    let r = await api.travar(pedido)
    // Conversa marcada no meio do período: fica com ele (só trava o que está livre em volta).
    if (r.ok && r.precisa_decidir) r = await api.travar({ ...pedido, conflitos: 'manter' })
    setIndo(false)
    if (!r.ok) { setErro(r.mensagem); return }
    onTravou(inteiro ? 'Travado o dia inteiro. O site não oferece esse dia.' : 'Travado. Esse horário não aparece mais no site.')
  }
  return (
    <form className="ag-coluna" onSubmit={travar}>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      <div className="ag-dias" role="group" aria-label="Motivos comuns">
        {MOTIVOS.map((m) => <button key={m} type="button" className="ag-chip" aria-pressed={motivo === m} onClick={() => setMotivo(motivo === m ? '' : m)}>{m}</button>)}
      </div>
      <label className="ad-campo"><span>Motivo (só você vê)</span><input type="text" maxLength={60} value={motivo} placeholder="Ex.: buscar as crianças" onChange={(e) => setMotivo(e.target.value)} /></label>
      <label className="gh-inteiro"><input type="checkbox" checked={inteiro} onChange={(e) => setInteiro(e.target.checked)} /> O dia inteiro</label>
      {!inteiro && (
        <div className="ag-par">
          <label className="ad-campo"><span>Das</span><input type="text" value={horaBonita(das)} readOnly /></label>
          <label className="ad-campo"><span>Até</span><select value={ate} onChange={(e) => setAte(e.target.value)}>{opcoes.map((o) => <option key={o} value={o}>{horaBonita(o)}</option>)}</select></label>
        </div>
      )}
      <p className="ad-mute2">Horário travado não aparece no site para marcar conversa. Para liberar, toque nele na agenda.</p>
      <button type="submit" className="ad-botao ad-botao--lime" disabled={indo}>{indo ? 'Travando…' : 'Travar este horário'}</button>
    </form>
  )
}
