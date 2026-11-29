/**
 * Capa 3D da obra que falta terminar. Luiz, 29/11/2026: escolheu a opção B do quadro, "Planta saindo do papel": a planta azul
 * no chão (com o quadriculado e as paredes desenhadas) e o prédio subindo dela só em linhas lime, ainda transparente; em cima,
 * o andar que vem, tracejado. Regra: canteiro sempre 3D. Só SVG (nada de WebGL por cartão): leve mesmo com muitas obras na tela.
 */
const S = 0.8
const CX = 200
const CY = 68
/** Ponto do lote (x, y no chão; z para cima) na tela. */
const p = (x: number, y: number, z = 0) => `${(CX + (x - y) * 0.866 * S).toFixed(1)},${(CY + (x + y) * 0.5 * S - z * S).toFixed(1)}`
const quad = (x: number, y: number, w: number, d: number, z: number) => [p(x, y, z), p(x + w, y, z), p(x + w, y + d, z), p(x, y + d, z)].join(' ')

interface Traco { stroke?: string; strokeWidth?: number; strokeDasharray?: string }
/** Caixa (x, y, largura, fundo, altura, a partir de z0): as três faces visíveis. */
function Caixa({ x, y, w, d, h, z0 = 0, topo, esq, dir, ...traco }: { x: number; y: number; w: number; d: number; h: number; z0?: number; topo: string; esq: string; dir: string } & Traco) {
  const z1 = z0 + h
  return (
    <g strokeLinejoin="round" {...traco}>
      <polygon points={[p(x, y + d, z0), p(x + w, y + d, z0), p(x + w, y + d, z1), p(x, y + d, z1)].join(' ')} fill={esq} />
      <polygon points={[p(x + w, y, z0), p(x + w, y + d, z0), p(x + w, y + d, z1), p(x + w, y, z1)].join(' ')} fill={dir} />
      <polygon points={quad(x, y, w, d, z1)} fill={topo} />
    </g>
  )
}

const GRADE = Array.from({ length: 11 }, (_, k) => k * 13)
const PAREDES: [number, number, number, number][] = [[10, 10, 90, 1.6], [10, 98, 90, 1.6], [10, 10, 1.6, 90], [98, 10, 1.6, 90], [50, 10, 1.6, 50], [10, 58, 40, 1.6]]

export function LoteIsometrico() {
  return (
    <svg className="at-ct__lote" data-capa="planta" viewBox="0 0 400 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="at-lote-fundo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#121722" /><stop offset="1" stopColor="#0E1116" /></linearGradient>
      </defs>
      <rect width="400" height="170" fill="url(#at-lote-fundo)" />
      {/* A planta: papel azul com o quadriculado e as paredes */}
      <Caixa x={-10} y={-10} w={130} d={130} h={2} topo="#1D3557" esq="#132540" dir="#18304E" />
      {GRADE.map((k) => (
        <g key={k} fill="rgba(255,255,255,.10)">
          <polygon points={quad(-10 + k, -10, 0.6, 130, 2.2)} />
          <polygon points={quad(-10, -10 + k, 130, 0.6, 2.2)} />
        </g>
      ))}
      {PAREDES.map(([x, y, w, d]) => <polygon key={`${x}-${y}-${w}`} points={quad(x, y, w, d, 2.4)} fill="#DCE6F2" />)}
      {/* O prédio saindo do papel, em linhas lime; e o andar que vem, tracejado */}
      <Caixa x={10} y={10} w={90} d={90} h={40} z0={2} topo="rgba(198,241,53,.22)" esq="rgba(198,241,53,.14)" dir="rgba(198,241,53,.18)" stroke="#C6F135" strokeWidth={1.2} />
      <Caixa x={10} y={10} w={90} d={90} h={22} z0={42} topo="none" esq="none" dir="none" stroke="#7C8FA8" strokeWidth={1} strokeDasharray="4 3" />
    </svg>
  )
}
