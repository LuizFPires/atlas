import { useCallback, useEffect, useState } from 'react'
import type { AchadoSaude, AdminApi, PainelFunil, PainelSaude, TipoAchado } from './admin-api'

/*
 * Saúde das obras e onde o cliente trava (Luiz, 18/12/2026; canvas AdminSaude e AdminFunil aprovados; "SIM" 19/12 05h54).
 * Saúde: o vigia confere as obras e lista o que travou em silêncio, antes de o cliente reclamar.
 * Onde travam: de cada 100 obras que começam, quantas chegam a cada etapa, o tempo médio de cada uma e onde mais param.
 */

const FILTROS: { id: string; nome: string; tipos: TipoAchado[] | null }[] = [
  { id: 'tudo', nome: 'Tudo', tipos: null },
  { id: 'nuvem', nome: 'Nuvem', tipos: ['nuvem-nao-ligou', 'nuvem-falhou'] },
  { id: 'contas', nome: 'Contas', tipos: ['conta-caida'] },
  { id: 'paradas', nome: 'Paradas', tipos: ['esperando-dono', 'sem-sinal'] },
  { id: 'versao', nome: 'Versão antiga', tipos: ['versao-antiga'] },
  { id: 'cota', nome: 'Cota', tipos: ['cota'] },
]

/** "há 5 h", "há 2 dias", "hoje" — em palavras curtas. */
export function haQuanto(iso: string, agora: Date = new Date()): string {
  const ms = Math.max(0, agora.getTime() - Date.parse(iso))
  const min = Math.round(ms / 60_000)
  if (min < 60) return `há ${Math.max(1, min)} min`
  const h = Math.round(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'há 1 dia' : `há ${d} dias`
}

/** Tempo médio de uma etapa: "6 min", "2 h", "2 dias". */
export function duracao(ms: number | null): string {
  if (ms === null) return '—'
  const min = Math.round(ms / 60_000)
  if (min < 60) return `${Math.max(1, min)} min`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? '1 dia' : `${d} dias`
}

function useCargaSimples<T>(buscar: () => Promise<{ ok: true; v: T } | { ok: false; mensagem: string }>) {
  const [dado, setDado] = useState<T | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    let vivo = true
    buscar().then((r) => { if (!vivo) return; if (r.ok) { setDado(r.v); setErro('') } else setErro(r.mensagem) }, () => { if (vivo) setErro('Não consegui falar com o servidor agora.') })
    return () => { vivo = false }
  }, [buscar])
  return { dado, erro }
}

