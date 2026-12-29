// Roteador das APIs S4 (sem dependência de Deno: testável com Request/Response padrão).
import { abrirLink, baixarInstalador, reenviarParaComputador } from './abertura.ts'
import { type CarregarApp, comprarAppPronto, comprarAppProntoPortal, entregarAppPronto, enviarArquivoPrateleira, iniciarEnvioPrateleira, type PortaPrateleira, publicarEnvioPrateleira, pegarAppIncluso, pegarAppInclusoPortal, situacaoAppsProntos, situacaoAppsProntosPortal } from './apps-prontos.ts'
import { assinaturaDaObra, registrarObraPublicada } from './obras-assinatura.ts'
import { resumoDaLicenca } from './licenca-resumo.ts'
import { guardarCidadePeloComputador } from './cidade-cliente.ts'
import { registrarCasoAjuda } from './ajuda-caso.ts'
import { confirmarAtivacao, solicitarCodigo, solicitarCodigoPeloLink } from './ativacao.ts'
import { validarInstancia } from './instancia.ts'
import { limparRadar, radar, resolverSinal } from './radar.ts'
import { enviarSaude, painelFunil, painelSaude } from './saude-obras.ts'
import { atualizarStatusDaNuvem, obrasDoPortal, publicarStatusObras } from './status-obras.ts'
import { enviarTravas, painelTravas } from './travas.ts'
import { enviarConsumo, painelConsumo } from './consumo.ts'
import { lembrarCortesias } from './cortesia.ts'
import { assinarPush, avisarCelular, enviarAviso, desligarPush, type CanalPush, chavePublica, type EnvioPush } from './push.ts'
import { baixarReferencia, type CanalCelular, LIGADO_MS, licencaDoCelular, licencaDoComputador, enviarReferencia, estadoDoCelular, guardarAtividade, guardarResumoTeste, publicarPrototipoDaObra, podarObrasDoCelular, tarefaDaNuvem, desistirDaNuvem, esperandoPublicar, guardarNoArDaNuvem, pedidoParaANuvem, andamentoDaNuvem, pedirPeloCelular, publicarAtividade, publicarMomento, publicarProjeto, publicarTeste, responderPedido, sinalDoComputador } from './celular.ts'
import { entregarKit, kitMarcado, type CarregarKit } from './kit.ts'
import { gerarLink } from './links.ts'
import { type Deps, ErroRegra } from './tipos.ts'
import { type DepsEntrada, pedirCodigoEntrada } from './entrada.ts'
import { trocarComputador } from './troca.ts'
import { verificar } from './verificar.ts'
import { criarCheckout } from './pagamento/checkout.ts'
import { anotacoesDoRepresentante, apagarContato, apagarNegocio, arquivarAtividade, criarAtividade, crmDoRepresentante, historicoDoContato, moverNegocio, salvarContato, salvarNegocio } from './representante-crm.ts'
import { analisesRepresentante, euRepresentante, painelRepresentante, salvarIdioma, salvarMetas, salvarModelos } from './representante-painel.ts'
import { desmarcarPeloLink, falarAgora, horariosDoSite, horariosParaTrocar, lembrarConversas, marcarConversa, trocarPeloLink, verPeloLink } from './conversa-site.ts'
import { destravar, ficarDisponivel, salvarSala, meusLivres, naoConsigoAtender, salvarHorarios, marcarPeloRepresentante, travar, trocarHorario, verAgenda, verConversa } from './representante-agenda.ts'
import { prepararLogin, criarRepresentante, ligarCliente, listarRepresentantes, mudarSituacao, representantePublico, verRepresentante, mudarIdiomaRepresentante } from './representantes.ts'
import { type FontesAtualizacao, verAtualizacao } from './atualizacao.ts'
import { type ArmazemPrototipos, buscarComentarios, comentarPrototipo, publicarPrototipo, verPrototipo } from './prototipo-link.ts'
import type { DepsPagamento } from './pagamento/config.ts'
import { cancelarCompra, cancelarMensalidade } from './pagamento/cancelamento.ts'
import { processarAtrasos } from './pagamento/atraso.ts'
import { processarWebhook } from './pagamento/webhook.ts'
import { criarCheckoutAsaas, situacaoDaCompra } from './pagamento/asaas-checkout.ts'
import { type DepsAsaas, enviarAvisosDeCompra, processarWebhookAsaas } from './pagamento/asaas-webhook.ts'
import { lerPersonalizacao, salvarPersonalizacaoDoPortal } from './personalizacao.ts'
import { cadastrar, corrigirEmailDaCompra, type DepsCadastro } from './cadastro.ts'
import { criarConviteTeste, entrarNoTeste, situacaoTestadores, verConviteTeste } from './lojas.ts'
import { decidirPolitica, painelPolitica, pedirAnalise, registrarPolitica, situacaoPolitica } from './politica.ts'
import { adicionarDominio, auditarDegustacao, configDegustacaoAdmin, confirmarDegustacao, listarDominios, removerDominio, type DepsDegustacao, estadoDegustacao, pedirDegustacao } from './degustacao.ts'
import { entraSemSerCliente, perfisDoLogin, ROTAS_CONSULTA } from './perfis.ts'
import { adminLogado, fluxoCaixa, liberarCortesia, listarCortesias, listarTestadores, definirTestador, type DepsAdmin, euAdmin, bloquearLicenca, liberarTrocaUrgente, mapa, painel, reenviarCortesia, resolverOcorrencia, verCadastros, verEntregas } from './admin.ts'
import { cancelarPeloPortal, cidadeDoPortal, conta, type DepsPortal, desativarComputador, eu, excluirConta, formaDePagamento, pedirCodigoTroca, reenviarAcesso } from './portal.ts'
import { desfazerTrocaPlano, previaTroca, trocarPlano } from './troca-plano.ts'
import { type AppGithub, autenticarMaquina, type CanalNuvem, chaveCurtaDoGithub, darPartida, ESPERA_NUVEM_MS, ligarNuvem, obraCelularDe, ondeTrabalham, partidaSeDesligado, publicarPelaNuvem, situacaoNuvem, vigiarNuvem } from './nuvem.ts'
import { aceitarConvite, reenviarConvite, verConvite } from './representante-convite.ts'
import { acaoDoCelular, fecharSeAberto, fecharVencidos, guardarMinutos, mudarJeito, resultadoDaConferencia } from './nuvem-minutos.ts'
import { baterVez, type CanalVez, lerAlvo, pegarVez, soltarVez, VEZ_VALIDA_MS, verVez, vezIndisponivel } from './vez.ts'

export interface Contexto {
  deps: Deps
  carregarKit: CarregarKit
  /** M82: arquivos dos apps prontos (pasta privada). Sem ele, a entrega responde "em preparo". */
  carregarApp?: CarregarApp
  /** Mandar obras para a prateleira (pasta privada apps-prontos, rascunho em _rascunho/). */
  prateleira?: PortaPrateleira
  /** Atualização automática do app: manifesto + endereço temporário do .exe. Ausente = "nada a atualizar". */
  atualizacao?: FontesAtualizacao
  /** Links provisórios do protótipo (pasta privada). Ausente = "link indisponível". */
  prototipos?: ArmazemPrototipos
  /** M33: canal celular ↔ notebook (fila de pedidos, sinal, projetos, fotos). Ausente = rotas do celular respondem 503. */
  celular?: CanalCelular
  /** M96: a vez da obra (computador ou nuvem do GitHub do dono). Ausente = rotas /nuvem/vez/* respondem 503. */
  vez?: CanalVez
  /** M96: as obras com a nuvem ligada (chave da nuvem) e o app do Atlas no GitHub (segredos do Luiz). */
  nuvem?: CanalNuvem
  githubApp?: AppGithub
  /** M41: avisos no celular (Web Push). Ausentes = rotas de aviso respondem 503 (o resto segue normal). */
  push?: CanalPush
  enviarPush?: EnvioPush
  /** Chave PÚBLICA VAPID (segredo VAPID_PUBLIC_KEY do Supabase). A privada nunca passa por aqui. */
  chavePublicaPush?: string
  /** Pagamento (Stripe do cliente). Ausente = rotas de pagamento respondem 503. */
  pagamento?: DepsPagamento
  /** M158: vendas em real pelo Asaas da SBL. contaId vem do servidor (ATLAS_CONTA_ASAAS), nunca do pedido. Ausente = tudo pela Stripe. */
  asaas?: { deps: DepsAsaas; contaId: string }
  /** Cadastro pós-pagamento (M4) e e-mail de boas-vindas. Ausente = /cadastro responde 503. */
  cadastro?: DepsCadastro
  /** Degustação self-service (bloco B). Ausente = /degustacao/* responde 503. */
  degustacao?: DepsDegustacao
  /** Portal do cliente (M6, login próprio). Ausente = rotas /portal/* respondem 503. */
  portal?: DepsPortal
  /** Painel do administrador (M7, F16). Ausente = rotas /admin/* de pessoa respondem 503 (nunca ficam abertas). */
  admin?: DepsAdmin
  /** UF do acesso (só para o Radar). Ausente = UF desconhecida (nada é gravado): nunca se confia em cabeçalho de geolocalização vindo do cliente. Nunca devolve nem guarda IP. */
  ufDoAcesso?: (req: Request) => string | null
  /** Origem do site (ex.: https://atlas-ia.app.br). Só ela recebe CORS; ausente = nenhuma origem de navegador. */
  origemWeb?: string
  /** Chamadas de serviço/admin (gerar link pós-compra, override). Conferido contra segredo do ambiente. */
  autorizarServico: (req: Request) => boolean
}

