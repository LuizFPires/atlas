// Luiz, 18/12/2026 19h30 (aprovado 20h48): subir, descer, tirar e trocar texto mudam a tela NA HORA, numa prévia; o OK grava.
import { aplicarEdicoes, moverNoHtml, trocarNoHtml } from './editar-na-hora'

const TELA = '<main><h1>Bom dia, Ana.</h1><section><div class="c"><b>Andamento do dia</b><span>3 de 9</span></div><div class="c"><b>4 pagamentos vencidos</b><span>R$ 3.180,00 em aberto</span></div><div class="c"><b>Atalhos</b></div></section></main>'
const ordem = (h: string) => [...h.matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1])

test('subir: o cartão tocado (pelo texto de dentro) troca de lugar com o de cima', () => {
  const h = moverNoHtml(TELA, 'R$ 3.180,00 em aberto', 'cima')!
  expect(ordem(h)).toEqual(['4 pagamentos vencidos', 'Andamento do dia', 'Atalhos'])
  expect(h).toContain('<h1>Bom dia, Ana.</h1>')
})

test('descer e tirar; no topo não sobe (null); texto que não existe: null', () => {
  expect(ordem(moverNoHtml(TELA, 'Andamento do dia', 'baixo')!)).toEqual(['4 pagamentos vencidos', 'Andamento do dia', 'Atalhos'])
  expect(ordem(moverNoHtml(TELA, 'Atalhos', 'tirar')!)).toEqual(['Andamento do dia', '4 pagamentos vencidos'])
  expect(moverNoHtml(TELA, 'Andamento do dia', 'cima')).toBeNull()
  expect(moverNoHtml(TELA, 'não existe', 'cima')).toBeNull()
})

test('trocar texto: só o pedaço tocado muda; o texto novo entra como texto (nada de HTML)', () => {
  const h = trocarNoHtml(TELA, 'Bom dia, Ana.', 'Olá, <Ana>!')!
  expect(h).toContain('<h1>Olá, &lt;Ana&gt;!</h1>')
  expect(trocarNoHtml(TELA, 'não existe', 'x')).toBeNull()
})

test('documento inteiro continua documento inteiro; edições aplicadas em ordem (uma que não dá é pulada)', () => {
  const doc = `<!doctype html><html><head><style>.c{color:red}</style></head><body>${TELA}</body></html>`
  const r = aplicarEdicoes(doc, [{ tipo: 'mover', texto: 'Atalhos', para: 'cima' }, { tipo: 'texto', de: 'não existe', para: 'x' }, { tipo: 'texto', de: 'Bom dia, Ana.', para: 'Olá, Ana.' }])
  expect(r.html.startsWith('<!doctype html><html>')).toBe(true)
  expect(r.html).toContain('<style>.c{color:red}</style>')
  expect(ordem(r.html)).toEqual(['Andamento do dia', 'Atalhos', '4 pagamentos vencidos'])
  expect(r.feitas).toEqual([true, false, true])
})
