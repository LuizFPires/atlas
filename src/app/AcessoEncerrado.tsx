import { useState } from 'react'
// Cortesia ou teste vencido, ou assinatura parada (planos, 28/11/2026): o Atlas inteiro trava. Só este aviso, no meio da tela: comprar (e "Entrar com outro e-mail").
// Sem menu, sem microfone, sem Ajuda. A conferência da licença continua por baixo e destrava sozinha quando o pagamento cai.
import type { Encerrado } from './licenca-no-app'
import './acesso-encerrado.css'

export function AcessoEncerrado({ encerrado, onComprar, onTrocarConta, onConferir }: { encerrado: Encerrado; onComprar: () => void; onTrocarConta?: () => void; /** Confere a licença na hora (ex.: renovaram a cortesia). Se renovou, a tela some sozinha. */ onConferir?: () => Promise<void> }) {
  const [conferindo, setConferindo] = useState(false)
  const [aindaVencido, setAindaVencido] = useState(false)
  const [confirmarTroca, setConfirmarTroca] = useState(false)
  const conferirAgora = async () => {
    if (!onConferir || conferindo) return
    setConferindo(true); setAindaVencido(false)
    try { await onConferir() } finally { setConferindo(false); setAindaVencido(true) }
  }
  const teste = encerrado.rotulo === 'TESTE GRÁTIS'
  // Planos (28/11/2026): paga com a assinatura parada (sem pagamento ou encerrada) = só "Contratar de novo".
  const assinatura = encerrado.rotulo === 'ASSINATURA'
  return (
    <main className="at-encerrado">
      <section className="at-encerrado__cartao" role="alertdialog" aria-modal="true" aria-labelledby="at-encerrado-titulo" aria-describedby="at-encerrado-texto">
        <svg className="at-encerrado__marca" viewBox="0 0 48 48" aria-hidden="true">
          <rect x="11" y="21" width="26" height="19" rx="4" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <path d="M17 21v-5a7 7 0 0 1 14 0v5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="24" cy="30.5" r="2.5" fill="currentColor" />
        </svg>
        <p className="at-encerrado__rotulo">{encerrado.rotulo}</p>
        <h1 id="at-encerrado-titulo" className="at-encerrado__titulo">{encerrado.titulo}</h1>
        <p id="at-encerrado-texto" className="at-encerrado__texto">
          {assinatura ? 'A assinatura do Atlas parou (o pagamento não passou ou ela foi encerrada). Para continuar construindo, contrate de novo.' : <>{teste ? 'O seu teste grátis do Atlas chegou ao fim.' : 'A sua cortesia do Atlas chegou ao fim.'} Para continuar construindo, fique com o Atlas.</>}{' '}
          As suas obras estão guardadas neste computador e voltam do mesmo ponto assim que o pagamento for confirmado.
        </p>
        {onConferir && (
          <>
            <button type="button" className="at-encerrado__comprar" onClick={() => void conferirAgora()} disabled={conferindo} autoFocus>{conferindo ? 'Conferindo…' : assinatura ? 'Já paguei: conferir agora' : 'Já renovaram o meu acesso: conferir agora'}</button>
            <p className="at-encerrado__dica" role="status">{aindaVencido ? (assinatura ? 'O pagamento ainda não apareceu.' : 'Ainda aparece vencido.') + ' O Atlas continua conferindo sozinho a cada 1 minuto: assim que liberar, esta tela sai.' : 'O Atlas confere sozinho a cada 1 minuto.'}</p>
          </>
        )}
        <button type="button" className={onConferir ? 'at-encerrado__outro' : 'at-encerrado__comprar'} onClick={onComprar} autoFocus={!onConferir}>{assinatura ? 'Contratar de novo' : 'Quero o Atlas'}</button>
        {onTrocarConta && <button type="button" className="at-encerrado__outro" onClick={() => setConfirmarTroca(true)}>Entrar com outro e-mail</button>}
        {onTrocarConta && confirmarTroca && (
          <div className="at-encerrado__confirma" role="group" aria-label="Trocar o e-mail">
            <p className="at-encerrado__confirma-tit">Trocar o e-mail deste computador?</p>
            <p className="at-encerrado__dica">O Atlas sai deste e-mail e você vai precisar do link do e-mail de instalação para entrar de novo. Se só renovaram o seu acesso, não precisa disso: toque em “Voltar” e depois em “conferir agora”.</p>
            <button type="button" className="at-encerrado__comprar" onClick={() => setConfirmarTroca(false)} autoFocus>Voltar</button>
            <button type="button" className="at-encerrado__outro" onClick={onTrocarConta}>Sim, trocar o e-mail</button>
          </div>
        )}
      </section>
    </main>
  )
}
