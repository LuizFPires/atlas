// Compra de dentro do Atlas instalado (teste grátis ou cortesia): mesmas regras do site (preço, parcelas, aceite dos termos),
// com o e-mail da ativação fixo. Luiz (15/12/2026): no Brasil vai pelo Asaas, com Pix, boleto ou cartão. No Pix o QR Code aparece
// aqui mesmo (como no site); boleto e cartão abrem a página do Asaas no navegador. O Atlas nunca vê dado de cartão.
import { useEffect, useRef, useState } from 'react'
import { textoDaTrava } from './explicar-trava'
import { CampoFalado, Icone } from '../ui'
import { mascaraDocumento } from '../web/documento'
import type { PixNoSite, ResultadoCompra } from '../web/compra'
import { AJUDA_FORMA, FORMAS, NO_FORMA, NOME_FORMA, type FormaPagamento } from '../web/formas-pagamento'
import { Markdown } from '../web/Markdown'
import { dinheiro, MENSAL, mensalNoAnual, PLANOS, TEXTOS_PLANOS, valorAnual, type Ciclo, type IdPlano } from '../web/planos'
import { DOCS_LEGAIS, VERSAO_TERMOS } from '../web/textos-legais'
import '../web/web.css'

export interface PedidoCompraNoApp { email: string; versaoTermos: string; origem: 'app'; documento: string; /** Planos (28/11/2026). */ plano: IdPlano; ciclo: Ciclo; /** Asaas (15/12/2026). */ forma: FormaPagamento }

type Props = {
  aberto: boolean
  /** E-mail da ativação deste computador: a compra converte a licença dele. */
  email: string
  onFechar: () => void
  iniciar: (p: PedidoCompraNoApp) => Promise<ResultadoCompra>
  /** Abre a página de pagamento no navegador do cliente (o processo principal só aceita a da Stripe). */
  abrirPagamento: (url: string) => Promise<void>
  /** A página de pagamento abriu: o app passa a conferir a licença de perto. */
  onPagamentoAberto: () => void
}

const MSG_NAO_ABRIU = 'Não consegui abrir a página de pagamento. Tente de novo em instantes.'

