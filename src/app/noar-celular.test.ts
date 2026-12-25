// Luiz (25/12/2026 13h36, FIO): o celular mostrou "Colocar no ar" com o sistema no ar, porque o endereço chegou vazio.
import { noArParaCelular } from './noar-celular'
import type { EstadoNoAr } from './ponte-no-ar'

const base = { fase: 'noar', nome: 'meu-fio', passos: [], achados: [], endereco: '', erro: null, avisos: [] } as unknown as EstadoNoAr

test('no ar sem endereço: o endereço sai do nome da Vercel', () => {
  expect(noArParaCelular(base).endereco).toBe('https://meu-fio.vercel.app')
})

test('no ar com endereço: fica o endereço de verdade; fora do ar, sem endereço inventado', () => {
  expect(noArParaCelular({ ...base, endereco: 'https://outro.vercel.app' }).endereco).toBe('https://outro.vercel.app')
  expect(noArParaCelular({ ...base, fase: 'parado', endereco: null }).endereco).toBeNull()
})
