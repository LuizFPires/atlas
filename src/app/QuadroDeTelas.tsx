// O quadro negro do protótipo (P4, aprovado pelo Luiz em 24/11/2026: "dashboard gigante, como se fosse um grande quadro negro").
// Todas as telas lado a lado, em tamanho real reduzido, numeradas. Tocar no número marca a tela para o pedido ("TELA 2");
// tocar na tela abre o sistema em tela cheia a partir dela (o Play). O HTML de cada tela só vive em iframe com sandbox vazio.
import { useEffect, useRef, useState } from 'react'
import { Icone } from '../ui'
import { aparelhoDaTela, montarSrcDoc, SANDBOX_PREVIEW, type TelaDesenhada } from './ponte-prototipo'
import { ALTURA_CELULAR, ALTURA_COMPUTADOR, LARGURA_CELULAR, LARGURA_COMPUTADOR } from './tamanhos-tela'

export const ZOOMS = [0.3, 0.4, 0.55, 0.75, 1] as const

interface Props {
  telas: TelaDesenhada[]
  /** Tela marcada para o pedido (o número aceso). */
  marcada: string | null
  onMarcar: (id: string | null) => void
  onUsar: (id: string) => void
  /** Luiz, 18/12/2026: a chave celular ↔ computador mora no topo do protótipo; mandado aqui, o quadro não mostra as abas. */
  aparelho?: 'celular' | 'computador'
  /** Luiz, 18/12/2026 (apontar e falar): com a tela marcada, o toque num pedaço dela avisa qual foi ("cartão \"Votorantim\""). */
  onApontar?: (telaId: string, pedaco: string | null) => void
  /** Acha o pedaço tocado (troca nos testes: o jsdom não tem elementFromPoint). */
  localizar?: LocalizarPedaco
}

export interface PedacoAchado { tipo: string; texto: string; ret: { x: number; y: number; w: number; h: number } }
export type LocalizarPedaco = (frame: HTMLIFrameElement | null, x: number, y: number) => PedacoAchado | null

const ROTULO_TIPO = (tipo: string) => (tipo === 'cartão' ? 'ESTE CARTÃO' : tipo === 'campo' ? 'ESTE CAMPO' : tipo === 'botão' ? 'ESTE BOTÃO' : tipo === 'imagem' ? 'ESTA IMAGEM' : tipo === 'título' ? 'ESTE TÍTULO' : tipo === 'link' ? 'ESTE LINK' : tipo === 'item' ? 'ESTE ITEM' : 'ESTE PEDAÇO')
/** O texto de um pedaço com espaço entre as partes (textContent cola "Votorantim" em "R$ 4.320"). */
const textoDe = (e: Element) => { const partes: string[] = []; const w = e.ownerDocument.createTreeWalker(e, 4); for (let n = w.nextNode(); n; n = w.nextNode()) partes.push(n.textContent ?? ''); return partes.join(' ') }
const curto = (t: string) => { const x = t.replace(/\s+/g, ' ').trim(); return x.length > 40 ? `${x.slice(0, 39)}…` : x }

/** Dá nome ao pedaço tocado: sobe até um botão, campo, link, item ou cartão e pega o texto dele (curto). Regra fixa, sem IA. */
export function descreverPedaco(alvo: Element): { tipo: string; texto: string } {
  const tag = (e: Element) => e.tagName.toLowerCase()
  const pedaco = alvo.closest('button, [role="button"], a, input, textarea, select, label, li, tr, img, svg, h1, h2, h3, h4, h5, h6') as Element | null
  const doCampo = (e: Element) => (e.getAttribute('aria-label') || e.getAttribute('placeholder') || (e as HTMLInputElement).value || '').trim()
  if (pedaco) {
    const t = tag(pedaco)
    const tipo = t === 'button' || pedaco.getAttribute('role') === 'button' ? 'botão' : t === 'a' ? 'link' : t === 'input' || t === 'textarea' || t === 'select' ? 'campo' : t === 'li' || t === 'tr' ? 'item' : t === 'img' || t === 'svg' ? 'imagem' : t === 'label' ? 'campo' : 'título'
    const texto = tipo === 'campo' && t !== 'label' ? doCampo(pedaco) : tipo === 'imagem' ? (pedaco.getAttribute('alt') ?? '') : textoDe(pedaco)
    return { tipo, texto: curto(texto) }
  }
  // Sem nada disso: o menor bloco com classe de cartão ou com pouco texto em volta.
  for (let e: Element | null = alvo, i = 0; e && i < 5; e = e.parentElement, i++) {
    const cls = typeof e.className === 'string' ? e.className : ''
    if (/(^|[\s_-])(card|cd|cartao|item|linha|tile|box)([\s_-]|$)/i.test(cls)) return { tipo: 'cartão', texto: curto(textoDe(e)) }
  }
  return { tipo: 'trecho', texto: curto(textoDe(alvo)) }
}

