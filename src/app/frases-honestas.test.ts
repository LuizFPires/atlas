// Luiz, 04/12/2026 ("Trocar pelas versões honestas sim"): três frases prometiam o que o Atlas não faz.
// - Fechado, o Atlas não confere o domínio nem avisa ninguém: quem vigia é o Atlas aberto (app/adaptadores/dominio.cjs).
// - O Atlas não acompanha a revisão das lojas: a Apple e o Google avisam o dono por e-mail.
// - O aviso no celular só chega se o celular estiver ligado ao Atlas.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ler = (a: string) => readFileSync(join(__dirname, a), 'utf8')

test('domínio: nenhuma tela manda fechar o Atlas prometendo aviso no celular', () => {
  for (const a of ['DominioProprio.tsx', 'publicar-passos.ts', 'guias-site.ts']) {
    const f = ler(a)
    expect(f).not.toMatch(/Pode fechar o Atlas\. Quando o domínio/)
    expect(f).not.toMatch(/Pode fechar e fazer outra coisa: o Atlas avisa no celular/)
    expect(f).not.toMatch(/e avisa no celular\./)
  }
  expect(ler('DominioProprio.tsx')).toContain('Deixe o Atlas aberto: ele confere sozinho e avisa aqui quando o domínio responder com cadeado. Se o seu celular estiver ligado ao Atlas, avisa lá também.')
  expect(ler('publicar-passos.ts')).toContain('Pode levar de alguns minutos a algumas horas. Deixe o Atlas aberto e vá fazer outra coisa: ele confere sozinho e avisa quando estiver no ar.')
  expect(ler('guias-site.ts')).toContain('Depois, deixe o Atlas aberto: ele espera a internet atualizar (de 10 minutos a algumas horas) e avisa quando ficar pronto.')
})

test('lojas: o Atlas não promete acompanhar a revisão', () => {
  const f = ler('publicar-passos.ts')
  expect(f).not.toMatch(/O Atlas acompanha a revisão/)
  expect(f).toContain('A loja avisa você por e-mail quando a revisão terminar. Se ela pedir alguma mudança, conte ao Atlas: ele explica e ajusta; você reenvia.')
})
