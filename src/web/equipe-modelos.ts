// Página de vendas: a equipe do Atlas por modelo do Claude (pedido do Luiz, 02/12/2026). Os números saem do próprio kit (o campo
// model de cada agente em .claude/agents), para nunca ficarem velhos quando um agente mudar de modelo. O mestre de obras (a linha)
// não é um arquivo de agente: entra no Sonnet, que é o modelo dele no plano Pro (no Max, o cliente escolhe).

export type ModeloClaude = 'opus' | 'sonnet' | 'haiku'
const AGENTES = import.meta.glob('../../.claude/agents/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

/**
 * Agentes do kit que NÃO trabalham na obra feita pelo app (Luiz, 05/12/2026): o visual vem da tela dos 3 estilos e a publicação é
 * feita por código no "Colocar no ar". Ficam no kit para quem usa o Claude Code direto, mas a página só conta quem trabalha na obra.
 */
export const FORA_DA_OBRA = ['designer', 'implantador']
const daObra = Object.entries(AGENTES).filter(([caminho]) => !FORA_DA_OBRA.some((a) => caminho.endsWith(`/${a}.md`))).map(([, texto]) => texto)

/** Conta os agentes de cada modelo a partir dos textos dos arquivos (frontmatter `model:`). */
export function contarPorModelo(textos: string[]): Record<ModeloClaude, number> {
  const n: Record<ModeloClaude, number> = { opus: 0, sonnet: 1, haiku: 0 } // 1 = o mestre de obras
  for (const t of textos) {
    const m = /^---[\s\S]*?^model:\s*(opus|sonnet|haiku)\s*$[\s\S]*?^---/m.exec(t)
    if (m) n[m[1] as ModeloClaude]++
  }
  return n
}

export const EQUIPE_POR_MODELO = contarPorModelo(daObra)
