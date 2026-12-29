/* eslint-disable */
// @ts-nocheck
// ADAPTADOR REAL (Deno / Supabase Edge Function): Store no Postgres, carregador do kit no Storage e envio de e-mail.
// Só a edge function (api/index.ts) importa este arquivo. Fica fora do tsc/vitest do CI (como api/index.ts):
// o que é testado em CI é a porta (tipos.ts) com o StoreMemoria; aqui só há tradução porta -> banco.
// A verificação de RUNTIME exige um projeto Supabase real e credenciais (ver app/PENDENTE-ENTREGAR.md, "Adaptador real").
//
// ── Variáveis de ambiente (só os NOMES; valores ficam nos segredos do Supabase, NUNCA em arquivo) ──
//   SUPABASE_URL                 já injetada pelo Supabase na edge function.
//   SUPABASE_SERVICE_ROLE_KEY    chave service_role (já injetada pelo Supabase; fica só no servidor).
//   ATLAS_KIT_BUCKET             nome do bucket PRIVADO do kit (padrão: 'kit').
//   RESEND_API_KEY               chave do provedor de e-mail (do usuário). Sem ela o envio FALHA com erro claro; nada finge envio.
//   ATLAS_EMAIL_FROM             remetente verificado no provedor. Ex.: 'Atlas <ola@seu-dominio.com.br>'.
//   ATLAS_INSTALAR_URL           endereço da página de instalação (padrão: https://atlas-ia.app.br/instalar); o link leva ?t=<token>.
//
// ── Provedor de e-mail configurável ──
// O envio passa por uma porta simples: EnviadorEmail = (mensagem) => Promise<void>. O padrão é a API HTTP do Resend.
// Para trocar de provedor, chame definirEnviadorEmail(outro) antes de atender requisições. A conta e a chave são do usuário.
//
// ── Mapeamento método do Store -> banco (para conferir sem banco ao vivo) ──
//   clientePorEmail            SELECT clientes (id,email_compra,nome_tratamento,empresa,ramo,cadastro_em,auth_user_id) WHERE email_compra
//   clientePorId/PorAuthUser   idem, WHERE id / auth_user_id
//   vincularAuthUser           UPDATE clientes SET auth_user_id WHERE id AND auth_user_id IS NULL (1 instrução = atômico; 0 linhas = false)
//   salvarCadastro             UPDATE clientes SET nome_tratamento,empresa,ramo,cidade,uf,cadastro_em WHERE id AND cadastro_em IS NULL
//   reabrirCadastro            UPDATE clientes SET cadastro_em=NULL WHERE id
//   licencaDoCliente/PorId     SELECT licencas (11 colunas seguras, sem plano_valor/criada_em)
//   salvarLicenca              UPDATE licencas SET <campos> WHERE id
//   atualizarLicencaSe         UPDATE licencas SET <set> WHERE id AND <cond> RETURNING id (0 linhas = false)
//   licencaPorGateway          SELECT licencas WHERE conta_gateway_id AND (gateway_assinatura_ref | gateway_cliente_ref)
//   licencasAtrasadas / licencasEncerramentoVencido   SELECT licencas WHERE status='atrasada' / status<>'cancelada' AND mensalidade_encerra_em<=agora
//   criarCompra                RPC criar_compra (0010)
//   definirIdiomaLicenca       UPDATE licencas SET idioma WHERE id (0034)
//   criarCortesia              RPC criar_cortesia (0013)
//   configDegustacao           SELECT config_degustacao (ativa,dias) WHERE id=1 (0016)
//   definirConfigDegustacao    UPDATE config_degustacao SET ativa,dias,atualizada_em,atualizada_por WHERE id=1
//   dominioBloqueado           SELECT dominios_bloqueados WHERE dominio
//   pedirDegustacao / criarDegustacao / limparIpsDegustacao   RPC pedir_degustacao / criar_degustacao (0016/0017) / limpar_ips_degustacao (0017)
//   inserirLink / linkPorHash  INSERT / SELECT links_instalacao (id,cliente_id,token_hash,expira_em,usado_em) WHERE token_hash
//   consumirLink               RPC consumir_link (0002)
//   invalidarLinks             UPDATE links_instalacao SET usado_em WHERE cliente_id AND usado_em IS NULL
//   trocarLinks                RPC trocar_links (0010)
//   inserirCodigo              RPC inserir_codigo (0002)
//   codigoAberto               SELECT codigos WHERE cliente_id AND finalidade AND usado_em IS NULL ORDER BY criado_em DESC LIMIT 1
//   incrementarTentativa       RPC incrementar_tentativa (0002)  [0 linhas = null]
//   consumirCodigo             RPC consumir_codigo (0002)
//   tentarEvento / limparEventos   RPC tentar_evento / limpar_eventos (0002)
//   ativacaoAtiva              SELECT ativacoes (inclui token_hash: o servidor confere o device token) WHERE licenca_id AND ativo
//   computadorJaTestou         RPC computador_ja_testou: ledger degustacoes_dispositivos (HMAC), licenca_id <> atual  (0019)
//   registrarDispositivoTeste  RPC registrar_dispositivo_teste (0019)
//   inserirAtivacao            INSERT ativacoes (índice único parcial garante 1 ativo por licença; violação = erro)
//   rotacionarToken            UPDATE ativacoes SET token_hash WHERE id
//   trocarAtivacao             RPC trocar_computador (0002)
//   liberarAtivacao            RPC liberar_computador (0008)
//   trocasDa                   SELECT trocas_computador (licenca_id,de_hash,para_hash,feita_em,por_admin) WHERE licenca_id
//   inserirEntrega             INSERT entregas_kit
//   inserirOcorrencia          INSERT ocorrencias_admin (cliente_id,tipo,descricao,autor,resolvida,criada_em)
//   substituirStatusObras / statusObrasDaLicenca   RPC substituir_status_obras (0022; 2 casas no 0035) / SELECT status_obras WHERE licenca_id
//   salvarPersonalizacao / personalizacaoDaLicenca   UPSERT / SELECT personalizacao_app (0024) por licenca_id
//   contaGateway               SELECT contas_gateway (id,conta_stripe_id,segredo_ref,modo,base_retorno,gateway) WHERE id  [só a referência do segredo]
//   registrarEventoGateway     INSERT eventos_gateway; violação de PK (23505) = já visto = false
//   liberarEventoGateway       DELETE eventos_gateway WHERE (conta_gateway_id, evento_id)
//   gravarPagamento            RPC gravar_pagamento (0010)
//   pagamentoPorRef/PorPi/Da   SELECT pagamentos (licenca_id,conta_gateway_id,tipo,valor,status,gateway_ref,gateway_pi,pago_em,segmento)
//   atualizarStatusPagamento   UPDATE pagamentos SET status WHERE conta_gateway_id AND gateway_ref
//   registrarConsentimento     INSERT consentimentos (email,versao_termos,origem,aceito_em)  (0011)
//   excluirConta               RPC excluir_conta (0012): anonimiza o cliente, apaga o pessoal, mantém pagamentos
//   registrarSessao            INSERT sessoes_checkout ... ON CONFLICT (sessao_id) DO NOTHING
//   marcarSessaoPaga           UPDATE sessoes_checkout SET paga,paga_em WHERE sessao_id; se 0 linhas, INSERT (2 passos, com retry no 23505)
//   sessaoPorId                SELECT sessoes_checkout (conta_gateway_id,sessao_id,email,paga) WHERE sessao_id
//   listarClientes/Licencas    SELECT paginado (mesmas colunas seguras acima)
//   listarPagamentos           SELECT paginado só (licenca_id,tipo,valor,status,pago_em,segmento); gateway_ref/pi/conta saem vazios (painel nunca vê)
//   listarAtivacoes            SELECT paginado SEM token_hash (sai null)
//   listarTrocas               SELECT paginado trocas_computador
//   ocorrenciasAbertas         SELECT ocorrencias_admin WHERE NOT resolvida ORDER BY criada_em DESC LIMIT n
//   resolverOcorrencia         UPDATE ocorrencias_admin SET resolvida,resolvida_por,resolvida_em WHERE id AND NOT resolvida RETURNING id
//   entregasRecentes/DaLicenca/PorMarca   SELECT entregas_kit (licenca_id,obra_id,marca_dagua,baixado_em) ORDER BY baixado_em DESC
//   listarRepresentantes / criarRepresentante / atualizarRepresentante   SELECT / INSERT / UPDATE representantes (0052)
//   ligarRepresentante         UPDATE clientes SET representante_id,representante_codigo,representante_origem,representante_ligado_em WHERE id (0052)
//   salvarConviteTeste / conviteTeste* / registrarTestador / testadoresDoConvite   lojas_convites e lojas_testadores (0032)
//   registrarConsumos / consumosRecentes / apagarConsumosAntes   UPSERT (ignora repetida) / SELECT / DELETE consumo_obras (0046)
//   registrarTravas / travasRecentes / apagarTravasAntes   UPSERT (ignora repetida) / SELECT / DELETE travas_obras (0045)
//   registrarEventoPolitica / eventosPolitica* / situacoesPolitica* / definirSituacaoPolitica   politica_eventos e politica_obras (0031)
//   registrarEventoRadar / eventosRadar / limparEventosRadar   INSERT / SELECT / DELETE radar_eventos (0028; nunca IP: só UF e dispositivo curto)
//   barradasDeTeste            SELECT degustacoes_dispositivos (dispositivo_hmac,licenca_id,barradas,ultima_barrada_em) WHERE barradas>=n; só 8 chars do HMAC saem
//   baixasRadar / baixarSinalRadar   SELECT / UPSERT radar_baixas (0028)
//
// ── Carregador do kit ──
// Bucket PRIVADO (ATLAS_KIT_BUCKET, padrão 'kit'). Layout: 'base/...' (comum a todas as obras) e '<obra_id>/...' (da obra);
// o da obra vence o de mesmo caminho. Lido em memória e devolvido ao /entregar-kit, que aplica marca d'água/aviso. Nada vai a disco.
//
// Invariantes: nenhum segredo em arquivo; pagamento é da conta do cliente (chaves STRIPE_<ref>_* resolvidas no index.ts);
// marca d'água e aviso de licença são do /entregar-kit (kit.ts), não daqui.

import type { AppGithub, CanalNuvem } from './nuvem.ts'
import type { CanalVez, Vez } from './vez.ts'
import { type CanalCelular, CONTATO_MS, type Pedido } from './celular.ts'
import type { CanalPush, EnvioPush } from './push.ts'
import type { AppProntoDaLicenca } from './tipos.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { urlPublica } from './url-publica.ts'
import { montarBoasVindas, montarCancelamento, montarConfirmacaoDegustacao, montarCortesia, remetentePessoal } from './emails.ts'
import { montarAvisoAtraso, montarCodigoAtivacao, montarPagamentoConfirmado } from './emails-avisos.ts'
import { ARQUIVO_ATUALIZACAO_MAC, ARQUIVO_MANIFESTO, ARQUIVO_MANIFESTO_MAC, criarFonteAtualizacaoStorage, criarLinkInstaladorStorage, lerConfigInstalador } from './instalador-storage.ts'
import { KIT_EMBUTIDO } from './kit-embutido.ts'
import { juntarKit } from './kit.ts'

function env(nome: string): string {
  const v = Deno.env.get(nome)
  if (!v) throw new Error(`configuração ausente: defina ${nome} nos segredos do servidor.`)
  return v
}

let _cli: any = null
function db() {
  if (!_cli) _cli = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } })
  return _cli
}

// ── utilitários ──
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)
const dt = (v: any) => (v ? new Date(v) : null)
/** Falha fechado: qualquer erro do banco vira exceção (nada de "deu certo" por engano). */
function ok<T>(r: { data: T; error: any }, o = 'consulta'): T {
  if (r.error) throw new Error(`banco (${o}): ${r.error.code ?? ''} ${r.error.message}`)
  return r.data
}
async function rpc(nome: string, args: Record<string, unknown>) {
  return ok(await db().rpc(nome, args), nome)
}
/** Lê em páginas de 1000 (limite padrão da API) até `limite` linhas. `mk` devolve uma consulta nova com ordem estável. */
async function ler(mk: () => any, limite = Infinity): Promise<any[]> {
  const saida: any[] = []
  for (let de = 0; saida.length < limite; de += 1000) {
    const n = Math.min(1000, limite - saida.length)
    const lote = ok(await mk().range(de, de + n - 1), 'listar')
    saida.push(...lote)
    if (lote.length < n) break
  }
  return saida
}

// Colunas lidas (só o que o servidor precisa).
const C_CLIENTE = 'id,email_compra,nome_tratamento,empresa,ramo,cadastro_em,auth_user_id,excluido_em,cidade,uf,pais,representante_id,representante_codigo,representante_origem,representante_ligado_em'
const C_LICENCA = 'id,cliente_id,status,pausa_prevista_em,troca_liberada_em,comprada_em,avisos_atraso,conta_gateway_id,gateway_cliente_ref,gateway_assinatura_ref,mensalidade_encerra_em,tipo,origem,validade_em,cancelada_em,bloqueada_em,bloqueio_motivo'
const C_ATIVACAO = 'id,licenca_id,computador_hash,token_hash,ativo,ativado_em,desativado_em'
const C_ATIVACAO_ADMIN = 'id,licenca_id,computador_hash,ativo,ativado_em,desativado_em'
const C_PAGAMENTO = 'licenca_id,conta_gateway_id,tipo,valor,status,gateway_ref,gateway_pi,pago_em,segmento,taxa_gateway'
const C_ENTREGA = 'licenca_id,obra_id,marca_dagua,baixado_em'
const C_OCORRENCIA = 'id,cliente_id,tipo,descricao,autor,resolvida,criada_em,resolvida_por,resolvida_em,chave'

