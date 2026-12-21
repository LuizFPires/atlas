// Luiz (21/12/2026 16h00): o "Abrir a página certa" da Ajuda abria o site no navegador comum, sem o passo a passo ao lado.
import { guiaDaAjuda } from './guia-da-ajuda'

test('a resposta da Ajuda vira um passo a passo com o site dentro do Atlas: um passo por frase, a tradução no passo que usa a palavra', () => {
  const g = guiaDaAjuda({ texto: 'A Vercel não enxerga a pasta.', pagina: 'github-apps', passos: ['Clique em Configure.', 'Marque a pasta da sua obra e clique em Save.'], traducoes: [{ en: 'Save', pt: 'Salvar' }] })!
  expect(g.onde).toBe('site')
  expect(g.site).toBe('github-apps')
  expect(g.passos.map((p) => p.texto)).toEqual(['Clique em Configure.', 'Marque a pasta da sua obra e clique em Save.'])
  expect(g.passos[1].traducao).toBe('Save quer dizer "Salvar"')
  expect(g.passos[0].traducao).toBeUndefined()
  expect(g.fimTexto).toBe('Pronto, fiz')
})

test('sem passos, o texto da resposta é o único passo; página que não abre dentro do Atlas (login do Claude) fica de fora', () => {
  expect(guiaDaAjuda({ texto: 'Crie a organização no Supabase.', pagina: 'supabase-painel' })!.passos.map((p) => p.texto)).toEqual(['Crie a organização no Supabase.'])
  expect(guiaDaAjuda({ texto: 'Entre no Claude.', pagina: 'claude-login' })).toBeNull()
  expect(guiaDaAjuda({ texto: 'Sem página.' })).toBeNull()
})
