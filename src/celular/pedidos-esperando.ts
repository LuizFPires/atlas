// O notebook mostra o pedido na lista alguns segundos antes de avisar o servidor que terminou de ler. Nesse intervalo o mesmo pedido
// vinha pelos dois caminhos e contava duas vezes (Luiz, 28/12/2026 06h38). Aqui sai de "lendo" o que já está na lista.
interface Esperando { id: string; criado_em: string; texto?: string; arquivos?: string[] }
interface NaLista { id: string; desde: string; texto: string; arquivos?: string[] }

const FOLGA_RELOGIO = 60_000 // o relógio do notebook e o do servidor podem não bater
const umaLinha = (t: string | undefined) => (t ?? '').replace(/\s+/g, ' ').trim()
// O notebook guarda "nome-2.md" quando já existe um "nome.md". Só aceita o número a mais: "fio-2.md" e "fio-3.md" são arquivos diferentes.
const mesmoArquivo = (mandado: string, guardado: string) => {
  const [m, g] = [mandado.toLowerCase(), guardado.toLowerCase()]
  const ponto = m.lastIndexOf('.')
  const [nome, ext] = ponto > 0 ? [m.slice(0, ponto), m.slice(ponto)] : [m, '']
  return g === m || (g.startsWith(`${nome}-`) && g.endsWith(ext) && /^\d{1,3}$/.test(g.slice(nome.length + 1, g.length - ext.length)))
}
const mesmosArquivos = (a: string[] = [], b: string[] = []) => a.length === b.length && a.every((x, i) => mesmoArquivo(x, b[i]))

function mesmoPedido(e: Esperando, l: NaLista): boolean {
  const entrou = Date.parse(l.desde) + FOLGA_RELOGIO >= Date.parse(e.criado_em) // sem hora, a conta dá falso e nada se esconde
  if (!entrou || !mesmosArquivos(e.arquivos, l.arquivos)) return false
  const texto = umaLinha(e.texto)
  return texto ? umaLinha(l.texto).startsWith(texto.slice(0, 200)) : !!e.arquivos?.length
}

/** Os pedidos que o notebook ainda não pôs na lista. Cada item da lista responde por um pedido só, começando pelo mais antigo. */
export function semOsQueJaEntraram<E extends Esperando>(esperando: E[], lista: NaLista[] | null | undefined): E[] {
  const livres = [...(lista ?? [])]
  const entraram = new Set<string>()
  for (const e of [...esperando].sort((a, b) => a.criado_em.localeCompare(b.criado_em))) {
    const i = livres.findIndex((l) => mesmoPedido(e, l))
    if (i >= 0) { livres.splice(i, 1); entraram.add(e.id) }
  }
  return esperando.filter((e) => !entraram.has(e.id))
}
