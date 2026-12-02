// Página de vendas: a equipe do Atlas por modelo do Claude (pedido do Luiz, 02/12/2026). Os números saem do próprio kit (o campo
// model de cada agente em .claude/agents), para nunca ficarem velhos quando um agente mudar de modelo. O mestre de obras (a linha)
// não é um arquivo de agente: entra no Sonnet, que é o modelo dele no plano Pro (no Max, o cliente escolhe).

export type ModeloClaude = 'opus' | 'sonnet' | 'haiku'
const AGENTES = import.meta.glob('../../.claude/agents/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

/** Conta os agentes de cada modelo a partir dos textos dos arquivos (frontmatter `model:`). */
export function contarPorModelo(textos: string[]): Record<ModeloClaude, number> {
  const n: Record<ModeloClaude, number> = { opus: 0, sonnet: 1, haiku: 0 } // 1 = o mestre de obras
  for (const t of textos) {
    const m = /^---[\s\S]*?^model:\s*(opus|sonnet|haiku)\s*$[\s\S]*?^---/m.exec(t)
    if (m) n[m[1] as ModeloClaude]++
  }
  return n
}

export const EQUIPE_POR_MODELO = contarPorModelo(Object.values(AGENTES))
