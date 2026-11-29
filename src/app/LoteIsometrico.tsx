/**
 * Capa 3D da obra que falta terminar (Luiz, 29/11/2026: "mais elegante se fosse uma cena ilustrada 3D"; regra: canteiro sempre 3D).
 * Um lote em perspectiva isométrica: terreno com tapume, a fundação com os pilares de arranque, a grua amarela parada, material
 * empilhado, dois cones e a placa "EM CONSTRUÇÃO". Só SVG (nada de WebGL por cartão): leve mesmo com muitas obras na tela.
 */
const S = 0.8
const CX = 214
const CY = 54
/** Ponto do lote (x, y no chão; z para cima) na tela. */
const p = (x: number, y: number, z = 0) => `${(CX + (x - y) * 0.866 * S).toFixed(1)},${(CY + (x + y) * 0.5 * S - z * S).toFixed(1)}`

/** Caixa (x, y, largura, fundo, altura): as três faces visíveis, com luz vinda da esquerda. */
function Caixa({ x, y, w, d, h, topo, esq, dir }: { x: number; y: number; w: number; d: number; h: number; topo: string; esq: string; dir: string }) {
  return (
    <g>
      <polygon points={[p(x, y + d, 0), p(x + w, y + d, 0), p(x + w, y + d, h), p(x, y + d, h)].join(' ')} fill={esq} />
      <polygon points={[p(x + w, y, 0), p(x + w, y + d, 0), p(x + w, y + d, h), p(x + w, y, h)].join(' ')} fill={dir} />
      <polygon points={[p(x, y, h), p(x + w, y, h), p(x + w, y + d, h), p(x, y + d, h)].join(' ')} fill={topo} />
    </g>
  )
}

function Cone({ x, y, h = 16 }: { x: number; y: number; h?: number }) {
  const [bx, by] = p(x, y).split(',').map(Number)
  const r = 5.5
  return (
    <g>
      <ellipse cx={bx} cy={by + 1} rx={r + 2} ry={(r + 2) / 2} fill="#1E1A15" opacity="0.6" />
      <path d={`M${bx - r} ${by} L${bx} ${by - h * S * 1.6} L${bx + r} ${by} Z`} fill="#FF9B4A" />
      <path d={`M${bx} ${by - h * S * 1.6} L${bx + r} ${by} L${bx} ${by + 1.5} Z`} fill="#E07A2C" />
      <path d={`M${bx - r * 0.62} ${by - h * S * 0.55} L${bx + r * 0.62} ${by - h * S * 0.55}`} stroke="#F4F5F0" strokeWidth="2" />
    </g>
  )
}

export function LoteIsometrico() {
  const PIL = [[38, 38], [38, 72], [72, 38], [72, 72], [55, 55]]
  return (
    <svg className="at-ct__lote" viewBox="0 0 400 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="at-lote-ceu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--ceu)" /><stop offset="1" stopColor="var(--card2, #1E2226)" /></linearGradient>
      </defs>
      <rect width="400" height="150" fill="url(#at-lote-ceu)" />
      <circle cx="352" cy="34" r="9" fill="var(--lua)" opacity="0.9" />
      {/* Terreno (laje de terra) */}
      <Caixa x={0} y={0} w={130} d={130} h={8} topo="#4A3F31" esq="#2E2820" dir="#3A3228" />
      {/* Fundação: radier de concreto e pilares de arranque */}
      <Caixa x={28} y={28} w={58} d={58} h={11} topo="#9AA0A6" esq="#6A7076" dir="#7D8389" />
      {PIL.map(([x, y]) => <Caixa key={`${x}-${y}`} x={x - 2.5} y={y - 2.5} w={5} d={5} h={34} topo="#C9CDD1" esq="#7D8389" dir="#9AA0A6" />)}
      {/* Tapume no fundo */}
      <Caixa x={0} y={-2} w={130} d={2} h={20} topo="#3A3F45" esq="#2C3036" dir="#2C3036" />
      <Caixa x={-2} y={0} w={2} d={130} h={20} topo="#3A3F45" esq="#353A40" dir="#30353B" />
      {/* Grua amarela parada, no canto de trás */}
      <Caixa x={8} y={8} w={6} d={6} h={66} topo="#E2FF8A" esq="#9DBE24" dir="#C6F135" />
      <polygon points={[p(11, 11, 68), p(11, 100, 68), p(11, 100, 64), p(11, 11, 64)].join(' ')} fill="#C6F135" />
      <polygon points={[p(11, 11, 68), p(11, -18, 68), p(11, -18, 64), p(11, 11, 64)].join(' ')} fill="#9DBE24" />
      <Caixa x={8} y={-24} w={6} d={8} h={4} topo="#6A7076" esq="#4A4F55" dir="#585E64" />
      <line x1={p(11, 80, 64).split(',')[0]} y1={p(11, 80, 64).split(',')[1]} x2={p(11, 80, 30).split(',')[0]} y2={p(11, 80, 30).split(',')[1]} stroke="#C9CDD1" strokeWidth="1" />
      {/* Material empilhado */}
      <Caixa x={98} y={20} w={18} d={12} h={6} topo="#B5651D" esq="#7A4312" dir="#965318" />
      <Caixa x={100} y={22} w={14} d={8} h={11} topo="#C77A30" esq="#7A4312" dir="#965318" />
      {/* Placa "EM CONSTRUÇÃO" de frente para quem olha, em dois postes na beira do lote */}
      <Caixa x={14} y={100} w={3} d={3} h={26} topo="#5A5046" esq="#3E362D" dir="#4A4136" />
      <Caixa x={40} y={126} w={3} d={3} h={26} topo="#5A5046" esq="#3E362D" dir="#4A4136" />
      <g transform={`translate(${p(28, 114, 26).split(',')[0]} ${p(28, 114, 26).split(',')[1]})`}>
        <rect x={-36} y={-26} width={72} height={28} rx={4} fill="#000" opacity="0.25" transform="translate(2 2)" />
        <rect x={-36} y={-26} width={72} height={28} rx={4} fill="var(--ambar, #F2B84B)" />
        <text x={0} y={-14} textAnchor="middle" fontFamily="'Geist Mono', monospace" fontWeight="700" fontSize="8" letterSpacing="1" fill="var(--placa-txt, #2B1D05)">EM</text>
        <text x={0} y={-4} textAnchor="middle" fontFamily="'Geist Mono', monospace" fontWeight="700" fontSize="8" letterSpacing="1" fill="var(--placa-txt, #2B1D05)">CONSTRUÇÃO</text>
      </g>
      <Cone x={126} y={78} />
      <Cone x={96} y={126} h={13} />
    </svg>
  )
}