const cliente = (r: any) => r && { id: r.id, email_compra: r.email_compra, nome_tratamento: r.nome_tratamento, empresa: r.empresa, ramo: r.ramo, cadastro_em: dt(r.cadastro_em), auth_user_id: r.auth_user_id, excluido_em: dt(r.excluido_em), cidade: r.cidade ?? null, uf: r.uf ?? null, pais: r.pais ?? null, representante_id: r.representante_id ?? null, representante_codigo: r.representante_codigo ?? null, representante_origem: r.representante_origem ?? null, representante_ligado_em: dt(r.representante_ligado_em) }
const licenca = (r: any) => r && {
  id: r.id, cliente_id: r.cliente_id, status: r.status, pausa_prevista_em: dt(r.pausa_prevista_em), troca_liberada_em: dt(r.troca_liberada_em),
  comprada_em: dt(r.comprada_em), avisos_atraso: r.avisos_atraso ?? 0, conta_gateway_id: r.conta_gateway_id ?? null,
  gateway_cliente_ref: r.gateway_cliente_ref ?? null, gateway_assinatura_ref: r.gateway_assinatura_ref ?? null, mensalidade_encerra_em: dt(r.mensalidade_encerra_em),
  tipo: r.tipo === 'cortesia' ? 'cortesia' : 'paga', origem: r.origem === 'degustacao' ? 'degustacao' : null, validade_em: dt(r.validade_em), cancelada_em: dt(r.cancelada_em),
  bloqueada_em: dt(r.bloqueada_em), bloqueio_motivo: r.bloqueio_motivo ?? null,
  ...(r.idioma === 'en' ? { idioma: 'en' as const } : {}),
}
const ativacao = (r: any) => r && { id: r.id, licenca_id: r.licenca_id, computador_hash: r.computador_hash, token_hash: r.token_hash ?? null, ativo: r.ativo, ativado_em: new Date(r.ativado_em), desativado_em: dt(r.desativado_em) }
const pagamento = (r: any) => r && { licenca_id: r.licenca_id, conta_gateway_id: r.conta_gateway_id ?? '', tipo: r.tipo, valor: Number(r.valor), status: r.status, gateway_ref: r.gateway_ref ?? '', gateway_pi: r.gateway_pi ?? null, pago_em: dt(r.pago_em), segmento: r.segmento ?? null, taxa_gateway: r.taxa_gateway === null || r.taxa_gateway === undefined ? null : Number(r.taxa_gateway) }
const entrega = (r: any) => ({ licenca_id: r.licenca_id, obra_id: r.obra_id, marca_dagua: r.marca_dagua, baixado_em: new Date(r.baixado_em) })
const codigo = (r: any) => r && { id: r.id, cliente_id: r.cliente_id, finalidade: r.finalidade, codigo_hash: r.codigo_hash, tentativas: r.tentativas, expira_em: new Date(r.expira_em), usado_em: dt(r.usado_em) }
const link = (r: any) => r && { id: r.id, cliente_id: r.cliente_id, token_hash: r.token_hash, expira_em: new Date(r.expira_em), usado_em: dt(r.usado_em) }
const troca = (r: any) => ({ licenca_id: r.licenca_id, de_hash: r.de_hash, para_hash: r.para_hash ?? null, feita_em: new Date(r.feita_em), por_admin: r.por_admin })
const conviteTeste = (r: any) => ({ codigo: r.codigo, licenca_id: r.licenca_id, obra_id: r.obra_id, app_nome: r.app_nome, grupo_url: r.grupo_url, optin_url: r.optin_url, criado_em: new Date(r.criado_em) })
const C_REP = 'id,nome,cidade,uf,email,telefone,codigo,situacao,criado_em,suspenso_em,desligado_em,percentual_saida,convite_pendente,convite_hash,convite_expira_em,contrato_versao,contrato_aceito_em,horarios,disponivel_ate,ultima_conversa_em,sala_video,metas,modelos,idioma,fuso'
const representante = (r: any) => ({ id: r.id, nome: r.nome, cidade: r.cidade ?? null, uf: r.uf ?? null, email: r.email, telefone: r.telefone ?? null, codigo: r.codigo, situacao: r.situacao, criado_em: new Date(r.criado_em), suspenso_em: dt(r.suspenso_em), desligado_em: dt(r.desligado_em), percentual_saida: r.percentual_saida === null || r.percentual_saida === undefined ? null : Number(r.percentual_saida), convite_pendente: r.convite_pendente === true, convite_hash: r.convite_hash ?? null, convite_expira_em: dt(r.convite_expira_em), contrato_versao: r.contrato_versao ?? null, contrato_aceito_em: dt(r.contrato_aceito_em), horarios: r.horarios ?? null, metas: r.metas ?? null, modelos: r.modelos ?? null, disponivel_ate: dt(r.disponivel_ate), ultima_conversa_em: dt(r.ultima_conversa_em), sala_video: r.sala_video ?? null, idioma: r.idioma === 'en' ? 'en' : 'pt', fuso: r.fuso ?? null })
const C_CONTATO_REP = 'id,representante_id,nome,email,telefone,empresa,cargo,cidade,uf,situacao,origem,criado_em'
const contatoRep = (r: any) => ({ id: r.id, representante_id: r.representante_id, nome: r.nome, email: r.email ?? null, telefone: r.telefone ?? null, empresa: r.empresa ?? null, cargo: r.cargo ?? null, cidade: r.cidade ?? null, uf: r.uf ?? null, situacao: r.situacao, origem: r.origem, criado_em: new Date(r.criado_em) })
const semTeste = (q: any, o: { comTeste?: boolean }) => (o.comTeste ? q : q.eq('teste', false))
const C_TRAVA_REP = 'id,representante_id,inicio,fim,criado_em,motivo'
const travaRep = (r: any) => ({ id: r.id, representante_id: r.representante_id, inicio: new Date(r.inicio), fim: new Date(r.fim), criado_em: new Date(r.criado_em), motivo: r.motivo ?? null })
const C_CONVERSA = 'id,representante_id,inicio,fim,nome,email,whatsapp,cidade,uf,resumo,situacao,contato_id,negocio_id,criado_em,token_hash,lembrete_1d_em,lembrete_1h_em,idioma,fuso'
const conversa = (r: any) => ({ id: r.id, representante_id: r.representante_id ?? null, inicio: new Date(r.inicio), fim: new Date(r.fim), nome: r.nome, email: r.email, whatsapp: r.whatsapp, cidade: r.cidade ?? null, uf: r.uf ?? null, resumo: r.resumo ?? null, situacao: r.situacao, contato_id: r.contato_id ?? null, negocio_id: r.negocio_id ?? null, criado_em: new Date(r.criado_em), token_hash: r.token_hash ?? null, lembrete_1d_em: dt(r.lembrete_1d_em), lembrete_1h_em: dt(r.lembrete_1h_em), idioma: r.idioma === 'en' ? 'en' : 'pt', fuso: r.fuso ?? null })
const C_NEGOCIO_REP = 'id,representante_id,contato_id,titulo,valor,etapa,prazo,posicao,criado_em,etapas_em'
const negocioRep = (r: any) => ({ id: r.id, representante_id: r.representante_id, contato_id: r.contato_id ?? null, titulo: r.titulo, valor: Number(r.valor), etapa: r.etapa, prazo: r.prazo ?? null, posicao: Number(r.posicao), criado_em: new Date(r.criado_em), etapas_em: r.etapas_em && typeof r.etapas_em === 'object' ? r.etapas_em : {} })
const C_ATIVIDADE_REP = 'id,representante_id,contato_id,tipo,descricao,ocorreu_em,arquivada_em'
const atividadeRep = (r: any) => ({ id: r.id, representante_id: r.representante_id, contato_id: r.contato_id, tipo: r.tipo, descricao: r.descricao, ocorreu_em: new Date(r.ocorreu_em), arquivada_em: dt(r.arquivada_em) })
const C_CONVITE = 'codigo,licenca_id,obra_id,app_nome,grupo_url,optin_url,criado_em'
const eventoPolitica = (r: any) => ({ licenca_id: r.licenca_id, obra_id: r.obra_id, onde: r.onde, texto: r.texto, criado_em: new Date(r.criado_em) })
const situacaoPolitica = (r: any) => ({ licenca_id: r.licenca_id, obra_id: r.obra_id, situacao: r.situacao, desde: new Date(r.desde), decidido_por: r.decidido_por ?? null })
const ocorrencia = (r: any) => ({ id: r.id, cliente_id: r.cliente_id, tipo: r.tipo, descricao: r.descricao, autor: r.autor ?? null, resolvida: r.resolvida, criada_em: new Date(r.criada_em), resolvida_por: r.resolvida_por ?? null, resolvida_em: dt(r.resolvida_em), chave: r.chave ?? null })

/** Converte o `set` de licença (Date -> ISO). Campos undefined ficam de fora; id/cliente_id nunca são alterados. */
function linhaLicenca(set: Record<string, any>) {
  const out: Record<string, any> = {}
  for (const [k, v] of Object.entries(set)) {
    if (v === undefined || k === 'id' || k === 'cliente_id') continue
    out[k] = v instanceof Date ? v.toISOString() : v
  }
  return out
}

const um = async (q: any, map: (r: any) => any) => map(ok(await q.limit(1).maybeSingle(), 'um')) ?? null

