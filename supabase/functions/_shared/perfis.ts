// Perfis no aplicativo (Luiz, 13/12/2026): um login só (e-mail + código) e o app oferece os perfis daquele e-mail.
// Cliente = licença não cancelada (paga ou cortesia). Representante = cadastro de representante com o e-mail.
// Administrador = e-mail na lista ATLAS_ADMIN_EMAILS. O administrador não precisa ser representante: o perfil dele é o de
// consulta ("ver como um representante", só leitura). A tela só mostra; quem decide em cada ação é sempre o servidor.
import type { DepsAdmin } from './admin.ts'
import type { DepsPortal } from './portal.ts'
import { ErroRegra } from './tipos.ts'

const norm = (e: string) => e.trim().toLowerCase()

export async function perfisDoLogin(d: DepsPortal, admin: DepsAdmin | undefined, jwt: string) {
  const token = (jwt ?? '').trim()
  const id = token ? await d.autenticarPortal(token) : null
  if (!id || !id.auth_user_id || !id.email) throw new ErroRegra('nao_autenticado', 'Entre de novo na sua conta.', 401)
  if (!(await d.store.tentarEvento(`perfis:${id.auth_user_id}`, 60, 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Muitas ações seguidas. Espere um minuto.', 429)
  const email = norm(id.email)
  const cli = (await d.store.clientePorAuthUser(id.auth_user_id)) ?? (await d.store.clientePorEmail(email))
  const lic = cli && !cli.excluido_em ? await d.store.licencaDoCliente(cli.id) : null
  const ehAdmin = !!admin && admin.emailsAdmin.includes(email)
  const ehRep = (await d.store.listarRepresentantes()).some((r) => r.email === email)
  return { email, cliente: !!lic && lic.status !== 'cancelada', representante: ehRep, admin: ehAdmin, consulta_representante: ehAdmin && !ehRep }
}

/** Para o código de entrada: este e-mail entra no app sem ser cliente (representante ou administrador)? */
export async function entraSemSerCliente(admin: DepsAdmin | undefined, email: string): Promise<boolean> {
  if (!admin) return false
  const e = norm(email)
  return admin.emailsAdmin.includes(e) || (await admin.store.listarRepresentantes()).some((r) => r.email === e)
}

// Rotas do representante que o administrador pode abrir "como" ele (só leitura).
export const ROTAS_CONSULTA = new Set(['/representante/eu', '/representante/painel', '/representante/analises', '/representante/crm', '/representante/crm/contato/historico', '/representante/crm/atividades', '/representante/agenda', '/representante/agenda/conversa', '/representante/agenda/livres'])
