import { act, fireEvent, render, screen } from '@testing-library/react'
import { TemaProvider } from '../tema/tema'
import { TesteGratis } from './TesteGratis'
import type { EstadoTeste, PonteTeste, TelaDoTeste } from './ponte-teste'

const TELAS: TelaDoTeste[] = [
  ...Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, nome: `Celular ${i}`, aparelho: 'celular' as const })),
  ...Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, nome: `Computador ${i}`, aparelho: 'computador' as const })),
]

function ponte(inicial: EstadoTeste = { fase: 'nada' }, extra: Partial<PonteTeste> = {}): PonteTeste & { chamadas: string[] } {
  const chamadas: string[] = []
  let atual = inicial
  return {
    chamadas,
    estado: async () => atual,
    construir: async () => { chamadas.push('construir'); atual = { fase: 'pronto', telas: TELAS }; return atual },
    abrir: async () => { chamadas.push('abrir'); return { local: 'about:blank', rede: 'http://192.168.0.12:5000/abc/' } },
    fechar: async () => { chamadas.push('fechar') },
    comOPlano: async () => [{ id: 'caixa', nome: 'Caixa' }, { id: 'relatorios', nome: 'Relatórios' }],
    completar: async () => null,
    ...extra,
  }
}
const ver = async (p: PonteTeste, mapa = TELAS) => {
  const r = render(<TemaProvider><TesteGratis pasta="obra" ponte={p} telasDoMapa={mapa} diasRestantes={4} onVoltar={() => {}} onComprar={() => {}} /></TemaProvider>)
  await act(async () => {})
  return r
}

test('antes: mostra as 10 telas de celular e as 5 de computador, o que chega com o plano e o botão', async () => {
  await ver(ponte())
  expect(screen.getByRole('heading', { name: 'Veja o seu sistema funcionando' })).toBeInTheDocument()
  expect(screen.getByText('TESTE GRÁTIS · 4 DIAS RESTANTES')).toBeInTheDocument()
  expect(screen.getByText('CELULAR · 10')).toBeInTheDocument()
  expect(screen.getByText('COMPUTADOR · 5')).toBeInTheDocument()
  expect(screen.getByText('Com o plano: Caixa, Relatórios e o que mais a sua ideia pedir.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Fazer funcionar agora →' })).toBeInTheDocument()
})

test('fazer funcionar: constrói e abre o sistema com o QR code do celular e o aviso de experimentar', async () => {
  const p = ponte()
  await ver(p)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Fazer funcionar agora →' })) })
  await act(async () => {})
  expect(p.chamadas).toEqual(['construir', 'abrir'])
  expect(screen.getByTitle('O seu sistema funcionando')).toBeInTheDocument()
  expect(screen.getByText('Aponte a câmera do celular')).toBeInTheDocument()
  expect(screen.getByText(/só para experimentar/)).toBeInTheDocument()
})

test('já pronto: abre direto no sistema funcionando; ao sair, desliga o servidor', async () => {
  const p = ponte({ fase: 'pronto', telas: TELAS })
  const r = await ver(p)
  expect(p.chamadas).toEqual(['abrir'])
  r.unmount()
  expect(p.chamadas).toEqual(['abrir', 'fechar'])
})

test('sem Wi-Fi: diz que o celular precisa da mesma rede, e o computador continua funcionando', async () => {
  await ver(ponte({ fase: 'pronto', telas: TELAS }, { abrir: async () => ({ local: 'about:blank', rede: null }) }))
  expect(screen.getByText(/Ligue este computador ao Wi-Fi/)).toBeInTheDocument()
  expect(screen.getByTitle('O seu sistema funcionando')).toBeInTheDocument()
})

test('erro ao construir: explica e deixa tentar de novo', async () => {
  const p = ponte({ fase: 'nada' }, { construir: async () => { throw new Error('sem-telas') } })
  await ver(p)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Fazer funcionar agora →' })) })
  expect(screen.getByRole('alert')).toHaveTextContent('Ainda não há telas desenhadas para testar.')
  expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
})
