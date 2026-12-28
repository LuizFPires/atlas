import { LIMITES, MIN, criarSentinela, semRelogio, type Observacao } from './sinais'

const base: Observacao = { agora: 1_000_000, tela: 'ligar-github', papel: 'passo', alerta: '', conteudo: 'Ligue o GitHub', interagiu: 1_000_000 }

test('parado num passo por 3 minutos: percebe uma vez só, enquanto a pessoa não voltar', () => {
  const s = criarSentinela()
  expect(s.observar(base)).toBeNull()
  expect(s.observar({ ...base, agora: base.agora + 2 * MIN, conteudo: 'Ligue o GitHub' })).toBeNull()
  expect(s.observar({ ...base, agora: base.agora + 3 * MIN })).toEqual({ tipo: 'parado', tela: 'ligar-github' })
  expect(s.observar({ ...base, agora: base.agora + 90 * MIN })).toBeNull()
  // voltou a mexer e parou de novo: percebe outra vez
  expect(s.observar({ ...base, agora: base.agora + 95 * MIN, interagiu: base.agora + 91 * MIN })).toMatchObject({ tipo: 'parado' })
})
test('tela de olhar não é passo: parada não incomoda ninguém', () => {
  const s = criarSentinela()
  s.observar({ ...base, papel: 'livre', tela: 'obra' })
  expect(s.observar({ ...base, papel: 'livre', tela: 'obra', agora: base.agora + 60 * MIN })).toBeNull()
})
test('publicação sem andar por 8 minutos (caso do Igor): o relógio mudando não conta como andar; a porcentagem conta', () => {
  const p = { ...base, tela: 'publicar', papel: 'espera' as const, conteudo: 'ETAPA 1 DE 7 · 0% FALTAM ~10 MIN 19:27' }
  const s = criarSentinela()
  s.observar(p)
  expect(s.observar({ ...p, agora: p.agora + 5 * MIN, conteudo: 'ETAPA 1 DE 7 · 0% FALTAM ~8 MIN 19:32' })).toBeNull()
  expect(s.observar({ ...p, agora: p.agora + 8 * MIN, conteudo: 'ETAPA 1 DE 7 · 0% FALTAM ~7 MIN 19:35' })).toEqual({ tipo: 'espera-longa', tela: 'publicar' })
  const t = criarSentinela()
  t.observar(p)
  t.observar({ ...p, agora: p.agora + 5 * MIN, conteudo: 'ETAPA 1 DE 7 · 12% FALTAM' })
  expect(t.observar({ ...p, agora: p.agora + 9 * MIN, conteudo: 'ETAPA 1 DE 7 · 12% FALTAM' })).toBeNull()
})
test('erro que volta, ou que fica 45 segundos na tela', () => {
  const s = criarSentinela()
  s.observar({ ...base, papel: 'livre' })
  expect(s.observar({ ...base, papel: 'livre', alerta: 'Não consegui ligar', agora: base.agora + 1000 })).toBeNull()
  s.observar({ ...base, papel: 'livre', agora: base.agora + 5000 })
  expect(s.observar({ ...base, papel: 'livre', alerta: 'Não consegui ligar', agora: base.agora + 9000 })).toEqual({ tipo: 'erro-repetido', tela: 'ligar-github', detalhe: 'Não consegui ligar' })
  const t = criarSentinela()
  t.observar({ ...base, alerta: 'Falhou' })
  expect(t.observar({ ...base, alerta: 'Falhou', agora: base.agora + LIMITES.erroParado })).toMatchObject({ tipo: 'erro-parado' })
})
test('mesmo botão três vezes sem a tela mudar', () => {
  const s = criarSentinela()
  s.observar(base)
  expect(s.clicou('Já fiz isso', base.agora + 1000)).toBeNull()
  expect(s.clicou('Já fiz isso', base.agora + 5000)).toBeNull()
  expect(s.clicou('Já fiz isso', base.agora + 9000)).toEqual({ tipo: 'clique-sem-efeito', tela: 'ligar-github', detalhe: 'Já fiz isso' })
  const t = criarSentinela()
  t.observar(base); t.clicou('Próximo', base.agora + 1); t.observar({ ...base, agora: base.agora + 2, conteudo: 'outra coisa' })
  t.clicou('Próximo', base.agora + 3); expect(t.clicou('Próximo', base.agora + 4)).toBeNull()
})
test('entrou três vezes na mesma tela em 5 minutos', () => {
  const s = criarSentinela()
  let r = null
  for (let i = 0; i < 5; i++) r = s.observar({ ...base, agora: base.agora + i * 20_000, interagiu: base.agora + i * 20_000, tela: i % 2 ? 'obra' : 'ligar-github', papel: i % 2 ? 'livre' : 'passo' })
  expect(r).toMatchObject({ tipo: 'vai-e-volta' })
})
test('"Agora não" cala esta tela por uma hora', () => {
  const s = criarSentinela()
  s.observar(base); s.calar(base.agora)
  expect(s.observar({ ...base, agora: base.agora + 5 * MIN })).toBeNull()
})
test('olhando o tempo todo: a ronda só acontece com a pessoa usando e algo novo na tela; no outro ajuste, nunca', () => {
  const o = (m: number, conteudo: string, mexeu = m, nivel: 'sempre' | 'sinais' = 'sempre') => ({ ...base, papel: 'livre' as const, tela: 'obra', agora: base.agora + m * MIN, interagiu: base.agora + mexeu * MIN, conteudo, nivel })
  const s = criarSentinela()
  s.observar(o(0, 'a'))
  expect(s.observar(o(20, 'b'))).toMatchObject({ tipo: 'ronda' })
  expect(s.observar(o(45, 'b'))).toBeNull()
  expect(s.observar(o(70, 'c', 45))).toBeNull()
  const t = criarSentinela()
  t.observar(o(0, 'a', 0, 'sinais')); expect(t.observar(o(60, 'b', 60, 'sinais'))).toBeNull()
})
test('semRelogio guarda a porcentagem', () => { expect(semRelogio('0% há 3 min 19:20')).toBe('0%') })
