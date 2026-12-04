// Chave que vai do celular ao notebook (Supabase, ou a de uma ocorrência) SEM o servidor do Atlas ver (Luiz, 28/11/2026: tudo
// pelo celular, e "nunca guardar segredo em arquivo"). O notebook cria um par de chaves a cada vez que o Atlas abre (fica só na
// memória, nunca no disco) e publica a parte pública. O celular cifra com ela (AES-GCM com uma chave nova, embrulhada em
// RSA-OAEP 2048/SHA-256); o servidor só guarda o embrulho, que só o notebook abre. Atlas reaberto = par novo: o que foi
// cifrado com o par antigo não abre, e o notebook pede para mandar de novo.

export interface ChavePublicaNotebook { n: string; e: string }
export interface Cifra { k: string; iv: string; c: string }

const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' } as const
// Em pedaços: um arquivo de 5 MB letra por letra travaria o celular.
export const b64 = (b: ArrayBuffer | Uint8Array) => { const u = b instanceof Uint8Array ? b : new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

/** Notebook: cria o par (a parte privada nunca sai da memória) e devolve a pública e o "abrir". */
export async function criarChaveDoNotebook(): Promise<{ publica: ChavePublicaNotebook; abrir(c: Cifra): Promise<string>; abrirBytes(c: Cifra): Promise<Uint8Array> }> {
  const par = await crypto.subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, false, ['wrapKey', 'unwrapKey'])
  const jwk = await crypto.subtle.exportKey('jwk', par.publicKey)
  if (!jwk.n || !jwk.e) throw new Error('chave-sem-partes')
  // Arquivo que a obra pediu numa parada, mandado pelo celular (04/12/2026): o mesmo embrulho, com bytes dentro.
  const abrirBytes = async (c: Cifra) => {
    const aes = await crypto.subtle.unwrapKey('raw', deB64(c.k), par.privateKey, RSA, { name: 'AES-GCM' }, false, ['decrypt'])
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(c.iv) }, aes, deB64(c.c)))
  }
  return {
    publica: { n: jwk.n, e: jwk.e },
    async abrir(c) { return new TextDecoder().decode(await abrirBytes(c)) },
    abrirBytes,
  }
}

/** Celular: cifra o texto para o notebook. */
export const cifrarParaNotebook = (pub: ChavePublicaNotebook, texto: string): Promise<Cifra> => cifrarBytesParaNotebook(pub, new TextEncoder().encode(texto))

/** Celular: tranca um arquivo (planilha, PDF) para o notebook. O servidor do Atlas só guarda o embrulho. */
export async function cifrarBytesParaNotebook(pub: ChavePublicaNotebook, bytes: Uint8Array): Promise<Cifra> {
  const chavePub = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: pub.n, e: pub.e, alg: 'RSA-OAEP-256', ext: true }, RSA, false, ['wrapKey'])
  const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, bytes as BufferSource)
  const k = await crypto.subtle.wrapKey('raw', aes, chavePub, RSA)
  return { k: b64(k), iv: b64(iv), c: b64(c) }
}

/** Confere o formato da chave pública que veio do servidor (o celular só usa uma chave com cara de RSA 2048). */
export function lerChavePublica(x: unknown): ChavePublicaNotebook | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  return typeof o.n === 'string' && /^[A-Za-z0-9_-]{340,700}$/.test(o.n) && typeof o.e === 'string' && /^[A-Za-z0-9_-]{2,12}$/.test(o.e) ? { n: o.n, e: o.e } : null
}
