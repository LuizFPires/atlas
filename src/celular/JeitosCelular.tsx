// M154 (Luiz, 19/12/2026, opção B): escolher o jeito do sistema pelo celular. Os 10 jeitos, um por vez, com as 5 telas do celular
// passando de lado e as cores 60 · 30 · 10 (a do jeito e mais 5 combinações). "Quero este" e "Quero este, com um ajuste" viram um
// pedido 'jeito' para o computador (ou para a nuvem): ele guarda o visual na obra e desenha o protótipo, como no computador.
import { RaioForca } from './ForcaCelular'
import { useState } from 'react'
import { Icone } from '../ui/Icone'
import { useVoz } from '../ui/voz'
import { JEITOS, type Jeito } from '../app/jeitos/jeitos'
import { TelaJeito } from '../app/jeitos/TelaJeito'
import { cor6, harmonias, temperatura, trioDoTema, type Trio } from '../app/jeitos/cores'
import { temaValido } from '../app/jeitos/arte'
import type { JeitosDaObra } from '../app/celular-remoto'

interface Props {
  nome: string
  jeitos: JeitosDaObra
  ligado: boolean
  onVoltar: () => void
  pedir: (tipo: 'jeito', dados: Record<string, unknown>) => Promise<void>
}

const maiusc = (t: Trio): Trio => ({ a: cor6(t.a).toUpperCase(), b: cor6(t.b).toUpperCase(), c: cor6(t.c).toUpperCase() })

