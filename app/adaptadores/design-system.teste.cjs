'use strict'
// Design system completo da obra, por regra fixa (Luiz, 05/12/2026: revisão do agente designer).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { contraste, textoLegivel, acertarEstilo, derivar, montarDesignSystem, variaveisCss } = require('./design-system.cjs')

const CLARO = { nome: 'Couro', de: 'Quente', fundo: '#FBF7F2', topo: '#2B211B', topoTxt: '#FBF7F2', destaque: '#A35A18', destTxt: '#FFFFFF', linha: '#D9CFC4', raio: '10px', fonte: "'Fraunces', Georgia, serif" }
const ESCURO = { nome: 'Noite', de: 'Sóbrio', fundo: '#0F1115', topo: '#161A20', topoTxt: '#E8EAED', destaque: '#A3E635', destTxt: '#0F1115', linha: '#2A2F38', raio: '14px', fonte: "'Geist', system-ui, sans-serif" }

test('contraste: preto no branco é 21; cinza médio no branco não chega a 4,5', () => {
  assert.equal(Math.round(contraste('#000000', '#FFFFFF')), 21)
  assert.equal(contraste('#FFFFFF', '#000000'), contraste('#000000', '#FFFFFF'))
  assert.ok(contraste('#777777', '#FFFFFF') < 4.5)
  assert.ok(contraste('#767676', '#FFFFFF') >= 4.5)
})

test('texto legível: mantém a cor que já dá para ler e troca a que não dá', () => {
  assert.equal(textoLegivel('#2B211B', '#FBF7F2'), '#FBF7F2')
  const novo = textoLegivel('#F2E94E', '#FFFFFF') // branco no amarelo: ilegível
  assert.notEqual(novo, '#FFFFFF')
  assert.ok(contraste('#F2E94E', novo) >= 4.5)
  for (const fundo of ['#808080', '#777777', '#7A7A7A', '#FF0000', '#00FF00', '#0000FF', '#959595']) assert.ok(contraste(fundo, textoLegivel(fundo, fundo)) >= 4.5, fundo)
})

test('acertar o estilo: texto ilegível no topo ou no botão é trocado e o ajuste é contado; estilo bom não muda', () => {
  const ruim = { ...CLARO, destaque: '#F2E94E', destTxt: '#FFFFFF', topo: '#EEEEEE', topoTxt: '#FFFFFF' }
  const r = acertarEstilo(ruim)
  assert.ok(contraste(r.estilo.destaque, r.estilo.destTxt) >= 4.5)
  assert.ok(contraste(r.estilo.topo, r.estilo.topoTxt) >= 4.5)
  assert.equal(r.ajustes.length, 2)
  assert.equal(r.estilo.destaque, '#F2E94E', 'a cor que o cliente escolheu não muda; só o texto em cima dela')
  assert.deepEqual(acertarEstilo(CLARO), { estilo: CLARO, ajustes: [] })
})

test('derivar: texto, texto suave, cartão e cores de erro, sucesso e aviso, todos legíveis no fundo (claro e escuro)', () => {
  for (const e of [CLARO, ESCURO, { ...CLARO, fundo: '#FFFFFF' }, { ...ESCURO, fundo: '#000000' }, { ...CLARO, fundo: '#8A8A8A' }]) {
    const d = derivar(e)
    for (const k of ['texto', 'textoSuave', 'erro', 'sucesso', 'aviso']) assert.ok(contraste(e.fundo, d[k]) >= 4.5, `${k} em ${e.fundo}: ${d[k]}`)
    for (const k of ['erro', 'sucesso', 'aviso']) assert.ok(contraste(d[k], d[`${k}Txt`]) >= 4.5, `${k}Txt`)
    assert.ok(contraste(d.cartao, d.texto) >= 4.5)
    assert.match(d.cartao, /^#[0-9A-F]{6}$/)
    assert.notEqual(d.cartao, e.fundo.toUpperCase())
  }
  assert.equal(derivar(ESCURO).escuro, true)
  assert.equal(derivar(CLARO).escuro, false)
})

test('destaque que some no fundo: o botão ganha contorno (regra escrita no arquivo)', () => {
  const some = { ...CLARO, fundo: '#FFFFFF', destaque: '#F4F4F0', destTxt: '#1A1A1A' }
  assert.equal(derivar(some).destaqueSome, true)
  assert.match(montarDesignSystem(some), /contorno/i)
  assert.equal(derivar(CLARO).destaqueSome, false)
})

test('o arquivo sai completo: cores com papel, letras com escala, espaços, componentes, celular e o bloco de variáveis', () => {
  const md = montarDesignSystem(CLARO, { sentimentos: ['acolhedor'], cabecalho: ['> regra do cliente'] })
  for (const re of [/^# Design system da obra/m, /^> regra do cliente/m, /Estilo: Couro\. Quente/, /acolhedor/, /^## Cores/m, /- fundo: #FBF7F2/, /- destaque: #A35A18 \(texto #FFFFFF\)/, /- erro: #[0-9A-F]{6}/, /^## Letras/m, /12px.*14px.*16px.*20px.*24px.*32px/s, /^## Espaços/m, /4px.*8px.*12px.*16px.*24px.*32px.*48px/s, /^## Componentes/m, /Botão principal/, /Campo/, /Cartão/, /Lista/, /vazio/i, /carregando/i, /^## No celular/m, /44px/, /^## Regras de uso/m, /var\(--/, /^```css\n:root \{/m, /--cor-fundo: #FBF7F2;/, /--raio: 10px;/, /--fonte: 'Fraunces', Georgia, serif;/]) assert.match(md, re)
  assert.ok(md.length < 6000, `curto o bastante para quem constrói ler inteiro (${md.length})`)
})

test('as variáveis do bloco CSS são as mesmas que as regras mandam usar', () => {
  const v = variaveisCss(CLARO)
  for (const k of ['--cor-fundo', '--cor-cartao', '--cor-texto', '--cor-texto-suave', '--cor-topo', '--cor-topo-texto', '--cor-destaque', '--cor-destaque-texto', '--cor-linha', '--cor-erro', '--cor-sucesso', '--cor-aviso', '--fonte', '--raio', '--espaco-1', '--espaco-7', '--letra-1', '--letra-6', '--toque-minimo']) assert.ok(Object.hasOwn(v, k), k)
  assert.equal(v['--toque-minimo'], '44px')
})

test('estilo torto não vira arquivo (cor fora do formato)', () => {
  assert.throws(() => montarDesignSystem({ ...CLARO, fundo: 'red' }), /estilo-invalido/)
})

test('a cópia do kit (.claude/hooks) é igual à do app', () => {
  assert.equal(fs.readFileSync(path.join(__dirname, '..', '..', '.claude', 'hooks', 'design-system.cjs'), 'utf8'), fs.readFileSync(path.join(__dirname, 'design-system.cjs'), 'utf8'))
})
