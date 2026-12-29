// Alça das gavetas do celular (Luiz, 09/12/2026, 22h27: "não está funcionando a opção de descer a gaveta, fica travado").
// 28/12/2026 20h57 (print): "não consigo fechar essa gaveta arrastando pelo tracinho". Só uma faixa de 28 px obedecia: o dedo que
// caía um pouco acima ou no título não fazia nada, e o arraste curto e rápido também não. Agora a gaveta inteira obedece: puxa pelo
// tracinho, pelo título ou pelo conteúdo quando ele já está no começo. Passou de 90 px, ou foi rápido, fecha. Tocar na alça também.
import { useEffect, useRef } from 'react'

const LIMITE = 90
const RAPIDO = 0.4 // px por ms

/** O que está debaixo do dedo ainda tem o que rolar para cima (ou é um campo)? Então o gesto é dele, não da gaveta. */
function gestoDoConteudo(alvo: Element | null, gaveta: HTMLElement): boolean {
  if (alvo?.closest('input, textarea, select, iframe, [contenteditable="true"]')) return true
  for (let el = alvo; el && el !== gaveta; el = el.parentElement) if (el.scrollTop > 0) return true
  return false
}

export function Alca({ onFechar }: { onFechar: () => void }) {
  const alca = useRef<HTMLButtonElement>(null)
  const desce = useRef(0)
  const fechar = useRef(onFechar)
  useEffect(() => { fechar.current = onFechar })
  useEffect(() => {
    const g = alca.current?.closest<HTMLElement>('.cel-folha__in')
    if (!g) return
    let inicio: { x: number; y: number; em: number } | null = null
    let puxando = false
    const soltar = () => { inicio = null; puxando = false; g.style.transition = ''; g.style.transform = '' }
    const comeca = (e: TouchEvent) => {
      desce.current = 0
      const t = e.touches[0]
      if (e.touches.length !== 1 || gestoDoConteudo(e.target as Element, g)) { inicio = null; return }
      inicio = { x: t.clientX, y: t.clientY, em: e.timeStamp }
      puxando = !!(e.target as Element).closest('.cel-folha__alca-area')
      if (puxando) g.style.transition = 'none'
    }
    const move = (e: TouchEvent) => {
      if (!inicio) return
      const dy = e.touches[0].clientY - inicio.y
      if (!puxando) {
        const dx = Math.abs(e.touches[0].clientX - inicio.x)
        if (Math.abs(dy) < 6 && dx < 6) return
        // Para cima ou para o lado: é rolagem do conteúdo.
        if (dy < 0 || dx > dy) { inicio = null; return }
        puxando = true
        g.style.transition = 'none'
      }
      if (e.cancelable) e.preventDefault()
      desce.current = Math.max(0, dy)
      g.style.transform = `translateY(${desce.current}px)`
    }
    const termina = (e: TouchEvent) => {
      const fecha = !!inicio && puxando && (desce.current > LIMITE || (desce.current > 24 && desce.current / Math.max(1, e.timeStamp - inicio.em) > RAPIDO))
      soltar()
      if (fecha) fechar.current()
    }
    g.addEventListener('touchstart', comeca, { passive: true })
    g.addEventListener('touchmove', move, { passive: false })
    g.addEventListener('touchend', termina)
    g.addEventListener('touchcancel', soltar)
    return () => {
      g.removeEventListener('touchstart', comeca)
      g.removeEventListener('touchmove', move)
      g.removeEventListener('touchend', termina)
      g.removeEventListener('touchcancel', soltar)
    }
  }, [])
  return (
    <button ref={alca} type="button" className="cel-folha__alca-area" aria-label="Arraste para baixo para fechar" onClick={() => { if (desce.current < 6) onFechar() }}>
      <span className="cel-folha__alca" aria-hidden="true" />
    </button>
  )
}