export function JeitosCelular({ nome, jeitos, ligado, onVoltar, pedir }: Props) {
  const quer = jeitos.cores ?? null
  const peso = (j: Jeito) => { const t = temperatura(j.tema.pri); return t === quer ? 0 : t === 'neutra' ? 1 : 2 }
  const lista = quer ? [...JEITOS].sort((x, y) => peso(x) - peso(y)) : JEITOS
  const [pag, setPag] = useState(0)
  const [cores, setCores] = useState<Record<number, Trio>>({})
  const [ajustando, setAjustando] = useState(false)
  const [ajuste, setAjuste] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [mandado, setMandado] = useState<string | null>(null)
  const voz = useVoz((t) => setAjuste((x) => (x ? `${x} ${t}` : t).slice(0, 600)))
  const jeito = lista[pag]
  const doJeito = trioDoTema(jeito.tema)
  const trio = cores[jeito.k] ?? doJeito
  const opcoes: Trio[] = [doJeito, ...harmonias(jeito.tema.pri).map((h) => ({ a: h.a, b: h.b, c: h.c }))]
  const tema = temaValido(jeitos.tema)
  const ir = (n: number) => { setPag(Math.max(0, Math.min(lista.length - 1, n))); setAjustando(false); setErro('') }

  const mandar = async (comAjuste: boolean) => {
    setEnviando(true); setErro('')
    try { await pedir('jeito', { k: jeito.k, trio: maiusc(trio), ...(comAjuste ? { ajuste: ajuste.trim() } : {}) }); setMandado(jeito.nome) } catch (e) { setErro((e as Error).message || 'Não deu para mandar agora. Tente de novo.') } finally { setEnviando(false) }
  }

  if (mandado) {
    return (
      <main className="cel">
        <div className="cel-corpo">
          <span className="cel-selo cel-selo--vez" style={{ alignSelf: 'flex-start' }}>VISUAL ESCOLHIDO</span>
          <h1 className="cel-titulo">{`Você escolheu o ${mandado}`}</h1>
          <p className="cel-texto">{ligado ? 'O Atlas guarda o visual na obra e começa a desenhar as telas. Elas aparecem aqui quando ficarem prontas.' : 'A escolha ficou guardada. Quando o computador ligar, o Atlas guarda o visual e começa a desenhar as telas.'}</p>
        </div>
        <footer className="cel-rodape"><button type="button" className="cel-botao cel-botao--sec" onClick={onVoltar}>Ir para Minhas obras</button></footer>
      </main>
    )
  }
  return (
    <main className="cel">
      <header className="cel-topo">
        <button type="button" className="cel-voltar" aria-label="Voltar para Minhas obras" onClick={onVoltar}><Icone nome="chevron" /></button>
        <span className="cel-rotulo">{nome}</span><RaioForca />
      </header>
      <div className="cel-corpo">
        <h1 className="cel-titulo">Como o seu sistema vai parecer?</h1>
        <p className="cel-texto">São 10 jeitos bem diferentes, já com as palavras da sua ideia. Passe as telas de lado e escolha o seu.</p>
        {quer && <p className="cel-sub">{quer === 'quentes' ? 'A sua ideia combina com cores quentes: elas vêm primeiro. Os outros jeitos continuam aqui.' : 'A sua ideia combina com cores frias: elas vêm primeiro. Os outros jeitos continuam aqui.'}</p>}
        <section className="cel-cartao cel-jeito-cartao" aria-label={jeito.nome}>
          <span className="cel-jeito-cab"><b>{jeito.nome}</b><span className="cel-selo">{`${pag + 1} de ${lista.length}`}</span></span>
          <span className="cel-sub">{jeito.de}</span>
          <div className="cel-jeito-telas">
            {[0, 1, 2, 3, 4].map((n) => <div key={n} className="cel-jeito-tela"><TelaJeito jeito={jeito} tipo="celular" n={n} largura={236} frases={jeitos.frases} trio={trio} tema={tema} /></div>)}
          </div>
          <div className="cel-jeito-cores" role="group" aria-label="Cores 60 · 30 · 10">
            {opcoes.map((t, i) => {
              const on = cor6(t.a) === cor6(trio.a) && cor6(t.b) === cor6(trio.b) && cor6(t.c) === cor6(trio.c)
              return (
                <button key={i} type="button" aria-label={i === 0 ? 'Cores do próprio jeito' : `Combinação ${i}`} aria-pressed={on} className={on ? 'on' : ''} onClick={() => setCores((c) => ({ ...c, [jeito.k]: t }))}>
                  <i style={{ flex: 6, background: t.a }} /><i style={{ flex: 3, background: t.b }} /><i style={{ flex: 1, background: t.c }} />
                </button>
              )
            })}
          </div>
          <div className="cel-jeito-nav">
            <button type="button" className="cel-botao cel-botao--sec" aria-label="Jeito anterior" disabled={pag === 0} onClick={() => ir(pag - 1)}><Icone nome="seta-esquerda" /></button>
            <button type="button" className="cel-botao cel-botao--sec" aria-label="Próximo jeito" disabled={pag === lista.length - 1} onClick={() => ir(pag + 1)}><Icone nome="seta" /></button>
          </div>
        </section>
        {ajustando && (
          <div className="cel-cartao" style={{ gap: 8 }}>
            <div className="cel-campo">
              <label htmlFor="cel-ajuste" className="cel-rotulo">O que você quer mudar</label>
              <textarea id="cel-ajuste" style={{ minHeight: 120 }} maxLength={600} value={ajuste} onChange={(e) => setAjuste(e.target.value)} />
            </div>
            <button type="button" className={`cel-mic cel-mic--p${voz.gravando ? ' cel-mic--grava' : ''}`} aria-pressed={voz.gravando} aria-label={voz.gravando ? 'Parar de gravar' : 'Falar o ajuste'} disabled={!voz.suportado} onClick={voz.alternar}><Icone nome="microfone" /></button>
            <button type="button" className="cel-botao" disabled={!ajuste.trim() || enviando} onClick={() => void mandar(true)}>{enviando ? 'Mandando…' : 'Mandar o ajuste'}</button>
          </div>
        )}
        {!ligado && <p className="cel-sub">Seu computador está desligado: a escolha fica guardada e o protótipo começa quando ele ligar.</p>}
        {erro && <p className="cel-erro" role="alert">{erro}</p>}
      </div>
      <footer className="cel-rodape">
        <button type="button" className="cel-botao" disabled={enviando} onClick={() => void mandar(false)}><Icone nome="check" />Quero este</button>
        {!ajustando && <button type="button" className="cel-botao cel-botao--sec" onClick={() => setAjustando(true)}>Quero este, com um ajuste</button>}
      </footer>
    </main>
  )
}
