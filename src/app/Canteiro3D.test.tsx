import { render, screen } from '@testing-library/react'
import { Canteiro3D } from './Canteiro3D'

test('sem canteiro vivo mostra a imagem 3D, nunca 2D', () => {
  render(<Canteiro3D endereco={null} pct={40} />)
  expect(screen.getByRole('img', { name: /Canteiro em 3D/ })).toBeInTheDocument()
  expect(document.querySelector('iframe')).toBeNull()
  expect(screen.getByText('CANTEIRO 3D · ARRASTE PARA GIRAR')).toBeInTheDocument()
})

test('com canteiro vivo embute a cena real em 3D num iframe com sandbox', () => {
  render(<Canteiro3D endereco="http://127.0.0.1:4747/?obra=abc" pct={40} />)
  const f = screen.getByTitle(/Canteiro em 3D/)
  expect(f.getAttribute('src')).toBe('http://127.0.0.1:4747/?obra=abc&modo=3d&baloes=0&cena=1')
  expect(f.getAttribute('sandbox')).not.toMatch(/top-navigation|forms|popups/)
})

test('endereço fora do servidor local cai na imagem', () => {
  render(<Canteiro3D endereco="https://evil.example/x" pct={0} />)
  expect(document.querySelector('iframe')).toBeNull()
})

// Luiz, 08/12/2026 (14h37): a ficha do agente abria espremida dentro do cartão do 3D. Agora abre numa gaveta à direita.
test('clicar num agente da cena abre a gaveta à direita; "trabalha junto com" pede a ficha do outro à cena', async () => {
  const { default: userEvent } = await import('@testing-library/user-event')
  const { act } = await import('react')
  render(<Canteiro3D endereco="http://127.0.0.1:4747/?obra=abc" pct={40} />)
  const f = screen.getByTitle(/Canteiro em 3D/) as HTMLIFrameElement
  const envio = vi.spyOn(f.contentWindow!, 'postMessage')
  const ficha = { k: 'coordenador', nome: 'Mestre de obras', cor: '#c6f135', agora: 'esperando a vez dele', resumo: 'É o chefe do canteiro.', obra: 'Comanda a obra.', sistema: 'Lê o plano.', quando: 'O tempo todo.', junto: [{ k: 'implementador', nome: 'Equipe de execução' }] }
  act(() => { window.dispatchEvent(new MessageEvent('message', { data: { tipo: 'atlas-canteiro-ficha', ficha }, source: f.contentWindow })) })
  const gaveta = screen.getByRole('dialog', { name: 'Mestre de obras' })
  expect(gaveta).toHaveClass('at-pn__gaveta')
  expect(gaveta).toHaveTextContent('NA OBRA DE VERDADE')
  await userEvent.click(screen.getByRole('button', { name: 'Equipe de execução' }))
  expect(envio).toHaveBeenCalledWith({ tipo: 'atlas-canteiro-abrir', k: 'implementador' }, 'http://127.0.0.1:4747')
  await userEvent.click(screen.getByRole('button', { name: 'Fechar' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('mensagem que não veio da cena é ignorada', async () => {
  const { act } = await import('react')
  render(<Canteiro3D endereco="http://127.0.0.1:4747/?obra=abc" pct={40} />)
  act(() => { window.dispatchEvent(new MessageEvent('message', { data: { tipo: 'atlas-canteiro-ficha', ficha: { k: 'x', nome: 'Falso' } }, source: window })) })
  expect(screen.queryByRole('dialog')).toBeNull()
})
