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
  /** Luiz, 18/12/2026 19h15 (opção A): a nuvem está com a obra agora; deixa ela seguir e abre o painel (sem pedir de volta). */
  onDeixarNaNuvem?: (obra: ObraParada) => void
  agora?: () => Date
  /** Com a obra na nuvem, de quanto em quanto tempo tenta de novo sozinha (padrão 30 s). */
  esperaNuvemMs?: number
}

/** Luiz (18/12/2026 06h54): cada obra numa linha limpa (nome, porcentagem, onde está e uma barrinha). */
function LinhaObra({ o }: { o: ObraParada }) {
  const pct = Math.round(o.nuvem ? o.nuvem.pct : o.pct)
  const onde = o.nuvem
    ? (o.nuvem.etapa ? `Na nuvem: chegou ao M${o.nuvem.etapa.n} · ${textoDaObra(o.nuvem.etapa.nome, 60)}` : 'Na nuvem: o trabalho seguiu')
    : (o.etapa ? `Parou no M${o.etapa.n} · ${textoDaObra(o.etapa.nome, 60)}` : 'Parada neste computador')
  return (
    <li className="at-rt__obra">
      <span className="at-rt__obra-cab"><b title={o.nome}>{textoDaObra(o.nome, 80)}</b><span className="at-rt__pct">{`${pct}%`}</span></span>
      <span className="at-rt__onde"><Icone nome={o.nuvem ? 'nuvem' : 'pausa'} tamanho={14} />{onde}</span>
      <span className="at-rt__mini" role="progressbar" aria-label={`Andamento de ${textoDaObra(o.nome, 80)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${Math.max(2, pct)}%` }} /></span>
    </li>
  )
}

/** Quanto um passo da nuvem costuma levar para devolver a obra (só para a barra andar; nunca chega a 100 sem a obra voltar). */
const PASSO_NUVEM_MS = 10 * 60_000 // o mesmo limite da nuvem (nuvem-maquina.cjs: devolve no máximo 10 minutos depois do pedido)
const hm = (ms: number) => { const d = new Date(ms); return `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}` }

/**
 * F12: ao ligar o computador o Atlas abre aqui. UM botão claro ("Continuar obra"): um clique religa a linha de produção e leva ao
 * painel rodando (no máximo 2 cliques, exigência do milestone). "Agora não" só leva a Minhas obras; nada é perdido.
 */
export function Retomar({ obra, outras = [], nome, retomar, onContinuou, onAgoraNao, onDeixarNaNuvem, agora = () => new Date(), esperaNuvemMs = 30_000 }: Props) {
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
  const emNuvem = !varias && obra.naNuvemAgora === true && !!onDeixarNaNuvem

  // Luiz, 18/12/2026: cada obra religa por conta própria. Uma que não volta agora (nuvem ou trazer do GitHub) não segura as outras;
  // quem pôde, continua (as que esperam ficam marcadas e o vigia religa sozinho quando der).
  const [trazendo, setTrazendo] = useState(false)
  const continuar = async () => {
    if (ligando) return
    setLigando(true)
    setFalhou('')
    const foram: ObraParada[] = []
    let espera: string | null = null
    let erro: unknown = null
    for (const o of [obra, ...outras]) {
      try { await retomar.continuar(o); foram.push(o) } catch (e) {
        const c = e instanceof Error ? e.message : ''
        if (c === 'obra-na-nuvem' || c === 'main-atrasada') espera = espera === 'main-atrasada' ? espera : c
        else erro = erro ?? e
      }
    }
    if (foram.length) { onContinuou(foram[0]); return }
    setLigando(false)
    if (espera) {
      const agoraAgora = Date.now()
      setTrazendo(espera === 'main-atrasada')
      setNuvemDesde((d) => d ?? agoraAgora)
      setAgoraMs(agoraAgora)
      setTentativas((n) => n + 1)
      return
    }
    setNuvemDesde(null)
    setFalhou(textoDaTrava(erro, 'Não consegui religar a obra.'))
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
          {!varias && emNuvem
            ? <h1>{`A ${textoDaObra(obra.nome, 80)} está andando agora na nuvem do seu GitHub.`}</h1>
            : !varias && obra.nuvem
            ? <h1>{`A ${textoDaObra(obra.nome, 80)} seguiu na nuvem do seu GitHub enquanto o computador estava desligado.`}</h1>
            : varias
              ? <h1>{`Suas ${outras.length + 1} obras pararam neste computador ${quando ?? ''}`.trimEnd()}{[obra, ...outras].some((o) => o.nuvem) ? '. Na nuvem do GitHub, o trabalho seguiu.' : ', quando o computador foi desligado.'}</h1>
              : <h1>{quando ? `Sua obra parou ${quando}, quando o computador foi desligado.` : 'Sua obra ficou parada quando o computador foi desligado.'}</h1>}
          <div className="at-rt__info">
            <ul className="at-rt__lista" aria-label="As obras">{[obra, ...outras].map((o) => <LinhaObra key={o.pasta} o={o} />)}</ul>
            <span className="at-rt__ok"><Icone nome="check" tamanho={14} /> {varias ? 'Nada se perdeu. Cada uma continua exatamente dali.' : 'Nada se perdeu. Ela continua exatamente dali.'}</span>
          </div>
          {emNuvem && nuvemDesde === null && <p className="at-rt__nota">O computador ficou parado, então a nuvem pegou a obra e ela segue sozinha. Você não precisa esperar nada.</p>}
          {emNuvem && nuvemDesde === null && (
            <Botao className="at-rt__btn" onClick={() => onDeixarNaNuvem!(obra)}><Icone nome="nuvem" tamanho={18} />Deixar na nuvem</Botao>
          )}
          <Botao className="at-rt__btn" variante={emNuvem && nuvemDesde === null ? 'secundario' : 'principal'} onClick={() => { void continuar() }} disabled={ligando}>
            <Icone nome="play" tamanho={18} />
            {ligando ? (varias ? 'Religando as obras…' : 'Religando a obra…') : emNuvem && nuvemDesde === null ? 'Trazer para o computador (até 10 minutos)' : (varias ? 'Continuar todas' : 'Continuar obra')}
          </Botao>
          {nuvemDesde !== null && !falhou && (
            <div className="at-rt__nuvem" role="status">
              {trazendo
                ? <p>A nuvem do seu GitHub já fez parte da obra, mas o Atlas não conseguiu trazer isso para este computador. Feche programas que estejam com a pasta da obra aberta (editor de código, Explorador de Arquivos ou terminal). O Atlas tenta de novo sozinho; se não andar em 10 minutos, abra a obra e toque em Chamar o Claude.</p>
                : <p>{`A nuvem do seu GitHub está terminando um passo desta obra. Só um lugar trabalha por vez: ela guarda o que fez e devolve, no máximo até as ${hm(nuvemDesde + PASSO_NUVEM_MS)}. Depois a obra continua aqui sozinha. Pode deixar o Atlas aberto.`}</p>}
              {!trazendo && <div className="at-rt__barra" role="progressbar" aria-label="Esperando a nuvem terminar o passo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctNuvem}><i style={{ width: `${pctNuvem}%` }} /></div>}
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
