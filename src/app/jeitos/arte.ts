// As ilustrações das telas dos jeitos, por tema (Luiz, 16/12/2026: num app de ações não pode aparecer cadeira de barbeiro).
// As telas saem dos moldes com o desenho da barbearia (ORIGINAL); `vestir` troca pelos do tema. A lista de temas é fechada:
// o Claude só escolhe uma palavra dela, e o que vier fora da lista vira 'geral'.
export const TEMAS = ['barbearia', 'financas', 'comida', 'saude', 'loja', 'educacao', 'obra', 'fitness', 'geral'] as const
export type TemaArte = (typeof TEMAS)[number]
type Arte = { cad: string; tes: string; pen: string; fr: string; te: string }
/** Os desenhos como saem dos moldes (moldes.ts). O teste arte.test.ts reprova se o protótipo mudar e estes ficarem para trás. */
export const ORIGINAL: Arte = {
 "cad": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"70\" y=\"52\" width=\"60\" height=\"62\" rx=\"14\"/><rect x=\"58\" y=\"112\" width=\"84\" height=\"20\" rx=\"8\"/><rect x=\"48\" y=\"96\" width=\"14\" height=\"30\" rx=\"6\"/><rect x=\"138\" y=\"96\" width=\"14\" height=\"30\" rx=\"6\"/><rect x=\"94\" y=\"132\" width=\"12\" height=\"40\"/><ellipse cx=\"100\" cy=\"178\" rx=\"46\" ry=\"9\"/><rect x=\"82\" y=\"34\" width=\"36\" height=\"16\" rx=\"7\"/></svg>",
 "tes": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><circle cx=\"62\" cy=\"150\" r=\"20\"/><circle cx=\"62\" cy=\"150\" r=\"10\" fill=\"rgba(255,255,255,.25)\"/><circle cx=\"112\" cy=\"162\" r=\"20\"/><circle cx=\"112\" cy=\"162\" r=\"10\" fill=\"rgba(255,255,255,.25)\"/><path d=\"M70 134L150 30l8 6-70 104zM104 144L96 34l10-2 16 112z\"/></svg>",
 "pen": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><rect x=\"40\" y=\"70\" width=\"120\" height=\"26\" rx=\"6\"/><path d=\"M48 96v44M60 96v44M72 96v44M84 96v44M96 96v44M108 96v44M120 96v44M132 96v44M144 96v44\" stroke=\"rgba(20,12,6,.42)\" stroke-width=\"5\"/></svg>",
 "fr": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"76\" y=\"70\" width=\"48\" height=\"110\" rx=\"10\"/><rect x=\"88\" y=\"44\" width=\"24\" height=\"28\" rx=\"4\"/><rect x=\"82\" y=\"30\" width=\"36\" height=\"16\" rx=\"5\"/><rect x=\"84\" y=\"104\" width=\"32\" height=\"40\" rx=\"3\" fill=\"rgba(255,255,255,.3)\"/></svg>",
 "te": "<svg viewBox=\"0 0 24 24\"><circle cx=\"6\" cy=\"6\" r=\"3\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><path d=\"M8.500 8L20 19M8.500 16L20 5\"/></svg>"
}
const ARTE: Record<Exclude<TemaArte, 'barbearia'>, Arte> = {
 "financas": {
  "cad": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"34\" y=\"120\" width=\"26\" height=\"60\" rx=\"5\"/><rect x=\"70\" y=\"92\" width=\"26\" height=\"88\" rx=\"5\"/><rect x=\"106\" y=\"106\" width=\"26\" height=\"74\" rx=\"5\"/><rect x=\"142\" y=\"58\" width=\"26\" height=\"122\" rx=\"5\"/><path d=\"M30 92l40-30 36 16 66-48\" fill=\"none\" stroke=\"rgba(255,255,255,.45)\" stroke-width=\"6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>",
  "tes": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><path d=\"M20 150l36-34 30 18 44-56 50-22v114H20z\"/><path d=\"M20 150l36-34 30 18 44-56 50-22\" fill=\"none\" stroke=\"rgba(255,255,255,.45)\" stroke-width=\"7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>",
  "pen": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><ellipse cx=\"100\" cy=\"132\" rx=\"52\" ry=\"16\"/><rect x=\"48\" y=\"112\" width=\"104\" height=\"20\"/><ellipse cx=\"100\" cy=\"112\" rx=\"52\" ry=\"16\" fill=\"rgba(255,255,255,.25)\"/><rect x=\"48\" y=\"86\" width=\"104\" height=\"20\"/><ellipse cx=\"100\" cy=\"86\" rx=\"52\" ry=\"16\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "fr": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"36\" y=\"76\" width=\"128\" height=\"84\" rx=\"14\"/><rect x=\"36\" y=\"96\" width=\"128\" height=\"16\" fill=\"rgba(255,255,255,.25)\"/><rect x=\"52\" y=\"128\" width=\"40\" height=\"12\" rx=\"4\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "te": "<svg viewBox=\"0 0 24 24\"><path d=\"M3 17l6-6 4 4 8-8M15 7h6v6\"/></svg>"
 },
 "comida": {
  "cad": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><ellipse cx=\"100\" cy=\"170\" rx=\"80\" ry=\"12\"/><path d=\"M30 156a70 70 0 01140 0z\"/><circle cx=\"100\" cy=\"80\" r=\"9\"/><path d=\"M62 130a42 42 0 0134-30\" fill=\"none\" stroke=\"rgba(255,255,255,.4)\" stroke-width=\"7\" stroke-linecap=\"round\"/></svg>",
  "tes": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><path d=\"M66 30v44a14 14 0 0028 0V30h-8v40h-6V30zM76 86h8v88h-8zM124 30c-14 10-18 34-14 60h10v84h8V30z\"/></svg>",
  "pen": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><path d=\"M52 70h84l-8 76a14 14 0 01-14 12H74a14 14 0 01-14-12z\"/><path d=\"M136 84h14a18 18 0 010 36h-18\" fill=\"none\" stroke=\"rgba(20,12,6,.42)\" stroke-width=\"9\"/><rect x=\"60\" y=\"78\" width=\"68\" height=\"10\" rx=\"5\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "fr": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"76\" y=\"70\" width=\"48\" height=\"110\" rx=\"10\"/><rect x=\"88\" y=\"34\" width=\"24\" height=\"38\" rx=\"4\"/><rect x=\"84\" y=\"104\" width=\"32\" height=\"40\" rx=\"3\" fill=\"rgba(255,255,255,.3)\"/></svg>",
  "te": "<svg viewBox=\"0 0 24 24\"><path d=\"M6 3v7a2 2 0 004 0V3M8 12v9M17 3c-2 2-3 5-2 9h2v9\"/></svg>"
 },
 "saude": {
  "cad": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><path d=\"M100 168S32 126 32 78a36 36 0 0168-16 36 36 0 0168 16c0 48-68 90-68 90z\"/><path d=\"M40 100h34l12-24 18 46 12-22h44\" fill=\"none\" stroke=\"rgba(255,255,255,.5)\" stroke-width=\"7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>",
  "tes": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><rect x=\"40\" y=\"40\" width=\"120\" height=\"120\" rx=\"26\"/><path d=\"M88 66h24v22h22v24h-22v22H88v-22H66V88h22z\" fill=\"rgba(255,255,255,.35)\"/></svg>",
  "pen": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><rect x=\"34\" y=\"78\" width=\"132\" height=\"44\" rx=\"22\"/><rect x=\"100\" y=\"78\" width=\"66\" height=\"44\" rx=\"22\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "fr": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"68\" y=\"70\" width=\"64\" height=\"110\" rx=\"12\"/><rect x=\"76\" y=\"44\" width=\"48\" height=\"26\" rx=\"6\"/><path d=\"M92 108h16v14h14v16h-14v14H92v-14H78v-16h14z\" fill=\"rgba(255,255,255,.3)\"/></svg>",
  "te": "<svg viewBox=\"0 0 24 24\"><path d=\"M12 20s-7-4.500-7-10a4 4 0 017-2.500A4 4 0 0119 10c0 5.500-7 10-7 10z\"/></svg>"
 },
 "loja": {
  "cad": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><path d=\"M44 76h112l10 104H34z\"/><path d=\"M74 90V64a26 26 0 0152 0v26\" fill=\"none\" stroke=\"rgba(255,255,255,.45)\" stroke-width=\"8\" stroke-linecap=\"round\"/></svg>",
  "tes": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><path d=\"M96 30h64a10 10 0 0110 10v64L96 178a10 10 0 01-14 0L22 118a10 10 0 010-14z\"/><circle cx=\"136\" cy=\"64\" r=\"12\" fill=\"rgba(255,255,255,.4)\"/></svg>",
  "pen": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><path d=\"M30 74l70-34 70 34v70l-70 34-70-34z\"/><path d=\"M30 74l70 34 70-34M100 108v70\" fill=\"none\" stroke=\"rgba(255,255,255,.35)\" stroke-width=\"6\" stroke-linejoin=\"round\"/></svg>",
  "fr": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"56\" y=\"64\" width=\"88\" height=\"116\" rx=\"10\"/><rect x=\"56\" y=\"64\" width=\"88\" height=\"30\" rx=\"10\" fill=\"rgba(255,255,255,.25)\"/><rect x=\"72\" y=\"112\" width=\"56\" height=\"10\" rx=\"5\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "te": "<svg viewBox=\"0 0 24 24\"><path d=\"M5 8h14l1 13H4zM9 8V6a3 3 0 016 0v2\"/></svg>"
 },
 "educacao": {
  "cad": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><path d=\"M100 66c-18-14-44-18-72-14v110c28-4 54 0 72 14 18-14 44-18 72-14V52c-28-4-54 0-72 14z\"/><path d=\"M100 66v110\" stroke=\"rgba(255,255,255,.45)\" stroke-width=\"6\"/><path d=\"M44 84c16-2 30 0 42 6M44 108c16-2 30 0 42 6M114 90c12-6 26-8 42-6M114 114c12-6 26-8 42-6\" fill=\"none\" stroke=\"rgba(255,255,255,.3)\" stroke-width=\"5\" stroke-linecap=\"round\"/></svg>",
  "tes": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><path d=\"M100 44l84 38-84 38-84-38z\"/><path d=\"M52 104v36c14 14 82 14 96 0v-36l-48 22z\"/><path d=\"M168 90v46\" stroke=\"rgba(255,255,255,.45)\" stroke-width=\"6\" stroke-linecap=\"round\"/></svg>",
  "pen": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><path d=\"M38 162l10-38 86-86 28 28-86 86z\"/><path d=\"M122 50l28 28\" stroke=\"rgba(255,255,255,.45)\" stroke-width=\"7\"/></svg>",
  "fr": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"56\" y=\"48\" width=\"92\" height=\"132\" rx=\"10\"/><rect x=\"56\" y=\"48\" width=\"18\" height=\"132\" rx=\"8\" fill=\"rgba(255,255,255,.25)\"/><rect x=\"88\" y=\"76\" width=\"44\" height=\"10\" rx=\"5\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "te": "<svg viewBox=\"0 0 24 24\"><path d=\"M12 6c-2-1.500-5-2-8-1.500v13c3-.500 6 0 8 1.500 2-1.500 5-2 8-1.500v-13c-3-.500-6 0-8 1.500zM12 6v13\"/></svg>"
 },
 "obra": {
  "cad": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"42\" y=\"50\" width=\"76\" height=\"130\" rx=\"6\"/><rect x=\"118\" y=\"96\" width=\"44\" height=\"84\" rx=\"6\"/><path d=\"M58 70h16v14H58zM86 70h16v14H86zM58 100h16v14H58zM86 100h16v14H86zM58 130h16v14H58zM86 130h16v14H86zM130 114h18v12h-18zM130 140h18v12h-18z\" fill=\"rgba(255,255,255,.3)\"/></svg>",
  "tes": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><path d=\"M30 132a70 70 0 01140 0z\"/><rect x=\"18\" y=\"130\" width=\"164\" height=\"18\" rx=\"9\"/><rect x=\"90\" y=\"52\" width=\"20\" height=\"60\" rx=\"6\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "pen": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><rect x=\"30\" y=\"62\" width=\"66\" height=\"34\" rx=\"5\"/><rect x=\"104\" y=\"62\" width=\"66\" height=\"34\" rx=\"5\"/><rect x=\"30\" y=\"104\" width=\"30\" height=\"34\" rx=\"5\"/><rect x=\"68\" y=\"104\" width=\"66\" height=\"34\" rx=\"5\"/><rect x=\"142\" y=\"104\" width=\"28\" height=\"34\" rx=\"5\"/></svg>",
  "fr": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><rect x=\"40\" y=\"46\" width=\"120\" height=\"112\" rx=\"8\"/><path d=\"M58 138V80h44v58M102 104h40v34\" fill=\"none\" stroke=\"rgba(255,255,255,.4)\" stroke-width=\"6\" stroke-linejoin=\"round\"/></svg>",
  "te": "<svg viewBox=\"0 0 24 24\"><path d=\"M4 21V5h10v16M14 10h6v11M2 21h20M7.500 9h3M7.500 13h3M7.500 17h3\"/></svg>"
 },
 "fitness": {
  "cad": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><rect x=\"70\" y=\"90\" width=\"60\" height=\"20\" rx=\"6\"/><rect x=\"42\" y=\"60\" width=\"26\" height=\"80\" rx=\"9\"/><rect x=\"132\" y=\"60\" width=\"26\" height=\"80\" rx=\"9\"/><rect x=\"22\" y=\"76\" width=\"18\" height=\"48\" rx=\"7\"/><rect x=\"160\" y=\"76\" width=\"18\" height=\"48\" rx=\"7\"/></svg>",
  "tes": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><path d=\"M70 70a30 30 0 0160 0h-16a14 14 0 00-28 0z\"/><path d=\"M52 180c-18-40 0-100 48-100s66 60 48 100z\"/><circle cx=\"100\" cy=\"132\" r=\"18\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "pen": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><circle cx=\"100\" cy=\"112\" r=\"58\"/><rect x=\"88\" y=\"30\" width=\"24\" height=\"18\" rx=\"5\"/><path d=\"M100 76v38l24 14\" fill=\"none\" stroke=\"rgba(255,255,255,.5)\" stroke-width=\"7\" stroke-linecap=\"round\"/></svg>",
  "fr": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"72\" y=\"66\" width=\"56\" height=\"114\" rx=\"14\"/><rect x=\"84\" y=\"36\" width=\"32\" height=\"30\" rx=\"6\"/><rect x=\"72\" y=\"104\" width=\"56\" height=\"26\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "te": "<svg viewBox=\"0 0 24 24\"><path d=\"M6.500 7v10M17.500 7v10M3.500 9.500v5M20.500 9.500v5M6.500 12h11\"/></svg>"
 },
 "geral": {
  "cad": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"34\" y=\"70\" width=\"132\" height=\"110\" rx=\"16\"/><rect x=\"52\" y=\"44\" width=\"96\" height=\"20\" rx=\"10\" fill=\"rgba(255,255,255,.25)\"/><circle cx=\"74\" cy=\"110\" r=\"16\" fill=\"rgba(255,255,255,.3)\"/><rect x=\"102\" y=\"100\" width=\"46\" height=\"10\" rx=\"5\" fill=\"rgba(255,255,255,.25)\"/><rect x=\"56\" y=\"144\" width=\"92\" height=\"10\" rx=\"5\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "tes": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><circle cx=\"78\" cy=\"88\" r=\"46\"/><circle cx=\"126\" cy=\"122\" r=\"46\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "pen": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid slice\"><rect x=\"34\" y=\"60\" width=\"132\" height=\"20\" rx=\"10\"/><rect x=\"34\" y=\"92\" width=\"96\" height=\"20\" rx=\"10\"/><rect x=\"34\" y=\"124\" width=\"116\" height=\"20\" rx=\"10\"/></svg>",
  "fr": "<svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMax slice\"><rect x=\"56\" y=\"56\" width=\"88\" height=\"124\" rx=\"14\"/><rect x=\"72\" y=\"76\" width=\"56\" height=\"44\" rx=\"8\" fill=\"rgba(255,255,255,.25)\"/></svg>",
  "te": "<svg viewBox=\"0 0 24 24\"><path d=\"M12 3l2.200 5.800L20 11l-5.800 2.200L12 19l-2.200-5.800L4 11l5.800-2.200z\"/></svg>"
 }
}

/** O tema que veio de fora vira um da lista; sem tema, 'geral' (nunca a barbearia por engano). */
export const temaValido = (t: unknown): TemaArte => (typeof t === 'string' && (TEMAS as readonly string[]).includes(t) ? (t as TemaArte) : 'geral')

/** Troca os desenhos da barbearia pelos do tema. O texto das telas já chega escapado, então só os desenhos do Atlas casam. */
export function vestir(html: string, tema: TemaArte): string {
  if (tema === 'barbearia') return html
  const a = ARTE[tema]
  return (['cad', 'tes', 'pen', 'fr', 'te'] as const).reduce((h, k) => h.split(ORIGINAL[k]).join(a[k]), html)
}
