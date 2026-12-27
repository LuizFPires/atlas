import { useEffect, useRef, useState } from 'react'
import { Botao } from '../ui'
import { textoDaTrava } from './explicar-trava'
import './teste-gratis.css'

/*
 * Teste grátis → assinou (Luiz, 19/12/2026): a obra começada no teste segue. A ideia, o visual, o nome e o protótipo ficam; as
 * telas que já funcionavam são aproveitadas na construção (primeira etapa do plano); as que ficaram para o plano são desenhadas
 * agora, sozinhas. Os dados digitados no teste eram de experimentar e não vêm.
 */
interface Props {
  /** Quantas telas funcionavam no teste. */
  funcionando: number
  /** Nomes das telas que chegam com o plano (desenhadas agora). */
  faltam: string[]
  completar: () => Promise<unknown>
  onContas: () => void
  onTelas: () => void
}

const juntar = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`)

export function AproveitarTeste({ funcionando, faltam, completar, onContas, onTelas }: Props) {
  const [erro, setErro] = useState<string | null>(null)
  const pediu = useRef(false)
  const temFaltando = faltam.length > 0
  useEffect(() => {
    if (pediu.current || !temFaltando) return
    pediu.current = true
    void completar().catch((e) => setErro(textoDaTrava(e, 'Não deu para desenhar as telas que faltam agora; o Atlas tenta de novo da próxima vez.')))
  }, [completar, temFaltando])

  return (
    <section className="at-tgratis">
      <div className="at-tgratis__card">
        <span className="at-tgratis__rot">AGORA É SEU</span>
        <h1 className="at-tgratis__tit">Vamos aproveitar o que você já construiu</h1>
        <ul className="at-tgratis__aproveita">
          <li><i className="at-tgratis__ok" aria-hidden="true" /><span>A sua ideia, o visual e o nome</span><small>guardados</small></li>
          <li><i className="at-tgratis__ok" aria-hidden="true" /><span>{funcionando === 1 ? 'A tela que já funcionava' : `As ${funcionando} telas que já funcionavam`}</span><small>aproveitadas</small></li>
          <li><i className="at-tgratis__vai" aria-hidden="true" /><span>{temFaltando ? `As telas que faltam: ${juntar(faltam.slice(0, 6))}${faltam.length > 6 ? ' e mais' : ''}` : 'As telas que faltam para o sistema completo'}</span><small>o Atlas faz</small></li>
        </ul>
        <p className="at-tgratis__txt">Agora o sistema fica completo, com os dados de verdade e no ar. O que você digitou no teste era só de experimentar e não vem junto.</p>
        {temFaltando && <p className="at-tgratis__nota">O Atlas já está desenhando as telas que faltam no protótipo. Você pode ligar as contas enquanto isso.</p>}
        {erro && <p className="at-tgratis__erro" role="alert">{erro}</p>}
        <div className="at-tgratis__acoes"><Botao onClick={onContas}>Ligar as contas →</Botao></div>
        <button type="button" className="at-tgratis__link" onClick={onTelas}>Ver as telas novas no protótipo</button>
      </div>
    </section>
  )
}
