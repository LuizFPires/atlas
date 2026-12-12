import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemaProvider } from '../tema/tema'
import { TrazerPrototipo } from './Trazer'
import { RECADO } from './trazer-dados'
import { arquivoZip, criarImportarFixture, importarIndisponivel, pacoteExemplo, type ImportarFixture } from './ponte-importar'
import { criarObrasFixture } from './ponte-obras'

const montar = (importar: ImportarFixture = criarImportarFixture()) => {
  const user = userEvent.setup()
  const onVoltar = vi.fn()
  const obras = criarObrasFixture()
  render(<TemaProvider><TrazerPrototipo obras={obras} importar={importar} onVoltar={onVoltar} /></TemaProvider>)
  return { user, onVoltar, obras, importar }
}
// Luiz (12/12/2026): um passo por tela. O passo 1 é o recado; o passo 2, o arquivo.
const passo2 = () => userEvent.click(screen.getByRole('button', { name: 'Já tenho o arquivo .zip →' }))
const abrirLink = () => userEvent.click(screen.getByRole('button', { name: /Colar o link/ }))

test('mostra o recado pronto e o botão copia o texto inteiro', async () => {
  const { user } = montar()
  expect(screen.getByRole('heading', { name: 'Peça o protótipo para a IA que fez' })).toBeInTheDocument()
  expect(screen.getByText('JÁ TENHO UM PROTÓTIPO · 1 DE 2')).toBeInTheDocument()
  // O texto do recado fica guardado: só aparece se a pessoa pedir.
  expect(screen.queryByLabelText('Recado para a outra IA')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Ver o que o recado diz' }))
  expect(screen.getByLabelText('Recado para a outra IA')).toHaveTextContent('prototipo-atlas.zip')
  await user.click(screen.getByRole('button', { name: 'Copiar o recado' }))
  expect(await navigator.clipboard.readText()).toBe(RECADO)
  expect(screen.getByRole('button', { name: 'Copiado' })).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Cole na conversa da outra IA')
})

test('o passo 1 tem uma ação só; o arquivo, o nome e o link ficam no passo 2', async () => {
  montar()
  expect(screen.queryByRole('button', { name: /prototipo-atlas.zip: escolher arquivo/ })).toBeNull()
  expect(screen.queryByLabelText(/Nome da obra/)).toBeNull()
  await passo2()
  expect(screen.getByRole('heading', { name: 'Traga o arquivo que a IA devolveu' })).toBeInTheDocument()
  expect(screen.getByText('JÁ TENHO UM PROTÓTIPO · 2 DE 2')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /prototipo-atlas.zip: escolher arquivo/ })).toBeInTheDocument()
  // Voltar do passo 2 volta ao recado, não sai da tela.
  await userEvent.click(screen.getByRole('button', { name: '← Voltar' }))
  expect(screen.getByRole('heading', { name: 'Peça o protótipo para a IA que fez' })).toBeInTheDocument()
})

