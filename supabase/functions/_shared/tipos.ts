// Tipos do domínio de licenças (espelham supabase/migrations/0001).
export type StatusLicenca = 'ativa' | 'atrasada' | 'pausada' | 'cancelada'
export type Finalidade = 'ativacao' | 'troca'

export interface Cliente {
  id: string
  email_compra: string
  nome_tratamento: string
  // M4 (cadastro pós-pagamento). Opcionais para não quebrar quem monta clientes sem cadastro.
  empresa?: string | null
  ramo?: string | null
  /** Quando as 4 respostas foram gravadas (nulo = cadastro ainda não feito). */
  cadastro_em?: Date | null
  /** M6: usuário do Supabase Auth ligado a este cliente (login do portal). Nunca sai para o navegador. */
  auth_user_id?: string | null
  /** LGPD: quando a conta foi excluída (dados pessoais anonimizados). */
  excluido_em?: Date | null
  /** Cidade e UF que o cliente informou no cadastro (0026). Nunca derivadas de IP. Nulos em cadastros antigos. */
  cidade?: string | null
  uf?: string | null
  /** País (sigla de 2 letras) da cidade (0063, Luiz 11/12/2026). 'BR' quando tem estado; fora do Brasil, sem estado. */
  pais?: string | null
  /** M89 (0052): de qual representante é este cliente; o código que chegou com a compra; como foi ligado e quando. */
  representante_id?: string | null
  representante_codigo?: string | null
  representante_origem?: 'link' | 'manual' | null
  representante_ligado_em?: Date | null
  /** Cliente fictício de teste (Luiz, 13/12/2026): só aparece no painel do representante dele; fora dos números do admin. */
  teste?: boolean
}
export type SituacaoRepresentante = 'ativo' | 'suspenso' | 'desligado'
/** M89: quem vende o Atlas. `percentual_saida` = faixa do dia do desligamento (vale pelos 12 meses seguintes). */
export interface Representante {
  id: string
  nome: string
  cidade: string | null
  uf: string | null
  email: string
  telefone: string | null
  codigo: string
  situacao: SituacaoRepresentante
  criado_em: Date
  suspenso_em: Date | null
  desligado_em: Date | null
  percentual_saida: number | null
  // Convite (07/12/2026): enquanto pendente, o link de venda não leva venda para a carteira. Só o resumo do token é guardado.
  convite_pendente?: boolean
  convite_hash?: string | null
  convite_expira_em?: Date | null
  contrato_versao?: string | null
  contrato_aceito_em?: Date | null
  // M92 — Agenda (12/12/2026): dias e horas em que atende, "Estou disponível agora" (até quando) e a vez na fila.
  horarios?: HorariosRep | null
  /** Metas do mês que o representante se dá (Luiz, 13/12/2026). null = sem meta. */
  metas?: MetasRep | null
  /** M157 (Luiz, 13/12/2026): o idioma dos e-mails e do painel dele, e o fuso dos horários (IANA; null = Brasília). */
  idioma?: 'pt' | 'en' | null
  fuso?: string | null
  /** Modelos de mensagem que ele reusa no WhatsApp e no e-mail (Luiz, 13/12/2026). null = ainda não mexeu (a tela mostra os prontos). */
  modelos?: ModeloMensagem[] | null
  disponivel_ate?: Date | null
  ultima_conversa_em?: Date | null
  /** M92 parte 3 (13/12/2026): link fixo da sala de vídeo (as até 3 pessoas do horário entram juntas). Sem sala, não recebe conversa pelo site. */
  sala_video?: string | null
}
/** M92: os dias da semana (0 = domingo … 6 = sábado) e o horário de atendimento, no horário de Brasília ("HH:MM"). */
export interface MetasRep { receita: number | null; clientes: number | null; reunioes: number | null }
export interface ModeloMensagem { id: string; titulo: string; texto: string }
export interface HorariosRep { dias: number[]; inicio: string; fim: string; pausas?: Array<{ das: string; ate: string }> }
/** M92: horário travado pelo representante (nunca é oferecido). */
/** Luiz, 13/12/2026 (12h48): o motivo é dele (almoço, treino, médico…), até 60 letras; o site nunca mostra. */
export interface TravaRep { id: string; representante_id: string; inicio: Date; fim: Date; criado_em: Date; motivo?: string | null }
/** M92/M93: o que o cliente contou antes da conversa (tudo opcional). */
export interface ResumoConversa { negocio?: string; quer?: string; hoje?: string; quem_usa?: string; nao_pode_faltar?: string }
export type SituacaoConversa = 'marcada' | 'cancelada' | 'sem_representante'
/** M92/M93: conversa marcada pelo site com um representante (uma pessoa). */
export interface ConversaMarcada {
  id: string
  representante_id: string | null
  inicio: Date
  fim: Date
  nome: string
  email: string
  whatsapp: string
  cidade: string | null
  uf: string | null
  resumo: ResumoConversa | null
  situacao: SituacaoConversa
  contato_id: string | null
  negocio_id: string | null
  criado_em: Date
  /** Hash do link do e-mail do cliente (trocar ou desmarcar). O token em si nunca é guardado. */
  token_hash?: string | null
  lembrete_1d_em?: Date | null
  lembrete_1h_em?: Date | null
  /** Idioma e fuso (IANA) de quem marcou: os e-mails saem nesse idioma e nesse horário. */
  idioma?: 'pt' | 'en'
  fuso?: string | null
}
// ── M91 parte 2: CRM do representante (0054), aproveitando o Pipeflow CRM do Luiz ──
export type SituacaoContatoRep = 'novo' | 'em_contato' | 'convertido' | 'perdido'
export interface ContatoRep {
  id: string
  representante_id: string
  nome: string
  email: string | null
  telefone: string | null
  empresa: string | null
  cargo: string | null
  cidade: string | null
  uf: string | null
  situacao: SituacaoContatoRep
  origem: 'manual' | 'site'
  criado_em: Date
}
export type EtapaNegocioRep = 'novo' | 'conversa_marcada' | 'conversando' | 'proposta' | 'negociacao' | 'ganho' | 'perdido'
export interface NegocioRep {
  id: string
  representante_id: string
  contato_id: string | null
  titulo: string
  valor: number
  etapa: EtapaNegocioRep
  /** AAAA-MM-DD, ou nulo. */
  prazo: string | null
  /** Ordem dentro da coluna (número com casas: média dos vizinhos ao soltar). */
  posicao: number
  criado_em: Date
  /** Análises (13/12/2026): quando chegou pela primeira vez em cada coluna (ISO). */
  etapas_em: Partial<Record<EtapaNegocioRep, string>>
}
export type TipoAtividadeRep = 'ligacao' | 'whatsapp' | 'email' | 'reuniao' | 'nota'
export interface AtividadeRep {
  id: string
  representante_id: string
  contato_id: string
  tipo: TipoAtividadeRep
  descricao: string
  ocorreu_em: Date
  /** Anotação resolvida (Luiz, 13/12/2026): fica em "Arquivadas"; null = ativa. */
  arquivada_em?: Date | null
}
export interface Licenca {
  id: string
  cliente_id: string
  status: StatusLicenca
  pausa_prevista_em: Date | null
  troca_liberada_em: Date | null
  // M3 (pagamento). Opcionais para não quebrar quem monta licenças sem cobrança.
  /** Quando a implantação foi paga (início dos 7 dias de arrependimento). */
  comprada_em?: Date | null
  /** Quantos avisos de atraso já foram enviados no ciclo atual (0 a 3). */
  avisos_atraso?: number
  conta_gateway_id?: string | null
  gateway_cliente_ref?: string | null
  gateway_assinatura_ref?: string | null
  /** Bloqueio pelo admin (0050, contra pirataria): com data = o Atlas deste cliente nega até o admin desbloquear. Não mexe em cobrança. */
  bloqueada_em?: Date | null
  bloqueio_motivo?: string | null
  /** Mensalidade cancelada: a licença segue até aqui e então vira 'cancelada'. */
  mensalidade_encerra_em?: Date | null
  /** Cortesia manual do gestor. Ausente = 'paga' (caminho de sempre). */
  tipo?: 'paga' | 'cortesia'
  /** 'degustacao' = teste grátis self-service (1 por computador na ativação). Ausente/nulo = compra ou cortesia manual do gestor. */
  origem?: 'degustacao' | null
  /** Cortesia: até quando vale (obrigatório nela). Nulo = sem prazo. */
  validade_em?: Date | null
  /** Quando o cancelamento foi pedido/ocorreu (0027). Nulo = nunca ou antes da migration. Alimenta "Cancelamentos no mês" do painel. */
  cancelada_em?: Date | null
  /** M31 (0034): idioma da licença, decidido na compra e fixo depois. Ausente = 'pt'. */
  idioma?: 'pt' | 'en'
  /** Planos (0040, Luiz 28/11/2026): ausente = 'start'. */
  plano?: 'start' | 'team' | 'master'
  /** Ausente = 'mensal'. */
  ciclo?: 'mensal' | 'anual'
  /** Fictício de teste (Luiz, 13/12/2026): fora das listas, a não ser com { comTeste: true }. */
  teste?: boolean
}
/** M81: descer de plano vale no fim do ciclo pago. `desligar` = ativações que o dono escolheu desligar no dia (ids). */
export interface TrocaPlanoPendente {
  plano: 'start' | 'team' | 'master'
  ciclo: 'mensal' | 'anual'
  em: Date
  desligar: string[]
  /** Id da agenda no gateway (sub_sched_). Nunca sai do servidor. */
  agenda_ref: string
}
export interface Ativacao {
  id: string
  licenca_id: string
  computador_hash: string
  /** sha256 do segredo da ativação (device token). O segredo em si nunca é guardado. */
  token_hash: string | null
  ativo: boolean
  ativado_em: Date
  desativado_em: Date | null
}
export type TipoPagamento = 'implantacao' | 'mensalidade'
export type StatusPagamento = 'pendente' | 'pago' | 'falhou' | 'estornado'
export interface Pagamento {
  licenca_id: string
  /** Conta do cliente dona deste pagamento. A chave natural é (conta_gateway_id, gateway_ref). */
  conta_gateway_id: string
  tipo: TipoPagamento
  valor: number
  status: StatusPagamento
  /** Referência do gateway DO CLIENTE (pi_… da implantação, in_… da fatura). Nunca dados de cartão. */
  gateway_ref: string
  /** payment_intent usado para estornar (fatura → pi_…). */
  gateway_pi: string | null
  pago_em: Date | null
  /** M90 (0053): quanto o meio de pagamento cobrou neste pagamento, em reais. Nulo/ausente = ainda não lida. */
  taxa_gateway?: number | null
  /** App pronto comprado na prateleira (M32). Ausente/nulo = implantação do zero ou mensalidade. */
  segmento?: string | null
  /** Fictício de teste (Luiz, 13/12/2026): fora das listas, a não ser com { comTeste: true }. */
  teste?: boolean
}
/** Conta de pagamento do cliente. Guarda só a REFERÊNCIA dos segredos (nome no cofre/ambiente), nunca o valor. */
export interface ContaGateway {
  id: string
  conta_stripe_id: string
  segredo_ref: string
  modo: 'teste' | 'ao_vivo'
  /** Origem https do site do cliente para onde a Stripe devolve o comprador (nunca vem da requisição). */
  base_retorno?: string | null
  /** M158: de qual meio de pagamento é a conta. Ausente = 'stripe' (as contas de antes). */
  gateway?: 'stripe' | 'asaas'
}
/** Condição do UPDATE condicional da licença (todas as informadas valem juntas, como um WHERE ... AND ...). */
export interface CondicaoLicenca {
  status?: StatusLicenca
  status_diferente?: StatusLicenca
  avisos_atraso?: number
  /** pausa_prevista_em <= este instante */
  pausa_prevista_ate?: Date
  /** mensalidade_encerra_em <= este instante */
  encerra_ate?: Date
}
export interface NovaCompra {
  email: string
  nome: string
  valor: number
  conta_gateway_id: string
  gateway_cliente_ref: string | null
  agora: Date
}
export interface Troca { licenca_id: string; de_hash: string; /** nulo = computador liberado pelo portal, ainda sem o novo ativado */ para_hash: string | null; feita_em: Date; por_admin: boolean }
/** Sessão do Stripe Checkout (prova da compra). O id `cs_…` é impossível de adivinhar e só volta ao comprador na URL de sucesso. */
export interface SessaoCheckout { conta_gateway_id: string; sessao_id: string; email: string; paga: boolean }
export interface Link { id: string; cliente_id: string; token_hash: string; expira_em: Date; usado_em: Date | null }
export interface Codigo { id: string; cliente_id: string; finalidade: Finalidade; codigo_hash: string; tentativas: number; expira_em: Date; usado_em: Date | null }
export interface Entrega { licenca_id: string; obra_id: string; marca_dagua: string; baixado_em: Date }
export type EstadoObra = 'construindo' | 'pausada' | 'aguardando_aprovacao' | 'pronta' | 'no_ar'

