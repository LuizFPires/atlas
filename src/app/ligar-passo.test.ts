import { paginaDoCodigo, paginaSupabase } from './ligar-passo'

// Luiz, 29/11/2026: "a instrução tem que ser fiel ao que está mostrando na tela". O site do Supabase pode abrir no "entrar"
// (Welcome back), no "Authorize" do GitHub, no painel ou na página das chaves; cada um tem a sua instrução.
test('cada página do Supabase tem a sua instrução', () => {
  expect(paginaSupabase('https://supabase.com/dashboard/sign-in?returnTo=%2Faccount%2Ftokens')).toBe('entrar')
  expect(paginaSupabase('https://supabase.com/dashboard/sign-up')).toBe('entrar')
  expect(paginaSupabase('https://github.com/login?return_to=x')).toBe('github-entrar')
  expect(paginaSupabase('https://github.com/login/oauth/authorize?client_id=x')).toBe('autorizar')
  expect(paginaSupabase('https://supabase.com/dashboard/account/tokens')).toBe('chaves')
  expect(paginaSupabase('https://supabase.com/dashboard/projects')).toBe('painel')
  expect(paginaSupabase('')).toBe('chaves')
  expect(paginaSupabase('lixo')).toBe('chaves')
})

// Luiz, 08/12/2026 (13h59): "fala para colocar o código num lado e pede o e-mail no outro". A Vercel pede para entrar antes
// do campo do código: a instrução segue a página que está aberta.
test('código: a instrução segue a página (entrar primeiro, depois o código)', () => {
  expect(paginaDoCodigo('hosp', 'https://vercel.com/oauth/device?user_code=VSGN-XXBW')).toBe('codigo')
  expect(paginaDoCodigo('hosp', 'https://vercel.com/device')).toBe('codigo')
  expect(paginaDoCodigo('hosp', 'https://vercel.com/login?next=%2Foauth%2Fdevice')).toBe('entrar')
  expect(paginaDoCodigo('hosp', 'https://vercel.com/signup')).toBe('entrar')
  expect(paginaDoCodigo('hosp', 'https://vercel.com/oauth/authorize?client_id=x')).toBe('entrar')
  expect(paginaDoCodigo('hosp', 'https://github.com/login?client_id=Iv1.x&return_to=%2Flogin%2Foauth')).toBe('github-entrar')
  expect(paginaDoCodigo('github', 'https://github.com/login/device')).toBe('codigo')
  expect(paginaDoCodigo('github', 'https://github.com/login?return_to=%2Flogin%2Fdevice')).toBe('github-entrar')
  expect(paginaDoCodigo('hosp', '')).toBe('codigo')
})

test('ligar com código: "criar conta" e as outras páginas do GitHub não são a página do código', () => {
  expect(paginaDoCodigo('github', 'https://github.com/signup')).toBe('criar')
  expect(paginaDoCodigo('github', 'https://github.com/signup?source=login')).toBe('criar')
  expect(paginaDoCodigo('github', 'https://github.com/')).toBe('outra')
  expect(paginaDoCodigo('github', 'https://github.com/login/device/success')).toBe('codigo')
  expect(paginaDoCodigo('github', 'https://github.com/password_reset')).toBe('github-entrar')
})
