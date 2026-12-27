// Aprovar tela por tela (protótipo aprovado pelo Luiz em 26/12/2026 09h16): "ele precisa aprovar ou não cada tela. E precisa poder
// navegar estilo carrossel entre essas duplas de telas". Hoje × Como vai ficar, setas, "Aprovar esta tela" ou "Quero diferente".
// No fim, o Atlas redesenha só o que ele pediu diferente; com tudo aprovado, "Pode construir".
// A regra que não pode falhar: "Hoje" só aparece com a FOTO do sistema construído. Tela nova, conversa e desenho dizem o que são.
import { type ReactNode, type UIEvent, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone, Microfone, useVoz } from '../ui'
import { textoDaTrava } from './explicar-trava'
import { textoDaObra } from './ponte-cota'
import type { DecisaoTela, PreviaPosObra } from './ponte-posobra'
import { SANDBOX_PREVIEW } from './ponte-prototipo'
import { type Quadro, quandoTirada, telasParaVer } from './telas-para-ver'
import './carrossel-telas.css'

const SEM_FOTO: Record<string, string> = {
  'sem-sistema': 'o sistema ainda não tem uma versão que abra neste computador',
  'sem-navegador': 'o Atlas não achou um navegador (Chrome ou Edge) neste computador',
  'nao-fotografou': 'o Atlas abriu o sistema, mas não conseguiu chegar nessas telas',
}
/** Até aqui os nomes cabem numa linha; com mais telas, viram uma lista que abre num botão (Luiz, 26/12/2026 16h16). */
const CABEM = 5
const TAMANHO = { celular: { l: 390, a: 844 }, computador: { l: 1280, a: 800 } } as const
/** O desenho em HTML, no tamanho de verdade do aparelho, reduzido para caber no quadro (iframe sem script). */
function Desenho({ doc, aparelho, titulo }: { doc: string; aparelho: 'celular' | 'computador'; titulo: string }) {
  const { l, a } = TAMANHO[aparelho]
  const ref = useRef<HTMLDivElement>(null)
  const [escala, setEscala] = useState(aparelho === 'celular' ? 0.8 : 0.45)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    // Cabe inteiro no quadro, em largura e altura (nunca menor que a metade: aí o quadro rola).
    const o = new ResizeObserver(() => { if (el.clientWidth > 0) setEscala(Math.min(1, (el.clientWidth - 4) / l, el.clientHeight > 0 ? Math.max(0.5, (el.clientHeight - 4) / a) : 1)) })
    o.observe(el)
    return () => o.disconnect()
  }, [l, a])
  return <div ref={ref} className="at-apv__moldura"><div className="at-apv__desenho" style={{ width: Math.round(l * escala), height: Math.round(a * escala) }}><iframe title={titulo} sandbox={SANDBOX_PREVIEW} srcDoc={doc} referrerPolicy="no-referrer" tabIndex={-1} style={{ width: l, height: a, transform: `scale(${escala})` }} /></div></div>
}

interface Props {
  /** O pedido (ex.: "Conversa do FIO entendida pelo Claude"). */
  pedido: string
  previa: PreviaPosObra
  decisoes: Record<string, DecisaoTela>
  /** Pedido já aprovado (ou só para olhar): sem os botões de decidir. */
  soVer?: boolean
  onDecidir: (tela: string, decisao: 'aprovada' | 'ajustar', quer?: string) => Promise<void>
  /** Tudo aprovado: aprova o pedido. Com "Quero diferente": manda redesenhar só essas. */
  onConcluir: (acao: 'construir' | 'redesenhar') => Promise<void>
  onFechar: () => void
}

