// Quanto tempo cada agente levou num turno da linha (o diário do autoteste da construção).
// 06/12/2026: no pedido de mudança todos os agentes saíram com "0 s", porque a resposta da chamada chegou na hora
// (agente em segundo plano) e o fim de verdade veio depois, por outro caminho.
const test = require('node:test')
const assert = require('node:assert')
const { criarDiarioDeAgentes } = require('./diario-agentes.cjs')

const chamada = (id, tipo, descricao) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Agent', input: { subagent_type: tipo, description: descricao } }] } })
const resposta = (id, texto) => JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text: texto }] }] } })
const comRelogio = () => { let t = 1_000_000; const d = criarDiarioDeAgentes({ agora: () => t }); return { d, passar: (s) => { t += s * 1000 } } }

test('agente que responde só no fim: o tempo é o da chamada até a resposta', () => {
  const { d, passar } = comRelogio()
  d.ver(chamada('a1', 'atlas-kit:escritor', 'Escrever projeto.md'))
  passar(51)
  d.ver(resposta('a1', 'pronto'))
  assert.deepStrictEqual(d.linhas(), ['atlas-kit:escritor: Escrever projeto.md (começou aos 0 s; levou 51 s)'])
})

test('mostra em que segundo do turno cada agente começou', () => {
  const { d, passar } = comRelogio()
  d.ver(JSON.stringify({ type: 'system', subtype: 'init' }))
  passar(30)
  d.ver(chamada('a1', 'atlas-kit:fiscal', 'Confirmar'))
  passar(40)
  d.ver(resposta('a1', 'ok'))
  passar(5)
  d.ver(chamada('a2', 'atlas-kit:qa', 'Revisar'))
  passar(100)
  d.ver(resposta('a2', 'ok'))
  assert.deepStrictEqual(d.linhas(), ['atlas-kit:fiscal: Confirmar (começou aos 30 s; levou 40 s)', 'atlas-kit:qa: Revisar (começou aos 75 s; levou 100 s)'])
})

test('agente em segundo plano: a resposta vem na hora e o fim é a última linha do próprio agente', () => {
  const { d, passar } = comRelogio()
  d.ver(chamada('a1', 'atlas-kit:implementador', 'Implementar M2'))
  d.ver(resposta('a1', 'Async agent launched successfully.'))
  passar(90)
  d.ver(JSON.stringify({ type: 'assistant', parent_tool_use_id: 'a1', message: { content: [{ type: 'text', text: 'trabalhando' }] } }))
  passar(110)
  d.ver(JSON.stringify({ type: 'user', parent_tool_use_id: 'a1', message: { content: [{ type: 'text', text: 'fim' }] } }))
  assert.deepStrictEqual(d.linhas(), ['atlas-kit:implementador: Implementar M2 (começou aos 0 s; levou 200 s)'])
})

test('agente em segundo plano: o aviso de que terminou cita a chamada e fecha o tempo', () => {
  const { d, passar } = comRelogio()
  d.ver(chamada('toolu_abc', 'atlas-kit:qa', 'Revisar M2'))
  passar(2)
  d.ver(resposta('toolu_abc', 'Async agent launched successfully. agentId: a8f3c2d1e (use it to follow up)'))
  passar(178)
  d.ver(JSON.stringify({ type: 'user', message: { content: [{ type: 'text', text: '<task-notification><task-id>a8f3c2d1e</task-id><status>completed</status></task-notification>' }] } }))
  assert.deepStrictEqual(d.linhas(), ['atlas-kit:qa: Revisar M2 (começou aos 0 s; levou 180 s)'])
})

test('resposta na hora e nenhum sinal do fim: não inventa tempo, mostra o começo da resposta para investigar', () => {
  const { d, passar } = comRelogio()
  d.ver(chamada('a1', 'atlas-kit:fiscal', 'Reproduzir pedido p001'))
  passar(1)
  d.ver(resposta('a1', 'Alguma  resposta\n nova que o teste não conhece'))
  assert.deepStrictEqual(d.linhas(), ['atlas-kit:fiscal: Reproduzir pedido p001 (começou aos 0 s; respondeu em 1 s e o fim não ficou registrado; resposta: "Alguma resposta nova que o teste não conhece")'])
})

test('agente que não respondeu até o fim do turno aparece como sem resposta', () => {
  const { d, passar } = comRelogio()
  d.ver(chamada('a1', 'atlas-kit:qa', 'Revisar'))
  passar(10)
  assert.deepStrictEqual(d.linhas(), ['atlas-kit:qa: Revisar (começou aos 0 s; sem resposta registrada)'])
})

