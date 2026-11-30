// M31 (Luiz, 26/11/2026: "app do dono em inglês"). Quem comprou em inglês vê o Atlas em inglês para sempre.
// DECISÃO (registrada no PLAN): em vez de reescrever as ~70 telas com chaves, o app continua escrito em português e uma camada
// troca, antes de pintar a tela, cada texto português pelo inglês do dicionário (src/i18n/en/*.json). O texto que a pessoa
// digita (campos), o que estiver marcado com translate="no" e o que não está no dicionário ficam como estão. Uma varredura
// (i18n-cobertura.test.ts) reprova texto de tela novo sem a versão em inglês.

const ATRIBUTOS = ['placeholder', 'aria-label', 'title', 'alt'] as const
const PULAR = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE'])

export interface Tradutor {
  /** O texto em inglês (com os espaços das pontas preservados) ou null se não há tradução. */
  texto(s: string): string | null
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Dicionário { "português": "inglês" }. Chaves com {0}, {1}… viram padrões (o pedaço variável passa igual). */
export function criarTradutor(dic: Record<string, string>): Tradutor {
  const exatos = new Map<string, string>()
  const padroes: Array<{ re: RegExp; ordem: number[]; en: string }> = []
  for (const [pt, en] of Object.entries(dic)) {
    const chave = pt.replace(/\s+/g, ' ').trim()
    if (!/\{\d\}/.test(chave)) { exatos.set(chave, en); continue }
    const ordem: number[] = []
    const fonte = chave.split(/(\{\d\})/).map((p) => {
      const m = /^\{(\d)\}$/.exec(p)
      if (!m) return escapar(p)
      ordem.push(Number(m[1]))
      return '(.+?)'
    }).join('')
    padroes.push({ re: new RegExp(`^${fonte}$`, 's'), ordem, en })
  }
  // Os mais longos primeiro: o padrão mais específico ganha.
  padroes.sort((a, b) => b.re.source.length - a.re.source.length)
  return {
    texto(s) {
      const nucleo = s.replace(/\s+/g, ' ').trim()
      if (!nucleo) return null
      let en = exatos.get(nucleo) ?? null
      if (en === null) {
        for (const p of padroes) {
          const m = p.re.exec(nucleo)
          if (!m) continue
          const vals: string[] = []
          p.ordem.forEach((i, k) => { vals[i] = m[k + 1] })
          en = p.en.replace(/\{(\d)\}/g, (_, i: string) => vals[Number(i)] ?? '')
          break
        }
      }
      if (en === null) return null
      const ini = /^\s*/.exec(s)?.[0] ?? ''
      const fim = /\s*$/.exec(s)?.[0] ?? ''
      return ini + en + fim
    },
  }
}

function protegido(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (PULAR.has(e.tagName) || e.getAttribute('translate') === 'no' || (e as HTMLElement).isContentEditable) return true
  }
  return false
}

/** Liga a tradução numa raiz da tela. Devolve a função que desliga. */
export function ligarTraducao(raiz: Node, t: Tradutor): () => void {
  const feitos = new WeakMap<Node, string>() // o inglês que pusemos (para não reprocessar a própria troca)

  const noTexto = (n: Text) => {
    const v = n.nodeValue ?? ''
    if (feitos.get(n) === v || protegido(n.parentElement)) return
    const en = t.texto(v)
    if (en !== null && en !== v) { feitos.set(n, en); n.nodeValue = en }
  }
  const noAtributo = (el: Element, a: string) => {
    const v = el.getAttribute(a)
    if (!v || (el.tagName === 'INPUT' && a === 'value')) return
    if (PULAR.has(el.tagName) && a !== 'placeholder' && a !== 'aria-label' && a !== 'title') return
    if (el.parentElement && protegido(el.parentElement) && !PULAR.has(el.tagName)) return
    const en = t.texto(v)
    if (en !== null && en !== v) el.setAttribute(a, en)
  }
  const varrer = (n: Node) => {
    if (n.nodeType === 3) return noTexto(n as Text)
    if (n.nodeType !== 1 && n.nodeType !== 11 && n.nodeType !== 9) return
    if (n.nodeType === 1) for (const a of ATRIBUTOS) noAtributo(n as Element, a)
    const doc = (n as Element).ownerDocument ?? (n as Document)
    const w = doc.createTreeWalker(n, 1 | 4)
    for (let c = w.nextNode(); c; c = w.nextNode()) {
      if (c.nodeType === 3) noTexto(c as Text)
      else for (const a of ATRIBUTOS) noAtributo(c as Element, a)
    }
  }

  varrer(raiz)
  const obs = new MutationObserver((lista) => {
    for (const m of lista) {
      if (m.type === 'characterData') noTexto(m.target as Text)
      else if (m.type === 'attributes' && m.attributeName) noAtributo(m.target as Element, m.attributeName)
      else m.addedNodes.forEach(varrer)
    }
  })
  obs.observe(raiz, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATRIBUTOS] })
  return () => obs.disconnect()
}
