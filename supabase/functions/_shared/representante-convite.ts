// Convite do representante (Luiz, 07/12/2026; protótipo aprovado às 22h08).
// O admin cria o representante e o Atlas manda um convite por e-mail. O link leva a atlas-ia.app.br/convite, onde ele lê o
// contrato, aceita e cria a senha. O link do e-mail NÃO é de uso único na abertura: abrir (ou o antivírus do e-mail abrir antes)
// não gasta nada; só o aceite usa o convite. Vale 7 dias. O servidor guarda só o resumo (sha-256) do token.
// Enquanto não aceita, o link de venda não leva venda para a carteira (vira "venda sem representante").
import { adminLogado, type DepsAdmin } from './admin.ts'
import { CONTRATO_REPRESENTANTE } from './contrato-representante.ts'
import { botao, esc, moldura, p, quando, rodape, type EmailMontado } from './emails.ts'
import { ErroRegra, type Representante } from './tipos.ts'
import { fusoValido } from './emails-conversa.ts'

export const DIAS_CONVITE = 7
const SITE_CONVITE = 'https://atlas-ia.app.br/convite'
const hexDe = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
const sha256 = async (t: string) => hexDe(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))

export function montarEmailConvite(d: { nome: string; link: string; expira_em: Date; idioma?: 'pt' | 'en' | null; fuso?: string | null }): EmailMontado {
  if (d.idioma === 'en') return conviteEn(d)
  const ate = quando(d.expira_em, false)
  const corpo = [
    p('O Luiz Pires convidou você para ser representante do Atlas.'),
    p('Para começar: abra o convite, leia o contrato com calma e, se estiver de acordo, aceite e crie a sua senha. Leva uns 5 minutos.'),
    botao(d.link, 'Abrir o meu convite'),
    rodape(`O convite vale até ${esc(ate)}. Pode abrir no celular ou no computador, quantas vezes quiser: ele só é usado quando você aceitar. Se não esperava este e-mail, é só ignorar.`),
  ].join('')
  return {
    assunto: 'Você foi convidado para vender o Atlas',
    texto: [
      `Olá, ${d.nome}!`, '', 'O Luiz Pires convidou você para ser representante do Atlas.',
      'Abra o convite, leia o contrato e, se estiver de acordo, aceite e crie a sua senha:', d.link, '',
      `O convite vale até ${ate}. Ele só é usado quando você aceitar. Se não esperava este e-mail, é só ignorar.`,
    ].join('\n'),
    html: moldura({ titulo: 'Você foi convidado para vender o Atlas', subtitulo: `Olá, ${d.nome}!`, preheader: 'Leia o contrato, aceite e crie a sua senha.', corpo }),
  }
}

/** M157: o convite em inglês, com a validade no fuso dele. */
function conviteEn(d: { nome: string; link: string; expira_em: Date; fuso?: string | null }): EmailMontado {
  const ate = new Intl.DateTimeFormat('en-US', { timeZone: fusoValido(d.fuso) ?? 'America/Sao_Paulo', month: 'short', day: 'numeric', year: 'numeric' }).format(d.expira_em)
  const corpo = [
    p('Luiz Pires invited you to be an Atlas representative.'),
    p('To start: open the invitation, read the agreement calmly and, if you agree, accept it and create your password. It takes about 5 minutes.'),
    botao(d.link, 'Open my invitation'),
    rodape(`The invitation is valid until ${esc(ate)}. You can open it on your phone or computer as many times as you like: it's only used when you accept. If you weren't expecting this email, just ignore it.`),
  ].join('')
  return {
    assunto: 'You were invited to sell Atlas',
    texto: [
      `Hello, ${d.nome}!`, '', 'Luiz Pires invited you to be an Atlas representative.',
      'Open the invitation, read the agreement and, if you agree, accept it and create your password:', d.link, '',
      `The invitation is valid until ${ate}. It's only used when you accept. If you weren't expecting this email, just ignore it.`,
    ].join('\n'),
    html: moldura({ titulo: 'You were invited to sell Atlas', subtitulo: `Hello, ${d.nome}!`, preheader: 'Read the agreement, accept it and create your password.', corpo }),
  }
}

