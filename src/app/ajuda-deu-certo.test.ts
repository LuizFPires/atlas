// Luiz, 11/12/2026 06h15: "quando o usuário clicar aqui 'fiz, deu certo' o ATLAS já tinha que voltar construindo a obra".
import { expect, test, vi } from 'vitest'
import { voltarAObraDepoisDeResolver } from './ajuda-deu-certo'
import type { EstadoObra, PontePainel } from './ponte-painel'

const painel = (e: Partial<EstadoObra>) => ({ ler: vi.fn(async () => ({ pct: 0, agora: [], pausadaPorVoce: false, parada: null, ...e }) as unknown as EstadoObra), continuar: vi.fn(async () => {}) }) as unknown as PontePainel & { continuar: ReturnType<typeof vi.fn> }

test('obra parada (ninguém trabalhando, sem pausa): religa na hora e diz que voltou', async () => {
  const p = painel({})
  expect(await voltarAObraDepoisDeResolver(p, 'talkin')).toMatch(/A obra já voltou a trabalhar/)
  expect(p.continuar).toHaveBeenCalledWith('talkin')
})

test('obra já trabalhando: não mexe', async () => {
  const p = painel({ agora: [{ quem: 'Mestre de obras' }] as never })
  expect(await voltarAObraDepoisDeResolver(p, 'talkin')).toBeNull()
  expect(p.continuar).not.toHaveBeenCalled()
})

test('obra pausada por você ou pronta: não religa sozinho', async () => {
  const pausada = painel({ pausadaPorVoce: true })
  expect(await voltarAObraDepoisDeResolver(pausada, 'talkin')).toBeNull()
  const pronta = painel({ pct: 100 })
  expect(await voltarAObraDepoisDeResolver(pronta, 'talkin')).toBeNull()
  expect(pausada.continuar).not.toHaveBeenCalled(); expect(pronta.continuar).not.toHaveBeenCalled()
})

test('não conseguiu religar: explica o motivo sem lançar', async () => {
  const p = painel({}); p.continuar.mockRejectedValueOnce(new Error('claude-nao-logado'))
  expect(await voltarAObraDepoisDeResolver(p, 'talkin')).toMatch(/^Ainda não consegui religar a obra/)
})

test('obra com uma pergunta aberta: não diz que voltou; manda para a escolha', async () => {
  const p = painel({ vigia: { situacao: 'precisa-voce', opcoes: [{ rotulo: 'A' }] } } as never)
  expect(await voltarAObraDepoisDeResolver(p, 'fio')).toMatch(/ainda espera a sua escolha/)
  expect(p.continuar).not.toHaveBeenCalled()
})
