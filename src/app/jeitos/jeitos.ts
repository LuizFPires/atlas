// Os 10 jeitos de usar (Luiz, 12/12/2026): padrões do Atlas, prontos de antemão, cada um com arrumação própria.
// Os moldes (moldes.ts) são gerados do protótipo aprovado; aqui fica a porta de entrada segura: a lista dos jeitos,
// a limpeza das frases que vêm de fora e as telas prontas para mostrar.
import { criarMoldes, FRASES } from './moldes'
import type { Tema } from './cores'

export interface Jeito { k: number; nome: string; de: string; tema: Tema }

const GEIST = "'Geist Variable','Geist',system-ui,sans-serif"
const BASE = { menu: '#ffffff', menut: '#15131f', r: '14px', f: GEIST, ft: GEIST }

export const JEITOS: readonly Jeito[] = Object.freeze([
  { k: 1, nome: 'Vitrine', de: 'Fotos grandes e letra clássica, como uma loja elegante. Bom para beleza, moda e marcas premium.', tema: { ...BASE, bg: '#f3eee6', card: '#fbf8f2', b: '#e2d9c9', pri: '#1f1b17', prit: '#f3eee6', prid: '#6b5a3e', soft: '#e9dfcd', txt: '#1f1b17', mute: '#7d7263', menu: '#ebe4d6', menut: '#1f1b17', ft: "Georgia,'Times New Roman',serif" } },
  { k: 2, nome: 'Painel', de: 'Os números na frente: caixa, horários e metas. Bom para quem quer acompanhar o negócio.', tema: { ...BASE, bg: '#f3f2fd', card: '#ffffff', b: '#e6e3fb', pri: '#5b4bf0', prit: '#ffffff', prid: '#3f31c4', soft: '#e9e6ff', txt: '#15131f', mute: '#6f6c85', mon: '#e9e6ff', mont: '#3f31c4', r: '18px' } },
  { k: 3, nome: 'Linha do tempo', de: 'O dia inteiro como um calendário. Bom para agenda, aulas e atendimentos.', tema: { ...BASE, bg: '#ffffff', card: '#ffffff', b: '#e6e8ec', pri: '#2563eb', prit: '#ffffff', prid: '#1d4ed8', soft: '#e3edff', txt: '#0f172a', mute: '#64748b', r: '10px', rb: '10px' } },
  { k: 4, nome: 'Conversa', de: 'Sem menus: você fala ou escreve e o sistema faz. Bom para quem não gosta de telas cheias.', tema: { ...BASE, bg: '#0e1f1d', card: '#162c29', b: '#23403b', pri: '#3ddc97', prit: '#06231a', prid: '#7cf0bd', soft: '#173d33', txt: '#e9f5f1', mute: '#8fb3aa', menu: '#0a1716', menut: '#e9f5f1', r: '18px' } },
  { k: 5, nome: 'Um de cada vez', de: 'Letras gigantes e uma decisão por tela. Bom para usar em pé, com pressa, no balcão.', tema: { ...BASE, bg: '#0d0d0d', card: '#1b1b1b', b: '#2c2c2c', pri: '#ffd60a', prit: '#0d0d0d', prid: '#ffd60a', soft: '#2a2607', txt: '#ffffff', mute: '#9a9a9a', menu: '#000000', menut: '#ffffff', r: '0px', rb: '0px' } },
  { k: 6, nome: 'Cofre', de: 'Topo escuro e folha clara, como app de banco. Bom para finanças, cobranças e vendas.', tema: { ...BASE, bg: '#f5f4fa', card: '#ffffff', b: '#e7e5f0', pri: '#8b7cf6', prit: '#ffffff', prid: '#5a48d6', soft: '#ebe8ff', txt: '#121118', mute: '#777488', menu: '#121118', menut: '#f5f4fa', r: '20px' } },
  { k: 7, nome: 'Quadro', de: 'Colunas e bilhetes para arrastar. Bom para acompanhar etapas: pedidos, obras, atendimentos.', tema: { ...BASE, bg: '#f7f1e6', card: '#fffdf8', b: '#e6dccb', pri: '#2a2622', prit: '#ffffff', prid: '#2a2622', soft: '#efe6d6', txt: '#2a2622', mute: '#857a6a', menu: '#efe6d6', menut: '#2a2622', r: '16px' } },
  { k: 8, nome: 'Lista', de: 'Simples como os ajustes do celular. Bom para cadastros e para quem quer zero enfeite.', tema: { ...BASE, bg: '#f2f2f6', card: '#ffffff', b: '#e3e3e8', pri: '#111111', prit: '#ffffff', prid: '#0a66d8', soft: '#e9e9ee', txt: '#111111', mute: '#86868b', menu: '#fafafa', menut: '#111111', r: '12px', rb: '12px' } },
  { k: 9, nome: 'Mosaico', de: 'Blocos de tamanhos diferentes, tudo num relance. Bom para quem quer atalhos e resumo na mesma tela.', tema: { ...BASE, bg: '#eceef2', card: '#ffffff', b: '#dfe2e8', pri: '#ff6b35', prit: '#ffffff', prid: '#c2410c', soft: '#ffe3d6', txt: '#14161a', mute: '#6b7280', menu: '#14161a', menut: '#ffffff', r: '28px' } },
  { k: 10, nome: 'Mural', de: 'Como uma rede social: fotos, histórias e perfis. Bom para mostrar o trabalho e para comunidades.', tema: { ...BASE, bg: '#ffffff', card: '#ffffff', b: '#ececec', pri: '#ff3d6e', prit: '#ffffff', prid: '#d81b56', soft: '#ffe3ea', txt: '#151515', mute: '#8a8a8a', r: '16px' } },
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
export function telaCelular(k: number, p: number, frases: readonly string[] = FRASES): string {
  const f = moldesDe(frases).KIT[k]?.[p]
  return f ? `<div class="real F kt k${k}">${f()}</div>` : ''
}

/** Uma tela de computador (1280 × 800) do jeito `k` (1 a 10): 0 início, 1 pessoas, 2 a ação principal. */
export function telaComputador(k: number, t: number, frases: readonly string[] = FRASES): string {
  const f = moldesDe(frases).KW[k]?.[t]
  return f ? `<div class="real kt kw k${k}">${f()}</div>` : ''
}

const frase = (frases: readonly string[], padrao: string) => frases[FRASES.indexOf(padrao)] ?? padrao

/** Os nomes das 3 telas do computador, nas palavras da ideia do cliente. */
export function telasDoComputador(frases: readonly string[] = FRASES): string[] {
  return [frase(frases, 'Início'), frase(frases, 'Clientes'), frase(frases, 'Novo horário')]
}
