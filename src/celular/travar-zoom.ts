import { useEffect } from 'react'

const TRAVADA = 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no'

/** O app do celular não muda de tamanho com os dedos (Luiz, 02/01/2027): a pinça encolhia a tela e sobrava um vazio em volta.
 *  Só vale enquanto o app está aberto: o site e o Portal continuam com o zoom do navegador. O iPhone ignora parte do viewport,
 *  por isso a pinça também é recusada nos eventos; um dedo só (rolar, arrastar a gaveta) passa. Devolve como desfazer. */
export function travarZoom(doc: Document = document): () => void {
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  const antes = meta?.getAttribute('content') ?? null
  meta?.setAttribute('content', TRAVADA)
  doc.documentElement.classList.add('cel-sem-zoom')
  const recusar = (e: Event) => { if (e.cancelable) e.preventDefault() }
  const doisDedos = (e: TouchEvent) => { if (e.touches.length > 1) recusar(e) }
  const gestos = ['gesturestart', 'gesturechange', 'gestureend']
  for (const g of gestos) doc.addEventListener(g, recusar, { passive: false })
  doc.addEventListener('touchstart', doisDedos, { passive: false })
  doc.addEventListener('touchmove', doisDedos, { passive: false })
  return () => {
    for (const g of gestos) doc.removeEventListener(g, recusar)
    doc.removeEventListener('touchstart', doisDedos)
    doc.removeEventListener('touchmove', doisDedos)
    doc.documentElement.classList.remove('cel-sem-zoom')
    if (meta && antes !== null) meta.setAttribute('content', antes)
  }
}

export const useSemZoom = () => useEffect(() => travarZoom(), [])
