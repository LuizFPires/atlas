import { renderHook, waitFor } from '@testing-library/react'
import { useCompletarDoPlano } from './completar-do-plano'
import { criarTesteFixture, type PonteTeste } from './ponte-teste'

// Luiz, 20/12/2026: obra desenhada com 10 + 5 telas enquanto a licença estava marcada como teste; depois virou cortesia,
// sem o sisteminha do teste. As telas que ficaram de fora precisam ser desenhadas sozinhas.
const ponte = (o: Partial<PonteTeste> = {}) => ({ ...criarTesteFixture(), completar: vi.fn(async () => null), ...o })

test('fora do teste, com telas guardadas para o plano e sem o sisteminha: desenha as que faltam, uma vez', async () => {
  const p = ponte()
  const { rerender } = renderHook(({ t }) => useCompletarDoPlano(t, 'obra', p), { initialProps: { t: false as boolean | null } })
  await waitFor(() => expect(p.completar).toHaveBeenCalledWith('obra'))
  rerender({ t: false })
  await new Promise((r) => setTimeout(r, 0))
  expect(p.completar).toHaveBeenCalledTimes(1)
})

test('no teste, sem resposta, sem telas guardadas ou com o sisteminha pronto (a tela de aproveitar cuida): não faz nada', async () => {
  for (const [t, o] of [
    [true, {}],
    [null, {}],
    [false, { comOPlano: async () => [] }],
    [false, { estado: async () => ({ fase: 'pronto', telas: [] }) }],
  ] as const) {
    const p = ponte(o as Partial<PonteTeste>)
    renderHook(() => useCompletarDoPlano(t, 'obra', p))
    await new Promise((r) => setTimeout(r, 0))
    expect(p.completar).not.toHaveBeenCalled()
  }
})
