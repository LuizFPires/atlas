import { paginaSupabase } from './ligar-passo'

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
