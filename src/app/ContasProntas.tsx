import { useEffect, useRef, useState } from 'react'
import { Botao, Icone } from '../ui'
import { Esperando } from '../ui/Progresso'
import type { ContaLigavel, SituacaoContas } from './ponte-ligar-contas'
import './contas-prontas.css'

/*
 * Contas já prontas (Luiz, 27/11/2026): "se ele já tiver desenvolvido algo com o Atlas, o segundo app precisa entender que o
 * primeiro já passou pelas etapas de conta". Antes de mostrar o passo a passo de criar contas, o Atlas pergunta às próprias contas
 * se elas já estão ligadas a este computador. Todas ligadas: esta tela, com um clique para seguir. Faltando alguma: o passo a passo
 * começa direto na que falta.
 */

const NOMES: Record<ContaLigavel, { nome: string; papel: string }> = {
  github: { nome: 'GitHub', papel: 'onde fica guardado o código' },
  supabase: { nome: 'Supabase', papel: 'onde ficam os dados' },
  hosp: { nome: 'Vercel', papel: 'onde o sistema fica no ar' },
}
const ORDEM: ContaLigavel[] = ['github', 'supabase', 'hosp']

/** Todas as contas obrigatórias já estão ligadas neste computador? */
export const todasLigadas = (s: SituacaoContas | null | undefined): boolean => Boolean(s && ORDEM.every((c) => s[c]?.ligado))

const COM_ARTIGO: Record<ContaLigavel, string> = { github: 'o GitHub', supabase: 'o Supabase', hosp: 'a Vercel' }
const juntar = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`)
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/**
 * Luiz, 08/12/2026: quando uma conta cai, o Atlas diz qual, por quê e que as outras continuam ligadas. null = primeira vez
 * (nenhuma ligada) ou tudo ligado.
 */
export function motivoDasContas(s: SituacaoContas | null | undefined): string | null {
  if (!s) return null
  const ok = ORDEM.filter((c) => s[c]?.ligado)
  const faltam = ORDEM.filter((c) => !s[c]?.ligado)
  if (ok.length === 0 || faltam.length === 0) return null
  const continuam = `${maiuscula(juntar(ok.map((c) => COM_ARTIGO[c])))} ${ok.length === 1 ? (ok[0] === 'hosp' ? 'continua ligada' : 'continua ligado') : 'continuam ligados'}.`
  if (faltam.length > 1) return `${continuam} Faltam ${juntar(faltam.map((c) => COM_ARTIGO[c]))}: é só entrar de novo em cada um, uma vez.`
  const c = faltam[0]
  const recusada = (s[c] as { recusada?: boolean }).recusada
  const porque = c === 'supabase'
    ? (recusada ? 'a chave dele neste computador foi recusada (venceu ou foi apagada no site)' : 'ele ainda não foi ligado neste computador ou a chave foi apagada')
    : c === 'hosp' ? 'o login dela neste computador saiu (acontece depois de muito tempo sem usar ou quando a senha muda)'
    : 'o login dele neste computador saiu (acontece quando a senha muda ou o acesso é tirado no site)'
  return `${continuam} Falta só ${COM_ARTIGO[c]}: ${porque}. É só entrar de novo, uma vez.`
}

/** Tudo ligado: segue sozinho depois destes segundos (Luiz, 08/12/2026: "não ficar perguntando toda vez"). */
const SOZINHO_S = 3

export function ConferindoContas() {
  return (
    <main className="at-cprontas">
      <section className="at-cprontas__card" role="status">
        <span className="at-cprontas__rot">5 · AS CONTAS</span>
        <b className="at-cprontas__tit">Conferindo as suas contas…</b>
        <Esperando rotulo="Conferindo as contas" agora="Perguntando ao GitHub, ao Supabase e à Vercel" costume={[2, 10]} />
      </section>
    </main>
  )
}

export function ContasProntas({ situacao, onContinuar, onOutras, onVoltar }: { situacao: SituacaoContas; onContinuar: () => void; onOutras: () => void; onVoltar?: () => void }) {
  const [falta, setFalta] = useState<number | null>(SOZINHO_S)
  const seguir = useRef(onContinuar)
  useEffect(() => { seguir.current = onContinuar }, [onContinuar])
  useEffect(() => {
    if (falta === null) return
    const t = setTimeout(() => {
      if (falta <= 1) { setFalta(null); seguir.current() } else setFalta(falta - 1)
    }, 1000)
    return () => clearTimeout(t)
  }, [falta])
  return (
    <main className="at-cprontas">
      <section className="at-cprontas__card at-cprontas__card--ok">
        <span className="at-cprontas__rot at-cprontas__rot--ok">5 · AS CONTAS · JÁ ESTÁ TUDO PRONTO</span>
        <b className="at-cprontas__tit">As suas contas já estão ligadas neste computador.</b>
        <span className="at-cprontas__txt">Você já fez esta etapa numa obra anterior. Esta obra usa as mesmas contas: não precisa criar nem ligar nada de novo.</span>
        <ul className="at-cprontas__lista">
          {ORDEM.map((c) => (
            <li key={c}>
              <span className="at-cprontas__ok" aria-hidden="true"><Icone nome="check" tamanho={14} /></span>
              <span><span><b>{NOMES[c].nome}</b><span className="at-cprontas__mudo">{situacao[c].usuario ? ` · ligado como ${situacao[c].usuario}` : ' · ligado'}</span></span><small>{NOMES[c].papel}</small></span>
            </li>
          ))}
        </ul>
        <span className="at-cprontas__nota">Pagamentos (Stripe ou Asaas) ficam para depois, só se você for vender o sistema.</span>
        <div className="at-cprontas__acoes">
          {onVoltar && <Botao variante="secundario" onClick={onVoltar}>← Voltar</Botao>}
          <Botao onClick={() => { setFalta(null); onContinuar() }}>Continuar →</Botao>
        </div>
        {falta !== null && falta > 0 && <span className="at-cprontas__nota" role="status">Seguindo sozinho em {falta} s…</span>}
        <button type="button" className="at-cprontas__link" onClick={() => { setFalta(null); onOutras() }}>Quero usar outras contas nesta obra</button>
      </section>
    </main>
  )
}
