import { useCallback, useEffect, useRef, useState } from 'react'
import { Botao, CampoFalado, Chip, Icone } from '../ui'
import type { PerguntasDasRegras } from './ponte-prototipo'
import './contas-no-desenho.css'

/*
 * Perguntas das regras enquanto o Atlas desenha (Luiz, 18/12/2026; canvas EsperaPerguntas, aprovado): uma pergunta por vez,
 * com opções, "Ou fale do seu jeito", "Pular esta" e "Próxima". As respostas vão para prototipo/respostas-das-regras.md, que a
 * construção lê: o que foi respondido aqui ela não precisa parar para perguntar. Tudo é opcional.
 */

interface Props {
  pasta: string
  carregar: (pasta: string) => Promise<PerguntasDasRegras>
  responder: (pasta: string, id: string, resposta: string) => Promise<PerguntasDasRegras>
  /** "2 DE 2" quando vem depois das contas. */
  passo?: string
}

const ROTULO = 'Perguntas das regras'

export function PerguntasNoDesenho({ pasta, carregar, responder, passo }: Props) {
  const [dados, setDados] = useState<PerguntasDasRegras | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [i, setI] = useState(0)
  const [escolha, setEscolha] = useState('')
  const [texto, setTexto] = useState('')
  const [salvando, setSalvando] = useState(false)
  const fonte = useRef(carregar)
  useEffect(() => { fonte.current = carregar })

  const abrir = useCallback((d: PerguntasDasRegras, k: number) => {
    setI(k)
    const q = d.perguntas[k]
    const r = q ? d.respostas[q.id] ?? '' : ''
    if (q && q.opcoes.includes(r)) { setEscolha(r); setTexto('') } else { setEscolha(''); setTexto(r) }
  }, [])

  const buscar = useCallback(() => {
    let vivo = true
    fonte.current(pasta).then((d) => {
      if (!vivo) return
      setDados(d)
      const k = d.perguntas.findIndex((q) => !d.respostas[q.id])
      abrir(d, k < 0 ? d.perguntas.length : k)
    }, () => { if (vivo) setFalhou(true) })
    return () => { vivo = false }
  }, [pasta, abrir])
  useEffect(() => buscar(), [buscar])

  if (falhou) {
    return (
      <div className="at-cnd at-cnd--pronto" role="status" aria-label={ROTULO}>
        <div><b>As perguntas das regras não vieram desta vez.</b> <span>Pode seguir sem elas: quando a construção precisar saber uma regra, ela pergunta.</span></div>
        <Botao variante="secundario" onClick={() => { setFalhou(false); buscar() }}>Tentar de novo</Botao>
      </div>
    )
  }
  if (!dados) {
    return <div className="at-cnd at-cnd--pronto" role="status" aria-label={ROTULO}><span>Preparando umas perguntas sobre as regras do seu negócio…</span></div>
  }
  const total = dados.perguntas.length
  if (!total) return null
  const q = dados.perguntas[i]
  if (!q) {
    const feitas = dados.perguntas.filter((p) => dados.respostas[p.id]).length
    return (
      <div className="at-cnd at-cnd--pronto" role="status" aria-label="Regras guardadas">
        <span className="at-cnd__bola" aria-hidden="true"><Icone nome="check" tamanho={16} /></span>
        <div><b>Regras guardadas: {feitas} de {total} respondidas.</b> <span>A construção já sabe o que você respondeu; o que ficou sem resposta ela pergunta quando precisar.</span></div>
        <Botao variante="secundario" onClick={() => abrir(dados, 0)}>Rever respostas</Botao>
      </div>
    )
  }
  const resposta = texto.trim() || escolha
  const proxima = async () => {
    if (!resposta || salvando) return
    setSalvando(true)
    try {
      const d = await responder(pasta, q.id, resposta)
      setDados(d)
      abrir(d, i + 1)
    } catch {
      setFalhou(true)
    } finally {
      setSalvando(false)
    }
  }
  return (
    <section className="at-cnd at-prd" aria-label={q.pergunta}>
      <span className="at-cnd__rotulo">{['ENQUANTO O ATLAS DESENHA', passo, `PERGUNTA ${i + 1} DE ${total}`].filter(Boolean).join(' · ')}</span>
      <h3>{q.pergunta}</h3>
      <p>A construção vai precisar saber isso. Respondendo agora, ela não para no meio para perguntar.</p>
      <div className="at-prd__opcoes">
        {q.opcoes.map((o) => <Chip key={o} ativo={escolha === o && !texto.trim()} onClick={() => { setEscolha(o); setTexto('') }}>{o}</Chip>)}
      </div>
      <CampoFalado rotulo="Ou fale do seu jeito" valor={texto} onChange={setTexto} />
      <div className="at-prd__acoes">
        <Botao variante="secundario" onClick={() => abrir(dados, i + 1)}>Pular esta</Botao>
        <Botao disabled={!resposta || salvando} onClick={() => void proxima()}>Próxima</Botao>
      </div>
      <p className="at-prd__nota">As respostas vão para as regras da obra. Dá para rever enquanto as telas são desenhadas.</p>
    </section>
  )
}
