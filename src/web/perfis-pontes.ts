// Pontes dos perfis no app (13/12/2026): produção (pelo login do app) e demonstração. Fora de perfis.ts para o app não
// carregar os painéis do site junto.
import { criarAdminApi, type AdminApi } from './admin-api'
import { criarAdminFixture } from './admin-fixture'
import { configPortal, type PortalApi } from './portal-api'
import { criarRepresentanteApi, type RepresentanteApi } from './representante-api'
import { criarRepresentanteFixture } from './representante-fixture'
import type { PontePerfis, QuaisPerfis } from '../celular/perfis'

/** Produção: tudo pelo login do app (o mesmo token, renovado sozinho). */
export type PontesDoApp = PontePerfis<RepresentanteApi, AdminApi>
export function criarPerfisPortal(portal: PortalApi): PontesDoApp | undefined {
  const postar = portal.postar?.bind(portal)
  if (!postar) return undefined
  return {
    ver: () => postar<QuaisPerfis>('/portal/perfis'),
    representante: (como) => criarRepresentanteApi(configPortal(), fetch, { via: postar, como }),
    admin: () => criarAdminApi(configPortal(), fetch, { via: postar }),
  }
}

/** Demonstração e testes. */
export function criarPerfisFixture(q: QuaisPerfis): PontesDoApp {
  const rep = criarRepresentanteFixture()
  const adm = criarAdminFixture()
  return { ver: async () => ({ ok: true, ...q }), representante: () => rep, admin: () => adm }
}