export function criarStoreSupabase() {
  const t = (n: string) => db().from(n)
  return {
    // ── clientes ──
    clientePorEmail: (email: string) => um(t('clientes').select(C_CLIENTE).eq('email_compra', email), cliente),
    clientePorId: (id: string) => um(t('clientes').select(C_CLIENTE).eq('id', id), cliente),
    clientePorAuthUser: (id: string) => um(t('clientes').select(C_CLIENTE).eq('auth_user_id', id), cliente),
    async vincularAuthUser(clienteId: string, authUserId: string) {
      const r = ok(await t('clientes').update({ auth_user_id: authUserId }).eq('id', clienteId).is('auth_user_id', null).select('id'), 'vincularAuthUser')
      return r.length === 1
    },
    async salvarCidade(clienteId: string, cidade: string, uf: string | null, pais: string) {
      // Só quem ainda não tem: sem cidade, ou (Brasil) sem estado. A regra fina já foi conferida antes; aqui evita a corrida.
      const r = ok(await t('clientes').update({ cidade, uf, pais }).eq('id', clienteId).or('cidade.is.null,and(uf.is.null,pais.is.null),and(uf.is.null,pais.eq.BR)').select('id'), 'salvarCidade')
      return (r ?? []).length > 0
    },
    async salvarCadastro(clienteId: string, c: { nome: string; empresa: string; ramo: string; cidade?: string | null; uf?: string | null }, quando: Date) {
      const r = ok(await t('clientes').update({ nome_tratamento: c.nome, empresa: c.empresa, ramo: c.ramo, cidade: c.cidade ?? null, uf: c.uf ?? null, pais: c.uf ? 'BR' : null, cadastro_em: iso(quando) }).eq('id', clienteId).is('cadastro_em', null).select('id'), 'salvarCadastro')
      return r.length === 1
    },
    async reabrirCadastro(clienteId: string) { ok(await t('clientes').update({ cadastro_em: null }).eq('id', clienteId), 'reabrirCadastro') },

    // ── licenças ──
    licencaDoCliente: (id: string) => um(t('licencas').select(C_LICENCA).eq('cliente_id', id).order('criada_em', { ascending: true }), licenca),
    licencaPorId: (id: string) => um(t('licencas').select(C_LICENCA).eq('id', id), licenca),
    // Canal de teste (0049). Consulta própria: se a coluna ainda não existir, só esta leitura falha (vira false), nunca a licença.
    async canalTeste(licencaId: string) {
      const r = await t('licencas').select('canal_teste').eq('id', licencaId).maybeSingle()
      return !r.error && (r.data as { canal_teste?: boolean } | null)?.canal_teste === true
    },
    async definirCanalTeste(licencaId: string, ligado: boolean) {
      ok(await t('licencas').update({ canal_teste: ligado }).eq('id', licencaId).select('id'), 'definirCanalTeste')
    },
    async licencasNoCanalTeste() {
      return ok(await t('licencas').select('id').eq('canal_teste', true), 'licencasNoCanalTeste').map((x: { id: string }) => x.id)
    },
    async salvarLicenca(l: any) {
      const r = ok(await t('licencas').update(linhaLicenca(l)).eq('id', l.id).select('id'), 'salvarLicenca')
      if (r.length !== 1) throw new Error('banco (salvarLicenca): licença não encontrada')
    },
    async atualizarLicencaSe(id: string, set: Record<string, any>, c: Record<string, any>) {
      const linha = linhaLicenca(set)
      if (Object.keys(linha).length === 0) return false
      let q = t('licencas').update(linha).eq('id', id)
      if (c.status) q = q.eq('status', c.status)
      if (c.status_diferente) q = q.neq('status', c.status_diferente)
      if (c.avisos_atraso !== undefined) q = q.eq('avisos_atraso', c.avisos_atraso)
      if (c.pausa_prevista_ate) q = q.lte('pausa_prevista_em', c.pausa_prevista_ate.toISOString()) // NULL <= x é falso, como no StoreMemoria
      if (c.encerra_ate) q = q.lte('mensalidade_encerra_em', c.encerra_ate.toISOString())
      return ok(await q.select('id'), 'atualizarLicencaSe').length === 1
    },
    async licencaPorGateway(conta: string, ref: { cliente?: string | null; assinatura?: string | null }) {
      if (ref.assinatura) {
        const l = await um(t('licencas').select(C_LICENCA).eq('conta_gateway_id', conta).eq('gateway_assinatura_ref', ref.assinatura), licenca)
        if (l) return l
      }
      if (ref.cliente) return um(t('licencas').select(C_LICENCA).eq('conta_gateway_id', conta).eq('gateway_cliente_ref', ref.cliente), licenca)
      return null
    },
    async licencasAtrasadas() { return (await ler(() => t('licencas').select(C_LICENCA).eq('status', 'atrasada').eq('teste', false).order('id'))).map(licenca) },
    async licencasEncerramentoVencido(agora: Date) {
      return (await ler(() => t('licencas').select(C_LICENCA).neq('status', 'cancelada').eq('teste', false).not('mensalidade_encerra_em', 'is', null).lte('mensalidade_encerra_em', agora.toISOString()).order('id'))).map(licenca)
    },
    async criarCortesia(c: any) {
      const r = await rpc('criar_cortesia', { p_email: c.email, p_nome: c.nome, p_validade: iso(c.validade_em), p_agora: iso(c.agora) })
      return { resultado: r.resultado, licenca: licenca(r.licenca) }
    },
    // Degustação (0016)
    async configDegustacao() {
      const r = ok(await t('config_degustacao').select('ativa,dias').eq('id', 1).maybeSingle(), 'configDegustacao')
      return r ? { ativa: !!r.ativa, dias: r.dias } : { ativa: false, dias: 5 }
    },
    async definirConfigDegustacao(c: any) {
      const linha: Record<string, any> = { ativa: c.ativa, atualizada_em: iso(c.agora), atualizada_por: c.por }
      if (c.dias !== undefined) linha.dias = c.dias
      const r = ok(await t('config_degustacao').update(linha).eq('id', 1).select('ativa,dias'), 'definirConfigDegustacao')
      return { ativa: !!r[0].ativa, dias: r[0].dias }
    },
    async dominioBloqueado(d: string) { return !!ok(await t('dominios_bloqueados').select('dominio').eq('dominio', d).limit(1).maybeSingle(), 'dominioBloqueado') },
    async pedirDegustacao(p: any) {
      return await rpc('pedir_degustacao', { p_email: p.email, p_hash: p.email_hash, p_token_hash: p.token_hash, p_ip: p.ip, p_expira: iso(p.expira_em), p_agora: iso(p.agora) })
    },
    async listarDominiosBloqueados() {
      return (await ler(() => t('dominios_bloqueados').select('dominio,motivo,criado_em').order('dominio'), 5000)).map((r: any) => ({ dominio: r.dominio, motivo: r.motivo, criado_em: new Date(r.criado_em) }))
    },
    async adicionarDominioBloqueado(dominio: string, motivo: string, agora: Date) {
      const r = ok(await t('dominios_bloqueados').upsert({ dominio, motivo, criado_em: iso(agora) }, { onConflict: 'dominio', ignoreDuplicates: true }).select('dominio'), 'adicionarDominioBloqueado')
      return r.length === 1
    },
    async removerDominioBloqueado(dominio: string) { return ok(await t('dominios_bloqueados').delete().eq('dominio', dominio).select('dominio'), 'removerDominioBloqueado').length === 1 },
    async auditarDegustacao(agora: Date, desde: Date) { return Number(await rpc('auditar_degustacao', { p_agora: iso(agora), p_desde: iso(desde) })) || 0 },
    async registrarBarradaDispositivo(hmac: string, quando: Date) { await rpc('registrar_barrada_dispositivo', { p_hmac: hmac, p_quando: iso(quando) }) },
    async limparIpsDegustacao(agora: Date, dias: number) { return await rpc('limpar_ips_degustacao', { p_agora: iso(agora), p_dias: dias }) },
    async criarDegustacao(p: any) {
      const r = await rpc('criar_degustacao', { p_token_hash: p.token_hash, p_dias: p.dias, p_agora: iso(p.agora) })
      return { resultado: r.resultado, email: r.email, licenca: r.licenca ? licenca(r.licenca) : undefined }
    },
    async criarCompra(c: any) {
      const r = await rpc('criar_compra', { p_email: c.email, p_nome: c.nome, p_valor: c.valor, p_conta: c.conta_gateway_id, p_cliente_ref: c.gateway_cliente_ref, p_agora: iso(c.agora) })
      return { licenca: licenca(r.licenca), nova: !!r.nova }
    },

    async definirPlanoLicenca(id: string, plano: 'start' | 'team' | 'master', ciclo: 'mensal' | 'anual') { ok(await t('licencas').update({ plano, ciclo }).eq('id', id), 'definirPlanoLicenca') },
    // M81 (0044): troca de plano agendada (jsonb). Lida à parte, como o plano.
    async trocaPlanoPendente(id: string) {
      const r = await t('licencas').select('troca_plano').eq('id', id).maybeSingle()
      const v = !r.error ? r.data?.troca_plano : null
      if (!v || (v.plano !== 'start' && v.plano !== 'team' && v.plano !== 'master') || !v.em) return null
      return { plano: v.plano, ciclo: v.ciclo === 'anual' ? 'anual' as const : 'mensal' as const, em: new Date(v.em), desligar: Array.isArray(v.desligar) ? v.desligar.filter((x: unknown) => typeof x === 'string') : [], agenda_ref: String(v.agenda_ref ?? '') }
    },
    async definirTrocaPlanoPendente(id: string, v: any) {
      ok(await t('licencas').update({ troca_plano: v ? { plano: v.plano, ciclo: v.ciclo, em: iso(v.em), desligar: v.desligar, agenda_ref: v.agenda_ref } : null }).eq('id', id), 'definirTrocaPlanoPendente')
    },
    // Lido à parte (fora do C_LICENCA), como o idioma: antes da 0040 = start mensal.
    async planoDaLicenca(id: string) {
      const r = await t('licencas').select('plano,ciclo').eq('id', id).maybeSingle()
      const plano = !r.error && (r.data?.plano === 'team' || r.data?.plano === 'master') ? r.data.plano as 'team' | 'master' : 'start' as const
      return { plano, ciclo: !r.error && r.data?.ciclo === 'anual' ? 'anual' as const : 'mensal' as const }
    },
    // Regra B (0043): obras publicadas. Upsert sem sobrescrever a chave que já existe para (licença, obra).
    async registrarObraPublicada(lid: string, obra: string, chave: string, agora: Date) {
      ok(await t('obras_publicadas').upsert({ chave, licenca_id: lid, obra_id: obra, criado_em: iso(agora) }, { onConflict: 'licenca_id,obra_id', ignoreDuplicates: true }), 'registrarObraPublicada')
      const r = ok(await t('obras_publicadas').select('chave').eq('licenca_id', lid).eq('obra_id', obra).maybeSingle(), 'registrarObraPublicada.ler') as { chave: string } | null
      if (!r) throw new Error('registrarObraPublicada: sem linha')
      return r.chave
    },
    // Sem a tabela (antes da 0043) = chave desconhecida (a obra segue ativa).
    async licencaDaObraPublicada(chave: string) {
      const r = await t('obras_publicadas').select('licenca_id').eq('chave', chave).maybeSingle()
      return r.error || !r.data ? null : String(r.data.licenca_id)
    },
    // M82 (0042): apps prontos da licença. Sem a tabela (antes da 0042) = nenhum.
    async appsProntosDaLicenca(lid: string) {
      const r = await t('apps_prontos').select('segmento,origem').eq('licenca_id', lid)
      return r.error ? [] : ((r.data ?? []) as Array<{ segmento: AppProntoDaLicenca['segmento']; origem: AppProntoDaLicenca['origem'] }>).map((x) => ({ segmento: x.segmento, origem: x.origem }))
    },
    async registrarAppPronto(a: AppProntoDaLicenca & { licenca_id: string; sessao_ref: string | null }, agora: Date) {
      const r = await t('apps_prontos').upsert({ licenca_id: a.licenca_id, segmento: a.segmento, origem: a.origem, sessao_ref: a.sessao_ref, criado_em: iso(agora) }, { onConflict: 'licenca_id,segmento', ignoreDuplicates: true }).select('id')
      ok(r, 'registrarAppPronto')
      return ((r.data as unknown[] | null) ?? []).length > 0
    },
    async definirIdiomaLicenca(id: string, idioma: 'pt' | 'en') { ok(await t('licencas').update({ idioma }).eq('id', id), 'definirIdiomaLicenca') },
    // Lida à parte (fora do C_LICENCA) para as funções não quebrarem antes da migration 0034 ser aplicada: sem a coluna = 'pt'.
    async idiomaDaLicenca(id: string) {
      const r = await t('licencas').select('idioma').eq('id', id).maybeSingle()
      return r.error || r.data?.idioma !== 'en' ? 'pt' as const : 'en' as const
    },

    // ── links ──
    async inserirLink(l: any) { ok(await t('links_instalacao').insert({ cliente_id: l.cliente_id, token_hash: l.token_hash, expira_em: iso(l.expira_em) }), 'inserirLink') },
    linkPorHash: (h: string) => um(t('links_instalacao').select('id,cliente_id,token_hash,expira_em,usado_em').eq('token_hash', h), link),
    async consumirLink(id: string, quando: Date) { return (await rpc('consumir_link', { p_id: id, p_agora: iso(quando) })) === true },
    async invalidarLinks(clienteId: string, quando: Date) {
      ok(await t('links_instalacao').update({ usado_em: iso(quando) }).eq('cliente_id', clienteId).is('usado_em', null), 'invalidarLinks')
    },
    async trocarLinks(l: any, quando: Date) { await rpc('trocar_links', { p_cliente: l.cliente_id, p_hash: l.token_hash, p_expira: iso(l.expira_em), p_agora: iso(quando) }) },

    // ── códigos e limites ──
    async inserirCodigo(c: any, agora: Date) {
      await rpc('inserir_codigo', { p_cliente: c.cliente_id, p_finalidade: c.finalidade, p_hash: c.codigo_hash, p_expira: iso(c.expira_em), p_agora: iso(agora) })
    },
    codigoAberto: (cid: string, f: string) => um(t('codigos').select('id,cliente_id,finalidade,codigo_hash,tentativas,expira_em,usado_em').eq('cliente_id', cid).eq('finalidade', f).is('usado_em', null).order('criado_em', { ascending: false }), codigo),
    async incrementarTentativa(id: string, max: number, agora: Date) {
      const r = await rpc('incrementar_tentativa', { p_id: id, p_max: max, p_agora: iso(agora) })
      const linha = Array.isArray(r) ? r[0] : r
      return linha ? codigo(linha) : null // 0 linhas = null
    },
    async consumirCodigo(id: string, max: number, agora: Date) { return (await rpc('consumir_codigo', { p_id: id, p_max: max, p_agora: iso(agora) })) === true },
    async tentarEvento(chave: string, max: number, janelaMs: number, agora: Date) {
      return (await rpc('tentar_evento', { p_chave: chave, p_max: max, p_janela_ms: janelaMs, p_agora: iso(agora) })) === true
    },
    async limparEventos(chave: string) { await rpc('limpar_eventos', { p_chave: chave }) },

    // ── ativações e trocas ──
    ativacaoAtiva: (lid: string) => um(t('ativacoes').select(C_ATIVACAO).eq('licenca_id', lid).eq('ativo', true), ativacao),
    ativacaoDoComputador: (lid: string, hash: string) => um(t('ativacoes').select(C_ATIVACAO).eq('licenca_id', lid).eq('computador_hash', hash).eq('ativo', true), ativacao),
    async ativacoesAtivas(lid: string) { return ((ok(await t('ativacoes').select(C_ATIVACAO).eq('licenca_id', lid).eq('ativo', true), 'ativacoesAtivas') as any[]) ?? []).map(ativacao) },
    async computadorJaTestou(hmac: string, licencaIdAtual: string) { return (await rpc('computador_ja_testou', { p_hmac: hmac, p_licenca: licencaIdAtual })) === true },
    async registrarDispositivoTeste(hmac: string, licencaId: string, quando: Date) {
      return (await rpc('registrar_dispositivo_teste', { p_hmac: hmac, p_licenca: licencaId, p_quando: iso(quando) })) === true
    },
    async inserirAtivacao(lid: string, hash: string, quando: Date, tokenHash: string, limite?: number) {
      // 0081: atômico no banco — confere o limite do plano e insere numa só operação (sem corrida).
      return (await rpc('inserir_ativacao_limitada', { p_licenca: lid, p_computador_hash: hash, p_token_hash: tokenHash, p_limite: limite, p_quando: iso(quando) })) === true
    },
    async rotacionarToken(id: string, tokenHash: string) { ok(await t('ativacoes').update({ token_hash: tokenHash }).eq('id', id), 'rotacionarToken') },
    async trocarAtivacao(p: any) {
      return (await rpc('trocar_computador', {
        p_licenca: p.licenca_id, p_ativacao_atual: p.ativacao_atual_id, p_de: p.de_hash, p_para: p.para_hash, p_token_hash: p.token_hash,
        p_quando: iso(p.quando), p_por_admin: p.por_admin, p_intervalo_ms: p.intervalo_ms, p_dispositivo_hmac: p.dispositivo_hmac ?? null,
      })) === true
    },
    async liberarAtivacao(p: any) {
      return (await rpc('liberar_computador', {
        p_licenca: p.licenca_id, p_ativacao_atual: p.ativacao_atual_id, p_de: p.de_hash, p_quando: iso(p.quando), p_por_admin: p.por_admin, p_intervalo_ms: p.intervalo_ms,
      })) === true
    },
    async trocasDa(lid: string) { return (await ler(() => t('trocas_computador').select('licenca_id,de_hash,para_hash,feita_em,por_admin').eq('licenca_id', lid).order('feita_em').order('id'))).map(troca) },

    // ── entregas e ocorrências ──
    async inserirEntrega(e: any) { ok(await t('entregas_kit').insert({ licenca_id: e.licenca_id, obra_id: e.obra_id, marca_dagua: e.marca_dagua, baixado_em: iso(e.baixado_em) }), 'inserirEntrega') },
    async inserirOcorrencia(o: any) {
      ok(await t('ocorrencias_admin').insert({
        cliente_id: o.cliente_id, tipo: o.tipo, descricao: o.descricao, autor: o.autor ?? null,
        resolvida: o.resolvida ?? false, ...(o.chave ? { chave: o.chave } : {}), ...(o.criada_em ? { criada_em: iso(o.criada_em) } : {}),
      }), 'inserirOcorrencia')
    },

    // ── status das obras (M30, relay) ──
    async substituirStatusObras(licencaId: string, obras: any[], agora: Date) {
      const enviar = (lista: any[]) => rpc('substituir_status_obras', { p_licenca: licencaId, p_obras: lista.map((o) => ({ ...o, ultima_noticia_em: iso(o.ultima_noticia_em) })), p_agora: iso(agora) })
      try { await enviar(obras) } catch (e) {
        // Enquanto a migration 0035 (2 casas) não estiver no banco, a coluna é inteira: manda arredondado em vez de falhar.
        if (!/22P02/.test(String((e as Error)?.message))) throw e
        await enviar(obras.map((o) => ({ ...o, percentual: Math.floor(o.percentual) })))
      }
    },
    async usoDasLicencas(ids: string[]) {
      const m = new Map<string, { ultimo: Date | null; obras: number }>(ids.map((id) => [id, { ultimo: null, obras: 0 }]))
      for (let i = 0; i < ids.length; i += 200) {
        const linhas = await ler(() => t('status_obras').select('licenca_id,ultima_noticia_em').in('licenca_id', ids.slice(i, i + 200)).order('licenca_id').order('obra_id'), 20000)
        for (const l of linhas as Array<{ licenca_id: string; ultima_noticia_em: string }>) {
          const u = m.get(l.licenca_id)!; const q = new Date(l.ultima_noticia_em)
          m.set(l.licenca_id, { obras: u.obras + 1, ultimo: !u.ultimo || q > u.ultimo ? q : u.ultimo })
        }
      }
      return m
    },
    async statusObrasDaLicenca(licencaId: string) {
      const linhas = await ler(() => t('status_obras').select('obra_id,nome,segmento,etapa_atual_numero,etapa_atual_rotulo,total_etapas,percentual,estado,ativa_agora,ultima_noticia,ultima_noticia_em').eq('licenca_id', licencaId).order('obra_id'), 100)
      return linhas.map((r: any) => ({ ...r, percentual: Number(r.percentual), segmento: r.segmento ?? null, ultima_noticia_em: new Date(r.ultima_noticia_em) }))
    },

    // ── personalização do app pronto (M32 b) ──
    async salvarPersonalizacao(licencaId: string, p: any, agora: Date) {
      ok(await t('personalizacao_app').upsert({ licenca_id: licencaId, nome_negocio: p.nome_negocio, logo_url: p.logo_url, cor_principal: p.cor_principal, cor_apoio: p.cor_apoio, atualizado_em: iso(agora) }, { onConflict: 'licenca_id' }), 'salvarPersonalizacao')
    },
    personalizacaoDaLicenca: (licencaId: string) => um(t('personalizacao_app').select('nome_negocio,logo_url,cor_principal,cor_apoio').eq('licenca_id', licencaId), (r: any) => r && { nome_negocio: r.nome_negocio, logo_url: r.logo_url ?? null, cor_principal: r.cor_principal, cor_apoio: r.cor_apoio }),

    // ── pagamento (M3) ──
    contaGateway: (id: string) => um(t('contas_gateway').select('id,conta_stripe_id,segredo_ref,modo,base_retorno,gateway').eq('id', id), (r: any) => r && { id: r.id, conta_stripe_id: r.conta_stripe_id, segredo_ref: r.segredo_ref, modo: r.modo, base_retorno: r.base_retorno ?? null, gateway: r.gateway === 'asaas' ? 'asaas' : 'stripe' }),
    async registrarEventoGateway(conta: string, ev: string) {
      const r = await t('eventos_gateway').insert({ conta_gateway_id: conta, evento_id: ev })
      if (r.error?.code === '23505') return false // PK (conta, evento): já visto
      ok(r, 'registrarEventoGateway')
      return true
    },
    async liberarEventoGateway(conta: string, ev: string) { ok(await t('eventos_gateway').delete().eq('conta_gateway_id', conta).eq('evento_id', ev), 'liberarEventoGateway') },
    async gravarPagamento(p: any) {
      const antes = await rpc('gravar_pagamento', {
        p_licenca: p.licenca_id, p_conta: p.conta_gateway_id, p_tipo: p.tipo, p_valor: p.valor, p_status: p.status, p_ref: p.gateway_ref, p_pi: p.gateway_pi, p_pago_em: iso(p.pago_em), p_segmento: p.segmento ?? null,
      })
      return antes ?? null
    },
    pagamentoPorRef: (conta: string, ref: string) => um(t('pagamentos').select(C_PAGAMENTO).eq('conta_gateway_id', conta).eq('gateway_ref', ref), pagamento),
    async pagamentosPorPi(conta: string, pi: string) { return (await ler(() => t('pagamentos').select(C_PAGAMENTO).eq('conta_gateway_id', conta).eq('gateway_pi', pi).order('id'))).map(pagamento) },
    async pagamentosDa(lid: string) { return (await ler(() => t('pagamentos').select(C_PAGAMENTO).eq('licenca_id', lid).order('id'))).map(pagamento) },
    async atualizarStatusPagamento(conta: string, ref: string, status: string) {
      ok(await t('pagamentos').update({ status }).eq('conta_gateway_id', conta).eq('gateway_ref', ref), 'atualizarStatusPagamento')
    },
    async gravarTaxaPagamento(conta: string, ref: string, taxa: number) {
      ok(await t('pagamentos').update({ taxa_gateway: taxa }).eq('conta_gateway_id', conta).eq('gateway_ref', ref), 'gravarTaxaPagamento')
    },
    async registrarConsentimento(email: string, versao: string, origem: string, quando: Date) {
      ok(await t('consentimentos').insert({ email, versao_termos: versao, origem, aceito_em: iso(quando) }), 'registrarConsentimento')
    },
    async excluirConta(clienteId: string, quando: Date) { return (await rpc('excluir_conta', { p_cliente: clienteId, p_quando: iso(quando) })) === true },
    async registrarSessao(conta: string, id: string, email: string) {
      ok(await t('sessoes_checkout').upsert({ sessao_id: id, conta_gateway_id: conta, email }, { onConflict: 'sessao_id', ignoreDuplicates: true }), 'registrarSessao')
    },
    async marcarSessaoPaga(conta: string, id: string, email: string) {
      const agora = new Date().toISOString()
      for (let i = 0; i < 2; i++) {
        const u = ok(await t('sessoes_checkout').update({ paga: true, paga_em: agora }).eq('sessao_id', id).select('sessao_id'), 'marcarSessaoPaga')
        if (u.length === 1) return
        const ins = await t('sessoes_checkout').insert({ sessao_id: id, conta_gateway_id: conta, email, paga: true, paga_em: agora })
        if (!ins.error) return
        if (ins.error.code !== '23505') ok(ins, 'marcarSessaoPaga') // 23505 = outro processo criou antes: tenta o UPDATE de novo
      }
      throw new Error('banco (marcarSessaoPaga): não foi possível gravar a sessão')
    },
    async agendarAvisoCompra(id: string, link: string, apos: Date) {
      ok(await t('sessoes_checkout').update({ aviso_link: link, aviso_apos: iso(apos) }).eq('sessao_id', id).is('aviso_apos', null), 'agendarAvisoCompra')
    },
    async avisosCompraVencidos(agora: Date) {
      const r = ok(await t('sessoes_checkout').select('sessao_id, email, aviso_link').is('avisado_em', null).not('aviso_apos', 'is', null).lte('aviso_apos', iso(agora)).limit(50), 'avisosCompraVencidos') as Array<{ sessao_id: string; email: string; aviso_link: string }>
      return r.map((x) => ({ sessao_id: x.sessao_id, email: x.email, link: x.aviso_link }))
    },
    async marcarAvisoCompra(id: string, quando: Date) {
      ok(await t('sessoes_checkout').update({ avisado_em: iso(quando) }).eq('sessao_id', id), 'marcarAvisoCompra')
    },
    // E-mail da compra digitado errado (04/12/2026). email_compra é único: 23505 = o e-mail novo já é de outro cliente.
    async trocarEmailDoCliente(clienteId: string, sessaoId: string, novo: string) {
      const antes = ok(await t('clientes').select('email_compra').eq('id', clienteId).maybeSingle(), 'trocarEmailDoCliente ler') as { email_compra: string } | null
      if (!antes) return false
      const r = await t('clientes').update({ email_compra: novo }).eq('id', clienteId)
      if (r.error?.code === '23505') return false
      ok(r, 'trocarEmailDoCliente')
      ok(await t('sessoes_checkout').update({ email: novo }).eq('sessao_id', sessaoId), 'trocarEmailDoCliente sessao')
      ok(await t('consentimentos').update({ email: novo }).eq('email', antes.email_compra), 'trocarEmailDoCliente aceite')
      return true
    },
    sessaoPorId: (id: string) => um(t('sessoes_checkout').select('conta_gateway_id,sessao_id,email,paga').eq('sessao_id', id), (r: any) => r && { conta_gateway_id: r.conta_gateway_id, sessao_id: r.sessao_id, email: r.email, paga: r.paga }),

    // ── painel do administrador (M7): só colunas seguras ──
    // Luiz, 13/12/2026: fictícios de teste (coluna teste, 0069) ficam fora, a não ser com { comTeste: true }.
    async listarClientes(o: { comTeste?: boolean } = {}) { return (await ler(() => semTeste(t('clientes').select(`${C_CLIENTE},teste`), o).order('id'))).map((r: any) => ({ ...cliente(r), teste: !!r.teste })) },
    async listarLicencas(o: { comTeste?: boolean } = {}) { return (await ler(() => semTeste(t('licencas').select(`${C_LICENCA},teste`), o).order('id'))).map((r: any) => ({ ...licenca(r), teste: !!r.teste })) },
    async listarPagamentos(o: { comTeste?: boolean } = {}) {
      return (await ler(() => semTeste(t('pagamentos').select('licenca_id,tipo,valor,status,pago_em,segmento,teste'), o).order('id'))).map((r: any) => ({ ...pagamento(r), teste: !!r.teste })) // sem gateway_ref/pi/conta (segmento não é sensível: diz só qual app pronto)
    },
    async listarAtivacoes() { return (await ler(() => t('ativacoes').select(C_ATIVACAO_ADMIN).order('id'))).map(ativacao) }, // sem token_hash
    async listarTrocas() { return (await ler(() => t('trocas_computador').select('licenca_id,de_hash,para_hash,feita_em,por_admin').order('feita_em').order('id'))).map(troca) },
    async ocorrenciasAbertas(limite: number) {
      return (await ler(() => t('ocorrencias_admin').select(C_OCORRENCIA).eq('resolvida', false).order('criada_em', { ascending: false }).order('id'), limite)).map(ocorrencia)
    },
    async resolverOcorrencia(id: string, por: string, quando: Date) {
      const r = ok(await t('ocorrencias_admin').update({ resolvida: true, resolvida_por: por, resolvida_em: iso(quando) }).eq('id', id).eq('resolvida', false).select('id'), 'resolverOcorrencia')
      return r.length === 1
    },
    async entregasRecentes(limite: number) { return (await ler(() => t('entregas_kit').select(C_ENTREGA).order('baixado_em', { ascending: false }).order('id'), limite)).map(entrega) },
    async entregasDaLicenca(licencaId: string, limite: number) {
      return (await ler(() => t('entregas_kit').select(C_ENTREGA).eq('licenca_id', licencaId).order('baixado_em', { ascending: false }).order('id'), limite)).map(entrega)
    },
    // ── Radar de pirataria (M33): só aviso, nada aqui mexe em licença ──
    async registrarEventoRadar(e: any) { ok(await t('radar_eventos').insert({ licenca_id: e.licenca_id, tipo: e.tipo, uf: e.uf ?? null, dispositivo: e.dispositivo ?? null, criado_em: iso(e.criado_em) }), 'registrarEventoRadar') },
    async eventosRadar(desde: Date) {
      return (await ler(() => t('radar_eventos').select('licenca_id,tipo,uf,dispositivo,criado_em').gte('criado_em', desde.toISOString()).order('criado_em').order('id'), 50000)).map((r: any) => ({ licenca_id: r.licenca_id, tipo: r.tipo, uf: r.uf ?? null, dispositivo: r.dispositivo ?? null, criado_em: new Date(r.criado_em) }))
    },
    async barradasDeTeste(desde: Date, minimo: number) {
      const l = await ler(() => t('degustacoes_dispositivos').select('dispositivo_hmac,licenca_id,barradas,ultima_barrada_em').gte('barradas', minimo).gte('ultima_barrada_em', desde.toISOString()).order('id'), 5000)
      return l.map((r: any) => ({ dispositivo: String(r.dispositivo_hmac).slice(0, 8), licenca_id: r.licenca_id, barradas: r.barradas, ultima_em: new Date(r.ultima_barrada_em) })) // nunca o HMAC inteiro
    },
    async baixasRadar() { return (await ler(() => t('radar_baixas').select('sinal_id,resolvida_em').order('sinal_id'), 20000)).map((r: any) => ({ sinal_id: r.sinal_id, resolvida_em: new Date(r.resolvida_em) })) },
    async baixarSinalRadar(id: string, por: string, quando: Date) {
      ok(await t('radar_baixas').upsert({ sinal_id: id, resolvida_por: por, resolvida_em: iso(quando) }, { onConflict: 'sinal_id' }), 'baixarSinalRadar')
    },
    async sessoesRadarDe(licencaId: string, dispositivo: string) {
      const l = ok(await t('radar_sessoes').select('licenca_id,dispositivo,sessao,primeira_em,vista_em').eq('licenca_id', licencaId).eq('dispositivo', dispositivo).order('primeira_em', { ascending: false }).limit(200), 'sessoesRadarDe')
      return l.map((r: any) => ({ licenca_id: r.licenca_id, dispositivo: r.dispositivo, sessao: r.sessao, primeira_em: new Date(r.primeira_em), vista_em: new Date(r.vista_em) }))
    },
    // Só as colunas mandadas mudam: numa sessão já conhecida, primeira_em fica como nasceu.
    async marcarSessaoRadar(licencaId: string, dispositivo: string, sessao: string, agora: Date) {
      ok(await t('radar_sessoes').upsert({ licenca_id: licencaId, dispositivo, sessao, vista_em: iso(agora) }, { onConflict: 'licenca_id,dispositivo,sessao' }).select('sessao'), 'marcarSessaoRadar')
    },
    async limparSessoesRadar(antes: Date) { return ok(await t('radar_sessoes').delete().lt('vista_em', antes.toISOString()).select('sessao'), 'limparSessoesRadar').length },
    async limparEventosRadar(antes: Date) { return ok(await t('radar_eventos').delete().lt('criado_em', antes.toISOString()).select('id'), 'limparEventosRadar').length },
    async registrarEventoPolitica(e: any) { ok(await t('politica_eventos').insert({ licenca_id: e.licenca_id, obra_id: e.obra_id, onde: e.onde, texto: e.texto, criado_em: iso(e.criado_em) }), 'registrarEventoPolitica') },
    async eventosPoliticaDaObra(licencaId: string, obraId: string, desde: Date) {
      return (await ler(() => t('politica_eventos').select('licenca_id,obra_id,onde,texto,criado_em').eq('licenca_id', licencaId).eq('obra_id', obraId).gte('criado_em', desde.toISOString()).order('criado_em').order('id'))).map(eventoPolitica)
    },
    async eventosPoliticaRecentes(desde: Date, limite: number) {
      return (await ler(() => t('politica_eventos').select('licenca_id,obra_id,onde,texto,criado_em').gte('criado_em', desde.toISOString()).order('criado_em', { ascending: false }).order('id'), limite)).map(eventoPolitica)
    },
    // Saúde das obras e onde o cliente trava (Luiz, 18/12/2026): o retrato mais novo de cada obra (0078).
    async salvarSaude(lista: any[]) {
      if (!lista.length) return
      ok(await t('obra_saude').upsert(lista.map((x) => ({ licenca_id: x.licenca_id, obra_id: x.obra_id, obra_nome: x.obra_nome, etapas: x.etapas, alertas: x.alertas, versao: x.versao, atualizado_em: iso(x.atualizado_em) })), { onConflict: 'licenca_id,obra_id' }), 'salvarSaude')
    },
    async saudeRecentes(desde: Date, limite: number) {
      return (await ler(() => t('obra_saude').select('licenca_id,obra_id,obra_nome,etapas,alertas,versao,atualizado_em').gte('atualizado_em', desde.toISOString()).order('atualizado_em', { ascending: false }).order('obra_id'), limite))
        .map((r: any) => ({ ...r, etapas: r.etapas ?? {}, alertas: Array.isArray(r.alertas) ? r.alertas : [], atualizado_em: new Date(r.atualizado_em) }))
    },
    async registrarTravas(lista: any[]) {
      ok(await t('travas_obras').upsert(lista.map((x) => ({ licenca_id: x.licenca_id, obra_id: x.obra_id, obra_nome: x.obra_nome, tipo: x.tipo, texto: x.texto, em: iso(x.em) })), { onConflict: 'licenca_id,obra_id,tipo,em', ignoreDuplicates: true }), 'registrarTravas')
    },
    async registrarConsumos(lista: any[]) {
      ok(await t('consumo_obras').upsert(lista.map((x) => ({ licenca_id: x.licenca_id, obra_id: x.obra_id, obra_nome: x.obra_nome, tipo: x.tipo, fim: iso(x.fim), custo: x.custo, passos: x.passos, entrada: x.entrada, saida: x.saida, cache_lido: x.cache_lido, cache_criado: x.cache_criado, duracao_ms: x.duracao_ms, motivo: x.motivo, por_agente: x.por_agente ?? {} })), { onConflict: 'licenca_id,obra_id,tipo,fim', ignoreDuplicates: true }), 'registrarConsumos')
    },
    async consumosRecentes(desde: Date, limite: number) {
      return (await ler(() => t('consumo_obras').select('licenca_id,obra_id,obra_nome,tipo,fim,custo,passos,entrada,saida,cache_lido,cache_criado,duracao_ms,motivo,por_agente').gte('fim', desde.toISOString()).order('fim', { ascending: false }).order('id'), limite))
        .map((r: any) => ({ ...r, fim: new Date(r.fim), custo: Number(r.custo), entrada: Number(r.entrada), saida: Number(r.saida), cache_lido: Number(r.cache_lido), cache_criado: Number(r.cache_criado) }))
    },
    async apagarConsumosAntes(licencaId: string, antes: Date) { ok(await t('consumo_obras').delete().eq('licenca_id', licencaId).lt('fim', iso(antes)), 'apagarConsumosAntes') },
    async apagarTravasAntes(licencaId: string, antes: Date) { ok(await t('travas_obras').delete().eq('licenca_id', licencaId).lt('em', iso(antes)), 'apagarTravasAntes') },
    async travasRecentes(desde: Date, limite: number) {
      return (await ler(() => t('travas_obras').select('licenca_id,obra_id,obra_nome,tipo,texto,em').gte('em', desde.toISOString()).order('em', { ascending: false }).order('id'), limite)).map((r: any) => ({ ...r, em: new Date(r.em) }))
    },
    async situacoesPolitica(licencaId: string) { return (await ler(() => t('politica_obras').select('licenca_id,obra_id,situacao,desde,decidido_por').eq('licenca_id', licencaId).order('obra_id'))).map(situacaoPolitica) },
    async situacoesPoliticaAbertas() { return (await ler(() => t('politica_obras').select('licenca_id,obra_id,situacao,desde,decidido_por').in('situacao', ['embargada', 'recusada']).order('desde', { ascending: false }).order('obra_id'))).map(situacaoPolitica) },
    async definirSituacaoPolitica(s: any) { ok(await t('politica_obras').upsert({ licenca_id: s.licenca_id, obra_id: s.obra_id, situacao: s.situacao, desde: iso(s.desde), decidido_por: s.decidido_por ?? null }, { onConflict: 'licenca_id,obra_id' }), 'definirSituacaoPolitica') },
    async salvarConviteTeste(c: any) { ok(await t('lojas_convites').upsert({ codigo: c.codigo, licenca_id: c.licenca_id, obra_id: c.obra_id, app_nome: c.app_nome, grupo_url: c.grupo_url, optin_url: c.optin_url, criado_em: iso(c.criado_em) }, { onConflict: 'codigo' }), 'salvarConviteTeste') },
    async conviteTestePorCodigo(codigo: string) { const l = await ler(() => t('lojas_convites').select(C_CONVITE).eq('codigo', codigo), 1); return l[0] ? conviteTeste(l[0]) : null },
    async conviteTesteDaObra(licencaId: string, obraId: string) { const l = await ler(() => t('lojas_convites').select(C_CONVITE).eq('licenca_id', licencaId).eq('obra_id', obraId), 1); return l[0] ? conviteTeste(l[0]) : null },
    async registrarTestador(x: any) { ok(await t('lojas_testadores').insert({ codigo: x.codigo, nome: x.nome, entrou_em: iso(x.entrou_em) }), 'registrarTestador') },
    async testadoresDoConvite(codigo: string) { return (await ler(() => t('lojas_testadores').select('codigo,nome,entrou_em').eq('codigo', codigo).order('entrou_em').order('id'), 500)).map((r: any) => ({ codigo: r.codigo, nome: r.nome, entrou_em: new Date(r.entrou_em) })) },
    // ── M91 parte 2: CRM do representante (0054). Todo filtro leva representante_id. ──
    async contatosDoRep(repId: string) { return (await ler(() => t('representante_contatos').select(C_CONTATO_REP).eq('representante_id', repId).order('criado_em', { ascending: false }).order('id'), 2000)).map(contatoRep) },
    async criarContatoRep(c: any) {
      return contatoRep(ok(await t('representante_contatos').insert({ representante_id: c.representante_id, nome: c.nome, email: c.email, telefone: c.telefone, empresa: c.empresa, cargo: c.cargo, cidade: c.cidade, uf: c.uf, situacao: c.situacao, origem: c.origem, criado_em: iso(c.criado_em) }).select(C_CONTATO_REP).single(), 'criarContatoRep'))
    },
    async atualizarContatoRep(repId: string, id: string, set: any) {
      const campos: Record<string, unknown> = { atualizado_em: new Date().toISOString() }
      for (const k of ['nome', 'email', 'telefone', 'empresa', 'cargo', 'cidade', 'uf', 'situacao']) if (set[k] !== undefined) campos[k] = set[k]
      const x = ok(await t('representante_contatos').update(campos).eq('id', id).eq('representante_id', repId).select(C_CONTATO_REP).maybeSingle(), 'atualizarContatoRep')
      return x ? contatoRep(x) : null
    },
    async apagarContatoRep(repId: string, id: string) {
      const x = ok(await t('representante_contatos').delete().eq('id', id).eq('representante_id', repId).select('id'), 'apagarContatoRep')
      return Array.isArray(x) && x.length > 0
    },
    async conversasDoRep(repId: string, desde: Date) { return (await ler(() => t('conversas_marcadas').select('id,inicio,situacao').eq('representante_id', repId).gte('inicio', iso(desde)).order('inicio').order('id'), 5000)).map((r: any) => ({ inicio: new Date(r.inicio), situacao: r.situacao })) },
    async negociosDoRep(repId: string) { return (await ler(() => t('representante_negocios').select(C_NEGOCIO_REP).eq('representante_id', repId).order('posicao').order('id'), 2000)).map(negocioRep) },
    async criarNegocioRep(n: any) {
      return negocioRep(ok(await t('representante_negocios').insert({ representante_id: n.representante_id, contato_id: n.contato_id, titulo: n.titulo, valor: n.valor, etapa: n.etapa, prazo: n.prazo, posicao: n.posicao, criado_em: iso(n.criado_em), etapas_em: n.etapas_em ?? {} }).select(C_NEGOCIO_REP).single(), 'criarNegocioRep'))
    },
    async atualizarNegocioRep(repId: string, id: string, set: any) {
      const campos: Record<string, unknown> = { atualizado_em: new Date().toISOString() }
      for (const k of ['contato_id', 'titulo', 'valor', 'etapa', 'prazo', 'posicao', 'etapas_em']) if (set[k] !== undefined) campos[k] = set[k]
      const x = ok(await t('representante_negocios').update(campos).eq('id', id).eq('representante_id', repId).select(C_NEGOCIO_REP).maybeSingle(), 'atualizarNegocioRep')
      return x ? negocioRep(x) : null
    },
    async apagarNegocioRep(repId: string, id: string) {
      const x = ok(await t('representante_negocios').delete().eq('id', id).eq('representante_id', repId).select('id'), 'apagarNegocioRep')
      return Array.isArray(x) && x.length > 0
    },
    async ultimosContatosDoRep(repId: string) {
      const linhas = await ler(() => t('representante_atividades').select('contato_id,ocorreu_em').eq('representante_id', repId).order('ocorreu_em', { ascending: false }).order('id'), 5000)
      const m = new Map<string, Date>()
      for (const l of linhas as Array<{ contato_id: string; ocorreu_em: string }>) if (!m.has(l.contato_id)) m.set(l.contato_id, new Date(l.ocorreu_em))
      return m
    },
    async atividadesDoContatoRep(repId: string, contatoId: string) { return (await ler(() => t('representante_atividades').select(C_ATIVIDADE_REP).eq('representante_id', repId).eq('contato_id', contatoId).order('ocorreu_em', { ascending: false }).order('id'), 2000)).map(atividadeRep) },
    async atividadesDoRep(repId: string, limite: number) { return ok(await t('representante_atividades').select(C_ATIVIDADE_REP).eq('representante_id', repId).order('ocorreu_em', { ascending: false }).order('id').limit(limite), 'atividadesDoRep').map(atividadeRep) },
    async arquivarAtividadeRep(repId: string, id: string, quando: Date | null) {
      const x = ok(await t('representante_atividades').update({ arquivada_em: quando ? iso(quando) : null }).eq('id', id).eq('representante_id', repId).select(C_ATIVIDADE_REP).maybeSingle(), 'arquivarAtividadeRep')
      return x ? atividadeRep(x) : null
    },
    async criarAtividadeRep(a: any) {
      return atividadeRep(ok(await t('representante_atividades').insert({ representante_id: a.representante_id, contato_id: a.contato_id, tipo: a.tipo, descricao: a.descricao, ocorreu_em: iso(a.ocorreu_em) }).select(C_ATIVIDADE_REP).single(), 'criarAtividadeRep'))
    },
    async listarRepresentantes() { return (await ler(() => t('representantes').select(C_REP).order('criado_em').order('id'), 2000)).map(representante) },
    async criarRepresentante(r: any) {
      const x = await t('representantes').insert({ nome: r.nome, cidade: r.cidade, uf: r.uf, email: r.email, telefone: r.telefone, codigo: r.codigo, criado_em: iso(r.criado_em), ...(r.idioma ? { idioma: r.idioma } : {}), ...(r.fuso ? { fuso: r.fuso } : {}) }).select(C_REP).single()
      if (x.error?.code === '23505') return /email/i.test(`${x.error.message ?? ''} ${x.error.details ?? ''}`) ? 'email_em_uso' : 'codigo_em_uso'
      return representante(ok(x, 'criarRepresentante'))
    },
    async atualizarRepresentante(id: string, set: any) {
      const campos: Record<string, unknown> = {}
      if (set.situacao !== undefined) campos.situacao = set.situacao
      if (set.suspenso_em !== undefined) campos.suspenso_em = set.suspenso_em ? iso(set.suspenso_em) : null
      if (set.desligado_em !== undefined) campos.desligado_em = set.desligado_em ? iso(set.desligado_em) : null
      if (set.percentual_saida !== undefined) campos.percentual_saida = set.percentual_saida
      for (const k of ['convite_pendente', 'convite_hash', 'contrato_versao'] as const) if (set[k] !== undefined) campos[k] = set[k]
      for (const k of ['convite_expira_em', 'contrato_aceito_em', 'disponivel_ate', 'ultima_conversa_em'] as const) if (set[k] !== undefined) campos[k] = set[k] ? iso(set[k]) : null
      if (set.horarios !== undefined) campos.horarios = set.horarios
      if (set.metas !== undefined) campos.metas = set.metas
      if (set.modelos !== undefined) campos.modelos = set.modelos
      if (set.sala_video !== undefined) campos.sala_video = set.sala_video
      if (set.idioma !== undefined) campos.idioma = set.idioma
      if (set.fuso !== undefined) campos.fuso = set.fuso
      const x = ok(await t('representantes').update(campos).eq('id', id).select(C_REP).maybeSingle(), 'atualizarRepresentante')
      return x ? representante(x) : null
    },
    async travasDoRep(repId: string) { return (await ler(() => t('representante_travas').select(C_TRAVA_REP).eq('representante_id', repId).order('inicio').order('id'), 2000)).map(travaRep) },
    async criarTravaRep(x: any) { return travaRep(ok(await t('representante_travas').insert({ representante_id: x.representante_id, inicio: iso(x.inicio), fim: iso(x.fim), criado_em: iso(x.criado_em), motivo: x.motivo ?? null }).select(C_TRAVA_REP).single(), 'criarTravaRep')) },
    async apagarTravaRep(repId: string, id: string) { return ok(await t('representante_travas').delete().eq('id', id).eq('representante_id', repId).select('id'), 'apagarTravaRep').length > 0 },
    async conversasEntre(de: Date, ate: Date) { return (await ler(() => t('conversas_marcadas').select(C_CONVERSA).gte('inicio', iso(de)).lt('inicio', iso(ate)).order('inicio').order('id'), 5000)).map(conversa) },
    async conversaPorId(id: string) { const x = ok(await t('conversas_marcadas').select(C_CONVERSA).eq('id', id).maybeSingle(), 'conversaPorId'); return x ? conversa(x) : null },
    async conversaPorToken(h: string) { const x = ok(await t('conversas_marcadas').select(C_CONVERSA).eq('token_hash', h).maybeSingle(), 'conversaPorToken'); return x ? conversa(x) : null },
    async criarConversa(c: any) {
      return conversa(ok(await t('conversas_marcadas').insert({ representante_id: c.representante_id, inicio: iso(c.inicio), fim: iso(c.fim), nome: c.nome, email: c.email, whatsapp: c.whatsapp, cidade: c.cidade, uf: c.uf, resumo: c.resumo, situacao: c.situacao, contato_id: c.contato_id, negocio_id: c.negocio_id, criado_em: iso(c.criado_em), token_hash: c.token_hash ?? null, idioma: c.idioma ?? 'pt', fuso: c.fuso ?? null }).select(C_CONVERSA).single(), 'criarConversa'))
    },
    async atualizarConversa(id: string, set: any) {
      const campos: Record<string, unknown> = {}
      for (const k of ['representante_id', 'nome', 'email', 'whatsapp', 'cidade', 'uf', 'resumo', 'situacao', 'contato_id', 'negocio_id', 'token_hash'] as const) if (set[k] !== undefined) campos[k] = set[k]
      for (const k of ['inicio', 'fim'] as const) if (set[k] !== undefined) campos[k] = iso(set[k])
      for (const k of ['lembrete_1d_em', 'lembrete_1h_em'] as const) if (set[k] !== undefined) campos[k] = set[k] ? iso(set[k]) : null
      const x = ok(await t('conversas_marcadas').update(campos).eq('id', id).select(C_CONVERSA).maybeSingle(), 'atualizarConversa')
      return x ? conversa(x) : null
    },
    async ligarRepresentante(clienteId: string, l: any) {
      ok(await t('clientes').update({ representante_id: l.representante_id, representante_codigo: l.codigo, representante_origem: l.origem, representante_ligado_em: l.quando ? iso(l.quando) : null }).eq('id', clienteId), 'ligarRepresentante')
    },
    async entregasPorMarca(marca: string) { return (await ler(() => t('entregas_kit').select(C_ENTREGA).eq('marca_dagua', marca).order('baixado_em', { ascending: false }).order('id'))).map(entrega) },
  }
}