export function CarrosselTelas({ pedido, previa, decisoes, soVer = false, onDecidir, onConcluir, onFechar }: Props) {
  const telas = telasParaVer(previa)
  const n = telas.length
  // Depois de redesenhar, começa na primeira que falta decidir (as aprovadas ficam guardadas).
  const [i, setI] = useState(() => { const k = telas.findIndex((t) => !decisoes[t.id]); return k < 0 ? 0 : k })
  const [fim, setFim] = useState(false)
  const [pedindo, setPedindo] = useState(false)
  const [texto, setTexto] = useState('')
  const [falta, setFalta] = useState(false)
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  const [vista, setVista] = useState<'ambos' | 'antes' | 'depois'>('ambos')
  const [lista, setLista] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  const { gravando, alternar } = useVoz((falado) => { setTexto((t) => [t, falado].filter(Boolean).join(' ')); setFalta(false) })
  const ir = (k: number) => { if (k < 0 || k >= n) return; setI(k); setFim(false); setLista(false); setPedindo(false); setTexto(''); setFalta(false); setErro('') }
  const teclas = useRef<(e: KeyboardEvent) => void>(() => {})
  useEffect(() => {
    teclas.current = (e) => {
      if (e.key === 'Escape') { if (lista) setLista(false); else onFechar(); return }
      if (fim || (e.target instanceof HTMLElement && /^(TEXTAREA|INPUT)$/.test(e.target.tagName))) return
      if (e.key === 'ArrowLeft') ir(i - 1)
      if (e.key === 'ArrowRight') ir(i + 1)
    }
  })
  useEffect(() => {
    const f = (e: KeyboardEvent) => teclas.current(e)
    window.addEventListener('keydown', f)
    caixa.current?.focus()
    return () => window.removeEventListener('keydown', f)
  }, [])
  const t = telas[Math.min(i, n - 1)]
  if (!t) return null
  const valem = telas.map((x) => decisoes[x.id]?.d)
  const ok = valem.filter((d) => d === 'aprovada').length
  const dif = valem.filter((d) => d === 'ajustar').length
  const real = previa.real
  const agir = async (fn: () => Promise<void>, depois?: () => void) => {
    if (indo) return
    setIndo(true); setErro('')
    try { await fn(); depois?.() } catch (e) { setErro(textoDaTrava(e, 'Não deu certo desta vez. Tente de novo.')) } finally { setIndo(false) }
  }
  const seguir = () => {
    setPedindo(false); setTexto(''); setFalta(false)
    for (let d = 1; d < n; d++) { const k = (i + d) % n; if (!decisoes[telas[k].id]) { setI(k); return } }
    setFim(true)
  }
  const decidir = (d: 'aprovada' | 'ajustar', quer?: string) => void agir(() => onDecidir(t.id, d, quer), seguir)
  const pedirDiferente = () => { const d = decisoes[t.id]; setTexto(d?.d === 'ajustar' ? d.quer : ''); setPedindo(true) }
  // Rolar uma foto rola a outra: a mudança pode estar mais embaixo, e a comparação é sempre do mesmo pedaço.
  const juntas = (e: UIEvent<HTMLDivElement>) => { for (const x of caixa.current?.querySelectorAll<HTMLDivElement>('.at-apv__foto') ?? []) if (x !== e.currentTarget && Math.abs(x.scrollTop - e.currentTarget.scrollTop) > 1) x.scrollTop = e.currentTarget.scrollTop }
  const quadro = (q: Quadro, titulo: string): ReactNode => !q ? <p className="at-apv__vazio">Não consegui mostrar esta tela.</p>
    : 'img' in q ? <div className={`at-apv__foto at-apv__foto--${t.aparelho}`} tabIndex={0} onScroll={juntas} role="group" aria-label={`${titulo}: role para ver a tela toda`}><img src={q.img} alt={titulo} /></div>
      : <Desenho doc={q.doc} aparelho={t.aparelho} titulo={titulo} />
  const quando = quandoTirada(t.tiradaEm)
  const nome = textoDaObra(t.nome, 60)
  const esquerda = t.tipo === 'nova'
    ? <div className="at-apv__sem"><b>Esta tela ainda não existe</b><span>Ela será criada nesta mudança.</span></div>
    : t.tipo === 'conversa'
      ? <div className="at-apv__sem"><b>É uma conversa, não uma tela do sistema</b><span>O Atlas não consegue fotografar a conversa de hoje. Ao lado, um exemplo de como ela vai ser.</span></div>
      : quadro(t.antes, t.tipo === 'desenho' ? `${nome}: desenho anterior` : `${nome}: foto de hoje`)
  const rotuloAntes = t.tipo === 'desenho' ? 'Desenho anterior' : 'Hoje'
  const notaAntes = t.tipo === 'desenho' ? 'Não é foto do seu sistema' : t.tipo === 'existe' ? `Foto do seu sistema${quando ? `, ${quando}` : ''}${real?.amostra ? '. Nomes e números de exemplo' : ''}` : ''
  const temPar = t.tipo === 'existe' || t.tipo === 'desenho'
  return createPortal(
    <div ref={caixa} tabIndex={-1} className="at-apv" role="dialog" aria-modal="true" aria-label={`${textoDaObra(pedido, 80)}: ver tela por tela`}>
      <header className="at-apv__topo">
        <div>
          <span className="at-apv__pedido">{textoDaObra(pedido, 80)}</span>
          <h2 aria-live="polite">{fim ? 'Você viu todas as telas' : <>Tela {i + 1} de {n}: {nome}</>}</h2>
        </div>
        {!soVer && <span className="at-apv__placar">{ok} {ok === 1 ? 'aprovada' : 'aprovadas'} · {dif} para ajustar · {n - ok - dif} para ver</span>}
        {n > CABEM && <button type="button" className="at-apv__sec" aria-expanded={lista} aria-label={`Ver a lista das ${n} telas`} onClick={() => setLista((v) => !v)}>Todas as telas</button>}
        <button type="button" className="at-apv__sec" onClick={onFechar}>Fechar</button>
      </header>
      {n > CABEM && !soVer && <div className="at-apv__andou" role="progressbar" aria-label="Telas que você já decidiu" aria-valuemin={0} aria-valuemax={n} aria-valuenow={ok + dif}><i style={{ width: `${(ok / n) * 100}%` }} /><i className="at-apv__andou-dif" style={{ width: `${(dif / n) * 100}%` }} /></div>}
      {lista && <div className="at-apv__fundo" onClick={() => setLista(false)} />}
      {n > 1 && (n <= CABEM || lista) && (
        <div className={n > CABEM ? 'at-apv__lista' : 'at-apv__abas'} role="group" aria-label="Telas desta mudança">
          {telas.map((x, k) => {
            const d = decisoes[x.id]?.d
            return <button key={x.id} type="button" ref={lista && k === i ? (el) => el?.scrollIntoView?.({ block: 'center' }) : undefined} className={`at-apv__aba${k === i && !fim ? ' at-apv__aba--agora' : ''}${d ? ` at-apv__aba--${d}` : ''}`} aria-current={k === i && !fim ? 'true' : undefined} onClick={() => ir(k)}><i aria-hidden="true" />{n > CABEM && <span className="at-apv__num">{k + 1}</span>}<span>{textoDaObra(x.nome, 60)}</span>{!soVer && <small>{d === 'aprovada' ? 'aprovada' : d === 'ajustar' ? 'ajustar' : 'ver'}</small>}</button>
          })}
        </div>
      )}
      {!fim && <>
        {temPar && <div className="at-apv__barra">
          <div className="at-apv__vistas" role="group" aria-label="O que mostrar">
            {(['ambos', 'antes', 'depois'] as const).map((v) => <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)}>{v === 'ambos' ? 'Lado a lado' : v === 'antes' ? `Só ${rotuloAntes.toLowerCase()}` : 'Só como vai ficar'}</button>)}
          </div>
          {previa.semFoto && t.tipo === 'desenho' && <p className="at-apv__aviso">Não consegui fotografar o seu sistema: {SEM_FOTO[previa.semFoto] ?? SEM_FOTO['nao-fotografou']}. Por isso a comparação é entre dois desenhos.</p>}
        </div>}
        <div className="at-apv__palco">
          <button type="button" className="at-apv__seta" aria-label="Tela anterior" disabled={i === 0} onClick={() => ir(i - 1)}><Icone nome="seta-esquerda" tamanho={24} /></button>
          <div key={t.id} className={`at-apv__par${t.aparelho === 'celular' ? ' at-apv__par--celular' : ''}${temPar && vista !== 'ambos' ? ' at-apv__par--um' : ''}`}>
            {!(temPar && vista === 'depois') && <figure><figcaption><b>{rotuloAntes}</b>{notaAntes && <span>{notaAntes}</span>}</figcaption>{esquerda}</figure>}
            {!(temPar && vista === 'antes') && <figure className="at-apv__depois"><figcaption><b>Como vai ficar</b><span>Desenho. Nada foi construído ainda</span></figcaption>{quadro(t.depois, `${nome}: como vai ficar`)}</figure>}
          </div>
          <button type="button" className="at-apv__seta" aria-label="Próxima tela" disabled={i === n - 1} onClick={() => ir(i + 1)}><Icone nome="seta" tamanho={24} /></button>
        </div>
        <footer className="at-apv__pe">
          {t.naoSaiu && <p className="at-apv__aviso">O desenho novo desta tela não saiu. Este é o de antes: conte de outro jeito o que você quer diferente.</p>}
          {t.muda && <p><b>O que muda aqui:</b> {textoDaObra(t.muda, 300)}</p>}
          {i === n - 1 && !!real?.faltaram.length && <p className="at-apv__aviso">Não consegui fotografar: {real.faltaram.map((x) => textoDaObra(x, 40)).join(', ')}. O Atlas constrói como combinado, e você confere antes de publicar.</p>}
          {soVer ? null : pedindo ? (
            <div className="at-apv__ajuste">
              <label htmlFor="at-apv-quer">O que você quer diferente nesta tela?</label>
              <div><textarea id="at-apv-quer" rows={3} autoFocus value={texto} disabled={indo} onChange={(e) => { setTexto(e.target.value); setFalta(false) }} /><Microfone gravando={gravando} onAlternar={alternar} /></div>
              {falta && <span role="alert" className="at-apv__erro">Conte o que você quer diferente nesta tela.</span>}
              <div className="at-apv__acoes">
                <button type="button" className="at-apv__ok" disabled={indo} onClick={() => { if (texto.trim()) decidir('ajustar', texto.trim()); else setFalta(true) }}>{n > 1 ? 'Guardar e continuar' : 'Guardar'}</button>
                <button type="button" className="at-apv__sec" disabled={indo} onClick={() => setPedindo(false)}>Voltar</button>
              </div>
            </div>
          ) : (
            <div className="at-apv__acoes">
              <button type="button" className="at-apv__ok" disabled={indo} onClick={() => decidir('aprovada')}>Aprovar esta tela</button>
              <button type="button" className="at-apv__sec" disabled={indo} onClick={pedirDiferente}>Quero diferente</button>
              {decisoes[t.id]?.d === 'ajustar' && <span>Você pediu: “{textoDaObra((decisoes[t.id] as { quer: string }).quer, 300)}”</span>}
              {ok + dif === n && <button type="button" className="at-apv__sec" onClick={() => setFim(true)}>Ir para o fim</button>}
            </div>
          )}
        </footer>
      </>}
      {fim && (
        <section className="at-apv__fim" aria-label="Resumo">
          <h3>{dif ? <>O Atlas vai redesenhar {dif} {dif === 1 ? 'tela' : 'telas'}</> : n === 1 ? 'A tela está aprovada' : <>As {n} telas estão aprovadas</>}</h3>
          <p>{dif ? (ok ? 'As que você aprovou ficam guardadas. Você só vai ver de novo as que pediu diferente.' : 'Quando o desenho novo ficar pronto, o Atlas avisa.') : 'O Atlas constrói exatamente assim. O sistema no ar só muda quando você publicar.'}</p>
          <div className="at-apv__acoes">
            <button type="button" className="at-apv__ok" disabled={indo} onClick={() => void agir(() => onConcluir(dif ? 'redesenhar' : 'construir'))}>{indo ? 'Um instante…' : dif ? 'Redesenhar' : 'Pode construir'}</button>
            <button type="button" className="at-apv__sec" disabled={indo} onClick={() => ir(0)}>Rever as telas</button>
          </div>
        </section>
      )}
      {erro && <p className="at-apv__erro" role="alert">{erro}</p>}
    </div>,
    document.body,
  )
}