/** Resumo de uma obra (M30 relay). Nunca código, caminho de arquivo nem segredo. */
export interface StatusObraLinha {
  obra_id: string
  nome: string
  segmento: string | null
  etapa_atual_numero: number
  etapa_atual_rotulo: string
  total_etapas: number
  percentual: number
  estado: EstadoObra
  ativa_agora: boolean
  ultima_noticia: string
  ultima_noticia_em: Date
}

/** Personalização do app pronto (M32 b). Cores sempre #RRGGBB. */
export interface Personalizacao {
  nome_negocio: string
  logo_url: string | null
  cor_principal: string
  cor_apoio: string
}

export interface Ocorrencia {
  cliente_id: string | null
  tipo: string
  descricao: string
  /** M7: quem causou (e-mail do admin nas ações do painel; nulo = o próprio sistema). */
  autor?: string | null
  /** M7: já nasce resolvida (registro de auditoria que não precisa de atenção). Padrão: aberta. */
  resolvida?: boolean
  criada_em?: Date
  /** Bloco C: identifica "o mesmo alerta". Só pode haver 1 ocorrência ABERTA por chave (índice único parcial); repetida = ignorada. */
  chave?: string | null
}
/** M7: ocorrencias_admin como o painel lê. */
export interface OcorrenciaAdmin {
  id: string
  cliente_id: string | null
  tipo: string
  descricao: string
  autor: string | null
  resolvida: boolean
  criada_em: Date
  resolvida_por: string | null
  resolvida_em: Date | null
  chave?: string | null
}

