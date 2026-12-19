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
import { extrasParaOCelular, podeDarPartida } from './nuvem-minutos.ts'

export interface ObraNuvem {
  licenca_id: string; obra_id: string; repo: string; chave_hash: string; ligada_em: Date
  /** O id com que o celular conhece a obra (nome da pasta ou o c… da obra nascida no celular). */
  obra_celular?: string | null
  // Partes 6 a 9 (nuvem-minutos.ts): saldo do GitHub, escolha do dono, código aberto e o "só com o computador".
  minutos_sobrando?: number | null; minutos_total?: number | null; minutos_em?: Date | null; minutos_estimado?: boolean; renova_em?: string | null
  escolha?: 'esperar-computador' | 'esperar-renovar' | 'comprar' | null
  abrindo?: boolean; aberto_ate?: Date | null; aberto_bloqueio?: boolean
  pausada?: boolean
}
export type CamposNuvem = Partial<Pick<ObraNuvem, 'minutos_sobrando' | 'minutos_total' | 'minutos_em' | 'minutos_estimado' | 'renova_em' | 'escolha' | 'abrindo' | 'aberto_ate' | 'aberto_bloqueio' | 'pausada'>>
export interface CanalNuvem {
  /** Uma linha por obra (licença + obra): ligar de novo substitui. */
  guardar(o: ObraNuvem): Promise<void>
  porChave(chaveHash: string): Promise<ObraNuvem | null>
  porObraCelular(licencaId: string, obraCelular: string): Promise<ObraNuvem | null>
  daLicenca(licencaId: string): Promise<ObraNuvem[]>
  /** Muda só os campos dados. false = a obra não existe. */
  atualizar(licencaId: string, obraId: string, campos: CamposNuvem): Promise<boolean>
  /** Luiz, 11/12/2026: todas as obras com a nuvem ligada (a conferência do servidor; limite de 1000). */
  todas?(): Promise<ObraNuvem[]>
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

const OBRA_CELULAR = /^[\w.-]{1,64}$/

export async function ligarNuvem(d: Deps, canal: CanalNuvem | undefined, app: AppGithub | undefined, licencaId: string, repo: unknown, obraCelular?: unknown) {
  if (!canal) throw nuvemIndisponivel()
  if (!repoValido(repo)) throw invalido()
  if (obraCelular !== undefined && obraCelular !== null && (typeof obraCelular !== 'string' || !OBRA_CELULAR.test(obraCelular))) throw invalido()
  const chave = 'an_' + hexDe(crypto.getRandomValues(new Uint8Array(32)).buffer)
  const obra_id = await idDaObra(repo)
  // "Só com o computador ligado" vale para a licença inteira: obra nova nasce igual às outras.
  const pausada = (await canal.daLicenca(licencaId)).some((o) => o.pausada)
  await canal.guardar({ licenca_id: licencaId, obra_id, repo, chave_hash: await sha256(chave), ligada_em: d.agora(), obra_celular: typeof obraCelular === 'string' ? obraCelular : null, ...(pausada ? { pausada: true } : {}) })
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

// ── partida sozinha (o celular pediu e o computador está desligado) ──

/** Os pedidos do celular que fazem a obra andar. Os outros esperam o computador (ou são atendidos na nuvem em partes seguintes). */
export const PEDIDOS_DE_PARTIDA = ['continuar', 'construir', 'repetir', 'aprovar_etapa', 'testar', 'entrevistar', 'publicar'] as const // testar: Luiz, 11/12/2026 18h57; entrevistar: 21h26

/** Dá a partida na máquina da nuvem do repositório (evento atlas-nuvem do arquivo atlas-nuvem.yml). */
export async function darPartida(d: Deps, app: AppGithub, repo: string) {
  const { token } = await chaveCurtaDoGithub(d, app, repo)
  const buscar = app.buscar ?? fetch
  const r = await buscar(`https://api.github.com/repos/${repo}/dispatches`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'atlas-ia', 'Content-Type': 'application/json' }, body: JSON.stringify({ event_type: 'atlas-nuvem' }) })
  if (r.status !== 204 && !r.ok) throw new ErroRegra('github_indisponivel', 'O GitHub não respondeu agora. O Atlas tenta de novo sozinho.', 503)
}

