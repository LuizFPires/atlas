// Autoteste com o Claude DE VERDADE (item 2 da revisão geral, Luiz 02/12/2026). Roda no GitHub com a chave da API guardada no
// segredo ANTHROPIC_API_KEY (o Atlas nunca guarda chave: ela entra só neste teste, na chamada ao Claude Code). Usa o MESMO caminho
// do Atlas (projeto-comum.cjs, prototipo.cjs, ajuda.cjs), com o modelo mais barato para gastar pouco:
//   1. desenha o protótipo de uma obra pequena (mapa + telas) e confere que a versão 1 foi gravada com telas de verdade;
//   2. pede uma mudança no protótipo e confere que virou a versão 2;
//   3. pergunta à Ajuda do Atlas e confere que ela responde em português, sem mandar abrir outro programa.
// Uso: ANTHROPIC_API_KEY=… node scripts/autoteste-claude.cjs   (sai com 1 se algo falhar; sem a chave, só avisa e sai com 0)
'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { executarClaude } = require('../app/seguro.cjs')
const { criarDisparo } = require('../app/adaptadores/projeto-comum.cjs')
const { criarPrototipo } = require('../app/adaptadores/prototipo.cjs')
const { criarAjuda } = require('../app/adaptadores/ajuda.cjs')

const chave = process.env.ANTHROPIC_API_KEY
if (!chave) { console.log('::warning::Sem o segredo ANTHROPIC_API_KEY: o teste com o Claude de verdade não rodou.'); process.exit(0) }

const MODELO = ['--model', process.env.MODELO_TESTE || 'claude-haiku-5-5']
const ESTILO = { id: 'teste', nome: 'Claro', de: 'teste', fundo: '#FFFFFF', topo: '#1F2937', topoTxt: '#FFFFFF', destaque: '#2563EB', destTxt: '#FFFFFF', linha: '#E5E7EB', raio: '10px', fonte: "'Geist', system-ui, sans-serif" }
const RELATO = 'Tenho uma barbearia pequena. Quero só DUAS telas no celular: a agenda do dia (horários com o nome do cliente) e o cadastro de um horário novo (nome, serviço e hora). Nada além disso.'

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-claude-'))
const raiz = path.join(base, 'Obras'); const dadosApp = path.join(base, 'dados')
fs.mkdirSync(path.join(raiz, 'barbearia'), { recursive: true }); fs.mkdirSync(dadosApp, { recursive: true })
// A chave entra só aqui (o Atlas passa ao Claude um ambiente mínimo, sem chave nenhuma).
const executar = (args, o = {}) => executarClaude(args, { ...o, env: { ...(o.env || {}), ANTHROPIC_API_KEY: chave } })
const disparo = criarDisparo({ raiz, dadosApp, claudeEstado: async () => ({ conectado: true }), executar, modelo: () => MODELO })

const checks = []
const ok = (nome, cond, detalhe = '') => { checks.push(!!cond); console.log(`${cond ? 'OK ' : 'ERRO'} ${nome}${detalhe ? ` — ${detalhe}` : ''}`) }
const tempo = async (nome, f) => { const t = Date.now(); try { return await f() } finally { console.log(`   (${nome}: ${Math.round((Date.now() - t) / 1000)} s)`) } }

;(async () => {
  const p = criarPrototipo({ raiz, disparo })
  let e = null
  try { e = await tempo('protótipo', () => p.desenhar('barbearia', 'Barbearia do teste', ESTILO, RELATO)) } catch (x) { ok('Desenhar o protótipo', false, String(x && x.message)) }
  if (e) {
    const v = e.versoes[0]
    ok('Desenhar o protótipo: versão 1 gravada', e.atual === 1 && !!v)
    ok('Telas desenhadas (1 a 6)', v && v.telas.length >= 1 && v.telas.length <= 6, v && `${v.telas.length} telas: ${v.telas.map((t) => t.nome).join(', ')}`)
    ok('Cada tela tem HTML de verdade', v && v.telas.every((t) => typeof t.html === 'string' && t.html.length > 200 && /<div|<section|<main/i.test(t.html)))
    let r = null
    try { r = await tempo('mudança', () => p.ajustar('barbearia', 'Deixe o botão principal verde e escreva "Marcar horário" nele.')) } catch (x) { ok('Pedir mudança no protótipo', false, String(x && x.message)) }
    if (r) ok('Pedir mudança no protótipo: versão 2', r.estado.atual === 2, r.resposta)
  }
  const ajuda = criarAjuda({ raiz, dadosApp, disparo, shell: {} })
  let a = null
  try { a = await tempo('ajuda', () => ajuda.conversar({ origem: 'menu', pasta: 'barbearia' }, [], 'Como eu faço para pedir uma mudança no meu sistema depois de pronto?')) } catch (x) { ok('Ajuda responde', false, String(x && x.message)) }
  if (a) {
    ok('Ajuda responde', typeof a.texto === 'string' && a.texto.length > 10, a.texto.slice(0, 160))
    ok('Ajuda não manda usar outro programa', !/terminal|claude code|vs ?code|chatgpt/i.test(JSON.stringify(a)))
  }
  const tudo = checks.length > 0 && checks.every(Boolean)
  console.log(`\n${tudo ? 'TUDO CERTO' : 'FALHOU'}`)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n## Atlas com o Claude de verdade (autoteste)\n- Resultado: **${tudo ? 'tudo certo' : 'FALHOU'}** (${checks.filter(Boolean).length} de ${checks.length})\n`)
  process.exit(tudo ? 0 : 1)
})().catch((x) => { console.error(x); process.exit(1) })