// ── Kit no Storage privado ──
const MAX_ARQUIVOS = 500
const MAX_PROFUNDIDADE = 8

async function listarRecursivo(bucket: any, prefixo: string, prof = 0, acc: string[] = []): Promise<string[]> {
  if (prof > MAX_PROFUNDIDADE) throw new Error('kit: pastas fundas demais')
  const itens = ok(await bucket.list(prefixo, { limit: 1000, sortBy: { column: 'name', order: 'asc' } }), 'kit.list')
  for (const it of itens) {
    const caminho = prefixo ? `${prefixo}/${it.name}` : it.name
    if (it.id === null) await listarRecursivo(bucket, caminho, prof + 1, acc) // pasta
    else acc.push(caminho)
    if (acc.length > MAX_ARQUIVOS) throw new Error('kit: arquivos demais')
  }
  return acc
}

/** Carrega o kit de uma obra: o kit EMBUTIDO na função (kit-embutido.ts, gerado do .claude/ do repositório) + o bucket
 *  base/ + <obra>/ (o bucket vence pelo mesmo caminho). Só em memória. Sem nada no bucket (ou sem bucket), entrega o embutido:
 *  24/11/2026, o bucket estava vazio e nenhuma obra começava ("código: kit-indisponivel"). */
export function criarCarregarKit() {
  return async (obraId: string) => {
    // Só slug/UUID seguro: começa com alfanumérico, só [a-z0-9-] depois. Rejeita ".", "..", ponto inicial e separadores — o valor vira prefixo do bucket.list.
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/i.test(obraId)) throw new Error('kit: obra inválida')
    const doStorage: { caminho: string; conteudo: string }[] = []
    try {
      const bucket = db().storage.from(Deno.env.get('ATLAS_KIT_BUCKET') ?? 'kit')
      for (const raiz of ['base', obraId]) {
        for (const completo of await listarRecursivo(bucket, raiz)) {
          const { data, error } = await bucket.download(completo)
          if (error || !data) throw new Error(`kit: não consegui ler ${completo}`)
          doStorage.push({ caminho: completo.slice(raiz.length + 1), conteudo: await data.text() })
        }
      }
    } catch (e) {
      if (doStorage.length > 0) throw e // leu parte e falhou: não entrega kit pela metade
      // sem bucket ou vazio: segue só com o embutido
    }
    const kit = juntarKit(KIT_EMBUTIDO, doStorage)
    if (kit.length === 0) throw new Error('kit: vazio')
    return kit
  }
}