/** Gera o token, guarda o resumo e manda o e-mail. Devolve se o e-mail saiu. */
export async function mandarConvite(d: DepsAdmin, r: Representante): Promise<boolean> {
  const token = hexDe(crypto.getRandomValues(new Uint8Array(32)).buffer)
  const expira_em = new Date(d.agora().getTime() + DIAS_CONVITE * 86_400_000)
  await d.store.atualizarRepresentante(r.id, { convite_pendente: true, convite_hash: await sha256(token), convite_expira_em: expira_em })
  if (!d.enviarConviteRepresentante) return false
  try { await d.enviarConviteRepresentante(r.email, { nome: r.nome, link: `${SITE_CONVITE}#t=${token}`, expira_em, idioma: r.idioma ?? 'pt', fuso: r.fuso ?? null }); return true } catch { return false }
}

/** Admin: "Mandar de novo" (token novo; o anterior para de valer). */
export async function reenviarConvite(d: DepsAdmin, jwt: string, p: { id?: unknown }) {
  await adminLogado(d, jwt)
  const r = typeof p.id === 'string' ? (await d.store.listarRepresentantes()).find((x) => x.id === p.id) : undefined
  if (!r) throw new ErroRegra('representante_nao_encontrado', 'Não achei esse representante. Volte à lista e abra de novo.', 404)
  if (!r.convite_pendente) throw new ErroRegra('convite_ja_aceito', 'Esse representante já aceitou o contrato. Ele entra pelo Login do site.', 409)
  if (r.situacao === 'desligado') throw new ErroRegra('ja_desligado', 'Esse representante foi desligado.', 409)
  return { convite_enviado: await mandarConvite(d, r) }
}

const naoVale = () => new ErroRegra('convite_invalido', 'Este convite não vale mais. Se você já criou a sua senha, entre pelo Login do site. Se não, peça um convite novo a quem convidou você.', 404)

async function acharPeloToken(d: DepsAdmin, token: unknown): Promise<Representante> {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) throw naoVale()
  const h = await sha256(token)
  const r = (await d.store.listarRepresentantes()).find((x) => x.convite_pendente && x.convite_hash === h)
  if (!r || r.situacao === 'desligado') throw naoVale()
  if (!r.convite_expira_em || d.agora() > r.convite_expira_em) throw new ErroRegra('convite_vencido', 'Este convite venceu. Peça a quem convidou você para mandar de novo: chega um e-mail novo na hora.', 410)
  return r
}

/** Público (sem login): o que a página do convite mostra. Abrir não gasta o convite. */
export async function verConvite(d: DepsAdmin, b: { token?: unknown }) {
  const r = await acharPeloToken(d, b.token)
  return { nome: r.nome, email: r.email, expira_em: r.convite_expira_em!.toISOString(), contrato: CONTRATO_REPRESENTANTE }
}

/** Público: aceita o contrato e cria a senha. Só aqui o convite é usado. */
export async function aceitarConvite(d: DepsAdmin, b: { token?: unknown; aceito?: unknown; versao?: unknown; senha?: unknown }) {
  const r = await acharPeloToken(d, b.token)
  if (b.aceito !== true) throw new ErroRegra('aceite_obrigatorio', 'Para continuar, marque “Li o contrato inteiro e aceito as condições”.', 400)
  if (b.versao !== CONTRATO_REPRESENTANTE.versao) throw new ErroRegra('contrato_mudou', 'O contrato foi atualizado enquanto você lia. Abra o convite de novo para ler a versão nova.', 409)
  if (typeof b.senha !== 'string' || b.senha.length < 8 || b.senha.length > 72) throw new ErroRegra('senha_fraca', 'A senha precisa ter pelo menos 8 caracteres.', 400)
  if (!d.definirSenhaRepresentante) throw new ErroRegra('indisponivel', 'Não deu para criar a sua conta agora. Tente de novo em instantes.', 503)
  await d.definirSenhaRepresentante(r.email, b.senha)
  await d.store.atualizarRepresentante(r.id, { convite_pendente: false, convite_hash: null, convite_expira_em: null, contrato_versao: CONTRATO_REPRESENTANTE.versao, contrato_aceito_em: d.agora() })
  return { ok: true, email: r.email }
}
