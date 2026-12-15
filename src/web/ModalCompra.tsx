import { useEffect, useRef, useState } from 'react'
import { CampoFalado, Icone } from '../ui'
import { CHAVE_EMAIL_COMPRA } from './Cadastro'
import { prateleira } from './conteudo'
import { IndicacaoCompra } from './RepresentanteVendas'
import { iniciarCompra, juntarFalaEmail, pixPago, type PixNoSite } from './compra'
import { sugerirEmail } from './email-conferir'
import { mascaraDocumento } from './documento'
import { opcoesParcelas, planoDoTipo, planoParcelado, reais, rotuloParcela, MAX_PARCELAS } from './parcelas'
import { DOCS_LEGAIS, DOCS_LEGAIS_EN, VERSAO_TERMOS } from './textos-legais'
import { TEXTOS_VENDAS } from './textos-vendas'
import type { Idioma } from '../i18n/idioma'
import { dinheiro, MENSAL, TEXTOS_PLANOS, valorAnual, type Ciclo, type IdPlano } from './planos'

/** Pede só o e-mail e leva ao pagamento (Pix ou cartão) no gateway. Com `segmento`, é a compra de um app pronto da prateleira. */
// M158 (Luiz, 14/12/2026, 21h35): ligado — a chave e o webhook de PRODUÇÃO do Asaas estão no cofre. Em real, Pix, boleto e
// cartão pelo Asaas; em dólar, cartão pela Stripe. Desligar (false) volta a compra em real só para o cartão da Stripe.
export const ASAAS_NO_SITE = true

const NOME_FORMA = { pix: 'Pix', boleto: 'Boleto', cartao: 'Cartão de crédito' } as const
const NO_FORMA = { pix: 'no Pix', boleto: 'no boleto', cartao: 'no cartão' } as const
const AJUDA_FORMA = {
  pix: (c: Ciclo) => (c === 'anual' ? 'À vista, na hora' : 'Todo mês, na hora'),
  boleto: () => 'Libera em até 3 dias úteis',
  cartao: (c: Ciclo) => (c === 'anual' ? 'Em até 10x' : 'Todo mês, sozinho'),
}