/** M82: quais apps prontos já têm arquivos na pasta privada (as pastas de cima). Guardado por 5 minutos. Erro = nenhum (não vende). */
export function criarAppsDisponiveis() {
  let cache: { em: number; lista: string[] } | null = null
  return async () => {
    if (cache && Date.now() - cache.em < 5 * 60_000) return cache.lista
    try {
      const itens = ok(await db().storage.from(Deno.env.get('ATLAS_APPS_BUCKET') ?? 'apps-prontos').list('', { limit: 100 }), 'apps.list') as any[]
      cache = { em: Date.now(), lista: itens.filter((i) => i.id === null).map((i) => String(i.name)) }
    } catch { cache = { em: Date.now(), lista: [] } }
    return cache.lista
  }
}

/** Mandar obras para a prateleira: rascunho em '_rascunho/<segmento>/' e troca só no publicar (tudo de uma vez). */
export function criarPrateleira() {
  const bucket = () => db().storage.from(Deno.env.get('ATLAS_APPS_BUCKET') ?? 'apps-prontos')
  const rasc = (seg: string) => `_rascunho/${seg}`
  const listar = async (prefixo: string) => { try { return await listarRecursivo(bucket(), prefixo) } catch { return [] } }
  const apagar = async (caminhos: string[]) => { for (let i = 0; i < caminhos.length; i += 100) ok(await bucket().remove(caminhos.slice(i, i + 100)), 'prateleira.remove') }
  return {
    async gravarRascunho(seg: string, caminho: string, a: { conteudo: string; base64?: boolean }) {
      const corpo = a.base64 ? Uint8Array.from(atob(a.conteudo), (c) => c.charCodeAt(0)) : new TextEncoder().encode(a.conteudo)
      ok(await bucket().upload(`${rasc(seg)}/${caminho}`, corpo, { upsert: true, contentType: 'application/octet-stream' }), 'prateleira.upload')
    },
    async limparRascunho(seg: string) {
      // Primeira vez: cria a pasta PRIVADA (já existe = segue).
      await db().storage.createBucket(Deno.env.get('ATLAS_APPS_BUCKET') ?? 'apps-prontos', { public: false }).catch(() => {})
      await apagar(await listar(rasc(seg)))
    },
    async publicarRascunho(seg: string) {
      const novos = await listar(rasc(seg))
      if (novos.length === 0) return 0
      await apagar(await listar(seg))
      for (const c of novos) ok(await bucket().move(c, `${seg}/${c.slice(rasc(seg).length + 1)}`), 'prateleira.move')
      return novos.length
    },
  }
}

