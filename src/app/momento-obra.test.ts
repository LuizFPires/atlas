import { momentoDaObra } from './momento-obra'
import type { EstadoObra } from './ponte-painel'

// M41 (protótipo O1–O4 aprovado pelo Luiz em 24/11/2026): a obra nunca fica no escuro. Em qualquer situação há um selo (4 estados),
// uma frase do que está acontecendo e pelo menos uma ação.
const AGORA = new Date('2026-11-24T15:00:00.000Z')
const base: EstadoObra = {
  pct: 64.37, tarefas: 20, feitas: 12, etapa: { n: 4, nome: 'Relatórios' }, etapas: [], restante: null, previsao: null,
  agora: [{ sigla: 'IM', quem: 'Equipe de execução', oque: 'Escrevendo o código', tom: 'ativo' }],
  pausadaPorVoce: false, parada: null, etapaPronta: null, temTeste: true, vigia: null, sinal: '2026-11-24T14:59:48.000Z',
}

test('trabalhando: o que está fazendo agora e o último sinal medido pelo Atlas', () => {
  const m = momentoDaObra(base, 'andando', AGORA)
  expect(m.nivel).toBe('trabalhando')
  expect(m.selo).toBe('Trabalhando')
  expect(m.titulo).toBe('Escrevendo o código')
  expect(m.sinal).toBe('Último sinal há 12 s')
  expect(m.acoes).toContain('diario')
})

test('esperando a cota: hora de volta, quanto falta e os planos do Claude como opção', () => {
  const m = momentoDaObra({ ...base, agora: [], parada: 'cota', voltaEm: '2026-11-24T18:12:00.000Z' }, 'cota', AGORA)
  expect(m.nivel).toBe('esperando')
  expect(m.selo).toBe('Esperando')
  expect(m.rotulo).toBe('PAROU · NÃO É ERRO')
  expect(m.titulo).toMatch(/^A cota do seu plano do Claude acabou\. A obra volta sozinha às \d\d:\d\d\.$/)
  expect(m.texto).toMatch(/Faltam 3 h 12 min/)
  expect(m.acoes).toEqual(['planos', 'esperar'])
})

test('esperando a cota sem a hora de volta: diz que volta sozinha quando renovar', () => {
  const m = momentoDaObra({ ...base, agora: [], parada: 'cota' }, 'cota', AGORA)
  expect(m.titulo).toBe('A cota do seu plano do Claude acabou. A obra volta sozinha quando a cota renovar.')
})

// Caso do Matheus (02/12/2026): com o Atlas já tentando sozinho, cada "Tentar agora" zerava a contagem e gastava a cota à toa.
test('vigia tentando: esperando, com a hora da próxima tentativa e SEM "Tentar agora" (o Atlas já está tentando)', () => {
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'A linha parou.', proximaEm: '2026-11-24T15:02:00.000Z' } }, 'andando', AGORA)
  expect(m.nivel).toBe('esperando')
  expect(m.titulo).toBe('A obra parou sozinha. O Atlas já está cuidando disso.')
  expect(m.texto).toMatch(/tentativa 1 de 3/)
  expect(m.acoes).toEqual(['ajuda', 'diario']) // 08/12/2026: nunca só o diário
})

test('pedido da linha à pessoa: precisa de você, com a fala e a conta certa', () => {
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'A obra está esperando uma coisa que só você pode fazer.', fala: 'Ligue o Supabase.', conta: 'Supabase' } }, 'andando', AGORA)
  expect(m.nivel).toBe('precisa')
  expect(m.selo).toBe('Precisa de você')
  expect(m.fala).toBe('Ligue o Supabase.')
  expect(m.acoes).toEqual(['contas', 'ajuda'])
})

test('desistiu depois das tentativas: com defeito (nunca culpa o cliente) e a Ajuda primeiro', () => {
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'precisa-voce', tentativa: 3, de: 3, motivo: 'A linha parou com um erro.' } }, 'andando', AGORA)
  expect(m.nivel).toBe('defeito')
  expect(m.selo).toBe('Com defeito')
  expect(m.rotulo).toBe('O CLAUDE VIU UM PROBLEMA · O ATLAS TENTOU 3 VEZES')
  expect(m.titulo).toBe('O Claude viu um problema que a obra não resolveu sozinha.')
  expect(m.acoes).toEqual(['ajuda', 'tentar', 'diario'])
})

test('etapa pronta no passo a passo: precisa de você (o OK)', () => {
  const m = momentoDaObra({ ...base, agora: [], etapaPronta: { n: 4, nome: 'Relatórios' } }, 'espera-ok', AGORA)
  expect(m.nivel).toBe('precisa')
  expect(m.acoes).toEqual(['teste', 'ok'])
})

