// Luiz, 18/12/2026: as abas Obra · Protótipo ficam no centro do topo, sempre no mesmo lugar.
// Luiz, 20/12/2026: nunca por cima de outro botão. Se o centro bater em algo do topo (a barra de ícones cresceu, a janela é
// estreita, o título é comprido), as abas entram na fila, logo antes da barra.
export interface Caixa { left: number; right: number; top: number; bottom: number; width: number }

/** As abas, se ficassem no centro do topo, encostariam em algum outro item da mesma faixa de altura? Folga de 12 px. */
export function abasNoCentroBatem(topo: Caixa, larguraAbas: number, outros: Caixa[], faixaTopo?: number, faixaBase?: number): boolean {
  const meio = (topo.left + topo.right) / 2
  const esq = meio - larguraAbas / 2 - 12
  const dir = meio + larguraAbas / 2 + 12
  const cima = faixaTopo ?? topo.top
  const baixo = faixaBase ?? topo.bottom
  return outros.some((o) => o.width > 2 && o.right > esq && o.left < dir && o.bottom > cima && o.top < baixo)
}
