// Luiz (04/12/2026): quem digita o e-mail errado paga e fica sem o acesso. Antes de pagar, o Atlas percebe os erros comuns.
import { expect, test } from 'vitest'
import { sugerirEmail } from './email-conferir'

test('erro de digitação comum no final ou no nome do provedor vira sugestão', () => {
  for (const [errado, certo] of [
    ['luiz@gmail.con', 'luiz@gmail.com'], ['luiz@gmail.co', 'luiz@gmail.com'], ['luiz@gmail.cm', 'luiz@gmail.com'], ['luiz@gmail.comm', 'luiz@gmail.com'],
    ['luiz@gmial.com', 'luiz@gmail.com'], ['luiz@gamil.com', 'luiz@gmail.com'], ['luiz@gmai.com', 'luiz@gmail.com'], ['luiz@gmail.com.br', 'luiz@gmail.com'],
    ['ana@hotmial.com', 'ana@hotmail.com'], ['ana@hotmail.con', 'ana@hotmail.com'], ['ana@hotmal.com', 'ana@hotmail.com'],
    ['ana@outlok.com', 'ana@outlook.com'], ['ana@outlook.con', 'ana@outlook.com'], ['ana@yaho.com.br', 'ana@yahoo.com.br'], ['ana@yahoo.com.b', 'ana@yahoo.com.br'],
    ['ana@icloud.con', 'ana@icloud.com'], ['ana@uol.com.b', 'ana@uol.com.br'], ['ana@minhaloja.com.b', 'ana@minhaloja.com.br'], ['ana@minhaloja.con', 'ana@minhaloja.com'],
    ['Ana@Gmail.Con ', 'ana@gmail.com'],
  ]) expect(sugerirEmail(errado), errado).toBe(certo)
})

test('e-mail que parece certo, incompleto ou de domínio próprio não ganha sugestão', () => {
  for (const ok of ['luiz@gmail.com', 'ana@hotmail.com', 'ana@yahoo.com.br', 'ana@minhaloja.com.br', 'ana@empresa.co.uk', 'ana@startup.io', 'ana@loja.co', 'ana', 'ana@', '', 'ana@gmail'])
    expect(sugerirEmail(ok), ok).toBeNull()
})
