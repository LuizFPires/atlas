// Luiz, 11/12/2026 17h59 (protótipo aprovado): na obra, o botão grande é "Pedir mudança" (o que o dono mais faz com a obra
// andando) e o "Pausar" mora no ⋯, com a frase de quando usar. Pedir mudança não para a obra: o pedido entra na lista.
import { useId, useState } from 'react'
import { Icone } from '../ui/Icone'
import { useVoz } from '../ui'
import { Alca } from './Alca'

export function MenuDaObra({ onPausar, onFechar, podePausar }: { onPausar: () => void; onFechar: () => void; podePausar: boolean }) {
  const id = useId()
  return (
    <div className="cel-folha" role="dialog" aria-modal="true" aria-labelledby={id}>
      <div className="cel-folha__fundo" onClick={onFechar} />
      <div className="cel-folha__in cel-folha__in--curta">
        <Alca onFechar={onFechar} />
        <span id={id} className="cel-rotulo">Mais opções da obra</span>
        <button type="button" className="cel-cartao cel-menu__item" disabled={!podePausar} onClick={() => { onPausar(); onFechar() }}>
          <span className="cel-bolinha"><Icone nome="pausa" /></span>
          <span className="cel-menu__txt"><span className="cel-forte">Pausar a obra</span>
            <span className="cel-sub">Só se precisar: para guardar a cota do Claude ou os minutos do GitHub, ou liberar o notebook. A obra termina o passo e para. Volta quando você tocar em Continuar.</span></span>
        </button>
        <button type="button" className="cel-botao cel-botao--sec" onClick={onFechar}>Fechar</button>
      </div>
    </div>
  )
}

export function FolhaPedirMudanca({ pedir, ligado, onFechar, onEnviado }: { pedir: (texto: string) => Promise<void>; ligado: boolean; onFechar: () => void; onEnviado: (recado: string) => void }) {
  const id = useId()
  const idCampo = useId()
  const [texto, setTexto] = useState('')
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  const { gravando, alternar, suportado } = useVoz((t) => setTexto((c) => [c, t].filter(Boolean).join(' ')))
  const mandar = async () => {
    setIndo(true); setErro('')
    try {
      await pedir(texto.trim())
      onEnviado(`Pedido na lista da obra. A obra segue sem parar. ${ligado ? 'O notebook recebe em até 20 segundos.' : 'O notebook recebe assim que ligar.'}`)
      onFechar()
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para mandar agora. Tente de novo.') } finally { setIndo(false) }
  }
  return (
    <div className="cel-folha" role="dialog" aria-modal="true" aria-labelledby={id}>
      <div className="cel-folha__fundo" onClick={onFechar} />
      <div className="cel-folha__in cel-folha__in--curta">
        <Alca onFechar={onFechar} />
        <span id={id} className="cel-rotulo" style={{ color: 'var(--lime)' }}>Pedir mudança</span>
        <label htmlFor={idCampo} className="cel-forte" style={{ fontSize: 20 }}>O que você quer mudar?</label>
        <span className="cel-pm__campo">
          <textarea id={idCampo} className="cel-pm__texto" rows={4} maxLength={2000} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: quero que o relatório saia também em PDF" />
          {suportado && <button type="button" className={`cel-pm__mic${gravando ? ' cel-pm__mic--on' : ''}`} aria-label={gravando ? 'Terminei de falar' : 'Começar a falar'} aria-pressed={gravando} onClick={alternar}><Icone nome="microfone" tamanho={24} /></button>}
        </span>
        <span className="cel-sub">Fale ou escreva. A mudança entra na lista da obra e a obra segue sem parar.</span>
        {erro && <p role="alert" className="cel-sub cel-erro">{erro}</p>}
        <button type="button" className="cel-botao" disabled={indo || texto.trim().length < 3} onClick={() => void mandar()}>Mandar para a obra</button>
      </div>
    </div>
  )
}