/** M82: arquivos do app pronto (pasta PRIVADA ATLAS_APPS_BUCKET, padrão 'apps-prontos', layout '<segmento>/...').
 *  Sem a pasta ou vazia = [] (o app ainda está em preparo). Imagens e fontes vão em base64; o resto como texto. Só em memória. */
export function criarCarregarApp() {
  const BINARIO = /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|otf)$/i
  return async (segmento: string) => {
    if (!/^[a-z]{3,20}$/.test(segmento)) throw new Error('app: segmento inválido')
    const bucket = db().storage.from(Deno.env.get('ATLAS_APPS_BUCKET') ?? 'apps-prontos')
    let caminhos: string[]
    try { caminhos = await listarRecursivo(bucket, segmento) } catch { return [] }
    const arquivos: { caminho: string; conteudo: string; base64?: boolean }[] = []
    for (const completo of caminhos) {
      const { data, error } = await bucket.download(completo)
      if (error || !data) throw new Error(`app: não consegui ler ${completo}`) // leu parte e falhou: não entrega pela metade
      const caminho = completo.slice(segmento.length + 1)
      if (BINARIO.test(caminho)) {
        const bytes = new Uint8Array(await data.arrayBuffer())
        let bin = ''
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
        arquivos.push({ caminho, conteudo: btoa(bin), base64: true })
      } else arquivos.push({ caminho, conteudo: await data.text() })
    }
    return arquivos
  }
}

// ── Instalador para baixar (pasta PRIVADA do Storage; a página só recebe um endereço temporário) ──
/** Liga o download quando ATLAS_INSTALADOR_ARQUIVO está definido (ver instalador-storage.ts).
 *  Sem ele devolve undefined: a página continua dizendo que o instalador ainda não está disponível. */
/** Links provisórios do protótipo: pasta PRIVADA "prototipos" (criada na primeira vez), um <token>.json por link. */
export function criarArmazemPrototipos() {
  const BUCKET = 'prototipos'
  const pasta = () => db().storage.from(BUCKET)
  return {
    async guardar(token: string, p: unknown) {
      const corpo = new Blob([JSON.stringify(p)], { type: 'application/json' })
      let r = await pasta().upload(`${token}.json`, corpo, { upsert: false, contentType: 'application/json' })
      if (r.error && /not.?found|bucket/i.test(String((r.error as { message?: string }).message ?? r.error))) {
        await db().storage.createBucket(BUCKET, { public: false })
        r = await pasta().upload(`${token}.json`, corpo, { upsert: false, contentType: 'application/json' })
      }
      if (r.error) throw new Error(`prototipo upload: ${String((r.error as { message?: string }).message ?? r.error)}`)
    },
    async ler(token: string) {
      const { data, error } = await pasta().download(`${token}.json`)
      if (error || !data || data.size > 2_000_000) return null
      return JSON.parse(await data.text())
    },
    // Comentários da equipe (17/12/2026): um arquivo por comentário em comentarios/<licenca>/<obra>/; apagados ao entregar.
    async guardarComentario(caminho: string, c: unknown) {
      const r = await pasta().upload(caminho, new Blob([JSON.stringify(c)], { type: 'application/json' }), { upsert: false, contentType: 'application/json' })
      if (r.error) throw new Error(`comentario upload: ${String((r.error as { message?: string }).message ?? r.error)}`)
    },
    async listarComentarios(prefixo: string) {
      const dir = prefixo.replace(/\/+$/, '')
      const { data, error } = await pasta().list(dir, { limit: 200, sortBy: { column: 'name', order: 'asc' } })
      if (error || !data) return []
      return data.filter((f) => f.name.endsWith('.json')).map((f) => `${dir}/${f.name}`)
    },
    async lerComentario(caminho: string) {
      const { data, error } = await pasta().download(caminho)
      if (error || !data || data.size > 20_000) return null
      return JSON.parse(await data.text())
    },
    async apagarComentarios(caminhos: string[]) {
      if (caminhos.length) await pasta().remove(caminhos)
    },
  }
}

