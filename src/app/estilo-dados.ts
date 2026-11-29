// Textos e regras de F06bEstilo (prototipo/F06bEstilo.dc.html, nota u06b).

export const SENTIMENTOS = ['Confiança', 'Tradição', 'Elegância', 'Alegria', 'Rapidez', 'Modernidade'] as const

export const FASES = [
  { n: '1', nome: 'Estilo' },
  { n: '2', nome: 'Telas' },
  { n: '3', nome: 'Nome e marca' },
] as const

// 29/11/2026 (Luiz: "vai enchendo a tela de várias referências"): até 8.
export const MAX_REFERENCIAS = 8
// 23/11/2026 (Luiz): "Referência pode deixar com pelo menos uma".
export const MIN_REFERENCIAS = 1

export const MODOS = [
  { id: 'criar', nome: 'Me ajude a criar' },
  { id: 'tenho', nome: 'Já tenho a minha identidade visual' },
] as const

export const UPLOADS = [
  { id: 'logo', icone: 'imagem', nome: 'Logomarca', desc: 'PNG, JPG, WebP ou PDF' },
  { id: 'cores', icone: 'paleta', nome: 'Cores', desc: 'Os códigos das cores ou uma foto da fachada' },
  { id: 'manual', icone: 'livro', nome: 'Manual da marca ou design system pronto', desc: 'PDF, link do Figma ou o arquivo design-system.md que outra IA gerou' },
] as const

/**
 * Deixa um link colado em forma de endereço seguro, ou devolve null.
 * Só http/https com ponto no endereço ("aesop.com" vira "https://aesop.com/"). O app nunca abre este link sozinho.
 */
// Rastreio de anúncio e de rede social: não muda a página, só aumenta o link.
const RASTREIO = /^(utm_.*|fbclid|gclid|gbraid|wbraid|msclkid|dclid|igshid|mc_cid|mc_eid|_hs.*|ttclid|twclid|li_fat_id|yclid|ref_src)$/i

