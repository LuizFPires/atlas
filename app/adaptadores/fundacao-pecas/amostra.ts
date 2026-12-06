/* eslint-disable */
// GRAVADO PELO ATLAS. NÃO EDITE: é a fundação da obra, igual em todo sistema.
//
// BANCO DE AMOSTRA: um banco de mentira, que vive só na memória do navegador, para o Atlas abrir e conferir as telas do sistema
// ANTES de o banco de verdade existir (ele nasce no "Colocar no ar"). Só liga quando o sistema é montado para teste com
// VITE_ATLAS_AMOSTRA=1; no sistema de verdade este arquivo nem entra no pacote.
//
// O que ele imita do Supabase: entrar e sair (auth), ler, gravar, mudar e apagar linhas (from), funções (rpc e functions),
// arquivos (storage, só o básico). O que ele NÃO imita: as travas do banco (quem pode ver o quê). Essa prova é feita no banco de
// verdade, quando o sistema vai ao ar. Os registros de exemplo ficam em src/amostra/dados.ts.
//
// Conta de amostra: qualquer e-mail "<papel>@amostra.test" com a senha abaixo entra com aquele papel (app_metadata.papel), e o id
// da pessoa é "amostra-<papel>". Ex.: dono@amostra.test → papel "dono", id "amostra-dono".
export const SENHA_DA_AMOSTRA = 'amostra-atlas'

type Linha = Record<string, any>
type Quem = { id: string; papel: string; email: string } | null
export interface Amostra { tabelas?: Record<string, Linha[]>; funcoes?: Record<string, (args: any, quem: Quem) => unknown>; guarda?: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } | null }

const CHAVE_TABELAS = 'atlas-amostra-tabelas'
const CHAVE_SESSAO = 'atlas-amostra-sessao'
const erro = (message: string, code = 'AMOSTRA') => ({ message, code, details: '', hint: '' })
const copia = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
const novoId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `amostra-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`)
const singular = (t: string) => t.replace(/oes$/, 'ao').replace(/aes$/, 'ao').replace(/ies$/, 'y').replace(/s$/, '')

/** Separa por vírgula sem entrar nos parênteses: "id, cliente:clientes(nome, fone)" → ["id", "cliente:clientes(nome, fone)"]. */
function partes(texto: string): string[] {
  const out: string[] = []; let nivel = 0; let atual = ''
  for (const c of texto) {
    if (c === '(') nivel++
    if (c === ')') nivel--
    if (c === ',' && nivel === 0) { out.push(atual.trim()); atual = '' } else atual += c
  }
  if (atual.trim()) out.push(atual.trim())
  return out
}

