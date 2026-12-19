import { DOCS_LEGAIS, VERSAO_TERMOS, DOCS_LEGAIS_EN } from './textos-legais'

// Trava da entrega (decisão do Luiz, 22/11/2026): os Termos explicam que a publicação libera a partir do 8º dia.
// Luiz, 19/12/2026 (M159, texto aprovado às 17h12): o teste grátis funciona só no computador e no celular da pessoa; nada é
// publicado; o que ela digitou não vai para o sistema contratado; a ideia, o protótipo e as telas são aproveitados.
test('os Termos explicam a entrega a partir do 8º dia e o teste grátis no próprio computador, sem publicar', () => {
  const t = DOCS_LEGAIS.termos.md
  expect(t).toMatch(/3\.3\. .*prévia.*a partir do 8º \(oitavo\) dia/s)
  expect(t).toMatch(/3\.4\. No teste grátis do Atlas, o Cliente vê uma parte do seu sistema funcionando no próprio computador.*Nada é publicado na internet nem enviado às lojas.*não passa para o sistema contratado.*são aproveitados/s)
  expect(t).not.toMatch(/o Cliente pode publicar as Obras/)
  expect(DOCS_LEGAIS_EN.termos.md).toMatch(/3\.4\. During the Atlas free trial, the Customer sees part of their system working on their own computer.*Nothing is published/s)
})

test('mudou o texto, mudou a versão: a versão aceita na compra é a mesma escrita nos Termos', () => {
  expect(VERSAO_TERMOS).toBe('1.7')
  expect(DOCS_LEGAIS.termos.md).toContain(`**Versão ${VERSAO_TERMOS} ·`)
})

// M65 (Luiz, 25/11/2026): o Atlas não constrói outro Atlas. Os Termos dizem o que é proibido e o que acontece (embargo → análise).
test('os Termos proíbem criar um sistema que constrói sistemas e explicam o embargo da obra e a análise da equipe', () => {
  const t = DOCS_LEGAIS.termos.md
  expect(t).toMatch(/sistema que constrói sistemas/)
  expect(t).toMatch(/chatbots?, aplicativos? ou sites? que usam inteligência artificial.*permitid/is)
  expect(t).toMatch(/embargad/)
  expect(t).toMatch(/a decisão é sempre da equipe/i)
})

// Planos (Luiz, 28/11/2026): os Termos trocam implantação + mensalidade pelos planos.
test('os Termos trazem os planos, o anual com 20% e o Atlas parando sem pagamento; sem implantação', () => {
  const t = DOCS_LEGAIS.termos.md
  expect(t).toMatch(/Start.*R\$ 197,00.*Team.*R\$ 297,00.*Master.*R\$ 397,00/s)
  expect(t).toMatch(/20% \(vinte por cento\)/)
  expect(t).toMatch(/o Atlas para de funcionar e mostra apenas a opção de contratar de novo/)
  expect(t).not.toMatch(/R\$ 4\.800/)
})

// Luiz aprovou as duas frases em 04/12/2026 (18h26): o que acontece com a Obra de quem desiste nos 7 dias, e que cancelar é
// livre e dá para voltar e continuar de onde parou.
test('Termos 1.4: quem desiste nos 7 dias fica com a Obra guardada, sem publicar; cancelar é livre e dá para voltar', () => {
  const t = DOCS_LEGAIS.termos.md
  expect(t).toMatch(/3\.5\. Se o Cliente desistir dentro do prazo do item 3\.1, as Obras que ele construiu continuam sendo dele.*Atlas › Obras.*a partir do 8º dia \(item 3\.3\).*sem publicação/s)
  expect(t).toMatch(/4\.5\. O cancelamento e a desistência são livres: o Cliente não precisa informar o motivo.*e-mail da conta.*contratar o Atlas de novo a qualquer momento e continuar as Obras de onde parou.*preços vigentes na data da nova contratação/s)
  const en = DOCS_LEGAIS_EN.termos.md
  expect(en).toMatch(/3\.5\. If the Customer withdraws.*4\.5\. Cancelling and withdrawing are free/s)
})

// Luiz aprovou a frase em 04/12/2026 (20h37): quem contesta a cobrança no banco fica com o uso bloqueado (a regra já roda no webhook).
test('Termos 1.5: contestação da cobrança no banco bloqueia o uso; decidida a favor do Atlas, libera; cancelar é pelo portal', () => {
  const t = DOCS_LEGAIS.termos.md
  expect(t).toContain('**Versão 1.7 · 19 de dezembro de 2026**')
  expect(t).toMatch(/4\.6\. Se o Cliente contestar no banco ou na operadora do cartão uma cobrança do Atlas.*o uso do Atlas fica bloqueado.*liberado de novo automaticamente.*contato@atlas-ia\.app\.br.*não muda a propriedade das Obras \(item 7\).*item 4\.3.*sem necessidade de contestar a cobrança/s)
  const en = DOCS_LEGAIS_EN.termos.md
  expect(en).toContain('**Version 1.7 · December 19, 2026**')
  expect(en).toMatch(/4\.6\. If the Customer disputes.*chargeback.*blocked.*unblocked automatically/s)
})
