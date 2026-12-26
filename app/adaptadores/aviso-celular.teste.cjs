// Teste do aviso no celular (M41). Nunca trava a obra: sem credencial, sem internet ou sem os avisos ligados, só não avisa.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { criarAvisoCelular, textoDoAviso, criarAvisoDaObra } = require('./aviso-celular.cjs')

const cofre = (g) => ({ ler: async () => (g ? JSON.stringify(g) : null) })

test('avisa pelo servidor com a credencial no cabeçalho, sem nada além de título e texto', async () => {
  const chamadas = []
  const a = criarAvisoCelular({ cofre: cofre({ token: 'tok', email: 'ana@loja.com' }), hashComputador: async () => 'h'.repeat(64), api: 'https://api.test/functions/v1/api', buscar: async (url, init) => { chamadas.push({ url, init }); return new Response('{"enviados":1}') } })
  assert.equal(await a.avisar('A obra voltou', 'A cota do Claude renovou.'), true)
  assert.equal(chamadas[0].url, 'https://api.test/functions/v1/api/celular/avisar')
  assert.equal(chamadas[0].init.headers['X-Atlas-Dispositivo'], 'tok')
  assert.deepEqual(JSON.parse(chamadas[0].init.body), { email: 'ana@loja.com', computador_hash: 'h'.repeat(64), titulo: 'A obra voltou', texto: 'A cota do Claude renovou.' })
})

test('sem credencial ou sem internet: não avisa e não quebra', async () => {
  assert.equal(await criarAvisoCelular({ cofre: cofre(null), hashComputador: async () => 'h', api: 'https://api.test', buscar: async () => { throw new Error('x') } }).avisar('a', 'b'), false)
  assert.equal(await criarAvisoCelular({ cofre: cofre({ token: 't', email: 'e' }), hashComputador: async () => 'h', api: 'https://api.test', buscar: async () => { throw new Error('offline') } }).avisar('a', 'b'), false)
})

test('os textos dos avisos (cota voltou, parou, pronta) são de leigo e levam o nome da obra', () => {
  assert.deepEqual(textoDoAviso('voltou', 'Barbearia'), { titulo: 'A obra voltou a trabalhar', texto: 'A cota do Claude renovou e a obra Barbearia voltou a trabalhar sozinha.' })
  // Luiz, 09/12/2026 (opção C): quem avisa é o Claude, já dizendo que sabe resolver.
  const p = textoDoAviso('parou', 'Barbearia', 'Sem internet.')
  assert.equal(p.titulo, 'Barbearia precisa de você')
  assert.equal(p.texto, 'Sem internet. Toque para ver o que falta na obra Barbearia.')
  assert.equal(textoDoAviso('pronta', 'Barbearia').titulo, 'A obra ficou pronta')
})

test('licença em inglês (M31): o aviso vai em inglês', async () => {
  const chamadas = []
  const a = criarAvisoCelular({ cofre: cofre({ token: 'tok', email: 'john@shop.com', idioma: 'en' }), hashComputador: async () => 'h', api: 'https://api.test/functions/v1/api', buscar: async (url, init) => { chamadas.push(init); return new Response('{}') } })
  const t = textoDoAviso('pronta', 'Barbershop')
  assert.equal(await a.avisar(t.titulo, t.texto), true)
  assert.deepEqual(JSON.parse(chamadas[0].body), { email: 'john@shop.com', computador_hash: 'h', titulo: 'The project is ready', texto: 'The project Barbershop is ready. Open Atlas to publish.' })
  assert.deepEqual(await a.noIdioma('A obra parou', 'A linha de produção parou com um erro.'), { titulo: 'The project stopped', texto: 'The production line stopped with an error.', idioma: 'en' })
})

// Grupo B (Luiz, 17/12/2026): aviso no celular quando as telas do protótipo ficam prontas.
test('aviso de telas prontas: diz a obra e quantas telas', () => {
  assert.deepEqual(textoDoAviso('telas', 'Zoe Clinic', '40'), { titulo: 'As telas ficaram prontas', texto: 'As 40 telas do protótipo de Zoe Clinic estão prontas. Abra para navegar e pedir mudanças.' })
})

// Luiz (26/12/2026 08h34): "precisamos informar de qual obra se trata e, quando clicar, direcioná-lo direto ao problema".
test('aviso do computador: diz a obra e o que fazer; clicar abre a obra certa', async () => {
  const vistos = []; const abertas = []
  class Falsa { static isSupported() { return true } constructor(o) { this.o = o; this.f = {}; vistos.push(this) } on(e, f) { this.f[e] = f } show() { this.mostrou = true } }
  const avisar = criarAvisoDaObra({ Notification: Falsa, traduzir: async (titulo, texto) => ({ titulo, texto }), abrir: (o) => abertas.push(o) })
  await avisar({ pasta: 'fio', nome: 'Fio' }, 'Só falta uma coisa que só você pode fazer.', 'Aqui no Atlas, toque em "Publicar a versão nova" e espere terminar. Depois, mande uma mensagem.')
  assert.equal(vistos[0].o.title, 'Fio precisa de você')
  assert.equal(vistos[0].o.body, 'Aqui no Atlas, toque em "Publicar a versão nova" e espere terminar. Clique para ir direto ao que falta.')
  assert.equal(vistos[0].mostrou, true)
  vistos[0].f.click()
  assert.deepEqual(abertas, [{ pasta: 'fio', nome: 'Fio' }])
  await avisar({ pasta: 'fio', nome: 'Fio' }, 'Sem o texto da obra.')
  assert.match(vistos[1].o.body, /^Sem o texto da obra\./)
})

test('aviso no celular: o título também diz a obra', () => {
  assert.equal(textoDoAviso('parou', 'Fio', 'x').titulo, 'Fio precisa de você')
})
