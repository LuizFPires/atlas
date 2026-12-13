// Perfis no app (13/12/2026): as casas do representante e do administrador dentro do app. São os mesmos painéis do site
// (ainda só em português: o do representante em inglês é o Milestone 157; o do administrador é interno). Carregados à parte.
import { useEffect, useMemo, useState } from 'react'
import type { PontePerfis } from '../celular/perfis'
import { Icone } from '../ui/Icone'
import { PainelDoAdmin } from './Admin'
import type { LinhaRepresentante } from './admin-api'
import type { PontesDoApp } from './perfis-pontes'
import { PainelRepresentante } from './Representante'
import type { SituacaoRep } from './representante-api'

/** A casa do representante no app. Com `consulta`, primeiro o administrador escolhe qual representante quer ver. */
export function PerfilRepresentante({ ponte: p, consulta, topo, onSair }: { ponte: PontePerfis; consulta: boolean; topo: React.ReactNode; onSair: () => void }) {
  const ponte = p as PontesDoApp
  const [como, setComo] = useState<LinhaRepresentante | null>(null)
  const [lista, setLista] = useState<LinhaRepresentante[] | null>(null)
  const [eu, setEu] = useState<{ nome: string; situacao: SituacaoRep } | null>(null)
  const [erro, setErro] = useState('')
  const api = useMemo(() => (consulta ? (como ? ponte.representante(como.id) : null) : ponte.representante()), [ponte, consulta, como])
  useEffect(() => {
    if (!consulta) return
    let vivo = true
    ponte.admin().representantes().then((r) => { if (!vivo) return; if (r.ok) setLista(r.representantes); else setErro(r.mensagem) })
    return () => { vivo = false }
  }, [ponte, consulta])
  useEffect(() => {
    if (!api) return
    let vivo = true
    api.eu().then((r) => { if (!vivo) return; if (r.ok) { setEu({ nome: r.nome, situacao: r.situacao }); setErro('') } else setErro(r.mensagem) })
    return () => { vivo = false }
  }, [api])
  if (consulta && !como) {
    return (
      <main className="cel">
        <header className="cel-topo">{topo}</header>
        <div className="cel-corpo">
          <h1 className="cel-titulo">Ver como qual representante?</h1>
          <p className="cel-sub">Você vê o painel dele do jeito que ele vê, só para consulta.</p>
          {erro && <p role="alert" className="cel-erro">{erro}</p>}
          {!lista && !erro && <p role="status" className="cel-sub">Carregando os representantes…</p>}
          {lista?.length === 0 && <p className="cel-sub">Ainda não há representantes.</p>}
          {lista?.map((r) => (
            <button key={r.id} type="button" className="cel-cartao cel-item" onClick={() => { setEu(null); setComo(r) }}>
              <span className="pf-bola pf-cor--rep"><Icone nome="pessoas" /></span>
              <span className="cel-item__txt"><span className="cel-forte">{r.nome}</span><span className="cel-sub">{[r.cidade, r.uf].filter(Boolean).join(' · ') || r.email}</span></span>
              <Icone nome="chevron" />
            </button>
          ))}
        </div>
      </main>
    )
  }
  if (!api || !eu) return <main className="cel"><header className="cel-topo">{topo}</header><div className="cel-corpo">{erro ? <p role="alert" className="cel-erro">{erro}</p> : <p role="status" className="cel-sub">Abrindo o painel…</p>}</div></main>
  const topoComTroca = consulta ? <div className="pf-topo">{topo}<button type="button" className="pf-outro" onClick={() => { setComo(null); setEu(null) }}>Ver outro</button></div> : <div className="pf-topo">{topo}</div>
  return <PainelRepresentante key={como?.id ?? 'eu'} api={api} nome={eu.nome} situacao={eu.situacao} consulta={consulta} onSair={onSair} noApp={{ topo: topoComTroca }} />
}

export function PerfilAdmin({ ponte: p, topo, onSair }: { ponte: PontePerfis; topo: React.ReactNode; onSair: () => void }) {
  const ponte = p as PontesDoApp
  const api = useMemo(() => ponte.admin(), [ponte])
  const [email, setEmail] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    let vivo = true
    api.eu().then((r) => { if (!vivo) return; if (r.ok) setEmail(r.email); else setErro(r.mensagem) })
    return () => { vivo = false }
  }, [api])
  if (!email) return <main className="cel"><header className="cel-topo">{topo}</header><div className="cel-corpo">{erro ? <p role="alert" className="cel-erro">{erro}</p> : <p role="status" className="cel-sub">Abrindo o painel…</p>}</div></main>
  return <PainelDoAdmin api={api} email={email} onSair={onSair} noApp={{ topo: <div className="pf-topo">{topo}</div> }} />
}