test('limpar começa um turno novo: zera a lista e o relógio do turno', () => {
  const { d, passar } = comRelogio()
  d.ver(chamada('a1', 'atlas-kit:qa', 'Revisar'))
  passar(20)
  d.ver(resposta('a1', 'ok'))
  d.limpar()
  passar(300)
  d.ver(JSON.stringify({ type: 'system', subtype: 'init' }))
  passar(7)
  d.ver(chamada('a2', 'atlas-kit:fiscal', 'Confirmar'))
  passar(33)
  d.ver(resposta('a2', 'ok'))
  assert.deepStrictEqual(d.linhas(), ['atlas-kit:fiscal: Confirmar (começou aos 7 s; levou 33 s)'])
})

test('linha que não é JSON ou não tem agente não quebra nem entra na lista', () => {
  const { d } = comRelogio()
  d.ver('isto não é json')
  d.ver(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'b1', name: 'Bash', input: { command: 'git status' } }] } }))
  assert.deepStrictEqual(d.linhas(), [])
})

// 06/12/2026 (rodada das 19h41): os agentes terminaram aos 538 s e a construção só aos 1261 s. Os 12 minutos foram do coordenador
// sozinho, e o diário não dizia em quê. Guarda os comandos demorados do próprio coordenador (não os dos agentes).
const comando = (id, cmd, pai) => JSON.stringify({ type: 'assistant', ...(pai ? { parent_tool_use_id: pai } : {}), message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command: cmd } }] } })

test('comandos demorados do coordenador: quando começou, quanto levou e o comando', () => {
  const { d, passar } = comRelogio()
  d.ver(comando('c1', 'git status'))
  passar(2)
  d.ver(resposta('c1', 'limpo'))
  passar(8)
  d.ver(comando('c2', 'gh pr checks 3   --watch'))
  passar(300)
  d.ver(resposta('c2', 'ok'))
  assert.deepStrictEqual(d.comandosLentos(20), ['aos 10 s, levou 300 s: gh pr checks 3 --watch'])
})

test('comando de dentro de um agente não entra na lista do coordenador', () => {
  const { d, passar } = comRelogio()
  d.ver(chamada('a1', 'atlas-kit:qa', 'Revisar'))
  d.ver(comando('c1', 'npm test', 'a1'))
  passar(90)
  d.ver(JSON.stringify({ type: 'user', parent_tool_use_id: 'a1', message: { content: [{ type: 'tool_result', tool_use_id: 'c1', content: 'ok' }] } }))
  assert.deepStrictEqual(d.comandosLentos(20), [])
})

test('comando do coordenador que não terminou até o fim do turno aparece como sem resposta', () => {
  const { d, passar } = comRelogio()
  d.ver(comando('c1', 'gh run watch 9'))
  passar(40)
  d.ver(JSON.stringify({ type: 'result' }))
  assert.deepStrictEqual(d.comandosLentos(20), ['aos 0 s, sem resposta registrada: gh run watch 9'])
})

test('limpar zera também os comandos do coordenador', () => {
  const { d, passar } = comRelogio()
  d.ver(comando('c1', 'gh pr checks 3 --watch'))
  passar(60)
  d.ver(resposta('c1', 'ok'))
  d.limpar()
  assert.deepStrictEqual(d.comandosLentos(20), [])
})

// 07/12/2026: o fiscal foi chamado duas vezes no pedido de mudança e o registro não dizia o que ele tinha respondido na primeira.
test('respostas: guarda o fim da resposta dos agentes pedidos (é onde fica o RESULTADO)', () => {
  const { d, passar } = comRelogio()
  d.ver(chamada('a1', 'atlas-kit:fiscal', 'Confirmar pedido p001'))
  passar(80)
  d.ver(resposta('a1', 'x'.repeat(900) + ' RESULTADO: funciona\ncomputador: ok · celular: ok'))
  d.ver(chamada('a2', 'atlas-kit:qa', 'Revisar'))
  passar(10)
  d.ver(resposta('a2', 'tudo certo'))
  const r = d.respostas(/fiscal/, 60)
  assert.strictEqual(r.length, 1)
  assert.match(r[0], /^atlas-kit:fiscal: Confirmar pedido p001 → …/)
  assert.match(r[0], /RESULTADO: funciona computador: ok · celular: ok$/)
  assert.ok(r[0].length < 140)
})

test('respostas: agente sem resposta não entra', () => {
  const { d } = comRelogio()
  d.ver(chamada('a1', 'atlas-kit:fiscal', 'Confirmar'))
  assert.deepStrictEqual(d.respostas(/fiscal/, 60), [])
})