/** Liberação pelo portal: desativa o computador atual sem ativar outro (o novo ativa depois, pelo link). */
export interface LiberacaoAtomica {
  licenca_id: string
  ativacao_atual_id: string
  de_hash: string
  quando: Date
  por_admin: boolean
  intervalo_ms: number
}

export interface TrocaAtomica {
  licenca_id: string
  ativacao_atual_id: string
  de_hash: string
  para_hash: string
  token_hash: string
  quando: Date
  por_admin: boolean
  /** 0 quando por_admin (override ignora o limite). */
  intervalo_ms: number
  /** HMAC do computador novo, só quando a licença é teste grátis (cortesia + origem degustacao): a RPC confere/grava o ledger. */
  dispositivo_hmac?: string | null
}

// Porta de acesso aos dados. Produção: adaptador Supabase (etapa /entregar). Testes: memória.
export interface Store {
  clientePorEmail(email: string): Promise<Cliente | null>
  licencaDoCliente(clienteId: string): Promise<Licenca | null>
  licencaPorId(id: string): Promise<Licenca | null>
  /** Canal de teste (revisão geral, 02/12/2026): a licença recebe as versões novas antes de todos. Falha = trate como false. */
  canalTeste?(licencaId: string): Promise<boolean>
  definirCanalTeste?(licencaId: string, ligado: boolean): Promise<void>
  /** Ids das licenças no canal de teste. */
  licencasNoCanalTeste?(): Promise<string[]>
  salvarLicenca(l: Licenca): Promise<void>
  /** Atômico: UPDATE licencas SET <campos de `set`> WHERE id AND <cond>. false = 0 linhas (outro processo mudou antes). */
  atualizarLicencaSe(id: string, set: Partial<Omit<Licenca, 'id' | 'cliente_id'>>, cond: CondicaoLicenca): Promise<boolean>
  inserirLink(l: Omit<Link, 'id' | 'usado_em'>): Promise<void>
  linkPorHash(hash: string): Promise<Link | null>
  /** Atômico: UPDATE ... WHERE usado_em IS NULL. false = já usado. */
  consumirLink(id: string, quando: Date): Promise<boolean>
  /** Emite código novo e invalida (usado_em) os abertos anteriores do mesmo cliente+finalidade, numa transação. */
  inserirCodigo(c: Omit<Codigo, 'id' | 'tentativas' | 'usado_em'>, agora: Date): Promise<void>
  codigoAberto(clienteId: string, f: Finalidade): Promise<Codigo | null>
  /** Atômico: tentativas+1 WHERE id AND usado_em IS NULL AND tentativas < max AND expira_em > agora. null = 0 linhas. */
  incrementarTentativa(id: string, max: number, agora: Date): Promise<Codigo | null>
  /** Atômico: usado_em=agora WHERE id AND usado_em IS NULL AND tentativas <= max AND expira_em > agora. false = 0 linhas. */
  consumirCodigo(id: string, max: number, agora: Date): Promise<boolean>
  /** Atômico: registra o evento só se houver menos de `max` na janela. false = limite atingido. */
  tentarEvento(chave: string, max: number, janelaMs: number, agora: Date): Promise<boolean>
  limparEventos(chave: string): Promise<void>
  ativacaoAtiva(licencaId: string): Promise<Ativacao | null>
  /** Planos (0041): Team e Master têm mais de um computador ativo. A ativação ativa DESTE computador. */
  ativacaoDoComputador(licencaId: string, computadorHash: string): Promise<Ativacao | null>
  /** Todas as ativações ativas da licença (o limite do plano conta estas). */
  ativacoesAtivas(licencaId: string): Promise<Ativacao[]>
  inserirAtivacao(licencaId: string, hash: string, quando: Date, tokenHash: string, limite?: number): Promise<boolean>
  /** Este computador já ativou (ativa ou não) OUTRA licença de degustação? Base do freio "1 degustação por computador". */
  /** Ledger durável (degustacoes_dispositivos, 0019): outro teste já usou este computador? Recebe o HMAC, nunca o hash cru. Sobrevive ao excluir-conta. */
  computadorJaTestou(dispositivoHmac: string, licencaIdAtual: string): Promise<boolean>
  /** Grava o computador no ledger (atômico). false = outro teste já é dono dele. */
  registrarDispositivoTeste(dispositivoHmac: string, licencaId: string, quando: Date): Promise<boolean>
  rotacionarToken(ativacaoId: string, tokenHash: string): Promise<void>
  /** RPC transacional: desativa a atual + insere a nova + registra a troca (+ zera o override). false = a atual mudou/limite. */
  trocarAtivacao(p: TrocaAtomica): Promise<boolean>
  trocasDa(licencaId: string): Promise<Troca[]>
  /** RPC transacional (liberar_computador): desativa a atual e registra a troca (para_hash nulo). Mesmas regras de limite/override de trocarAtivacao. */
  liberarAtivacao(p: LiberacaoAtomica): Promise<boolean>
  inserirEntrega(e: Entrega): Promise<void>
  inserirOcorrencia(o: Ocorrencia): Promise<void>

