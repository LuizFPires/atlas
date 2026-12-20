// Luiz, 18/12/2026 19h30 (aprovado 20h48): subir, descer, tirar e trocar texto mudam a tela NA HORA, numa prévia; o OK grava.
import { aplicarEdicoes, fraseDaEdicao, moverNoHtml, trocarNoHtml } from './editar-na-hora'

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

// Luiz, 19/12/2026 06h48–06h51 (prints): "A edição aqui não está funcionando". A tela mostra "E-MAIL" e "CELULAR" em
// maiúsculas pelo estilo, mas no HTML está "E-mail" e "Celular"; o toque pega o texto como aparece. O Atlas não achava o
// pedaço e mandava para o Claude. Agora acha sem ligar para maiúsculas e espaços.
test('acha o pedaço mesmo quando a tela mostra em maiúsculas (estilo) e o HTML tem minúsculas', () => {
  const html = '<div class="abas"><button>E-mail</button><button>Celular</button></div><p>Digite seu e-mail</p>'
  const movido = moverNoHtml(html, 'E-MAIL', 'baixo')!
  expect(movido.indexOf('Celular')).toBeLessThan(movido.indexOf('E-mail'))
  const trocado = trocarNoHtml(html, 'CELULAR', 'Telefone')!
  expect(trocado).toContain('<button>Telefone</button>')
  expect(trocarNoHtml('<p>Digite seu <b>E-mail</b> aqui</p>', 'DIGITE SEU E-MAIL AQUI', 'Seu e-mail')).toContain('Seu e-mail')
})

// Luiz, 19/12/2026 06h50: o pincel. Escolhe a cor, toca no pedaço e ele fica pintado na prévia.
describe('pincel de cor', () => {
  test('pinta o fundo ou a letra do pedaço tocado, e a frase diz o que mudou', () => {
    const html = '<main><h1>Agenda</h1><button>Marcar</button></main>'
    const r = aplicarEdicoes(html, [{ tipo: 'cor', texto: 'Marcar', onde: 'fundo', cor: '#0F6B5C' }, { tipo: 'cor', texto: 'AGENDA', onde: 'letra', cor: '#8A3B5C' }])
    expect(r.feitas).toEqual([true, true])
    const doc = new DOMParser().parseFromString(r.html, 'text/html')
    expect((doc.querySelector('button') as HTMLElement).style.backgroundColor).not.toBe('')
    expect((doc.querySelector('h1') as HTMLElement).style.color).not.toBe('')
    expect(fraseDaEdicao({ tipo: 'cor', texto: 'Marcar', onde: 'fundo', cor: '#0F6B5C' })).toBe('Pintou o fundo de "Marcar"')
  })
  test('cor que não é uma cor simples não entra (nada de CSS do cliente)', () => {
    const r = aplicarEdicoes('<p>Oi</p>', [{ tipo: 'cor', texto: 'Oi', onde: 'letra', cor: 'red;background:url(x)' }])
    expect(r.feitas).toEqual([false])
  })
})

// Luiz, 20/12/2026 14h17 (print): "o protótipo do app quebrou" — descer um item numa tela que começa com <style> apagava o
// estilo inteiro (o leitor de HTML põe o <style> do começo no <head>, e só o <body> voltava).
test('mexer numa tela que começa com <style> não perde o estilo', () => {
  const html = '<style>.c{color:red}</style><meta name="x" content="y"><div class="c"><a>Entrar</a><a>Esqueci minha senha</a><a>Criar conta</a></div>'
  const r = aplicarEdicoes(html, [{ tipo: 'mover', texto: 'Esqueci minha senha', para: 'baixo' }])
  expect(r.feitas).toEqual([true])
  expect(r.html).toContain('<style>.c{color:red}</style>')
  expect(r.html.indexOf('Criar conta')).toBeLessThan(r.html.indexOf('Esqueci minha senha'))
  expect(trocarNoHtml(html, 'Entrar', 'Acessar')).toContain('<style>.c{color:red}</style>')
})
