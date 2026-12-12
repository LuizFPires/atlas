// Luiz, 11/12/2026 21h49: "toda vez que ele entrar no Atlas, pedir a cidade dele, caso ele não tenha ainda cadastrado ... só vai
// solicitar a cidade do estado se realmente não tiver". A cidade e o estado alimentam o mapa do admin e o dos representantes.
// Só se pergunta quem ainda não tem; guardar nunca troca uma cidade que já existe. 22h11: "o pedido da cidade pode ser para
// usuários estrangeiros também": fora do Brasil guarda o país (sigla de 2 letras) e a cidade, sem estado.
import { iguais, sha256 } from './cripto.ts'
import { PAISES_ISO, ufValida } from './geo.ts'
import { type Cliente, type Deps, ErroRegra, HASH_RE } from './tipos.ts'

/** Nome de cidade: só letras (com acento), espaço, ponto, apóstrofo e hífen; 2 a 80 caracteres (o mesmo do cadastro). */
export const CIDADE_RE = /^[\p{L}][\p{L} .'’-]{1,79}$/u
const limpar = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Nomes de cidade do mundo (GeoNames): letras de qualquer alfabeto, números romanos/ordinais raros, espaço e pontuação simples. */
const CIDADE_MUNDO_RE = /^[\p{L}][\p{L}\p{M}\d .'’()-]{1,79}$/u
/** Cidade, estado (Brasil) ou país (fora): confere e devolve prontos para guardar. Sem país = Brasil. */
export function validarCidade(cidadeBruta: unknown, ufBruta: unknown, paisBruto?: unknown): { cidade: string; uf: string | null; pais: string } {
  const cidade = limpar(cidadeBruta, 80)
  const paisTxt = limpar(paisBruto, 10).toUpperCase()
  const pais = paisTxt || 'BR'
  if (!PAISES_ISO.has(pais)) throw new ErroRegra('pais_invalido', 'Escolha o país na lista.')
  if (pais === 'BR') {
    const uf = ufValida(limpar(ufBruta, 20))
    if (!uf) throw new ErroRegra('uf_invalida', 'Escolha o estado na lista.')
    if (!cidade || !CIDADE_RE.test(cidade)) throw new ErroRegra('cidade_invalida', 'Escolha a cidade na lista.')
    return { cidade, uf, pais }
  }
  if (!cidade || !CIDADE_MUNDO_RE.test(cidade)) throw new ErroRegra('cidade_invalida', 'Escolha a cidade na lista.')
  return { cidade, uf: null, pais }
}

type ComCidade = Pick<Cliente, 'id' | 'cidade' | 'uf' | 'pais'>
/** Já tem cidade? (Brasil: cidade e estado; fora: cidade e país.) */
const temCidade = (c: ComCidade) => !!c.cidade && (!!c.uf || (!!c.pais && c.pais !== 'BR'))

/** Falta a cidade deste cliente? (Brasil e fora: todo cliente.) */
export async function faltaCidade(_d: Deps, cliente: ComCidade): Promise<boolean> {
  return !temCidade(cliente)
}

/** Guarda a cidade só se o cliente ainda não tem (quem já tem continua com a dele). */
export async function guardarCidade(d: Deps, cliente: ComCidade, cidadeBruta: unknown, ufBruta: unknown, paisBruto?: unknown) {
  const { cidade, uf, pais } = validarCidade(cidadeBruta, ufBruta, paisBruto)
  if (!temCidade(cliente)) await d.store.salvarCidade(cliente.id, cidade, uf, pais)
  return { ok: true as const }
}

const negado = () => new ErroRegra('negado', 'A licença deste computador não foi reconhecida (ela vale para um computador ativo por vez). Confira no portal do Atlas qual computador está ativo.', 401)

/** O app do computador guarda a cidade (mesma credencial do /licenca/resumo). */
export async function guardarCidadePeloComputador(d: Deps, a: { email: string; computador_hash: string; token_dispositivo: string; cidade: unknown; uf?: unknown; pais?: unknown }) {
  if (!HASH_RE.test(a.computador_hash ?? '')) throw negado()
  const cliente = await d.store.clientePorEmail((a.email ?? '').trim().toLowerCase())
  const lic = cliente && (await d.store.licencaDoCliente(cliente.id))
  if (!cliente || !lic) throw negado()
  const ativa = await d.store.ativacaoDoComputador(lic.id, a.computador_hash)
  if (!ativa || ativa.computador_hash !== a.computador_hash || !ativa.token_hash || !iguais(await sha256(a.token_dispositivo || '-'), ativa.token_hash)) throw negado()
  if (!(await d.store.tentarEvento(`cidade:${cliente.id}`, 20, 60 * 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Muitas tentativas seguidas. Espere um pouco e tente de novo.', 429)
  return guardarCidade(d, cliente, a.cidade, a.uf, a.pais)
}