export function normalizarLink(texto: string): string | null {
  const t = texto.trim().replace(/\s+/g, '')
  if (!t || t.length > 4000) return null
  const comEsquema = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`
  try {
    const u = new URL(comEsquema)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (!u.hostname.includes('.') || u.username || u.password) return null
    for (const k of [...u.searchParams.keys()]) if (RASTREIO.test(k)) u.searchParams.delete(k)
    u.hash = ''
    let final = u.toString()
    // Mesmo limpo, longo demais: para referência de estilo basta o endereço da página.
    if (final.length > 300) { u.search = ''; final = u.toString() }
    return final.length > 300 ? null : final
  } catch { return null }
}

/** O que mostrar na linha do link: "aesop.com" (sem www e sem barra no fim). */
export const linkCurto = (link: string) => {
  try {
    const u = new URL(link)
    const r = `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}`
    return r.length > 48 ? `${r.slice(0, 47)}…` : r
  } catch { return link }
}

// ---- Conversa do estilo (Luiz, 29/11/2026: opção B do quadro) ----
// A referência pode ser só o nome da marca: "gosto da loja da Apple, da Simpla e do Airbnb". O Atlas separa os nomes aqui mesmo
// (na hora, sem esperar ninguém) e o Claude, ao montar os estilos, usa o que já sabe de cada marca. Links colados seguem valendo.

/** Uma referência entendida: um link colado ou o nome de uma marca (com o site, se for uma marca conhecida). */
export interface RefEntendida { tipo: 'link' | 'nome'; nome: string; site?: string }

/** Marcas que muita gente cita: o cartão já mostra o site certo. As outras ficam só com o nome (o Claude conhece). */
const SITES: Record<string, string> = {
  apple: 'apple.com', airbnb: 'airbnb.com.br', nubank: 'nubank.com.br', aesop: 'aesop.com', google: 'google.com', amazon: 'amazon.com.br',
  netflix: 'netflix.com', spotify: 'spotify.com', ifood: 'ifood.com.br', 'mercado livre': 'mercadolivre.com.br', magalu: 'magazineluiza.com.br',
  'magazine luiza': 'magazineluiza.com.br', natura: 'natura.com.br', itau: 'itau.com.br', inter: 'bancointer.com.br', 'banco inter': 'bancointer.com.br',
  uber: 'uber.com', notion: 'notion.so', stripe: 'stripe.com', starbucks: 'starbucks.com.br', nike: 'nike.com.br', zara: 'zara.com',
  'c6 bank': 'c6bank.com.br', picpay: 'picpay.com', rappi: 'rappi.com.br', booking: 'booking.com', instagram: 'instagram.com', duolingo: 'duolingo.com',
  'o boticario': 'boticario.com.br', boticario: 'boticario.com.br', havaianas: 'havaianas.com.br', osklen: 'osklen.com.br', farm: 'farmrio.com.br',
}
const sem = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** Palavras de ligação que a pessoa fala antes do nome ("eu gosto da loja da", "o app do", "o site da"). */
const ANTES = /^(?:(?:eu|tambem|também|muito|mais|bastante)\s+)*(?:(?:gosto|curto|adoro|amo|acho\s+(?:bonit[oa]s?|lind[oa]s?)|prefiro|uso|sigo|tipo|como)\s+)*(?:(?:muito|bastante)\s+)?(?:(?:d[aoe]s?|o|a|os|as|um|uma|de)\s+)?(?:(?:loja|site|app|aplicativo|marca|pagina|página|perfil|instagram)\s+(?:d[aoe]s?|de)\s+)?(?:(?:d[aoe]s?|o|a|os|as)\s+)?/i

export function entenderReferencias(texto: string): RefEntendida[] {
  const out: RefEntendida[] = []
  const vistos = new Set<string>()
  for (const parte of texto.normalize('NFC').split(/[,;\n]|\s+e\s+|\s+ou\s+|\s+&\s+/i)) {
    const limpo = parte.trim().replace(/[.!?…]+$/, '').trim()
    if (!limpo) continue
    const pareceLink = /^\S+\.\S+$/.test(limpo) || /^https?:\/\//i.test(limpo)
    const link = pareceLink ? normalizarLink(limpo) : null
    let r: RefEntendida
    if (link) r = { tipo: 'link', nome: linkCurto(link), site: link }
    else {
      const nome = limpo.replace(ANTES, '').replace(/\s+/g, ' ').trim()
      if (!nome || nome.length > 40 || /[<>{}]/.test(nome)) continue
      const site = SITES[sem(nome)]
      r = site ? { tipo: 'nome', nome, site } : { tipo: 'nome', nome }
    }
    const chave = sem(r.nome)
    if (vistos.has(chave)) continue
    vistos.add(chave)
    out.push(r)
  }
  return out
}

/** "a sua barbearia", "o seu restaurante"... pelo nome da obra; sem pista, "o seu negócio". */
const NEGOCIOS: [RegExp, string][] = [
  [/barbearia/, 'a sua barbearia'], [/restaurante/, 'o seu restaurante'], [/academia/, 'a sua academia'], [/clinica/, 'a sua clínica'],
  [/salao/, 'o seu salão'], [/oficina/, 'a sua oficina'], [/escola/, 'a sua escola'], [/padaria/, 'a sua padaria'], [/pet ?shop/, 'o seu pet shop'],
  [/loja/, 'a sua loja'], [/lanchonete/, 'a sua lanchonete'], [/pizzaria/, 'a sua pizzaria'], [/consultorio/, 'o seu consultório'],
  [/hamburgueria/, 'a sua hamburgueria'], [/cafeteria/, 'a sua cafeteria'], [/estudio/, 'o seu estúdio'], [/construtora/, 'a sua construtora'],
]
export function seuNegocio(nomeDaObra: string): string {
  const n = sem(nomeDaObra)
  return NEGOCIOS.find(([re]) => re.test(n))?.[1] ?? 'o seu negócio'
}