test('ninguém trabalhando sem motivo conhecido: nunca em silêncio, sempre com "Tentar agora"', () => {
  const m = momentoDaObra({ ...base, agora: [], sinal: null }, 'andando', AGORA)
  expect(m.nivel).toBe('esperando')
  expect(m.titulo).toBe('Ninguém trabalhando agora.')
  expect(m.acoes[0]).toBe('tentar')
})

test('pausada por você e obra pronta', () => {
  expect(momentoDaObra({ ...base, agora: [], pausadaPorVoce: true }, 'pausada', AGORA)).toMatchObject({ nivel: 'pausada', selo: 'Pausada por você', acoes: ['continuar'] })
  expect(momentoDaObra({ ...base, pct: 100, agora: [] }, 'concluida', AGORA)).toMatchObject({ nivel: 'pronta', selo: 'Obra concluída' })
})

test('com defeito: as 10 conferências do diagnóstico vão para a faixa', () => {
  const checagens = [{ nome: 'Internet', ok: true }, { nome: 'Trabalho da etapa', ok: false, dica: 'O teste falhou.' }]
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'precisa-voce', tentativa: 3, de: 3, motivo: 'Erro.', checagens } }, 'andando', AGORA)
  expect(m.checagens).toEqual(checagens)
})

// Guilherme (02/12/2026): "enquanto ele estiver tentando corrigir, some essa mensagem de erro da tela; ela fica ali o tempo todo
// e parece que não está tentando a correção". Com a equipe trabalhando de novo, o aviso antigo do vigia não manda na tela.
test('vigia ainda marcando "com defeito", mas a equipe voltou a trabalhar: mostra trabalhando, sem o erro', () => {
  const m = momentoDaObra({ ...base, vigia: { situacao: 'precisa-voce', tentativa: 3, de: 3, motivo: 'A Vercel recusou publicar.' } }, 'andando', AGORA)
  expect(m.nivel).toBe('trabalhando')
  expect(m.titulo).toBe('Escrevendo o código')
  expect(`${m.titulo} ${m.texto}`).not.toMatch(/Vercel|parou|defeito/i)
})

test('vigia "tentando" com a equipe já trabalhando: trabalhando', () => {
  const m = momentoDaObra({ ...base, vigia: { situacao: 'tentando', tentativa: 1, de: 3, motivo: 'A linha parou.', proximaEm: '2026-11-24T15:02:00.000Z' } }, 'andando', AGORA)
  expect(m.nivel).toBe('trabalhando')
})

test('escolha pendente (opções) continua aparecendo mesmo com alguém na obra', () => {
  const m = momentoDaObra({ ...base, vigia: { situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'x', opcoes: [{ rotulo: 'A', explica: 'a', recomendada: true }] } }, 'andando', AGORA)
  expect(m.rotulo).toBe('ESCOLHA COMO SEGUIR')
})

// Luiz (03/12/2026, tela do Guilherme): "quando uma obra parar, o Atlas precisa ser explícito com o usuário da causa".
test('parou e o Atlas vai tentar de novo: diz a causa (o que a linha disse) e quando tenta de novo', () => {
  const fala = 'Os testes da etapa M25 falharam três vezes no mesmo ponto: a tela de entrar não abre.'
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'tentando', tentativa: 1, de: 3, motivo: 'A linha parou.', proximaEm: '2026-11-24T15:05:00.000Z', fala } }, 'andando', AGORA)
  expect(m.rotulo).toBe('O CLAUDE VIU UM PROBLEMA')
  expect(m.titulo).toBe('O Claude viu um problema. O motivo está abaixo.')
  expect(m.fala).toBe(fala)
  expect(m.texto).toMatch(/^O Atlas tenta de novo sozinho às \d\d:\d\d \(tentativa 2 de 3\)\. Se não quiser esperar, toque em Resolver agora: o Claude acha a causa e resolve com você\.$/)
  expect(m.acoes).toEqual(['ajuda', 'diario'])
})

test('desistiu depois das tentativas: a causa continua na tela', () => {
  const fala = 'A tela de entrar não abre.'
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'precisa-voce', tentativa: 3, de: 3, motivo: 'A linha parou com um erro.', fala } }, 'andando', AGORA)
  expect(m.nivel).toBe('defeito')
  expect(m.fala).toBe(fala)
})

