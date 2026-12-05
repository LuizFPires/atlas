import { createRequire } from 'node:module'
import { montarPlanMd, type Etapa } from './ponte-construcao'

// O PLAN da obra é montado em dois lugares (o app de verdade em CommonJS e a versão de demonstração em TypeScript).
// Os dois precisam dar o MESMO texto para as mesmas etapas, com e sem as entregas de cada etapa.
const { montarPlanMd: doApp } = createRequire(import.meta.url)('../../app/adaptadores/plan-md.cjs') as { montarPlanMd: (n: string, e: readonly Etapa[]) => string }

const ETAPAS: Etapa[] = [
  { n: 'M1', nome: 'Vendas', desc: 'Registrar venda', peso: 3, tela: 'prototipo/a.html', tarefas: ['Registrar venda de várias peças', '[x] ## já feito?', 'Desconto só com a senha do dono'] },
  { n: 'M2', nome: 'Avisos', desc: 'Aviso de peça acabando' },
  { n: 'M3', nome: '## <b>Torta</b>', desc: '', peso: 9 as unknown as 1, tarefas: [] },
]

test('o PLAN da demonstração é igual ao do app, linha por linha', () => {
  expect(montarPlanMd('Loja da Ju', ETAPAS).split('\n')).toEqual(doApp('Loja da Ju', ETAPAS).split('\n'))
  expect(montarPlanMd('Loja da Ju', ETAPAS)).toContain('- [ ] já feito?')
})
