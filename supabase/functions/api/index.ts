// Ponto de entrada da edge function (Deno). Fora do tsc/vitest; o deploy é da etapa /entregar.
// Segredos vêm do ambiente do Supabase (nunca de arquivo). O adaptador Store do Supabase e o
// carregador do kit (bucket privado) entram aqui no deploy (incluindo enviarAvisoAtraso, S10).
// @ts-nocheck
import { chavePublicaDe, importarChavePrivada, iguais } from '../_shared/cripto.ts'
import { lerEmailsAdmin } from '../_shared/admin.ts'
import { ufDoCabecalhoConfiavel } from '../_shared/geo.ts'
import { tratar } from '../_shared/http.ts'
import { criarStripeApi } from '../_shared/pagamento/stripe-api.ts'
import { criarAsaasApi } from '../_shared/pagamento/asaas-api.ts'

Deno.serve(async (req) => {
  const segredo = Deno.env.get('ATLAS_SEGREDO')
  const servico = Deno.env.get('ATLAS_SERVICO_TOKEN')
  // Ed25519: ATLAS_SIGN_SK = chave privada PKCS8 em base64 (só no ambiente do servidor).
  // A chave PÚBLICA correspondente será embutida no app num milestone futuro (verificar-publico.ts).
  const sk = Deno.env.get('ATLAS_SIGN_SK')
  if (!segredo || !servico || !sk) return new Response('configuração ausente', { status: 503 })
  const { criarStoreSupabase, criarCarregarKit, criarCarregarApp, criarAppsDisponiveis, criarPrateleira, enviarCodigo } = await import('../_shared/adaptadores_supabase.ts')
  const { criarCanalPush, criarEnvioPush, criarCanalVez, criarCanalNuvem, lerAppGithub } = await import('../_shared/adaptadores_supabase.ts')
  const { criarLoginRepresentante, enviarConviteRepresentante, definirSenhaRepresentante, enviarEmailConversa, criarArmazemPrototipos, criarCanalCelular, criarAtualizacao, criarInstalador, criarInstaladorMac, avisarTrocaDeEmail, avisarPagamentoConfirmado, enviarAvisoAtraso, enviarBoasVindas, enviarConfirmacaoDegustacao, enviarCortesia, linkInstalar, gerarCodigoEntrada, enviarCodigoEntrada } = await import('../_shared/adaptadores_supabase.ts')
  const deps = { store: criarStoreSupabase(), agora: () => new Date(), enviarCodigoPorEmail: enviarCodigo, segredo, chaveAssinatura: await importarChavePrivada(sk), chavePublica: await chavePublicaDe(sk).catch(() => undefined), appsDisponiveis: criarAppsDisponiveis() }
  // Pagamento: a conta Stripe é SEMPRE do cliente. Chaves por conta (STRIPE_<ref>_SK / STRIPE_<ref>_WHSEC) vêm dos
  // segredos do Supabase, resolvidas por referência guardada em contas_gateway. Nunca uma conta central do Luiz.
  const segredos = {
    chaveSecreta: async (ref: string) => Deno.env.get(`STRIPE_${ref}_SK`) ?? null,
    segredoWebhook: async (ref: string) => Deno.env.get(`STRIPE_${ref}_WHSEC`) ?? null,
  }
  // M158: vendas em real pelo Asaas da SBL. Chave e token do aviso só no cofre (ASAAS_<ref>_SK / ASAAS_<ref>_WEBHOOK), digitados pelo Luiz.
  // ATLAS_CONTA_ASAAS = id da linha em contas_gateway (gateway 'asaas'). Sem ele, tudo segue pela Stripe.
  const contaAsaas = Deno.env.get('ATLAS_CONTA_ASAAS')
  const segredosAsaas = {
    chave: async (ref: string) => Deno.env.get(`ASAAS_${ref}_SK`) ?? null,
    tokenWebhook: async (ref: string) => Deno.env.get(`ASAAS_${ref}_WEBHOOK`) ?? null,
  }
  // Minha conta (16/12/2026): licença paga pelo Asaas cancela, troca de plano e estorna pelo Asaas (gateway-da-licenca.ts).
  const pagamento = { ...deps, segredos, stripe: (chave: string) => criarStripeApi(chave, fetch), enviarAvisoAtraso, segredosAsaas, asaas: (chave: string) => criarAsaasApi(chave, fetch),
    // Luiz (16/12/2026): só Asaas por enquanto. Para religar a Stripe: segredo ATLAS_STRIPE_LIGADA=1.
    stripeDesligada: Deno.env.get('ATLAS_STRIPE_LIGADA') !== '1' }
  const asaas = contaAsaas ? { contaId: contaAsaas, deps: { ...pagamento, segredosAsaas, asaas: (chave: string) => criarAsaasApi(chave, fetch), avisarPagamentoConfirmado } } : undefined
  // Cadastro pós-pagamento (M4). enviarBoasVindas monta o texto com montarBoasVindas (_shared/emails.ts); o envio real é do /entregar.
  // Download do instalador (/instalar/baixar): só liga com ATLAS_INSTALADOR_ARQUIVO definido; sem ele a página avisa que ainda não há arquivo.
  // E-mail da compra corrigido na primeira hora (04/12/2026): o recibo das próximas cobranças também passa para o e-mail certo.
  const atualizarEmailNoGateway = async (lic: { conta_gateway_id?: string | null; gateway_cliente_ref?: string | null }, novo: string) => {
    const conta = lic.conta_gateway_id ? await deps.store.contaGateway(lic.conta_gateway_id) : null
    if (conta?.gateway === 'asaas') {
      const ch = await segredosAsaas.chave(conta.segredo_ref)
      if (ch && lic.gateway_cliente_ref) await criarAsaasApi(ch, fetch).atualizarCliente(lic.gateway_cliente_ref, { email: novo })
      return
    }
    const chave = conta ? await segredos.chaveSecreta(conta.segredo_ref) : null
    if (chave && lic.gateway_cliente_ref) await criarStripeApi(chave, fetch).atualizarEmailCliente(lic.gateway_cliente_ref, novo)
  }
  const cadastro = { ...deps, enviarBoasVindas, linkInstalar, avisarTrocaDeEmail, atualizarEmailNoGateway, instalador: criarInstalador(), instaladorMac: criarInstaladorMac() }
  // Portal (M6, /conta): o JWT do Supabase Auth é validado NO SERVIDOR (GET /auth/v1/user com o token do cliente + chave anon);
  // só vale com e-mail confirmado. O resto (dono, licença, ações) é decidido por portal.ts a partir dessa identidade.
  const autenticarPortal = async (jwt) => {
    const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, { headers: { Authorization: `Bearer ${jwt}`, apikey: Deno.env.get('SUPABASE_ANON_KEY') } })
    if (!r.ok) return null
    const u = await r.json()
    return u?.id && u?.email && u?.email_confirmed_at ? { auth_user_id: u.id, email: u.email } : null
  }
  // LGPD: exclusão do login no Auth com a service_role (só no servidor). Falhou = lança, e a exclusão não finge que acabou.
  const removerUsuarioAuth = async (id) => {
    const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${chave}`, apikey: chave } })
    if (!r.ok && r.status !== 404) throw new Error(`auth admin delete: ${r.status}`)
  }
  const degustacao = { ...deps, enviarConfirmacaoDegustacao }
  const { enviarCancelamento } = await import('../_shared/adaptadores_supabase.ts')
  const portal = { ...pagamento, ...cadastro, autenticarPortal, removerUsuarioAuth, gerarCodigoEntrada, enviarCodigoEntrada, enviarCancelamento }
  // Painel do admin (M7): mesma validação de JWT do portal + allowlist ATLAS_ADMIN_EMAILS (vazia = ninguém entra).
  const adminBase = { ...deps, enviarCortesia, linkInstalar, autenticarPortal, criarLoginRepresentante, enviarConviteRepresentante, definirSenhaRepresentante, enviarEmailConversa, emailsAdmin: lerEmailsAdmin(Deno.env.get('ATLAS_ADMIN_EMAILS')) }
  // M92 parte 3: quando o representante passa ou troca a conversa, o cliente recebe o aviso por e-mail.
  const { avisosDoRepresentante } = await import('../_shared/conversa-site.ts')
  const admin = { ...adminBase, avisarConversa: avisosDoRepresentante(adminBase) }
  return tratar(
    {
      deps,
      // Atualização automática (/atualizacao): mesma pasta privada do instalador + atualizacao.json do workflow.
      atualizacao: criarAtualizacao(),
      // Link provisório do protótipo para o celular (/prototipo/link e /prototipo/ver): pasta privada "prototipos".
      prototipos: criarArmazemPrototipos(),
      // M33: celular como controle remoto do notebook (tabelas celular_*, migration 0029).
      celular: criarCanalCelular(),
      // M96: a vez da obra (computador ou nuvem do GitHub do dono), tabela obra_vez da migration 0056.
      vez: criarCanalVez(),
      // M96: obras com a nuvem ligada (migration 0057) e o app do Atlas no GitHub (segredos ATLAS_GITHUB_APP_*, criados pelo Luiz).
      nuvem: criarCanalNuvem(),
      githubApp: lerAppGithub(),
      // M41: avisos no celular (Web Push, tabela celular_push da migration 0030). As chaves VAPID são segredos do Supabase,
      // criados pelo Luiz; sem elas, só as rotas de aviso respondem 503.
      push: criarCanalPush(),
      enviarPush: criarEnvioPush(Deno.env.get('VAPID_PUBLIC_KEY'), Deno.env.get('VAPID_PRIVATE_KEY'), Deno.env.get('VAPID_SUBJECT')),
      chavePublicaPush: Deno.env.get('VAPID_PUBLIC_KEY') ?? undefined,
      admin,
      pagamento,
      asaas,
      cadastro,
      portal,
      degustacao,
      // UF só para o Radar. Cabeçalhos de geo (cf-*, x-vercel-*) o cliente consegue forjar, então por padrão a UF é DESCONHECIDA.
      // Só vale o cabeçalho que o operador confirmou que o edge do Supabase sobrescreve (ATLAS_GEO_HEADER_UF = nome dele). Nunca o IP.
      ufDoAcesso: (r) => ufDoCabecalhoConfiavel(r.headers, Deno.env.get('ATLAS_GEO_HEADER_UF')),
      origemWeb: Deno.env.get('ATLAS_WEB_ORIGEM') ?? undefined,
      carregarKit: criarCarregarKit(),
      carregarApp: criarCarregarApp(),
      prateleira: criarPrateleira(),
      autorizarServico: (r) => { const h = r.headers.get('Authorization'); return h !== null && iguais(h, `Bearer ${servico}`) },
    },
    req,
  )
})
