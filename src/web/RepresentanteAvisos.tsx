// Luiz, 13/12/2026 (14h22): o sininho de avisos do representante (ideia 2 das referências de CRM).
// Mostra quantos avisos novos há; a lista abre numa gaveta à direita; tocar num aviso leva à tela dele e marca como lido.
import { useEffect, useState } from 'react'
import { Icone, type NomeIcone } from '../ui'
import type { PainelDoRepresentante, RepresentanteApi } from './representante-api'
import { avisosDoRepresentante, lerLidos, marcarLidos, type AbaDoAviso, type Aviso, type TipoAviso } from './representante-avisos'

const ICONE: Record<TipoAviso, NomeIcone> = { logo: 'relogio', atrasado: 'alerta', conversa: 'calendario', retorno: 'relogio', novo: 'estrela', parado: 'alerta' }

export function SinoDeAvisos({ api, p, onIr }: { api: RepresentanteApi; p: PainelDoRepresentante | null; onIr: (aba: AbaDoAviso) => void }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const [lidos, setLidos] = useState<Set<string>>(lerLidos)
  const [aberto, setAberto] = useState(false)
  const [versao, setVersao] = useState(0)
  useEffect(() => {
    let vivo = true
    void Promise.all([api.crm(), api.agenda()]).then(([crm, ag]) => {
      if (vivo) setAvisos(avisosDoRepresentante({ proximas: ag.ok ? ag.proximas : [], contatos: crm.ok ? crm.contatos : [], negocios: crm.ok ? crm.negocios : [], clientes: p?.clientes ?? [] }))
    })
    return () => { vivo = false }
  }, [api, p, versao])
  useEffect(() => {
    if (!aberto) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aberto])
  const novos = avisos.filter((a) => !lidos.has(a.id)).length
  const ler = (ids: string[]) => { marcarLidos(ids); setLidos(lerLidos()) }
  const abrir = () => { setAberto(true); setVersao((v) => v + 1) }
  const rotulo = novos === 0 ? 'Avisos (nenhum novo)' : `Avisos (${novos} ${novos === 1 ? 'novo' : 'novos'})`
  return (
    <>
      <button type="button" className="rp-sino" aria-label={rotulo} title={rotulo} onClick={abrir}>
        <Icone nome="sino" tamanho={20} />{novos > 0 && <b aria-hidden="true">{novos > 9 ? '9+' : novos}</b>}
      </button>
      {aberto && (
        <div className="ag-gaveta-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) setAberto(false) }}>
          <aside className="ag-gaveta" role="dialog" aria-modal="true" aria-label="Avisos">
            <div className="ag-gaveta-topo"><h2>Avisos</h2><button type="button" className="ad-gaveta-x" aria-label="Fechar" onClick={() => setAberto(false)}><Icone nome="x" tamanho={18} /></button></div>
            <p className="ad-mute2">O que aconteceu e o que vem por aí na sua carteira. Toque num aviso para ir até ele.</p>
            {novos > 0 && <button type="button" className="ad-link rp-av-todos" onClick={() => ler(avisos.map((a) => a.id))}>Marcar tudo como lido</button>}
            {avisos.length === 0 && <p className="ad-mute">Nenhum aviso agora. Tudo em dia.</p>}
            <ul className="rp-av-lista">
              {avisos.map((a) => (
                <li key={a.id}>
                  <button type="button" className={`rp-av rp-av--${a.tipo}${lidos.has(a.id) ? '' : ' rp-av--novo'}`} onClick={() => { ler([a.id]); setAberto(false); onIr(a.aba) }}>
                    <span className="rp-av-ic" aria-hidden="true"><Icone nome={ICONE[a.tipo]} tamanho={16} /></span>
                    <span>{a.texto}</span>
                    {!lidos.has(a.id) && <i className="rp-av-ponto" aria-label="novo" />}
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}
    </>
  )
}