export function SaudeDasObras({ api }: { api: AdminApi }) {
  const buscar = useCallback(async () => { const r = await api.saude(); return r.ok ? ({ ok: true, v: r.saude } as const) : r }, [api])
  const { dado, erro } = useCargaSimples<PainelSaude>(buscar)
  const [filtro, setFiltro] = useState('tudo')
  const f = FILTROS.find((x) => x.id === filtro) ?? FILTROS[0]
  const lista: AchadoSaude[] = dado ? dado.obras.filter((o) => !f.tipos || f.tipos.includes(o.tipo)) : []
  return (
    <>
      <div className="ad-titulo"><h1>Saúde das obras</h1><span className="ad-mute">O vigia confere todas as obras e mostra o que travou em silêncio, antes de o cliente reclamar.</span></div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {!dado && !erro && <p role="status" className="ad-mute">Carregando a saúde das obras…</p>}
      {dado && (
        <>
          <div className="ad-kpis" role="group" aria-label="Resumo da saúde das obras">
            <div className={`ad-kpi ${dado.resumo.atencao ? 'ad-kpi--aviso' : ''}`}><span className="ad-kpi-nome">Precisam de atenção</span><span className="ad-kpi-v">{dado.resumo.atencao}</span></div>
            <div className="ad-kpi"><span className="ad-kpi-nome">Vigiar</span><span className="ad-kpi-v">{dado.resumo.vigiar}</span></div>
            <div className="ad-kpi"><span className="ad-kpi-nome">Saudáveis</span><span className="ad-kpi-v">{dado.resumo.saudaveis}</span></div>
            <div className="ad-kpi"><span className="ad-kpi-nome">Obras ativas</span><span className="ad-kpi-v">{dado.resumo.ativas}</span></div>
          </div>
          <div className="ad-subabas" role="group" aria-label="Filtrar por assunto">
            {FILTROS.map((x) => <button key={x.id} type="button" aria-pressed={filtro === x.id} className={filtro === x.id ? 'ad-subaba ad-subaba--on' : 'ad-subaba'} onClick={() => setFiltro(x.id)}>{x.nome}</button>)}
          </div>
          <section className="ad-card">
            {lista.length === 0 && <p className="ad-mute">Nada aqui. Tudo andando.</p>}
            <table className="ad-tab" aria-label="Obras com alerta">
              <thead><tr><th>Obra</th><th>O que o vigia achou</th><th>Desde</th><th>Detalhe</th></tr></thead>
              <tbody>
                {lista.map((o) => (
                  <tr key={`${o.licenca_id}/${o.obra_id}/${o.tipo}`}>
                    <td><span className={`ad-st ${o.gravidade === 'atencao' ? 'ad-st--erro' : 'ad-st--aviso'}`} aria-label={o.gravidade === 'atencao' ? 'Atenção' : 'Vigiar'} /> <b>{o.cliente}</b> · {o.obra_nome}</td>
                    <td>{o.texto}</td>
                    <td className="ad-mute2">{haQuanto(o.desde)}</td>
                    <td className="ad-mute2">{o.detalhe}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  )
}

export function OndeTravam({ api }: { api: AdminApi }) {
  const [dias, setDias] = useState<7 | 30 | 90>(30)
  const buscar = useCallback(async () => { const r = await api.funil(dias); return r.ok ? ({ ok: true, v: r.funil } as const) : r }, [api, dias])
  const { dado, erro } = useCargaSimples<PainelFunil>(buscar)
  const nomeDe = (id: string | undefined) => dado?.etapas.find((e) => e.id === id)?.nome ?? ''
  return (
    <>
      <div className="ad-titulo"><h1>Onde o cliente trava</h1><span className="ad-mute">Quantas obras chegam a cada etapa, quanto tempo levam e onde as pessoas param.</span></div>
      <div className="ad-subabas" role="group" aria-label="Período">
        {([7, 30, 90] as const).map((d) => <button key={d} type="button" aria-pressed={dias === d} className={dias === d ? 'ad-subaba ad-subaba--on' : 'ad-subaba'} onClick={() => setDias(d)}>{`${d} dias`}</button>)}
      </div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {!dado && !erro && <p role="status" className="ad-mute">Carregando as etapas…</p>}
      {dado && (
        <>
          <p className="ad-mute">{`De cada 100 obras que começam · ${dado.total} obras nos últimos ${dado.dias} dias`}</p>
          <section className="ad-card">
            <table className="ad-tab" aria-label="Etapas da obra">
              <thead><tr><th>Etapa</th><th>Chegaram</th><th>%</th><th>Tempo médio</th></tr></thead>
              <tbody>
                {dado.etapas.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <b>{e.nome}</b>
                      {dado.mais_param?.id === e.id && <><br /><span className="ad-st ad-st--erro">{`Maior perda: ${dado.mais_param.de_cada_100} de cada 100 param aqui`}</span></>}
                      <div className="ad-barra" aria-hidden="true"><span style={{ width: `${e.pct}%` }} /></div>
                    </td>
                    <td>{e.chegaram}</td>
                    <td>{`${e.pct}%`}</td>
                    <td>{duracao(e.tempo_medio_ms)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <div className="ad-kpis">
            <section className="ad-kpi" aria-label="Onde mais param"><span className="ad-kpi-nome">Onde mais param</span><span className="ad-kpi-v">{dado.mais_param ? nomeDe(dado.mais_param.id) : '—'}</span><span className="ad-mute2">{dado.mais_param ? `${dado.mais_param.de_cada_100} de cada 100` : 'Ninguém parou no período'}</span></section>
            <section className="ad-kpi" aria-label="Onde mais demoram"><span className="ad-kpi-nome">Onde mais demoram</span><span className="ad-kpi-v">{dado.mais_demora ? nomeDe(dado.mais_demora.id) : '—'}</span><span className="ad-mute2">{dado.mais_demora ? `${duracao(dado.mais_demora.ms)} em média` : ''}</span></section>
            <section className="ad-kpi" aria-label="Desistências"><span className="ad-kpi-nome">Desistências</span><span className="ad-kpi-v">{dado.desistencias}</span><span className="ad-mute2">{`${dado.desistencias} ${dado.desistencias === 1 ? 'obra' : 'obras'} sem voltar há 7 dias`}</span></section>
          </div>
        </>
      )}
    </>
  )
}
