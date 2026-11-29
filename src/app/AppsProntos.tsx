// M82 — "Apps prontos" no menu do Atlas (Luiz, 28/11/2026). O preço só aparece aqui dentro, onde se compra:
// R$ 590 / US$ 590 cada, pagamento único; no anual, Team leva 1 e Master leva 2 sem pagar. O app que é seu vira uma obra sua.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Bolinha, CampoFalado } from '../ui'
import { prateleira as CATALOGO, ROTULO_FORMATO } from '../web/conteudo'
import { dinheiro } from '../web/planos'
import { textoDaTrava } from './explicar-trava'
import type { PonteAppsProntos, SegmentoApp, SituacaoApps } from './apps-prontos'
import './apps-prontos.css'

interface Props {
  apps: PonteAppsProntos
  abrirPagamento: (url: string) => Promise<void>
  /** O app já é seu: montar como obra (pasta nova em Atlas/Obras) com o nome do negócio. */
  onMontar?: (segmento: SegmentoApp, nome: string) => Promise<string | void>
  /** Só para o administrador do Atlas: mandar uma obra (construída aqui, antes de ir ao ar) para a prateleira. */
  prateleira?: { obras: () => Promise<string[]>; enviar: (pasta: string, segmento: SegmentoApp) => Promise<{ arquivos: number }> }
}

/** A frase do servidor (já em português de leigo) aparece como veio; código interno passa pela explicação das travas. */
const frase = (e: unknown, oQue: string) => { const m = e instanceof Error ? e.message : ''; return /\s/.test(m) ? m : textoDaTrava(e, oQue) }

const ESPERA_MS = 5000
const ESPERA_MAX = 120 // ~10 minutos conferindo se o pagamento passou

export function AppsProntos({ apps, abrirPagamento, onMontar, prateleira }: Props) {
  const [s, setS] = useState<SituacaoApps | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [aviso, setAviso] = useState('')
  const [pagando, setPagando] = useState<SegmentoApp | null>(null)
  const [ocupado, setOcupado] = useState<SegmentoApp | null>(null)
  const [montando, setMontando] = useState<{ seg: SegmentoApp; nome: string; indo: boolean } | null>(null)
  const vivo = useRef(true)

  const ler = useCallback(() => apps.situacao().then((x) => { if (vivo.current) { setS(x); setFalhou(false) } }, () => { if (vivo.current) setFalhou(true) }), [apps])
  useEffect(() => { vivo.current = true; void ler(); return () => { vivo.current = false } }, [ler])

  // Depois de abrir o pagamento: confere de tempos em tempos até o app aparecer como seu.
  useEffect(() => {
    if (!pagando) return
    let n = 0
    const t = setInterval(() => {
      n += 1
      void apps.situacao().then((x) => {
        if (!vivo.current) return
        setS(x)
        if (x.meus.some((m) => m.segmento === pagando)) { setPagando(null); setAviso('Pagamento confirmado: o app já é seu.') }
      }, () => {})
      if (n >= ESPERA_MAX) setPagando(null)
    }, ESPERA_MS)
    return () => clearInterval(t)
  }, [pagando, apps])

  const pegar = async (seg: SegmentoApp) => {
    setAviso(''); setOcupado(seg)
    try { setS(await apps.pegar(seg)) } catch (e) { setAviso(frase(e, 'Não deu certo agora. Tente de novo em instantes.')) } finally { setOcupado(null) }
  }
  const comprar = async (seg: SegmentoApp) => {
    setAviso(''); setOcupado(seg)
    try {
      await abrirPagamento(await apps.comprar(seg))
      setPagando(seg)
      setAviso('A página de pagamento abriu no seu navegador. Quando o pagamento passar, o app aparece aqui como seu. Pode continuar usando o Atlas enquanto isso.')
    } catch (e) { setAviso(frase(e, 'Não consegui abrir a página de pagamento. Tente de novo em instantes.')) } finally { setOcupado(null) }
  }

  const montar = async () => {
    if (!montando || !onMontar || !montando.nome.trim() || montando.indo) return
    setAviso(''); setMontando({ ...montando, indo: true })
    try {
      const recado = await onMontar(montando.seg, montando.nome.trim())
      if (vivo.current && recado) { setAviso(recado); setMontando(null); return }
    } catch (e) { setAviso(frase(e, 'Não consegui montar agora. Tente de novo em instantes.')) }
    if (vivo.current) setMontando((m) => (m ? { ...m, indo: false } : m))
  }

  if (falhou && !s) {
    return (
      <main className="at-prontos">
        <h1>Apps prontos</h1>
        <p className="at-prontos__txt">Não consegui falar com o servidor do Atlas agora. Confira a internet e tente de novo.</p>
        <button type="button" className="at-prontos__acao" onClick={() => void ler()}>Tentar de novo</button>
      </main>
    )
  }
  if (!s) return <main className="at-prontos"><h1>Apps prontos</h1><p role="status" className="at-prontos__txt">Abrindo…</p></main>

  const en = s.moeda === 'usd'
  const preco = dinheiro(s.valor, en)
  const faltaPegar = Math.max(0, s.inclusos - s.inclusos_usados)
  const meu = (seg: SegmentoApp) => s.meus.some((m) => m.segmento === seg)
  // Sem a lista (servidor antigo), todos contam como disponíveis; o servidor recusa de novo se não estiver.
  const pronto = (seg: SegmentoApp) => !s.disponiveis || s.disponiveis.includes(seg)

  return (
    <main className="at-prontos">
      <h1>Apps prontos</h1>
      <p className="at-prontos__txt">Comece com um app já feito para o seu ramo, com o seu nome. Ele é seu: depois você muda o que quiser, só conversando com o Atlas.</p>
      <p className="at-prontos__plano">
        {s.inclusos > 0
          ? `O seu plano inclui ${s.inclusos === 1 ? '1 app pronto' : `${s.inclusos} apps prontos`}. ${faltaPegar > 0 ? `Falta pegar ${faltaPegar}.` : 'Você já pegou. Os próximos são comprados aqui mesmo.'}`
          : `Cada app pronto custa ${preco}, pagos uma vez. No plano anual do Team e do Master, apps prontos vêm inclusos.`}
      </p>
      {aviso && <p role="status" className="at-prontos__aviso">{aviso}</p>}
      <div className="at-prontos__grade">
        {CATALOGO.map((x) => {
          const seg = x.segmento as SegmentoApp
          return (
            <section key={seg} className={`at-prontos__card${meu(seg) ? ' at-prontos__card--meu' : ''}`}>
              <Bolinha icone={x.icone} tamanho={44} />
              <h2>{x.nome}</h2>
              <span className="at-prontos__formato">{ROTULO_FORMATO.pt[x.formato]}</span>
              <p>{x.txt}</p>
              {meu(seg) ? (
                <>
                  <span className="at-prontos__selo">É SEU</span>
                  {onMontar && montando?.seg !== seg && <button type="button" className="at-prontos__acao" onClick={() => setMontando({ seg, nome: '', indo: false })} aria-label={`Montar como obra: ${x.nome}`}>Montar como obra</button>}
                  {montando?.seg === seg && (
                    <form className="at-prontos__montar" onSubmit={(e) => { e.preventDefault(); void montar() }}>
                      <CampoFalado rotulo="Como se chama o seu negócio?" valor={montando.nome} onChange={(v) => setMontando({ ...montando, nome: v })} placeholder={`Ex.: ${x.nome} do Zé`} />
                      <button type="submit" className="at-prontos__acao" disabled={!montando.nome.trim() || montando.indo}>{montando.indo ? 'Montando…' : 'Montar'}</button>
                    </form>
                  )}
                </>
              ) : !pronto(seg) ? (
                <span className="at-prontos__selo at-prontos__selo--breve">EM BREVE</span>
              ) : faltaPegar > 0 ? (
                <button type="button" className="at-prontos__acao" disabled={ocupado !== null} onClick={() => void pegar(seg)} aria-label={`Pegar o meu: ${x.nome}`}>Pegar o meu (incluso)</button>
              ) : (
                <button type="button" className="at-prontos__acao at-prontos__acao--compra" disabled={ocupado !== null || pagando === seg} onClick={() => void comprar(seg)} aria-label={`Comprar por ${preco}: ${x.nome}`}>{pagando === seg ? 'Esperando o pagamento…' : `Comprar por ${preco}`}</button>
              )}
            </section>
          )
        })}
      </div>
      <p className="at-prontos__nota"><b>Como chega:</b> o app vem construído e pronto para usar na sua empresa, ainda fora do ar. Colocar no ar é com você, com as suas contas (endereço na internet, app no celular, nas lojas): o Atlas guia cada passo, como em qualquer obra.</p>
      {s.admin && prateleira && <EnvioPrateleira prateleira={prateleira} />}
      <p className="at-prontos__nota"><b>Uma coisa justa de dizer:</b> cada app pronto é de uma empresa só, a sua. Dividir o acesso é dividir os mesmos dados (clientes, vendas, agenda) com quem usar junto.</p>
    </main>
  )
}