test('se não der para copiar, avisa com calma e mantém o texto à vista', async () => {
  const { user } = montar()
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('negado'))
  await user.click(screen.getByRole('button', { name: 'Copiar o recado' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Não consegui copiar sozinho')
  expect(screen.getByRole('button', { name: 'Copiar o recado' })).toBeInTheDocument()
  expect(screen.getByLabelText('Recado para a outra IA')).toHaveTextContent('prototipo-atlas.zip')
})

test('Voltar leva de volta às obras', async () => {
  const { user, onVoltar } = montar()
  await user.click(screen.getByRole('button', { name: /Voltar/ }))
  expect(onVoltar).toHaveBeenCalledTimes(1)
})

test('o passo 2 tem microfone nos campos de texto', async () => {
  montar()
  await passo2()
  await abrirLink()
  expect(screen.getAllByRole('button', { name: 'Falar' }).length).toBeGreaterThanOrEqual(2)
})

test('recebe o .zip dentro da pasta da obra e anota o link', async () => {
  const { user, obras, importar } = montar()
  await passo2()
  await user.type(screen.getByLabelText(/Nome da obra/), 'Agenda da Barbearia do Zé')
  await user.click(screen.getByRole('button', { name: /prototipo-atlas.zip: escolher arquivo/ }))
  expect(await screen.findByText(/recebido · 2,3 MB/)).toBeInTheDocument()
  expect(obras.criadas).toContain('agenda-da-barbearia-do-ze')
  expect((importar as ImportarFixture).guardados[0]).toContain('\\agenda-da-barbearia-do-ze\\prototipo\\')
  await abrirLink()
  await user.type(screen.getByLabelText(/Link do protótipo/), 'agenda-ze.lovable.app')
  await user.click(screen.getByRole('button', { name: 'Anotar link' }))
  expect(screen.getByRole('status')).toHaveTextContent('Link anotado: agenda-ze.lovable.app')
})

test('link perigoso ou com senha é recusado', async () => {
  const { user } = montar()
  await passo2()
  await abrirLink()
  for (const l of ['javascript:alert(1)', 'https://eu:senha@x.com', 'file:///c:/x']) {
    await user.clear(screen.getByLabelText(/Link do protótipo/))
    await user.type(screen.getByLabelText(/Link do protótipo/), l)
    await user.click(screen.getByRole('button', { name: 'Anotar link' }))
    expect(screen.getByRole('alert')).toHaveTextContent('não parece certo')
  }
})

// Luiz, 26/11/2026: "botão não está funcionando para carregar o arquivo do computador" (sem o nome, o botão só dava um aviso e não
// abria nada). Agora escolhe o .zip a qualquer hora; o Atlas confere e guarda na obra quando o nome estiver escrito.
test('escolher o .zip antes do nome: abre e confere o arquivo, e guarda na obra quando o nome vier', async () => {
  const user = userEvent.setup()
  const obras = criarObrasFixture()
  const importar = criarImportarFixture()
  const onConcluir = vi.fn()
  render(<TemaProvider><TrazerPrototipo obras={obras} importar={importar} onVoltar={() => {}} onConcluir={onConcluir} /></TemaProvider>)
  await passo2()
  await user.click(screen.getByRole('button', { name: /prototipo-atlas.zip: escolher arquivo/ }))
  expect(await screen.findByText(/conferido · falta o nome da obra/)).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Arquivo conferido. Agora escreva o nome da obra')
  expect(obras.criadas).toEqual([])
  const seguir = screen.getByRole('button', { name: 'Abrir no Atlas e ajustar →' })
  expect(seguir).toBeDisabled()
  await user.type(screen.getByLabelText(/Nome da obra/), 'Agenda do Zé')
  expect(seguir).toBeEnabled()
  await user.click(seguir)
  expect(await screen.findByText(/recebido · 2,3 MB/)).toBeInTheDocument()
  expect(obras.criadas).toContain('agenda-do-ze')
  // Luiz, 26/11/2026: "Abrir no Atlas e ajustar" voltava para a tela inicial. Agora entrega a obra para seguir nas telas dela.
  expect(onConcluir).toHaveBeenCalledWith({ pasta: 'agenda-do-ze', nome: 'Agenda do Zé' })
})

test('arquivo pequeno mostra o tamanho em KB (não "0,0 MB")', async () => {
  const user = userEvent.setup()
  const base = criarImportarFixture()
  const importar = { ...base, escolherZip: async () => { const z = await base.escolherZip(); return z && { ...z, tamanho: 18_432 } } }
  render(<TemaProvider><TrazerPrototipo obras={criarObrasFixture()} importar={importar} onVoltar={() => {}} /></TemaProvider>)
  await passo2()
  await user.type(screen.getByLabelText(/Nome da obra/), 'Seu Lino')
  await user.click(screen.getByRole('button', { name: /prototipo-atlas.zip: escolher arquivo/ }))
  expect(await screen.findByText(/recebido · 18 KB/)).toBeInTheDocument()
})

test('um .zip com programa dentro é recusado com recado calmo e nada fica "recebido"', async () => {
  const importar = criarImportarFixture()
  importar.fila.push({ nome: 'prototipo-atlas.zip', tamanho: 1000, entradas: [...pacoteExemplo().entradas, arquivoZip('instalar.exe')] })
  const { user } = montar(importar)
  await passo2()
  await user.type(screen.getByLabelText(/Nome da obra/), 'Teste')
  await user.click(screen.getByRole('button', { name: /prototipo-atlas.zip: escolher arquivo/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Não abri nada')
  expect(screen.queryByText(/recebido ·/)).toBeNull()
  expect(importar.guardados).toHaveLength(0)
})

test('confere o que chegou: o exemplo do protótipo tem 7 telas, 12 regras e avisa do login e dos dados de mentirinha', async () => {
  const { user } = montar()
  await passo2()
  await user.type(screen.getByLabelText(/Nome da obra/), 'Agenda do Zé')
  await user.click(screen.getByRole('button', { name: /prototipo-atlas.zip: escolher arquivo/ }))
  expect(await screen.findByText('7 telas encontradas')).toBeInTheDocument()
  expect(screen.getByText('Design system')).toBeInTheDocument()
  expect(screen.getByText(/12 regras/)).toBeInTheDocument()
  expect(screen.getByText('Faltou a tela de entrar (login)')).toBeInTheDocument()
  expect(screen.getByText('Dados de mentirinha')).toBeInTheDocument()
  expect(screen.getByText('Falta o link do protótipo')).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'O Atlas conferiu o que chegou' })).toBeInTheDocument()
  expect(screen.getByText((_, el) => el?.tagName === 'B' && el.textContent === String.raw`Atlas\Obras\agenda-do-ze`)).toBeInTheDocument()
})

test('antes do .zip o botão de seguir fica desligado; a lista do que o arquivo precisa ter fica a um toque', async () => {
  montar()
  await passo2()
  expect(screen.queryByText('design-system.md')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Ver o que o arquivo precisa ter' }))
  for (const n of ['telas/', 'design-system.md', 'telas.md', 'regras.md', 'imagens/ (opcional)']) expect(screen.getByText(n)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Abrir no Atlas e ajustar/ })).toBeDisabled()
})

test('um .zip sem design-system.md nem regras.md aponta o que falta para o Claude completar', async () => {
  const importar = criarImportarFixture()
  importar.fila.push({ nome: 'prototipo-atlas.zip', tamanho: 1000, entradas: [arquivoZip('telas/login.html'), arquivoZip('telas.md', 50, '- a')] })
  const { user } = montar(importar)
  await passo2()
  await user.type(screen.getByLabelText(/Nome da obra/), 'X')
  await user.click(screen.getByRole('button', { name: /prototipo-atlas.zip: escolher arquivo/ }))
  expect(await screen.findByText('Faltou o design-system.md')).toBeInTheDocument()
  expect(screen.getByText('Faltou o regras.md')).toBeInTheDocument()
  expect(screen.getByText('Sem imagens nem logomarca')).toBeInTheDocument()
  expect(screen.queryByText('Faltou a tela de entrar (login)')).toBeNull()
  expect(screen.getByRole('button', { name: /Abrir no Atlas e ajustar/ })).toBeEnabled()
})

test('pacote recusado não deixa subpasta vazia da obra', async () => {
  const importar = criarImportarFixture()
  importar.fila.push({ nome: 'prototipo-atlas.zip', tamanho: 1000, entradas: [arquivoZip('a.html'), arquivoZip('instalar.exe')] })
  const { user, obras } = montar(importar)
  await passo2()
  await user.type(screen.getByLabelText(/Nome da obra/), 'Teste')
  await user.click(screen.getByRole('button', { name: /prototipo-atlas.zip: escolher arquivo/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Não abri nada')
  expect(obras.criadas).toHaveLength(0)
})

test('sem adaptador de importação: recado honesto, sem "tente de novo", e nenhuma pasta criada', async () => {
  const obras = criarObrasFixture()
  const user = userEvent.setup()
  render(<TemaProvider><TrazerPrototipo obras={obras} importar={importarIndisponivel} onVoltar={vi.fn()} /></TemaProvider>)
  await passo2()
  await user.type(screen.getByLabelText(/Nome da obra/), 'Teste')
  await user.click(screen.getByRole('button', { name: /prototipo-atlas.zip: escolher arquivo/ }))
  const a = await screen.findByRole('alert')
  expect(a).toHaveTextContent('A importação ainda não está ligada neste computador')
  expect(a).not.toHaveTextContent('Tente de novo')
  expect(obras.criadas).toHaveLength(0)
})
