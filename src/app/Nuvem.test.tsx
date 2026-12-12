import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { AvisoNoArNuvem, OndeTrabalha } from './Nuvem'
import { criarNuvemFixture, nuvemIndisponivel, type PonteNuvem } from './ponte-nuvem'

const montar = (nuvem: PonteNuvem = criarNuvemFixture()) => {
  const onVoltar = vi.fn(), onConcluir = vi.fn()
  render(<TemaProvider><OndeTrabalha nuvem={nuvem} onVoltar={onVoltar} onConcluir={onConcluir} /></TemaProvider>)
  return { nuvem, onVoltar, onConcluir }
}

test('tela 1: pergunta, as duas escolhas com a nuvem recomendada e a nota de que dá para trocar depois', async () => {
  montar()
  expect(screen.getByRole('heading', { name: 'Quer que a obra continue mesmo com o computador desligado?' })).toBeInTheDocument()
  const opcoes = screen.getAllByRole('radio')
  expect(opcoes.map((o) => o.textContent)).toEqual([expect.stringContaining('Computador ou nuvem'), expect.stringContaining('Só com o computador ligado')])
  expect(screen.getByText('RECOMENDADO')).toBeInTheDocument()
  expect(screen.getByText('Dá para trocar depois, em Conta.')).toBeInTheDocument()
  // Começa marcada a recomendada.
  await waitFor(() => expect(opcoes[0]).toHaveAttribute('aria-checked', 'true'))
})

test('com a nuvem: autorizar o Claude e liberar o GitHub, cada um vira feito; Continuar guarda a escolha', async () => {
  const nuvem = criarNuvemFixture()
  const { onConcluir } = montar(nuvem)
  await userEvent.click(await screen.findByRole('button', { name: 'Autorizar o Claude na nuvem' }))
  expect(await screen.findByText('Claude autorizado')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Liberar o Atlas no seu GitHub' }))
  expect(await screen.findByText('Atlas liberado no GitHub')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await waitFor(() => expect(onConcluir).toHaveBeenCalled())
  expect((await nuvem.config()).escolha).toBe('nuvem')
})

test('Continuar com a nuvem sem autorizar o Claude: avisa o que falta em vez de seguir', async () => {
  const { onConcluir } = montar()
  await userEvent.click(await screen.findByRole('button', { name: 'Continuar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Falta autorizar o Claude')
  expect(onConcluir).not.toHaveBeenCalled()
})

test('só com o computador: some a lista do que o Atlas faz e Continuar guarda "computador"', async () => {
  const nuvem = criarNuvemFixture()
  const { onConcluir } = montar(nuvem)
  await userEvent.click(screen.getAllByRole('radio')[1])
  expect(screen.queryByRole('button', { name: 'Autorizar o Claude na nuvem' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await waitFor(() => expect(onConcluir).toHaveBeenCalled())
  expect((await nuvem.config()).escolha).toBe('computador')
})

test('sem a nuvem disponível ainda (servidor sem o app): avisa com calma e deixa seguir só com o computador', async () => {
  const { onConcluir } = montar(nuvemIndisponivel)
  expect(await screen.findByText(/A nuvem ainda não está disponível/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await waitFor(() => expect(onConcluir).toHaveBeenCalled())
})

// Luiz, 08/12/2026 (15h40): "temos que ser mais didáticos… para o usuário não ter dúvida do que fazer".
test('cada passo diz o que fazer na página que abre, enquanto o Atlas espera', async () => {
  let soltarClaude = () => {}, soltarGithub = () => {}
  const fx = criarNuvemFixture()
  const nuvem: PonteNuvem = { ...fx, autorizarClaude: () => new Promise((r) => { soltarClaude = () => r(true) }), instalarApp: () => new Promise((r) => { soltarGithub = () => r(undefined as never) }) }
  montar(nuvem)
  expect(await screen.findByText(/1\. Abre o site do Claude: você entra na sua conta e clica em Autorizar/)).toBeInTheDocument()
  expect(screen.getByText(/2\. Abre o GitHub: deixe "All repositories" marcado e clique no botão verde Install/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Autorizar o Claude na nuvem' }))
  expect(await screen.findByText('No navegador: entre na sua conta do Claude e clique em Autorizar. Depois volte aqui: o Atlas percebe sozinho.')).toBeInTheDocument()
  soltarClaude()
  await userEvent.click(await screen.findByRole('button', { name: 'Liberar o Atlas no seu GitHub' }))
  expect(await screen.findByText('Na página do GitHub: deixe "All repositories" marcado e clique no botão verde Install. Depois volte aqui: o Atlas confere sozinho.')).toBeInTheDocument()
  soltarGithub()
})

// Luiz, 11/12/2026 20h22–20h24: a mesma autorização da instalação libera também o colocar no ar pela nuvem, e a tela explica
// que as chaves da Vercel e do Supabase vão para o cofre do GitHub (nunca em arquivo, nunca no servidor do Atlas).
test('instalação com a nuvem: o passo 3 explica as chaves do colocar no ar e Continuar libera o colocar no ar', async () => {
  const nuvem = criarNuvemFixture({ claudeAutorizado: true })
  const { onConcluir } = montar(nuvem)
  expect(await screen.findByText('3. Guardar as chaves no cofre do GitHub')).toBeInTheDocument()
  expect(screen.getByText(/precisa das chaves da sua Vercel \(onde o site fica\) e do seu Supabase \(onde ficam os dados\)/)).toBeInTheDocument()
  expect(screen.getByText(/constrói, testa a ideia e coloca no ar/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await waitFor(() => expect(onConcluir).toHaveBeenCalled())
  expect((await nuvem.config()).noar).toBe(true)
})

test('só com o computador: nada é liberado para a nuvem', async () => {
  const nuvem = criarNuvemFixture()
  const { onConcluir } = montar(nuvem)
  await userEvent.click(await screen.findByRole('radio', { name: /Só com o computador ligado/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await waitFor(() => expect(onConcluir).toHaveBeenCalled())
  expect((await nuvem.config()).noar).toBeUndefined()
})

test('quem já usa a nuvem: o aviso "A nuvem agora também coloca no ar" com Liberar e Agora não (um toque)', async () => {
  const nuvem = criarNuvemFixture({ escolha: 'nuvem', ligada: true, claudeAutorizado: true })
  const fechar = vi.fn()
  render(<TemaProvider><AvisoNoArNuvem nuvem={nuvem} onFechar={fechar} /></TemaProvider>)
  const aviso = screen.getByRole('region', { name: 'A nuvem agora também coloca no ar' })
  expect(aviso).toHaveTextContent(/guardar as chaves da sua Vercel e do seu Supabase no cofre do seu GitHub/)
  expect(aviso).toHaveTextContent(/nunca passam pelo servidor do Atlas/)
  await userEvent.click(screen.getByRole('button', { name: 'Liberar' }))
  await waitFor(() => expect(fechar).toHaveBeenCalled())
  expect((await nuvem.config()).noar).toBe(true)
})