  // ── M30: relay do status das obras ──
  /** RPC substituir_status_obras (0022): atômico; o conjunto da licença passa a ser exatamente `obras` (upsert + remove as que sumiram). */
  substituirStatusObras(licencaId: string, obras: StatusObraLinha[], agora: Date): Promise<void>
  /** SELECT status_obras WHERE licenca_id (sempre filtrado pela licença do dono). */
  statusObrasDaLicenca(licencaId: string): Promise<StatusObraLinha[]>
  /** Carteira (13/12/2026): o último sinal das obras e quantas obras cada licença tem (uso do Atlas). */
  usoDasLicencas(ids: string[]): Promise<Map<string, { ultimo: Date | null; obras: number }>>

  // ── M32 (b): personalização do app pronto, uma por licença ──
  /** UPSERT personalizacao_app (0024) pela licença. */
  salvarPersonalizacao(licencaId: string, p: Personalizacao, agora: Date): Promise<void>
  /** SELECT personalizacao_app WHERE licenca_id (sempre pela licença do dono). */
  personalizacaoDaLicenca(licencaId: string): Promise<Personalizacao | null>

  // ── M3: pagamento (a conta Stripe é do cliente; aqui só ficam referências) ──
  contaGateway(id: string): Promise<ContaGateway | null>
  /** Atômico (INSERT ... ON CONFLICT DO NOTHING). false = evento já visto (idempotência do webhook). */
  registrarEventoGateway(contaId: string, eventoId: string): Promise<boolean>
  /** Desfaz o registro quando o processamento falhou, para o gateway poder reenviar. */
  liberarEventoGateway(contaId: string, eventoId: string): Promise<void>
  licencaPorGateway(contaId: string, ref: { cliente?: string | null; assinatura?: string | null }): Promise<Licenca | null>
  /** Cria cliente+licença da compra paga; se o e-mail já tem licença, devolve a existente (idempotente). */
  criarCompra(c: NovaCompra): Promise<{ licenca: Licenca; nova: boolean }>
  /** M31: grava o idioma da licença (só na compra em dólar). */
  definirIdiomaLicenca(licencaId: string, idioma: 'pt' | 'en'): Promise<void>
  /** Planos (0040): grava o plano e o ciclo da licença (na contratação e quando ele troca de plano). */
  definirPlanoLicenca(licencaId: string, plano: 'start' | 'team' | 'master', ciclo: 'mensal' | 'anual'): Promise<void>
  /** M81 (0044): troca de plano agendada para o fim do ciclo pago (descer de plano). null = nenhuma. */
  trocaPlanoPendente(licencaId: string): Promise<TrocaPlanoPendente | null>
  definirTrocaPlanoPendente(licencaId: string, t: TrocaPlanoPendente | null): Promise<void>
  /** Lido à parte (como o idioma): sem a coluna (antes da 0040) = start mensal. */
  planoDaLicenca(licencaId: string): Promise<{ plano: 'start' | 'team' | 'master'; ciclo: 'mensal' | 'anual' }>
  /** M31: idioma da licença ('pt' quando não houver). */
  idiomaDaLicenca(licencaId: string): Promise<'pt' | 'en'>
  /** Regra B (0043): registra a obra publicada; devolve a chave que já existia para (licença, obra) ou grava a nova. */
  registrarObraPublicada(licencaId: string, obraId: string, chaveNova: string, agora: Date): Promise<string>
  /** Regra B (0043): a licença dona da chave (null = chave desconhecida). */
  licencaDaObraPublicada(chave: string): Promise<string | null>
  /** M82 (0042): apps prontos da licença (comprados ou inclusos no anual). */
  appsProntosDaLicenca(licencaId: string): Promise<AppProntoDaLicenca[]>
  /** INSERT ... ON CONFLICT (licenca_id, segmento) DO NOTHING. false = a licença já tem esse app. */
  registrarAppPronto(a: AppProntoDaLicenca & { licenca_id: string; sessao_ref: string | null }, agora: Date): Promise<boolean>
  /** Upsert atômico por (conta_gateway_id, gateway_ref), condicional a status <> 'estornado' (estorno nunca é sobrescrito).
   *  Devolve o status anterior lido na própria operação (null = não existia; 'estornado' = nada foi aplicado). */
  gravarPagamento(p: Pagamento): Promise<StatusPagamento | null>
  pagamentoPorRef(contaId: string, ref: string): Promise<Pagamento | null>
  pagamentosPorPi(contaId: string, pi: string): Promise<Pagamento[]>
  pagamentosDa(licencaId: string): Promise<Pagamento[]>
  atualizarStatusPagamento(contaId: string, ref: string, status: StatusPagamento): Promise<void>
  /** M90: UPDATE pagamentos SET taxa_gateway WHERE (conta_gateway_id, gateway_ref). Não mexe em mais nada. */
  gravarTaxaPagamento(contaId: string, ref: string, taxa: number): Promise<void>
  licencasAtrasadas(): Promise<Licenca[]>
  /** Mensalidade cancelada cujo período pago já acabou (mensalidade_encerra_em <= agora) e ainda não 'cancelada'. */
  licencasEncerramentoVencido(agora: Date): Promise<Licenca[]>
  clientePorId(id: string): Promise<Cliente | null>
  /** RPC criar_cortesia (0013): acha/cria o cliente e cria/renova a licença de cortesia. 'ja_tem_paga' = nada foi alterado. */
  criarCortesia(c: { email: string; nome: string; validade_em: Date; agora: Date }): Promise<{ resultado: 'criada' | 'atualizada' | 'ja_tem_paga'; licenca: Licenca }>

