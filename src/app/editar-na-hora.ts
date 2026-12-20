// Editar na hora (Luiz, 18/12/2026 19h30, aprovado às 20h48): subir, descer, tirar e trocar texto mudam a tela NA HORA, numa
// prévia só na memória; o "OK, pode fazer" grava a tela como está (sem esperar o Claude). Regra fixa: o pedaço tocado é achado
// pelo texto; o HTML é lido com DOMParser (não roda nada) e volta como texto para o mesmo iframe sem scripts de sempre.

export type Edicao = { tipo: 'mover'; texto: string; para: 'cima' | 'baixo' | 'tirar' } | { tipo: 'texto'; de: string; para: string }
  | { tipo: 'cor'; texto: string; onde: 'fundo' | 'letra'; cor: string }

const limpo = (x: string | null | undefined) => (x ?? '').replace(/\s+/g, ' ').trim()
// Luiz, 19/12/2026: a tela mostra em maiúsculas pelo estilo (text-transform) e o HTML tem minúsculas: compara sem ligar para isso.
const igual = (x: string | null | undefined) => limpo(x).toLocaleLowerCase('pt-BR')

function ler(html: string): { doc: Document; inteiro: boolean } {
  return { doc: new DOMParser().parseFromString(html, 'text/html'), inteiro: /^\s*(<!doctype|<html)/i.test(html) }
}
function escrever(doc: Document, inteiro: boolean): string {
  // Pedaço de tela: o <style>/<meta>/<link> do começo foram para o <head> ao ler; voltam junto (Luiz, 20/12/2026: sem isso
  // a tela perdia o estilo inteiro na primeira edição).
  return inteiro ? `<!doctype html>${doc.documentElement.outerHTML}` : doc.head.innerHTML + doc.body.innerHTML
}

/** O elemento mais de dentro cujo texto é o tocado (ou, sem igual, o mais de dentro que o contém). */
function achar(doc: Document, texto: string): Element | null {
  const alvo = igual(texto)
  if (!alvo) return null
  let mesmo: Element | null = null, contem: Element | null = null
  for (const el of Array.from(doc.body.querySelectorAll('*'))) {
    const t = igual(el.textContent)
    if (t === alvo) mesmo = el
    else if (t.includes(alvo)) contem = el
  }
  return mesmo ?? contem
}

/** O "item" que se move: sobe até achar um pai com irmãos do mesmo tipo (cartão numa lista, item de menu, campo de formulário). */
function item(el: Element): Element | null {
  let x: Element | null = el
  while (x && x.parentElement && x.parentElement !== x.ownerDocument.body.parentElement) {
    const pai: Element = x.parentElement
    const iguais = Array.from(pai.children).filter((c) => c.tagName === x!.tagName)
    if (iguais.length >= 2) return x
    if (pai === x.ownerDocument.body) return null
    x = pai
  }
  return null
}

function mover(doc: Document, texto: string, para: 'cima' | 'baixo' | 'tirar'): boolean {
  const el = achar(doc, texto)
  const it = el ? item(el) : null
  if (!it || !it.parentElement) return false
  const pai = it.parentElement
  const irmaos = Array.from(pai.children).filter((c) => c.tagName === it.tagName)
  const k = irmaos.indexOf(it)
  if (para === 'tirar') { it.remove(); return true }
  if (para === 'cima') { if (k <= 0) return false; pai.insertBefore(it, irmaos[k - 1]); return true }
  if (k >= irmaos.length - 1) return false
  pai.insertBefore(irmaos[k + 1], it)
  return true
}

function trocar(doc: Document, de: string, para: string): boolean {
  const alvo = igual(de)
  if (!alvo) return false
  const anda = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  let achado: Text | null = null
  for (let n = anda.nextNode(); n; n = anda.nextNode()) {
    if (igual(n.nodeValue) === alvo) { achado = n as Text; break }
  }
  if (!achado) {
    // o texto tocado pode estar partido em pedaços (ex.: "Bom dia, <br>Ana."): troca no elemento inteiro, como texto
    const el = achar(doc, de)
    if (!el || igual(el.textContent) !== alvo) return false
    el.textContent = para
    return true
  }
  const v = achado.nodeValue ?? ''
  const i = v.toLocaleLowerCase('pt-BR').indexOf(limpo(de).toLocaleLowerCase('pt-BR'))
  achado.nodeValue = i >= 0 ? v.slice(0, i) + para + v.slice(i + limpo(de).length) : para
  return true
}

// Pincel (Luiz, 19/12/2026 06h50): só cor simples (#abc ou #aabbcc) entra no estilo do pedaço tocado.
function pintar(doc: Document, texto: string, onde: 'fundo' | 'letra', cor: string): boolean {
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(cor)) return false
  const el = achar(doc, texto) as HTMLElement | null
  if (!el) return false
  if (onde === 'fundo') el.style.backgroundColor = cor
  else el.style.color = cor
  return true
}

export function moverNoHtml(html: string, texto: string, para: 'cima' | 'baixo' | 'tirar'): string | null {
  const { doc, inteiro } = ler(html)
  return mover(doc, texto, para) ? escrever(doc, inteiro) : null
}
export function trocarNoHtml(html: string, de: string, para: string): string | null {
  const { doc, inteiro } = ler(html)
  return trocar(doc, de, para) ? escrever(doc, inteiro) : null
}

/** Aplica as edições em ordem; a que não dá (o pedaço sumiu) é pulada e marcada em `feitas`. */
export function aplicarEdicoes(html: string, edicoes: Edicao[]): { html: string; feitas: boolean[] } {
  const { doc, inteiro } = ler(html)
  const feitas = edicoes.map((e) => (e.tipo === 'mover' ? mover(doc, e.texto, e.para) : e.tipo === 'cor' ? pintar(doc, e.texto, e.onde, e.cor) : trocar(doc, e.de, e.para)))
  return { html: feitas.some(Boolean) ? escrever(doc, inteiro) : html, feitas }
}

/** A frase de cada edição na lista "Mudanças desta tela". */
export function fraseDaEdicao(e: Edicao): string {
  if (e.tipo === 'texto') return `Texto: "${limpo(e.de).slice(0, 60)}" → "${limpo(e.para).slice(0, 60)}"`
  const t = `"${limpo(e.texto).slice(0, 60)}"`
  if (e.tipo === 'cor') return `Pintou ${e.onde === 'fundo' ? 'o fundo' : 'a letra'} de ${t}`
  return e.para === 'tirar' ? `Tirou ${t}` : e.para === 'cima' ? `Subiu ${t}` : `Desceu ${t}`
}
