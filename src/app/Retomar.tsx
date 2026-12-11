import { useEffect, useRef, useState } from 'react'
import { textoDaTrava } from './explicar-trava'
import { Botao, Icone } from '../ui'
import canteiroImagem from '../assets/canteiro-3d.jpg'
import { Monograma, NomeAtlas } from '../marca/Marca'
import { textoDaObra } from './ponte-cota'
import { quandoParou, saudacao, type ObraParada, type PonteRetomar } from './ponte-retomar'
import './retomar.css'

interface Props {
  obra: ObraParada
  /** M37: as outras obras que também pararam (a de `obra` é a mais recente). Com elas, o botão vira "Continuar todas". */
  outras?: ObraParada[]
  /** Primeiro nome do cliente. */
  nome?: string
  retomar: PonteRetomar
  /** A linha de produção foi religada: vai para o painel rodando. */
  onContinuou: (obra: ObraParada) => void
  /** "Agora não": vai para Minhas obras. */
  onAgoraNao: () => void
  agora?: () => Date
  /** Com a obra na nuvem, de quanto em quanto tempo tenta de novo sozinha (padrão 30 s). */
  esperaNuvemMs?: number
}

/** Quanto um passo da nuvem costuma levar para devolver a obra (só para a barra andar; nunca chega a 100 sem a obra voltar). */
const PASSO_NUVEM_MS = 5 * 60_000

/**
 * F12: ao ligar o computador o Atlas abre aqui. UM botão claro ("Continuar obra"): um clique religa a linha de produção e leva ao
 * painel rodando (no máximo 2 cliques, exigência do milestone). "Agora não" só leva a Minhas obras; nada é perdido.
 */
export function Retomar({ obra, outras = [], nome, retomar, onContinuou, onAgoraNao, agora = () => new Date(), esperaNuvemMs = 30_000 }: Props) {
  const [ligando, setLigando] = useState(false)
  const [falhou, setFalhou] = useState('')
  // Luiz, 11/12/2026 05h25: obra com a nuvem não é erro. Guarda desde quando espera, mostra a barra e tenta de novo sozinha.
  const [nuvemDesde, setNuvemDesde] = useState<number | null>(null)
  const [agoraMs, setAgoraMs] = useState(0)
  const [tentativas, setTentativas] = useState(0)
  const continuarRef = useRef<() => Promise<void>>(async () => {})
  useEffect(() => {
    if (nuvemDesde === null) return
    const t = setInterval(() => setAgoraMs(Date.now()), 1000)
    return () => clearInterval(t)
  }, [nuvemDesde])
  useEffect(() => {
    if (nuvemDesde === null || tentativas === 0) return
    const t = setTimeout(() => { void continuarRef.current() }, esperaNuvemMs)
    return () => clearTimeout(t)
  }, [nuvemDesde, tentativas, esperaNuvemMs])
  const quando = quandoParou(obra.paradaEm, agora())
  const varias = outras.length > 0
  const etapa = obra.etapa ? `M${obra.etapa.n} ${textoDaObra(obra.etapa.nome, 60)}` : null

  const continuar = async () => {
    if (ligando) return
    setLigando(true)
    setFalhou('')
    try {
      for (const o of [obra, ...outras]) await retomar.continuar(o)
      onContinuou(obra)
    } catch (e) {
      setLigando(false)
      if (e instanceof Error && e.message === 'obra-na-nuvem') {
        const agoraAgora = Date.now()
        setNuvemDesde((d) => d ?? agoraAgora)
        setAgoraMs(agoraAgora)
        setTentativas((n) => n + 1)
        return
      }
      setNuvemDesde(null)
      setFalhou(textoDaTrava(e, 'Não consegui religar a obra.'))
    }
  }
  useEffect(() => { continuarRef.current = continuar })
  const pctNuvem = nuvemDesde === null ? 0 : Math.min(95, Math.max(3, Math.round(((agoraMs - nuvemDesde) / PASSO_NUVEM_MS) * 100)))

  return (
    <div className="at-rt">
      <div className="at-rt__marca"><Monograma largura={62} altura={34} /><NomeAtlas largura={150} altura={22} /></div>
      <div className="at-rt__card">
        <img className="at-rt__cena" src={canteiroImagem} alt="Canteiro 3D da obra, parado onde ficou" />
        <div className="at-rt__corpo">
          <span className="at-rt__rotulo">{saudacao(agora().getHours(), nome ?? '')}</span>
          {varias
            ? <h1>{`Suas ${outras.length + 1} obras pararam ${quando ?? ''}`.trimEnd()}, quando o computador foi desligado.</h1>
            : <h1>{quando ? `Sua obra parou ${quando}, quando o computador foi desligado.` : 'Sua obra ficou parada quando o computador foi desligado.'}</h1>}
          <div className="at-rt__info">
            {varias
              ? <ul className="at-rt__lista">{[obra, ...outras].map((o) => <li key={o.pasta}><b>{textoDaObra(o.nome, 80)}</b><span>{Math.round(o.pct)}%</span></li>)}</ul>
              : <span><b>{textoDaObra(obra.nome, 80)}</b> · {Math.round(obra.pct)}%{etapa ? ` · ${etapa}` : ''}</span>}
            <span className="at-rt__ok"><Icone nome="check" tamanho={14} /> {varias ? 'Nada se perdeu. Cada uma continua exatamente dali.' : 'Nada se perdeu. Ela continua exatamente dali.'}</span>
          </div>
          <Botao className="at-rt__btn" onClick={() => { void continuar() }} disabled={ligando}>
            <Icone nome="play" tamanho={18} />
            {ligando ? (varias ? 'Religando as obras…' : 'Religando a obra…') : (varias ? 'Continuar todas' : 'Continuar obra')}
          </Botao>
          {nuvemDesde !== null && !falhou && (
            <div className="at-rt__nuvem" role="status">
              <p>A nuvem do seu GitHub está terminando um passo desta obra. Só um lugar trabalha por vez. Assim que ela terminar, a obra continua aqui sozinha. Pode deixar o Atlas aberto.</p>
              <div className="at-rt__barra" role="progressbar" aria-label="Esperando a nuvem terminar o passo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctNuvem}><i style={{ width: `${pctNuvem}%` }} /></div>
            </div>
          )}
          {falhou && <p className="at-rt__nota" role="status">{falhou}</p>}
          <button type="button" className="at-rt__link" onClick={onAgoraNao}>Agora não</button>
        </div>
      </div>
      <span className="at-rt__rodape">Enquanto o Atlas estiver fechado, a obra espera. Ela continua quando você abre o Atlas pelo ícone e toca em Continuar.</span>
    </div>
  )
}
