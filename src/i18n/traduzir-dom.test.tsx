// M31 (app em inglês): a tradução da tela troca o texto português pelo inglês do dicionário, sem mexer no que a pessoa digita.
import { render, screen } from '@testing-library/react'
import { useState } from 'react'
import { criarTradutor, ligarTraducao } from './traduzir-dom'

const t = criarTradutor({
  'Nova obra': 'New project',
  'Buscar obra pelo nome': 'Search a project by name',
  'Trabalhando agora: {0}': 'Working now: {0}',
  '{0} obras precisam de você.': '{0} projects need you.',
  'O seu plano hoje é o': 'Your plan today is',
  'Cancelar': 'Cancel',
})

test('frase inteira, espaços das pontas preservados, e padrões com {0}', () => {
  expect(t.texto('Nova obra')).toBe('New project')
  expect(t.texto('  Nova obra ')).toBe('  New project ')
  expect(t.texto('O seu plano hoje é o ')).toBe('Your plan today is ')
  expect(t.texto('Trabalhando agora: Barbearia do Zé')).toBe('Working now: Barbearia do Zé')
  expect(t.texto('3 obras precisam de você.')).toBe('3 projects need you.')
  expect(t.texto('Uma frase que não está no dicionário')).toBeNull()
})

test('na tela: troca textos e atributos, acompanha o que o React muda, e não toca no que se digita', async () => {
  function Tela() {
    const [n, setN] = useState(1)
    return (
      <main>
        <button type="button" onClick={() => setN(2)}>Nova obra</button>
        <input aria-label="Buscar obra pelo nome" placeholder="Buscar obra pelo nome" defaultValue="Cancelar" />
        <p>{`Trabalhando agora: obra ${n}`}</p>
        <p translate="no">Cancelar</p>
      </main>
    )
  }
  const { container } = render(<Tela />)
  const desligar = ligarTraducao(container, t)
  expect(await screen.findByRole('button', { name: 'New project' })).toBeInTheDocument()
  const campo = screen.getByRole('textbox', { name: 'Search a project by name' })
  expect(campo).toHaveAttribute('placeholder', 'Search a project by name')
  expect(campo).toHaveValue('Cancelar')
  expect(screen.getByText('Working now: obra 1')).toBeInTheDocument()
  expect(screen.getByText('Cancelar')).toBeInTheDocument()
  screen.getByRole('button', { name: 'New project' }).click()
  expect(await screen.findByText('Working now: obra 2')).toBeInTheDocument()
  desligar()
})
