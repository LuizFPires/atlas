import { useEffect, useRef, useState } from 'react'
import { Botao, Icone } from '../ui'
import type { ContaLigavel, SituacaoContas } from './ponte-ligar-contas'
import type { ProgressoProto } from './ponte-prototipo'
import './contas-no-desenho.css'

/*
 * Contas enquanto o Atlas desenha (Luiz, 18/12/2026 17h20/17h28; canvas EsperaContas e EsperaContasGuia, aprovados às 17h32):
 * "Vamos ligando as contas enquanto o Atlas constrói as telas", sem perder o passo a passo de sempre. O convite aparece em
 * cima das telas sendo desenhadas; "Ligar agora" abre a mesma trilha das contas (o site no centro, o Atlas à direita) com uma
 * faixa no topo dizendo que as telas continuam. "Prefere depois?" mantém o caminho de antes (as contas depois de aprovar).
 */

const ORDEM: { conta: ContaLigavel; nome: string; papel: string }[] = [
  { conta: 'github', nome: 'GitHub', papel: 'onde fica o código' },
  { conta: 'supabase', nome: 'Supabase', papel: 'onde ficam os dados' },
  { conta: 'hosp', nome: 'Vercel', papel: 'onde o sistema fica no ar' },
] // a mesma ordem da trilha das contas (contas-passos.ts): o convite não pode prometer uma ordem e a trilha seguir outra
const DEPOIS: Record<ContaLigavel, string> = { github: '', supabase: 'Depois do GitHub', hosp: 'Depois do Supabase' }
const CHAVE_DEPOIS = 'atlas.contas.depois'

function lerDepois(pasta: string): boolean {
  try { const v = JSON.parse(localStorage.getItem(CHAVE_DEPOIS) || '[]'); return Array.isArray(v) && v.includes(pasta) } catch { return false }
}
function guardarDepois(pasta: string) {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_DEPOIS) || '[]')
    const lista = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
    localStorage.setItem(CHAVE_DEPOIS, JSON.stringify([...new Set([...lista, pasta])].slice(-50)))
  } catch { /* sem armazenamento: só não fica lembrado */ }
}

interface Props {
  pasta: string
  situacao: () => Promise<SituacaoContas>
  /** Abre a trilha das contas (a mesma de sempre) com a faixa "Suas telas continuam sendo desenhadas". */
  onLigar: () => void
  /** true quando as contas já não pedem atenção (todas ligadas, "Prefere depois?" ou não deu para conferir): as perguntas das regras entram. */
  aoResolver?: (resolvido: boolean) => void
}

export function ContasNoDesenho({ pasta, situacao, onLigar, aoResolver }: Props) {
  const [s, setS] = useState<SituacaoContas | null>(null)
  const [semConferir, setSemConferir] = useState(false)
  const [depois, setDepois] = useState(() => lerDepois(pasta))
  // A função pode mudar a cada render do pai: guarda a última numa ref e confere de novo a cada 10 s (contas ligadas em outro lugar).
  const fonte = useRef(situacao)
  useEffect(() => { fonte.current = situacao })
  useEffect(() => {
    let vivo = true
    const olhar = () => void fonte.current().then((x) => { if (vivo) { setS(x); setSemConferir(false) } }, () => { if (vivo) setSemConferir(true) })
    olhar()
    const t = setInterval(olhar, 10_000)
    return () => { vivo = false; clearInterval(t) }
  }, [pasta])
  const resolvido = depois || (s ? ORDEM.every((c) => s[c.conta]?.ligado) : semConferir)
  const avisar = useRef(aoResolver)
  useEffect(() => { avisar.current = aoResolver })
  useEffect(() => { avisar.current?.(resolvido) }, [resolvido])
  if (!s || depois) return null
  if (ORDEM.every((c) => s[c.conta]?.ligado)) {
    return (
      <div className="at-cnd at-cnd--pronto" role="status">
        <span className="at-cnd__bola" aria-hidden="true"><Icone nome="check" tamanho={16} /></span>
        <div><b>Contas ligadas.</b> <span>GitHub, Supabase e Vercel prontos.</span></div>
      </div>
    )
  }
  const proxima = ORDEM.find((c) => !s[c.conta]?.ligado)
  const titulo = 'Vamos ligando as contas enquanto o Atlas constrói as suas telas'
  return (
    <section className="at-cnd" aria-label={titulo}>
      <span className="at-cnd__rotulo">ENQUANTO O ATLAS DESENHA</span>
      <h3>{titulo}</h3>
      <p>São as contas onde o seu sistema vai morar. Ligando agora, quando você aprovar as telas a construção começa na hora, sem esperar. As telas continuam sendo desenhadas enquanto isso.</p>
      <ol className="at-cnd__lista">
        {ORDEM.map((c, i) => {
          const ligada = !!s[c.conta]?.ligado
          const vez = c === proxima
          return (
            <li key={c.conta} className={`at-cnd__conta ${ligada ? 'at-cnd__conta--ok' : vez ? 'at-cnd__conta--vez' : ''}`}>
              <span className="at-cnd__bola" aria-hidden="true">{ligada ? <Icone nome="check" tamanho={14} /> : i + 1}</span>
              <span className="at-cnd__nome">{`${i + 1}. ${c.nome} · ${c.papel}`}</span>
              <span className="at-cnd__estado">{ligada ? 'Ligada' : vez ? 'Falta entrar e autorizar' : DEPOIS[c.conta]}</span>
              {vez && <Botao onClick={onLigar}>Ligar agora</Botao>}
            </li>
          )
        })}
      </ol>
      <p className="at-cnd__depois">Prefere depois? <button type="button" className="at-cnd__link" onClick={() => { guardarDepois(pasta); setDepois(true) }}>Ligo depois de aprovar as telas</button>, como antes.</p>
    </section>
  )
}

interface PropsFaixa {
  pasta: string
  progresso?: (pasta: string) => Promise<ProgressoProto | null>
  onVoltar: () => void
}

/** A faixa no topo da trilha das contas, enquanto as telas são desenhadas em segundo plano. */
export function FaixaDesenho({ pasta, progresso, onVoltar }: PropsFaixa) {
  const [conta, setConta] = useState<{ prontas: number; total: number } | null>(null)
  const fonte = useRef(progresso)
  useEffect(() => { fonte.current = progresso })
  const tem = !!progresso
  useEffect(() => {
    if (!tem) return
    let vivo = true
    const olhar = () => void fonte.current?.(pasta).then((p) => {
      if (!vivo) return
      if (!p || !p.mapa.length) { setConta(null); return }
      const ids = new Set(p.mapa.map((m) => m.id))
      setConta({ prontas: p.telas.filter((t) => ids.has(t.id)).length, total: p.mapa.length })
    }, () => {})
    olhar()
    const t = setInterval(olhar, 3000)
    return () => { vivo = false; clearInterval(t) }
  }, [pasta, tem])
  return (
    <div className="at-cnd-faixa" role="status" aria-label="Suas telas continuam sendo desenhadas">
      <span className="at-prog__vivo" aria-hidden="true" />
      <b>Suas telas continuam sendo desenhadas</b>
      {conta && <span>{`· ${conta.prontas} de ${conta.total} prontas`}</span>}
      <button type="button" className="at-cnd-faixa__voltar" onClick={onVoltar}>Voltar às telas →</button>
    </div>
  )
}