// O caso da Vercel (TEAM_ACCESS_REQUIRED): no plano grátis não dá para pôr o Atlas no time; o caminho é o "Publicar agora".
test('Vercel recusou pelo autor dos commits: explica em palavras simples e oferece "Publicar agora"', () => {
  const fala = 'O deploy da main segue bloqueado com TEAM_ACCESS_REQUIRED. O autor dos commits não é membro do time da Vercel.'
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'A obra precisa que você escolha como seguir.', fala, opcoes: [{ rotulo: 'Liberar o Atlas na Vercel', explica: 'x', recomendada: true }] } }, 'andando', AGORA)
  expect(m.nivel).toBe('precisa')
  expect(m.rotulo).toBe('PRECISA DE VOCÊ · 1 TOQUE')
  expect(m.titulo).toBe('A Vercel não publicou sozinha a versão nova do seu sistema.')
  expect(m.texto).toMatch(/Toque em “Publicar agora”/)
  expect(m.texto).toMatch(/não precisa mexer em nada na Vercel/)
  expect(m.acoes[0]).toBe('publicar')
  expect(m.opcoes).toBeUndefined()
})

// Luiz, 08/12/2026 (21h59): "O Atlas não pode simplesmente PARAR e não dar alternativa para o usuário fazer andar". Regra fixa:
// toda situação em que a obra NÃO está andando tem pelo menos um botão que faz algo (o diário sozinho não conta).
const ACOES_REAIS = ['tentar', 'continuar', 'planos', 'ajuda', 'contas', 'ok', 'teste', 'publicar']
test('regra fixa: nenhuma parada sem um botão que faça a obra andar (ver o diário não conta)', () => {
  const vig = (x: Partial<NonNullable<EstadoObra['vigia']>>) => ({ ...base, agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'A linha parou.', ...x } as NonNullable<EstadoObra['vigia']> })
  const casos: [EstadoObra, Parameters<typeof momentoDaObra>[1]][] = [
    [vig({}), 'andando'],
    [vig({ fala: 'Estou esperando.' }), 'andando'],
    [vig({ situacao: 'precisa-voce', tentativa: 3 }), 'andando'],
    [vig({ situacao: 'precisa-voce' }), 'andando'],
    [{ ...base, agora: [] }, 'andando'],
    [{ ...base, agora: [], parada: 'cota' }, 'cota'],
    [base, 'pausada'],
    [base, 'espera-ok'],
    [base, 'precisa-de-voce'],
    [base, 'billing'],
  ]
  for (const [e, s] of casos) {
    const m = momentoDaObra(e, s, AGORA)
    expect(m.acoes.some((a) => ACOES_REAIS.includes(a)), `${m.rotulo}: ${m.acoes.join(',')}`).toBe(true)
  }
})

test('parou porque precisa publicar (o caso do FIO): o primeiro botão é Publicar o sistema', () => {
  const fala = 'A obra está em espera por enquanto: as três tarefas que faltam precisam que as funções do sistema estejam publicadas no Supabase, e a publicação está bloqueada nesta licença.'
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'A linha parou.', fala } }, 'andando', AGORA)
  expect(m.acoes[0]).toBe('publicar')
  expect(m.acoes).toContain('ajuda')
})

// Luiz, 09/12/2026 (opção C aprovada): quem chega primeiro na parada é o Claude, já oferecendo resolver.
test('parada vista pelo Claude: "O Claude viu um problema", com Resolver agora e Me explica', () => {
  const fala = 'Os testes da etapa M25 falharam três vezes: a tela de entrar não abre.'
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'A linha parou.', fala } }, 'andando', AGORA)
  expect(m.rotulo).toBe('O CLAUDE VIU UM PROBLEMA')
  expect(m.titulo).toBe('O Claude viu um problema. O motivo está abaixo.')
  expect(m.claude).toBe('resolver')
  const pub = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'A linha parou.', fala: 'precisa do sistema publicado no ar' } }, 'andando', AGORA)
  expect(pub.claude).toBe('publicar')
  const def = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'precisa-voce', tentativa: 3, de: 3, motivo: 'A linha parou com um erro.' } }, 'andando', AGORA)
  expect(def.titulo).toBe('O Claude viu um problema que a obra não resolveu sozinha.')
  expect(def.claude).toBe('resolver')
})

// Luiz, 11/12/2026 06h14: o Claude saiu da conta. Não é "problema da obra": o cartão diz o que fazer e a obra volta sozinha.
test('Claude saiu da conta: cartão próprio, sem "Resolver agora"; já entrou, "Continuar obra"', () => {
  const fala = 'Failed to authenticate: OAuth session expired and could not be refreshed'
  for (const vigia of [
    { situacao: 'tentando' as const, tentativa: 0, de: 3, motivo: 'x', fala, proximaEm: '2026-11-24T15:02:00.000Z' },
    { situacao: 'tentando' as const, tentativa: 0, de: 3, motivo: 'x', codigo: 'claude-nao-logado' as const },
  ]) {
    const m = momentoDaObra({ ...base, agora: [], vigia }, 'andando', AGORA)
    expect(m.rotulo).toBe('O CLAUDE SAIU DA CONTA · NÃO É ERRO DA OBRA')
    expect(m.titulo).toBe('O Claude deste computador saiu da conta.')
    expect(m.texto).toBe('Entre de novo no Claude (à esquerda, em Plano Claude). Assim que ele estiver conectado, a obra volta sozinha em até 1 minuto, sem gastar tentativa. Já entrou? Toque em Continuar obra.')
    expect(m.acoes).toEqual(['continuar', 'diario'])
    expect(m.claude).toBeUndefined()
  }
})