/**
 * IP do cliente. Usa o ÚLTIMO valor de x-forwarded-for: é o que o proxy da plataforma anexa
 * (o IP que ele viu de verdade); os valores anteriores vêm do cliente e podem ser forjados.
 * Sem cabeçalho, todos caem no mesmo balde (mais restrito, nunca mais frouxo).
 */
const ipDe = (req: Request) => {
  const hops = (req.headers.get('x-forwarded-for') ?? '').split(',').map((h) => h.trim()).filter(Boolean)
  return hops[hops.length - 1] ?? 'desconhecido'
}

const json = (corpo: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } })

/** CORS só para a origem do site do Luiz (a página de vendas chama /pagamento/checkout e /cadastro do navegador). */
export async function tratar(ctx: Contexto, req: Request): Promise<Response> {
  const origem = req.headers.get('Origin')
  // ATLAS_WEB_ORIGEM pode ser uma LISTA separada por vírgula (domínio próprio, www e o endereço provisório da Vercel).
  const permitidas = (ctx.origemWeb ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  // Regra B: /obras/assinatura é pública e chamada do navegador do sistema do cliente (no domínio dele): qualquer origem,
  // sem credencial e sem dado pessoal na resposta.
  const publica = new URL(req.url).pathname.replace(/\/+$/, '').endsWith('/obras/assinatura')
  const liberada = publica || (!!origem && permitidas.includes(origem))
  const cors: Record<string, string> = publica
    ? { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' }
    : liberada && origem
    ? { 'Access-Control-Allow-Origin': origem, Vary: 'Origin', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '600' }
    : {}
  if (req.method === 'OPTIONS') return new Response(null, { status: liberada ? 204 : 403, headers: cors })
  const res = await tratarRota(ctx, req)
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v)
  return res
}

async function tratarRota(ctx: Contexto, req: Request): Promise<Response> {
  // Tira o prefixo do Supabase (/functions/v1/) E o nome da função (api/), que vêm no caminho ao servir a edge function.
  const rota = new URL(req.url).pathname.replace(/^\/(functions\/v1\/)?(api\/)?/, '/').replace(/\/+$/, '')
  if (req.method !== 'POST') return json({ erro: 'metodo', mensagem: 'Use POST.' }, 405)
  try {
    // Webhook: precisa do corpo BRUTO (a assinatura cobre os bytes exatos), por isso antes do req.json().
    const wh = rota.match(/^\/webhook\/stripe\/([\w-]+)$/)
    if (wh) {
      if (!ctx.pagamento) return json({ erro: 'pagamento_indisponivel' }, 503)
      return json(await processarWebhook(ctx.pagamento, wh[1], await req.text(), req.headers.get('Stripe-Signature')))
    }
    const wa = rota.match(/^\/webhook\/asaas\/([\w-]+)$/)
    if (wa) {
      if (!ctx.asaas) return json({ erro: 'pagamento_indisponivel' }, 503)
      return json(await processarWebhookAsaas(ctx.asaas.deps, wa[1], await req.text(), req.headers.get('asaas-access-token')))
    }
    const b = (await req.json().catch(() => ({}))) as Record<string, string>
    const s = (k: string) => (typeof b[k] === 'string' ? b[k] : '')
    // Credencial da ativação: SOMENTE o cabeçalho X-Atlas-Dispositivo (nunca o corpo, que pode ir para log).
    const dispositivo = req.headers.get('X-Atlas-Dispositivo') ?? ''
    // Número da sessão do Atlas (sorteado a cada abertura): só alimenta o Radar (mesma licença em dois lugares).
    const sessao = req.headers.get('X-Atlas-Sessao') ?? undefined
    // Painel do admin (M7): SÓ pessoa admin. JWT validado no servidor + allowlist (admin.ts). O cron /admin/processar-atrasos
    // é a única exceção: é máquina (segredo de serviço), não pessoa, e não devolve dado nenhum de cliente.
    // M91: painel do representante. Mesmo login do Atlas; quem é representante o servidor decide pelo e-mail.
    // Convite do representante (07/12/2026): público, só com o token do e-mail. Abrir não gasta; só o aceite usa.
    if (rota === '/convite-representante/ver' || rota === '/convite-representante/aceitar') {
      if (!ctx.admin) return json({ erro: 'painel_indisponivel' }, 503)
      const o = (b ?? {}) as Record<string, unknown>
      if (!(await ctx.deps.store.tentarEvento(`convite-rep:${ipDe(req) ?? 'sem-ip'}`, 30, 60 * 60_000, ctx.deps.agora()))) return json({ erro: 'muitas_solicitacoes', mensagem: 'Muitas tentativas. Espere uns minutos e tente de novo.' }, 429)
      return json(rota.endsWith('/ver') ? await verConvite(ctx.admin, o) : await aceitarConvite(ctx.admin, o), 200, { 'Cache-Control': 'no-store' })
    }
    // Luiz (12/12/2026): o site mostra quem está atendendo pelo link e confirma o código digitado. Público, com limite por IP.
    // M92 parte 3 (13/12/2026): o cliente marca, troca ou desmarca a conversa pelo site. Públicas, com limite por IP.
    if (rota.startsWith('/conversa/')) {
      const o = (b ?? {}) as Record<string, unknown>
      const ip = ipDe(req) ?? 'sem-ip'
      const limite = rota === '/conversa/marcar' ? 10 : 60
      if (!(await ctx.deps.store.tentarEvento(`conversa:${rota}:${ip}`, limite, 60 * 60_000, ctx.deps.agora()))) return json({ erro: 'muitas_solicitacoes', mensagem: 'Muitas tentativas. Espere uns minutos e tente de novo.' }, 429)
      if (!ctx.admin) return json({ erro: 'indisponivel', mensagem: 'A agenda ainda não está aberta por aqui.' }, 503)
      const dc = ctx.admin
      switch (rota) {
        case '/conversa/horarios': return json(await horariosDoSite(dc, { codigo: o.codigo }), 200, { 'Cache-Control': 'no-store' })
        case '/conversa/marcar': return json(await marcarConversa(dc, o))
        case '/conversa/ver': return json(await verPeloLink(dc, { token: o.token }), 200, { 'Cache-Control': 'no-store' })
        case '/conversa/horarios-troca': return json(await horariosParaTrocar(dc, { token: o.token, outros: o.outros }), 200, { 'Cache-Control': 'no-store' })
        case '/conversa/trocar': return json(await trocarPeloLink(dc, { token: o.token, inicio: o.inicio, codigo: o.codigo }))
        case '/conversa/desmarcar': return json(await desmarcarPeloLink(dc, { token: o.token }))
        case '/conversa/falar-agora': return json(await falarAgora(dc, { codigo: o.codigo }), 200, { 'Cache-Control': 'no-store' })
        default: return json({ erro: 'nao_encontrado' }, 404)
      }
    }
    // Agendador (a cada 10 min): lembretes de 1 dia e de 1 hora antes. Aberta de propósito: só manda o que está na hora,
    // uma vez por conversa, e se limita a uma vez por minuto no total.
    if (rota === '/agenda/lembrar') {
      if (!(await ctx.deps.store.tentarEvento('agenda-lembrar', 1, 55_000, ctx.deps.agora()))) return json({ ok: true, pulou: true })
      if (!ctx.admin) return json({ ok: true, pulou: true })
      return json(await lembrarConversas(ctx.admin))
    }
    // "Pagamento confirmado: falta um passo" (15/12/2026): o banco chama a cada 5 min; só manda o que venceu (15 min sem cadastro).
    if (rota === '/compra/lembrar') {
      if (!ctx.asaas) return json({ ok: true, pulou: true })
      if (!(await ctx.asaas.deps.store.tentarEvento('compra-lembrar', 1, 55_000, ctx.asaas.deps.agora()))) return json({ ok: true, pulou: true })
      return json({ ok: true, ...(await enviarAvisosDeCompra(ctx.asaas.deps)) })
    }
    // Relógio diário do banco (0085). Aberta e sem segredo: só avisa o próprio dono, uma vez por cortesia.
    if (rota === '/cortesia/lembrar') {
      if (!(await ctx.deps.store.tentarEvento('cortesia-lembrar', 1, 55 * 60_000, ctx.deps.agora()))) return json({ ok: true, pulou: true })
      await lembrarCortesias(ctx.deps, ctx.push, ctx.enviarPush)
      return json({ ok: true })
    }
    if (rota === '/representante-publico') {
      if (!(await ctx.deps.store.tentarEvento(`rep-publico:${ipDe(req) ?? 'sem-ip'}`, 60, 60 * 60_000, ctx.deps.agora()))) return json({ erro: 'muitas_solicitacoes', mensagem: 'Muitas tentativas. Espere uns minutos e tente de novo.' }, 429)
      return json(await representantePublico(ctx.deps, b ?? {}), 200, { 'Cache-Control': 'no-store' })
    }
    if (rota.startsWith('/representante/')) {
      if (!ctx.admin) return json({ erro: 'painel_indisponivel' }, 503)
      const jwtRep = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
      const o = (b ?? {}) as Record<string, unknown>
      // Perfis no app (13/12/2026): o administrador vê "como" um representante, só para consulta.
      let dRep = ctx.admin
      if (o.como !== undefined) {
        await adminLogado(ctx.admin, jwtRep)
        if (!ROTAS_CONSULTA.has(rota)) return json({ erro: 'somente_consulta', mensagem: 'Aqui é só para consulta: quem muda é o próprio representante.' }, 403)
        const alvo = (await ctx.admin.store.listarRepresentantes()).find((r) => r.id === String(o.como))
        if (!alvo) return json({ erro: 'nao_encontrado', mensagem: 'Esse representante não existe mais.' }, 404)
        dRep = { ...ctx.admin, autenticarPortal: async () => ({ auth_user_id: `consulta:${alvo.id}`, email: alvo.email }) }
        if (rota === '/representante/eu') return json({ ...(await euRepresentante(dRep, jwtRep)), consulta: true })
      }
      switch (rota) {
        case '/representante/eu': return json(await euRepresentante(dRep, jwtRep))
        case '/representante/metas': return json(await salvarMetas(dRep, jwtRep, o))
        case '/representante/idioma': return json(await salvarIdioma(dRep, jwtRep, o))
        case '/representante/modelos': return json(await salvarModelos(dRep, jwtRep, o))
        case '/representante/painel': return json(await painelRepresentante(dRep, jwtRep))
        case '/representante/analises': return json(await analisesRepresentante(dRep, jwtRep))
        // CRM do representante (M91 parte 2): tudo só de quem está logado.
        // M92: agenda do representante (só de quem está logado).
        case '/representante/agenda': return json(await verAgenda(dRep, jwtRep, { semana: o.semana, de: o.de, dias: o.dias }))
        case '/representante/agenda/horarios': return json(await salvarHorarios(dRep, jwtRep, { dias: o.dias, inicio: o.inicio, fim: o.fim, pausas: o.pausas }))
        case '/representante/agenda/sala': return json(await salvarSala(dRep, jwtRep, { sala: o.sala }))
        case '/representante/agenda/disponivel': return json(await ficarDisponivel(dRep, jwtRep, { ligado: o.ligado }))
        case '/representante/agenda/travar': return json(await travar(dRep, jwtRep, { de: o.de, ate: o.ate, das: o.das, ate_hora: o.ate_hora, conflitos: o.conflitos, motivo: o.motivo }))
        case '/representante/agenda/marcar': return json(await marcarPeloRepresentante(dRep, jwtRep, { inicio: o.inicio, contato_id: o.contato_id, nome: o.nome, whatsapp: o.whatsapp }))
        case '/representante/agenda/destravar': return json(await destravar(dRep, jwtRep, { id: o.id }))
        case '/representante/agenda/conversa': return json(await verConversa(dRep, jwtRep, { id: o.id }))
        case '/representante/agenda/nao-consigo': return json(await naoConsigoAtender(dRep, jwtRep, { id: o.id }))
        case '/representante/agenda/trocar': return json(await trocarHorario(dRep, jwtRep, { id: o.id, inicio: o.inicio }))
        case '/representante/agenda/livres': return json(await meusLivres(dRep, jwtRep))
        case '/representante/crm': return json(await crmDoRepresentante(dRep, jwtRep))
        case '/representante/crm/contato/salvar': return json(await salvarContato(dRep, jwtRep, o))
        case '/representante/crm/contato/apagar': return json(await apagarContato(dRep, jwtRep, { id: o.id }))
        case '/representante/crm/contato/historico': return json(await historicoDoContato(dRep, jwtRep, { id: o.id }))
        case '/representante/crm/atividades': return json(await anotacoesDoRepresentante(dRep, jwtRep))
        case '/representante/crm/atividade/arquivar': return json(await arquivarAtividade(dRep, jwtRep, { id: o.id, arquivar: o.arquivar }))
        case '/representante/crm/atividade/criar': return json(await criarAtividade(dRep, jwtRep, { contato_id: o.contato_id, tipo: o.tipo, descricao: o.descricao, ocorreu_em: o.ocorreu_em }))
        case '/representante/crm/negocio/salvar': return json(await salvarNegocio(dRep, jwtRep, o))
        case '/representante/crm/negocio/mover': return json(await moverNegocio(dRep, jwtRep, { id: o.id, etapa: o.etapa, posicao: o.posicao }))
        case '/representante/crm/negocio/apagar': return json(await apagarNegocio(dRep, jwtRep, { id: o.id }))
      }
      return json({ erro: 'nao_encontrado' }, 404)
    }
    if (rota.startsWith('/admin/') && rota !== '/admin/processar-atrasos') {
      if (!ctx.admin) return json({ erro: 'admin_indisponivel' }, 503)
      const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
      const o = b as Record<string, unknown>
      switch (rota) {
        case '/admin/eu':
          return json(await euAdmin(ctx.admin, jwt))
        case '/admin/painel':
          return json(await painel(ctx.admin, jwt))
        case '/admin/ocorrencias/resolver':
          return json(await resolverOcorrencia(ctx.admin, jwt, o.id))
        case '/admin/licenca/bloquear':
          return json(await bloquearLicenca(ctx.admin, jwt, { licenca_id: o.licenca_id, bloquear: o.bloquear, motivo: o.motivo }))
        case '/admin/liberar-troca':
          return json(await liberarTrocaUrgente(ctx.admin, jwt, { licenca_id: o.licenca_id, motivo: o.motivo }))
        case '/admin/entregas':
          return json(await verEntregas(ctx.admin, jwt, { licenca_id: o.licenca_id, marca: o.marca }))
        case '/admin/cortesia':
          return json(await liberarCortesia(ctx.admin, jwt, { email: o.email, validade_em: o.validade_em, nome: o.nome, silencioso: o.silencioso, idioma: o.idioma }))
        case '/admin/cortesias':
          return json(await listarCortesias(ctx.admin, jwt))
        case '/admin/cortesia/reenviar':
          return json(await reenviarCortesia(ctx.admin, jwt, { email: o.email, sem_email: o.sem_email }))
        case '/admin/testadores':
          return json(await listarTestadores(ctx.admin, jwt))
        case '/admin/testadores/definir':
          return json(await definirTestador(ctx.admin, jwt, { email: o.email, ligado: o.ligado }))
        case '/admin/degustacao':
          return json(await configDegustacaoAdmin(ctx.admin, jwt, { ativa: o.ativa, dias: o.dias }))
        case '/admin/dominios':
          return json(await listarDominios(ctx.admin, jwt))
        case '/admin/dominios/adicionar':
          return json(await adicionarDominio(ctx.admin, jwt, { dominio: o.dominio }))
        case '/admin/dominios/remover':
          return json(await removerDominio(ctx.admin, jwt, { dominio: o.dominio }))
        case '/admin/cadastros':
          return json(await verCadastros(ctx.admin, jwt))
        case '/admin/representantes':
          return json(await listarRepresentantes(ctx.admin, jwt))
        case '/admin/representantes/ver':
          return json(await verRepresentante(ctx.admin, jwt, { id: o.id }))
        case '/admin/representantes/criar':
          return json(await criarRepresentante(ctx.admin, jwt, { nome: o.nome, cidade: o.cidade, uf: o.uf, email: o.email, telefone: o.telefone, codigo: o.codigo, idioma: o.idioma, fuso: o.fuso }))
        case '/admin/representantes/idioma':
          return json(await mudarIdiomaRepresentante(ctx.admin, jwt, { id: o.id, idioma: o.idioma, fuso: o.fuso }))
        case '/admin/representantes/situacao':
          return json(await mudarSituacao(ctx.admin, jwt, { id: o.id, situacao: o.situacao }))
        case '/admin/representantes/convite':
          return json(await reenviarConvite(ctx.admin, jwt, o))
        case '/admin/representantes/login':
          return json(await prepararLogin(ctx.admin, jwt, { id: o.id }))
        case '/admin/representantes/ligar':
          return json(await ligarCliente(ctx.admin, jwt, { id: o.id, email: o.email }))
        case '/admin/fluxo-caixa':
          return json(await fluxoCaixa(ctx.admin, jwt))
        case '/admin/consumo':
          return json(await painelConsumo(ctx.admin, jwt))
        case '/admin/travas':
          return json(await painelTravas(ctx.admin, jwt))
        // Luiz, 18/12/2026: saúde das obras e onde o cliente trava.
        case '/admin/saude':
          return json(await painelSaude(ctx.admin, jwt))
        case '/admin/funil':
          return json(await painelFunil(ctx.admin, jwt, (b as Record<string, unknown>).dias))
        case '/admin/politica':
          return json(await painelPolitica(ctx.admin, jwt))
        case '/admin/politica/decidir':
          return json(await decidirPolitica(ctx.admin, jwt, { licenca_id: o.licenca_id, obra_id: o.obra_id, decisao: o.decisao }))
        case '/admin/radar':
          return json(await radar(ctx.admin, jwt))
        case '/admin/radar/resolver':
          return json(await resolverSinal(ctx.admin, jwt, o.id))
        case '/admin/mapa':
          return json(await mapa(ctx.admin, jwt, (o as Record<string, unknown>).representante))
        default:
          // Rota /admin/* desconhecida: ainda exige admin antes de dizer qualquer coisa (não revela o que existe).
          await adminLogado(ctx.admin, jwt)
          return json({ erro: 'nao_encontrado' }, 404)
      }
    }
    // Portal: o dono é SEMPRE o usuário do JWT (cabeçalho Authorization). Nada de id/e-mail do corpo.
    if (rota.startsWith('/portal/')) {
      if (!ctx.portal) return json({ erro: 'portal_indisponivel' }, 503)
      const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
      switch (rota) {
        // Antes de entrar (sem JWT): pede o código de entrada. Resposta igual para qualquer e-mail.
        case '/portal/entrar/codigo': {
          const p = ctx.portal as Partial<DepsEntrada>
          if (!p.gerarCodigoEntrada || !p.enviarCodigoEntrada) return json({ erro: 'portal_indisponivel' }, 503)
          return json(await pedirCodigoEntrada({ ...(ctx.portal as unknown as DepsEntrada), entraSemSerCliente: (e: string) => entraSemSerCliente(ctx.admin, e) }, s('email'), ipDe(req)))
        }
        case '/portal/perfis':
          return json(await perfisDoLogin(ctx.portal, ctx.admin, jwt), 200, { 'Cache-Control': 'no-store' })
        case '/portal/eu':
          return json(await eu(ctx.portal, jwt))
        case '/portal/cidade':
          return json(await cidadeDoPortal(ctx.portal, jwt, { cidade: b.cidade, uf: b.uf, pais: b.pais }))
        case '/portal/conta':
          return json(await conta(ctx.portal, jwt))
        case '/portal/trocar/solicitar-codigo':
          return json(await pedirCodigoTroca(ctx.portal, jwt, ipDe(req)))
        case '/portal/trocar/desativar':
          return json(await desativarComputador(ctx.portal, jwt, s('codigo'), (b as Record<string, unknown>).computador))
        // M81: trocar de plano por dentro do Atlas.
        case '/portal/plano/previa':
          return json(await previaTroca(ctx.portal, jwt, (b as Record<string, unknown>).plano, (b as Record<string, unknown>).ciclo))
        case '/portal/plano/trocar':
          return json(await trocarPlano(ctx.portal, jwt, b as Record<string, unknown>))
        case '/portal/plano/desfazer':
          return json(await desfazerTrocaPlano(ctx.portal, jwt))
        case '/portal/reenviar-acesso':
          return json(await reenviarAcesso(ctx.portal, jwt))
        case '/portal/compra/cancelar':
          return json(await cancelarPeloPortal(ctx.portal, jwt, 'compra', (b as Record<string, unknown>).confirmar, (b as Record<string, unknown>).email_confirmacao))
        case '/portal/mensalidade/cancelar':
          return json(await cancelarPeloPortal(ctx.portal, jwt, 'mensalidade', (b as Record<string, unknown>).confirmar, (b as Record<string, unknown>).email_confirmacao))
        case '/portal/conta/excluir':
          return json(await excluirConta(ctx.portal, jwt, (b as Record<string, unknown>).confirmar))
        case '/portal/forma-pagamento':
          return json(await formaDePagamento(ctx.portal, jwt))
        case '/portal/obras':
          return json(await obrasDoPortal(ctx.portal, jwt))
        case '/portal/personalizacao':
          return json(await lerPersonalizacao(ctx.portal, jwt))
        case '/portal/personalizacao/salvar':
          return json(await salvarPersonalizacaoDoPortal(ctx.portal, jwt, b))
        // M82: apps prontos pelo celular (montar como obra é o pedido 'app_pronto' ao notebook).
        case '/portal/apps-prontos':
          return json(await situacaoAppsProntosPortal(ctx.portal, jwt), 200, { 'Cache-Control': 'no-store' })
        case '/portal/apps-prontos/pegar':
          return json(await pegarAppInclusoPortal(ctx.portal, jwt, s('segmento')))
        case '/portal/apps-prontos/comprar':
          return json(await comprarAppProntoPortal(ctx.portal, jwt, s('segmento'), s('conta_id')))
        // M33: o celular como controle remoto do notebook do dono.
        case '/portal/celular': {
          const e = await estadoDoCelular(ctx.portal, ctx.celular, jwt, (b as Record<string, unknown>).assistindo)
          // M96 (tela 3): onde cada obra com a nuvem ligada está trabalhando (computador, nuvem ou ninguém).
          await fecharVencidos(ctx.deps, ctx.nuvem, ctx.githubApp, e.licenca_id).catch(() => {}) // código aberto: fecha sozinho dia 1º
          const lugares = await ondeTrabalham(ctx.nuvem, ctx.vez, e.licenca_id, ctx.deps.agora(), VEZ_VALIDA_MS).catch(() => [])
          // O computador sumiu no meio do trabalho e continua desligado: a nuvem assume (uma partida por obra a cada 10 minutos).
          // Luiz, 18/12/2026 (opção 1): só depois de 20 min de computador em silêncio, não a cada cafezinho.
          const silencio = e.computador.visto_em ? ctx.deps.agora().getTime() - new Date(e.computador.visto_em).getTime() : Infinity
          if (!e.computador.ligado && silencio > ESPERA_NUVEM_MS && ctx.githubApp) {
            for (const l of lugares) {
              if (!('sumiu' in l) || !l.repo) continue
              if (!(await ctx.deps.store.tentarEvento(`nuvem-partida:${e.licenca_id}:${l.obra_id}`, 1, 10 * 60_000, ctx.deps.agora()))) continue
              try { await darPartida(ctx.deps, ctx.githubApp, l.repo) } catch { /* tenta na próxima vez que o celular abrir */ }
            }
          }
          const nuvem = lugares.map((l) => { const { sumiu: _s, repo: _r, ...resto } = l as typeof l & { sumiu?: boolean; repo?: string }; void _s; void _r; return resto })
          return json({ computador: e.computador, projetos: e.projetos, pedidos: e.pedidos, momentos: e.momentos, testes: e.testes, atividades: e.atividades, prototipos: e.prototipos, ...(nuvem.length ? { nuvem } : {}) })
        }
        case '/portal/celular/pedido': {
          const r = await pedirPeloCelular(ctx.portal, ctx.celular, jwt, b as Record<string, unknown>)
          // A mesma ideia de novo: devolve a obra que já espera, sem disparar nada outra vez.
          if ('repetida' in r && r.repetida) return json({ id: r.id, obra_id: r.obra_id, repetida: true })
          // M96: computador desligado e a nuvem ligada nesta obra: a obra anda na nuvem do GitHub do dono.
          const lic = r.licenca_id
          const ligado = async () => { const s = await ctx.celular!.ultimoSinal(lic); return !!s && ctx.deps.agora().getTime() - s.visto_em.getTime() <= LIGADO_MS }
          const nuvem = await partidaSeDesligado(ctx.deps, ctx.nuvem, ctx.githubApp, ligado, lic, String((b as Record<string, unknown>).tipo), r.obra_id)
          return json({ id: r.id, obra_id: r.obra_id, ...(nuvem ? { nuvem } : {}) })
        }
        // M96 partes 7 a 9: escolha com os minutos acabando, abrir/fechar o código e o jeito de trabalhar (sem esperar o computador).
        case '/portal/celular/nuvem': {
          const lic = await licencaDoCelular(ctx.portal, jwt)
          return json(await acaoDoCelular(ctx.deps, ctx.nuvem, ctx.githubApp, lic.id, b as Record<string, unknown>))
        }
        case '/portal/celular/push/chave':
          return json(chavePublica(ctx.chavePublicaPush))
        case '/portal/celular/push/assinar':
          return json(await assinarPush(ctx.portal, ctx.push, ctx.chavePublicaPush, jwt, (b as Record<string, unknown>).assinatura))
        case '/portal/celular/push/desligar':
          return json(await desligarPush(ctx.portal, ctx.push, jwt, (b as Record<string, unknown>).endpoint))
        case '/portal/celular/referencia':
          return json(await enviarReferencia(ctx.portal, ctx.celular, jwt, (b as Record<string, unknown>).imagem, (b as Record<string, unknown>).arquivo))
        default:
          return json({ erro: 'nao_encontrado' }, 404)
      }
    }
    switch (rota) {
      // Luiz, 11/12/2026: a conferência da nuvem (agendador a cada 5 min). Aberta de propósito: só faz o que o servidor faria
      // sozinho, no máximo uma vez por minuto no total e uma partida por obra a cada 10 minutos.
      case '/nuvem/vigiar': {
        if (!(await ctx.deps.store.tentarEvento('nuvem-vigiar', 1, 55_000, ctx.deps.agora()))) return json({ ok: true, pulou: true })
        const r = await vigiarNuvem(ctx.deps, ctx.nuvem, ctx.vez, ctx.githubApp, ctx.celular ? (l) => ctx.celular!.ultimoSinal(l) : undefined, VEZ_VALIDA_MS, LIGADO_MS).catch(() => ({ partidas: 0 }))
        return json({ ok: true, ...r })
      }
      case '/link-instalacao':
        if (!ctx.autorizarServico(req)) return json({ erro: 'nao_autorizado' }, 401)
        return json(await gerarLink(ctx.deps, s('email')))
      // Degustação (bloco B): públicas. O freio principal é o clique no link do e-mail; IP, e-mail e domínio têm limites próprios.
      case '/degustacao/limpar-ips': // agendador diário (cron): zera o ip de pedidos antigos (LGPD)
        if (!ctx.autorizarServico(req)) return json({ erro: 'nao_autorizado' }, 401)
        return json({ ok: true, limpos: await ctx.deps.store.limparIpsDegustacao(ctx.deps.agora(), 30), radar_limpos: await limparRadar(ctx.deps) })
      case '/degustacao/auditar': // agendador semanal (cron): varredura anti-fraude; só abre ocorrências no painel
        if (!ctx.autorizarServico(req)) return json({ erro: 'nao_autorizado' }, 401)
        return json(await auditarDegustacao(ctx.deps))
      case '/degustacao/estado':
        return json(await estadoDegustacao((ctx.degustacao ?? ctx.deps) as DepsDegustacao))
      case '/degustacao/pedir':
        if (!ctx.degustacao) return json({ erro: 'degustacao_indisponivel' }, 503)
        return json(await pedirDegustacao(ctx.degustacao, { email: (b as Record<string, unknown>).email, ip: ipDe(req) }))
      case '/degustacao/confirmar':
        if (!ctx.degustacao) return json({ erro: 'degustacao_indisponivel' }, 503)
        return json(await confirmarDegustacao(ctx.degustacao, { token: (b as Record<string, unknown>).token, ip: ipDe(req) }))
      case '/ativar/solicitar-codigo':
        return json(await solicitarCodigo(ctx.deps, s('email'), 'ativacao', ipDe(req)))
      case '/ativar/solicitar-codigo-link':
        return json(await solicitarCodigoPeloLink(ctx.deps, s('token'), ipDe(req)))
      case '/ativar/confirmar':
        return json(await confirmarAtivacao(ctx.deps, { email: s('email'), codigo: s('codigo'), token: s('token'), computador_hash: s('computador_hash'), sinais: (b as Record<string, unknown>).sinais }))
      case '/trocar-computador/solicitar-codigo':
        return json(await solicitarCodigo(ctx.deps, s('email'), 'troca', ipDe(req)))
      case '/trocar-computador':
        return json(await trocarComputador(ctx.deps, { email: s('email'), codigo: s('codigo'), novo_hash: s('novo_hash') }))
      case '/pagamento/checkout': {
        if (!ctx.pagamento) return json({ erro: 'pagamento_indisponivel' }, 503)
        const tipo = s('tipo') === 'mensalidade' ? 'mensalidade' : s('tipo') === 'prateleira' ? 'prateleira' : s('tipo') === 'assinatura' ? 'assinatura' : 'implantacao'
        // compra inicial é pública (com limite por IP); mensalidade é de serviço (portal já autenticado).
        if (tipo === 'mensalidade' && !ctx.autorizarServico(req)) return json({ erro: 'nao_autorizado' }, 401)
        if (tipo !== 'mensalidade' && !(await ctx.pagamento.store.tentarEvento(`checkout:ip:${ipDe(req)}`, 10, 15 * 60_000, ctx.pagamento.agora()))) {
          return json({ erro: 'muitas_solicitacoes', mensagem: 'Muitas tentativas. Espere uns minutos.' }, 429)
        }
        // M158: plano em real com forma escolhida (Pix, boleto ou cartão) vai pelo Asaas, também de dentro do app (Luiz, 15/12/2026). Dólar segue na Stripe.
        if (ctx.asaas && tipo === 'assinatura' && s('mercado') !== 'us' && s('forma')) {
          return json(await criarCheckoutAsaas(ctx.asaas.deps, { conta_id: ctx.asaas.contaId, plano: s('plano'), ciclo: s('ciclo'), forma: s('forma'), parcelas: Number((b as Record<string, unknown>).parcelas) || 1, email: s('email'), documento: s('documento'), representante: s('representante'), aceite_termos_versao: (b as Record<string, unknown>).aceite_termos === true ? s('versao_termos') : '', ...(s('origem') === 'app' ? { origem: 'app' as const } : {}) }))
        }
        return json(await criarCheckout(ctx.pagamento, { conta_id: s('conta_id'), tipo, segmento: s('segmento'), plano: s('plano'), ciclo: s('ciclo'), email: s('email'), representante: s('representante'), documento: s('documento'), parcelas: Number((b as Record<string, unknown>).parcelas) || 1, licenca_id: s('licenca_id'), aceite_termos_versao: (b as Record<string, unknown>).aceite_termos === true ? s('versao_termos') : '', ...(s('origem') === 'app' ? { origem: 'app' as const } : {}), ...(s('mercado') === 'us' ? { mercado: 'us' as const } : {}) }))
      }
      // Luiz (15/12/2026): a tela do Pix no site pergunta se ele já caiu. Pública, só sim/não, e com limite por IP.
      case '/compra/situacao': {
        if (!ctx.asaas) return json({ paga: false })
        if (!(await ctx.asaas.deps.store.tentarEvento(`situacao:ip:${ipDe(req)}`, 300, 15 * 60_000, ctx.asaas.deps.agora()))) return json({ erro: 'muitas_solicitacoes' }, 429)
        return json(await situacaoDaCompra(ctx.asaas.deps, ctx.asaas.contaId, (b as Record<string, unknown>).ref))
      }
      case '/cadastro': {
        if (!ctx.cadastro) return json({ erro: 'cadastro_indisponivel' }, 503)
        // pública (o cliente acabou de pagar e ainda não tem login): limite por IP
        if (!(await ctx.cadastro.store.tentarEvento(`cadastro:ip:${ipDe(req)}`, 10, 15 * 60_000, ctx.cadastro.agora()))) {
          return json({ erro: 'muitas_solicitacoes', mensagem: 'Muitas tentativas. Espere uns minutos.' }, 429)
        }
        const rc = await cadastrar(ctx.cadastro, { session_id: b.session_id, nome: b.nome, empresa: b.empresa, ramo: b.ramo, email: b.email, cidade: b.cidade, uf: b.uf, corrigir_email: b.corrigir_email })
        return json(rc, rc.ok ? 200 : 202)
      }
      // E-mail da compra digitado errado (04/12/2026): pública como o cadastro (a prova é o session_id), com limite por IP mais curto.
      case '/cadastro/corrigir-email': {
        if (!ctx.cadastro) return json({ erro: 'cadastro_indisponivel' }, 503)
        if (!(await ctx.cadastro.store.tentarEvento(`cadastro:email:ip:${ipDe(req)}`, 5, 15 * 60_000, ctx.cadastro.agora()))) {
          return json({ erro: 'muitas_solicitacoes', mensagem: 'Muitas tentativas. Espere uns minutos.' }, 429)
        }
        return json(await corrigirEmailDaCompra(ctx.cadastro, { session_id: b.session_id, email: b.email }))
      }
      // Link de instalação aberto (M5): público, o token é a prova. Só consulta; não consome o link.
      case '/instalar/abrir':
      case '/instalar/baixar':
      case '/instalar/enviar-para-computador': {
        if (!ctx.cadastro) return json({ erro: 'cadastro_indisponivel' }, 503)
        if (!(await ctx.cadastro.store.tentarEvento(`instalar:ip:${ipDe(req)}`, 30, 15 * 60_000, ctx.cadastro.agora()))) {
          return json({ erro: 'muitas_solicitacoes', mensagem: 'Muitas tentativas. Espere uns minutos.' }, 429)
        }
        if (rota === '/instalar/enviar-para-computador') return json(await reenviarParaComputador(ctx.cadastro, { token: s('token') }))
        if (rota === '/instalar/baixar') return json(await baixarInstalador(ctx.cadastro, { token: s('token'), sistema: s('sistema') === 'mac' ? 'mac' : 'windows' }))
        const largura = typeof (b as Record<string, unknown>).largura === 'number' ? ((b as Record<string, unknown>).largura as number) : null
        return json(await abrirLink(ctx.cadastro, { token: s('token'), user_agent: req.headers.get('User-Agent'), largura, toque: (b as Record<string, unknown>).toque === true }))
      }
      // Portal (F15): o cliente já está autenticado lá; aqui só entra chamada de serviço.
      case '/compra/cancelar':
      case '/mensalidade/cancelar':
        if (!ctx.autorizarServico(req)) return json({ erro: 'nao_autorizado' }, 401)
        if (!ctx.pagamento) return json({ erro: 'pagamento_indisponivel' }, 503)
        return json(await (rota === '/compra/cancelar' ? cancelarCompra : cancelarMensalidade)(ctx.pagamento, s('email')))
      case '/admin/processar-atrasos': // agendador diário (cron do Supabase)
        if (!ctx.autorizarServico(req)) return json({ erro: 'nao_autorizado' }, 401)
        if (!ctx.pagamento) return json({ erro: 'pagamento_indisponivel' }, 503)
        return json(await processarAtrasos(ctx.pagamento))
      // Contra pirataria (04/12/2026): a chave PÚBLICA que confere a assinatura do /verificar. Não é segredo; o empacotamento
      // do Atlas busca aqui e embute no app.
      case '/chave-publica':
        return ctx.deps.chavePublica ? json({ chave: ctx.deps.chavePublica }) : json({ erro: 'chave_indisponivel' }, 503)
      case '/verificar':
        return json(await verificar(ctx.deps, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, sessao }))
      // Contador do teste no app: só leitura do tipo e da validade da licença, com a credencial do dispositivo.
      case '/licenca/resumo':
        return json(await resumoDaLicenca(ctx.deps, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, sessao }))
      // Luiz, 11/12/2026: a cidade de quem ainda não disse (o app pergunta ao abrir).
      case '/licenca/cidade':
        return json(await guardarCidadePeloComputador(ctx.deps, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, cidade: b.cidade, uf: b.uf, pais: b.pais }))
      // Regra B: o "Colocar no ar" registra a obra; o sistema publicado pergunta se a assinatura está ativa.
      case '/obras/registrar':
        return json(await registrarObraPublicada(ctx.deps, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, obra_id: s('obra_id') }))
      case '/obras/assinatura':
        return json(await assinaturaDaObra(ctx.deps, s('chave')), 200, { 'Cache-Control': 'public, max-age=900' })
      // M82: apps prontos dentro do Atlas (situação, pegar o incluso no anual, comprar). Licença pela credencial do computador.
      case '/apps-prontos/situacao':
        return json(await situacaoAppsProntos(ctx.deps, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo }, ctx.admin?.emailsAdmin ?? []), 200, { 'Cache-Control': 'no-store' })
      // Mandar uma obra para a prateleira (só o administrador): rascunho → arquivos → publicar.
      case '/apps-prontos/envio/iniciar':
      case '/apps-prontos/envio/arquivo':
      case '/apps-prontos/envio/publicar': {
        if (!ctx.prateleira) return json({ erro: 'prateleira_indisponivel', mensagem: 'A prateleira não está ligada no servidor.' }, 503)
        const dp = { ...ctx.deps, emailsAdmin: ctx.admin?.emailsAdmin ?? [], prateleira: ctx.prateleira }
        const cred = { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, segmento: s('segmento') }
        if (rota === '/apps-prontos/envio/iniciar') return json(await iniciarEnvioPrateleira(dp, cred))
        if (rota === '/apps-prontos/envio/arquivo') return json(await enviarArquivoPrateleira(dp, { ...cred, caminho: s('caminho'), conteudo: (b as Record<string, unknown>).conteudo, base64: (b as Record<string, unknown>).base64 }))
        return json(await publicarEnvioPrateleira(dp, cred))
      }
      case '/apps-prontos/pegar':
        return json(await pegarAppIncluso(ctx.deps, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, segmento: s('segmento') }))
      case '/apps-prontos/comprar':
        if (!ctx.pagamento) return json({ erro: 'pagamento_indisponivel' }, 503)
        return json(await comprarAppPronto(ctx.pagamento, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, segmento: s('segmento'), conta_id: s('conta_id') }))
      case '/apps-prontos/entregar':
        if (!ctx.carregarApp) return json({ erro: 'app_em_preparo', mensagem: 'Este app pronto ainda está sendo preparado. Ele continua guardado como seu: assim que ficar pronto, é só montar.' }, 409)
        return json(await entregarAppPronto(ctx.deps, ctx.carregarApp, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, segmento: s('segmento') }), 200, { 'Cache-Control': 'no-store' })
      case '/ajuda-caso':
        return json(await registrarCasoAjuda(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, tipo: b.tipo, descricao: b.descricao }))
      case '/instancia/validar':
        return json(await validarInstancia(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, uf: ctx.ufDoAcesso ? ctx.ufDoAcesso(req) : null }))
      case '/status-obras/publicar':
        return json(await publicarStatusObras(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obras: (b as Record<string, unknown>).obras }))
      case '/status-obras/consumo':
        return json(await enviarConsumo(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, rodadas: (b as Record<string, unknown>).rodadas }))
      case '/status-obras/saude':
        return json(await enviarSaude(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obras: (b as Record<string, unknown>).obras, versao: (b as Record<string, unknown>).versao }))
      case '/status-obras/travas':
        return json(await enviarTravas(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, eventos: (b as Record<string, unknown>).eventos }))
      // M96: a vez da obra — só um lugar trabalha por vez (computador do dono ou a nuvem do GitHub dele).
      case '/nuvem/vez/pegar':
      case '/nuvem/vez/ver':
      case '/nuvem/vez/bater':
      case '/nuvem/vez/soltar': {
        if (!ctx.vez) throw vezIndisponivel()
        const alvo = lerAlvo(b as Record<string, unknown>)
        const lic = await licencaDoComputador(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo })
        const agora = ctx.deps.agora()
        if (rota === '/nuvem/vez/ver') return json(await verVez(ctx.vez, lic, alvo.obraId, agora))
        if (rota === '/nuvem/vez/pegar') {
          const r = await pegarVez(ctx.vez, lic, alvo.obraId, alvo.lugar, agora)
          // Tela 5: o computador ligou, o código aberto fecha.
          if (alvo.lugar === 'computador' && ctx.nuvem) { const o = (await ctx.nuvem.daLicenca(lic).catch(() => [])).find((x) => x.obra_id === alvo.obraId); if (o) await fecharSeAberto(ctx.deps, ctx.nuvem, ctx.githubApp, o) }
          return json(r)
        }
        if (rota === '/nuvem/vez/bater') return json(await baterVez(ctx.vez, lic, alvo.obraId, alvo.lugar, agora))
        return json(await soltarVez(ctx.vez, lic, alvo.obraId, alvo.lugar))
      }
      // M96: ligar a nuvem de uma obra (o computador do dono) e a situação do app do Atlas no GitHub dele.
      case '/nuvem/ligar': {
        const lic = await licencaDoComputador(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo })
        return json(await ligarNuvem(ctx.deps, ctx.nuvem, ctx.githubApp, lic, (b as Record<string, unknown>).repo, (b as Record<string, unknown>).obra_celular), 200, { 'Cache-Control': 'no-store' })
      }
      // Luiz, 19/12/2026 04h24: o colocar no ar do computador vai para a nuvem por padrão, e o computador acompanha o andamento.
      case '/nuvem/publicar': {
        const lic = await licencaDoComputador(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo })
        if (!ctx.celular) throw vezIndisponivel()
        const corpo = b as Record<string, unknown>
        return json(await publicarPelaNuvem(ctx.deps, ctx.nuvem, ctx.githubApp, lic, corpo.obra_id, (oc) => pedidoParaANuvem(ctx.deps, ctx.celular!, lic, oc, { acao: corpo.acao, nome: corpo.nome })))
      }
      case '/nuvem/publicar/desistir': {
        const lic = await licencaDoComputador(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo })
        const oc = await obraCelularDe(ctx.nuvem, lic, (b as Record<string, unknown>).obra_id)
        if (!ctx.celular || !oc) return json({ tirado: false })
        return json(await desistirDaNuvem(ctx.celular, lic, oc))
      }
      case '/nuvem/publicar/andamento': {
        const lic = await licencaDoComputador(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo })
        const oc = await obraCelularDe(ctx.nuvem, lic, (b as Record<string, unknown>).obra_id)
        if (!ctx.celular || !oc) return json({ noar: null })
        return json(await andamentoDaNuvem(ctx.celular, lic, oc), 200, { 'Cache-Control': 'no-store' })
      }
      case '/nuvem/minutos': {
        const lic = await licencaDoComputador(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo })
        return json(await guardarMinutos(ctx.deps, ctx.nuvem, lic, b as Record<string, unknown>))
      }
      case '/nuvem/jeito': {
        const lic = await licencaDoComputador(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo })
        return json(await mudarJeito(ctx.nuvem, lic, (b as Record<string, unknown>).jeito))
      }
      case '/nuvem/situacao':
        await licencaDoComputador(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo })
        return json(await situacaoNuvem(ctx.deps, ctx.githubApp, (b as Record<string, unknown>).repo, (b as Record<string, unknown>).dono))
      // M96: a máquina da nuvem (GitHub do cliente), com a chave da nuvem no cabeçalho X-Atlas-Nuvem.
      case '/nuvem/maquina/kit': {
        const o = await autenticarMaquina(ctx.deps, ctx.nuvem, req.headers.get('X-Atlas-Nuvem'))
        const lic = await ctx.deps.store.licencaPorId(o.licenca_id)
        const cliente = lic ? await ctx.deps.store.clientePorId((lic as { cliente_id: string }).cliente_id) : null
        const k = await kitMarcado(ctx.deps, ctx.carregarKit, o.licenca_id, cliente, o.obra_id)
        return json({ marca_dagua: k.marca_dagua, arquivos: k.arquivos, entrega: k.entrega, obra_id: o.obra_id, repo: o.repo }, 200, k.cabecalhos)
      }
      case '/nuvem/maquina/token': {
        const o = await autenticarMaquina(ctx.deps, ctx.nuvem, req.headers.get('X-Atlas-Nuvem'))
        return json(await chaveCurtaDoGithub(ctx.deps, ctx.githubApp, o.repo), 200, { 'Cache-Control': 'no-store' })
      }
      case '/nuvem/maquina/abrir': {
        const o = await autenticarMaquina(ctx.deps, ctx.nuvem, req.headers.get('X-Atlas-Nuvem'))
        return json(await resultadoDaConferencia(ctx.deps, ctx.nuvem!, ctx.githubApp, o, (b as Record<string, unknown>).limpo))
      }
      // Luiz, 11/12/2026: as ações da obra na nuvem, ao vivo no celular do dono (pela obra do celular).
      case '/nuvem/maquina/atividade': {
        const o = await autenticarMaquina(ctx.deps, ctx.nuvem, req.headers.get('X-Atlas-Nuvem'))
        const linhas = (b as Record<string, unknown>).linhas
        if (!ctx.celular || !o.obra_celular || !Array.isArray(linhas)) return json({ erro: 'invalido', mensagem: 'Pedido inválido.' }, 400)
        return json(await guardarAtividade(ctx.deps, ctx.celular, o.licenca_id, o.obra_celular, linhas))
      }
      // Luiz, 11/12/2026 18h57: Testar a ideia com o computador desligado — a nuvem pega o pedido e publica o resumo do teste.
      case '/nuvem/maquina/tarefa': {
        const o = await autenticarMaquina(ctx.deps, ctx.nuvem, req.headers.get('X-Atlas-Nuvem'))
        const lic = await ctx.deps.store.licencaPorId(o.licenca_id)
        const cli = lic ? await ctx.deps.store.clientePorId((lic as { cliente_id: string }).cliente_id) : null
        return json(await tarefaDaNuvem(ctx.celular, o.licenca_id, o.obra_celular, cli?.email_compra ?? null, ctx.deps.agora(), (b as Record<string, unknown>).so_computador === true))
      }
      // Luiz, 11/12/2026 20h08: o "Colocar no ar" na nuvem — o andamento no momento da obra e o registro da obra (Regra B).
      case '/nuvem/maquina/noar': {
        const o = await autenticarMaquina(ctx.deps, ctx.nuvem, req.headers.get('X-Atlas-Nuvem'))
        if (!ctx.celular || !o.obra_celular) return json({ erro: 'invalido', mensagem: 'Pedido inválido.' }, 400)
        return json(await guardarNoArDaNuvem(ctx.deps, ctx.celular, o.licenca_id, o.obra_celular, (b as Record<string, unknown>).noar))
      }
      case '/nuvem/maquina/avisar': {
        const o = await autenticarMaquina(ctx.deps, ctx.nuvem, req.headers.get('X-Atlas-Nuvem'))
        return json(await enviarAviso(ctx.deps, ctx.push, ctx.enviarPush, o.licenca_id, (b as Record<string, unknown>).titulo, (b as Record<string, unknown>).texto))
      }
      case '/nuvem/maquina/obra-registrar': {
        const o = await autenticarMaquina(ctx.deps, ctx.nuvem, req.headers.get('X-Atlas-Nuvem'))
        if (!o.obra_celular || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(o.obra_celular)) return json({ erro: 'invalido', mensagem: 'Pedido inválido.' }, 400)
        const nova = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('')
        return json({ chave: await ctx.deps.store.registrarObraPublicada(o.licenca_id, o.obra_celular, nova, ctx.deps.agora()) })
      }
      case '/nuvem/maquina/teste': {
        const o = await autenticarMaquina(ctx.deps, ctx.nuvem, req.headers.get('X-Atlas-Nuvem'))
        if (!ctx.celular || !o.obra_celular) return json({ erro: 'invalido', mensagem: 'Pedido inválido.' }, 400)
        return json(await guardarResumoTeste(ctx.deps, ctx.celular, o.licenca_id, o.obra_celular, (b as Record<string, unknown>).teste, 'nuvem'))
      }
      // Luiz, 11/12/2026 16h46: a etapa e a porcentagem da obra que a nuvem está construindo (o celular mostrava a do notebook desligado).
      case '/nuvem/maquina/status': {
        const o = await autenticarMaquina(ctx.deps, ctx.nuvem, req.headers.get('X-Atlas-Nuvem'))
        if (!o.obra_celular) return json({ ok: true, mudou: false })
        return json(await atualizarStatusDaNuvem(ctx.deps, o.licenca_id, o.obra_celular, b))
      }
      case '/nuvem/maquina/vez/pegar':
      case '/nuvem/maquina/vez/bater':
      case '/nuvem/maquina/vez/soltar': {
        const o = await autenticarMaquina(ctx.deps, ctx.nuvem, req.headers.get('X-Atlas-Nuvem'))
        if (!ctx.vez) throw vezIndisponivel()
        const agora = ctx.deps.agora()
        if (rota.endsWith('/pegar')) {
          const p = await pegarVez(ctx.vez, o.licenca_id, o.obra_id, 'nuvem', agora)
          return json(!p.pega && (await esperandoPublicar(ctx.celular, o.licenca_id, o.obra_celular, agora)) ? { ...p, esperando_publicar: true } : p)
        }
        if (rota.endsWith('/bater')) return json(await baterVez(ctx.vez, o.licenca_id, o.obra_id, 'nuvem', agora))
        return json(await soltarVez(ctx.vez, o.licenca_id, o.obra_id, 'nuvem'))
      }
      // M33: o notebook do dono busca os pedidos do celular e publica o resultado.
      case '/celular/sinal':
        return json(await sinalDoComputador(ctx.deps, ctx.celular, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, ocupado: (b as Record<string, unknown>).ocupado, vida: (b as Record<string, unknown>).vida }))
      case '/celular/resposta':
        return json(await responderPedido(ctx.deps, ctx.celular, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, pedido_id: b.pedido_id, estado: b.estado, mensagem: b.mensagem }))
      case '/celular/projeto': {
        const o = b as Record<string, unknown>
        return json(await publicarProjeto(ctx.deps, ctx.celular, ctx.prototipos, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obra_id: o.obra_id, projeto: o.projeto, documento: o.documento }))
      }
      case '/celular/obras-vivas':
        return json(await podarObrasDoCelular(ctx.deps, ctx.celular, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, vivas: (b as Record<string, unknown>).vivas }))
      case '/celular/prototipo': {
        const o = b as Record<string, unknown>
        return json(await publicarPrototipoDaObra(ctx.deps, ctx.celular, ctx.prototipos, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obra_id: o.obra_id, nome: o.nome, documento: o.documento }))
      }
      case '/celular/momento': {
        const o = b as Record<string, unknown>
        return json(await publicarMomento(ctx.deps, ctx.celular, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obra_id: o.obra_id, momento: o.momento }))
      }
      case '/celular/atividade': {
        const o = b as Record<string, unknown>
        return json(await publicarAtividade(ctx.deps, ctx.celular, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obra_id: o.obra_id, linhas: o.linhas }))
      }
      case '/celular/teste': {
        const o = b as Record<string, unknown>
        return json(await publicarTeste(ctx.deps, ctx.celular, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obra_id: o.obra_id, teste: o.teste }))
      }
      case '/celular/avisar':
        return json(await avisarCelular(ctx.deps, ctx.push, ctx.enviarPush, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, titulo: (b as Record<string, unknown>).titulo, texto: (b as Record<string, unknown>).texto }))
      case '/celular/referencia':
        return json(await baixarReferencia(ctx.deps, ctx.celular, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, id: b.id }), 200, { 'Cache-Control': 'no-store' })
      case '/prototipo/link': {
        const origem = (ctx.origemWeb ?? '').split(',').map((x) => x.trim()).find(Boolean)
        return json(await publicarPrototipo(ctx.deps, ctx.prototipos, origem, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, nome: s('nome'), documento: s('documento'), obra: s('obra') }), 200, { 'Cache-Control': 'no-store' })
      }
      case '/prototipo/ver':
        return json(await verPrototipo(ctx.deps, ctx.prototipos, s('token')), 200, { 'Cache-Control': 'no-store' })
      // 17/12/2026 (grupo A2): comentários da equipe pelo link (público, com limite) e a busca do computador (apaga ao entregar).
      case '/prototipo/comentar':
        return json(await comentarPrototipo(ctx.deps, ctx.prototipos, { token: s('token'), nome: s('nome'), tela: s('tela'), texto: s('texto') }), 200, { 'Cache-Control': 'no-store' })
      case '/prototipo/comentarios':
        return json(await buscarComentarios(ctx.deps, ctx.prototipos, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, obra: s('obra') }), 200, { 'Cache-Control': 'no-store' })
      case '/atualizacao':
        return json(await verAtualizacao(ctx.deps, ctx.atualizacao, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, versao: s('versao'), sistema: s('sistema') === 'mac' ? 'mac' : 'windows' }), 200, { 'Cache-Control': 'no-store' })
      // M65: o Atlas não constrói outro Atlas (pedido bloqueado, pedido de análise, situação da obra).
      case '/politica/registrar':
        return json(await registrarPolitica(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obra_id: (b as Record<string, unknown>).obra_id, onde: (b as Record<string, unknown>).onde, texto: (b as Record<string, unknown>).texto }))
      case '/politica/analise':
        return json(await pedirAnalise(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obra_id: (b as Record<string, unknown>).obra_id, texto: (b as Record<string, unknown>).texto }))
      case '/politica/situacao':
        return json(await situacaoPolitica(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obra_id: (b as Record<string, unknown>).obra_id }))
      // M59: os 12 testadores do Google (convite do cliente; página pública do testador; contagem).
      case '/lojas/convite': {
        const o = b as Record<string, unknown>
        const r = await criarConviteTeste(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obra_id: o.obra_id, app_nome: o.app_nome, grupo_url: o.grupo_url, optin_url: o.optin_url })
        const origem = (ctx.origemWeb ?? '').split(',').map((x) => x.trim()).find((x) => /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(x))
        return json({ ...r, link: origem ? `${origem}/teste/${r.codigo}` : null })
      }
      case '/lojas/convite/ver':
        return json(await verConviteTeste(ctx.deps, { codigo: s('codigo') }), 200, { 'Cache-Control': 'no-store' })
      case '/lojas/teste/entrar':
        return json(await entrarNoTeste(ctx.deps, { codigo: s('codigo'), nome: s('nome'), ip: ipDe(req) }))
      case '/lojas/testadores':
        return json(await situacaoTestadores(ctx.deps, { email: b.email, computador_hash: b.computador_hash, token_dispositivo: dispositivo, obra_id: (b as Record<string, unknown>).obra_id }), 200, { 'Cache-Control': 'no-store' })
      case '/entregar-kit': {
        const r = await entregarKit(ctx.deps, ctx.carregarKit, { email: s('email'), computador_hash: s('computador_hash'), token_dispositivo: dispositivo, obra_id: s('obra_id') })
        const { cabecalhos, ...corpo } = r
        return json(corpo, 200, cabecalhos)
      }
      default:
        return json({ erro: 'nao_encontrado' }, 404)
    }
  } catch (e) {
    if (e instanceof ErroRegra) return json({ erro: e.codigo, mensagem: e.message, ...e.extra() }, e.status)
    const id = crypto.randomUUID()
    // Nunca logar o objeto de erro bruto (pode, um dia, carregar algo sensível): só o rastro de Error ou uma string segura.
    console.error(id, e instanceof Error ? (e.stack ?? `${e.name}: ${e.message}`) : String(e))
    return json({ erro: 'interno', mensagem: `O servidor do Atlas teve um problema (não foi nada que você fez). Tente de novo em alguns minutos; se continuar, use a Ajuda do Atlas e informe o código ${id.slice(0, 8)}.`, id }, 500)
  }
}
