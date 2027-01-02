// Força total no celular: abre o aplicativo do Claude no próprio telefone (nunca manda abrir o notebook); o computador pausa e confere.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FolhaForca } from './ForcaCelular'
import { linkDoCelular } from './forca-link'
import type { MomentoCelular } from '../app/celular-remoto'

const momento = (forca: MomentoCelular['forca']): MomentoCelular => ({ nivel: 'trabalhando', selo: '', rotulo: '', titulo: 'x', texto: '', acoes: [], ajuda: [{ de: 'cliente', texto: 'a tela ficou branca' }], forca } as unknown as MomentoCelular)
const q = (u: string) => new URL(u).searchParams

test('na obra: o link leva o repositório e a conversa; o toque avisa o computador; aberta, oferece conferir', async () => {
  const pedir = vi.fn(async () => ({}))
  const { rerender } = render(<FolhaForca nome="Ponto" tela="o painel da obra" idioma="pt" momento={momento({ nome: 'Ponto', repo: 'ana/ponto', fase: 'construcao', tentativas: 3, aberta: false })} pedir={pedir} onFechar={() => {}} />)
  const a = screen.getByRole('link', { name: 'Abrir o Claude com força total' })
  const u = a.getAttribute('href')!
  expect(u).toMatch(/^https:\/\/claude\.ai\/code\/new\?/); expect(q(u).get('repo')).toBe('ana/ponto'); expect(q(u).get('q')).toContain('a tela ficou branca'); expect(q(u).get('q')).toContain('3 vezes')
  a.addEventListener('click', (e) => e.preventDefault()); await userEvent.click(a); expect(pedir).toHaveBeenCalledWith({ acao: 'forca_abriu' })
  rerender(<FolhaForca key="2" nome="Ponto" tela="" idioma="pt" momento={momento({ nome: 'Ponto', repo: 'ana/ponto', fase: 'construcao', tentativas: 3, aberta: true })} pedir={pedir} onFechar={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Já resolveu: conferir agora' })); expect(pedir).toHaveBeenLastCalledWith({ acao: 'forca_voltou' })
})

test('contando a ideia, sem obra: abre uma conversa e não fala em notebook', () => {
  const { container } = render(<FolhaForca nome="" tela="contar a ideia do sistema" idioma="pt" pedir={null} onFechar={() => {}} />)
  const u = screen.getByRole('link', { name: 'Abrir o Claude com força total' }).getAttribute('href')!
  expect(u).toMatch(/^https:\/\/claude\.ai\/new\?q=/); expect(q(u).get('q')).toContain('contar a ideia do sistema'); expect(container.textContent).not.toMatch(/notebook|computador/i)
})

test('o link não leva chave, não aceita repositório estranho e sai em inglês', () => {
  const o = { nome: 'Ponto', tela: '', tentativas: 0, historico: [{ de: 'cliente' as const, texto: 'minha senha é abc12345' }] }
  expect(decodeURIComponent(linkDoCelular({ ...o, idioma: 'pt', repo: 'a b/c' }))).not.toContain('abc12345'); expect(linkDoCelular({ ...o, idioma: 'pt', repo: 'a b/c' })).not.toContain('repo=')
  expect(q(linkDoCelular({ ...o, historico: [], idioma: 'en', repo: 'ana/ponto' })).get('q')).not.toMatch(/[ãçé]/)
})
