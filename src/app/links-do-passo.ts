// Luiz (10/12/2026 16h54): cada passo de uma ocorrência ganha o link do site que ele manda abrir.
// O texto do passo é DADO (vem do agente e de serviço externo): ele só serve para RECONHECER o site.
// O endereço do link sai sempre desta lista fixa, nunca do texto. Site fora da lista não vira link.

export interface LinkDoPasso { rotulo: string; href: string }

interface Site { id: string; rotulo: string; href: string; achar: RegExp }

// Ordem importa: o mais específico primeiro (sandbox antes do Asaas de verdade).
const SITES: Site[] = [
  { id: 'asaas-teste', rotulo: 'Abrir o Asaas (teste)', href: 'https://sandbox.asaas.com', achar: /(^|[^\w.-])sandbox\.asaas\.com(?![\w.-]*\w)/i },
  { id: 'asaas', rotulo: 'Abrir o Asaas', href: 'https://www.asaas.com', achar: /(^|[^\w.-])(www\.)?asaas\.com(?![\w.-]*\w)|\basaas\b/i },
  { id: 'vercel', rotulo: 'Abrir a Vercel', href: 'https://vercel.com/dashboard', achar: /(^|[^\w.-])vercel\.com(?![\w.-]*\w)|\bvercel\b/i },
  { id: 'supabase', rotulo: 'Abrir o Supabase', href: 'https://supabase.com/dashboard', achar: /(^|[^\w.-])supabase\.com(?![\w.-]*\w)|\bsupabase\b/i },
  { id: 'github', rotulo: 'Abrir o GitHub', href: 'https://github.com', achar: /(^|[^\w.-])github\.com(?![\w.-]*\w)|\bgithub\b/i },
  { id: 'stripe', rotulo: 'Abrir o Stripe', href: 'https://dashboard.stripe.com', achar: /(^|[^\w.-])(dashboard\.)?stripe\.com(?![\w.-]*\w)|\bstripe\b/i },
  { id: 'zapi', rotulo: 'Abrir a Z-API', href: 'https://app.z-api.io', achar: /(^|[^\w.-])(app\.)?z-api\.io(?![\w.-]*\w)|\bz-api\b/i },
  { id: 'resend', rotulo: 'Abrir o Resend', href: 'https://resend.com/overview', achar: /(^|[^\w.-])resend\.com(?![\w.-]*\w)|\bresend\b/i },
]

/** Links do passo. `contexto` é o texto da ocorrência inteira: se ela fala do Asaas de teste, o "Asaas" solto também é o de teste. */
export function linksDoPasso(texto: string, contexto = ''): LinkDoPasso[] {
  const testeNoContexto = SITES[0].achar.test(contexto)
  const achados: LinkDoPasso[] = []
  let asaasJa = false
  for (const s of SITES) {
    if (!s.achar.test(texto)) continue
    if (s.id === 'asaas-teste' || s.id === 'asaas') {
      if (asaasJa) continue
      asaasJa = true
      const teste = s.id === 'asaas-teste' || testeNoContexto
      achados.push(teste ? { rotulo: SITES[0].rotulo, href: SITES[0].href } : { rotulo: s.rotulo, href: s.href })
      continue
    }
    achados.push({ rotulo: s.rotulo, href: s.href })
  }
  return achados
}

/** Regra fixa (Luiz, 25/12/2026): o link do site pelo destino que o kit gravou (`site:<id>`); id fora da lista não vira link. */
export function linkDoSite(id: string): LinkDoPasso | null {
  const s = SITES.find((x) => x.id === id)
  return s ? { rotulo: s.rotulo, href: s.href } : null
}
