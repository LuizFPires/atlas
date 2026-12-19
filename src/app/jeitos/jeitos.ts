// Os 10 jeitos de usar (Luiz, 12/12/2026): padrões do Atlas, prontos de antemão, cada um com arrumação própria.
// Os moldes (moldes.ts) são gerados do protótipo aprovado; aqui fica a porta de entrada segura: a lista dos jeitos,
// a limpeza das frases que vêm de fora e as telas prontas para mostrar.
import { criarMoldes, FRASES } from './moldes'
import { CSS_SOLTO } from './css-solto'
import { vestir, type TemaArte } from './arte'
import { cor6, corValida, cssDoTema, temaDoTrio, type Tema, type Trio } from './cores'
import type { EstiloDoJeito, TelaGuardada } from '../ponte-estilo'

export interface Jeito { k: number; nome: string; de: string; tema: Tema }

const GEIST = "'Geist Variable','Geist',system-ui,sans-serif"
const BASE = { menu: '#ffffff', menut: '#15131f', r: '14px', f: GEIST, ft: GEIST }

export const JEITOS: readonly Jeito[] = Object.freeze([
  { k: 1, nome: 'Vitrine', de: 'Fotos grandes e letra clássica, como uma loja elegante. Bom para beleza, moda e marcas premium.', tema: { ...BASE, bg: '#f3eee6', card: '#fbf8f2', b: '#e2d9c9', pri: '#1f1b17', prit: '#f3eee6', prid: '#6b5a3e', soft: '#e9dfcd', txt: '#1f1b17', mute: '#6b6153', menu: '#ebe4d6', menut: '#1f1b17', ft: "Georgia,'Times New Roman',serif" } },
  { k: 2, nome: 'Painel', de: 'Os números na frente: caixa, horários e metas. Bom para quem quer acompanhar o negócio.', tema: { ...BASE, bg: '#f3f2fd', card: '#ffffff', b: '#e6e3fb', pri: '#5b4bf0', prit: '#ffffff', prid: '#3f31c4', soft: '#e9e6ff', txt: '#15131f', mute: '#65627b', mon: '#e9e6ff', mont: '#3f31c4', r: '18px' } },
  { k: 3, nome: 'Linha do tempo', de: 'O dia inteiro como um calendário. Bom para agenda, aulas e atendimentos.', tema: { ...BASE, bg: '#ffffff', card: '#ffffff', b: '#e6e8ec', pri: '#2563eb', prit: '#ffffff', prid: '#1d4ed8', soft: '#e3edff', txt: '#0f172a', mute: '#5b6b80', r: '10px', rb: '10px' } },
  { k: 4, nome: 'Conversa', de: 'Sem menus: você fala ou escreve e o sistema faz. Bom para quem não gosta de telas cheias.', tema: { ...BASE, bg: '#0e1f1d', card: '#162c29', b: '#23403b', pri: '#3ddc97', prit: '#06231a', prid: '#7cf0bd', soft: '#173d33', txt: '#e9f5f1', mute: '#8fb3aa', menu: '#0a1716', menut: '#e9f5f1', r: '18px' } },
  { k: 5, nome: 'Um de cada vez', de: 'Letras gigantes e uma decisão por tela. Bom para usar em pé, com pressa, no balcão.', tema: { ...BASE, bg: '#0d0d0d', card: '#1b1b1b', b: '#2c2c2c', pri: '#ffd60a', prit: '#0d0d0d', prid: '#ffd60a', soft: '#2a2607', txt: '#ffffff', mute: '#9a9a9a', menu: '#000000', menut: '#ffffff', r: '0px', rb: '0px' } },
  { k: 6, nome: 'Cofre', de: 'Topo escuro e folha clara, como app de banco. Bom para finanças, cobranças e vendas.', tema: { ...BASE, bg: '#f5f4fa', card: '#ffffff', b: '#e7e5f0', pri: '#6f5ce8', prit: '#ffffff', prid: '#5a48d6', soft: '#ebe8ff', txt: '#121118', mute: '#66637a', menu: '#121118', menut: '#f5f4fa', r: '20px' } },
  { k: 7, nome: 'Quadro', de: 'Colunas e bilhetes para arrastar. Bom para acompanhar etapas: pedidos, obras, atendimentos.', tema: { ...BASE, bg: '#f7f1e6', card: '#fffdf8', b: '#e6dccb', pri: '#2a2622', prit: '#ffffff', prid: '#2a2622', soft: '#efe6d6', txt: '#2a2622', mute: '#6b6152', menu: '#efe6d6', menut: '#2a2622', r: '16px' } },
  { k: 8, nome: 'Lista', de: 'Simples como os ajustes do celular. Bom para cadastros e para quem quer zero enfeite.', tema: { ...BASE, bg: '#f2f2f6', card: '#ffffff', b: '#e3e3e8', pri: '#111111', prit: '#ffffff', prid: '#0a66d8', soft: '#e9e9ee', txt: '#111111', mute: '#636366', menu: '#fafafa', menut: '#111111', r: '12px', rb: '12px' } },
  { k: 9, nome: 'Mosaico', de: 'Blocos de tamanhos diferentes, tudo num relance. Bom para quem quer atalhos e resumo na mesma tela.', tema: { ...BASE, bg: '#eceef2', card: '#ffffff', b: '#dfe2e8', pri: '#ff6b35', prit: '#14161a', prid: '#b93a08', soft: '#ffe3d6', txt: '#14161a', mute: '#5b6270', menu: '#14161a', menut: '#ffffff', r: '28px' } },
  { k: 10, nome: 'Mural', de: 'Como uma rede social: fotos, histórias e perfis. Bom para mostrar o trabalho e para comunidades.', tema: { ...BASE, bg: '#ffffff', card: '#ffffff', b: '#ececec', pri: '#e0245e', prit: '#ffffff', prid: '#c81650', soft: '#ffe3ea', txt: '#151515', mute: '#6b6b6b', r: '16px' } },
])

