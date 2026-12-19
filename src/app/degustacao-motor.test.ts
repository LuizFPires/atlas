// Motor do teste grátis (app/adaptadores/degustacao/atlas-teste.js): código fixo do Atlas que faz as telas marcadas funcionarem.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const MOTOR = readFileSync(resolve(__dirname, '../../app/adaptadores/degustacao/atlas-teste.js'), 'utf8')

const TELAS = `
<section class="atlas-tela" id="tela-clientes" data-aparelho="celular">
  <input data-buscar="clientes">
  <span class="n" data-contar="clientes"></span>
  <ul data-lista="clientes"><li data-item><a href="#tela-cliente">{{nome}}</a> · {{telefone}}</li></ul>
  <button data-ir="novo-cliente">Novo</button>
  <button class="caixa" data-com-o-plano>Caixa</button>
</section>
<section class="atlas-tela" id="tela-novo-cliente" data-aparelho="celular">
  <form data-salvar="clientes" data-depois="clientes"><input name="nome"><input name="telefone"><button>Salvar</button></form>
</section>
<section class="atlas-tela" id="tela-cliente" data-aparelho="celular">
  <div data-detalhe="clientes"><h1>{{nome}}</h1></div>
  <button data-apagar data-depois="clientes">Apagar</button>
</section>`

let servidor: string
// Cada teste roda o motor de novo: tira os ouvintes e o relógio do motor anterior (na vida real, roda uma vez por página).
const soltar: Array<() => void> = []
function rodarMotor() {
  const doc = document.addEventListener.bind(document)
  const win = window.addEventListener.bind(window)
  const si = window.setInterval.bind(window)
  vi.spyOn(document, 'addEventListener').mockImplementation((t: string, f: EventListenerOrEventListenerObject) => { doc(t, f); soltar.push(() => document.removeEventListener(t, f)) })
  vi.spyOn(window, 'addEventListener').mockImplementation((t: string, f: EventListenerOrEventListenerObject) => { win(t, f); soltar.push(() => window.removeEventListener(t, f)) })
  vi.stubGlobal('setInterval', (f: () => void, ms: number) => { const id = si(f, ms); soltar.push(() => clearInterval(id)); return id })
  new Function(MOTOR)()
  vi.mocked(document.addEventListener).mockRestore()
  vi.mocked(window.addEventListener).mockRestore()
}
const espera = () => new Promise((r) => setTimeout(r, 0))

beforeEach(async () => {
  document.body.innerHTML = TELAS
  location.hash = ''
  servidor = JSON.stringify({ colecoes: { clientes: [{ id: 'a1', nome: 'Carlos', telefone: '9999' }, { id: 'a2', nome: 'Marina', telefone: '8888' }] } })
  vi.stubGlobal('fetch', vi.fn(async (_u: string, o?: { method?: string; body?: string }) => {
    if (o?.method === 'PUT') { servidor = String(o.body); return new Response('', { status: 204 }) }
    return new Response(servidor, { status: 200 })
  }))
  rodarMotor()
  await espera(); await espera()
})
afterEach(() => { soltar.splice(0).forEach((f) => f()); vi.unstubAllGlobals() })

const tela = (id: string) => document.getElementById(`tela-${id}`)!

test('abre na primeira tela e lista os registros com {{campo}}', () => {
  expect(tela('clientes').hidden).toBe(false)
  expect(tela('novo-cliente').hidden).toBe(true)
  const itens = tela('clientes').querySelectorAll('li')
  expect([...itens].map((l) => l.textContent)).toEqual(['Carlos · 9999', 'Marina · 8888'])
  expect(tela('clientes').querySelector('.n')!.textContent).toBe('2')
})

test('formulário guarda no servidor do Atlas e volta para a lista com o novo primeiro', async () => {
  location.hash = '#tela-novo-cliente'
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  const f = tela('novo-cliente').querySelector('form')!
  ;(f.querySelector('[name=nome]') as HTMLInputElement).value = 'Pedro'
  ;(f.querySelector('[name=telefone]') as HTMLInputElement).value = '7777'
  f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }))
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  expect(location.hash).toBe('#tela-clientes')
  expect(JSON.parse(servidor).colecoes.clientes[0]).toMatchObject({ nome: 'Pedro', telefone: '7777' })
  expect(tela('clientes').querySelectorAll('li')[0].textContent).toBe('Pedro · 7777')
})

test('tocar num item abre o detalhe dele; apagar tira e volta', () => {
  ;(tela('clientes').querySelectorAll('li a')[1] as HTMLElement).click()
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  expect(location.hash).toBe('#tela-cliente?id=a2')
  expect(tela('cliente').querySelector('h1')!.textContent).toBe('Marina')
  ;(tela('cliente').querySelector('[data-apagar]') as HTMLElement).click()
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  expect(JSON.parse(servidor).colecoes.clientes.map((c: { id: string }) => c.id)).toEqual(['a1'])
})

test('busca filtra a lista; "chega com o plano" só avisa', () => {
  const busca = tela('clientes').querySelector('[data-buscar]') as HTMLInputElement
  busca.value = 'mar'
  busca.dispatchEvent(new Event('input', { bubbles: true }))
  expect(tela('clientes').querySelectorAll('li')).toHaveLength(1)
  ;(tela('clientes').querySelector('.caixa') as HTMLElement).click()
  expect(document.getElementById('atlas-aviso')!.textContent).toBe('Isso chega com o plano do Atlas.')
})

test('o que vem dos dados é texto, nunca HTML', async () => {
  servidor = JSON.stringify({ colecoes: { clientes: [{ id: 'x', nome: '<img src=x onerror=alert(1)>', telefone: '' }] } })
  soltar.splice(0).forEach((f) => f())
  document.body.innerHTML = TELAS
  rodarMotor()
  await espera(); await espera()
  expect(tela('clientes').querySelector('img')).toBeNull()
  expect(tela('clientes').querySelector('li')!.textContent).toContain('<img')
})