  // ── Bloco B: degustação self-service (0016) ──
  /** config_degustacao (1 linha). Nasce desligada. */
  configDegustacao(): Promise<ConfigDegustacao>
  /** Só o painel admin chama. `dias` ausente = mantém. */
  definirConfigDegustacao(c: { ativa: boolean; dias?: number; por: string; agora: Date }): Promise<ConfigDegustacao>
  /** dominios_bloqueados (lista extensível, além da lista base em código). `dominio` já em minúsculas. */
  dominioBloqueado(dominio: string): Promise<boolean>
  /** RPC pedir_degustacao: grava/renova o pedido PENDENTE (não cria licença). 'ja_usada' = esse e-mail normalizado já confirmou. */
  pedirDegustacao(p: { email: string; email_hash: string; token_hash: string; ip: string; expira_em: Date; agora: Date }): Promise<'criado' | 'reenviado' | 'ja_usada'>
  /** RPC limpar_ips_degustacao (0017): zera o ip de pedidos com mais de `dias` dias. Devolve quantas linhas. */
  limparIpsDegustacao(agora: Date, dias: number): Promise<number>
  /** dominios_bloqueados (bloco C): lista, adiciona (false = já existia) e remove (false = não existia). `dominio` já normalizado. */
  listarDominiosBloqueados(): Promise<Array<{ dominio: string; motivo: string; criado_em: Date }>>
  adicionarDominioBloqueado(dominio: string, motivo: string, agora: Date): Promise<boolean>
  removerDominioBloqueado(dominio: string): Promise<boolean>
  /** RPC auditar_degustacao (0020): varre a atividade desde `desde`, abre ocorrências 'auditoria_degustacao' (sem repetir alerta aberto). Devolve quantas NOVAS. */
  auditarDegustacao(agora: Date, desde: Date): Promise<number>
  /** RPC registrar_barrada_dispositivo (0020): conta uma tentativa barrada do computador (HMAC) que já usou outro teste. */
  registrarBarradaDispositivo(hmac: string, quando: Date): Promise<void>
  /** RPC criar_degustacao: o token confirmado vira licença de teste (cortesia), com o mesmo lock por e-mail de criar_compra/criar_cortesia. */
  criarDegustacao(p: { token_hash: string; dias: number; agora: Date }): Promise<{ resultado: 'criada' | 'token_invalido' | 'expirada' | 'ja_usada' | 'ja_tem_licenca'; email?: string; licenca?: Licenca }>

  // ── M6: portal do cliente (login próprio via Supabase Auth) ──
  clientePorAuthUser(authUserId: string): Promise<Cliente | null>
  /** Atômico: UPDATE clientes SET auth_user_id WHERE id AND auth_user_id IS NULL. false = já ligado a alguém. */
  vincularAuthUser(clienteId: string, authUserId: string): Promise<boolean>