/** O caminho completo em 5 telas (celular). */
export const PASSOS: readonly { nome: string; de: string }[] = Object.freeze([
  { nome: 'Apresentar', de: 'Mostra o que é e por que vale a pena.' },
  { nome: 'Descobrir', de: 'A pessoa encontra o que precisa.' },
  { nome: 'Usar', de: 'A função principal, simples e direta.' },
  { nome: 'Entender', de: 'As informações importantes, bem claras.' },
  { nome: 'Concluir', de: 'O próximo passo, fácil de terminar.' },
])

// Controles, separadores de linha/parágrafo, marcas de direção e espaços de largura zero.
// eslint-disable-next-line no-control-regex
const INVISIVEIS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069\uFEFF]/g

/**
 * As frases que vieram de fora (do Claude, adaptadas à ideia do cliente) viram uma lista do tamanho exato das do Atlas.
 * Frase que faltar, vier vazia ou não for texto fica com a do Atlas; resposta fora do formato é recusada inteira.
 */
export function limparFrases(entrada: unknown): string[] {
  if (!Array.isArray(entrada) || entrada.length !== FRASES.length) return [...FRASES]
  return FRASES.map((padrao, i) => {
    const v = entrada[i]
    if (typeof v !== 'string') return padrao
    const t = v.normalize('NFC').replace(INVISIVEIS, '').replace(/\s+/g, ' ').trim().slice(0, Math.max(24, padrao.length * 2))
    return t || padrao
  })
}

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/`/g, '&#96;')

type Moldes = ReturnType<typeof criarMoldes>
const prontos = new WeakMap<readonly string[], Moldes>()
function moldesDe(frases: readonly string[]): Moldes {
  let m = prontos.get(frases)
  if (!m) {
    // Tudo que se lê nas telas entra aqui como texto: nenhuma frase chega aos moldes sem passar pelo escape.
    m = criarMoldes(frases.length === FRASES.length ? frases.map((f) => escapar(String(f))) : FRASES.map(escapar))
    prontos.set(frases, m)
  }
  return m
}

/** Uma tela de celular (390 × 844) do jeito `k` (1 a 10), no passo `p` (0 a 4). */
export function telaCelular(k: number, p: number, frases: readonly string[] = FRASES, tema: TemaArte = 'barbearia'): string {
  const f = moldesDe(frases).KIT[k]?.[p]
  return f ? `<div class="real F kt k${k}">${vestir(f(), tema)}</div>` : ''
}

/** Uma tela de computador (1280 × 800) do jeito `k` (1 a 10): 0 início, 1 pessoas, 2 a ação principal. */
export function telaComputador(k: number, t: number, frases: readonly string[] = FRASES, tema: TemaArte = 'barbearia'): string {
  const f = moldesDe(frases).KW[k]?.[t]
  return f ? `<div class="real kt kw k${k}">${vestir(f(), tema)}</div>` : ''
}

const frase = (frases: readonly string[], padrao: string) => frases[FRASES.indexOf(padrao)] ?? padrao

/** Os nomes das 3 telas do computador, nas palavras da ideia do cliente. */
export function telasDoComputador(frases: readonly string[] = FRASES): string[] {
  return [frase(frases, 'Início'), frase(frases, 'Clientes'), frase(frases, 'Novo horário')]
}

/**
 * Regras de UI que valem para o sistema inteiro da obra, não só para as telas de escolha (Luiz, 12/12/2026, prints
 * "5 UX Laws" e "7 things I check before I call a UI done"). Vão escritas no design system da obra, para quem desenhar
 * as telas de verdade seguir.
 */
export const REGRAS_DE_UI: readonly string[] = Object.freeze([
  'Alinhamento: tudo numa mesma grade; nada fora de linha.',
  'Espaçamento: margens, respiros e vãos sempre na grade de 4 px (4, 8, 12, 16, 20, 24, 32).',
  'Hierarquia: em cada tela, um título, uma informação principal e um botão principal; o resto é apoio.',
  'Leitura: todo texto e toda letra de botão com contraste de 4,5 ou mais em relação ao fundo.',
  'Consistência: o mesmo botão, a mesma cor e o mesmo ícone querem dizer a mesma coisa em todas as telas.',
  'Estados: todo botão tem o jeito normal, apertado, carregando e desligado; toda lista tem a tela vazia e a tela de erro, com o que fazer em seguida.',
  'Tamanhos de tela: funciona no celular, no tablet e no computador; nada cortado nem espremido.',
  'O botão principal é grande, fica perto do polegar (embaixo, no celular) e é o único com a cor de destaque na tela.',
  'Poucas escolhas por tela; o que anda junto fica junto.',
])

/** As cores e medidas do jeito (com as cores do cliente, se ele trocou), no formato que o computador confere e guarda. */
export function estiloDoJeito(jeito: Jeito, trio: Trio | null | undefined): EstiloDoJeito {
  const t = temaDoTrio(jeito.tema, trio)
  return {
    nome: jeito.nome, de: jeito.de,
    fundo: cor6(t.bg), topo: cor6(t.menu), topoTxt: cor6(t.menut), destaque: cor6(t.pri), destTxt: cor6(t.prit), linha: cor6(t.b),
    raio: t.r,
    // Só as letras da lista fechada do computador (app/adaptadores/estilo.cjs, FONTES).
    fonte: t.ft.startsWith('Georgia') ? 'Georgia, serif' : "'Geist', system-ui, sans-serif",
  }
}

/** As 8 telas do jeito escolhido (5 de celular, 3 de computador), já com as frases e as cores, para o protótipo seguir. */
export function telasParaGuardar(jeito: Jeito, frases: readonly string[], trio: Trio | null | undefined, tema: TemaArte = 'barbearia', desenho?: DesenhoJeito | null): TelaGuardada[] {
  if (desenho) {
    const vars = cssDoTema(temaDoTrio(jeito.tema, trio))
    const pagina = (h: string) => `<style>${desenho.css}\n.at-jeito{${vars};background:var(--s-bg);color:var(--s-txt);font-family:var(--s-f)}</style><div class="at-jeito">${h}</div>`
    return [
      ...desenho.celular.map((h, p) => ({ nome: `celular-${p + 1}`, html: pagina(h) })),
      ...desenho.computador.map((h, t) => ({ nome: `computador-${t + 1}`, html: pagina(h) })),
    ]
  }
  // Página inteira: o CSS só deste jeito (sem aninhamento), as cores como variáveis e o molde. As cores passam por cssDoTema
  // (só #hex e fontes do Atlas), então nada de fora entra no <style>.
  const css = `${CSS_SOLTO[jeito.k]}\n.at-jeito{${cssDoTema(temaDoTrio(jeito.tema, trio))}}`
  const cerca = (html: string) => `<style>${css}</style><div class="at-jeito">${html}</div>`
  return [
    ...[0, 1, 2, 3, 4].map((p) => ({ nome: `celular-${p + 1}`, html: cerca(telaCelular(jeito.k, p, frases, tema)) })),
    ...[0, 1, 2].map((t) => ({ nome: `computador-${t + 1}`, html: cerca(telaComputador(jeito.k, t, frases, tema)) })),
  ]
}

/** O jeito 11, 12… ("Nenhum me agradou", 16/12/2026): uma das 10 arrumações com nome e cores novos. */
/** Luiz, 19/12/2026 04h25: o jeito novo DESENHADO DO ZERO pelo Claude (5 telas de celular, 3 de computador, um CSS que usa as
 *  variáveis --s-*). Já vem limpo do Atlas; aqui é conferido de novo e só aparece em quadro fechado (sem script). */
export interface DesenhoJeito { css: string; celular: string[]; computador: string[] }
export interface JeitoExtra { base: number; nome: string; de: string; trio: Trio; desenho?: DesenhoJeito }

const PERIGO = /<\s*(script|iframe|object|embed|link|meta|base|form)\b|\son[a-z]+\s*=|javascript\s*:|@import|url\s*\(\s*['"]?\s*(https?:|\/\/)/i
/** O desenho do jeito novo, conferido: 5 + 3 telas, tamanhos dentro do limite e nada que rode ou busque coisa fora. */
export function desenhoValido(v: unknown): DesenhoJeito | null {
  if (!v || typeof v !== 'object') return null
  const d = v as Record<string, unknown>
  const telas = (x: unknown, n: number) => (Array.isArray(x) && x.length === n && x.every((h) => typeof h === 'string' && h.length > 0 && h.length <= 40_000 && !PERIGO.test(h)) ? (x as string[]) : null)
  const celular = telas(d.celular, 5)
  const computador = telas(d.computador, 3)
  if (!celular || !computador || typeof d.css !== 'string' || d.css.length > 30_000 || PERIGO.test(d.css) || /<\//.test(d.css)) return null
  return { css: d.css, celular: [...celular], computador: [...computador] }
}

/** A página de uma tela do desenho, para o quadro fechado: só estilo, nada de fora. */
export function paginaDoDesenho(d: DesenhoJeito, tipo: 'celular' | 'computador', n: number, vars: string): string {
  const [w, h] = tipo === 'celular' ? [390, 844] : [1280, 800]
  const corpo = (tipo === 'celular' ? d.celular : d.computador)[n] ?? ''
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}body{${vars};background:var(--s-bg);color:var(--s-txt);font-family:var(--s-f)}\n${d.css}</style></head><body>${corpo}</body></html>`
}

/** O que o Claude devolveu para o jeito novo, conferido de novo na tela. Fora do formato: null (nada é aproveitado). */
export function jeitoNovoValido(v: unknown): JeitoExtra | null {
  if (!v || typeof v !== 'object') return null
  const j = v as Record<string, unknown>
  const texto = (t: unknown, max: number) => (typeof t === 'string' ? t.normalize('NFC').replace(INVISIVEIS, '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '')
  const nome = texto(j.nome, 24)
  if (!Number.isInteger(j.base) || !JEITOS.some((x) => x.k === j.base) || !nome) return null
  if (![j.a, j.b, j.c].every((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) && corValida(c))) return null
  const desenho = desenhoValido(j.desenho)
  return { base: j.base as number, nome, de: texto(j.de, 140), trio: { a: cor6(j.a as string), b: cor6(j.b as string), c: cor6(j.c as string) }, ...(desenho ? { desenho } : {}) }
}
