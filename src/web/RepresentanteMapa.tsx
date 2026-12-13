// Mapa do representante (Luiz, 13/12/2026): onde estão os clientes e os leads dele, por estado e por cidade, com o ranking
// das cidades ao lado. O mesmo mapa do painel do administrador; só com a carteira de quem está logado.
import { useMemo, useState } from 'react'
import type { CidadeCliente, LinhaUf } from './admin-api'
import { LegendaMapa, MapaBrasil } from './AdminMapa'
import { ESTADOS } from './mapa-brasil'
import type { PainelDoRepresentante, RepresentanteApi } from './representante-api'
import { useCrm } from './RepresentanteCrm'

type Quem = 'clientes' | 'leads' | 'todos'

export function MapaRepresentante({ api, p }: { api: RepresentanteApi; p: PainelDoRepresentante | null }) {
  const { crm } = useCrm(api)
  const [quem, setQuem] = useState<Quem>('clientes')
  const [ativo, setAtivo] = useState<string | null>(null)
  const [uf, setUf] = useState<string | null>(null)
  const pontos = useMemo(() => {
    const cs = quem === 'leads' ? [] : (p?.clientes ?? []).filter((c) => c.situacao !== 'cancelada').map((c) => ({ uf: c.uf, cidade: c.cidade }))
    const ls = quem === 'clientes' ? [] : (crm?.contatos ?? []).filter((c) => c.situacao !== 'convertido').map((c) => ({ uf: c.uf, cidade: c.cidade }))
    return [...cs, ...ls].filter((x): x is { uf: string; cidade: string | null } => !!x.uf)
  }, [p, crm, quem])
  const por_uf: LinhaUf[] = ESTADOS.map((e) => ({ uf: e.uf, regiao: e.regiao, clientes: pontos.filter((x) => x.uf === e.uf).length, compras: 0 }))
  const cidades = new Map<string, CidadeCliente>()
  for (const x of pontos) if (x.cidade) { const k = `${x.cidade}|${x.uf}`; const c = cidades.get(k) ?? { uf: x.uf, cidade: x.cidade, clientes: 0 }; c.clientes += 1; cidades.set(k, c) }
  const por_cidade = [...cidades.values()].sort((a, b) => b.clientes - a.clientes || a.cidade.localeCompare(b.cidade, 'pt-BR'))
  const maximo = Math.max(0, ...por_uf.map((l) => l.clientes))
  const ranking = por_cidade.filter((c) => !uf || c.uf === uf)
  const maiorCidade = Math.max(1, ...ranking.map((c) => c.clientes))
  const semLugar = (quem === 'leads' ? 0 : (p?.clientes ?? []).filter((c) => c.situacao !== 'cancelada' && !c.uf).length) + (quem === 'clientes' ? 0 : (crm?.contatos ?? []).filter((c) => c.situacao !== 'convertido' && !c.uf).length)
  const nome = quem === 'clientes' ? ['cliente', 'clientes'] : quem === 'leads' ? ['lead', 'leads'] : ['pessoa', 'pessoas']
  return (
    <div className="rm">
      <div className="ad-titulo rc-cab">
        <div><h1>Mapa</h1><span className="ad-mute">onde estão os seus clientes e leads</span></div>
        <div className="cr-jeito rm-quem" role="group" aria-label="Mostrar no mapa">
          {([['clientes', 'Clientes'], ['leads', 'Leads'], ['todos', 'Os dois']] as const).map(([id, n]) => <button key={id} type="button" aria-pressed={quem === id} onClick={() => { setQuem(id); setUf(null) }}>{n}</button>)}
        </div>
      </div>
      <div className="rc-duas">
        <section className="ad-card" aria-label="Mapa do Brasil">
          <MapaBrasil por_uf={por_uf} por_cidade={por_cidade} maximo={maximo} ativo={ativo} onAtivo={setAtivo} onEscolher={(u) => setUf(uf === u ? null : u)} />
          <LegendaMapa maximo={maximo} />
        </section>
        <section className="ad-card" aria-label="Por cidade">
          <div className="rc-cab"><b>{uf ? `Cidades em ${ESTADOS.find((e) => e.uf === uf)?.nome ?? uf}` : 'Por cidade'}</b>{uf && <button type="button" className="ad-link" onClick={() => setUf(null)}>Ver todas</button>}</div>
          {ranking.length === 0 && <p className="ad-mute">{`Nenhum ${nome[0]} com cidade ${uf ? 'neste estado' : 'ainda'}. A cidade vem do cadastro de cada um.`}</p>}
          <ul className="rm-ranking">
            {ranking.slice(0, 15).map((c) => (
              <li key={`${c.cidade}-${c.uf}`}><span>{`${c.cidade}/${c.uf}`}</span><span className="rm-trilho" aria-hidden="true"><i style={{ width: `${(c.clientes / maiorCidade) * 100}%` }} /></span><span className="ad-num">{`${c.clientes} ${c.clientes === 1 ? nome[0] : nome[1]}`}</span></li>
            ))}
          </ul>
          {semLugar > 0 && <p className="ad-mute2">{`${semLugar} ${semLugar === 1 ? nome[0] : nome[1]} sem cidade no cadastro ${semLugar === 1 ? 'não aparece' : 'não aparecem'} no mapa.`}</p>}
          <p className="ad-mute2">Toque num estado para ver as cidades dele. Cidades vizinhas das suas, ainda sem cliente, são boas para prospectar.</p>
        </section>
      </div>
    </div>
  )
}
