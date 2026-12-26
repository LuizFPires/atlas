import { fichaDaTrava, quandoLibera } from './travas'

const agora = new Date(2026, 10, 24, 10, 0) // 24/11/2026 10h (hora local)

test('quando libera: hoje, amanhã ou o dia', () => {
  expect(quandoLibera(new Date(2026, 10, 24, 15, 0).toISOString(), agora)).toBe('hoje às 15h')
  expect(quandoLibera(new Date(2026, 10, 25, 9, 30).toISOString(), agora)).toBe('amanhã às 9h30')
  expect(quandoLibera(new Date(2026, 11, 1, 0, 0).toISOString(), agora)).toBe('dia 1º')
  expect(quandoLibera(new Date(2026, 11, 12, 0, 0).toISOString(), agora)).toBe('dia 12')
  expect(quandoLibera(null, agora)).toBeNull()
})

test('GitHub sem minutos: segue sozinho, conferir aqui é o recomendado e já está ativo; público pede confirmação', () => {
  const f = fichaDaTrava({ id: 1, tipo: 'github-minutos', servico: 'GitHub', liberaEm: new Date(2026, 11, 1).toISOString() }, agora)
  expect(f.precisaDeVoce).toBe(false)
  expect(f.selo).toBe('SEGUINDO SEM O GITHUB')
  expect(f.volta).toBe('GITHUB VOLTA DIA 1º · SOZINHO')
  expect(f.blocos.map((b) => b.rotulo)).toEqual(['O QUE ACONTECEU', 'PASSA SOZINHO?', 'O QUE O ATLAS FAZ'])
  expect(f.opcoes[0]).toMatchObject({ recomendado: true, acao: 'feito' })
  expect(f.opcoes.find((o) => o.acao === 'publico')?.atencao).toBe(true)
})

// Guilherme, 29/11/2026: "ontem falou 24 h, agora jogou para as 15 h". A hora é a que a Vercel informa e pode mudar (a conta
// dela é das últimas 24 h); a tela fala em previsão, nunca em promessa.
test('Vercel no limite: a hora aparece como previsão da Vercel, e o Atlas confere sozinho', () => {
  const f = fichaDaTrava({ id: 2, tipo: 'vercel-limite', servico: 'Vercel', liberaEm: new Date(2026, 10, 25, 9).toISOString() }, agora)
  expect(f.precisaDeVoce).toBe(false)
  expect(f.volta).toBe('PREVISÃO: AMANHÃ ÀS 9H · O ATLAS CONFERE SOZINHO')
  expect(f.titulo).toBe('A Vercel já publicou o máximo por agora. Ela prevê liberar amanhã às 9h.')
  const passa = f.blocos.find((b) => b.rotulo === 'PASSA SOZINHO?')!.texto
  expect(passa).toMatch(/últimas 24 horas/)
  expect(passa).toMatch(/pode mudar/)
  expect(f.blocos.find((b) => b.rotulo === 'O QUE O ATLAS FAZ')!.texto).toMatch(/só a versão principal/)
})

test('Supabase dormindo e conta desligada precisam de você, com o botão certo', () => {
  const s = fichaDaTrava({ id: 3, tipo: 'supabase-dormindo', servico: 'Supabase', liberaEm: null }, agora)
  expect(s.precisaDeVoce).toBe(true)
  expect(s.opcoes[0]).toMatchObject({ recomendado: true, acao: 'site' })
  expect(s.guia?.en).toBe('Restore project')
  const c = fichaDaTrava({ id: 4, tipo: 'conta-desligada', servico: 'Vercel', liberaEm: null }, agora)
  expect(c.precisaDeVoce).toBe(true)
  expect(c.titulo).toMatch(/Vercel/)
  expect(c.opcoes[0]).toMatchObject({ acao: 'ligar' })
})

// Luiz (26/12/2026 06h56): "corrigi o problema deixando o github publico mas a mensagem continuou lá de alerta".
test('projeto público: deixa de ser alerta, diz até quando fica público e não oferece mais as saídas', () => {
  const f = fichaDaTrava({ id: 7, tipo: 'github-minutos', servico: 'GitHub', liberaEm: new Date(2027, 0, 1).toISOString(), publico: true }, new Date(2026, 11, 26, 7))
  expect(f.resolvido).toBe(true)
  expect(f.precisaDeVoce).toBe(false)
  expect(f.seloCurto).toBe('Projeto público até dia 1º')
  expect(f.titulo).not.toMatch(/parou/)
  expect(f.opcoes).toEqual([])
})
