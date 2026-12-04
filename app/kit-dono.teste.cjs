// node --test app/kit-dono.teste.cjs
// Guilherme, 04/12/2026: dono do sistema dele (PONTO), caiu em "Falta ativar o seu cadastro... peça ao dono" e ficou trancado
// para fora. O Atlas disse "resolvido" sem ter entrado como o dono. Luiz: "Esse tipo de situação não pode ocorrer."
// As regras abaixo vão no kit que a linha de produção recebe; este teste reprova se alguma sumir.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ler = (...p) => fs.readFileSync(path.join(__dirname, '..', '.claude', ...p), 'utf8')

test('login: quem manda em tudo se chama "dono", entra sem depender de ninguém e nunca vê "peça ao dono"', () => {
  const s = ler('skills', 'login-usuarios', 'SKILL.md')
  assert.match(s, /O papel de quem manda em tudo tem `id` \*\*`dono`\*\*/)
  assert.match(s, /não crie um nível acima dele/)
  assert.match(s, /O dono nunca depende de outra pessoa/)
  assert.match(s, /sem linha em nenhuma outra tabela/)
  assert.match(s, /Proibido tela sem saída/)
  assert.match(s, /data-atlas="painel-dono"/)
  assert.match(s, /diga QUEM libera/)
})

test('fiscal: sistema com login é conferido também como o dono, e problema de acesso só é "funciona" entrando como ele', () => {
  const s = ler('agents', 'fiscal.md')
  assert.match(s, /Sempre confira também como o DONO/)
  assert.match(s, /"conta":"dono"/)
  assert.match(s, /chega ao painel dele/)
  assert.match(s, /falta ajuste no banco de produção/)
})

test('construir: a linha não diz "resolvido" de um problema de acesso sem o fiscal ter entrado como o dono; ajuste de banco vai junto', () => {
  const s = ler('skills', 'construir', 'SKILL.md')
  assert.match(s, /Problema de acesso \(login, permissão, "não consigo entrar"\)/)
  assert.match(s, /nunca diga ao cliente que está resolvido/)
  assert.match(s, /ajuste no banco de produção/)
})

test('o kit embutido no servidor leva as três regras', () => {
  const k = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', '_shared', 'kit-embutido.ts'), 'utf8')
  for (const t of ['O dono nunca depende de outra pessoa', 'Sempre confira também como o DONO', 'nunca diga ao cliente que está resolvido']) assert.ok(k.includes(t), t)
})