/** Atualização automática do app: mesma pasta e mesmo .exe do instalador, mais o atualizacao.json. Sem configuração: undefined. */
export function criarAtualizacao() {
  const cfg = lerConfigInstalador((nome) => Deno.env.get(nome))
  if (!cfg) return undefined
  const doBucket = (bucket: string) => db().storage.from(bucket)
  // M48: o Mac tem a sua (o .zip do Atlas.app e o atualizacao-mac.json), na mesma pasta privada.
  const estavel = { windows: criarFonteAtualizacaoStorage(cfg, doBucket), mac: criarFonteAtualizacaoStorage({ ...cfg, arquivo: ARQUIVO_ATUALIZACAO_MAC }, doBucket, ARQUIVO_MANIFESTO_MAC) }
  // Canal de teste (revisão geral, 02/12/2026): a versão nova sobe primeiro em teste/ (workflow); scripts/promover-versao.cjs a
  // copia para a raiz (a liberada) depois de algumas horas sem problema.
  const teste = { windows: criarFonteAtualizacaoStorage({ ...cfg, arquivo: `teste/${cfg.arquivo}` }, doBucket, `teste/${ARQUIVO_MANIFESTO}`), mac: criarFonteAtualizacaoStorage({ ...cfg, arquivo: `teste/${ARQUIVO_ATUALIZACAO_MAC}` }, doBucket, `teste/${ARQUIVO_MANIFESTO_MAC}`) }
  return { ...estavel, teste }
}

export function criarInstalador(): { link: (nomeDoDownload: string) => Promise<string | null> } | undefined {
  const cfg = lerConfigInstalador((nome) => Deno.env.get(nome))
  return cfg ? { link: criarLinkInstaladorStorage(cfg, (bucket) => db().storage.from(bucket)) } : undefined
}

// ── E-mail (provedor configurável; padrão Resend) ──
export interface MensagemEmail { para: string; assunto: string; texto: string; html: string }
export type EnviadorEmail = (m: MensagemEmail) => Promise<void>

/** Resend: HTTP POST com RESEND_API_KEY (do usuário). Sem chave ou sem remetente: erro claro, nunca finge envio. */
export const enviadorResend: EnviadorEmail = async (m) => {
  const chave = Deno.env.get('RESEND_API_KEY')
  const de = Deno.env.get('ATLAS_EMAIL_FROM')
  if (!chave) throw new Error('e-mail não configurado: defina RESEND_API_KEY nos segredos do servidor.')
  if (!de) throw new Error('e-mail não configurado: defina ATLAS_EMAIL_FROM (remetente verificado no provedor).')
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: remetentePessoal(de), to: [m.para], subject: m.assunto, text: m.texto, html: m.html }),
  })
  if (!r.ok) throw new Error(`e-mail não enviado: o provedor respondeu ${r.status}.`) // sem corpo/chave no erro
}

let enviador: EnviadorEmail = enviadorResend
/** Troca o provedor de e-mail (ex.: outro serviço) sem mexer no resto. */
export function definirEnviadorEmail(e: EnviadorEmail) { enviador = e }

/** Confirmação do cancelamento (04/12/2026): o que acontece com o que o cliente construiu, por escrito. */
export async function enviarCancelamento(email: string, d: { tipo: 'compra' | 'mensalidade'; nome: string; encerra_em: Date | null; idioma?: 'en' }) {
  const m = montarCancelamento(d)
  await enviador({ para: email, assunto: m.assunto, texto: m.texto, html: m.html })
}

export async function enviarCodigo(email: string, codigo: string, idioma?: 'pt' | 'en') {
  const m = montarCodigoAtivacao({ codigo, idioma })
  await enviador({ para: email, assunto: m.assunto, texto: m.texto, html: m.html })
}

/** Código de entrada (celular/conta): o e-mail do Atlas, não o envio padrão do Supabase Auth. */
export async function enviarCodigoEntrada(email: string, codigo: string, nome?: string) {
  const m = montarCodigoAtivacao({ codigo, nome, finalidade: 'entrada', validade_min: 60 })
  await enviador({ para: email, assunto: m.assunto, texto: m.texto, html: m.html })
}

/** Gera o código de entrada no Supabase Auth com a service_role, SEM mandar e-mail (admin/generate_link, tipo magiclink → email_otp).
 *  Se o login ainda não existe (cortesia ou compra que nunca entrou), cria já confirmado: só chega aqui quem tem licença. */
export async function gerarCodigoEntrada(email: string): Promise<string> {
  const url = Deno.env.get('SUPABASE_URL')
  const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !chave) throw new Error('auth não configurado')
  const h = { Authorization: `Bearer ${chave}`, apikey: chave, 'Content-Type': 'application/json' }
  const gerar = () => fetch(`${url}/auth/v1/admin/generate_link`, { method: 'POST', headers: h, body: JSON.stringify({ type: 'magiclink', email }) })
  let r = await gerar()
  if (!r.ok) {
    const c = await fetch(`${url}/auth/v1/admin/users`, { method: 'POST', headers: h, body: JSON.stringify({ email, email_confirm: true }) })
    if (!c.ok && c.status !== 422) throw new Error(`auth admin users: ${c.status}`)
    r = await gerar()
  }
  if (!r.ok) throw new Error(`auth generate_link: ${r.status}`)
  const j = await r.json()
  const otp = String(j?.email_otp ?? j?.properties?.email_otp ?? '')
  if (!/^\d{6,10}$/.test(otp)) throw new Error('auth generate_link: sem código')
  return otp
}

/** M91: garante o login do representante no Supabase Auth, já confirmado e SEM senha (ele cria a senha pelo "Primeiro acesso").
 *  422 = já existe um login com esse e-mail (por exemplo, ele também é cliente): não é erro. */
export async function criarLoginRepresentante(email: string): Promise<void> {
  const url = Deno.env.get('SUPABASE_URL')
  const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !chave) throw new Error('auth não configurado')
  const c = await fetch(`${url}/auth/v1/admin/users`, { method: 'POST', headers: { Authorization: `Bearer ${chave}`, apikey: chave, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, email_confirm: true }) })
  if (!c.ok && c.status !== 422) throw new Error(`auth admin users: ${c.status}`)
}

/** M92 parte 3: e-mails da conversa marcada (cliente e representante), montados em emails-conversa.ts. */
export async function enviarEmailConversa(para: string, m: { assunto: string; texto: string; html: string }) {
  await enviador({ para, assunto: m.assunto, texto: m.texto, html: m.html })
}

/** Convite do representante (07/12/2026): o e-mail com o link (o token só vai no #, nunca no servidor do site). */
export async function enviarConviteRepresentante(email: string, c: { nome: string; link: string; expira_em: Date; idioma?: 'pt' | 'en' | null; fuso?: string | null }) {
  const { montarEmailConvite } = await import('./representante-convite.ts')
  const m = montarEmailConvite(c)
  await enviador({ para: email, assunto: m.assunto, texto: m.texto, html: m.html })
}

/** Convite aceito: cria o login com a senha que o representante escolheu. Já existe (ele também é cliente)? Troca a senha dele,
 *  porque o convite chegou no e-mail dele (prova que é ele). A senha só passa por aqui, nunca é guardada nem registrada. */
export async function definirSenhaRepresentante(email: string, senha: string): Promise<void> {
  const url = Deno.env.get('SUPABASE_URL')
  const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !chave) throw new Error('auth não configurado')
  const h = { Authorization: `Bearer ${chave}`, apikey: chave, 'Content-Type': 'application/json' }
  const c = await fetch(`${url}/auth/v1/admin/users`, { method: 'POST', headers: h, body: JSON.stringify({ email, password: senha, email_confirm: true }) })
  if (c.ok) return
  if (c.status !== 422) throw new Error(`auth admin users: ${c.status}`)
  // Já existe: acha o id (o link gerado aqui NÃO é enviado a ninguém) e troca a senha.
  const g = await fetch(`${url}/auth/v1/admin/generate_link`, { method: 'POST', headers: h, body: JSON.stringify({ type: 'magiclink', email }) })
  const j = await g.json().catch(() => ({}))
  const id = String(j?.id ?? j?.user?.id ?? '')
  if (!g.ok || !/^[0-9a-f-]{36}$/.test(id)) throw new Error(`auth generate_link: ${g.status}`)
  const u = await fetch(`${url}/auth/v1/admin/users/${id}`, { method: 'PUT', headers: h, body: JSON.stringify({ password: senha, email_confirm: true }) })
  if (!u.ok) throw new Error(`auth admin update: ${u.status}`)
}

export async function enviarAvisoAtraso(email: string, aviso: { n: 1 | 2 | 3; pausa_em: Date; nome: string; idioma?: 'en' }) {
  const m = montarAvisoAtraso(aviso)
  await enviador({ para: email, assunto: m.assunto, texto: m.texto, html: m.html })
}

export async function avisarPagamentoConfirmado(email: string, aviso: { link: string }) {
  const m = montarPagamentoConfirmado(aviso)
  await enviador({ para: email, assunto: m.assunto, texto: m.texto, html: m.html })
}

export async function enviarBoasVindas(email: string, d: { nome: string; empresa: string; ramo: string; token: string; expira_em: Date; idioma?: 'pt' | 'en' }) {
  const base = urlPublica(Deno.env.get('ATLAS_INSTALAR_URL'), 'https://atlas-ia.app.br/instalar')
  // M31: licença em inglês abre a página de instalação em inglês.
  const link = `${base}?t=${encodeURIComponent(d.token)}${d.idioma === 'en' ? '&idioma=en' : ''}`
  const m = montarBoasVindas({ nome: d.nome, empresa: d.empresa, ramo: d.ramo, expira_em: d.expira_em, link_instalacao: link, idioma: d.idioma })
  await enviador({ para: email, assunto: m.assunto, texto: m.texto, html: m.html })
}

/** E-mail da compra corrigido (04/12/2026): avisa o e-mail ANTIGO, sem link e sem o e-mail novo inteiro. */
export async function avisarTrocaDeEmail(antigo: string, novoMascarado: string) {
  const texto = `Olá.\n\nO e-mail de uma compra do Atlas feita com este endereço foi corrigido para ${novoMascarado}, a pedido de quem pagou, logo depois da compra.\n\nDaqui em diante, o acesso e os avisos do Atlas vão para o e-mail novo. Se foi você quem corrigiu, não precisa fazer nada.\n\nSe você não reconhece essa compra, pode ignorar este aviso: este endereço não tem mais nenhuma conta do Atlas.\n\nAtlas`
  await enviador({ para: antigo, assunto: 'O e-mail da sua compra do Atlas foi corrigido', texto, html: `<p>${texto.replace(/\n\n/g, '</p><p>')}</p>` })
}

/** Endereço de instalação de um link de uso único (o mesmo no e-mail da cortesia e no "Copiar link" do painel). */
export function linkInstalar(token: string, idioma?: 'en'): string {
  const base = urlPublica(Deno.env.get('ATLAS_INSTALAR_URL'), 'https://atlas-ia.app.br/instalar')
  return `${base}?t=${encodeURIComponent(token)}${idioma === 'en' ? '&idioma=en' : ''}` // M31: em inglês, a página de instalação em inglês
}

export async function enviarCortesia(email: string, d: { token: string; expira_em: Date; validade_em: Date; nome?: string; idioma?: 'en' }) {
  const m = montarCortesia({ nome: d.nome, validade_em: d.validade_em, link_expira_em: d.expira_em, link: linkInstalar(d.token, d.idioma), idioma: d.idioma })
  await enviador({ para: email, assunto: m.assunto, texto: m.texto, html: m.html })
}

export async function enviarConfirmacaoDegustacao(email: string, d: { token: string; expira_em: Date; dias: number }) {
  const base = urlPublica(Deno.env.get('ATLAS_DEGUSTACAO_URL'), 'https://atlas-ia.app.br/degustacao')
  const m = montarConfirmacaoDegustacao({ dias: d.dias, expira_em: d.expira_em, link: `${base}?t=${encodeURIComponent(d.token)}` })
  await enviador({ para: email, assunto: m.assunto, texto: m.texto, html: m.html })
}

/** M33: canal celular ↔ notebook nas tabelas celular_* (0029). Sempre filtrado pela licença. */
// ── M41: avisos no celular (Web Push) ──
export function criarCanalPush(): CanalPush {
  const t = () => db().from('celular_push')
  return {
    async guardar(l, a) { ok(await t().upsert({ licenca_id: l, endpoint: a.endpoint, p256dh: a.p256dh, auth: a.auth, criada_em: iso(a.criada_em) }, { onConflict: 'licenca_id,endpoint' }), 'push guardar') },
    async listar(l) {
      const r = ok(await t().select('endpoint,p256dh,auth,criada_em').eq('licenca_id', l), 'push listar') as any[]
      return (r ?? []).map((x) => ({ endpoint: x.endpoint, p256dh: x.p256dh, auth: x.auth, criada_em: new Date(x.criada_em) }))
    },
    async apagar(l, endpoint) { ok(await t().delete().eq('licenca_id', l).eq('endpoint', endpoint), 'push apagar') },
  }
}

/** Envia pelo web-push (VAPID). Sem as 3 chaves nos segredos: undefined (as rotas de aviso respondem 503). */
export function criarEnvioPush(publica?: string, privada?: string, assunto?: string): EnvioPush | undefined {
  if (!publica || !privada || !assunto) return undefined
  let lib: any = null
  return async (a, corpo) => {
    if (!lib) { lib = (await import('npm:web-push@3.6.7')).default; lib.setVapidDetails(assunto, publica, privada) }
    try {
      await lib.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, corpo, { TTL: 6 * 3600 })
      return 'ok'
    } catch (e: any) {
      return e && (e.statusCode === 404 || e.statusCode === 410) ? 'fim' : 'erro'
    }
  }
}

