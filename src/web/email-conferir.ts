// Luiz (04/12/2026): quem digita o e-mail errado ("gmail.con") paga e fica sem o acesso, porque ele vai para o e-mail da compra.
// Antes de pagar, o Atlas percebe os erros de digitação mais comuns e pergunta "Você quis dizer…?". É só sugestão: quem tem
// domínio próprio parecido com um provedor conhecido segue com o que digitou.

/** Provedores conhecidos e os finais que cada um tem de verdade (o primeiro é o padrão). */
const PROVEDORES: Record<string, string[]> = {
  gmail: ['com'], hotmail: ['com', 'com.br'], outlook: ['com', 'com.br'], yahoo: ['com.br', 'com'], icloud: ['com'], live: ['com'], uol: ['com.br'], bol: ['com.br'], terra: ['com.br'],
}
/** Finais digitados errado, em qualquer domínio. */
const FINAIS: Array<[RegExp, string]> = [
  [/\.(con|cim|vom|xom|comm|coom|cm|ocm)$/, '.com'],
  [/\.(con|cim|vom|xom|comm|coom|cm|ocm)\.br$/, '.com.br'],
  [/\.com\.(b|bt|be|rb|brr|bbr)$/, '.com.br'],
]

/** Uma letra trocada, faltando, sobrando ou duas vizinhas invertidas. */
function quaseIgual(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  const [curto, longo] = a.length < b.length ? [a, b] : [b, a]
  return curto.slice(i) === longo.slice(i + 1)
}

/** O e-mail consertado, quando o digitado tem cara de erro de digitação; senão, null. */
export function sugerirEmail(digitado: string): string | null {
  const e = digitado.trim().toLowerCase()
  const m = /^([^\s@]+)@([^\s@.]+)\.([^\s@]+)$/.exec(e)
  if (!m) return null
  const usuario = m[1]
  let nome = m[2]
  let final = `.${m[3]}`
  for (const [re, certo] of FINAIS) if (re.test(final)) { final = final.replace(re, certo); break }
  const provedor = PROVEDORES[nome] ? nome : Object.keys(PROVEDORES).find((p) => p.length >= 5 && quaseIgual(nome, p))
  if (provedor) {
    nome = provedor
    const finais = PROVEDORES[provedor]
    // O provedor não tem esse final (gmail.com.br, gmail.co): vai para o final de verdade mais parecido.
    if (!finais.includes(final.slice(1))) final = `.${finais.find((f) => f.startsWith(final.slice(1)) || final.slice(1).startsWith(f)) ?? finais[0]}`
  }
  const certo = `${usuario}@${nome}${final}`
  return certo === e ? null : certo
}
