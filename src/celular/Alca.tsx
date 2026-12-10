// Alça das gavetas do celular (Luiz, 09/12/2026, 22h27: "não está funcionando a opção de descer a gaveta, fica travado").
// Arrastar para baixo leva a gaveta junto; passou de 90 px, fecha. Tocar também fecha. Só mexe na própria gaveta (.cel-folha__in).
import { useRef } from 'react'

const LIMITE = 90

export function Alca({ onFechar }: { onFechar: () => void }) {
  const inicio = useRef<number | null>(null)
  const desce = useRef(0)
  const gaveta = (el: HTMLElement) => el.closest<HTMLElement>('.cel-folha__in')
  return (
    <button
      type="button"
      className="cel-folha__alca-area"
      aria-label="Arraste para baixo para fechar"
      onClick={() => { if (desce.current < 6) onFechar() }}
      onTouchStart={(e) => { inicio.current = e.touches[0]?.clientY ?? null; desce.current = 0; const g = gaveta(e.currentTarget); if (g) g.style.transition = 'none' }}
      onTouchMove={(e) => {
        if (inicio.current == null) return
        desce.current = Math.max(0, (e.touches[0]?.clientY ?? inicio.current) - inicio.current)
        const g = gaveta(e.currentTarget)
        if (g) g.style.transform = `translateY(${desce.current}px)`
      }}
      onTouchEnd={(e) => {
        const g = gaveta(e.currentTarget)
        const fecha = desce.current > LIMITE
        inicio.current = null
        if (g) { g.style.transition = ''; g.style.transform = '' }
        if (fecha) onFechar()
      }}
    >
      <span className="cel-folha__alca" aria-hidden="true" />
    </button>
  )
}
