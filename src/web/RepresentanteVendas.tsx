// Luiz (12/12/2026, 21h50, proposta aprovada): quem chegou pelo link vê quem está atendendo; na compra, "Indicado por"
// com "Não foi ele"; quem chegou sem o link pode digitar o código (opcional), que só vale depois de conferido no servidor.
import { useEffect, useState } from 'react'
import { CampoFalado, Icone } from '../ui'
import { buscarRepresentante, type RepPublico } from './representante-publico'
import { codigoDoRepresentante, esquecerRepresentante, guardarCodigoDigitado } from './representante-link'

type Buscar = (codigo: string) => Promise<RepPublico | null>

function useRepresentanteGuardado(buscar: Buscar) {
  const [codigo, setCodigo] = useState<string | null>(() => codigoDoRepresentante())
  const [resposta, setResposta] = useState<{ c: string; r: RepPublico | null } | null>(null)
  useEffect(() => {
    if (!codigo) return
    let vivo = true
    buscar(codigo).then((r) => { if (vivo) setResposta({ c: codigo, r }) })
    return () => { vivo = false }
  }, [codigo, buscar])
  const rep = codigo && resposta?.c === codigo ? resposta.r : null
  return { rep, esquecer: () => { esquecerRepresentante(); setCodigo(null) } }
}

const local = (r: RepPublico, sep: string) => [r.cidade, r.uf].filter(Boolean).join(sep)

export function FaixaRepresentante({ en = false, buscar = buscarRepresentante }: { en?: boolean; buscar?: Buscar }) {
  const { rep } = useRepresentanteGuardado(buscar)
  if (!rep) return null
  return (
    <div className="v-rep-faixa" role="status">
      <span className="v-rep-bola" aria-hidden="true"><Icone nome="check" tamanho={16} /></span>
      <span>{en ? 'You’re being helped by ' : 'Você está sendo atendido por '}<b>{rep.nome}</b>{local(rep, ' · ') && <small>{local(rep, ' · ')}</small>}</span>
    </div>
  )
}

const limparCodigo = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20)

export function IndicacaoCompra({ en = false, buscar = buscarRepresentante, espera = 400 }: { en?: boolean; buscar?: Buscar; espera?: number }) {
  const { rep, esquecer } = useRepresentanteGuardado(buscar)
  const [abrir, setAbrir] = useState(false)
  const [digitado, setDigitado] = useState('')
  const [resposta, setResposta] = useState<{ c: string; r: RepPublico | 'nao' } | null>(null)
  useEffect(() => {
    if (digitado.length < 3) return
    let vivo = true
    const t = setTimeout(() => {
      buscar(digitado).then((r) => {
        if (!vivo) return
        setResposta({ c: digitado, r: r ?? 'nao' })
        if (r) guardarCodigoDigitado(digitado)
      })
    }, espera)
    return () => { vivo = false; clearTimeout(t) }
  }, [digitado, buscar, espera])

  const achado = digitado.length >= 3 && resposta?.c === digitado ? resposta.r : null
  if (rep) {
    return (
      <div className="v-rep-ind">
        <span>{en ? 'Referred by ' : 'Indicado por '}<b>{rep.nome}</b></span>
        <button type="button" className="p-link" onClick={esquecer}>{en ? 'Not them' : 'Não foi ele'}</button>
      </div>
    )
  }
  if (!abrir) {
    return <button type="button" className="p-link v-rep-abrir" onClick={() => setAbrir(true)}>{en ? 'Did someone refer you to Atlas? Enter the code' : 'Alguém te indicou o Atlas? Digite o código'}</button>
  }
  return (
    <div className="v-rep-campo">
      <CampoFalado rotulo={en ? 'Referral code (optional)' : 'Código de quem te indicou (opcional)'} valor={digitado} onChange={(v) => { esquecerRepresentante(); setDigitado(limparCodigo(v)) }} placeholder={en ? 'e.g. luiz10' : 'ex.: luiz10'} juntar={(a, f) => limparCodigo(`${a}${f}`)} en={en} />
      {achado && achado !== 'nao' && <p className="v-rep-ok"><Icone nome="check" tamanho={14} /> {`${achado.nome}${local(achado, ', ') ? ` · ${local(achado, ', ')}` : ''}`}</p>}
      {achado === 'nao' && <p className="v-rep-nao">{en ? 'We couldn’t find this code. Check with whoever referred you.' : 'Não achamos esse código. Confira com quem te indicou.'}</p>}
    </div>
  )
}