export function criarCanalCelular(): CanalCelular {
  const t = (n: string) => db().from(n)
  const pedido = (r: any): Pedido => ({ ...r, dados: r.dados ?? {}, criado_em: new Date(r.criado_em), entregue_em: dt(r.entregue_em) })
  return {
    async sinal(l, agora, ocupado) { ok(await t('celular_sinal').upsert({ licenca_id: l, visto_em: iso(agora), ocupado }), 'celular sinal') },
    async contato(l, agora) { ok(await t('celular_sinal').update({ visto_em: iso(agora) }).eq('licenca_id', l).lt('visto_em', iso(new Date(agora.getTime() - CONTATO_MS))), 'celular contato') },
    async ultimoSinal(l) {
      const r = ok(await t('celular_sinal').select('visto_em,ocupado').eq('licenca_id', l).maybeSingle(), 'celular ultimoSinal') as any
      return r ? { visto_em: new Date(r.visto_em), ocupado: r.ocupado ?? null } : null
    },
    async criarPedido(p) {
      ok(await t('celular_pedidos').insert({ id: p.id, licenca_id: p.licenca_id, tipo: p.tipo, obra_id: p.obra_id, dados: p.dados, estado: p.estado, mensagem: p.mensagem, criado_em: iso(p.criado_em) }), 'celular criarPedido')
    },
    async contarAbertos(l) {
      const r = await t('celular_pedidos').select('id', { count: 'exact', head: true }).eq('licenca_id', l).in('estado', ['pendente', 'entregue'])
      ok(r, 'celular contarAbertos')
      return r.count ?? 0
    },
    async levarPedidos(l, agora, reentregaMs, limite) {
      const linhas = (await rpc('levar_pedidos_celular', { p_licenca: l, p_agora: iso(agora), p_reentrega_ms: reentregaMs, p_limite: limite })) as any[]
      return (linhas ?? []).map(pedido).sort((a, b) => a.criado_em.getTime() - b.criado_em.getTime())
    },
    async tomarPedido(l, id, mensagem, de = 'pendente') {
      const r = ok(await t('celular_pedidos').update({ estado: 'feito', mensagem }).eq('id', id).eq('licenca_id', l).eq('estado', de).select('id'), 'celular tomarPedido') as any[]
      return r.length > 0
    },
    async responder(l, id, estado, mensagem) {
      const r = ok(await t('celular_pedidos').update({ estado, mensagem }).eq('id', id).eq('licenca_id', l).select('id'), 'celular responder') as any[]
      return r.length > 0
    },
    async pedidosRecentes(l, limite) {
      return (await ler(() => t('celular_pedidos').select('id,licenca_id,tipo,obra_id,dados,estado,mensagem,criado_em,entregue_em').eq('licenca_id', l).order('criado_em', { ascending: false }), limite)).map(pedido)
    },
    async salvarProjeto(l, p) {
      const { obra_id, telas_token, atualizado_em, ...dados } = p
      ok(await t('celular_projetos').upsert({ licenca_id: l, obra_id, dados, telas_token, atualizado_em: iso(atualizado_em) }), 'celular salvarProjeto')
    },
    async projetos(l) {
      const linhas = await ler(() => t('celular_projetos').select('obra_id,dados,telas_token,atualizado_em').eq('licenca_id', l).order('atualizado_em', { ascending: false }), 50)
      return linhas.map((r: any) => ({ ...r.dados, obra_id: r.obra_id, telas_token: r.telas_token ?? null, atualizado_em: new Date(r.atualizado_em) }))
    },
    async salvarMomento(l, x) {
      ok(await t('celular_momentos').upsert({ licenca_id: l, obra_id: x.obra_id, dados: x.dados, atualizado_em: iso(x.atualizado_em) }), 'celular salvarMomento')
    },
    async momentos(l) {
      const linhas = await ler(() => t('celular_momentos').select('obra_id,dados,atualizado_em').eq('licenca_id', l).order('atualizado_em', { ascending: false }), 20)
      return linhas.map((r: any) => ({ obra_id: r.obra_id, dados: r.dados ?? {}, atualizado_em: new Date(r.atualizado_em) }))
    },
    // Luiz, 11/12/2026: atividade ao vivo da obra (migration 0061).
    async salvarAtividade(l, x) {
      const r = ok(await t('celular_atividade').upsert({ licenca_id: l, obra_id: x.obra_id, linhas: x.linhas, em: iso(x.em) }, { onConflict: 'licenca_id,obra_id' }).select('assistindo_ate'), 'celular salvarAtividade') as any[]
      const ate = r && r[0] && r[0].assistindo_ate
      return ate ? new Date(ate) : null
    },
    async assistir(l, o, ate) {
      ok(await t('celular_atividade').upsert({ licenca_id: l, obra_id: o, assistindo_ate: iso(ate) }, { onConflict: 'licenca_id,obra_id' }), 'celular assistir')
    },
    async atividades(l) {
      const linhas = await ler(() => t('celular_atividade').select('obra_id,linhas,em').eq('licenca_id', l).not('em', 'is', null).order('em', { ascending: false }), 20)
      return linhas.map((r: any) => ({ obra_id: r.obra_id, linhas: Array.isArray(r.linhas) ? r.linhas : [], em: new Date(r.em) }))
    },
    async podarProjetos(l, vivas, antesDe) {
      // Os ids já passaram por OBRA_RE (letras, números, _ . -); vão entre aspas na lista do filtro.
      const fora = `(${vivas.map((v) => `"${v}"`).join(',')})`
      const saiu = ok(await t('celular_projetos').delete().eq('licenca_id', l).not('obra_id', 'in', fora).lt('atualizado_em', iso(antesDe)).select('obra_id'), 'celular podarProjetos')
      ok(await t('celular_prototipos').delete().eq('licenca_id', l).not('obra_id', 'in', fora).lt('atualizado_em', iso(antesDe)), 'celular podarPrototipos')
      return (saiu ?? []).length
    },
    async salvarPrototipo(l, p) {
      ok(await t('celular_prototipos').upsert({ licenca_id: l, obra_id: p.obra_id, token: p.token, atualizado_em: iso(p.atualizado_em) }), 'celular salvarPrototipo')
    },
    async prototipos(l) {
      const linhas = await ler(() => t('celular_prototipos').select('obra_id,token,atualizado_em').eq('licenca_id', l).order('atualizado_em', { ascending: false }), 60)
      return linhas.map((r: any) => ({ obra_id: r.obra_id, token: r.token, atualizado_em: new Date(r.atualizado_em) }))
    },
    async salvarTeste(l, x) {
      ok(await t('celular_testes').upsert({ licenca_id: l, obra_id: x.obra_id, dados: x.dados, atualizado_em: iso(x.atualizado_em) }), 'celular salvarTeste')
    },
    async testes(l) {
      const linhas = await ler(() => t('celular_testes').select('obra_id,dados,atualizado_em').eq('licenca_id', l).order('atualizado_em', { ascending: false }), 20)
      return linhas.map((r: any) => ({ obra_id: r.obra_id, dados: r.dados ?? {}, atualizado_em: new Date(r.atualizado_em) }))
    },
    async guardarReferencia(id, r) { ok(await t('celular_referencias').insert({ id, licenca_id: r.licenca_id, imagem: r.imagem, criada_em: iso(r.criada_em) }), 'celular guardarReferencia') },
    async contarReferencias(l) {
      const r = await t('celular_referencias').select('id', { count: 'exact', head: true }).eq('licenca_id', l)
      ok(r, 'celular contarReferencias')
      return r.count ?? 0
    },
    async tirarReferencia(l, id) {
      const r = ok(await t('celular_referencias').delete().eq('id', id).eq('licenca_id', l).select('licenca_id,imagem,criada_em'), 'celular tirarReferencia') as any[]
      return r[0] ? { licenca_id: r[0].licenca_id, imagem: r[0].imagem, criada_em: new Date(r[0].criada_em) } : null
    },
    async referenciaExiste(l, id) {
      const r = ok(await t('celular_referencias').select('id').eq('id', id).eq('licenca_id', l).maybeSingle(), 'celular referenciaExiste')
      return !!r
    },
  }
}

/** M47: o arquivo do Mac (.dmg) na mesma pasta privada. Liga com ATLAS_INSTALADOR_MAC_ARQUIVO; sem ele a página diz que a versão
 *  para Mac ainda não está disponível (e oferece a do Windows). */
export function criarInstaladorMac(): { link: (nomeDoDownload: string) => Promise<string | null> } | undefined {
  const cfg = lerConfigInstalador((nome) => (nome === 'ATLAS_INSTALADOR_ARQUIVO' ? Deno.env.get('ATLAS_INSTALADOR_MAC_ARQUIVO') : Deno.env.get(nome)))
  return cfg ? { link: criarLinkInstaladorStorage(cfg, (bucket) => db().storage.from(bucket)) } : undefined
}

/** M96: a vez da obra (tabela obra_vez). `trocar` é comparar-e-trocar num comando só: o update/delete só acontece se a linha ainda
 *  for igual à lida; o insert falha se outro lado inseriu antes (chave primária). Assim os dois lados nunca pegam a obra juntos. */
export function criarCanalVez(): CanalVez {
  const t = () => db().from('obra_vez')
  const da = (r: any): Vez => ({ lugar: r.lugar, desde: new Date(r.desde), batida: new Date(r.batida), devolver: !!r.devolver })
  const linha = (v: Vez) => ({ lugar: v.lugar, desde: iso(v.desde), batida: iso(v.batida), devolver: v.devolver })
  const onde = (q: any, l: string, o: string, v: Vez) => q.eq('licenca_id', l).eq('obra_id', o).eq('lugar', v.lugar).eq('desde', iso(v.desde)).eq('batida', iso(v.batida)).eq('devolver', v.devolver)
  return {
    async ler(l, o) {
      const r = ok(await t().select('lugar,desde,batida,devolver').eq('licenca_id', l).eq('obra_id', o).maybeSingle(), 'vez ler') as any
      return r ? da(r) : null
    },
    async trocar(l, o, antes, depois) {
      if (!antes && !depois) return true
      if (!antes) {
        const r = await t().insert({ licenca_id: l, obra_id: o, ...linha(depois!) })
        if (r.error?.code === '23505') return false
        ok(r, 'vez inserir'); return true
      }
      const q = depois ? onde(t().update(linha(depois)), l, o, antes) : onde(t().delete(), l, o, antes)
      const r = ok(await q.select('obra_id'), 'vez trocar') as any[]
      return r.length > 0
    },
    async sumidas(desde, ate) {
      const r = ok(await t().select('licenca_id,obra_id').eq('lugar', 'computador').gte('batida', iso(desde)).lt('batida', iso(ate)).limit(500), 'vez sumidas') as any[]
      return (r ?? []).map((x) => ({ licencaId: x.licenca_id, obraId: x.obra_id }))
    },
  }
}

/** M96: obras com a nuvem ligada (tabela nuvem_obras). Ligar de novo substitui a linha (e a chave velha para de valer). */
export function criarCanalNuvem(): CanalNuvem {
  const t = () => db().from('nuvem_obras')
  const COLS = 'licenca_id,obra_id,repo,chave_hash,ligada_em,obra_celular,minutos_sobrando,minutos_total,minutos_em,minutos_estimado,renova_em,escolha,abrindo,aberto_ate,aberto_bloqueio,pausada'
  const de = (x: any) => ({ ...x, ligada_em: new Date(x.ligada_em), minutos_em: x.minutos_em ? new Date(x.minutos_em) : null, aberto_ate: x.aberto_ate ? new Date(x.aberto_ate) : null })
  return {
    async guardar(o) {
      ok(await t().upsert({ licenca_id: o.licenca_id, obra_id: o.obra_id, repo: o.repo, chave_hash: o.chave_hash, ligada_em: iso(o.ligada_em), obra_celular: o.obra_celular ?? null, ...(o.pausada ? { pausada: true } : {}) }, { onConflict: 'licenca_id,obra_id' }), 'nuvem guardar')
    },
    async porChave(h) {
      const r = ok(await t().select(COLS).eq('chave_hash', h).maybeSingle(), 'nuvem porChave') as any
      return r ? de(r) : null
    },
    async daLicenca(l) {
      const r = ok(await t().select(COLS).eq('licenca_id', l).limit(200), 'nuvem daLicenca') as any[]
      return r.map(de)
    },
    async todas() {
      const r = ok(await t().select(COLS).not('obra_celular', 'is', null).eq('pausada', false).limit(1000), 'nuvem todas') as any[]
      return r.map(de)
    },
    async porObraCelular(l, oc) {
      const r = ok(await t().select(COLS).eq('licenca_id', l).eq('obra_celular', oc).order('ligada_em', { ascending: false }).limit(1).maybeSingle(), 'nuvem porObraCelular') as any
      return r ? de(r) : null
    },
    async atualizar(l, id, campos) {
      const linha: Record<string, unknown> = { ...campos }
      for (const k of ['minutos_em', 'aberto_ate'] as const) if (k in campos) linha[k] = campos[k] ? iso(campos[k] as Date) : null
      const r = ok(await t().update(linha).eq('licenca_id', l).eq('obra_id', id).select('obra_id'), 'nuvem atualizar') as any[]
      return r.length > 0
    },
  }
}

/** M96: o app do Atlas no GitHub. Só existe com os três segredos criados pelo Luiz; sem eles, as rotas da nuvem respondem 503. */
export function lerAppGithub(): AppGithub | undefined {
  const id = Deno.env.get('ATLAS_GITHUB_APP_ID'); const nome = Deno.env.get('ATLAS_GITHUB_APP_NOME'); const chave = Deno.env.get('ATLAS_GITHUB_APP_CHAVE')
  return id && nome && chave ? { id, nome, chave } : undefined
}