function compara(a: any, op: string, b: any): boolean {
  if (op === 'eq') return a === b || String(a) === String(b)
  if (op === 'neq') return !(a === b || String(a) === String(b))
  if (op === 'gt') return a > b
  if (op === 'gte') return a >= b
  if (op === 'lt') return a < b
  if (op === 'lte') return a <= b
  if (op === 'is') return b === null || b === 'null' ? a === null || a === undefined : a === (b === true || b === 'true')
  if (op === 'in') return (Array.isArray(b) ? b : []).some((x) => x === a || String(x) === String(a))
  if (op === 'like' || op === 'ilike') {
    const re = new RegExp('^' + String(b).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', op === 'ilike' ? 'i' : '')
    return re.test(String(a ?? ''))
  }
  if (op === 'cs') return Array.isArray(a) && (Array.isArray(b) ? b : [b]).every((x) => a.includes(x))
  return false
}

export function criarBancoDeAmostra(amostra: Amostra = {}) {
  const guarda = amostra.guarda === undefined ? (typeof sessionStorage !== 'undefined' ? sessionStorage : null) : amostra.guarda
  const ler = (k: string) => { try { return guarda ? JSON.parse(guarda.getItem(k) || 'null') : null } catch { return null } }
  const gravar = (k: string, v: unknown) => { try { if (guarda) v === null ? guarda.removeItem(k) : guarda.setItem(k, JSON.stringify(v)) } catch { /* sem espaço: segue só na memória */ } }
  const tabelas: Record<string, Linha[]> = ler(CHAVE_TABELAS) || copia(amostra.tabelas || {})
  const funcoes = amostra.funcoes || {}
  let sessao: any = ler(CHAVE_SESSAO)
  const ouvintes = new Set<(evento: string, s: any) => void>()
  const quem = (): Quem => (sessao ? { id: sessao.user.id, papel: sessao.user.app_metadata.papel, email: sessao.user.email } : null)
  const avisar = (evento: string) => { for (const f of ouvintes) { try { f(evento, sessao) } catch { /* ouvinte da tela */ } } }
  const linhasDe = (t: string) => (tabelas[t] ||= [])

  function abrirSessao(email: string) {
    const papel = (/^([a-z0-9_-]{1,30})@amostra\.test$/i.exec(email) || [])[1]?.toLowerCase() || 'pessoa'
    const user = { id: `amostra-${papel}`, email, aud: 'authenticated', role: 'authenticated', app_metadata: { papel, role: papel, amostra: true }, user_metadata: { nome: `${papel[0].toUpperCase()}${papel.slice(1)} (amostra)` }, created_at: '2026-01-01T00:00:00Z' }
    sessao = { access_token: 'amostra', refresh_token: 'amostra', token_type: 'bearer', expires_in: 3600, user }
    gravar(CHAVE_SESSAO, sessao)
    return sessao
  }

  const auth = {
    async getSession() { return { data: { session: sessao }, error: null } },
    async getUser() { return { data: { user: sessao ? sessao.user : null }, error: sessao ? null : erro('Ninguém entrou.', 'sem-sessao') } },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      if (password !== SENHA_DA_AMOSTRA || !/@amostra\.test$/i.test(String(email))) return { data: { user: null, session: null }, error: erro('Invalid login credentials', 'invalid_credentials') }
      const s = abrirSessao(String(email)); avisar('SIGNED_IN')
      return { data: { user: s.user, session: s }, error: null }
    },
    async signUp({ email }: { email: string; password?: string }) { const s = abrirSessao(String(email)); avisar('SIGNED_IN'); return { data: { user: s.user, session: s }, error: null } },
    async signInWithOtp() { return { data: { user: null, session: null }, error: null } },
    async signInWithOAuth() { return { data: { provider: 'amostra', url: null }, error: erro('Na amostra, entre com e-mail e senha.') } },
    async resetPasswordForEmail() { return { data: {}, error: null } },
    async updateUser(mudanca: { data?: Linha }) { if (!sessao) return { data: { user: null }, error: erro('Ninguém entrou.', 'sem-sessao') }; sessao.user.user_metadata = { ...sessao.user.user_metadata, ...(mudanca.data || {}) }; gravar(CHAVE_SESSAO, sessao); avisar('USER_UPDATED'); return { data: { user: sessao.user }, error: null } },
    async signOut() { sessao = null; gravar(CHAVE_SESSAO, null); avisar('SIGNED_OUT'); return { error: null } },
    onAuthStateChange(f: (evento: string, s: any) => void) { ouvintes.add(f); Promise.resolve().then(() => f('INITIAL_SESSION', sessao)); return { data: { subscription: { unsubscribe() { ouvintes.delete(f) } } } } },
  }

  /** Monta a linha do jeito que o select pediu: colunas, apelidos e as tabelas ligadas ("cliente:clientes(nome)"). */
  function projetar(tabela: string, linha: Linha, colunas: string): Linha {
    const itens = partes(colunas || '*')
    if (itens.length === 1 && itens[0] === '*') return copia(linha)
    const out: Linha = {}
    for (const item of itens) {
      const ligada = /^(?:([A-Za-z_][\w]*)\s*:\s*)?([A-Za-z_][\w]*)(?:![\w]+)?\s*\(([\s\S]*)\)$/.exec(item)
      if (ligada) {
        const [, apelido, outra, cols] = ligada
        const chaveDaqui = [`${outra}_id`, `${singular(outra)}_id`].find((k) => k in linha)
        if (chaveDaqui) { const alvo = linhasDe(outra).find((x) => x.id === linha[chaveDaqui]); out[apelido || outra] = alvo ? projetar(outra, alvo, cols) : null }
        else { const chaveDeLa = `${singular(tabela)}_id`; out[apelido || outra] = linhasDe(outra).filter((x) => x[chaveDeLa] === linha.id).map((x) => projetar(outra, x, cols)) }
        continue
      }
      if (item === '*') { Object.assign(out, copia(linha)); continue }
      const m = /^(?:([A-Za-z_][\w]*)\s*:\s*)?([A-Za-z_][\w]*)(?:::\w+)?$/.exec(item)
      if (m) out[m[1] || m[2]] = copia(linha[m[2]])
    }
    return out
  }

  function consulta(tabela: string) {
    let acao: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
    let colunas = '*'; let devolver = true; let valores: any = null; let conflito = 'id'
    let contar = false; let soCabeca = false; let um: 'single' | 'maybe' | null = null
    const filtros: Array<(l: Linha) => boolean> = []
    const ordens: Array<{ col: string; sobe: boolean }> = []
    let limite: number | null = null; let pular = 0

    const rodar = async () => {
      const todas = linhasDe(tabela)
      const passa = (l: Linha) => filtros.every((f) => f(l))
      let afetadas: Linha[] = []
      if (acao === 'select') afetadas = todas.filter(passa)
      else if (acao === 'insert' || acao === 'upsert') {
        for (const v of (Array.isArray(valores) ? valores : [valores])) {
          const nova: Linha = { ...copia(v) }
          const chaves = conflito.split(',').map((x) => x.trim())
          const igual = acao === 'upsert' ? todas.find((l) => chaves.every((k) => nova[k] !== undefined && l[k] === nova[k])) : undefined
          if (igual) { Object.assign(igual, nova); afetadas.push(igual) } else { if (nova.id === undefined) nova.id = novoId(); todas.push(nova); afetadas.push(nova) }
        }
      } else if (acao === 'update') { afetadas = todas.filter(passa); for (const l of afetadas) Object.assign(l, copia(valores)) }
      else if (acao === 'delete') { afetadas = todas.filter(passa); tabelas[tabela] = todas.filter((l) => !afetadas.includes(l)) }
      if (acao !== 'select') gravar(CHAVE_TABELAS, tabelas)
      const total = afetadas.length
      let saida = [...afetadas]
      for (const o of [...ordens].reverse()) saida.sort((a, b) => (a[o.col] === b[o.col] ? 0 : (a[o.col] > b[o.col] ? 1 : -1) * (o.sobe ? 1 : -1)))
      if (pular || limite !== null) saida = saida.slice(pular, limite === null ? undefined : pular + limite)
      const count = contar ? total : null
      if (!devolver || soCabeca) return { data: null, error: null, count, status: 200, statusText: 'OK' }
      const dados = saida.map((l) => projetar(tabela, l, colunas))
      if (um) {
        if (dados.length === 1) return { data: dados[0], error: null, count, status: 200, statusText: 'OK' }
        if (dados.length === 0 && um === 'maybe') return { data: null, error: null, count, status: 200, statusText: 'OK' }
        return { data: null, error: erro(dados.length ? 'Veio mais de uma linha onde se esperava uma.' : 'Nenhuma linha encontrada.', 'PGRST116'), count, status: 406, statusText: 'Not Acceptable' }
      }
      return { data: dados, error: null, count, status: 200, statusText: 'OK' }
    }

    const filtro = (col: string, op: string, v: any) => { filtros.push((l) => compara(l[col], op, v)); return q }
    const q: any = {
      select(c = '*', o: { count?: string; head?: boolean } = {}) { colunas = c || '*'; devolver = true; if (acao === 'select') { contar = !!o.count; soCabeca = !!o.head } return q },
      insert(v: any) { acao = 'insert'; valores = v; devolver = false; return q },
      upsert(v: any, o: { onConflict?: string } = {}) { acao = 'upsert'; valores = v; devolver = false; if (o.onConflict) conflito = o.onConflict; return q },
      update(v: any) { acao = 'update'; valores = v; devolver = false; return q },
      delete() { acao = 'delete'; devolver = false; return q },
      eq: (c: string, v: any) => filtro(c, 'eq', v), neq: (c: string, v: any) => filtro(c, 'neq', v),
      gt: (c: string, v: any) => filtro(c, 'gt', v), gte: (c: string, v: any) => filtro(c, 'gte', v),
      lt: (c: string, v: any) => filtro(c, 'lt', v), lte: (c: string, v: any) => filtro(c, 'lte', v),
      like: (c: string, v: any) => filtro(c, 'like', v), ilike: (c: string, v: any) => filtro(c, 'ilike', v),
      is: (c: string, v: any) => filtro(c, 'is', v), in: (c: string, v: any[]) => filtro(c, 'in', v), contains: (c: string, v: any) => filtro(c, 'cs', v),
      match(o: Linha) { for (const [c, v] of Object.entries(o)) filtro(c, 'eq', v); return q },
      not(c: string, op: string, v: any) { filtros.push((l) => !compara(l[c], op, v)); return q },
      or(texto: string) {
        const opcoes = partes(texto).map((p) => /^([\w]+)\.(\w+)\.(.*)$/.exec(p)).filter(Boolean) as RegExpExecArray[]
        filtros.push((l) => opcoes.some((m) => compara(l[m[1]], m[2], m[2] === 'in' ? m[3].replace(/^\(|\)$/g, '').split(',') : m[3])))
        return q
      },
      order(col: string, o: { ascending?: boolean } = {}) { ordens.push({ col, sobe: o.ascending !== false }); return q },
      limit(n: number) { limite = n; return q },
      range(de: number, ate: number) { pular = de; limite = ate - de + 1; return q },
      single() { um = 'single'; return q }, maybeSingle() { um = 'maybe'; return q },
      abortSignal() { return q }, returns() { return q }, throwOnError() { return q },
      then(ok: any, falha: any) { return rodar().then(ok, falha) },
    }
    return q
  }

  const chamar = async (nome: string, args: any) => {
    const f = funcoes[nome]
    if (!f) return { data: null, error: erro(`AMOSTRA: a função "${nome}" não tem versão de amostra (acrescente em src/amostra/dados.ts).`) }
    try { return { data: await f(args, quem()), error: null } } catch (e: any) { return { data: null, error: erro(String((e && e.message) || e)) } }
  }
  const canal: any = { on() { return canal }, subscribe() { return canal }, unsubscribe() { return Promise.resolve('ok') }, send() { return Promise.resolve('ok') } }
  const pasta = (balde: string) => ({
    async upload(caminho: string) { return { data: { path: caminho, fullPath: `${balde}/${caminho}` }, error: null } },
    async remove(caminhos: string[]) { return { data: caminhos.map((name) => ({ name })), error: null } },
    async list() { return { data: [], error: null } },
    async download() { return { data: null, error: erro('AMOSTRA: não há arquivo de verdade para baixar.') } },
    async createSignedUrl(caminho: string) { return { data: { signedUrl: `about:blank#amostra/${balde}/${caminho}` }, error: null } },
    getPublicUrl(caminho: string) { return { data: { publicUrl: `about:blank#amostra/${balde}/${caminho}` } } },
  })

  return {
    amostra: true as const,
    auth,
    from: (tabela: string) => consulta(tabela),
    rpc: (nome: string, args?: any) => chamar(nome, args),
    functions: { invoke: (nome: string, o: { body?: any } = {}) => chamar(nome, o.body) },
    storage: { from: pasta },
    channel: () => canal,
    removeChannel: async () => 'ok',
    removeAllChannels: async () => [],
  }
}