/** O jeito de verdade: a cópia da tela marcada abre sem script e com a mesma origem, só para o Atlas achar o pedaço no ponto. */
const localizarNaTela: LocalizarPedaco = (frame, x, y) => {
  const doc = frame?.contentDocument
  const el = doc?.elementFromPoint?.(x, y)
  if (!el || el === doc?.body || el === doc?.documentElement) return null
  const r = el.closest('button, [role="button"], a, input, textarea, select, label, li, tr, img, svg, h1, h2, h3, h4, h5, h6')?.getBoundingClientRect() ?? el.getBoundingClientRect()
  return { ...descreverPedaco(el), ret: { x: r.left, y: r.top, w: r.width, h: r.height } }
}

/** Quais telas estão perto da área visível (Luiz, 24/11/2026: o protótipo cresce além de 40 telas e "não pode travar").
 *  Só essas viram iframe; as outras ficam como um aparelho vazio com o nome. Sem IntersectionObserver: todas. */
function useTelasVisiveis(ids: string[]) {
  const temIO = typeof IntersectionObserver !== 'undefined'
  const [visiveis, setVisiveis] = useState<Set<string>>(() => new Set())
  const io = useRef<IntersectionObserver | null>(null)
  const els = useRef(new Map<string, Element>())
  useEffect(() => {
    if (!temIO) return
    const o = new IntersectionObserver((entradas) => {
      setVisiveis((antes) => {
        const prox = new Set(antes)
        for (const e of entradas) { const id = (e.target as HTMLElement).dataset.tela; if (!id) continue; if (e.isIntersecting) prox.add(id); else prox.delete(id) }
        return prox
      })
    }, { rootMargin: '1200px' })
    io.current = o
    for (const el of els.current.values()) o.observe(el)
    return () => { o.disconnect(); io.current = null }
  }, [temIO])
  const guardar = (id: string) => (el: HTMLDivElement | null) => {
    const antigo = els.current.get(id)
    if (antigo && antigo !== el) io.current?.unobserve(antigo)
    if (el) { els.current.set(id, el); io.current?.observe(el) } else els.current.delete(id)
  }
  return { visivel: (id: string) => !temIO || visiveis.has(id), guardar, total: ids.length }
}

/** Aro do iPhone (em px da tela de 390): vidro preto em volta e o raio do canto da tela. */
const BORDA = 14
const RAIO = 50

