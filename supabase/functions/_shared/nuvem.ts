// M96 — Ligar a nuvem de uma obra (07/12/2026).
//
// A "chave da nuvem" é uma credencial do ATLAS (não do cliente): a máquina do GitHub do cliente usa para falar com o servidor do
// Atlas (pegar a vez, baixar o kit, mandar o andamento ao celular). Nasce aqui, vai uma vez só ao computador do dono, que a guarda
// direto no cofre do GitHub do repositório (segredo ATLAS_NUVEM_CHAVE). O servidor guarda só o resumo (sha-256): quem lê o banco
// não consegue usá-la. Ligar de novo troca a chave e a velha para de valer.
//
// O app do Atlas no GitHub (criado pelo Luiz; segredos ATLAS_GITHUB_APP_ID / _NOME / _CHAVE) é o que deixa o Atlas dar a partida
// na máquina do cliente quando o computador dele está desligado. Aqui só se confere se o cliente já instalou o app no repositório.
import { ErroRegra } from './tipos.ts'
import type { Deps } from './tipos.ts'
import { motivoDaLicenca } from './verificar.ts'

export interface ObraNuvem { licenca_id: string; obra_id: string; repo: string; chave_hash: string; ligada_em: Date }
export interface CanalNuvem {
  /** Uma linha por obra (licença + obra): ligar de novo substitui. */
  guardar(o: ObraNuvem): Promise<void>
  porChave(chaveHash: string): Promise<ObraNuvem | null>
}
export interface AppGithub { id: string; nome: string; chave: string; buscar?: (url: string, init?: RequestInit) => Promise<Response> }

const PARTE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})$/
export function repoValido(repo: unknown): repo is string {
  if (typeof repo !== 'string') return false
  const p = repo.split('/')
  return p.length === 2 && p.every((x) => PARTE.test(x) && !x.includes('..'))
}

const hexDe = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
const sha256 = async (t: string) => hexDe(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))

/** O mesmo número que o computador calcula (app/adaptadores/vez.cjs: idDaObra). */
export async function idDaObra(repo: string) { return 'g' + (await sha256(repo.toLowerCase())).slice(0, 32) }

const invalido = () => new ErroRegra('pedido_invalido', 'Pedido inválido.', 400)
export const nuvemIndisponivel = () => new ErroRegra('nuvem_indisponivel', 'A nuvem do Atlas ainda não está disponível. A obra segue no computador.', 503)
const naoAutorizada = () => new ErroRegra('nao_autorizado', 'Chave da nuvem não reconhecida. Ligue a nuvem de novo no computador.', 401)

const instalarUrl = (app: AppGithub) => `https://github.com/apps/${encodeURIComponent(app.nome)}/installations/new`

export async function ligarNuvem(d: Deps, canal: CanalNuvem | undefined, app: AppGithub | undefined, licencaId: string, repo: unknown) {
  if (!canal) throw nuvemIndisponivel()
  if (!repoValido(repo)) throw invalido()
  const chave = 'an_' + hexDe(crypto.getRandomValues(new Uint8Array(32)).buffer)
  const obra_id = await idDaObra(repo)
  await canal.guardar({ licenca_id: licencaId, obra_id, repo, chave_hash: await sha256(chave), ligada_em: d.agora() })
  return { chave, obra_id, instalar_url: app ? instalarUrl(app) : null }
}

/** A máquina da nuvem: chave -> obra. Licença que não vale mais (cancelada, vencida, bloqueada): 403. */
export async function autenticarMaquina(d: Deps, canal: CanalNuvem | undefined, chave: string | null) {
  if (!canal) throw nuvemIndisponivel()
  if (!chave || !/^an_[0-9a-f]{64}$/.test(chave)) throw naoAutorizada()
  const o = await canal.porChave(await sha256(chave))
  if (!o) throw naoAutorizada()
  const lic = await d.store.licencaPorId(o.licenca_id)
  if (!lic || motivoDaLicenca(lic as never, d.agora()) !== 'ok') throw new ErroRegra('licenca_inativa', 'O acesso ao Atlas desta obra não está ativo.', 403)
  return o
}

// ── app do Atlas no GitHub ──

const b64url = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const b64urlTexto = (t: string) => b64url(new TextEncoder().encode(t))