  // ── M4: cadastro pós-pagamento ──
  /** Atômico: UPDATE clientes SET nome_tratamento, empresa, ramo, cadastro_em WHERE id AND cadastro_em IS NULL. false = já cadastrado. */
  /** Cidade e estado do cliente que ainda não tinha (Luiz, 11/12/2026). Só grava se a cidade estiver vazia. */
  salvarCidade(clienteId: string, cidade: string, uf: string | null, pais: string): Promise<boolean>
  salvarCadastro(clienteId: string, c: { nome: string; empresa: string; ramo: string; cidade?: string | null; uf?: string | null }, quando: Date): Promise<boolean>
  /** Guarda a sessão do checkout criada (ainda não paga). Idempotente. */
  registrarSessao(contaId: string, sessaoId: string, email: string): Promise<void>
  /** Marca a sessão como paga (upsert: cria se o webhook chegar sem registro prévio). */
  marcarSessaoPaga(contaId: string, sessaoId: string, email: string): Promise<void>
  sessaoPorId(sessaoId: string): Promise<SessaoCheckout | null>
  /** "Pagamento confirmado: falta um passo" (15/12/2026): agenda o aviso da sessão para depois de `apos` (só a 1ª vez). */
  agendarAvisoCompra(sessaoId: string, link: string, apos: Date): Promise<void>
  /** Avisos agendados que já venceram e ainda não saíram. */
  avisosCompraVencidos(agora: Date): Promise<Array<{ sessao_id: string; email: string; link: string }>>
  marcarAvisoCompra(sessaoId: string, quando: Date): Promise<void>
  /** E-mail da compra digitado errado (04/12/2026): a conta, a sessão da compra e o aceite dos termos passam para o e-mail novo.
   *  false = o e-mail novo já é de outro cliente (nada muda). */
  trocarEmailDoCliente(clienteId: string, sessaoId: string, novo: string): Promise<boolean>
  /** LGPD: grava o aceite dos Termos/Política (versão + quando) para o e-mail da compra. Falhou = lança (a compra não segue sem o registro). */
  registrarConsentimento(email: string, versao: string, origem: 'checkout', quando: Date): Promise<void>
  /** LGPD: apaga/anonimiza os dados pessoais do cliente de forma atômica (RPC excluir_conta). false = cliente não encontrado. */
  excluirConta(clienteId: string, quando: Date): Promise<boolean>
  /** Invalida (usado_em) os links de instalação ainda abertos do cliente. */
  invalidarLinks(clienteId: string, quando: Date): Promise<void>
  /** Atômico: invalida os links abertos do cliente e insere o novo na mesma operação (sempre sobra um só válido). */
  trocarLinks(l: Omit<Link, 'id' | 'usado_em'>, quando: Date): Promise<void>
  /** Desfaz o cadastro quando o e-mail de boas-vindas não saiu, para o cliente poder tentar de novo. */
  reabrirCadastro(clienteId: string): Promise<void>

  // ── M7: painel do administrador (só leitura agregada + resolver ocorrência) ──
  // Adaptador real (/entregar): service_role, SELECT só das colunas abaixo (nunca token_hash, gateway_*, conta_gateway_id).
  // Com ~1.200 clientes/ano as listas cabem na memória do painel; se crescer, trocar por RPC de agregação/paginação.
  /** Sem os de teste, a não ser com { comTeste: true } (só o painel do representante pede). */
  listarClientes(o?: { comTeste?: boolean }): Promise<Cliente[]>
  listarLicencas(o?: { comTeste?: boolean }): Promise<Licenca[]>
  listarPagamentos(o?: { comTeste?: boolean }): Promise<Pagamento[]>
  listarAtivacoes(): Promise<Ativacao[]>
  listarTrocas(): Promise<Troca[]>
  /** ocorrencias_admin WHERE NOT resolvida ORDER BY criada_em DESC LIMIT n. */
  ocorrenciasAbertas(limite: number): Promise<OcorrenciaAdmin[]>
  /** Atômico: UPDATE ocorrencias_admin SET resolvida=true, resolvida_por, resolvida_em WHERE id AND NOT resolvida. false = 0 linhas. */
  resolverOcorrencia(id: string, por: string, quando: Date): Promise<boolean>
  /** entregas_kit ORDER BY baixado_em DESC LIMIT n. */
  entregasRecentes(limite: number): Promise<Entrega[]>
  entregasDaLicenca(licencaId: string, limite: number): Promise<Entrega[]>
  /** entregas_kit WHERE marca_dagua = $1 (índice já existe): rastrear de quem veio um arquivo vazado. */
  entregasPorMarca(marca: string): Promise<Entrega[]>

  // ── M33: Radar de pirataria (só avisa; nada aqui mexe em licença) ──
  /** INSERT radar_eventos. */
  registrarEventoRadar(e: EventoRadar): Promise<void>
  /** radar_eventos WHERE criado_em >= desde. */
  eventosRadar(desde: Date): Promise<EventoRadar[]>
  /** Ledger do teste grátis: computadores com ao menos `minimo` barradas e a última em/depois de `desde`. */
  barradasDeTeste(desde: Date, minimo: number): Promise<BarradaTeste[]>
  /** radar_baixas: sinal_id -> quando foi dada a baixa. */
  baixasRadar(): Promise<Array<{ sinal_id: string; resolvida_em: Date }>>
  /** UPSERT radar_baixas (a baixa mais nova vale). */
  baixarSinalRadar(sinalId: string, por: string, quando: Date): Promise<void>
  /** DELETE radar_eventos WHERE criado_em < antes (retenção). Devolve quantas linhas. */
  limparEventosRadar(antes: Date): Promise<number>
  /** radar_sessoes (0050): as sessões do Atlas vistas por licença e computador (id curto). */
  sessoesRadarDe(licencaId: string, dispositivo: string): Promise<SessaoRadar[]>
  /** UPSERT radar_sessoes: nova = nasce agora; conhecida = só atualiza vista_em. */
  marcarSessaoRadar(licencaId: string, dispositivo: string, sessao: string, agora: Date): Promise<void>
  /** DELETE radar_sessoes WHERE vista_em < antes. */
  limparSessoesRadar(antes: Date): Promise<number>

