// Luiz (02/01/2027 14h01, print): a pinça encolheu o app do celular e sobrou um vazio em volta. O app não muda mais de tamanho.
import { render } from '@testing-library/react'
import { AppCelular } from './AppCelular'
import { criarApiCelularFixture } from './api'

const toque = (tipo: string, dedos: number) => Object.assign(new Event(tipo, { bubbles: true, cancelable: true }), { touches: Array(dedos).fill({}) })
const passa = (e: Event) => document.body.dispatchEvent(e)

test('com o app aberto a pinça é recusada e um dedo passa; fechado, o zoom do navegador volta', () => {
  const meta = document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'viewport', content: 'width=device-width, initial-scale=1.0' }))
  const { unmount } = render(<AppCelular api={criarApiCelularFixture()} />)
  expect(meta.content).toContain('minimum-scale=1'); expect(meta.content).toContain('user-scalable=no')
  expect(passa(new Event('gesturestart', { bubbles: true, cancelable: true }))).toBe(false)
  expect(passa(toque('touchmove', 2))).toBe(false)
  expect(passa(toque('touchmove', 1))).toBe(true)
  unmount()
  expect(meta.content).toBe('width=device-width, initial-scale=1.0'); expect(document.documentElement).not.toHaveClass('cel-sem-zoom')
  expect(passa(toque('touchmove', 2))).toBe(true); meta.remove()
})