/** O GitHub entrega a chave do app em PKCS#1 ("BEGIN RSA PRIVATE KEY"); o WebCrypto só lê PKCS#8. Embrulha com o cabeçalho fixo. */
function pkcs8DoPem(pem: string): Uint8Array<ArrayBuffer> {
  const corpo = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  const der = Uint8Array.from(atob(corpo), (c) => c.charCodeAt(0))
  if (!/BEGIN RSA PRIVATE KEY/.test(pem)) return der
  const comp = (n: number) => n < 128 ? [n] : n < 256 ? [0x81, n] : n < 65536 ? [0x82, n >> 8, n & 255] : [0x83, n >> 16, (n >> 8) & 255, n & 255]
  const alg = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]
  const octet = [0x04, ...comp(der.length)]
  const dentro = [0x02, 0x01, 0x00, ...alg, ...octet]
  const total = dentro.length + der.length
  const out = new Uint8Array([0x30, ...comp(total), ...dentro, ...der])
  return out
}

/** JWT do app (RS256), vale 9 minutos (o GitHub aceita até 10), com 1 minuto de folga para relógio adiantado. */
export async function jwtDoApp(appId: string, pem: string, agora: Date) {
  const k = await crypto.subtle.importKey('pkcs8', pkcs8DoPem(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const s = Math.floor(agora.getTime() / 1000)
  const corpo = `${b64urlTexto(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64urlTexto(JSON.stringify({ iss: appId, iat: s - 60, exp: s + 540 }))}`
  return `${corpo}.${b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, new TextEncoder().encode(corpo)))}`
}

/** O app do Atlas está instalado no repositório? (null = não). Devolve o id da instalação. */
export async function instalacaoDoRepo(app: AppGithub, repo: string, agora: Date): Promise<number | null> {
  return instalacao(app, `repos/${repo}`, agora)
}
async function instalacao(app: AppGithub, alvo: string, agora: Date): Promise<number | null> {
  const buscar = app.buscar ?? fetch
  const r = await buscar(`https://api.github.com/${alvo}/installation`, { headers: { Authorization: `Bearer ${await jwtDoApp(app.id, app.chave, agora)}`, Accept: 'application/vnd.github+json', 'User-Agent': 'atlas-ia' } })
  if (r.status === 404) return null
  if (!r.ok) throw new ErroRegra('github_indisponivel', 'O GitHub não respondeu agora. O Atlas tenta de novo sozinho.', 503)
  const j = await r.json().catch(() => ({}))
  return typeof j?.id === 'number' ? j.id : null
}

/** Pelo repositório (obra já no GitHub) ou pela conta do dono (na instalação, antes de existir repositório). */
export async function situacaoNuvem(d: Deps, app: AppGithub | undefined, repo: unknown, dono?: unknown) {
  if (!app) throw nuvemIndisponivel()
  if (repo === undefined && typeof dono === 'string' && PARTE.test(dono) && !dono.includes('..')) {
    return { app_instalado: (await instalacao(app, `users/${dono}`, d.agora())) !== null, instalar_url: instalarUrl(app) }
  }
  if (!repoValido(repo)) throw invalido()
  return { app_instalado: (await instalacaoDoRepo(app, repo, d.agora())) !== null, instalar_url: instalarUrl(app) }
}

/** Chave curta (1 hora) do app do Atlas, só para o repositório da obra: a máquina da nuvem abre PR e junta com ela (com a chave
 *  padrão do GitHub Actions, um PR não dispara o CI da obra e a linha esperaria para sempre). */
export async function chaveCurtaDoGithub(d: Deps, app: AppGithub | undefined, repo: string) {
  if (!app) throw nuvemIndisponivel()
  const inst = await instalacaoDoRepo(app, repo, d.agora())
  if (inst === null) throw new ErroRegra('nuvem_sem_app', 'O app do Atlas não está liberado neste repositório do GitHub. Libere em Conta, no Atlas.', 409)
  const buscar = app.buscar ?? fetch
  const r = await buscar(`https://api.github.com/app/installations/${inst}/access_tokens`, { method: 'POST', headers: { Authorization: `Bearer ${await jwtDoApp(app.id, app.chave, d.agora())}`, Accept: 'application/vnd.github+json', 'User-Agent': 'atlas-ia', 'Content-Type': 'application/json' }, body: JSON.stringify({ repositories: [repo.split('/')[1]] }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || typeof j?.token !== 'string') throw new ErroRegra('github_indisponivel', 'O GitHub não respondeu agora. O Atlas tenta de novo sozinho.', 503)
  return { token: j.token as string, expira_em: typeof j.expires_at === 'string' ? j.expires_at : null }
}