export function ModalCompra({ aberto, onFechar, segmento, plano: planoAtlas, ciclo = 'anual', abrirPagamento = (url) => window.location.assign(url), idioma = 'pt', formasReal = ASAAS_NO_SITE, pedirCompra = iniciarCompra, consultarPix = (ref) => pixPago(ref), intervaloPix = 4000 }: { aberto: boolean; /** M158: Pix, boleto e cartão pelo Asaas (só com a chave de produção no cofre). */ formasReal?: boolean; onFechar: () => void; segmento?: string; /** Planos (28/11/2026): contratar Start, Team ou Master. */ plano?: IdPlano; ciclo?: Ciclo; abrirPagamento?: (url: string) => void; idioma?: Idioma; /** Testes: a compra e a pergunta "o Pix caiu?". */ pedirCompra?: typeof iniciarCompra; consultarPix?: (ref: string) => Promise<boolean>; intervaloPix?: number }) {
  const en = idioma === 'en'
  const [email, setEmail] = useState('')
  const [documento, setDocumento] = useState('')
  const [parcelas, setParcelas] = useState(1)
  // M158 (Luiz, 14/12/2026): em real, o cliente escolhe Pix, boleto ou cartão (Asaas). Em dólar segue só cartão (Stripe).
  const [formaEscolhida, setForma] = useState<'pix' | 'boleto' | 'cartao'>('pix')
  const forma = formasReal ? formaEscolhida : 'cartao'
  // Pix no próprio site (Luiz, 15/12/2026): o botão já diz o valor do Pix.
  const vaiPix = !en && formasReal && !!planoAtlas && forma === 'pix'
  const valorPix = planoAtlas ? (ciclo === 'anual' ? valorAnual(planoAtlas) : MENSAL[planoAtlas]) : 0
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const [aceito, setAceito] = useState(false)
  // Luiz (04/12/2026): e-mail errado = cartão cobrado e acesso perdido. Antes de pagar, o cliente confere o e-mail em destaque.
  const [conferindo, setConferindo] = useState(false)
  const [conferido, setConferido] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  // Luiz (15/12/2026, protótipo aprovado): no Pix, o QR Code aparece aqui mesmo; quando cai, segue sozinho para o cadastro.
  const [pix, setPix] = useState<PixNoSite | null>(null)
  const [copiado, setCopiado] = useState(false)
  const tipo = segmento ? 'prateleira' : 'implantacao'
  const plano = planoDoTipo(tipo, parcelas)

  useEffect(() => {
    if (!pix) return
    let vivo = true
    const t = setInterval(() => { void consultarPix(pix.ref).then((ok) => { if (vivo && ok) { clearInterval(t); abrirPagamento(`/compra/sucesso?session_id=${encodeURIComponent(pix.ref)}`) } }) }, intervaloPix)
    return () => { vivo = false; clearInterval(t) }
  }, [pix, consultarPix, intervaloPix, abrirPagamento])

  useEffect(() => {
    if (!aberto) return
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    document.addEventListener('keydown', tecla)
    ref.current?.querySelector('input')?.focus()
    return () => document.removeEventListener('keydown', tecla)
  }, [aberto, onFechar])

  if (!aberto) return null
  const ir = async (ev: React.FormEvent | null, jaConferi = false) => {
    ev?.preventDefault()
    setErro('')
    if (!aceito) { setErro(en ? 'To continue, check that you have read and accept the Privacy Policy and the Terms of Use.' : 'Para continuar, marque que você leu e aceita a Política de Privacidade e os Termos de Uso.'); return }
    const limpo = email.trim().toLowerCase()
    // E-mail com formato de e-mail e ainda não conferido: mostra em destaque antes de abrir o pagamento.
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpo) && !jaConferi && conferido !== limpo) { setConferindo(true); return }
    setConferido(limpo)
    setConferindo(false)
    setIndo(true)
    const r = await pedirCompra(email, undefined, undefined, VERSAO_TERMOS, en ? 1 : parcelas, planoAtlas ? undefined : segmento, undefined, en ? 'us' : undefined, en ? undefined : documento, planoAtlas ? { plano: planoAtlas, ciclo, ...(en || !formasReal ? {} : { forma }) } : undefined)
    if (r.ok) {
      try { localStorage.setItem(CHAVE_EMAIL_COMPRA, email.trim().toLowerCase()) } catch { /* sem armazenamento: o e-mail é pedido de novo */ }
      if (r.pix) { setPix(r.pix); setIndo(false) } else abrirPagamento(r.url)
    }
    else { setErro(r.mensagem); setIndo(false) }
  }
  const sugestao = sugerirEmail(email)
  const blocoSugestao = sugestao && !conferindo ? (
    <button type="button" className="p-link v-sugestao" onClick={() => { setEmail(sugestao); setErro('') }}>{en ? `Did you mean ${sugestao}? Tap to fix.` : `Você quis dizer ${sugestao}? Toque para corrigir.`}</button>
  ) : null
  const corrigir = () => { setConferindo(false); setTimeout(() => ref.current?.querySelector<HTMLInputElement>('input[type="email"]')?.focus(), 0) }
  const blocoConferir = conferindo ? (
    <div className="p-confirma p-confirma--ok" role="alertdialog" aria-label={en ? 'Check your email' : 'Confira o seu e-mail'}>
      <span className="c-mute">{en ? 'Is this the right one?' : 'É este mesmo?'}</span>
      <b className="v-email-grande">{email.trim().toLowerCase()}</b>
      <span className="c-mute">{en ? 'This is where your Atlas arrives. If one letter is wrong, the access goes to someone else.' : 'É nele que chega o seu Atlas. Se uma letra estiver errada, o acesso vai para outra pessoa.'}</span>
      <button type="button" className="v-acao" disabled={indo} onClick={() => void ir(null, true)}>{indo ? (en ? 'Opening the payment page…' : vaiPix ? 'Gerando o Pix…' : 'Abrindo o pagamento…') : en ? 'Yes, go to payment' : vaiPix ? 'Sim, gerar o Pix' : 'Sim, ir para o pagamento'}</button>
      <button type="button" className="v-acao v-acao--contorno" onClick={corrigir}>{en ? 'Fix the email' : 'Corrigir o e-mail'}</button>
    </div>
  ) : null
  // Planos: o resumo do que vai ser cobrado (no cartão, renova sozinho; cancela quando quiser).
  const TP = en ? TEXTOS_PLANOS.en : TEXTOS_PLANOS.pt
  const resumoPlano = planoAtlas ? (en
    ? `Atlas ${TP.planos[planoAtlas].nome}: ${ciclo === 'anual' ? `${dinheiro(valorAnual(planoAtlas), true)} a year` : `${dinheiro(MENSAL[planoAtlas], true)} a month`}, by card. It renews on its own; cancel anytime.`
    : `Atlas ${TP.planos[planoAtlas].nome}: ${ciclo === 'anual' ? `${dinheiro(valorAnual(planoAtlas))} por ano` : `${dinheiro(MENSAL[planoAtlas])} por mês`}, ${NO_FORMA[forma]}. ${forma === 'boleto' ? 'O acesso libera quando o banco confirma, em até 3 dias úteis. ' : ''}${ciclo === 'anual' && forma === 'cartao' ? '' : 'Renova sozinho; você cancela quando quiser.'}`) : null
  const anualNoCartao = !en && formasReal && !!planoAtlas && ciclo === 'anual' && forma === 'cartao'
  const opcoesAnual = planoAtlas ? Array.from({ length: MAX_PARCELAS }, (_, k) => planoParcelado(valorAnual(planoAtlas), k + 1)) : []
  if (pix && !en) {
    const copiar = async () => { try { await navigator.clipboard.writeText(pix.copia); setCopiado(true) } catch { setCopiado(false) } }
    return (
      <div className="v-fundo" onClick={onFechar}>
        <div className="v-modal v-pix" role="dialog" aria-modal="true" aria-labelledby="v-pix-t" onClick={(e) => e.stopPropagation()}>
          <h2 id="v-pix-t">Pague com Pix</h2>
          <div className="v-modal-corpo">
            <p className="v-pix-valor">{reais(pix.valor)}</p>
            <p className="v-pix-para">Para SBL Engenharia (Atlas) · CNPJ 70.456.520/0001-99</p>
            <img className="v-pix-qr" src={`data:image/png;base64,${pix.imagem}`} alt="QR Code do Pix" width={220} height={220} />
            <div className="v-pix-copia"><code>{pix.copia}</code><button type="button" className="v-acao v-pix-copiar" onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar'}</button></div>
            <p className="v-pix-espera" role="status"><i aria-hidden="true" />Esperando o Pix cair…</p>
            <ol className="v-pix-passos"><li>Abra o app do seu banco e escolha Pix.</li><li>Leia o QR Code ou cole o código.</li><li>Pronto: esta tela segue sozinha.</li></ol>
          </div>
        </div>
      </div>
    )
  }
  if (en) {
    // M31: em dólar é à vista, só cartão. Os textos legais ainda estão em português (o link avisa).
    const nomePronto = TEXTOS_VENDAS.en.prateleira.find((x) => x.segmento === segmento)?.nome.toLowerCase() ?? segmento
    return (
      <div className="v-fundo" onClick={onFechar}>
        <div ref={ref} className="v-modal" role="dialog" aria-modal="true" aria-labelledby="v-modal-t" lang="en-US" onClick={(e) => e.stopPropagation()}>
          <h2 id="v-modal-t">Where should we send your access?</h2>
          {segmento && !planoAtlas && <p>You picked the ready-made <b>{nomePronto}</b> app. It belongs to one business only: yours.</p>}
          <p>{segmento ? 'Use the email you check the most: that’s where your app access arrives. Next' : 'Use the email you open on the computer where you’ll build. Next'} you pay by card on a secure page.</p>
          <form onSubmit={ir} noValidate>
            <CampoFalado rotulo="What’s your email?" type="email" autoComplete="email" valor={email} onChange={setEmail} placeholder="you@yourcompany.com" juntar={juntarFalaEmail} en />
            {blocoSugestao}
            <p className="v-parcelas-nota">{resumoPlano ?? `${segmento ? TEXTOS_VENDAS.en.precoPronto.avista : '$1,700' /* implantação antiga (sem plano) */}, one payment.`}</p>
            <IndicacaoCompra en={en} />
          <label className="v-consent">
              <input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} />
              <span>I have read and accept the <a href={DOCS_LEGAIS_EN.privacidade.caminho} target="_blank" rel="noopener noreferrer">Privacy Policy</a> and the <a href={DOCS_LEGAIS_EN.termos.caminho} target="_blank" rel="noopener noreferrer">Terms of Use</a>.</span>
            </label>
            {erro && <p role="alert" className="v-erro">{erro}</p>}
            {blocoConferir}
            {!conferindo && <button type="submit" className="v-acao" disabled={indo || !aceito}>{indo ? 'Opening the payment page…' : <>Go to payment <Icone nome="seta" /></>}</button>}
            <button type="button" className="v-acao v-acao--contorno" onClick={onFechar}>Not now</button>
          </form>
        </div>
      </div>
    )
  }
  return (
    <div className="v-fundo" onClick={onFechar}>
      <div ref={ref} className="v-modal" role="dialog" aria-modal="true" aria-labelledby="v-modal-t" onClick={(e) => e.stopPropagation()}>
        <h2 id="v-modal-t">Para onde mandamos o seu acesso?</h2>
        {segmento && !planoAtlas && <p>Você escolheu o app pronto de <b>{prateleira.find((x) => x.segmento === segmento)?.nome.toLowerCase() ?? segmento}</b>. Ele é de uma empresa só: a sua.</p>}
        <p>{segmento && !planoAtlas ? 'Coloque o e-mail que você mais usa: é nele que chega o acesso ao seu app. Em seguida' : 'Coloque o e-mail que você abre no computador onde vai construir. Em seguida'} você paga {planoAtlas ? (formasReal ? 'com Pix, boleto ou cartão' : 'no cartão') : 'com Pix ou cartão'}, em uma página segura.</p>
        <form onSubmit={ir} noValidate>
          <CampoFalado rotulo="Qual o seu e-mail?" type="email" autoComplete="email" valor={email} onChange={setEmail} placeholder="voce@suaempresa.com.br" juntar={juntarFalaEmail} />
          {blocoSugestao}
          <CampoFalado rotulo="CPF ou CNPJ de quem compra" valor={documento} onChange={(v) => setDocumento(mascaraDocumento(v))} placeholder="000.000.000-00" juntar={(a, f) => mascaraDocumento(`${a} ${f}`)} ajuda="Vai na nota da compra. O preço em real é para quem tem documento brasileiro; de fora do Brasil, a compra é pela página em inglês, em dólar." />
          {planoAtlas && formasReal && (
            <div className="v-formas-pagar" role="group" aria-label="Como você quer pagar?">
              <span className="v-formas-pagar-t">Como você quer pagar?</span>
              {(['pix', 'boleto', 'cartao'] as const).map((f) => (
                <button key={f} type="button" className="v-forma-pagar" aria-pressed={forma === f} onClick={() => { setForma(f); setParcelas(1) }}>
                  <b>{NOME_FORMA[f]}</b><small>{AJUDA_FORMA[f](ciclo)}</small>
                </button>
              ))}
            </div>
          )}
          {anualNoCartao && (
            <label className="v-parcelas">
              <span>Em quantas vezes?</span>
              <select value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}>
                {opcoesAnual.map((p) => <option key={p.parcelas} value={p.parcelas}>{rotuloParcela(p)}</option>)}
              </select>
            </label>
          )}
          {anualNoCartao && <p className="v-parcelas-nota">{parcelas > 3 ? 'Acima de 3x, com juros de 2% ao mês.' : 'Até 3x sem juros.'} O ano fica pago; ele não renova sozinho.</p>}
          {resumoPlano ? <p className="v-parcelas-nota">{resumoPlano}</p> : <>
          <label className="v-parcelas">
            <span>Em quantas vezes? <small>(no cartão)</small></span>
            <select value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}>
              {opcoesParcelas(tipo).map((p) => <option key={p.parcelas} value={p.parcelas}>{rotuloParcela(p)}</option>)}
            </select>
          </label>
          <p className="v-parcelas-nota">
            {plano.parcelas > 1 ? `${plano.parcelas}x de ${reais(plano.parcela)} — total ${reais(plano.total)}. ` : `À vista: ${reais(plano.total)}. `}
            {plano.temJuros ? 'Acima de 3x, com juros de 2% ao mês.' : 'Até 3x sem juros.'} No Pix, é à vista.
          </p>
          </>}
          <IndicacaoCompra en={en} />
          <label className="v-consent">
            <input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} />
            <span>Li e aceito a <a href={DOCS_LEGAIS.privacidade.caminho} target="_blank" rel="noopener noreferrer">Política de Privacidade</a> e os <a href={DOCS_LEGAIS.termos.caminho} target="_blank" rel="noopener noreferrer">Termos de Uso</a>.</span>
          </label>
          {erro && <p role="alert" className="v-erro">{erro}</p>}
          {blocoConferir}
          {!conferindo && <button type="submit" className="v-acao v-acao--fixa" disabled={indo || !aceito}>{indo ? (vaiPix ? 'Gerando o Pix…' : 'Abrindo o pagamento…') : vaiPix ? <>Gerar o Pix de {dinheiro(valorPix)} <Icone nome="seta" /></> : <>Ir para o pagamento <Icone nome="seta" /></>}</button>}
          <button type="button" className="v-acao v-acao--contorno" onClick={onFechar}>Agora não</button>
        </form>
      </div>
    </div>
  )
}