  // ── M65: política (o Atlas não constrói outro Atlas) ──
  /** INSERT politica_eventos. */
  registrarEventoPolitica(e: EventoPolitica): Promise<void>
  /** politica_eventos WHERE licenca_id AND obra_id AND criado_em >= desde (desde = última liberação). */
  eventosPoliticaDaObra(licencaId: string, obraId: string, desde: Date): Promise<EventoPolitica[]>
  /** politica_eventos WHERE criado_em >= desde ORDER BY criado_em DESC LIMIT n (painel). */
  eventosPoliticaRecentes(desde: Date, limite: number): Promise<EventoPolitica[]>
  /** Travas recentes no admin: grava ignorando repetidas (licença+obra+tipo+em) e lê as desde uma data. */
  // Saúde das obras e onde o cliente trava (Luiz, 18/12/2026): o retrato mais novo de cada obra (0078).
  salvarSaude(lista: SaudeObra[]): Promise<void>
  saudeRecentes(desde: Date, limite: number): Promise<SaudeObra[]>
  registrarTravas(travas: TravaObra[]): Promise<void>
  travasRecentes(desde: Date, limite: number): Promise<TravaObra[]>
  apagarTravasAntes(licencaId: string, antes: Date): Promise<void>
  /** Consumo no admin: grava ignorando repetidas (licença+obra+tipo+fim), lê desde uma data e apaga as antigas. */
  registrarConsumos(linhas: ConsumoObra[]): Promise<void>
  consumosRecentes(desde: Date, limite: number): Promise<ConsumoObra[]>
  apagarConsumosAntes(licencaId: string, antes: Date): Promise<void>
  /** politica_obras da licença (inclui a linha '*' da licença inteira). */
  situacoesPolitica(licencaId: string): Promise<SituacaoPolitica[]>
  /** politica_obras WHERE situacao IN ('embargada','recusada') (painel). */
  situacoesPoliticaAbertas(): Promise<SituacaoPolitica[]>
  /** UPSERT politica_obras (licenca_id, obra_id). */
  definirSituacaoPolitica(s: SituacaoPolitica): Promise<void>
  /** M59: convite dos testadores do Google (um por obra) e quem entrou pela página do Atlas. */
  salvarConviteTeste(c: ConviteTeste): Promise<void>
  conviteTestePorCodigo(codigo: string): Promise<ConviteTeste | null>
  conviteTesteDaObra(licencaId: string, obraId: string): Promise<ConviteTeste | null>
  registrarTestador(t: Testador): Promise<void>
  testadoresDoConvite(codigo: string): Promise<Testador[]>

  // ── M89: representantes (0052) ──
  listarRepresentantes(): Promise<Representante[]>
  /** INSERT representantes. Código ou e-mail repetido não lança: devolve qual dos dois já existe. */
  criarRepresentante(r: Pick<Representante, 'nome' | 'cidade' | 'uf' | 'email' | 'telefone' | 'codigo' | 'criado_em'> & Partial<Pick<Representante, 'idioma' | 'fuso'>>): Promise<Representante | 'codigo_em_uso' | 'email_em_uso'>
  /** UPDATE representantes SET … WHERE id. null = não existe. */
  atualizarRepresentante(id: string, set: Partial<Pick<Representante, 'situacao' | 'suspenso_em' | 'desligado_em' | 'percentual_saida' | 'convite_pendente' | 'convite_hash' | 'convite_expira_em' | 'contrato_versao' | 'contrato_aceito_em' | 'horarios' | 'disponivel_ate' | 'ultima_conversa_em' | 'sala_video' | 'metas' | 'modelos' | 'idioma' | 'fuso'>>): Promise<Representante | null>
  /** UPDATE clientes SET representante_id, representante_codigo, representante_origem, representante_ligado_em WHERE id. */
  ligarRepresentante(clienteId: string, l: { representante_id: string | null; codigo: string | null; origem: 'link' | 'manual' | null; quando: Date | null }): Promise<void>

  // ── M91 parte 2: CRM do representante (0054). TODA leitura e escrita leva o representante_id: ninguém mexe no que é de outro. ──
  contatosDoRep(repId: string): Promise<ContatoRep[]>
  criarContatoRep(c: Omit<ContatoRep, 'id'>): Promise<ContatoRep>
  /** UPDATE … WHERE id AND representante_id. null = não existe (ou é de outro). */
  atualizarContatoRep(repId: string, id: string, set: Partial<Omit<ContatoRep, 'id' | 'representante_id' | 'criado_em' | 'origem'>>): Promise<ContatoRep | null>
  /** DELETE … WHERE id AND representante_id. O histórico vai junto e os negócios ficam sem contato (regra do banco). false = não existia. */
  apagarContatoRep(repId: string, id: string): Promise<boolean>
  /** Na ordem das posições (menor primeiro). */
  negociosDoRep(repId: string): Promise<NegocioRep[]>
  /** Análises (13/12/2026): as conversas do representante a partir de uma data (só o que a conta usa). */
  conversasDoRep(repId: string, desde: Date): Promise<Array<Pick<ConversaMarcada, 'inicio' | 'situacao'>>>
  criarNegocioRep(n: Omit<NegocioRep, 'id'>): Promise<NegocioRep>
  atualizarNegocioRep(repId: string, id: string, set: Partial<Omit<NegocioRep, 'id' | 'representante_id' | 'criado_em'>>): Promise<NegocioRep | null>
  apagarNegocioRep(repId: string, id: string): Promise<boolean>
  /** Do mais novo para o mais velho. */
  atividadesDoContatoRep(repId: string, contatoId: string): Promise<AtividadeRep[]>
  /** As mais novas primeiro, até `limite` (anotações em cartões, 13/12/2026). */
  atividadesDoRep(repId: string, limite: number): Promise<AtividadeRep[]>
  /** Carteira (13/12/2026): a atividade mais nova de cada contato do representante. */
  ultimosContatosDoRep(repId: string): Promise<Map<string, Date>>
  criarAtividadeRep(a: Omit<AtividadeRep, 'id'>): Promise<AtividadeRep>
  arquivarAtividadeRep(repId: string, id: string, quando: Date | null): Promise<AtividadeRep | null>

