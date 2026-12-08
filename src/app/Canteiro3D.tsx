import { useEffect, useRef, useState } from 'react'
import canteiroImagem from '../assets/canteiro-3d.jpg'
import { enderecoCanteiroSeguro } from './ponte-painel'

/**
 * Canteiro 3D do painel (F09). SEMPRE 3D, nunca 2D.
 *  - Com o canteiro vivo (servidor local do kit, .claude/canteiro/server.cjs, em 127.0.0.1): mostra a CENA REAL (cena3d.js, Three.js)
 *    num iframe com sandbox. A cena é o código do próprio kit e só conversa com o servidor local; sem `allow-top-navigation`,
 *    `allow-forms`, `allow-popups`. O endereço passa por `enderecoCanteiroSeguro` (só http://127.0.0.1:<porta>).
 *  - Sem canteiro vivo (modo fixture/CI, que não empacota Electron): a imagem 3D de apoio do protótipo.
 * O canteiro do kit abre em 3D (`modo=3d`); o botão 2D dele fica fora do alcance do cliente neste painel (pendência de /entregar:
 * um modo "só 3D" no canteiro).
 */
/** Ficha de um agente que a cena manda (Luiz, 08/12/2026: abre numa gaveta à direita, não espremida dentro do cartão). */
type FichaAgente = { k: string; nome: string; cor: string; agora: string; resumo: string; obra: string; sistema: string; quando: string; junto: { k: string; nome: string }[] }
const txt = (v: unknown, max = 600) => (typeof v === 'string' ? v.slice(0, max) : '')
function lerFicha(v: unknown): FichaAgente | null {
  if (!v || typeof v !== 'object') return null
  const f = v as Record<string, unknown>
  if (!txt(f.k) || !txt(f.nome)) return null
  const cor = /^#[0-9a-f]{3,8}$/i.test(txt(f.cor)) ? txt(f.cor) : '#c6f135'
  const junto = Array.isArray(f.junto) ? f.junto.flatMap((j) => (j && typeof j === 'object' && txt((j as Record<string, unknown>).k, 40) && txt((j as Record<string, unknown>).nome, 80) ? [{ k: txt((j as Record<string, unknown>).k, 40), nome: txt((j as Record<string, unknown>).nome, 80) }] : [])).slice(0, 8) : []
  return { k: txt(f.k, 40), nome: txt(f.nome, 80), cor, agora: txt(f.agora, 200), resumo: txt(f.resumo), obra: txt(f.obra), sistema: txt(f.sistema), quando: txt(f.quando), junto }
}

function Gaveta({ ficha, onFechar, onOutro }: { ficha: FichaAgente; onFechar: () => void; onOutro: (k: string) => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])
  return (
    <div className="at-pn__gaveta-fundo" onClick={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <aside className="at-pn__gaveta" role="dialog" aria-modal="true" aria-label={ficha.nome}>
        <header className="at-pn__gaveta-topo">
          <span className="at-pn__gaveta-cap" style={{ background: ficha.cor }} aria-hidden="true" />
          <span className="at-pn__gaveta-quem"><b>{ficha.nome}</b><small>{ficha.agora}</small></span>
          <button type="button" className="at-pn__gaveta-fechar" aria-label="Fechar" onClick={onFechar}>×</button>
        </header>
        <div className="at-pn__gaveta-corpo">
          {ficha.resumo && <p className="at-pn__gaveta-resumo">{ficha.resumo}</p>}
          {ficha.obra && <section className="at-pn__gaveta-bloco"><small>NA OBRA DE VERDADE</small><p>{ficha.obra}</p></section>}
          {ficha.sistema && <section className="at-pn__gaveta-bloco"><small>NO SEU SISTEMA</small><p>{ficha.sistema}</p></section>}
          {ficha.quando && <section className="at-pn__gaveta-bloco"><small>QUANDO ENTRA EM CAMPO</small><p>{ficha.quando}</p></section>}
          {ficha.junto.length > 0 && (
            <div className="at-pn__gaveta-junto"><small>TRABALHA JUNTO COM</small>
              <div>{ficha.junto.map((j) => <button key={j.k} type="button" onClick={() => onOutro(j.k)}>{j.nome}</button>)}</div>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}

export function Canteiro3D({ endereco, pct, balao }: { endereco: string | null; pct: number; balao?: { quem: string; texto: string; nivel: string } | null }) {
  const seguro = enderecoCanteiroSeguro(endereco)
  const quadro = useRef<HTMLIFrameElement>(null)
  const [ficha, setFicha] = useState<FichaAgente | null>(null)
  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      if (!quadro.current || e.source !== quadro.current.contentWindow) return // só a cena deste cartão
      const d = e.data as { tipo?: unknown; ficha?: unknown } | null
      if (d?.tipo !== 'atlas-canteiro-ficha') return
      const f = lerFicha(d.ficha)
      if (f) setFicha(f)
    }
    window.addEventListener('message', ouvir)
    return () => window.removeEventListener('message', ouvir)
  }, [])
  const origem = seguro ? new URL(seguro).origin : null
  const pedirOutro = (k: string) => { if (origem) quadro.current?.contentWindow?.postMessage({ tipo: 'atlas-canteiro-abrir', k }, origem) }
  const src = seguro ? `${seguro}${seguro.includes('?') ? '&' : '?'}modo=3d&baloes=0&cena=1` : null // M43: só a cena do prédio (cena=1), sem os painéis nem os balões técnicos do kit (baloes=0)
  return (
    <div className="at-pn__canteiro" data-fonte={src ? 'cena-real' : 'imagem'}>
      {src ? (
        <iframe ref={quadro} className="at-pn__cena" title="Canteiro em 3D: o prédio da obra subindo, com a equipe de agentes trabalhando ao redor" src={src} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />
      ) : (
        <img className="at-pn__cena" src={canteiroImagem} alt="Canteiro em 3D: o prédio da obra subindo, com a equipe de agentes trabalhando ao redor" data-pct={pct} />
      )}
      {/* M41: o balão do canteiro diz a mesma frase do momento (trabalhando, esperando, precisa de você, com defeito). */}
      {balao && <div className={`at-pn__balao at-pn__balao--${balao.nivel}`} role="note" aria-label="O que está acontecendo no canteiro"><b>{balao.quem}</b>{balao.texto}</div>}
      <span className="at-pn__canteiro-rotulo">CANTEIRO 3D · ARRASTE PARA GIRAR</span>
      <span className="at-pn__canteiro-legenda">O prédio sobe a cada tarefa aprovada pelo inspetor de qualidade.</span>
      {ficha && <Gaveta ficha={ficha} onFechar={() => setFicha(null)} onOutro={pedirOutro} />}
    </div>
  )
}
