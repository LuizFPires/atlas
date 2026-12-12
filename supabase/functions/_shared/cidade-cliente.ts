// Luiz, 11/12/2026 21h49: "toda vez que ele entrar no Atlas, pedir a cidade dele, caso ele não tenha ainda cadastrado ... só vai
// solicitar a cidade do estado se realmente não tiver". A cidade e o estado alimentam o mapa do admin e o dos representantes.
// Só se pergunta quem ainda não tem (e compra em real: a licença em inglês não tem cidade do Brasil); guardar nunca troca uma
// cidade que já existe.
import { iguais, sha256 } from './cripto.ts'
import { ufValida } from './geo.ts'
import { idiomaDoCliente } from './links.ts'
import { type Cliente, type Deps, ErroRegra, HASH_RE } from './tipos.ts'

/** Nome de cidade: só letras (com acento), espaço, ponto, apóstrofo e hífen; 2 a 80 caracteres (o mesmo do cadastro). */
export const CIDADE_RE = /^[\p{L}][\p{L} .'’-]{1,79}$/u
const limpar = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Cidade e estado escolhidos na lista: confere e devolve prontos para guardar. */
export function validarCidade(cidadeBruta: unknown, ufBruta: unknown): { cidade: string; uf: string } {
  const cidade = limpar(cidadeBruta, 80)
  const uf = ufValida(limpar(ufBruta, 20))
  if (!uf) throw new ErroRegra('uf_invalida', 'Escolha o estado na lista.')
  if (!cidade || !CIDADE_RE.test(cidade)) throw new ErroRegra('cidade_invalida', 'Escolha a cidade na lista.')
  return { cidade, uf }
}

/** Falta a cidade deste cliente? (licença em inglês: nunca). */
export async function faltaCidade(d: Deps, cliente: Pick<Cliente, 'id' | 'cidade' | 'uf'>): Promise<boolean> {
  if (cliente.cidade && cliente.uf) return false
  return !(await idiomaDoCliente(d, cliente.id)).idioma
}

/** Guarda a cidade só se o cliente ainda não tem (quem já tem continua com a dele). */
export async function guardarCidade(d: Deps, cliente: Pick<Cliente, 'id' | 'cidade' | 'uf'>, cidadeBruta: unknown, ufBruta: unknown) {
  const { cidade, uf } = validarCidade(cidadeBruta, ufBruta)
  if (!cliente.cidade || !cliente.uf) await d.store.salvarCidade(cliente.id, cidade, uf)
  return { ok: true as const }
}

const negado = () => new ErroRegra('negado', 'A licença deste computador não foi reconhecida (ela vale para um computador ativo por vez). Confira no portal do Atlas qual computador está ativo.', 401)

/** O app do computador guarda a cidade (mesma credencial do /licenca/resumo). */
export async function guardarCidadePeloComputador(d: Deps, a: { email: string; computador_hash: string; token_dispositivo: string; cidade: unknown; uf: unknown }) {
  if (!HASH_RE.test(a.computador_hash ?? '')) throw negado()
  const cliente = await d.store.clientePorEmail((a.email ?? '').trim().toLowerCase())
  const lic = cliente && (await d.store.licencaDoCliente(cliente.id))
  if (!cliente || !lic) throw negado()
  const ativa = await d.store.ativacaoDoComputador(lic.id, a.computador_hash)
  if (!ativa || ativa.computador_hash !== a.computador_hash || !ativa.token_hash || !iguais(await sha256(a.token_dispositivo || '-'), ativa.token_hash)) throw negado()
  if (!(await d.store.tentarEvento(`cidade:${cliente.id}`, 20, 60 * 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Muitas tentativas seguidas. Espere um pouco e tente de novo.', 429)
  return guardarCidade(d, cliente, a.cidade, a.uf)
}