export function QuadroDeTelas({ telas, marcada, onMarcar, onUsar, aparelho, onApontar, localizar = localizarNaTela }: Props) {
  const [apontado, setApontado] = useState<{ id: string; p: PedacoAchado } | null>(null)
  const frameMarcado = useRef<HTMLIFrameElement | null>(null)
  const [z, setZ] = useState(1) // índice em ZOOMS: começa em 40%
  const zoom = ZOOMS[z]
  // Luiz (03/12/2026): celular e computador misturados se sobrepunham no "Ver todas". Com os dois, uma aba para cada;
  // a tela guarda o número de sempre (o do protótipo inteiro), para o "TELA 41" do pedido continuar o mesmo.
  const numeradas = telas.map((t, i) => ({ t, n: i + 1, pc: aparelhoDaTela(t) === 'computador' }))
  const nPc = numeradas.filter((x) => x.pc).length
  const nCel = numeradas.length - nPc
  const dosDois = nPc > 0 && nCel > 0
  const [aba, setAba] = useState<'celular' | 'computador' | null>(null)
  const abaVista = aparelho ?? aba ?? (nPc > nCel ? 'computador' : 'celular')
  const vistas = dosDois ? numeradas.filter((x) => x.pc === (abaVista === 'computador')) : numeradas
  const soPc = vistas.length > 0 && vistas.every((x) => x.pc)
  const { visivel, guardar } = useTelasVisiveis(telas.map((t) => t.id))
  // "Ver todas" (P4 aprovado): o quadro ocupa a janela inteira, as telas em grade, no menor tamanho.
  const [cheia, setCheia] = useState(false)
  const zAntes = useRef(1)
  const abrirCheia = () => { zAntes.current = z; setZ(0); setCheia(true) }
  const fecharCheia = () => { setCheia(false); setZ(zAntes.current) }
  useEffect(() => {
    if (!cheia) return
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('.at-play')) return // com o Play aberto, o Esc é dele
      setCheia(false); setZ(zAntes.current)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [cheia])
  // Luiz, 20/12/2026 14h18: setas nas duas pontas do quadro, para passar as telas sem precisar da barra de rolagem.
  const quadro = useRef<HTMLElement>(null)
  const passar = (lado: 1 | -1) => { const q = quadro.current; if (q) q.scrollBy({ left: lado * Math.max(240, (q.clientWidth || 800) * 0.8), behavior: 'smooth' }) }
  return (
    <div className="at-quadro-envolta">
    {!cheia && <button type="button" className="at-quadro__seta at-quadro__seta--esq" aria-label="Telas anteriores" onClick={() => passar(-1)}><Icone nome="seta-esquerda" tamanho={22} /></button>}
    {!cheia && <button type="button" className="at-quadro__seta at-quadro__seta--dir" aria-label="Próximas telas" onClick={() => passar(1)}><Icone nome="seta" tamanho={22} /></button>}
    <section ref={quadro} className={`at-quadro at-quadro--vidro${cheia ? ' at-quadro--cheia' : ''}`} aria-label={cheia ? 'Todas as telas do protótipo' : 'Quadro de telas'}
      {...(cheia ? { role: 'dialog', 'aria-modal': true } : {})}>
      {/* Luiz (03/12/2026): zoom à esquerda e as abas Celular / Computador no canto de cima à direita, na mesma linha. */}
      <div className="at-quadro__topo">
      <div className="at-quadro__zoom at-quadro__zoom--vidro" role="group" aria-label="Tamanho das telas">
        <button type="button" aria-label="Diminuir" disabled={z === 0} onClick={() => setZ((v) => Math.max(0, v - 1))}><Icone nome="zoom-menos" tamanho={16} /></button>
        <span role="status" aria-label="Zoom do quadro">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Aumentar" disabled={z === ZOOMS.length - 1} onClick={() => setZ((v) => Math.min(ZOOMS.length - 1, v + 1))}><Icone nome="zoom-mais" tamanho={16} /></button>
        {cheia
          ? <button type="button" className="at-quadro__todas" aria-label="Fechar a tela cheia" title="Fechar (Esc)" onClick={fecharCheia}><Icone nome="x" tamanho={16} /><span>Fechar</span></button>
          : <button type="button" className="at-quadro__todas" aria-label="Ver todas as telas em tela cheia" title="Ver todas as telas em tela cheia" onClick={abrirCheia}><span>Ver todas</span></button>}
        {cheia && <em className="at-quadro__conta">{vistas.length} {vistas.length === 1 ? 'tela' : 'telas'}</em>}
      </div>
      {dosDois && !aparelho && (
        <div className="at-proto__abas-vivo at-quadro__abas" role="tablist" aria-label="Telas por aparelho">
          {(['celular', 'computador'] as const).map((a) => (
            <button key={a} type="button" role="tab" aria-selected={a === abaVista} className={`at-proto__aparelho ${a === abaVista ? 'at-proto__aparelho--on' : ''}`} onClick={() => setAba(a)}>
              <Icone nome={a === 'celular' ? 'celular' : 'computador'} tamanho={18} />
              <span>{a === 'celular' ? `Celular · ${nCel}` : `Computador · ${nPc}`}</span>
            </button>
          ))}
        </div>
      )}
      </div>
      <ol className="at-quadro__palco" style={{ ["--col" as string]: `${Math.round(soPc ? LARGURA_COMPUTADOR * zoom : LARGURA_CELULAR * zoom + 2 * (BORDA * zoom + 4))}px` }}>
        {vistas.map(({ t, n, pc }) => {
          const i = n - 1
          const w = pc ? LARGURA_COMPUTADOR : LARGURA_CELULAR
          const h = pc ? ALTURA_COMPUTADOR : ALTURA_CELULAR
          const perto = visivel(t.id)
          const doc = perto ? montarSrcDoc(t.html) : null
          const on = marcada === t.id
          return (
            <li key={t.id} className="at-quadro__item" style={{ width: pc ? w * zoom : w * zoom + 2 * (BORDA * zoom + 4) }}>
              <button type="button" className={`at-quadro__num${on ? ' at-quadro__num--on' : ''}`} aria-label={`Tela ${i + 1} · ${t.nome}`} aria-pressed={on}
                onClick={() => onMarcar(on ? null : t.id)} title="Marcar esta tela para pedir uma mudança">
                <b>{i + 1}</b><span>{t.nome}</span>
              </button>
              {/* Luiz (29/11/2026): iPhone de verdade, um aro só: borda de titânio, vidro preto, ilha dinâmica, botões laterais. */}
              <div className={pc ? 'at-quadro__semaro' : 'at-quadro__iphone'} style={pc ? undefined : ({ '--borda': `${BORDA * zoom + 3}px`, '--raio': `${RAIO * zoom}px` } as React.CSSProperties)}>
              <div ref={guardar(t.id)} data-tela={t.id} className={`at-quadro__moldura${pc ? ' at-quadro__moldura--pc' : ''}${on ? ' at-quadro__moldura--on' : ''}`} style={{ width: w * zoom, height: h * zoom }}>
                  {!perto
                    ? <div className="at-quadro__longe" aria-hidden="true"><span>{i + 1}</span></div>
                    : doc === null
                    ? <div className="at-proto__seguro" role="img" aria-label="Tela grande demais para mostrar">Tela grande demais para mostrar aqui.</div>
                    : <iframe title={`Tela ${i + 1}: ${t.nome}`} ref={on && onApontar ? frameMarcado : undefined}
                        // Só a tela marcada, para apontar: sem script (a CSP também barra) e com a mesma origem, para o Atlas achar o pedaço.
                        sandbox={on && onApontar ? 'allow-same-origin' : SANDBOX_PREVIEW} srcDoc={doc} referrerPolicy="no-referrer" tabIndex={-1}
                        style={{ width: w, height: h, transform: `scale(${zoom})` }} />}
                  {on && onApontar
                    ? <button type="button" className="at-quadro__abrir at-quadro__apontar" aria-label={`Apontar um pedaço da tela ${i + 1}`} title="Toque num pedaço da tela para dizer exatamente o que mudar"
                        onClick={(e) => {
                          const caixa = e.currentTarget.getBoundingClientRect()
                          const p = localizar(frameMarcado.current, (e.clientX - caixa.left) / zoom, (e.clientY - caixa.top) / zoom)
                          setApontado(p ? { id: t.id, p } : null)
                          onApontar(t.id, p ? `${p.tipo}${p.texto ? ` "${p.texto}"` : ''}` : null)
                        }} />
                    : <button type="button" className="at-quadro__abrir" aria-label={`Usar o sistema a partir da tela ${i + 1}`} onClick={() => onUsar(t.id)} />}
                  {on && apontado && apontado.id === t.id && (
                    <span className="at-quadro__pedaco" aria-hidden="true" style={{ left: apontado.p.ret.x * zoom - 3, top: apontado.p.ret.y * zoom - 3, width: apontado.p.ret.w * zoom + 6, height: apontado.p.ret.h * zoom + 6 }}>
                      <b>{ROTULO_TIPO(apontado.p.tipo)}</b>
                    </span>
                  )}
                </div>
              </div>
              {t.origem && <em className="at-proto__origem">VEIO DA ABA {t.origem.toLocaleUpperCase('pt-BR')}</em>}
            </li>
          )
        })}
      </ol>
    </section>
    </div>
  )
}
