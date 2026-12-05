#!/usr/bin/env node
// Design system completo da obra, por regra fixa e SEM IA (Luiz, 05/12/2026, revisão do agente designer).
// O cliente (ou o designer) escolhe pouco: 4 cores, a letra e o canto. O resto sai daqui, igual toda vez: cor do texto, cartão,
// erro/sucesso/aviso, escala de letras, espaços, componentes, regras de celular e o bloco de variáveis CSS que a obra usa.
// Também confere se dá para LER (contraste 4,5:1): texto ilegível em cima do topo ou do botão é trocado; a cor escolhida não muda.
// Este arquivo existe em dois lugares IGUAIS: app/adaptadores (a tela "3 estilos" usa) e .claude/hooks (o agente designer usa).
// Uso no kit: node .claude/hooks/design-system.cjs --nome "Couro" --de "quente e artesanal" --fundo "#FBF7F2" --topo "#2B211B"
//             --topoTxt "#FBF7F2" --destaque "#B5651D" --destTxt "#FFFFFF" --linha "#D9CFC4" --raio 10px --fonte "'Fraunces', Georgia, serif"
'use strict'

const COR = /^#[0-9a-fA-F]{6}$/
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()
const misturar = (a, b, t) => { const x = rgb(a); const y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)) }
function luz(h) {
  const [r, g, b] = rgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** Contraste entre duas cores (1 a 21). 4,5 ou mais = dá para ler texto normal. */
function contraste(a, b) {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}
const LE = 4.5
/** O texto dá para ler em cima do fundo? Se dá, fica. Se não, vira o escuro ou o claro que der mais leitura. */
function textoLegivel(fundo, texto) {
  if (contraste(fundo, texto) >= LE) return texto
  const melhor = ['#1A1A1A', '#FFFFFF'].filter((c) => contraste(fundo, c) >= LE).sort((a, b) => contraste(fundo, b) - contraste(fundo, a))[0]
  return melhor || (contraste(fundo, '#000000') >= contraste(fundo, '#FFFFFF') ? '#000000' : '#FFFFFF')
}

const valido = (e) => !!e && typeof e === 'object' && ['fundo', 'topo', 'topoTxt', 'destaque', 'destTxt', 'linha'].every((k) => typeof e[k] === 'string' && COR.test(e[k])) && typeof e.raio === 'string' && /^\d{1,2}px$/.test(e.raio) && typeof e.fonte === 'string' && e.fonte.length > 0 && e.fonte.length < 80 && !/[;{}<>\n]/.test(e.fonte)

/** Troca só o TEXTO que não dá para ler (no topo e no botão). Devolve o estilo e o que foi ajustado. */
function acertarEstilo(e) {
  if (!valido(e)) throw new Error('estilo-invalido')
  const topoTxt = textoLegivel(e.topo, e.topoTxt)
  const destTxt = textoLegivel(e.destaque, e.destTxt)
  const ajustes = []
  if (topoTxt !== e.topoTxt) ajustes.push('O texto do topo não dava para ler; troquei a cor do texto.')
  if (destTxt !== e.destTxt) ajustes.push('O texto do botão de destaque não dava para ler; troquei a cor do texto.')
  return { estilo: ajustes.length ? { ...e, topoTxt, destTxt } : e, ajustes }
}

/** As cores que o estilo não traz, tiradas das que ele traz. Tudo conferido contra o fundo. */
function derivar(e) {
  if (!valido(e)) throw new Error('estilo-invalido')
  const escuro = luz(e.fundo) < 0.2
  const texto = textoLegivel(e.fundo, escuro ? '#F2F2F2' : '#1A1A1A')
  let textoSuave = texto
  for (let t = 0.35; t > 0; t -= 0.05) { const c = misturar(texto, e.fundo, t); if (contraste(e.fundo, c) >= LE) { textoSuave = c; break } }
  let cartao = escuro ? misturar(e.fundo, '#FFFFFF', 0.07) : e.fundo.toUpperCase() === '#FFFFFF' ? misturar(e.fundo, '#000000', 0.03) : '#FFFFFF'
  if (contraste(cartao, texto) < LE) cartao = misturar(e.fundo, texto, 0.04)
  const noFundo = (cor) => { let c = cor; for (let i = 0; i < 12 && contraste(e.fundo, c) < LE; i++) c = misturar(c, texto, 0.15); return contraste(e.fundo, c) >= LE ? c : texto }
  const erro = noFundo(escuro ? '#F97066' : '#B42318')
  const sucesso = noFundo(escuro ? '#47CD89' : '#067647')
  const aviso = noFundo(escuro ? '#FDB022' : '#B54708')
  return { escuro, texto, textoSuave, cartao, erro, erroTxt: textoLegivel(erro, '#FFFFFF'), sucesso, sucessoTxt: textoLegivel(sucesso, '#FFFFFF'), aviso, avisoTxt: textoLegivel(aviso, '#FFFFFF'), destaqueSome: contraste(e.fundo, e.destaque) < 3 }
}

const LETRAS = [12, 14, 16, 20, 24, 32]
const ESPACOS = [4, 8, 12, 16, 24, 32, 48]
/** As variáveis CSS da obra (nome → valor). Quem constrói usa var(--nome), nunca o valor solto. */
function variaveisCss(e) {
  const d = derivar(e)
  const v = {
    '--cor-fundo': e.fundo, '--cor-cartao': d.cartao, '--cor-texto': d.texto, '--cor-texto-suave': d.textoSuave,
    '--cor-topo': e.topo, '--cor-topo-texto': e.topoTxt, '--cor-destaque': e.destaque, '--cor-destaque-texto': e.destTxt, '--cor-linha': e.linha,
    '--cor-erro': d.erro, '--cor-erro-texto': d.erroTxt, '--cor-sucesso': d.sucesso, '--cor-sucesso-texto': d.sucessoTxt, '--cor-aviso': d.aviso, '--cor-aviso-texto': d.avisoTxt,
    '--fonte': e.fonte, '--raio': e.raio, '--raio-pequeno': `${Math.min(parseInt(e.raio, 10), 6)}px`,
    '--sombra': d.escuro ? 'none' : '0 1px 2px rgba(0, 0, 0, 0.06), 0 4px 12px rgba(0, 0, 0, 0.08)', '--toque-minimo': '44px',
  }
  LETRAS.forEach((n, i) => { v[`--letra-${i + 1}`] = `${n}px` })
  ESPACOS.forEach((n, i) => { v[`--espaco-${i + 1}`] = `${n}px` })
  return v
}

const umaLinha = (t, max) => String(t ?? '').replace(/[\r\n`<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
/** O design-system.md completo. `cabecalho` e `sentimentos` são linhas já limpas por quem chama (o app cerca o texto do cliente). */
function montarDesignSystem(estilo, { sentimentos = [], cabecalho = [] } = {}) {
  const e = acertarEstilo(estilo).estilo
  const d = derivar(e)
  const v = variaveisCss(e)
  return [
    '# Design system da obra', '', ...cabecalho, ...(cabecalho.length ? [''] : []),
    `Estilo: ${umaLinha(e.nome, 40) || 'da obra'}. ${umaLinha(e.de, 160)}`.trim(),
    ...(sentimentos.length ? ['Sentimento desejado:', ...sentimentos, ''] : ['']),
    `Tema ${d.escuro ? 'escuro' : 'claro'}. Todas as combinações de texto e fundo abaixo foram conferidas: dá para ler (contraste 4,5 ou mais).`, '',
    '## Cores',
    `- fundo: ${e.fundo}`,
    `- cartão (caixas em cima do fundo): ${d.cartao}`,
    `- texto: ${d.texto} · texto suave (legendas, ajuda): ${d.textoSuave}`,
    `- topo: ${e.topo} (texto ${e.topoTxt})`,
    `- destaque: ${e.destaque} (texto ${e.destTxt}) — só para a ação principal da tela e para o que está selecionado`,
    `- linhas: ${e.linha}`,
    `- erro: ${d.erro} · sucesso: ${d.sucesso} · aviso: ${d.aviso} (em cima deles, texto ${d.erroTxt}, ${d.sucessoTxt} e ${d.avisoTxt})`,
    ...(d.destaqueSome ? ['- O destaque quase some no fundo: todo botão de destaque leva contorno de 1px na cor do texto.'] : []), '',
    '## Letras',
    `- fonte: ${e.fonte}`,
    `- tamanhos: ${LETRAS.map((n) => `${n}px`).join(', ')} (legenda, apoio, texto, subtítulo, título, título da tela)`,
    '- pesos: 400 no texto, 600 em botões e rótulos, 700 em títulos · altura da linha: 1,5 no texto e 1,2 nos títulos', '',
    '## Espaços',
    `- ${ESPACOS.map((n) => `${n}px`).join(', ')}. Dentro de um cartão: 16px. Entre cartões: 16px. Entre blocos da tela: 24px ou 32px.`, '',
    '## Botões e caixas', `- cantos: ${e.raio} (peças pequenas: ${v['--raio-pequeno']})`, '',
    '## Componentes',
    '- Botão principal: fundo destaque, texto do destaque, peso 600, altura mínima 44px. Um só por tela.',
    '- Botão secundário: fundo do cartão, contorno na cor das linhas, texto normal.',
    '- Botão de apagar: cor de erro. Sempre pede confirmação.',
    '- Campo: rótulo em cima (14px, 600), caixa com contorno das linhas, altura mínima 44px, letra 16px. Erro aparece embaixo do campo, na cor de erro, dizendo o que fazer.',
    '- Cartão: fundo do cartão, canto padrão, espaço interno 16px, sombra leve (tema claro) ou contorno das linhas (tema escuro).',
    '- Lista: linhas separadas pela cor das linhas, altura mínima 44px, o mais importante à esquerda e o número ou a ação à direita.',
    '- Navegação: topo na cor do topo; item atual marcado com o destaque.',
    '- Toda tela tem os três estados: vazio (uma frase e o botão do próximo passo), carregando (aviso curto) e erro (o que houve e o que fazer).', '',
    '## No celular',
    '- Tudo o que se toca tem 44px ou mais de altura e de largura.',
    '- Abaixo de 640px de largura: uma coluna só, tabela vira lista de cartões, botões ocupam a largura toda.',
    '- Campos com letra de 16px (menor que isso, o iPhone dá zoom sozinho). Nada depende de passar o mouse em cima.',
    '- Respeite a área segura do aparelho (entalhe e barra de baixo).', '',
    '## Regras de uso',
    '- Use sempre as variáveis abaixo, `var(--cor-destaque)`, `var(--espaco-4)`. Nunca escreva cor, tamanho de letra ou espaço solto no código.',
    '- Erro, sucesso e aviso nunca só pela cor: sempre com texto ou ícone junto.',
    '- Foco visível em tudo o que se clica (contorno de 2px na cor do destaque ou do texto).',
    '- Cor nova só entra aqui, neste arquivo, antes de entrar no código.', '',
    '```css', ':root {', ...Object.entries(v).map(([k, val]) => `  ${k}: ${val};`), '}', '```', '',
  ].join('\n')
}

if (require.main === module) {
  const a = process.argv.slice(2)
  const e = {}
  for (let i = 0; i < a.length - 1; i += 2) e[a[i].replace(/^--/, '')] = a[i + 1]
  try {
    const { ajustes } = acertarEstilo(e)
    for (const x of ajustes) console.error(`AJUSTE: ${x}`)
    process.stdout.write(montarDesignSystem(e))
  } catch {
    console.error('Estilo inválido. Informe --fundo --topo --topoTxt --destaque --destTxt --linha (cores #RRGGBB), --raio (ex.: 10px) e --fonte.')
    process.exit(1)
  }
}

module.exports = { contraste, textoLegivel, acertarEstilo, derivar, variaveisCss, montarDesignSystem }
