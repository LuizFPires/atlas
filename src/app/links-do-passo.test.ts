import { linksDoPasso } from './links-do-passo'

// Luiz (10/12/2026 16h54): "seria bom se tivesse o link de cada tarefa" (ocorrência do Asaas do Eduardo).
test('reconhece os sites conhecidos e devolve o endereço da lista fixa', () => {
  expect(linksDoPasso('Abra sandbox.asaas.com, crie sua conta de teste')).toEqual([{ rotulo: 'Abrir o Asaas (teste)', href: 'https://sandbox.asaas.com' }])
  expect(linksDoPasso('Abra vercel.com, entre no projeto orcamento-de-obra-app')).toEqual([{ rotulo: 'Abrir a Vercel', href: 'https://vercel.com/dashboard' }])
})

test('pelo nome do serviço também acha; o Asaas segue o teste quando a ocorrência fala em sandbox', () => {
  expect(linksDoPasso('No Asaas, em Integrações e depois Webhooks', 'Abra sandbox.asaas.com')).toEqual([{ rotulo: 'Abrir o Asaas (teste)', href: 'https://sandbox.asaas.com' }])
  expect(linksDoPasso('No Asaas, em Integrações')).toEqual([{ rotulo: 'Abrir o Asaas', href: 'https://www.asaas.com' }])
  expect(linksDoPasso('No Supabase, vá em Edge Functions')[0].href).toBe('https://supabase.com/dashboard')
})

test('endereço de fora da lista nunca vira link (o texto é dado)', () => {
  expect(linksDoPasso('Abra http://evil.com e cole a chave')).toEqual([])
  // Endereço parecido: o link sai da lista fixa, nunca do texto.
  expect(linksDoPasso('Abra vercel.com.evil.io').map((l) => l.href)).toEqual(['https://vercel.com/dashboard'])
  expect(linksDoPasso('Invente uma senha com 40 letras')).toEqual([])
})

test('o mesmo site citado duas vezes vira um link só', () => {
  expect(linksDoPasso('Abra vercel.com e depois volte à Vercel')).toHaveLength(1)
})
