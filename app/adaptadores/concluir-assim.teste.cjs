// Luiz (29/12/2026 14h35, FIO): escolheu "Concluir assim" e a obra pediu de novo; e pediu a chave num arquivo do Bloco de Notas.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { concluirAssim } = require('./concluir-assim.cjs')
const { pedeSegredoEmArquivo } = require('./segredo-em-arquivo.cjs')
const { opcoesDaFala } = require('./construcao.cjs')
const { criarOcorrencias } = require('./ocorrencias.cjs')

const HOOK = path.join(__dirname, '..', '..', '.claude', 'hooks', 'ocorrencias.cjs')
const PEDIDO = 'Abra o site da Anthropic (console.anthropic.com), entre na sua conta e crie uma chave nova em API Keys; copie a chave que aparece. Cole essa chave num arquivo de texto (Bloco de Notas) e salve. Aqui no Atlas, toque em Enviar arquivo, escolha esse arquivo e toque em Já enviei o arquivo: continuar.'
const plano = (construir = 'x') => `# PLAN\n\n## Milestone 44 — Pós-obra p040\npeso: 1\n- [x] Construir: a\nNotas: ok\n\n## Milestone 45 — Pós-obra p041\npeso: 1\n- [${construir}] Construir: aplicar\n- [ ] Testar o que foi feito: com dados reais\n- [x] Conferir com o protótipo aprovado\nNotas: Decisões (29/12)\nMedição: linha 2\n`
function obra({ construir, ocs = [] } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-ca-')); const cwd = path.join(raiz, 'obra')
  fs.mkdirSync(path.join(cwd, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(cwd, 'PLAN.md'), plano(construir))
  fs.writeFileSync(path.join(cwd, 'docs', 'ocorrencias.json'), JSON.stringify({ proximo_id: 20, ocorrencias: ocs }))
  return { raiz, cwd, plan: () => fs.readFileSync(path.join(cwd, 'PLAN.md'), 'utf8'), livro: () => JSON.parse(fs.readFileSync(path.join(cwd, 'docs', 'ocorrencias.json'), 'utf8')).ocorrencias }
}
const oc = (id, m, extra = {}) => ({ id, status: 'aberta', servico: 'Anthropic', motivo: 'x', acao: 'y', bloqueia: [`${m}:Testar o que foi feito`], criada_em: '2026-12-29T17:35:21Z', tentativas: [], ...extra })
const hoje = () => new Date('2026-12-29T17:31:00Z')

test('Concluir assim, só faltando o teste: marca, anota quem decidiu e fecha a ocorrência daquela etapa (e só dela)', () => {
  const o = obra({ ocs: [oc(13, 'M45'), oc(14, 'M12')] })
  assert.deepEqual(concluirAssim(o.cwd, 'Concluir assim, sem a prova', hoje), [45])
  assert.doesNotMatch(o.plan(), /- \[ \]/)
  assert.match(o.plan(), /^Notas: Decisões \(29\/12\) \| concluída pelo dono sem conferência \(29\/12\): falta o teste com dados reais\.$/m)
  assert.match(o.plan(), /^Notas: ok$/m)
  assert.match(o.plan(), /Medição: linha 2/)
  assert.deepEqual(o.livro().map((x) => x.status), ['resolvida', 'aberta'])
})
test('ainda há o que construir, ou outra escolha: o Atlas não marca nada', () => {
  const o = obra({ construir: ' ' }); const antes = o.plan()
  assert.deepEqual(concluirAssim(o.cwd, 'Concluir assim', hoje), [])
  assert.equal(o.plan(), antes)
  const p = obra()
  assert.deepEqual(concluirAssim(p.cwd, 'Rodar a prova de verdade', hoje), [])
  assert.match(p.plan(), /- \[ \] Testar/)
})
test('chave em arquivo é reconhecida; planilha, nota fiscal e campo de chave continuam valendo', () => {
  for (const t of [PEDIDO, 'Você envia a chave do Claude por "Enviar arquivo", num arquivo de texto só com ela.', 'Escreva a senha no Bloco de Notas e envie']) assert.equal(pedeSegredoEmArquivo(t), true, t)
  for (const t of ['Baixe a planilha no site da Caixa. Depois, aqui no Atlas, toque em "Enviar arquivo".', 'Envie um arquivo com a chave de acesso da nota', 'Cole a chave no campo de chave do Atlas.', 'Entre com a sua senha no site e baixe o arquivo.', '']) assert.equal(pedeSegredoEmArquivo(t), false, t)
})
test('o kit recusa registrar o pedido de chave em arquivo, com a mesma regra do Atlas', () => {
  const o = obra()
  const abrir = (pessoa, destino) => spawnSync(process.execPath, [HOOK, 'abrir', '--servico', 'Anthropic', '--motivo', 'falta a chave', '--acao', 'rodar', '--pessoa', pessoa, '--destino', destino], { cwd: o.cwd, env: { ...process.env, CLAUDE_PROJECT_DIR: o.cwd }, encoding: 'utf8' })
  const r = abrir(PEDIDO, 'arquivo')
  assert.equal(r.status, 1); assert.match(r.stderr, /NUNCA vão em arquivo/); assert.equal(o.livro().length, 0)
  assert.equal(abrir('Cole a chave no campo de chave do Atlas.', 'atlas').status, 0)
  const regra = (f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => /^const (RE_ARQUIVO_DE_CHAVE|RE_SEGREDO|RE_SENHA_EM_TEXTO|pedeSegredoEmArquivo) /.test(l))
  assert.equal(regra(HOOK).length, 4)
  assert.deepEqual(regra(HOOK), regra(path.join(__dirname, 'segredo-em-arquivo.cjs')))
})
test('a opção "envie a chave num arquivo" não vira botão; sobra concluir ou tentar mais tarde', () => {
  const ops = opcoesDaFala('Preciso que você decida.\nOPÇÃO 1: Aprovar o gasto e enviar a chave | Você envia a chave do Claude por "Enviar arquivo", num arquivo de texto só com ela | ~20 a 30 min | ~80 a 150 mil tokens (recomendada)\nOPÇÃO 2: Concluir assim, sem a prova | A etapa fecha sem a medição | na hora | ~10 mil tokens')
  assert.ok(!ops.some((x) => /chave/i.test(x.rotulo)))
  assert.equal(ops[0].rotulo, 'Concluir assim, sem a prova')
  assert.equal(ops.filter((x) => x.recomendada).length, 1)
  assert.equal(ops.filter((x) => /^concluir assim/i.test(x.rotulo)).length, 1)
  assert.ok(ops.some((x) => x.rotulo === 'Tentar mais tarde' && x.pausa))
})
test('ocorrência antiga pedindo a chave em arquivo: some da tela e fecha com o motivo; as outras ficam', async () => {
  const o = obra({ ocs: [oc(14, 'M45', { pessoa: PEDIDO, destino: 'arquivo' }), oc(15, 'M45', { servico: 'Caixa', pessoa: 'Baixe a planilha no site da Caixa. Toque em Enviar arquivo.', destino: 'arquivo' })] })
  const a = criarOcorrencias({ raiz: o.raiz, cofre: { guardar: async () => {} } })
  assert.deepEqual((await a.paraVoce('obra')).map((x) => x.id), [15])
  assert.deepEqual(o.livro().map((x) => x.status), ['resolvida', 'aberta'])
  assert.match(o.livro()[0].nota_final, /nunca vai em arquivo/)
})
