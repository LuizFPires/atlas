import { useEffect, useRef } from 'react'
import type { PonteTeste } from './ponte-teste'

/**
 * Luiz, 20/12/2026: uma obra começada enquanto a licença estava no teste grátis ficou com 10 + 5 telas, e o resto do mapa ficou
 * guardado para o plano. Se a licença deixou de ser teste e a obra NÃO tem o sisteminha do teste (aí quem cuida é a tela
 * "Vamos aproveitar"), as telas que faltam são desenhadas sozinhas, uma vez por obra nesta sessão.
 */
export function useCompletarDoPlano(testeGratis: boolean | null, pasta: string | null, ponte: PonteTeste | null) {
  const feitas = useRef(new Set<string>())
  useEffect(() => {
    if (testeGratis !== false || !pasta || !ponte || feitas.current.has(pasta)) return
    let vivo = true
    void (async () => {
      const e = await ponte.estado(pasta).catch(() => null)
      if (!vivo || !e || e.fase === 'pronto') return
      const resto = await ponte.comOPlano(pasta).catch(() => [])
      if (!vivo || !resto.length || feitas.current.has(pasta)) return
      feitas.current.add(pasta)
      await ponte.completar(pasta).catch(() => { feitas.current.delete(pasta) })
    })()
    return () => { vivo = false }
  }, [testeGratis, pasta, ponte])
}