export function ComprarAtlas({ aberto, email, onFechar, iniciar, abrirPagamento, onPagamentoAberto }: Props) {
  const [plano, setPlano] = useState<IdPlano>('team')
  const [ciclo, setCiclo] = useState<Ciclo>('anual')
  const [forma, setForma] = useState<FormaPagamento>('pix')
  const [pix, setPix] = useState<PixNoSite | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [documento, setDocumento] = useState('')
  const [aceito, setAceito] = useState(false)
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  const [abriu, setAbriu] = useState(false)
  const [lendo, setLendo] = useState<'privacidade' | 'termos' | null>(null)
  const enviando = useRef(false)

  useEffect(() => {
    if (!aberto) return
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [aberto, onFechar])

  if (!aberto) return null

  const ir = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!aceito || enviando.current) return
    enviando.current = true
    setErro(''); setIndo(true)
    try {
      const r = await iniciar({ email, plano, ciclo, forma, versaoTermos: VERSAO_TERMOS, origem: 'app', documento })
      if (!r.ok) { setErro(r.mensagem); return }
      // Pix com QR Code: paga aqui mesmo. A licença é conferida de perto e esta tela fecha sozinha quando vira paga.
      if (forma === 'pix' && r.pix) { setPix(r.pix); onPagamentoAberto(); return }
      try { await abrirPagamento(r.url) } catch (e) { setErro(textoDaTrava(e, MSG_NAO_ABRIU.replace(' Tente de novo em instantes.', ''))); return }
      setAbriu(true)
      onPagamentoAberto()
    } finally { enviando.current = false; setIndo(false) }
  }

  if (pix) {
    const copiar = async () => { try { await navigator.clipboard.writeText(pix.copia); setCopiado(true) } catch { setCopiado(false) } }
    return (
      <div className="v-fundo" onClick={onFechar}>
        <div className="v-modal v-pix" role="dialog" aria-modal="true" aria-labelledby="comprar-pix-t" onClick={(e) => e.stopPropagation()}>
          <h2 id="comprar-pix-t">Pague com Pix</h2>
          <div className="v-modal-corpo">
            <p className="v-pix-valor">{dinheiro(pix.valor)}</p>
            <p className="v-pix-para">Para SBL Engenharia (Atlas) · CNPJ 70.456.520/0001-99</p>
            <img className="v-pix-qr" src={`data:image/png;base64,${pix.imagem}`} alt="QR Code do Pix" width={220} height={220} />
            <div className="v-pix-copia"><code>{pix.copia}</code><button type="button" className="v-acao v-pix-copiar" onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar'}</button></div>
            <p className="v-pix-espera" role="status"><i aria-hidden="true" />Esperando o Pix cair…</p>
            <ol className="v-pix-passos"><li>Abra o app do seu banco e escolha Pix.</li><li>Leia o QR Code ou cole o código.</li><li>Pronto: esta tela fecha sozinha e o Atlas segue de onde estava.</li></ol>
            <button type="button" className="v-acao v-acao--contorno" onClick={onFechar}>Fechar</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="v-fundo" onClick={onFechar}>
      <div className="v-modal" role="dialog" aria-modal="true" aria-labelledby="comprar-atlas-t" onClick={(e) => e.stopPropagation()}>
        <h2 id="comprar-atlas-t">Ficar com o Atlas</h2>
        <p>Você continua de onde está: as suas obras e este computador seguem iguais. Escolha o plano e como quer pagar: Pix, boleto ou cartão.</p>
        <p>A compra vale para <b>{email}</b>, o e-mail deste Atlas.</p>
        <form onSubmit={ir} noValidate>
          <CampoFalado rotulo="CPF ou CNPJ de quem compra" valor={documento} onChange={(v) => setDocumento(mascaraDocumento(v))} placeholder="000.000.000-00" juntar={(a, f) => mascaraDocumento(`${a} ${f}`)} ajuda="Vai na nota da compra. O preço em real é para quem tem documento brasileiro." />
          <div className="v-ciclo" role="group" aria-label="Mensal ou anual">
            <button type="button" aria-pressed={ciclo === 'mensal'} onClick={() => setCiclo('mensal')}>Mensal</button>
            <button type="button" aria-pressed={ciclo === 'anual'} onClick={() => setCiclo('anual')}>Anual <span className="v-ciclo-selo">−20%</span></button>
          </div>
          <div className="v-escolha-plano" role="radiogroup" aria-label="Plano">
            {PLANOS.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={plano === p} className="v-escolha" onClick={() => setPlano(p)}>
                <b>{TEXTOS_PLANOS.pt.planos[p].nome}</b><span>{TEXTOS_PLANOS.pt.planos[p].resumo}</span>
                <span className="v-escolha-valor">{dinheiro(ciclo === 'anual' ? mensalNoAnual(p) : MENSAL[p])}/mês</span>
              </button>
            ))}
          </div>
          <div className="v-formas-pagar" role="group" aria-label="Como você quer pagar?">
            <span className="v-formas-pagar-t">Como você quer pagar?</span>
            {FORMAS.map((f) => (
              <button key={f} type="button" className="v-forma-pagar" aria-pressed={forma === f} onClick={() => setForma(f)}>
                <b>{NOME_FORMA[f]}</b><small>{f === 'cartao' && ciclo === 'anual' ? 'À vista, no cartão' : AJUDA_FORMA[f](ciclo)}</small>
              </button>
            ))}
          </div>
          <p className="v-parcelas-nota">{`Atlas ${TEXTOS_PLANOS.pt.planos[plano].nome}: ${ciclo === 'anual' ? `${dinheiro(valorAnual(plano))} por ano` : `${dinheiro(MENSAL[plano])} por mês`}, ${NO_FORMA[forma]}. ${forma === 'boleto' ? 'O acesso libera quando o banco confirma, em até 3 dias úteis. ' : ''}Renova sozinho; você cancela quando quiser.`}</p>
          <label className="v-consent">
            <input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} />
            <span>Li e aceito a Política de Privacidade e os Termos de Uso.</span>
          </label>
          <p className="v-mute">
            Para ler: <button type="button" className="v-link" aria-expanded={lendo === 'privacidade'} onClick={() => setLendo(lendo === 'privacidade' ? null : 'privacidade')}>{DOCS_LEGAIS.privacidade.titulo}</button>
            {' · '}
            <button type="button" className="v-link" aria-expanded={lendo === 'termos'} onClick={() => setLendo(lendo === 'termos' ? null : 'termos')}>{DOCS_LEGAIS.termos.titulo}</button>
          </p>
          {lendo && (
            <section role="region" aria-label={DOCS_LEGAIS[lendo].titulo} className="v-legal-no-app" tabIndex={0}>
              <Markdown texto={DOCS_LEGAIS[lendo].md} />
            </section>
          )}
          {erro && <p role="alert" className="v-erro">{erro}</p>}
          {abriu && <p role="status" className="v-teste-ok"><Icone nome="check" tamanho={18} /><span className="v-teste-ok-txt">Abri a página de pagamento no seu navegador. Quando você pagar, eu aviso aqui.</span></p>}
          <button type="submit" className="v-acao" disabled={indo || !aceito}>{indo ? (forma === 'pix' ? 'Gerando o Pix…' : 'Abrindo o pagamento…') : abriu ? <>Abrir o pagamento de novo <Icone nome="seta" /></> : forma === 'pix' ? <>Gerar o Pix de {dinheiro(ciclo === 'anual' ? valorAnual(plano) : MENSAL[plano])} <Icone nome="seta" /></> : <>Ir para o pagamento <Icone nome="seta" /></>}</button>
          <button type="button" className="v-acao v-acao--contorno" onClick={onFechar}>{abriu ? 'Fechar' : 'Agora não'}</button>
        </form>
      </div>
    </div>
  )
}
