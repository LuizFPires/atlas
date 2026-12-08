// Convite do representante (07/12/2026): a página pública /convite fala com o servidor só com o token do e-mail.
import { configPortal, type ConfigPortal } from './portal-api'

export type Resp<T extends object = object> = ({ ok: true } & T) | { ok: false; mensagem: string; codigo?: string }
export interface ContratoRep { versao: string; resumo: string[]; texto: string }
export interface ConviteRep { nome: string; email: string; expira_em: string; contrato: ContratoRep }
export interface ConviteApi {
  ver(token: string): Promise<Resp<ConviteRep>>
  aceitar(token: string, versao: string, senha: string): Promise<Resp<{ email: string }>>
}

const MSG_REDE = 'Sem conexão com o Atlas agora. Confira a internet e tente de novo.'

/** O token vem no # do link do e-mail (#t=…): nunca vai para o servidor do site, nem para o histórico depois de lido. */
export const tokenDoConvite = (hash: string) => (/^#t=([0-9a-f]{64})$/.exec(hash) ?? [])[1] ?? ''

export function criarConviteApi(cfg: ConfigPortal | null = configPortal(), f: typeof fetch = fetch): ConviteApi {
  const chamar = async <T extends object>(rota: string, corpo: object): Promise<Resp<T>> => {
    if (!cfg) return { ok: false, mensagem: 'O convite ainda não está disponível. Tente de novo em instantes.' }
    try {
      const r = await f(`${cfg.api}${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
      const c = (await r.json().catch(() => ({}))) as Record<string, unknown>
      if (!r.ok) return { ok: false, mensagem: typeof c.mensagem === 'string' ? c.mensagem : 'Não deu certo agora. Tente de novo em instantes.', codigo: typeof c.erro === 'string' ? c.erro : undefined }
      return { ok: true, ...(c as T) }
    } catch { return { ok: false, mensagem: MSG_REDE } }
  }
  return {
    ver: (token) => chamar<ConviteRep>('/convite-representante/ver', { token }),
    aceitar: (token, versao, senha) => chamar<{ email: string }>('/convite-representante/aceitar', { token, aceito: true, versao, senha }),
  }
}

export const CONTRATO_EXEMPLO: ContratoRep = { versao: 'exemplo', resumo: ['Você trabalha por conta própria, sem vínculo de emprego.', 'Recebe de 20% a 45% do que os seus clientes pagam, já sem a taxa do meio de pagamento.'], texto: 'CONTRATO DE REPRESENTAÇÃO COMERCIAL AUTÔNOMA\n\n1. PARTES\nTexto de exemplo.' }
export function criarConviteFixture(): ConviteApi & { aceitos: Array<{ token: string; versao: string; senha: string }> } {
  const aceitos: Array<{ token: string; versao: string; senha: string }> = []
  return {
    aceitos,
    async ver(token) { return token === 'a'.repeat(64) ? { ok: true, nome: 'App Bom Dia', email: 'appbomdia@gmail.com', expira_em: '2026-12-15T01:00:00.000Z', contrato: CONTRATO_EXEMPLO } : { ok: false, mensagem: 'Este convite não vale mais. Se você já criou a sua senha, entre pelo Login do site.' } },
    async aceitar(token, versao, senha) { aceitos.push({ token, versao, senha }); return { ok: true, email: 'appbomdia@gmail.com' } },
  }
}