/** Depois de um pedido do celular: com o computador desligado e a nuvem ligada nesta obra, dá a partida. Nunca lança. */
export async function partidaSeDesligado(d: Deps, canal: CanalNuvem | undefined, app: AppGithub | undefined, computadorLigado: () => Promise<boolean>, licencaId: string, tipo: string, obraCelular: string): Promise<'partida' | null> {
  try {
    if (!canal || !app || !(PEDIDOS_DE_PARTIDA as readonly string[]).includes(tipo)) return null
    const o = await canal.porObraCelular(licencaId, obraCelular)
    if (!o || !podeDarPartida(o, d.agora()).ok || (await computadorLigado())) return null
    await darPartida(d, app, o.repo)
    return 'partida'
  } catch { return null }
}

/** Luiz, 19/12/2026 04h24: o colocar no ar pedido no computador vai para a nuvem por padrão. Só obra com o celular ligado (é por
 *  ele que a nuvem conta o andamento) e com a nuvem podendo dar a partida; senão recusa e o computador publica ele mesmo. */
export async function publicarPelaNuvem(d: Deps, canal: CanalNuvem | undefined, app: AppGithub | undefined, licencaId: string, obraId: unknown, deixar: (obraCelular: string) => Promise<void>) {
  if (!canal || !app) throw nuvemIndisponivel()
  if (typeof obraId !== 'string' || !/^[\w.-]{1,80}$/.test(obraId)) throw invalido()
  const o = (await canal.daLicenca(licencaId)).find((x) => x.obra_id === obraId)
  if (!o || !o.obra_celular) throw new ErroRegra('nuvem_sem_celular', 'Esta obra ainda não está ligada à nuvem do GitHub.', 409)
  if (!podeDarPartida(o, d.agora()).ok) throw new ErroRegra('nuvem_parada', 'A nuvem desta obra está parada ou sem minutos.', 409)
  await deixar(o.obra_celular)
  await darPartida(d, app, o.repo)
  return { ok: true }
}

/** O obra_celular de uma obra ligada (para ler o andamento). */
export async function obraCelularDe(canal: CanalNuvem | undefined, licencaId: string, obraId: unknown) {
  if (!canal || typeof obraId !== 'string') return null
  return (await canal.daLicenca(licencaId)).find((x) => x.obra_id === obraId)?.obra_celular ?? null
}

/** Luiz, 18/12/2026 11h30 (opção 1): a nuvem só assume a obra sozinha depois de 20 min de computador em silêncio.
 *  Antes eram ~3 a 5 min: a pessoa saía para um café, a nuvem pegava a obra e, na volta, a tela pedia para esperar
 *  "a nuvem do seu GitHub está terminando um passo". O pedido feito pelo celular continua imediato (é a pessoa pedindo). */
export const ESPERA_NUVEM_MS = 20 * 60_000

/** Para o celular (tela 3): onde cada obra com a nuvem ligada está trabalhando agora. */
export async function ondeTrabalham(canal: CanalNuvem | undefined, vez: { ler(l: string, o: string): Promise<{ lugar: string; desde: Date; batida: Date; devolver?: boolean } | null> } | undefined, licencaId: string, agora: Date, validaMs: number) {
  if (!canal || !vez) return []
  const obras = (await canal.daLicenca(licencaId)).filter((o) => o.obra_celular)
  return Promise.all(obras.map(async (o) => {
    const v = await vez.ler(licencaId, o.obra_id)
    const viva = v && agora.getTime() - v.batida.getTime() <= validaMs
    // O computador estava com a obra e parou de bater o ponto sem soltar: desligou, dormiu ou o Atlas fechou no meio do trabalho.
    const sumiu = !!v && !viva && v.lugar === 'computador' && agora.getTime() - v.batida.getTime() > ESPERA_NUVEM_MS
    // Tela 6: a nuvem está com a obra e o computador já pediu de volta.
    const devolvendo = !!viva && v!.lugar === 'nuvem' && v!.devolver === true
    return { obra_id: o.obra_celular as string, com: viva ? v!.lugar : null, desde: viva ? v!.desde.toISOString() : null, ...(devolvendo ? { devolvendo: true } : {}), ...extrasParaOCelular(o), ...(sumiu && podeDarPartida(o, agora).ok ? { sumiu: true, repo: o.repo } : {}) }
  }))
}

