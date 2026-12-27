import { expect, test, vi } from 'vitest'
import { publicarDeNovo } from './publicar-de-novo'

// Luiz (26/12/2026 21h45, FIO): "cliquei em publicar" e nada começou: com a última tentativa em erro, o clique só abria o erro velho.
const erro = { fase: 'erro' as const, nome: 'meu-fio' }
test('a última tentativa deu erro: Publicar agora tenta de novo de verdade', async () => {
  const publicarAgora = vi.fn(async () => {}); const iniciar = vi.fn(async () => {})
  expect(await publicarDeNovo(erro, { publicarAgora, iniciar })).toBe(true)
  expect(publicarAgora).toHaveBeenCalledWith('meu-fio', undefined); expect(iniciar).not.toHaveBeenCalled()
})
test('erro na primeira vez (nunca foi ao ar): começa pelo Colocar no ar; escolher só algumas ainda não dá', async () => {
  const publicarAgora = vi.fn(async () => { throw new Error('Error invoking remote method: Error: sem-publicacao') }); const iniciar = vi.fn(async () => {})
  expect(await publicarDeNovo(erro, { publicarAgora, iniciar })).toBe(true); expect(iniciar).toHaveBeenCalledWith('meu-fio')
  await expect(publicarDeNovo(erro, { publicarAgora, iniciar }, ['p1'])).rejects.toThrow('sem-publicacao'); expect(iniciar).toHaveBeenCalledTimes(1)
})
test('já no ar: publica; outro erro sobe para a tela; publicando ou nunca publicada: só abre a tela', async () => {
  const publicarAgora = vi.fn(async () => {}); const iniciar = vi.fn(async () => {})
  expect(await publicarDeNovo({ fase: 'noar', nome: 'a' }, { publicarAgora, iniciar }, ['p1'])).toBe(true); expect(publicarAgora).toHaveBeenCalledWith('a', ['p1'])
  await expect(publicarDeNovo(erro, { publicarAgora: async () => { throw new Error('acao-em-andamento') }, iniciar })).rejects.toThrow('acao-em-andamento')
  for (const fase of ['parado', 'rodando', 'corrigindo'] as const) expect(await publicarDeNovo({ fase, nome: 'a' }, { publicarAgora, iniciar })).toBe(false)
  expect(await publicarDeNovo({ fase: 'erro', nome: null }, { publicarAgora, iniciar })).toBe(false); expect(iniciar).not.toHaveBeenCalled()
})