// TALKIN (15/12/2026): a vez veio, mas o computador ainda está trazendo do GitHub o que a nuvem fez. Não pode dizer "a nuvem está trabalhando".
test('trazendo do GitHub o que a nuvem fez: diz isso, que a obra espera para não refazer nada, e dá o Chamar o Claude', () => {
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'x', codigo: 'main-atrasada' } }, 'andando', AGORA)
  expect(m.rotulo).toBe('TRAZENDO O QUE A NUVEM FEZ · NÃO É ERRO')
  expect(m.titulo).toBe('O Atlas está trazendo do GitHub o que a nuvem já fez.')
  expect(m.texto).toBe('A obra só continua neste computador depois que isso chegar, para não refazer nada. Ele tenta de novo a cada minuto. Se passar de 10 minutos, toque em Chamar o Claude.')
  expect(m.nivel).toBe('esperando')
})

// Luiz, 11/12/2026 08h45: a nuvem terminando um passo não é erro; a obra volta sozinha para o computador.
test('obra esperando a nuvem entregar: diz o que acontece e que não precisa fazer nada', () => {
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'x', codigo: 'obra-na-nuvem' } }, 'andando', AGORA)
  expect(m.rotulo).toBe('A NUVEM ESTÁ ENTREGANDO · NÃO É ERRO')
  expect(m.titulo).toBe('A nuvem do seu GitHub está terminando um passo desta obra.')
  expect(m.texto).toBe('Assim que ela entregar (no máximo 10 minutos), a obra continua no computador sozinha. Você não precisa fazer nada.')
  expect(m.acoes).toEqual(['diario'])
  expect(m.nivel).toBe('esperando')
})

// Luiz, 18/12/2026 17h40: a internet do computador caiu (ENOTFOUND). Não é "o Claude viu um problema": cartão calmo, sem
// "Resolver agora" (o Claude não conserta a internet); a obra volta sozinha quando a conexão voltar.
test('internet caiu: cartão calmo, sem "Resolver agora"; a obra volta sozinha', () => {
  const fala = "API Error: Can't reach the API server — check your internet or DNS (ENOTFOUND)"
  for (const vigia of [
    { situacao: 'tentando' as const, tentativa: 0, de: 3, motivo: 'x', fala, proximaEm: '2026-11-24T15:02:00.000Z' },
    { situacao: 'tentando' as const, tentativa: 0, de: 3, motivo: 'x', codigo: 'sem-internet' as const },
  ]) {
    const m = momentoDaObra({ ...base, agora: [], vigia }, 'andando', AGORA)
    expect(m.rotulo).toBe('SEM INTERNET · NÃO É ERRO DA OBRA')
    expect(m.titulo).toBe('A internet deste computador caiu.')
    expect(m.texto).toBe('Quando a conexão voltar, a obra continua sozinha, sem gastar tentativa. Você não precisa fazer nada. Confira o wi-fi ou o cabo se demorar.')
    expect(m.acoes).toEqual(['diario'])
    expect(m.claude).toBeUndefined()
  }
})

// Igor (26/12/2026): o GitHub saiu do computador e a obra não conseguia trazer o que a nuvem fez.
test('trazer da nuvem barrado pelo GitHub desligado: precisa de você, com o botão das contas', () => {
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'tentando', tentativa: 0, de: 3, motivo: 'x', codigo: 'trazer-sem-github' } }, 'andando', AGORA)
  expect(m.nivel).toBe('precisa')
  expect(m.conta).toBe('GitHub')
  expect(m.acoes[0]).toBe('contas')
  expect(m.titulo).toBe('O GitHub saiu deste computador.')
})

test('pergunta maior que o cartão: o momento leva o texto inteiro para o "Ler tudo"', () => {
  const m = momentoDaObra({ ...base, agora: [], vigia: { situacao: 'precisa-voce', tentativa: 0, de: 3, motivo: 'x', fala: 'Começo.', falaToda: 'Começo. E a pergunta.', opcoes: [{ rotulo: 'A', explica: 'b', recomendada: true }] } }, 'andando', AGORA)
  expect(m.falaToda).toBe('Começo. E a pergunta.')
})
