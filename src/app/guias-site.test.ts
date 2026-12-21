import { guiaSupabasePlano } from './guias-site'

// Luiz (21/12/2026 17h48): mudar o plano do Supabase pelo passo a passo, com o site dentro do Atlas.
test('guia do plano do Supabase: site dentro do Atlas, sem preço escrito (o Supabase mostra), e o Atlas nunca vê o cartão', () => {
  const g = guiaSupabasePlano()
  expect(g.onde).toBe('site')
  expect(g.site).toBe('supabase-plano')
  expect(g.passos.some((p) => p.botao === 'Change subscription plan')).toBe(true)
  expect(g.passos.map((p) => p.texto).join(' ')).toMatch(/nunca vê o cartão/)
  expect(g.passos.map((p) => p.texto).join(' ')).not.toMatch(/\$|R\$|US\$/)
})
