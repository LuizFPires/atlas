// Cortesia ou teste vencido, ou assinatura parada (planos, 28/11/2026): o Atlas inteiro trava. Só este aviso, no meio da tela: comprar (e "Entrar com outro e-mail").
// Sem menu, sem microfone, sem Ajuda. A conferência da licença continua por baixo e destrava sozinha quando o pagamento cai.
import type { Encerrado } from './licenca-no-app'
import './acesso-encerrado.css'

export function AcessoEncerrado({ encerrado, onComprar, onTrocarConta }: { encerrado: Encerrado; onComprar: () => void; onTrocarConta?: () => void }) {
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
        <button type="button" className="at-encerrado__comprar" onClick={onComprar} autoFocus>{assinatura ? 'Contratar de novo' : 'Quero o Atlas'}</button>
        {onTrocarConta && <button type="button" className="at-encerrado__outro" onClick={onTrocarConta}>Entrar com outro e-mail</button>}
      </section>
    </main>
  )
}
