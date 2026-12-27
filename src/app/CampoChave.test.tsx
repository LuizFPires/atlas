import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync, readdirSync } from 'node:fs'
import { useState } from 'react'
import { expect, test } from 'vitest'
import { CampoChave, type PonteArea } from './CampoChave'

function Tela({ area }: { area?: PonteArea }) { const [v, setV] = useState('velha'); return <><label htmlFor="c">Chave</label><CampoChave id="c" valor={v} onMudar={setV} area={area} /></> }

test('"Colar a chave copiada" troca o que estava no campo, sem emendar', async () => {
  render(<Tela area={{ ler: async () => ({ texto: ' FlyV1 fm2_abc \n' }) }} />)
  await userEvent.click(screen.getByRole('button', { name: 'Colar a chave copiada' }))
  expect(screen.getByLabelText('Chave')).toHaveValue('FlyV1 fm2_abc'); expect(screen.getByLabelText('Chave')).not.toHaveAttribute('placeholder')
})
test('copiou um print em vez da chave, ou nada: diz o que há e não mexe no campo', async () => {
  let r: Awaited<ReturnType<PonteArea['ler']>> = { vazio: 'imagem' }
  render(<Tela area={{ ler: async () => r }} />)
  const b = screen.getByRole('button', { name: 'Colar a chave copiada' })
  await userEvent.click(b); expect(await screen.findByText(/é uma imagem/)).toBeInTheDocument()
  r = { vazio: 'nada' }; await userEvent.click(b); expect(await screen.findByText(/Não há nada copiado/)).toBeInTheDocument()
  expect(screen.getByLabelText('Chave')).toHaveValue('velha')
})
test('Atlas antigo ou navegador: sem o botão, o Ctrl+V continua', () => { render(<Tela />); expect(screen.queryByRole('button')).toBeNull() })
test('toda chave usa este campo (senha do dono é outra coisa)', () => {
  const dir = 'src/app/'
  const fora = readdirSync(dir).filter((f) => f.endsWith('.tsx') && !f.includes('.test.') && !['CampoChave.tsx', 'AcessoDoDono.tsx'].includes(f) && /type="password"/.test(readFileSync(dir + f, 'utf8')))
  expect(fora).toEqual([])
})