/** Só o administrador: a obra construída no Atlas (até antes de ir ao ar) vai para a prateleira. */
function EnvioPrateleira({ prateleira }: { prateleira: NonNullable<Props['prateleira']> }) {
  const [obras, setObras] = useState<string[]>([])
  const [pasta, setPasta] = useState('')
  const [seg, setSeg] = useState<SegmentoApp | ''>('')
  const [estado, setEstado] = useState<{ indo: boolean; recado: string }>({ indo: false, recado: '' })
  useEffect(() => { let vivo = true; void prateleira.obras().then((o) => { if (vivo) setObras(o) }, () => {}); return () => { vivo = false } }, [prateleira])
  const enviar = async () => {
    if (!pasta || !seg || estado.indo) return
    setEstado({ indo: true, recado: 'Mandando os arquivos da obra…' })
    try {
      const r = await prateleira.enviar(pasta, seg)
      setEstado({ indo: false, recado: `Pronto: ${r.arquivos} arquivos na prateleira. Quem comprar este app recebe esta versão.` })
    } catch (e) { setEstado({ indo: false, recado: frase(e, 'Não consegui mandar agora.') }) }
  }
  return (
    <section className="at-prontos__envio" aria-label="Mandar uma obra para a prateleira">
      <h2>Mandar uma obra para a prateleira</h2>
      <p>Só você vê isto. Construa o app no Atlas até antes de colocar no ar e mande aqui: quem comprar recebe esta obra e coloca no ar com as contas dele.</p>
      <div className="at-prontos__envio-linha">
        <label>Obra<select value={pasta} onChange={(e) => setPasta(e.target.value)}><option value="">Escolha</option>{obras.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
        <label>Ramo na prateleira<select value={seg} onChange={(e) => setSeg(e.target.value as SegmentoApp)}><option value="">Escolha</option>{CATALOGO.map((x) => <option key={x.segmento} value={x.segmento}>{x.nome}</option>)}</select></label>
        <button type="button" className="at-prontos__acao at-prontos__acao--compra" disabled={!pasta || !seg || estado.indo} onClick={() => void enviar()}>Mandar para a prateleira</button>
      </div>
      {estado.recado && <p role="status">{estado.recado}</p>}
    </section>
  )
}