  // ── M92: agenda do representante (0064) ──
  travasDoRep(repId: string): Promise<TravaRep[]>
  criarTravaRep(t: Omit<TravaRep, 'id'>): Promise<TravaRep>
  /** DELETE … WHERE id AND representante_id. false = não existia (ou é de outro). */
  apagarTravaRep(repId: string, id: string): Promise<boolean>
  /** Conversas (de todos) que começam entre `de` e `ate`, na ordem do horário. */
  conversasEntre(de: Date, ate: Date): Promise<ConversaMarcada[]>
  conversaPorId(id: string): Promise<ConversaMarcada | null>
  conversaPorToken(tokenHash: string): Promise<ConversaMarcada | null>
  criarConversa(c: Omit<ConversaMarcada, 'id'>): Promise<ConversaMarcada>
  atualizarConversa(id: string, set: Partial<Omit<ConversaMarcada, 'id' | 'criado_em'>>): Promise<ConversaMarcada | null>
}

export type OndePolitica = 'ideia' | 'prototipo' | 'planilha' | 'posobra' | 'codigo' | 'engano'
export interface ConviteTeste { codigo: string; licenca_id: string; obra_id: string; app_nome: string; grupo_url: string; optin_url: string; criado_em: Date }
export interface Testador { codigo: string; nome: string; entrou_em: Date }
export type TipoConsumo = 'linha' | 'pedido' | 'ajuda' | 'vistoria' | 'prototipo' | 'estilo' | 'outro'
/** Os números de uma rodada do Claude numa obra (consumo no admin, 01/12/2026). Nunca texto. */
export interface ConsumoObra { licenca_id: string; obra_id: string; obra_nome: string; tipo: TipoConsumo; fim: Date; custo: number; passos: number; entrada: number; saida: number; cache_lido: number; cache_criado: number; duracao_ms: number; motivo: string | null; por_agente: Record<string, { custo: number; saida: number; cache_lido: number; chamadas: number }> }
export type TipoTrava = 'parada' | 'defeito' | 'pedido' | 'retomada' | 'entrega'
/** Uma parada do diário de uma obra (travas recentes no admin), já limpa pelo servidor. */
export interface TravaObra { licenca_id: string; obra_id: string; obra_nome: string; tipo: TipoTrava; texto: string; em: Date }
export interface EventoPolitica { licenca_id: string; obra_id: string; onde: OndePolitica; texto: string; criado_em: Date }
export interface SituacaoPolitica { licenca_id: string; obra_id: string; situacao: 'embargada' | 'liberada' | 'mantida' | 'recusada'; desde: Date; decidido_por: string | null }

/** Radar de pirataria (0028). NUNCA IP: só a UF derivada do acesso e o id CURTO do dispositivo (8 hex). */
export interface EventoRadar { licenca_id: string; tipo: 'instancia_recusada' | 'acesso' | 'duas_sessoes'; uf: string | null; dispositivo: string | null; criado_em: Date }
/** Sessão do Atlas (um número sorteado a cada abertura, só na memória do app). Nunca IP. */
export interface SessaoRadar { licenca_id: string; dispositivo: string; sessao: string; primeira_em: Date; vista_em: Date }
/** Computador que o ledger do teste grátis já barrou (degustacoes_dispositivos). `dispositivo` = 8 primeiros caracteres do HMAC. */
export interface BarradaTeste { dispositivo: string; licenca_id: string; barradas: number; ultima_em: Date }

export interface ConfigDegustacao { ativa: boolean; dias: number }

export interface Deps {
  store: Store
  agora: () => Date
  enviarCodigoPorEmail: (email: string, codigo: string, idioma?: 'pt' | 'en') => Promise<void>
  /** HMAC do servidor (hash de códigos, marca d'água). Vem do ambiente, nunca de arquivo. */
  segredo: string
  /** Chave privada Ed25519 que assina o /verificar (env ATLAS_SIGN_SK). */
  chaveAssinatura: CryptoKey
  /** A pública correspondente (crua, base64): sai em /chave-publica para ser embutida no app na hora de empacotar. */
  chavePublica?: string
  /** M82: segmentos cujos arquivos já estão no servidor (só esses podem ser pegos ou comprados). Ausente = todos. */
  appsDisponiveis?: () => Promise<string[]>
}

export class ErroRegra extends Error {
  codigo: string
  status: number
  constructor(codigo: string, mensagem: string, status = 400) {
    super(mensagem)
    this.codigo = codigo
    this.status = status
  }
  /** Campos extras da resposta (ex.: proxima_troca_em). */
  extra(): Record<string, unknown> {
    const { proxima_troca_em, desligar_quantos, obra_id } = this as unknown as { proxima_troca_em?: Date; desligar_quantos?: number; obra_id?: string }
    return { ...(proxima_troca_em ? { proxima_troca_em } : {}), ...(typeof desligar_quantos === 'number' ? { desligar_quantos } : {}), ...(typeof obra_id === 'string' ? { obra_id } : {}) }
  }
}

export const HASH_RE = /^[0-9a-f]{64}$/

/** M82: um app pronto da prateleira que é da licença. */
export interface AppProntoDaLicenca { segmento: 'barbearia' | 'restaurante' | 'mercearia' | 'academia'; origem: 'compra' | 'incluso' }

/** O retrato de uma obra que o computador manda (Luiz, 18/12/2026): em que etapa chegou e quando, e o que o vigia achou. */
export interface SaudeObra {
  licenca_id: string
  obra_id: string
  obra_nome: string
  etapas: Record<string, string>
  alertas: Array<{ tipo: string; desde: string; detalhe?: string }>
  versao: string
  atualizado_em: Date
}