/** Luiz, 11/12/2026 12h43: o computador desligou no meio da obra e ninguém abriu o celular — a nuvem tem de assumir assim mesmo.
 *  Um agendador chama isto a cada poucos minutos. Só olha obras cujo computador parou de bater o ponto nas últimas 12 h, com o
 *  computador sem sinal, a nuvem ligada e podendo dar a partida (minutos, escolha do dono). Uma partida por obra a cada 10 min. */
export async function vigiarNuvem(d: Deps, canal: CanalNuvem | undefined, vez: { sumidas?(desde: Date, ate: Date): Promise<{ licencaId: string; obraId: string }[]>; ler?(l: string, o: string): Promise<{ batida: Date } | null> } | undefined, app: AppGithub | undefined, ultimoSinal: ((licencaId: string) => Promise<{ visto_em: Date } | null>) | undefined, validaMs: number, ligadoMs: number) {
  if (!canal || !vez?.sumidas || !app) return { partidas: 0 }
  const agora = d.agora()
  const esperaVez = Math.max(validaMs, ESPERA_NUVEM_MS), esperaSinal = Math.max(ligadoMs, ESPERA_NUVEM_MS)
  const lista = await vez.sumidas(new Date(agora.getTime() - 12 * 3600_000), new Date(agora.getTime() - esperaVez))
  let partidas = 0
  for (const { licencaId, obraId } of lista) {
    try {
      const s = ultimoSinal ? await ultimoSinal(licencaId) : null
      if (s && agora.getTime() - s.visto_em.getTime() <= esperaSinal) continue // o computador esteve ligado há pouco: ele mesmo cuida
      const o = (await canal.daLicenca(licencaId)).find((x) => x.obra_id === obraId)
      if (!o || !podeDarPartida(o, agora).ok) continue
      const chave = o.obra_celular ? `nuvem-partida:${licencaId}:${o.obra_celular}` : `nuvem-partida:${licencaId}:${obraId}`
      if (!(await d.store.tentarEvento(chave, 1, 10 * 60_000, agora))) continue
      await darPartida(d, app, o.repo)
      partidas++
    } catch { /* tenta na próxima conferência */ }
  }
  // Luiz, 11/12/2026 15h02 (Talkin): o computador terminou um passo, SOLTOU a vez e desligou. Sem vez, a lista acima não vê a obra.
  // Vale o que o computador contou dela (status das obras): construindo e não pronta, notícia nas últimas 12 h, ninguém com a vez
  // e o computador sem sinal = a nuvem assume. Uma partida a cada 30 min, para não gastar os minutos do cliente à toa.
  if (canal.todas && d.store.statusObrasDaLicenca) {
    const vistas = new Set(lista.map((x) => `${x.licencaId}:${x.obraId}`))
    const status = new Map<string, Awaited<ReturnType<Deps['store']['statusObrasDaLicenca']>>>()
    for (const o of await canal.todas().catch(() => [] as ObraNuvem[])) {
      try {
        if (vistas.has(`${o.licenca_id}:${o.obra_id}`) || !o.obra_celular) continue
        if (!status.has(o.licenca_id)) status.set(o.licenca_id, await d.store.statusObrasDaLicenca(o.licenca_id))
        const st = status.get(o.licenca_id)!.find((x) => x.obra_id === o.obra_celular || x.obra_id === o.obra_id)
        if (!st || st.estado !== 'construindo' || Number(st.percentual) >= 100) continue
        const noticia = agora.getTime() - new Date(st.ultima_noticia_em).getTime()
        if (noticia > 12 * 3600_000 || noticia <= ESPERA_NUVEM_MS) continue // velha demais, ou o computador contou da obra há pouco
        const v = vez.ler ? await vez.ler(o.licenca_id, o.obra_id) : null
        if (v && agora.getTime() - v.batida.getTime() <= esperaVez) continue // alguém está (ou esteve há pouco) com a obra
        const s = ultimoSinal ? await ultimoSinal(o.licenca_id) : null
        if (s && agora.getTime() - s.visto_em.getTime() <= esperaSinal) continue
        if (!podeDarPartida(o, agora).ok) continue
        if (!(await d.store.tentarEvento(`nuvem-partida:${o.licenca_id}:${o.obra_celular}`, 1, 10 * 60_000, agora))) continue
        if (!(await d.store.tentarEvento(`nuvem-retoma:${o.licenca_id}:${o.obra_celular}`, 1, 30 * 60_000, agora))) continue
        await darPartida(d, app, o.repo)
        partidas++
      } catch { /* tenta na próxima conferência */ }
    }
  }
  return { partidas }
}
