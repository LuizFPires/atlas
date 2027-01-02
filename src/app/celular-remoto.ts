// M33 — o notebook como canteiro do celular. O celular deixa pedidos no servidor do Atlas; aqui o app busca (batida), executa um
// por vez com as MESMAS pontes das telas do computador (o Claude é sempre o do cliente, neste notebook) e publica o resultado:
// fase e progresso do projeto, as telas navegáveis já protegidas (montarNavegavel), os nomes sugeridos e o status das obras.
//
// Regras:
//  - Um pedido por vez, na ordem em que chegou. O servidor reentrega o que ficou sem resposta (notebook desligou no meio):
//    um pedido que já está na fila ou rodando não roda de novo.
//  - Toda falha vira resposta 'erro' com frase de leigo; a fila nunca trava.
//  - Nada de caminho, código ou segredo sai daqui: o status leva só nome, etapa, % e uma frase.
import { caminhoDaObra, type CaminhoObra } from './caminho-obra'
import type { ObjetivoDaObra, PonteObjetivo } from './ponte-objetivo'
import { noArParaCelular } from './noar-celular'
import type { PonteNuvem } from './ponte-nuvem'
import { MAX_DOC_CELULAR, montarNavegavel, telasDoCelular, type PontePrototipo, type TelaDesenhada } from './ponte-prototipo'
import type { EstadoRevisao, PonteRevisao } from './ponte-revisao'
import type { PonteMelhoria } from './ponte-melhoria'
import type { EntradaEstilo, EstiloProposto, PonteEstilo } from './ponte-estilo'
import type { NomeProposto, PonteBatismo } from './ponte-batismo'
import type { ModoObra, PonteConstrucao, PonteModoObra } from './ponte-construcao'
import { situacaoDaObra, type LinhaAtividade, type LinhaDiario, type PontePainel, type RodadaConsumo } from './ponte-painel'
import { momentoDaObra, type MomentoObra } from './momento-obra'
import type { VivaObra } from '../celular/ObraViva'
import { acaoNoCelular, lerLonge, type AcaoSucesso, type PercebeuCelular, type PonteSucesso } from './sucesso/ponte-sucesso'
import type { TipoSinal } from './sucesso/sinais'
import { mesmoProblema, pedidoDeConferencia, type FaseForca, type PonteForca } from './ponte-forca'
import { NAO_DEU, semBotaoQueNaoExiste, urlDaPagina, type PonteAjuda, type Turno } from './ponte-ajuda'
import { textoDaTrava } from './explicar-trava'
import { textoDaEscolha } from './mudancas-prontas'
import { FRASES } from './jeitos/moldes'
import { estiloDoJeito, JEITOS, jeitoNovoValido, limparFrases, telasParaGuardar, type DesenhoJeito } from './jeitos/jeitos'
import { temaValido } from './jeitos/arte'
import type { EstadoObra } from './ponte-painel'
import type { PonteObras } from './ponte-obras'
import type { Faltou, PonteIdeia } from './ponte-ideia'
import { blocoDecisoes } from './decisoes'
import type { PonteArquivos } from './ponte-arquivos'
import type { ObraStatus } from '../web/obras-status'
import type { PonteTestar } from './ponte-testar'
import { montarResumoTeste, type ResumoTesteCelular } from './teste-celular'
import { esquecerContas, lerContasPedidas, obrasQuePediram, pedirContas, type ContaPedida } from './contas-pedidas'
import type { ContaLigavel, PonteLigarContas, SituacaoContas } from './ponte-ligar-contas'
import type { PonteOcorrencias } from './ponte-ocorrencia'
import type { PonteTravas } from './ponte-travas'
import type { TravaObra } from './travas'
import { type EstadoPassoNoAr, type FaseNoAr, type PonteNoAr } from './ponte-no-ar'
import { textoDaChave } from './servico-textos'
import { type PedidoAnterior, SemLicencaError, corrigirNaObra, executarComLicenca, recadoLicenca, type PedidoPosObra, type PedidoGuardado, type PlanoPosObra, type PonteLicenca, type PontePosObra, type ServicoFora, type DecisaoTela, type PreviaPosObra, type StatusPedido, type EstadoItemLista } from './ponte-posobra'
import { quandoTirada, telasParaVer } from './telas-para-ver'
import { religarLinha } from './ponte-retomar'
import type { PonteCota } from './ponte-cota'
import type { PonteTampa } from './Aprovar'
import { b64, criarChaveDoNotebook, type ChavePublicaNotebook, type Cifra, type ParDoNotebook } from './cifra-celular'


/** Uma parada do diário que vai para o painel do Luiz (travas recentes no admin). */
export interface TravaEnvio { obra_id: string; obra_nome: string; tipo: 'parada' | 'defeito' | 'pedido' | 'retomada' | 'entrega'; texto: string; em: string }
const SEM_CAUSA_AJUDA = 'A Ajuda do Atlas não achou a causa só conversando. Repita o passo do cliente no sistema de verdade, descubra a causa e corrija.'
const TIPOS_TRAVA: Array<TravaEnvio['tipo']> = ['parada', 'defeito', 'pedido', 'retomada', 'entrega']
export const TIPOS_PEDIDO_REMOTO = ['obra_nova', 'ajuste', 'aprovar_telas', 'nome', 'construir', 'pausar', 'continuar', 'foto_ajuda', 'testar', 'entrevistar', 'aprovar_etapa', 'decidir', 'ajuda',
  'ligar_conta', 'chave_conta', 'ocorrencia', 'trava', 'publicar', 'mudanca', 'teste_pausa', 'repetir', 'modo', 'atualizar', 'app_pronto', 'revisao_geral', 'decisoes', 'jeito', 'tampa', 'olhar'] as const
export type TipoPedido = (typeof TIPOS_PEDIDO_REMOTO)[number]
export type FaseProjeto = 'na_fila' | 'perguntas' | 'visual_no_computador' | 'desenhando' | 'telas_prontas' | 'ajustando' | 'pensando_nomes' | 'nomes_prontos' | 'pronto_para_construir' | 'construindo' | 'erro' | 'jeitos'

export interface PedidoRemoto { id: string; tipo: TipoPedido; obra_id: string; dados: Record<string, unknown>; criado_em: string }
export interface ProjetoRemoto {
  nome: string
  fase: FaseProjeto
  progresso: { feitas: number; total: number; atual: string; telas: Array<{ nome: string; pronta: boolean }> }
  nomes: Array<{ nome: string; porque: string }>
  /** Luiz (14/12/2026): na fase 'perguntas', o que faltou decidir (mesmo formato da tela do computador). */
  perguntas?: Faltou[]
  /** M154 (Luiz, 19/12/2026): na fase 'jeitos', as frases dos 10 jeitos na ideia do cliente, o tema das imagens e as cores. */
  jeitos?: JeitosDaObra
  mensagem: string
}
export interface JeitosDaObra { frases: string[]; tema: string; cores?: 'quentes' | 'frias' }

/** Chamadas ao servidor do Atlas feitas por ESTE notebook (credencial da ativação). */
export interface CanalRemoto {
  /** Avisa que está ligado (e o que está fazendo) e traz os pedidos novos. */
  sinal(ocupado: string | null): Promise<PedidoRemoto[]>
  responder(id: string, estado: 'feito' | 'erro', mensagem: string): Promise<void>
  /** Publica o projeto; `documento` = as telas navegáveis protegidas (só quando mudaram). */
  projeto(obraId: string, p: ProjetoRemoto, documento?: string): Promise<void>
  /** As obras que existem neste computador (pasta e id do celular ligado a ela); o servidor tira as outras do celular (17/12/2026). */
  obrasVivas?(vivas: string[]): Promise<void>
  /** O protótipo navegável da obra (já protegido), para o dono abrir no celular a qualquer hora (16/12/2026). */
  prototipo?(obraId: string, nome: string, documento: string): Promise<void>
  /** Baixa (e apaga do servidor) uma foto de referência que o celular mandou. Devolve o data URL. */
  referencia(id: string): Promise<string>
  /** Baixa (e apaga do servidor) um arquivo TRANCADO que o celular mandou numa parada (04/12/2026). Só este notebook abre. */
  arquivo?(id: string): Promise<Cifra>
  /** Status das obras (M30): a lista substitui o que o servidor tinha. */
  status(obras: ObraStatus[]): Promise<void>
  /** Saúde das obras e onde o cliente trava (Luiz, 18/12/2026): o retrato de cada obra para o admin. */
  saude?(obras: Array<{ obra_id: string; obra_nome: string; etapas: Record<string, string>; alertas: Array<{ tipo: string; desde: string; detalhe?: string }> }>, versao: string): Promise<void>
  /** Travas recentes no admin: as paradas do diário (parada, defeito, pedido, retomada), já sem o detalhe técnico. */
  travas?(eventos: TravaEnvio[]): Promise<void>
  /** Consumo no admin: os números de cada rodada do Claude, com a obra (nunca texto). */
  consumo?(rodadas: Array<RodadaConsumo & { obra_id: string; obra_nome: string }>): Promise<void>
  /** Testar a ideia: o resumo dos testes de uma obra (substitui o anterior). */
  teste?(obraId: string, resumo: ResumoTesteCelular): Promise<void>
  /** O momento da obra (o mesmo do painel), para o celular destravar a obra. */
  momento?(obraId: string, m: MomentoCelular): Promise<void>
  /** Luiz, 11/12/2026: as últimas ações da obra, ao vivo; devolve se alguém está olhando no celular. */
  atividade?(obraId: string, linhas: LinhaAtividade[]): Promise<{ assistindo: boolean }>
  /** O que vale para o notebook todo (contas, login em andamento, a chave pública para cifrar, a tampa). */
  notebook?(n: NotebookCelular): Promise<void>
}

/** Teto do servidor para o momento (supabase/functions/_shared/celular.ts, MAX_MOMENTO_BYTES = 30_000), com folga. */
export const MAX_MOMENTO_BYTES = 28_000
/**
 * O momento SEMPRE cabe no limite do servidor (Luiz, 03/12/2026: acima de 30 KB ele era recusado em silêncio e o celular ficava
 * sem o motivo e sem as opções). O que encolhe é a conversa da Ajuda: sai a mais antiga primeiro; se ainda não couber, os textos
 * da conversa encurtam. Opções, fala, ações e o resto nunca saem.
 */
/** O pedido como o celular recebe. O motor (app/adaptadores/motor-celular.cjs) manda igual quando a janela fica muda. */
export const pedidoParaCelular = (q: PedidoAnterior) => ({ id: q.id, nome: q.nome.slice(0, 120), status: q.status, fila: q.fila ?? null, podeCancelar: !!q.podeCancelar, podeDescartar: !!q.podeDescartar, ...(q.texto ? { texto: q.texto.slice(0, 600) } : {}), ...(q.titulo ? { titulo: q.titulo.slice(0, 80) } : {}), ...(q.origem ? { origem: q.origem } : {}), ...(typeof q.pct === 'number' ? { pct: q.pct } : {}), ...(q.prontoEm ? { prontoEm: q.prontoEm } : {}), ...(q.combinado?.length ? { combinado: q.combinado.slice(0, 5).map((c) => c.slice(0, 200)) } : {}), ...(q.terminaEm ? { terminaEm: q.terminaEm } : {}), ...(q.temPrint ? { temPrint: true } : {}), ...(q.prova ? { prova: q.prova } : {}), ...(q.tentouTestar ? { tentouTestar: true } : {}), ...(q.motivoTeste ? { motivoTeste: q.motivoTeste } : {}), ...(q.respostaTeste ? { respostaTeste: q.respostaTeste.slice(0, 700) } : {}), ...(q.etapa ? { etapa: q.etapa } : {}), ...(q.desenhou ? { desenhou: true } : {}), ...(q.andamento ? { andamento: q.andamento } : {}), ...(q.posicao ? { posicao: q.posicao } : {}), ...(q.comecaEm ? { comecaEm: q.comecaEm } : {}) })
/** A obra andando no celular. Curto para caber no momento (o servidor recusa momento grande). Igual no motor. */
export const vivaParaCelular = (e: Pick<EstadoObra, 'agora' | 'sinal' | 'etapas' | 'restante'>): VivaObra => ({
    equipe: e.agora.slice(0, 4).map((q) => ({ sigla: q.sigla.slice(0, 3), quem: q.quem.slice(0, 40), oque: q.oque.slice(0, 90), tom: q.tom })),
    sinal: e.agora.length && e.sinal ? e.sinal : null,
    etapas: e.etapas.slice(0, 40).map((q) => ({ n: q.n, nome: q.nome.slice(0, 60), feitas: q.feitas, total: q.total })),
    restante: e.restante ? e.restante.slice(0, 30) : null,
  })

export function momentoQueCabe<T extends { ajuda?: Array<{ texto: string; passos?: string[] }> }>(m: T): T {
  const tam = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).length
  if (tam(m) <= MAX_MOMENTO_BYTES || !Array.isArray(m.ajuda)) return m
  let ajuda = m.ajuda.slice()
  while (ajuda.length > 1 && tam({ ...m, ajuda }) > MAX_MOMENTO_BYTES) ajuda = ajuda.slice(1)
  for (const max of [600, 300, 120]) {
    if (tam({ ...m, ajuda }) <= MAX_MOMENTO_BYTES) break
    ajuda = ajuda.map((t, i) => (i === ajuda.length - 1 ? t : { ...t, texto: t.texto.slice(0, max), ...(t.passos ? { passos: t.passos.slice(0, 2).map((q) => q.slice(0, 120)) } : {}) }))
  }
  if (tam({ ...m, ajuda }) > MAX_MOMENTO_BYTES) ajuda = []
  return { ...m, ajuda }
}

/** Id reservado do "momento" do notebook (não é uma obra: as pastas nunca começam com "_"). */
export const ID_NOTEBOOK = '_notebook'
/** O que vale para o notebook todo (Luiz, 28/11/2026: tudo que faz a obra andar também pelo celular). */
export interface NotebookCelular {
  contas: SituacaoContas | null
  /** Ligando GitHub ou Vercel: o código que a pessoa digita no site (pelo celular). */
  login: { conta: 'github' | 'hosp'; codigo: string } | null
  loginErro: string | null
  /** Para o celular cifrar uma chave que só este notebook abre (cifra-celular.ts). */
  chave: ChavePublicaNotebook | null
  /** A tampa já está ajustada para o notebook trabalhar fechado (na tomada). null = não se aplica (não é Windows). */
  tampa: boolean | null
  /** Luiz (27/12/2026): este notebook sabe ajustar a tampa a pedido do celular. Atlas antigo: não manda. */
  tampaPeloCelular?: boolean
  /** Versão do Atlas neste notebook e a versão nova já baixada (pronta para instalar), se houver. */
  versao?: string | null
  versaoNova?: string | null
  /** Agente de sucesso: a resposta à última olhada, ou o que o computador percebeu com a pessoa longe. */
  percebeu?: PercebeuCelular
  /** Este notebook sabe olhar a tela do celular. Atlas antigo: não manda. */
  olha?: true
  /** Contas novas que uma obra pediu e ainda não estão ligadas (Fly.io, 29/11/2026). Atlas antigo: não manda. */
  pedidas?: ContaPedida[]
  /** Luiz (10/12/2026): qual obra pediu cada conta ("Cobrança do FIO"). */
  pedidasPor?: Partial<Record<ContaPedida, string[]>>
  /** Supabase sem chave (03/12/2026): este notebook sabe ligar pelo site + código curto. Atlas antigo: não manda. */
  entrarSupabase?: boolean
  /** O endereço de entrada do Supabase que a pessoa pediu pelo celular (vale 15 minutos). */
  supabase?: { url: string }
  /** Vercel por chave (11/12/2026): o notebook aceita a chave colada (serve também à nuvem). */
  vercelChave?: boolean
  /** GitHub por chave (26/12/2026), e a fechadura que não muda: dá para mandar com o computador desligado. */
  githubChave?: boolean
  fechaduraFixa?: boolean
  /** Só no celular: contas com chave trancada esperando o computador abrir o Atlas. */
  chavesEsperando?: string[]
  /** Só no celular: a última chave que o computador não conseguiu usar, com o motivo. */
  chavesErro?: Record<string, string>
  /** Luiz, 11/12/2026 20h24: o dono usa a nuvem e ainda não respondeu se libera o colocar no ar por ela. */
  noarPergunta?: true
}
export interface OcorrenciaCelular { id: number; titulo: string; motivo: string; minutos: number; passos: { titulo: string; desc: string }[]; campo: { rotulo: string; dica: string } | null }
export interface NoArCelular {
  fase: FaseNoAr; nome: string | null; endereco: string | null; novidade: boolean; sugestao: string | null
  passos: { titulo: string; estado: EstadoPassoNoAr }[]; achados: string[]; erro: string | null; aviso: string | null
  /** Luiz, 11/12/2026 18h26: o login do dono para o primeiro acesso e se a senha já foi criada (a senha nunca vem). */
  acesso?: { email: string; senha: boolean } | null
  /** Luiz, 11/12/2026: o colocar no ar está sendo feito pela nuvem do GitHub (o servidor marca). */
  nuvem?: boolean
  /** FIO (28/12/2026): sistema com robô ou cobrança: a nuvem não publica, só o computador. */
  soNoComputador?: boolean
}
export interface VisorTelas { telas: { id: string; nome: string; tipo: 'existe' | 'nova' | 'conversa' | 'desenho'; muda: string; quando: string; decisao?: DecisaoTela; naoSaiu?: boolean }[]; amostra: boolean; faltaram: string[] }
export function visorTelas(pv: PreviaPosObra, decisoes: Record<string, DecisaoTela> = {}): VisorTelas {
  return { telas: telasParaVer(pv).slice(0, 40).map((t) => ({ id: t.id, nome: t.nome.slice(0, 60), tipo: t.tipo, muda: t.muda.slice(0, 300), quando: quandoTirada(t.tiradaEm), ...(decisoes[t.id] ? { decisao: decisoes[t.id] } : {}), ...(t.naoSaiu ? { naoSaiu: true } : {}) })), amostra: pv.real?.amostra === true, faltaram: (pv.real?.faltaram ?? []).slice(0, 8) }
}
/** O print em tamanho de celular (a internet do celular agradece). Sem desenho de imagem aqui (testes): vai como está. */
async function encolherPrint(src: string, largura: number): Promise<string> {
  try {
    const bmp = new Image()
    if (typeof bmp.decode !== 'function') return src
    bmp.src = src
    await bmp.decode()
    const w = Math.min(largura, bmp.width)
    const c = document.createElement('canvas')
    c.width = w; c.height = Math.round((bmp.height * w) / bmp.width)
    const g = c.getContext('2d')
    if (!g) return src
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height)
    const out = c.toDataURL('image/jpeg', 0.82)
    return out.startsWith('data:image/jpeg') && out.length < src.length ? out : src
  } catch { return src }
}
export interface MudancaCelular {
  /** O que o Atlas entendeu do último pedido feito pelo celular, esperando o OK. */
  plano: { entendi: string; passos: string[]; minutos: number; bloqueado: string | null } | null
  pedidos: { id: string; nome: string; status: StatusPedido; fila: 'agora' | 'fila' | null; podeCancelar: boolean; podeDescartar: boolean; texto?: string; /** Tela de Mudanças (03/12/2026). */ titulo?: string; origem?: 'pedido' | 'ajuda' | 'print' | 'vistoria'; pct?: number; prontoEm?: string; combinado?: string[]; terminaEm?: string; temPrint?: boolean; /** Proposta 3: o Atlas conferiu de verdade? */ prova?: 'vista' | 'com-erro' | 'sem-prova' | 'abriu' | 'conferindo'; /** Já tentou testar; por que não deu (código). */ tentouTestar?: boolean; motivoTeste?: string; respostaTeste?: string; etapa?: 'construindo' | 'testando'; desenhou?: boolean; /** Proposta 4: travou? */ andamento?: 'demorando' | 'parada' | 'cota' | 'teste' | 'publicar' | 'publicando'; /** Proposta 5: fila visível. */ posicao?: number; comecaEm?: string }[]
  /** Quantas mudanças desta obra já estão no ar (a lista traz só as últimas). */
  noAr?: number
  /** O print de "como ficou" desta mudança (id) já está no visor do celular (03/12/2026). */
  comoFicou?: string
  /** O desenho de como vai ficar (Luiz, 01/12/2026): o número do desenho e as telas que mudam. O documento vai pelo projeto (telas_token). */
  previa?: { desenho: number; telas: string[]; real?: boolean; resumo?: string; visor?: VisorTelas } | null
  /** Luiz (09/12/2026): pedido guardado que o Claude não terminou de ler (o Atlas fechou, deu erro): "Continuar de onde parou". */
  guardado?: { texto: string; criadoEm: string } | null
  /** Lista de pedidos (Luiz, 10/12/2026): cada pedido com o andamento; o desenho de um deles vai para o visor ("Ver"). */
  lista?: { id: string; titulo: string; texto: string; arquivos?: string[]; estado: EstadoItemLista; desde: string; ajustes: number; semTela?: boolean; servicos?: ServicoFora[]; lembrete?: boolean; andamento?: { txt: string; pct: number }; versaoNovaDe?: { id: string; titulo: string }; /** "Construir" já foi tocado: está indo para a obra. */ indo?: boolean }[]
  /** O pedido da lista cujo desenho está no visor agora. */
  listaNoVisor?: string
  /** Este computador sabe construir um pedido sem a aprovação das telas (o Atlas antigo ignoraria o toque, calado). */
  semVer?: boolean
  /** As telas desse pedido, para aprovar uma por uma (Luiz, 26/12/2026). O documento tem <id>-hoje e <id>-depois. */
  visor?: VisorTelas
}

/** O que o celular recebe de uma obra para agir igual ao painel do notebook (Luiz, 28/11/2026). */
export interface SucessoCelular { caminho: CaminhoObra; objetivo: ObjetivoDaObra }
export interface MomentoCelular extends Omit<MomentoObra, 'sinal'> {
  /** A conversa com a Ajuda do Atlas feita pelo celular (as últimas mensagens). */
  ajuda: { de: Turno['de']; texto: string; passos?: string[]; pagina?: string; /** O Atlas pode corrigir isso na obra: o celular mostra "Pode corrigir". */ corrigir?: boolean; /** Pedido novo (design, função): "Ver a proposta". */ propor?: boolean }[]
  /** Trava de uma conta (a obra não para; a ficha explica e tem opções). */
  trava?: TravaObra | null
  /** Ocorrência que só o dono resolve (F11): o passo a passo, o campo da chave e "Já fiz" / "Fazer depois". */
  ocorrencia?: OcorrenciaCelular | null
  /** Obra pronta: colocar no ar, publicar a versão nova, corrigir a vistoria. */
  noar?: NoArCelular | null
  /** Depois de pronta: pedir mudança e acompanhar as mudanças. */
  mudanca?: MudancaCelular | null
  /** Como a obra anda: sozinha (auto) ou parando no fim de cada etapa (passo). */
  modo?: 'auto' | 'passo'
  /** Revisão geral (07/12/2026): situação, avanço e o último resultado (texto curto, para caber). */
  revisao?: EstadoRevisao | null
  /** Melhoria no login (07/12/2026): o pedido já escrito para trocar o link do e-mail por código. */
  melhoriaLogin?: { texto: string } | null
  /** O próximo passo até o objetivo (agente de sucesso, 27/12/2026). */
  sucesso?: SucessoCelular | null
  /** Força total (02/01/2027): o que o celular precisa para abrir o Claude direto na obra e saber que ele está com ela. */
  forca?: { nome: string; repo: string | null; fase: FaseForca; tentativas: number; aberta: boolean } | null
  /** Luiz, 11/12/2026: a obra andando no celular (equipe agora, último sinal, andares com as tarefas, quanto falta). */
  viva?: VivaObra | null
  /** A pasta da obra neste computador: o motor usa para mandar o andamento se a janela ficar muda (29/12/2026). */
  pasta?: string
}


/** O que o notebook lembra de cada obra que nasceu no celular (obra_id do servidor → pasta daqui). */
export interface ObraLigada { pasta: string; nome: string; nomes?: NomeProposto[]; /** Esperando as decisões do dono (14/12/2026): o pedido da obra nova, para seguir depois. */ pendente?: Record<string, unknown>; /** Começou no computador (o celular a vê pelo nome da pasta). */ doNotebook?: boolean; /** Luiz (18/12/2026): nasceu no celular e espera o visual ser escolhido no computador. */ visualNoComputador?: boolean }
export interface MemoriaRemoto {
  ler(): Record<string, ObraLigada>
  gravar(m: Record<string, ObraLigada>): void
  /** Obras para religar quando o Atlas reabrir depois de uma atualização pedida pelo celular. Sem argumento: lê e esquece. */
  religar?(pastas?: string[]): string[]
}

export interface PontesRemoto {
  /** Agente de sucesso (27/12/2026). */
  objetivo?: PonteObjetivo
  /** Perguntas que mudam a construção (14/12/2026): a mesma conferência da tela da ideia do computador. */
  ideia?: PonteIdeia
  obras: PonteObras
  prototipo: PontePrototipo
  estilo: PonteEstilo
  batismo: PonteBatismo
  construcao: PonteConstrucao
  modos: PonteModoObra
  painel: PontePainel
  arquivos: PonteArquivos
  /** M58: a foto que o celular mandou para a Ajuda do Atlas (data URL). */
  aoFotoAjuda?: (dataUrl: string) => Promise<void> | void
  /** Testar a ideia (28/11/2026): o mesmo motor da aba do computador. */
  testar?: PonteTestar
  /** A Ajuda do Atlas (a mesma conversa do computador). */
  ajuda?: PonteAjuda
  forca?: PonteForca
  // Tudo pelo celular (Luiz, 28/11/2026): as mesmas pontes das telas do computador.
  contas?: PonteLigarContas
  /** Colocar no ar pela nuvem (11/12/2026): o "Liberar" / "Agora não" também pelo celular. */
  nuvem?: Pick<PonteNuvem, 'config' | 'liberarNoAr'>
  ocorrencias?: PonteOcorrencias
  travas?: Pick<PonteTravas, 'deixarPublico'>
  noAr?: PonteNoAr
  posobra?: PontePosObra
  /** Revisão geral (07/12/2026). */
  revisao?: PonteRevisao
  melhoria?: PonteMelhoria
  licenca?: PonteLicenca
  cota?: PonteCota
  tampa?: PonteTampa
  /** Agente de sucesso (27/12/2026): a tela do celular também é olhada pelo Claude daqui. */
  sucesso?: Pick<PonteSucesso, 'investigar'>
  /** M82: montar o app pronto (que é do cliente) como obra nova. */
  appsProntos?: { montar(segmento: string, nome: string): Promise<{ pasta: string; nome: string }> }
  /** Atualização do Atlas (a mesma do aviso "Versão nova" do computador). */
  atualizacao?: { pronta(): Promise<string | null>; instalar(): Promise<boolean>; situacao?(): Promise<{ versaoAtual: string } | null> }
  /** Para cifrar as chaves que vêm do celular (testes injetam um par conhecido). */
  chave?: () => Promise<ParDoNotebook>
}

const OCUPADO: Record<TipoPedido, string> = {
  obra_nova: 'Desenhando as telas', decisoes: 'Guardando as suas decisões', jeito: 'Guardando o visual e desenhando as telas', tampa: 'Ajustando a tampa', olhar: 'Olhando a tela com você', ajuste: 'Ajustando as telas', aprovar_telas: 'Pensando nos nomes', nome: 'Guardando o nome',
  construir: 'Preparando a obra', pausar: 'Pausando a obra', continuar: 'Continuando a obra', foto_ajuda: 'Levando a foto para a Ajuda',
  testar: 'Começando o teste da ideia', entrevistar: 'Entrevistando um agente',
  aprovar_etapa: 'Seguindo para a próxima etapa', decidir: 'Seguindo com a sua escolha', ajuda: 'A Ajuda do Atlas está respondendo',
  ligar_conta: 'Ligando a conta', chave_conta: 'Guardando a chave no cofre', ocorrencia: 'Resolvendo o que a obra pediu', trava: 'Deixando o projeto público',
  app_pronto: 'Montando o app pronto', publicar: 'Colocando no ar', mudanca: 'Cuidando da mudança', teste_pausa: 'Pausando o teste da ideia', repetir: 'Tentando de novo', modo: 'Mudando o jeito de acompanhar', atualizar: 'Atualizando o Atlas', revisao_geral: 'Cuidando da revisão geral',
}
const NAO_CONHECE = 'Essa obra não está neste notebook. Abra o Atlas no computador onde ela foi criada.'
const SEM_TESTE = 'Este notebook ainda não tem o teste da ideia. Atualize o Atlas no computador.'
const ATUALIZE = 'Este notebook ainda não sabe fazer isso pelo celular. Atualize o Atlas no computador.'
/** Ligar a conta pelo celular: o site abre no celular, não ao lado do notebook (retângulo vazio = não abre lá). */
const SEM_PAINEL = { x: 0, y: 0, width: 0, height: 0 }
const ERRO_NO_AR: Record<string, string> = {
  'nome-ocupado': 'Esse endereço já é de outra pessoa. Escolha outro nome.',
  'nome-invalido': 'Esse nome não serve para endereço: use só letras, números e hífen.',
  'ja-rodando': 'Já está colocando no ar. Acompanhe por aqui.',
  'nada-para-corrigir': 'A vistoria já não tem pontos para corrigir. Toque em Colocar no ar de novo.',
}

class ErroLeigo extends Error {}

const frase = (e: unknown) => (e instanceof ErroLeigo ? e.message : 'Não deu certo agora no notebook. Tente de novo daqui a pouco; se continuar, toque em Claude, no menu do celular.')

/** Nome provisório a partir do relato: as primeiras palavras, sem pontuação. Mais tarde o cliente escolhe o de verdade. */
export function nomeProvisorio(relato: string): string {
  const palavras = relato.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((p) => p.length > 2).slice(0, 4)
  return palavras.length ? palavras.join(' ').slice(0, 60) : 'Obra do celular'
}

function telasDoEstado(versao: { telas: TelaDesenhada[] } | undefined) {
  return (versao?.telas ?? []).map((t) => ({ nome: t.nome.slice(0, 60), pronta: true }))
}

export function criarExecutorRemoto(p: PontesRemoto, canal: CanalRemoto, memoria: MemoriaRemoto, opcoes: { intervaloProgressoMs?: number } = {}) {
  const fila: PedidoRemoto[] = []
  const conhecidos = new Set<string>()
  let atual: PedidoRemoto | null = null
  let rodando: Promise<void> | null = null
  /** Depois de uma entrevista, a batida fica mais rápida por uns minutos (a conversa não espera 20 s a cada pergunta). */
  let rapidoAte = 0
  const intervalo = opcoes.intervaloProgressoMs ?? 8000

  const ligada = (obraId: string): ObraLigada => {
    const o = memoria.ler()[obraId]
    if (!o) throw new ErroLeigo(NAO_CONHECE)
    return o
  }
  /** Pausar/continuar: além das obras criadas pelo celular, as criadas no notebook (o celular as conhece pelo nome da pasta,
   *  que é o id que o status manda). Achado em 26/11/2026: "Pausar" no celular não parava a obra criada no notebook. */
  const ligadaOuPasta = async (obraId: string): Promise<ObraLigada> => {
    const o = memoria.ler()[obraId]
    if (o) return o
    const pastas = await p.obras.listar().catch(() => [] as string[])
    if (pastas.includes(obraId)) return { pasta: obraId, nome: obraId.replace(/-/g, ' ') }
    throw new ErroLeigo(NAO_CONHECE)
  }
  const lembrar = (obraId: string, o: ObraLigada) => memoria.gravar({ ...memoria.ler(), [obraId]: o })

  // Tudo pelo celular (Luiz, 28/11/2026). O par de chaves mora no cofre do sistema (26/12/2026); sem cofre, só na memória.
  let par: ParDoNotebook | null = null
  const minhaChave = async () => (par ??= await (p.chave ?? criarChaveDoNotebook)())
  /** Arquivos mandados trancados pelo celular (parada ou pedido de mudança): baixa, destranca aqui e guarda na pasta da obra.
   *  Devolve os nomes guardados. Se um não abrir, nada segue e o celular manda de novo. */
  const baixarArquivos = async (pasta: string, bruto: unknown): Promise<string[]> => {
    const nomes: string[] = []
    const lista = Array.isArray(bruto) ? (bruto as { ref?: unknown; nome?: unknown }[]).slice(0, 3) : []
    if (lista.length && (!canal.arquivo || !p.arquivos.guardarDocumento)) throw new ErroLeigo(ATUALIZE)
    for (const a of lista) {
      let bytes: Uint8Array
      try { bytes = await (await minhaChave()).abrirBytes(await canal.arquivo!(String(a.ref))) } catch { throw new ErroLeigo('O arquivo não abriu no notebook (o Atlas foi reaberto depois que você mandou). Mande o arquivo de novo, por favor.') }
      try { nomes.push((await p.arquivos.guardarDocumento!(pasta, String(a.nome ?? 'arquivo'), b64(bytes))).nome) } catch (e) {
        const m = e instanceof Error ? e.message : ''
        throw new ErroLeigo(/tipo-nao-aceito/.test(m) ? 'O Atlas não aceita esse tipo de arquivo. Mande planilha, PDF, texto, Word ou foto.' : /grande-demais/.test(m) ? 'Esse arquivo passou de 5 MB. Mande um menor, por favor.' : 'O notebook não conseguiu guardar o arquivo. Mande o arquivo de novo, por favor.')
      }
    }
    return nomes
  }
  const abrirCifra = async (v: unknown): Promise<string> => {
    const c = v as Cifra
    try { return await (await minhaChave()).abrir(c) } catch { throw new ErroLeigo('A chave não abriu neste notebook (o Atlas foi reaberto depois que você mandou). Mande de novo, por favor.') }
  }
  let login: { conta: 'github' | 'hosp'; codigo: string; desde: number } | null = null
  let loginErro: string | null = null
  const momentoFalhas = new Map<string, { n: number; avisadoEm: number }>()
  let supabaseEntrada: { url: string; desde: number } | null = null
  /** O que o Atlas entendeu da mudança pedida pelo celular, esperando o OK (por obra). */
  type PlanoNaMemoria = { pedido: PedidoPosObra; plano: PlanoPosObra; previa?: PreviaPosObra; desenho?: number }
  const planos = new Map<string, PlanoNaMemoria>()
  /** O último pedido de cada obra que deu erro ("Tentar de novo" no celular). */
  const falhou = new Map<string, PedidoRemoto>()
  const ultimoErro = new Map<string, string>()
  const sugestoes = new Map<string, string | null>()
  const antes = new Map<string, { em: number; aviso: string | null }>()

  const vazio = (nome: string, fase: FaseProjeto, extra: Partial<ProjetoRemoto> = {}): ProjetoRemoto =>
    ({ nome, fase, progresso: { feitas: 0, total: 0, atual: '', telas: [] }, nomes: [], mensagem: '', ...extra })

  async function publicarTelas(obraId: string, o: ObraLigada, fase: FaseProjeto, extra: Partial<ProjetoRemoto> = {}) {
    const est = await p.prototipo.estado(o.pasta)
    const versao = est.versoes.find((v) => v.numero === est.atual) ?? est.versoes[est.versoes.length - 1]
    const telas = telasDoEstado(versao)
    // Grupo D2 (17/12/2026): no telefone, só as telas de celular, encaixadas na largura (nada rola para o lado).
    const doCel = versao ? telasDoCelular(versao.telas) : []
    const doc = doCel.length ? montarNavegavel(doCel, doCel[0].id, { celular: true }) : null
    await canal.projeto(obraId, vazio(o.nome, fase, { progresso: { feitas: telas.length, total: telas.length, atual: '', telas }, ...extra }), doc && doc.length <= MAX_DOC_CELULAR ? doc : undefined)
  }

  /** Enquanto o Claude desenha, publica o mapa com as telas que já ficaram prontas (só quando muda). */
  function acompanhar(obraId: string, o: ObraLigada, fase: FaseProjeto) {
    let ultimo = ''
    let vivo = true
    const passo = async () => {
      while (vivo) {
        await new Promise((r) => setTimeout(r, intervalo))
        if (!vivo || !p.prototipo.progresso) return
        const g = await p.prototipo.progresso(o.pasta).catch(() => null)
        if (!g || !vivo) continue
        const prontas = new Set(g.telas.map((t) => t.id))
        const telas = g.mapa.map((m) => ({ nome: m.nome.slice(0, 60), pronta: prontas.has(m.id) }))
        const proxima = g.mapa.find((m) => !prontas.has(m.id))
        const chave = JSON.stringify(telas)
        if (chave === ultimo) continue
        ultimo = chave
        await canal.projeto(obraId, vazio(o.nome, fase, { progresso: { feitas: prontas.size, total: g.mapa.length, atual: proxima?.nome.slice(0, 80) ?? '', telas } })).catch(() => {})
      }
    }
    void passo()
    return () => { vivo = false }
  }

  async function obraNova(ped: PedidoRemoto) {
    const relato = String(ped.dados.relato ?? '')
    const nome = nomeProvisorio(relato)
    // Reentrega depois de desligar no meio: reaproveita a pasta que já foi criada para este pedido.
    let o = memoria.ler()[ped.obra_id]
    if (!o) {
      // Luiz (21/12/2026 20h38): a obra guarda que veio do celular e quando (o cartão do Canteiro mostra "do celular · 14/12").
      const criada = await p.obras.criarSubpasta(nome, { origem: { de: 'celular', em: ped.criado_em } })
      o = { pasta: criada.pasta, nome }
      lembrar(ped.obra_id, o)
    }
    // Luiz (14/12/2026): antes de desenhar, o que faltou decidir. Sem resposta do Claude, segue sem perguntas (não trava o dono).
    if (p.ideia) {
      await canal.projeto(ped.obra_id, vazio(o.nome, 'desenhando', { progresso: { feitas: 0, total: 0, atual: 'Lendo a sua ideia', telas: [] } }))
      const conf = await p.ideia.conferir(relato, true).catch(() => null)
      if (conf && conf.faltam.length > 0) {
        lembrar(ped.obra_id, { ...o, pendente: ped.dados })
        return canal.projeto(ped.obra_id, vazio(o.nome, 'perguntas', { perguntas: conf.faltam }))
      }
    }
    if (modoDoVisual(ped.dados) === 'computador') return esperarVisualNoComputador(ped.obra_id, o, relato)
    return desenharObraNova(ped.obra_id, o, ped.dados, relato)
  }

  const modoDoVisual = (dados: Record<string, unknown>) => String(((dados.visual ?? {}) as { modo?: unknown }).modo ?? '')
  /** Luiz (18/12/2026 06h16): pelo celular, o visual se escolhe no computador (os 10 jeitos). A ideia fica guardada na pasta (o mapa
   *  começa em segundo plano, como no computador), nada é desenhado e o celular vê "no computador". */
  async function esperarVisualNoComputador(obraId: string, o: ObraLigada, relato: string) {
    void p.prototipo.mapear?.(o.pasta, o.nome, relato).catch(() => {})
    lembrar(obraId, { ...o, visualNoComputador: true })
    // M154 (Luiz, 19/12/2026, opção B): o celular também escolhe entre os 10 jeitos. O computador continua podendo escolher.
    await relatoGravado(o.pasta)
    return canal.projeto(obraId, vazio(o.nome, 'jeitos', { jeitos: await frasesDosJeitos(o.pasta) }))
  }
  /** O mapa grava o relato logo no começo; as frases dos jeitos leem o relato. Espera um pouco por ele (sem travar). */
  async function relatoGravado(pasta: string) {
    if (!p.prototipo.relato) return
    for (let i = 0; i < 20; i++) {
      if ((await p.prototipo.relato(pasta).catch(() => '')).trim()) return
      await new Promise((ok) => setTimeout(ok, 250))
    }
  }
  /** As frases dos 10 jeitos na ideia do cliente (guardadas na obra). Sem o Claude: as de exemplo, como no computador. */
  async function frasesDosJeitos(pasta: string): Promise<JeitosDaObra> {
    try {
      const r = await p.estilo.adaptarFrases(pasta, FRASES)
      const lista = limparFrases(Array.isArray(r) ? r : r?.frases)
      if (lista.every((x, i) => x === FRASES[i])) return { frases: [...lista], tema: 'barbearia' }
      const c = Array.isArray(r) ? undefined : r?.cores
      return { frases: [...lista], tema: temaValido(Array.isArray(r) ? undefined : r?.tema), ...(c === 'quentes' || c === 'frias' ? { cores: c } : {}) }
    } catch { return { frases: [...FRASES], tema: 'barbearia' } }
  }
  /** M154: o jeito escolhido no celular (com ou sem ajuste) vira o visual da obra e o protótipo é desenhado com ele. */
  async function jeitoDoCelular(ped: PedidoRemoto) {
    const o = ligada(ped.obra_id)
    if (!o.visualNoComputador) throw new ErroLeigo('O visual desta obra já foi escolhido (no computador ou aqui). As telas seguem com ele.')
    const k = Number(ped.dados.k)
    const base = JEITOS.find((j) => j.k === k)
    const t = (ped.dados.trio ?? {}) as Record<string, unknown>
    if (!base || !['a', 'b', 'c'].every((q) => typeof t[q] === 'string')) throw new ErroLeigo('Esse jeito não existe. Escolha um dos 10 de novo.')
    const trioPedido = { a: String(t.a), b: String(t.b), c: String(t.c) }
    await canal.projeto(ped.obra_id, vazio(o.nome, 'desenhando', { progresso: { feitas: 0, total: 0, atual: typeof ped.dados.ajuste === 'string' ? 'Aplicando o seu ajuste' : 'Guardando o visual', telas: [] } }))
    const { frases, tema } = await frasesDosJeitos(o.pasta)
    let jeito = base, trio = trioPedido, desenho: DesenhoJeito | undefined = undefined
    if (typeof ped.dados.ajuste === 'string' && p.estilo.novoJeito) {
      const extra = jeitoNovoValido(await p.estilo.novoJeito(o.pasta, { print: null, extra: '', feitos: [], ajuste: { base: k, texto: ped.dados.ajuste } }))
      if (!extra) throw new ErroLeigo('Não consegui aplicar o seu ajuste agora. Escolha o jeito de novo e tente outra vez.')
      jeito = { ...JEITOS[extra.base - 1], nome: extra.nome, de: extra.de }
      trio = extra.trio
      desenho = extra.desenho
    }
    const doEstilo = estiloDoJeito(jeito, trio)
    await p.estilo.materializar(o.pasta, { tipo: 'jeito', jeito: desenho ? { k: jeito.k, desenhado: true, nome: jeito.nome, de: jeito.de } : { k: jeito.k }, estilo: doEstilo, telas: telasParaGuardar(jeito, frases, trio, temaValido(tema), desenho) })
    const semEspera: ObraLigada = { ...o }
    delete semEspera.visualNoComputador
    lembrar(ped.obra_id, semEspera)
    const relato = (await p.prototipo.relato?.(o.pasta).catch(() => '')) ?? ''
    const parar = acompanhar(ped.obra_id, semEspera, 'desenhando')
    try { await p.prototipo.desenhar(o.pasta, o.nome, { ...doEstilo, id: `jeito-${jeito.k}` }, relato.replace(/^# Relato do cliente\s*/, '').trim()) } finally { parar() }
    await publicarTelas(ped.obra_id, semEspera, 'telas_prontas')
  }
  /** O visual foi escolhido no computador: o celular acompanha o desenho e, com o protótipo pronto, recebe as telas. */
  const visualVisto = new Map<string, FaseProjeto>()
  async function visualNoComputadorAndou() {
    if (!p.obras.situacao) return
    for (const [id, o] of Object.entries(memoria.ler())) {
      if (!o.visualNoComputador) continue
      const s = await p.obras.situacao(o.pasta).catch(() => null)
      if (!s) continue
      if (s.prototipo) {
        const semEspera: ObraLigada = { ...o }
        delete semEspera.visualNoComputador
        lembrar(id, semEspera)
        visualVisto.delete(id)
        await publicarTelas(id, semEspera, s.marca ? 'pronto_para_construir' : 'telas_prontas').catch(() => {})
      } else if (s.estilo && visualVisto.get(id) !== 'desenhando') {
        visualVisto.set(id, 'desenhando')
        await canal.projeto(id, vazio(o.nome, 'desenhando', { progresso: { feitas: 0, total: 0, atual: 'Desenhando as telas no visual que você escolheu', telas: [] } })).catch(() => {})
      }
    }
  }

  /** As decisões do dono chegaram do celular: entram no relato e a obra nova segue para o desenho. */
  async function decisoes(ped: PedidoRemoto) {
    const o = ligada(ped.obra_id)
    if (!o.pendente) throw new ErroLeigo('Esta obra não está esperando perguntas. Abra a obra de novo no celular.')
    const linhas = Array.isArray(ped.dados.linhas) ? ped.dados.linhas.map(String) : []
    const bloco = blocoDecisoes(linhas)
    const relato = [String(o.pendente.relato ?? ''), bloco].filter(Boolean).join('\n\n')
    const dados = o.pendente
    const semPendente: ObraLigada = { ...o }
    delete semPendente.pendente
    lembrar(ped.obra_id, semPendente)
    if (modoDoVisual(dados) === 'computador') return esperarVisualNoComputador(ped.obra_id, semPendente, relato)
    return desenharObraNova(ped.obra_id, semPendente, dados, relato)
  }

  async function desenharObraNova(obraId: string, o: ObraLigada, dados: Record<string, unknown>, relato: string) {
    const v = (dados.visual ?? {}) as { modo?: string; observacao?: string; cores?: string[]; referencias?: string[] }
    const ped = { obra_id: obraId }
    await canal.projeto(ped.obra_id, vazio(o.nome, 'desenhando', { progresso: { feitas: 0, total: 0, atual: 'Lendo a sua ideia', telas: [] } }))
    // Fotos do celular: para a pasta da obra, para o Claude olhar junto.
    const prints: string[] = []
    for (const [i, id] of (v.referencias ?? []).entries()) {
      const dataUrl = await canal.referencia(id)
      if (!p.arquivos.guardarImagem) break
      // A marca do cliente vai para estilo/identidade, onde o design system lê (14/12/2026); referências de apps, para estilo/referencias.
      const g = v.modo === 'marca' ? await p.arquivos.guardarImagem(o.pasta, `celular-${i + 1}`, dataUrl, 'estilo/identidade') : await p.arquivos.guardarImagem(o.pasta, `celular-${i + 1}`, dataUrl)
      prints.push(g.nome)
    }
    const extra = [v.observacao, (v.cores ?? []).length ? `Cores que o cliente escolheu: ${(v.cores ?? []).join(', ')}` : ''].filter(Boolean).join('\n')
    let estilo: EstiloProposto | null = null
    if (v.modo === 'marca') {
      await p.estilo.materializar(o.pasta, { tipo: 'identidade', identidade: { arquivos: prints, cores: (v.cores ?? []).join(' '), ...(prints[0] ? { logo: prints[0] } : {}) } })
    } else {
      const entrada: EntradaEstilo = { referencias: [...prints.map((n) => ({ tipo: 'print' as const, valor: n })), ...(extra ? [{ tipo: 'fala' as const, valor: extra }] : [])], sentimentos: [], extra }
      const propostos = await p.estilo.propor(entrada, o.pasta)
      estilo = propostos[0] ?? null
      if (estilo) await p.estilo.materializar(o.pasta, { tipo: 'estilo', estilo, entrada })
    }
    const parar = acompanhar(ped.obra_id, o, 'desenhando')
    try { await p.prototipo.desenhar(o.pasta, o.nome, estilo, relato) } finally { parar() }
    await publicarTelas(ped.obra_id, o, 'telas_prontas')
  }

  async function executar(ped: PedidoRemoto) {
    switch (ped.tipo) {
      case 'obra_nova': return obraNova(ped)
      case 'decisoes': return decisoes(ped)
      case 'jeito': return jeitoDoCelular(ped)
      case 'ajuste': {
        // Ideias do teste (28/11/2026) também chegam aqui, e podem ser de uma obra criada no computador: aí só cria a versão nova
        // do protótipo (o dono aprova na aba Protótipo). A resposta leva a versão para o celular mostrar.
        if (!memoria.ler()[ped.obra_id]) { const o = await ligadaOuPasta(ped.obra_id); const r = await p.prototipo.ajustar(o.pasta, String(ped.dados.texto ?? '')); return `versao:${r.estado.atual}` }
        const o = ligada(ped.obra_id)
        await canal.projeto(ped.obra_id, vazio(o.nome, 'ajustando', { progresso: { feitas: 0, total: 0, atual: 'Ajustando as telas', telas: [] } }))
        const r = await p.prototipo.ajustar(o.pasta, String(ped.dados.texto ?? ''))
        await publicarTelas(ped.obra_id, o, 'telas_prontas')
        return `versao:${r.estado.atual}`
      }
      case 'aprovar_telas': {
        const o = ligada(ped.obra_id)
        await canal.projeto(ped.obra_id, vazio(o.nome, 'pensando_nomes'))
        const nomes = await p.batismo.sugerir(o.pasta, o.nome)
        lembrar(ped.obra_id, { ...o, nomes })
        return canal.projeto(ped.obra_id, vazio(o.nome, 'nomes_prontos', { nomes: nomes.slice(0, 3).map((n) => ({ nome: n.nome.slice(0, 60), porque: n.porque.slice(0, 140) })) }))
      }
      case 'nome': {
        const o = ligada(ped.obra_id)
        const nome = String(ped.dados.nome ?? '').slice(0, 60)
        const sugerido = o.nomes?.find((n) => n.nome === nome)
        await p.batismo.batizar(o.pasta, sugerido ? { origem: 'sugestao', nome, slogan: sugerido.slogan, logo: sugerido.logo } : { origem: 'cliente', nome, slogan: '', logo: null })
        lembrar(ped.obra_id, { ...o, nome })
        return canal.projeto(ped.obra_id, vazio(nome, 'pronto_para_construir'))
      }
      case 'construir': {
        const o = ligada(ped.obra_id)
        const modo: ModoObra = ped.dados.modo === 'passo' ? 'passo-a-passo' : 'automatico'
        // A tampa (TP1Tampa): pelo celular a pessoa escolhe na mesma hora em que manda construir.
        if (ped.dados.tampa === true && p.tampa) await p.tampa.ajustar().catch(() => null)
        const plano = await p.construcao.planejar(o.pasta, o.nome)
        await p.modos.gravar(o.pasta, modo)
        // O que o sistema vai ter (29/11/2026): pelo celular vale o que o Atlas viu nas telas; mudar depois é pelo Pedir mudança.
        if (plano.capacidades) await p.construcao.iniciar(o.pasta, o.nome, modo, plano.etapas, undefined, plano.capacidades)
        else await p.construcao.iniciar(o.pasta, o.nome, modo, plano.etapas)
        await canal.projeto(ped.obra_id, vazio(o.nome, 'construindo', { progresso: { feitas: 0, total: plano.etapas.length, atual: plano.etapas[0]?.nome.slice(0, 80) ?? '', telas: [] } }))
        return publicarStatus()
      }
      case 'pausar': { const o = await ligadaOuPasta(ped.obra_id); await p.painel.pausar(o.pasta); return publicarStatus(true) }
      // Igual ao Retomar do notebook: se a cota já renovou, retoma por ela; senão religa.
      case 'continuar': {
        const o = await ligadaOuPasta(ped.obra_id)
        // Luiz, 11/12/2026 08h45: com a nuvem terminando um passo, o pedido fica guardado e o notebook pega a obra sozinho quando ela
        // entregar (o cartão da obra no celular explica). Não é erro.
        try { await religarLinha({ painel: p.painel, cota: p.cota }, o.pasta) } catch (e) { if (!(e instanceof Error && e.message === 'obra-na-nuvem')) throw e }
        return publicarStatus(true)
      }
      case 'foto_ajuda': { const d = await canal.referencia(String(ped.dados.referencia ?? '')); await p.aoFotoAjuda?.(d); return }
      case 'testar': {
        if (!p.testar) throw new ErroLeigo(SEM_TESTE)
        const o = await ligadaOuPasta(ped.obra_id)
        const testes = await p.testar.listar(o.pasta)
        // Já tem um rodando (reentrega depois de desligar no meio, ou dois toques): não começa outro, só mostra o que está rodando.
        if (testes.some((t) => t.estado === 'rodando' || t.estado === 'pausado-cota')) return publicarTeste(ped.obra_id, o.pasta, true)
        const anterior = ped.dados.mesmos === true ? testes.find((t) => t.estado === 'pronto') ?? null : null
        const est = await p.prototipo.estado(o.pasta).catch(() => null)
        const versao = est && est.versoes.length ? `v${est.atual}` : null
        await p.testar.iniciar(o.pasta, { quantidade: Number(ped.dados.quantidade) as 100 | 250 | 500 | 1000, mesmosDe: anterior?.n ?? null, versao })
        return publicarTeste(ped.obra_id, o.pasta, true)
      }
      // Destravar pelo celular (Luiz, 28/11/2026): os mesmos botões do painel do notebook.
      case 'aprovar_etapa': { const o = await ligadaOuPasta(ped.obra_id); await p.painel.aprovarEtapa(o.pasta); return publicarStatus(true) }
      case 'decidir': {
        const o = await ligadaOuPasta(ped.obra_id)
        if (!p.painel.decidir) throw new ErroLeigo('Este notebook ainda não sabe receber a escolha pelo celular. Atualize o Atlas no computador.')
        await p.painel.decidir(o.pasta, String(ped.dados.opcao ?? ''))
        return publicarStatus(true)
      }
      case 'ajuda': {
        if (!p.ajuda) throw new ErroLeigo('Este notebook ainda não tem a Ajuda pelo celular. Atualize o Atlas no computador.')
        const o = await ligadaOuPasta(ped.obra_id)
        // Força total pelo celular (Luiz, 02/01/2027): o Claude abre no aplicativo do telefone; aqui a obra para e, na volta, é conferida.
        if (ped.dados.acao === 'forca_abriu' || ped.dados.acao === 'forca_voltou' || ped.dados.acao === 'forca_nao') {
          if (!p.forca) throw new ErroLeigo(ATUALIZE)
          if (ped.dados.acao === 'forca_abriu') { await p.forca.abrir(o.pasta, { onde: 'celular' }); return publicarStatus(true) }
          const v = await p.forca.voltou(o.pasta, ped.dados.acao === 'forca_voltou')
          const conv = conversasAjuda.get(ped.obra_id) ?? []
          let dito = 'A obra voltou para o Atlas. Me conte o que ainda está errado, que eu continuo daqui.'
          if (ped.dados.acao === 'forca_voltou') {
            dito = 'Não vi nenhuma mudança feita pelo Claude no código da obra. Se ele ainda não juntou o conserto, abra de novo e peça para ele terminar. A obra voltou ao normal.'
            if (v.mudou) {
              if (!p.posobra || !p.licenca) throw new ErroLeigo(ATUALIZE)
              try { await corrigirNaObra(p.posobra, p.licenca, o.pasta, conv.map((x) => ({ de: x.de, texto: x.texto })), pedidoDeConferencia(v)) } catch (e) { if (e instanceof SemLicencaError) throw new ErroLeigo(recadoLicenca(e.motivo)); throw e }
              dito = 'Vi o que o Claude mudou. O Atlas está conferindo tudo: lê as mudanças, testa e repete o seu passo. Quando ficar pronto, você coloca no ar.'
            }
          }
          conversasAjuda.set(ped.obra_id, [...conv, { de: 'atlas' as const, texto: dito }].slice(-12))
          return publicarStatus(true)
        }
        // "Pode corrigir" pelo celular (Luiz, 01/12/2026): o notebook guardou o que corrigir; começa a correção na obra.
        // Luiz (09/12/2026, 19h10): pedido NOVO (design, função) é proposta: monta "Como vai ficar" como em Pedir mudança, sem mexer.
        if (ped.dados.acao === 'propor') {
          const of = ofertasAjuda.get(ped.obra_id)
          if (!of?.mudar) throw new ErroLeigo('O notebook não lembra mais o que você pediu (o Atlas foi reaberto). Conte de novo, por favor.')
          if (!p.posobra) throw new ErroLeigo(ATUALIZE)
          const pedido: PedidoPosObra = { tipo: 'mudar', texto: of.oQue, prints: [] }
          const plano = await p.posobra.entender(o.pasta, pedido)
          planos.set(ped.obra_id, { pedido, plano })
          if (plano.mexeNaTela && p.posobra.previa && !plano.politica?.bloqueia) await desenharPrevia(ped.obra_id, o)
          ofertasAjuda.delete(ped.obra_id)
          const conv = (conversasAjuda.get(ped.obra_id) ?? []).map((t) => { const x = { ...t }; delete x.propor; delete x.corrigir; return x })
          conv.push({ de: 'atlas', texto: plano.politica?.bloqueia ? 'Esse pedido o Atlas não faz. Veja o motivo na obra.' : 'Pronto: a proposta está na obra. Abra a obra para ver Como vai ficar e dar o seu OK. Nada muda antes disso.' })
          conversasAjuda.set(ped.obra_id, conv.slice(-12))
          return publicarStatus(true)
        }
        if (ped.dados.acao === 'corrigir') {
          const of = ofertasAjuda.get(ped.obra_id)
          if (!of) throw new ErroLeigo('O notebook não lembra mais o que corrigir (o Atlas foi reaberto). Conte de novo o que aconteceu, por favor.')
          if (!p.posobra || !p.licenca) throw new ErroLeigo(ATUALIZE)
          let r
          try { r = await corrigirNaObra(p.posobra, p.licenca, o.pasta, of.turnos, of.oQue) } catch (e) {
            if (e instanceof SemLicencaError) throw new ErroLeigo(recadoLicenca(e.motivo))
            if (e instanceof Error && e.message === 'politica-bloqueado') throw new ErroLeigo('Esse pedido o Atlas não faz (é um sistema que constrói sistemas).')
            throw e
          }
          if (p.forca && !mesmoProblema(of.turnos)) await p.forca.resolvido(o.pasta).catch(() => null)
          ofertasAjuda.delete(ped.obra_id)
          const conv = (conversasAjuda.get(ped.obra_id) ?? []).map((t) => { const x = { ...t }; delete x.corrigir; return x })
          conv.push({ de: 'atlas', texto: r.naFila
            ? 'Combinado. A obra está trabalhando agora: assim que terminar a parte que está fazendo agora, o Atlas começa esta correção sozinho, antes de qualquer outra coisa.'
            : 'Pronto. O Atlas já está corrigindo isso na obra: ele repete o seu passo, acha a causa, corrige e testa. Quando ficar pronto, a correção aparece para você conferir na obra.' })
          conversasAjuda.set(ped.obra_id, conv.slice(-12))
          return publicarStatus(true)
        }
        const msg = String(ped.dados.mensagem ?? '').slice(0, 1000)
        if (p.forca && NAO_DEU.test(msg)) await p.forca.naoDeu(o.pasta).catch(() => null)
        const conversa = conversasAjuda.get(ped.obra_id) ?? []
        conversa.push({ de: 'cliente', texto: msg })
        conversasAjuda.set(ped.obra_id, conversa)
        const m = ultimoMomento.get(ped.obra_id)?.m
        const f = falhou.get(ped.obra_id)
        const erro = m ? { titulo: m.titulo, detalhe: [m.texto, m.fala].filter(Boolean).join(' ') } : f ? { titulo: `O pedido "${OCUPADO[f.tipo]}" deu erro no notebook.`, detalhe: ultimoErro.get(ped.obra_id) ?? '' } : null
        const bruta = await p.ajuda.conversar({ origem: 'erro', obra: o.nome, pasta: o.pasta, onde: 'a obra (o dono está no celular, longe do notebook)', ...(erro ? { erro } : {}) }, conversa.slice(0, -1).map((x) => ({ de: x.de, texto: x.texto })), msg)
        // O Atlas é a solução: o que precisa mexer na obra (ou que a Ajuda não resolveu conversando) vira "Pode corrigir".
        const mudar = bruta.mudar ?? ''
        const oQue = mudar || bruta.corrigir || (bruta.naoResolvido ? SEM_CAUSA_AJUDA : '')
        const turnos = [...conversa.map((x) => ({ de: x.de, texto: x.texto })), { de: 'atlas' as const, texto: bruta.texto }]
        // Só com a obra já em construção (antes disso, o ajuste é no protótipo).
        const comPlano = !!oQue && !!p.posobra && ((await p.painel.ler(o.pasta).catch(() => null))?.tarefas ?? 0) > 0
        // Sem o botão no celular, o texto não manda tocar nele. A escolha da obra tem os botões na própria obra.
        const r = bruta.escolha ? { ...bruta, depois: 'Escolha nos botões da obra, aqui no celular: assim que você escolher, ela segue sozinha.' } : comPlano ? bruta : semBotaoQueNaoExiste(bruta)
        if (comPlano) ofertasAjuda.set(ped.obra_id, { oQue, turnos, ...(mudar ? { mudar: true } : {}) })
        for (const t of conversa) { delete t.corrigir; delete t.propor }
        conversa.push({ de: 'atlas', texto: [r.texto, r.depois].filter(Boolean).join(' '), ...(r.passos?.length ? { passos: r.passos } : {}), ...(r.pagina ? { pagina: urlDaPagina(r.pagina) } : {}), ...(comPlano ? (mudar ? { propor: true } : { corrigir: true }) : {}) })
        conversasAjuda.set(ped.obra_id, conversa.slice(-12))
        // Projeto ainda sem construção (não tem momento no status): a resposta vai num momento só dele.
        if (!ultimoMomento.has(ped.obra_id)) await publicarMomento(ped.obra_id, { nivel: 'defeito', selo: 'Com defeito', rotulo: 'DEU ERRO', titulo: 'Este passo não terminou no notebook.', texto: ultimoErro.get(ped.obra_id) ?? '', acoes: ['ajuda'] }, true)
        return publicarStatus(true)
      }
      case 'ligar_conta': {
        if (!p.contas) throw new ErroLeigo(ATUALIZE)
        const conta = ped.dados.conta === 'hosp' ? 'hosp' : 'github'
        // Igor (26/12/2026): 10 toques com o computador desligado viravam 10 logins em fila, um derrubando o código do outro.
        if (Date.now() - Date.parse(ped.criado_em) > 15 * 60_000) throw new ErroLeigo('Este pedido ficou velho. Toque em Ligar de novo: o código aparece na hora.')
        if (login?.conta === conta && Date.now() - login.desde < 2 * 60_000) return publicarNotebook(true)
        const r = await p.contas.ligar(conta, SEM_PAINEL)
        login = { conta, codigo: r.codigo, desde: Date.now() }
        loginErro = null
        rapidoAte = Date.now() + 10 * 60_000
        return publicarNotebook(true)
      }
      case 'chave_conta': {
        if (ped.dados.conta === 'noar') {
          // Luiz, 11/12/2026 20h24: "Liberar" / "Agora não" o colocar no ar pela nuvem, pelo celular.
          if (!p.nuvem?.liberarNoAr) throw new ErroLeigo(ATUALIZE)
          await p.nuvem.liberarNoAr(ped.dados.sim === true)
          return publicarNotebook(true)
        }
        if (!p.contas) throw new ErroLeigo(ATUALIZE)
        if (ped.dados.conta === 'pagamento') {
          // Pagamento da obra (30/11/2026): a chave do Stripe ou do Asaas, cifrada; o gateway sai do começo dela.
          if (!p.contas.chavePagamento) throw new ErroLeigo(ATUALIZE)
          const g = await p.contas.chavePagamento(await abrirCifra(ped.dados.cifra))
          if (!g.ok) throw new ErroLeigo(g.motivo === 'formato' ? 'Essa não parece a chave secreta do Asaas ($aact_…) nem do Stripe (sk_…). Copie de novo no site.' : g.motivo === 'recusada' ? 'O site do pagamento recusou essa chave. Gere uma nova e mande de novo.' : 'O notebook está sem internet agora. Tente de novo daqui a pouco.')
          esquecerContas(['pagamento'])
          return contasLigadas()
        }
        if (ped.dados.conta === 'github') {
          if (!p.contas.chaveGithub) throw new ErroLeigo(ATUALIZE)
          const g = await p.contas.chaveGithub(await abrirCifra(ped.dados.cifra))
          if (!g.ok) throw new ErroLeigo(g.motivo === 'permissoes' ? 'Essa chave do GitHub não tem as permissões que o Atlas precisa. Crie outra pelo botão "Abrir o site do GitHub", sem mudar o que já vem marcado.' : g.motivo === 'formato' ? 'Essa não parece a chave do GitHub (começa com ghp_). Copie de novo no site.' : g.motivo === 'recusada' ? 'O GitHub não aceitou essa chave. Crie outra no site e mande de novo.' : 'O notebook está sem internet agora. Tente de novo daqui a pouco.')
          return contasLigadas()
        }
        if (ped.dados.conta === 'vercel') {
          // Vercel por chave (Luiz, 11/12/2026): a mesma chave serve ao notebook e à nuvem do GitHub; conferida na Vercel.
          if (!p.contas.chaveVercel) throw new ErroLeigo(ATUALIZE)
          const v = await p.contas.chaveVercel(await abrirCifra(ped.dados.cifra))
          if (!v.ok) throw new ErroLeigo(v.motivo === 'formato' ? 'Essa não parece a chave da Vercel. Copie de novo pelo botão Copy do site.' : v.motivo === 'recusada' ? 'A Vercel não aceitou essa chave. Crie outra no site (Create Token) e mande de novo.' : 'O notebook está sem internet agora. Tente de novo daqui a pouco.')
          return contasLigadas()
        }
        if (ped.dados.conta === 'fly') {
          // Fly.io (29/11/2026): a mesma chave cifrada, conferida no próprio Fly.io pelo notebook.
          if (!p.contas.chaveFly) throw new ErroLeigo(ATUALIZE)
          const f = await p.contas.chaveFly(await abrirCifra(ped.dados.cifra))
          if (!f.ok) throw new ErroLeigo(f.motivo === 'formato' ? 'Essa chave não tem o formato do Fly.io (começa com FlyV1 fm2_). Copie de novo.' : f.motivo === 'recusada' ? 'O Fly.io recusou essa chave. Crie uma nova no site (Create token) e mande de novo.' : 'O notebook está sem internet agora. Tente de novo daqui a pouco.')
          esquecerContas(['fly'])
          return contasLigadas()
        }
        if (ped.dados.conta === 'supabase' && ped.dados.etapa === 'entrar') {
          // Sem chave (03/12/2026): o notebook cria o pedido de entrada e manda só o endereço; o celular abre o site.
          if (!p.contas.supabaseEndereco) throw new ErroLeigo(ATUALIZE)
          supabaseEntrada = { url: await p.contas.supabaseEndereco(), desde: Date.now() }
          rapidoAte = Date.now() + 10 * 60_000
          return publicarNotebook(true)
        }
        if (ped.dados.conta === 'supabase' && ped.dados.etapa === 'codigo') {
          if (!p.contas.supabaseCodigo) throw new ErroLeigo(ATUALIZE)
          const s = await p.contas.supabaseCodigo(String(ped.dados.codigo ?? '').trim().slice(0, 80))
          if (!s.ok) {
            if (s.motivo === 'sem-pedido') supabaseEntrada = null
            throw new ErroLeigo(s.motivo === 'codigo' ? 'O Supabase não reconheceu esse código. Confira no site e digite de novo.' : s.motivo === 'sem-pedido' ? 'Esse pedido de entrada venceu. Toque em “Ligar o Supabase” de novo.' : s.motivo === 'sem-internet' ? 'O notebook está sem internet agora. Tente de novo daqui a pouco.' : 'O Supabase não aceitou a entrada desta vez. Toque em “Ligar o Supabase” de novo.')
          }
          supabaseEntrada = null
          return contasLigadas()
        }
        const r = await p.contas.chaveSupabase(await abrirCifra(ped.dados.cifra))
        if (!r.ok) throw new ErroLeigo(r.motivo === 'formato' ? 'Essa chave não tem o formato do Supabase (começa com sbp_). Copie de novo.' : r.motivo === 'recusada' ? 'O Supabase recusou essa chave. Crie uma nova no site e mande de novo.' : 'O notebook está sem internet agora. Tente de novo daqui a pouco.')
        return contasLigadas()
      }
      case 'ocorrencia': {
        if (!p.ocorrencias) throw new ErroLeigo(ATUALIZE)
        const o = await ligadaOuPasta(ped.obra_id)
        const id = Number(ped.dados.id)
        if (ped.dados.acao === 'adiar') await p.ocorrencias.adiar(o.pasta, id)
        else {
          // Arquivos que a obra pediu, mandados pelo celular (04/12/2026): baixa o embrulho, destranca aqui e guarda na pasta
          // da obra ANTES de fechar a parada. Se um não abrir, a parada fica aberta e o celular manda de novo.
          const nomes = await baixarArquivos(o.pasta, ped.dados.arquivos)
          await p.ocorrencias.resolver(o.pasta, id, ped.dados.cifra ? await abrirCifra(ped.dados.cifra) : undefined, nomes.length ? nomes : undefined)
        }
        return publicarStatus(true)
      }
      case 'trava': {
        if (!p.travas) throw new ErroLeigo(ATUALIZE)
        const o = await ligadaOuPasta(ped.obra_id)
        await p.travas.deixarPublico(o.pasta)
        return publicarStatus(true)
      }
      case 'publicar': {
        const o = await ligadaOuPasta(ped.obra_id)
        try {
          if (ped.dados.acao === 'agora' || ped.dados.acao === 'escolhidas') { if (!p.posobra?.publicarAgora) throw new ErroLeigo(ATUALIZE); 
            const ids = ped.dados.acao === 'escolhidas' ? (Array.isArray(ped.dados.ids) ? ped.dados.ids.map(String) : []) : undefined
            try { await (ids ? p.posobra.publicarAgora(o.pasta, o.nome, ids) : p.posobra.publicarAgora(o.pasta, o.nome)) } catch (e) {
              const t = textoDaEscolha(e, await p.posobra.historico(o.pasta).catch(() => []))
              throw t ? new ErroLeigo(t) : e
            }
          }
          else { if (!p.noAr || p.noAr.indisponivel) throw new ErroLeigo(ATUALIZE); if (ped.dados.acao === 'corrigir') await p.noAr.corrigir(o.pasta); 
            // Já publicada: publica só o que está pronto e devolve a obra (nunca o que está pela metade).
            else if (p.posobra?.publicarAgora && (await p.noAr.estado(o.pasta).catch(() => null))?.fase === 'noar') await p.posobra.publicarAgora(o.pasta, String(ped.dados.nome || o.nome))
            else await p.noAr.iniciar(o.pasta, String(ped.dados.nome ?? '')) }
        } catch (e) {
          if (e instanceof Error && ERRO_NO_AR[e.message]) throw new ErroLeigo(ERRO_NO_AR[e.message])
          if (e instanceof ErroLeigo) throw e
          throw new ErroLeigo(textoDaTrava(e, 'Colocar no ar'))
        }
        sugestoes.delete(o.pasta)
        return publicarStatus(true)
      }
      case 'mudanca': {
        if (ped.dados.etapa === 'objetivo' || ped.dados.etapa === 'objetivo_prova') {
          if (!p.objetivo) throw new ErroLeigo(ATUALIZE)
          const { pasta } = await ligadaOuPasta(ped.obra_id)
          try { await (ped.dados.etapa === 'objetivo' ? p.objetivo.gravar(pasta, String(ped.dados.texto ?? '')) : p.objetivo.provar(pasta, ped.dados.funcionou === true)) } catch (e) { throw new ErroLeigo(textoDaTrava(e, 'Não consegui guardar.')) }
          return publicarStatus(true)
        }
        if (!p.posobra) throw new ErroLeigo(ATUALIZE)
        const o = await ligadaOuPasta(ped.obra_id)
        const etapa = ped.dados.etapa
        if (etapa === 'entender') {
          // Print mandado pelo celular (03/12/2026): o notebook baixa a foto e guarda nos prints do pedido.
          const prints: string[] = []
          for (const [i, ref] of (Array.isArray(ped.dados.referencias) ? ped.dados.referencias : []).slice(0, 3).entries()) {
            if (typeof ref !== 'string' || !p.arquivos.guardarImagem) break
            prints.push((await p.arquivos.guardarImagem(o.pasta, `celular-${i + 1}`, await canal.referencia(ref), 'posobra/prints')).nome)
          }
          // Arquivo do pedido (Luiz, 25/12/2026: um documento .md mandado pelo celular): baixa, destranca e guarda em arquivos-do-cliente.
          const docs = await baixarArquivos(o.pasta, ped.dados.arquivos)
          const textoPedido = String(ped.dados.texto ?? '').trim() || (docs.length ? `Siga o que está no ${docs.length === 1 ? 'arquivo que mandei' : 'arquivos que mandei'}: ${docs.join(', ')}.` : '')
          const pedido: PedidoPosObra = { tipo: 'mudar', texto: textoPedido, prints, ...(docs.length ? { arquivos: docs } : {}) }
          // Lista de pedidos (Luiz, 10/12/2026): o pedido entra na lista e o Atlas desenha; o celular acompanha pela lista.
          // Luiz (24/12/2026 20h44): o pedido novo substitui o plano que ainda esperava "Pode fazer" (senão o celular segue mostrando o antigo e o toque refaz o antigo).
          if (p.posobra.adicionarPedido) {
            planos.delete(ped.obra_id)
            const g = await p.posobra.guardado?.(o.pasta).catch(() => null)
            if (g?.etapa === 'entendido') await p.posobra.descartarGuardado?.(o.pasta)
            await p.posobra.adicionarPedido(o.pasta, pedido); return publicarStatus(true)
          }
          const plano = await p.posobra.entender(o.pasta, pedido)
          planos.set(ped.obra_id, { pedido, plano })
          // Mexe na tela: desenha antes, como no computador (Luiz, 01/12/2026).
          if (plano.mexeNaTela && p.posobra.previa && !plano.politica?.bloqueia) await desenharPrevia(ped.obra_id, o)
          // Conta nova pedida pela mudança: o celular passa a mostrar "falta ligar o Fly.io" (se já estiver ligada, some sozinha).
          if (plano.contasNovas?.length) { pedirContas(plano.contasNovas, o.nome); await publicarNotebook(true) }
        } else if (etapa === 'continuar_guardado' || etapa === 'descartar_guardado') {
          const g = await p.posobra.guardado?.(o.pasta).catch(() => null)
          if (etapa === 'descartar_guardado') { await p.posobra.descartarGuardado?.(o.pasta); planos.delete(ped.obra_id) }
          else {
            if (!g) throw new ErroLeigo('Esse pedido não está mais guardado. Conte de novo, por favor.')
            const plano = await p.posobra.entender(o.pasta, g.pedido)
            planos.set(ped.obra_id, { pedido: g.pedido, plano })
            if (plano.mexeNaTela && p.posobra.previa && !plano.politica?.bloqueia) await desenharPrevia(ped.obra_id, o)
          }
        } else if (etapa === 'fazer') {
          const pl = (await planoGuardado(ped.obra_id, o.pasta)).pl
          // Luiz (24/12/2026 20h45): o celular demora até 20 s para mostrar que começou; um segundo toque em "Pode fazer" não refaz nem vira erro.
          if (!pl && (fezAgora.get(ped.obra_id) ?? 0) > Date.now() - 10 * 60_000) return 'A mudança já começou: acompanhe aqui.'
          if (!pl) throw new ErroLeigo('O notebook não lembra mais o que você pediu (o Atlas foi reaberto). Peça a mudança de novo, por favor.')
          if (pl.plano.politica?.bloqueia) throw new ErroLeigo('Esse pedido o Atlas não faz. Veja o motivo na mudança pedida.')
          if (!p.licenca) throw new ErroLeigo(ATUALIZE)
          try { await executarComLicenca(p.licenca, p.posobra, o.pasta, pl.pedido, pl.previa ? { ...pl.plano, previa: { versao: pl.previa.versao } } : pl.plano) } catch (e) { if (e instanceof SemLicencaError) throw new ErroLeigo(recadoLicenca(e.motivo)); throw e }
          planos.delete(ped.obra_id)
          fezAgora.set(ped.obra_id, Date.now())
        } else if (etapa === 'desenho_ajustar') {
          const pl = planos.get(ped.obra_id)
          if (!pl?.previa) throw new ErroLeigo('O notebook não lembra mais o desenho (o Atlas foi reaberto). Peça a mudança de novo, por favor.')
          const t = String(ped.dados.texto ?? '').slice(0, 2000)
          if (!t.trim()) throw new ErroLeigo('Conte o que mudar no desenho.')
          await desenharPrevia(ped.obra_id, o, t)
        } else if (typeof etapa === 'string' && etapa.startsWith('lista_')) {
          const id = String(ped.dados.id ?? '')
          const po = p.posobra
          if (!po.listaPedidos || !po.verPedido || !po.aprovarPedido || !po.ajustarPedido || !po.tirarPedido || !po.implementarAprovados) throw new ErroLeigo(ATUALIZE)
          try {
            if (etapa === 'lista_ver') {
              const v = await po.verPedido(o.pasta, id)
              if (!v.previa) throw new ErroLeigo('Este pedido ainda não tem desenho. Ele aparece aqui assim que o Atlas terminar.')
              const telas = await telasDoVisor(v.previa)
              const doc = telas.length ? montarNavegavel(telas, telas[telas.length - 1].id) : null
              if (!doc || doc.length > MAX_DOC_CELULAR) throw new ErroLeigo('O desenho deste pedido ficou grande demais para o celular. Veja no computador.')
              await canal.projeto(ped.obra_id, vazio(o.nome, 'construindo', { progresso: { feitas: telas.length, total: telas.length, atual: '', telas: telas.map((t) => ({ nome: t.nome.slice(0, 60), pronta: true })) } }), doc)
              listaNoVisor.set(ped.obra_id, id)
              visorDaLista.set(ped.obra_id, { visor: visorTelas(v.previa, v.decisoes), desde: v.desde })
            } else if (etapa === 'lista_aprovar') await po.aprovarPedido(o.pasta, id)
            else if (etapa === 'lista_ajustar') await po.ajustarPedido(o.pasta, id, String(ped.dados.texto ?? '').slice(0, 1000))
            else if (etapa === 'lista_decidir') {
              // Aprovar tela por tela, pelo celular (Luiz, 26/12/2026): todas as decisões de uma vez.
              if (!po.decidirTela) throw new ErroLeigo(ATUALIZE)
              const ds = Array.isArray(ped.dados.telas) ? ped.dados.telas as { tela?: unknown; d?: unknown; quer?: unknown }[] : []
              for (const x of ds) await po.decidirTela(o.pasta, id, String(x.tela ?? ''), x.d === 'aprovada' ? 'aprovada' : 'ajustar', String(x.quer ?? '').slice(0, 1000))
              if (ds.some((x) => x.d !== 'aprovada')) await po.ajustarPedido(o.pasta, id, '')
              else await po.aprovarPedido(o.pasta, id)
              listaNoVisor.delete(ped.obra_id); visorDaLista.delete(ped.obra_id)
            }
            else if (etapa === 'lista_tirar') await po.tirarPedido(o.pasta, id)
            else if (etapa === 'lista_servico_depois') {
              if (!po.servicoDepois) throw new ErroLeigo(ATUALIZE)
              await po.servicoDepois(o.pasta, id)
            }
            else if (etapa === 'lista_construir') {
              // Luiz (26/12/2026 12h44): "disparar a mudança pelo celular mesmo sem ver e aprovar tela a tela".
              if (!po.construirSemVer) throw new ErroLeigo(ATUALIZE)
              await po.construirSemVer(o.pasta, id)
              if (listaNoVisor.get(ped.obra_id) === id) { listaNoVisor.delete(ped.obra_id); visorDaLista.delete(ped.obra_id) }
            }
            else if (etapa === 'lista_implementar') {
              if (!p.licenca) throw new ErroLeigo(ATUALIZE)
              const r = await p.licenca.verificar().catch(() => ({ ok: false as const, motivo: 'sem-conexao' as const }))
              if (!r.ok) throw new ErroLeigo(recadoLicenca(r.motivo))
              await po.implementarAprovados(o.pasta)
            }
          } catch (e) {
            if (e instanceof ErroLeigo) throw e
            if (e instanceof Error && e.message === 'nao-esta-pronto') throw new ErroLeigo('Este pedido ainda está sendo desenhado. Espere ficar pronto para ver.')
            if (e instanceof Error && e.message === 'nada-aprovado') throw new ErroLeigo('Aprove pelo menos um pedido antes de implementar.')
            throw new ErroLeigo(textoDaTrava(e, 'Lista de pedidos'))
          }
        } else if (etapa === 'servico_chave' || etapa === 'servico_testar') {
          const sv = String(ped.dados.servico ?? '')
          if (!p.posobra.guardarChaveServico || !p.posobra.retestarServico) throw new ErroLeigo(ATUALIZE)
          let r
          try { r = etapa === 'servico_chave' ? await p.posobra.guardarChaveServico(o.pasta, sv, await abrirCifra(ped.dados.cifra)) : await p.posobra.retestarServico(o.pasta, sv) } catch (e) { if (e instanceof ErroLeigo) throw e; throw new ErroLeigo(textoDaTrava(e, 'Não consegui guardar a chave.')) }
          const t = textoDaChave(r)
          if (!t.certo) throw new ErroLeigo(`${t.titulo} ${t.fazer}`)
        } else if (etapa === 'desistir') {
          await p.posobra.descartarPrevia?.(o.pasta)
          planos.delete(ped.obra_id)
        } else if (etapa === 'nao_ficou') {
          if (!p.posobra.naoFicou) throw new ErroLeigo(ATUALIZE)
          if (!p.licenca) throw new ErroLeigo(ATUALIZE)
          const r = await p.licenca.verificar().catch(() => ({ ok: false as const, motivo: 'sem-conexao' as const }))
          if (!r.ok) throw new ErroLeigo(recadoLicenca(r.motivo))
          await p.posobra.naoFicou(o.pasta, String(ped.dados.id), String(ped.dados.texto ?? '').slice(0, 4000), [])
        } else if (etapa === 'testar_prontas') {
          if (!p.posobra.testarProntas) throw new ErroLeigo(ATUALIZE)
          await p.posobra.testarProntas(o.pasta)
        } else if (etapa === 'descartar') {
          if (!p.posobra.descartar) throw new ErroLeigo(ATUALIZE)
          await p.posobra.descartar(o.pasta, String(ped.dados.id))
        } else if (etapa === 'ver') {
          // "Ver como ficou": o print que o Atlas tirou da mudança vai para o visor do celular (o mesmo do desenho).
          if (!p.posobra.comoFicou) throw new ErroLeigo(ATUALIZE)
          const id = String(ped.dados.id)
          const r = await p.posobra.comoFicou(o.pasta, id)
          if (!r || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(r.imagem)) throw new ErroLeigo('O Atlas não tem um print desta mudança. Ela aparece no seu sistema assim que você publicar.')
          const tela: TelaDesenhada = { id: 'como-ficou', nome: 'Como ficou', aparelho: r.celular ? 'celular' : 'computador', html: `<style>:host{display:block}div{font:16px/1.5 system-ui,sans-serif;background:#F4F5F0;color:#1B1E22;padding:14px;display:flex;flex-direction:column;gap:10px}b{font-size:13px;letter-spacing:.08em}img{width:100%;height:auto;border-radius:10px;border:1px solid #ccc;background:#fff}</style><div><b>${'Como ficou'.toUpperCase()}</b><img alt="${'Como ficou'}" src="${r.imagem}"><span>${'Print do seu sistema com a mudança, tirado pelo Atlas neste computador. O que está no ar só muda quando você publicar.'}</span></div>` }
          const doc = montarNavegavel([tela], tela.id)
          if (!doc || doc.length > MAX_DOC_CELULAR) throw new ErroLeigo('O print desta mudança ficou grande demais para o celular.')
          await canal.projeto(ped.obra_id, vazio(o.nome, 'construindo', { progresso: { feitas: 1, total: 1, atual: '', telas: [{ nome: 'Como ficou', pronta: true }] } }), doc)
          printNoVisor.set(ped.obra_id, id)
        } else if (etapa === 'cancelar') {
          if (!p.posobra.cancelar) throw new ErroLeigo(ATUALIZE)
          await p.posobra.cancelar(o.pasta, String(ped.dados.id))
        }
        return publicarStatus(true)
      }
      case 'teste_pausa': {
        if (!p.testar) throw new ErroLeigo(SEM_TESTE)
        const o = await ligadaOuPasta(ped.obra_id)
        const n = Number(ped.dados.teste)
        if (ped.dados.pausar === true) { if (!p.testar.pausar) throw new ErroLeigo(ATUALIZE); await p.testar.pausar(o.pasta, n) } else await p.testar.retomar(o.pasta, n)
        return publicarTeste(ped.obra_id, o.pasta, true)
      }
      case 'modo': {
        const o = await ligadaOuPasta(ped.obra_id)
        const modo: ModoObra = ped.dados.modo === 'passo' ? 'passo-a-passo' : 'automatico'
        await p.modos.gravar(o.pasta, modo)
        await p.painel.aplicarModo(o.pasta, modo)
        return publicarStatus(true)
      }
      // M82: o app pronto vira obra nova no notebook (o servidor confere se o app é do dono e manda os arquivos com a marca dele).
      case 'app_pronto': {
        if (!p.appsProntos) throw new ErroLeigo(ATUALIZE)
        const nome = String(ped.dados.nome ?? '')
        await p.appsProntos.montar(String(ped.dados.segmento ?? ''), nome)
        await publicarStatus(true)
        return `O app ${nome} está pronto no notebook. O próximo passo é colocar no ar.`
      }
      // Revisão geral (Luiz, 07/12/2026): começar, consertar os escolhidos (ou todos) e "Agora não", pelo celular.
      case 'revisao_geral': {
        if (!p.revisao) throw new ErroLeigo(ATUALIZE)
        const acao = ped.dados.acao
        if (acao !== 'iniciar' && acao !== 'consertar' && acao !== 'dispensar') throw new ErroLeigo('Esse pedido da revisão geral não existe.')
        const o = await ligadaOuPasta(ped.obra_id)
        if (acao === 'dispensar') { await p.revisao.dispensar(o.pasta); return publicarStatus(true) }
        if (acao === 'iniciar') { await p.revisao.iniciar(o.pasta); await publicarStatus(true); return 'Combinado. Os especialistas começaram a conferir o sistema inteiro; o resultado aparece aqui.' }
        const ids = ped.dados.ids === 'todos' ? 'todos' : Array.isArray(ped.dados.ids) && ped.dados.ids.length > 0 && ped.dados.ids.length <= 12 && ped.dados.ids.every((x: unknown) => typeof x === 'string' && /^r\d{1,2}$/.test(x)) ? ped.dados.ids as string[] : null
        if (!ids) throw new ErroLeigo('Escolha o que consertar na lista da revisão.')
        await p.revisao.consertar(o.pasta, ids)
        await publicarStatus(true)
        return 'Combinado. O conserto entrou na obra como uma etapa; você acompanha por aqui.'
      }
      // Tela "Seu notebook" (Luiz, 27/12/2026 14h47): trabalhar com a tampa fechada, pedido pelo celular.
      case 'tampa': {
        if (!p.tampa) throw new ErroLeigo(ATUALIZE)
        const r = await p.tampa.ajustar().catch(() => null)
        await publicarNotebook(true)
        if (!r?.ok) throw new ErroLeigo('O Windows não deixou o Atlas mudar isso. Deixe a tampa aberta enquanto houver obra.')
        return 'Pronto. Na tomada, o notebook continua a obra com a tampa fechada.'
      }
      // Agente de sucesso no celular: a investigação anda por fora, para não segurar os outros pedidos.
      case 'olhar': {
        if (!p.sucesso) return
        const o = ped.obra_id === ID_NOTEBOOK ? null : await ligadaOuPasta(ped.obra_id).catch(() => null)
        const pedido = { sinal: String(ped.dados.sinal ?? '') as TipoSinal, tela: `celular:${String(ped.dados.tela ?? '')}`.slice(0, 40), detalhe: String(ped.dados.detalhe ?? ''), texto: String(ped.dados.texto ?? ''), ...(o ? { pasta: o.pasta } : {}), acoes: ['cel-contas', 'cel-obra', 'cel-notebook', 'conversar'] as AcaoSucesso[] }
        void p.sucesso.investigar(pedido).catch(() => null).then((a) => {
          percebeu = { pedido: ped.id, em: new Date().toISOString(), ...(o ? { obra: ped.obra_id } : {}), ...(a ? { aviso: { ...a, acao: acaoNoCelular(a.acao) } } : { nada: true as const }) }
          return publicarNotebook(true)
        }).catch(() => {})
        return
      }
      case 'atualizar': {
        if (!p.atualizacao) throw new ErroLeigo(ATUALIZE)
        if (!(await p.atualizacao.pronta().catch(() => null))) throw new ErroLeigo('A versão nova ainda está chegando no notebook. Tente de novo em alguns minutos.')
        // Lembra quais obras estavam andando: ao reabrir, elas continuam sozinhas (sem esperar o "Continuar" da tela F12).
        const andando: string[] = []
        for (const pasta of await p.obras.listar().catch(() => [] as string[])) {
          const e = await p.painel.ler(pasta).catch(() => null)
          if (e && e.tarefas > 0 && e.pct < 100 && !e.pausadaPorVoce) andando.push(pasta)
        }
        memoria.religar?.(andando)
        await canal.responder(ped.id, 'feito', 'O Atlas do notebook está se atualizando. Ele volta em uns 2 minutos e as obras continuam sozinhas.').catch(() => {})
        const publicandoAgora = () => { memoria.religar?.([]); throw new ErroLeigo('O notebook está publicando agora. Ele se atualiza sozinho assim que terminar.') }
        if (!(await p.atualizacao.instalar().catch((e: unknown) => (e instanceof Error && e.message.includes('publicando-agora') ? publicandoAgora() : Promise.reject(e))))) { memoria.religar?.([]); throw new ErroLeigo('O notebook não conseguiu instalar agora. Tente de novo daqui a pouco.') }
        return
      }
      case 'repetir': {
        const f = falhou.get(ped.obra_id)
        if (!f) throw new ErroLeigo('Não há nada para tentar de novo nesta obra agora.')
        falhou.delete(ped.obra_id)
        try { return await executar(f) } catch (e) { falhou.set(ped.obra_id, f); throw e }
      }
      case 'entrevistar': {
        if (!p.testar) throw new ErroLeigo(SEM_TESTE)
        const o = await ligadaOuPasta(ped.obra_id)
        rapidoAte = Date.now() + 3 * 60_000
        await p.testar.entrevistar(o.pasta, Number(ped.dados.teste), String(ped.dados.agente ?? ''), String(ped.dados.pergunta ?? ''))
        return publicarTeste(ped.obra_id, o.pasta, true)
      }
    }
  }

  // Destravar pelo celular: a conversa da Ajuda (por obra) e o último momento publicado (só reenvia o que mudou).
  const conversasAjuda = new Map<string, MomentoCelular['ajuda']>()
  const ofertasAjuda = new Map<string, { oQue: string; turnos: Turno[]; mudar?: boolean }>()
  const ultimoMomento = new Map<string, { chave: string; em: number; m: MomentoObra }>()
  async function publicarMomento(id: string, m: MomentoObra, forcar: boolean, extras: Partial<MomentoCelular> = {}) {
    const { sinal: _s, ...resto } = m
    void _s
    const dados: MomentoCelular = momentoQueCabe({ ...resto, ...extras, ajuda: (conversasAjuda.get(id) ?? []).slice(-12) })
    const chave = JSON.stringify(dados)
    const u = ultimoMomento.get(id)
    if (!forcar && u && u.chave === chave && Date.now() - u.em < 5 * 60_000) { u.m = m; return }
    if (!canal.momento) { ultimoMomento.set(id, { chave, em: Date.now(), m }); return }
    // Só conta como enviado quando o servidor aceitou: recusado, a próxima batida tenta de novo (antes esperava 5 min).
    try { await canal.momento(id, dados); ultimoMomento.set(id, { chave, em: Date.now(), m }); momentoFalhas.delete(id) } catch (e) {
      ultimoMomento.set(id, { chave: '', em: 0, m }) // a Ajuda ainda usa o motivo; tenta na próxima batida
      // Falha calada nunca mais (auditoria de 03/12/2026): na 3ª recusa seguida o caso vai para o painel do admin, uma vez por hora.
      const f = momentoFalhas.get(id) ?? { n: 0, avisadoEm: 0 }
      f.n += 1
      if (f.n >= 3 && Date.now() - f.avisadoEm > 60 * 60_000 && canal.travas) {
        const motivo = (e instanceof Error ? e.message : String(e)).replace(/[^\w .:/-]/g, ' ').slice(0, 80)
        const nome = (memoria.ler()[id]?.nome ?? id).slice(0, 80)
        try { await canal.travas([{ obra_id: id, obra_nome: nome, tipo: 'defeito', texto: `O celular não recebeu a situação desta obra: ${f.n} envios recusados em seguida (${motivo}).`, em: new Date().toISOString() }]); f.avisadoEm = Date.now() } catch { /* tenta na próxima */ }
      }
      momentoFalhas.set(id, f)
    }
  }

  // ── Tudo pelo celular: o que cada obra precisa além do momento (trava, ocorrência, no ar, mudanças) ──
  async function extrasDaObra(id: string, pasta: string, nome: string, e: EstadoObra, m: MomentoObra): Promise<Partial<MomentoCelular>> {
    const x: Partial<MomentoCelular> = {}
    if (e.trava) x.trava = e.trava
    if (p.forca) { const f = await p.forca.estado(pasta).catch(() => null); if (f) x.forca = { nome: nome.slice(0, 80), repo: f.repo, fase: f.fase, tentativas: f.tentativas, aberta: !!f.aberta } }
    if (p.ocorrencias && (e.parada === 'voce' || m.nivel === 'precisa')) {
      const o = await p.ocorrencias.ler(pasta).catch(() => null)
      if (o) x.ocorrencia = { id: o.id, titulo: o.titulo, motivo: o.motivo, minutos: o.minutos, passos: o.passos.map((q) => ({ titulo: q.titulo, desc: q.desc })), campo: o.campo ?? null }
    }
    const pronta = m.nivel === 'pronta' || e.pct >= 100
    // Luiz, 11/12/2026: a obra andando no celular. Curto para caber no momento (o servidor recusa momento grande).
    if (!pronta) {
      x.viva = vivaParaCelular(e)
    }
    const noar = await noArDaObra(pasta, nome, pronta).catch(() => null)
    if (noar) x.noar = noar
    if ((pronta || noar) && p.posobra) x.mudanca = await mudancaDaObra(id, pasta).catch(() => null)
    if (p.objetivo && noar && m.nivel !== 'precisa' && m.nivel !== 'defeito') {
      const objetivo = await p.objetivo.ler(pasta).catch(() => null)
      if (objetivo) {
        const pedidos = p.posobra ? await p.posobra.historico(pasta).catch(() => []) : []
        const prontas = p.posobra?.listaPedidos ? (await p.posobra.listaPedidos(pasta).catch(() => [])).filter((q) => q.estado === 'pronto') : []
        x.sucesso = { objetivo, caminho: caminhoDaObra({ estado: e, sit: m.nivel === 'pausada' ? 'pausada' : pronta ? 'concluida' : 'andando', momento: m, noAr: !!objetivo.publicadoEm, pedidos, prontas, objetivo }) }
      }
    }
    if (p.melhoria) {
      const ml = await p.melhoria.login(pasta).catch(() => null)
      if (ml?.mostrar && ml.texto) x.melhoriaLogin = { texto: ml.texto.slice(0, 600) }
    }
    if (p.revisao) {
      const r = await p.revisao.estado(pasta).catch(() => null)
      if (r) x.revisao = r.ultima ? { ...r, ultima: { ...r.ultima, achados: r.ultima.achados.map((a) => ({ ...a, explica: a.explica.slice(0, 160), ...(a.onde ? { onde: a.onde.slice(0, 80) } : {}) })) } } : r
    }
    return x
  }
  async function noArDaObra(pasta: string, nome: string, pronta: boolean): Promise<NoArCelular | null> {
    if (!p.noAr || p.noAr.indisponivel) return null
    const est = await p.noAr.estado(pasta)
    if (!pronta && est.fase === 'parado' && !est.endereco) return null
    const novidade = est.fase === 'noar' && p.noAr.novidade ? (await p.noAr.novidade(pasta).catch(() => ({ temNovidade: false }))).temNovidade : false
    let sugestao = est.nome
    if (!sugestao && est.fase === 'parado') {
      if (!sugestoes.has(pasta)) sugestoes.set(pasta, (await p.noAr.sugerir(pasta, nome).catch(() => ({ nome: null }))).nome)
      sugestao = sugestoes.get(pasta) ?? null
    }
    let aviso: string | null = null
    if (est.fase === 'parado' && p.noAr.conferirAntes) {
      const c = antes.get(pasta)
      if (c && Date.now() - c.em < 5 * 60_000) aviso = c.aviso
      else {
        const a = await p.noAr.conferirAntes(pasta).catch(() => null)
        aviso = !a ? null
          : a.precisaRobo && !a.roboLigado ? (pedirContas(['fly'], nome), 'Este sistema tem um robô que mora no Fly.io, e a conta ainda não está ligada. Ligue em “Suas contas”, aqui no celular, antes de colocar no ar.')
          : a.precisaBanco && !a.contaLigada ? 'Falta ligar o Supabase (o caderno do sistema). Ligue em “Suas contas”, aqui no celular, antes de colocar no ar.'
            : a.precisaBanco && a.bancoNovo && !a.supabasePago && a.bancosAtivos !== null && a.bancosAtivos >= 2 ? `A sua conta grátis do Supabase já tem ${a.bancosAtivos} bancos ativos (o limite é 2). Pause no site do Supabase um projeto que você não usa e volte aqui.` : null
        antes.set(pasta, { em: Date.now(), aviso })
      }
    }
    return noArParaCelular(est, { novidade, sugestao, aviso })
  }
  /** Prévia REAL (02/12/2026): os dois prints viram duas "telas" do mesmo visor (abre no como vai ficar; um toque troca). */
  /** As telas para o visor do celular: <id>-hoje (só com foto ou desenho anterior) e <id>-depois. O celular mostra uma por vez. */
  async function telasDoVisor(pv: PreviaPosObra): Promise<TelaDesenhada[]> {
    const out: TelaDesenhada[] = []
    for (const t of telasParaVer(pv)) {
      for (const [lado, q] of [['hoje', t.antes], ['depois', t.depois]] as const) {
        if (!q) continue
        const src = 'img' in q ? await encolherPrint(q.img, t.aparelho === 'celular' ? 780 : 1000) : null
        const html = src ? `<style>:host{display:block}img{display:block;width:100%;height:auto}</style><img alt="${lado === 'hoje' ? 'Hoje' : 'Como vai ficar'}" src="${src}">` : (pv.telas.find((x) => x.id === t.id)?.[lado === 'hoje' ? 'antes' : 'depois'] ?? '')
        out.push({ id: `${t.id}-${lado}`, nome: t.nome, aparelho: t.aparelho, html })
      }
    }
    return out
  }
  /** Desenha (ou redesenha com o ajuste) e publica o desenho para o celular abrir (o mesmo visor das telas do protótipo). */
  async function desenharPrevia(obraId: string, o: ObraLigada, ajuste?: string) {
    const pl = planos.get(obraId)
    if (!pl || !p.posobra?.previa) return
    const pv = await p.posobra.previa(o.pasta, pl.pedido, pl.plano, ajuste)
    planos.set(obraId, { ...pl, previa: pv, desenho: (pl.desenho ?? 0) + 1 })
    const telas = await telasDoVisor(pv)
    const doc = telas.length ? montarNavegavel(telas, telas[telas.length - 1].id) : null
    await canal.projeto(obraId, vazio(o.nome, 'construindo', { progresso: { feitas: telas.length, total: telas.length, atual: '', telas: telas.map((t) => ({ nome: t.nome.slice(0, 60), pronta: true })) } }), doc && doc.length <= MAX_DOC_CELULAR ? doc : undefined).catch(() => {})
  }
  const printNoVisor = new Map<string, string>()
  const listaNoVisor = new Map<string, string>()
  const visorDaLista = new Map<string, { visor: VisorTelas; desde: string }>()
  /** Luiz (09/12/2026): o que só estava na memória volta do pedido guardado no disco (o Atlas foi reaberto). */
  const fezAgora = new Map<string, number>()
  async function planoGuardado(id: string, pasta: string): Promise<{ pl: PlanoNaMemoria | undefined; guardado: PedidoGuardado | null }> {
    const em = planos.get(id)
    if (!p.posobra?.guardado) return { pl: em, guardado: null }
    const g = await p.posobra.guardado(pasta).catch(() => undefined)
    // Luiz (24/12/2026, FIO): o disco é quem manda. Se o pedido guardado saiu (já foi feito, pelo celular ou pelo computador),
    // o plano da memória não pede mais "Pode fazer". Erro de leitura (undefined) mantém o que havia.
    if (em) {
      if (g === undefined || (g?.etapa === 'entendido' && g.pedido.texto === em.pedido.texto)) return { pl: em, guardado: null }
      planos.delete(id)
    }
    if (g?.etapa === 'entendido' && g.plano) { const pl: PlanoNaMemoria = { pedido: g.pedido, plano: g.plano }; planos.set(id, pl); return { pl, guardado: null } }
    return { pl: undefined, guardado: g ?? null }
  }
  async function mudancaDaObra(id: string, pasta: string): Promise<MudancaCelular> {
    const h = await p.posobra!.historico(pasta).catch(() => [])
    const { pl, guardado } = await planoGuardado(id, pasta)
    const itens = p.posobra!.listaPedidos ? await p.posobra!.listaPedidos(pasta).catch(() => null) : null
    // Falta o Fly.io para um pedido: o celular mostra a conta para ligar.
    if (itens?.some((x) => x.estado === 'servico' && x.servicos?.some((s) => s.id === 'fly' && s.situacao === 'falta'))) pedirContas(['fly'])
    // O desenho mudou (ou o pedido saiu da lista) depois que as telas foram para o celular: aquelas não valem mais.
    if (itens && visorDaLista.has(id) && itens.find((x) => x.id === listaNoVisor.get(id))?.desde !== visorDaLista.get(id)!.desde) { visorDaLista.delete(id); listaNoVisor.delete(id) }
    return {
      plano: pl ? { entendi: pl.plano.entendi.slice(0, 600), passos: pl.plano.passos.slice(0, 6).map((q) => q.slice(0, 200)), minutos: pl.plano.minutos, bloqueado: pl.plano.politica?.bloqueia ? 'O Atlas não faz esse tipo de pedido: ele não constrói sistemas que constroem outros sistemas.' : null } : null,
      previa: pl?.previa ? { desenho: pl.desenho ?? 1, telas: telasParaVer(pl.previa).map((t) => t.nome.slice(0, 60)).slice(0, 8), visor: visorTelas(pl.previa), ...(pl.previa.real ? { real: true, resumo: pl.previa.real.resumo.slice(0, 300) } : {}) } : null,
      pedidos: [...h.filter((q) => q.status === 'em-andamento' || q.status === 'para-conferir').slice(0, 30), ...h.filter((q) => q.status === 'no-ar').slice(0, 8)].map(pedidoParaCelular),
      ...(printNoVisor.has(id) ? { comoFicou: printNoVisor.get(id)! } : {}),
      ...(guardado ? { guardado: { texto: guardado.pedido.texto.slice(0, 600), criadoEm: guardado.criadoEm } } : {}),
      ...(p.posobra!.listaPedidos ? { lista: (itens ?? []).slice(0, 30).map((x) => ({ id: x.id, titulo: x.titulo.slice(0, 80), texto: x.texto.slice(0, 2000), ...(x.arquivos?.length ? { arquivos: x.arquivos.slice(0, 4).map((n) => n.slice(0, 120)) } : {}), estado: x.estado, desde: x.desde, ajustes: x.ajustes.length, ...(x.semTela ? { semTela: true } : {}), ...(x.servicos?.length ? { servicos: x.servicos.slice(0, 6) } : {}), ...(x.lembrete ? { lembrete: true } : {}), ...(x.semVer ? { indo: true } : {}), ...(x.andamento ? { andamento: x.andamento } : {}), ...(x.versaoNovaDe ? { versaoNovaDe: { id: x.versaoNovaDe.id, titulo: x.versaoNovaDe.titulo.slice(0, 80) } } : {}) })) } : {}),
      // Só os últimos 8 no ar vão para o celular; a conta é de todos (Luiz, 27/12/2026 18h52: o número diminuía a cada pedido novo).
      noAr: h.filter((q) => q.status === 'no-ar').length,
      ...(p.posobra!.construirSemVer ? { semVer: true } : {}),
      ...(listaNoVisor.has(id) ? { listaNoVisor: listaNoVisor.get(id)!, ...(visorDaLista.has(id) ? { visor: visorDaLista.get(id)!.visor } : {}) } : {}),
    }
  }
  /** Obra começada no computador, com telas e sem construção: o celular aprova, batiza e manda construir também. */
  const projetosPublicados = new Map<string, string>()
  async function projetoDoNotebook(pasta: string) {
    if (!p.obras.situacao || !/^[\w.-]{1,64}$/.test(pasta)) return
    const ligadas = memoria.ler()
    if (Object.entries(ligadas).some(([id, o]) => o.pasta === pasta && !o.doNotebook && id !== pasta)) return
    const s = await p.obras.situacao(pasta)
    if (!s.prototipo || s.plano) return
    const fase: FaseProjeto = s.marca ? 'pronto_para_construir' : 'telas_prontas'
    if (projetosPublicados.get(pasta) === fase) return
    // O nome como a pessoa escreveu (Luiz, 10/12/2026: aparecia "talkin" no celular).
    const o = { ...(ligadas[pasta] ?? { pasta, doNotebook: true }), nome: s.nome || ligadas[pasta]?.nome || pasta.replace(/-/g, ' ') }
    lembrar(pasta, o)
    await publicarTelas(pasta, o, fase)
    projetosPublicados.set(pasta, fase)
  }
  /** Conta ligada (pelo celular): as obras que pararam por ela continuam sozinhas. */
  async function contasLigadas() {
    if (p.contas?.aposLigar) for (const pasta of await p.obras.listar().catch(() => [] as string[])) await p.contas.aposLigar(pasta).catch(() => null)
    await publicarNotebook(true)
    await publicarStatus(true)
  }
  /** Login de GitHub/Vercel começado pelo celular: confere a cada batida se a pessoa já confirmou no site. */
  async function vigiarLogin() {
    if (!login || !p.contas) return
    const conta: ContaLigavel = login.conta
    const e = await p.contas.estado(conta).catch(() => null)
    if (e === 'ligado') { login = null; return contasLigadas() }
    if (e === 'erro' || Date.now() - login.desde > 15 * 60_000) {
      login = null
      loginErro = 'O login não terminou. Toque em Ligar de novo para ganhar um código novo.'
      await p.contas.cancelar(conta).catch(() => {})
      await publicarNotebook(true)
    }
  }
  let ultimoNotebook = { chave: '', em: 0 }
  let contasCache: { em: number; s: SituacaoContas | null } = { em: 0, s: null }
  // Agente de sucesso: a última resposta ao celular, ou o que o computador percebeu com a pessoa longe dele. Vale 30 minutos.
  let percebeu: PercebeuCelular | null = null
  function paraOCelular(): PercebeuCelular | null {
    const l = lerLonge()
    if (l && (!percebeu || l.em > percebeu.em)) { const pasta = l.obra; const id = pasta ? Object.entries(memoria.ler()).find(([, o]) => o.pasta === pasta)?.[0] : undefined; percebeu = { em: l.em, ...(l.aviso ? { aviso: { ...l.aviso, acao: acaoNoCelular(l.aviso.acao) } } : { nada: true as const }), ...(id ? { obra: id } : {}) } }
    return percebeu && Date.now() - Date.parse(percebeu.em) < 30 * 60_000 ? percebeu : null
  }
  async function publicarNotebook(forcar = false) {
    if (!canal.notebook) return
    if (p.contas && (forcar || Date.now() - contasCache.em > 5 * 60_000)) contasCache = { em: Date.now(), s: await p.contas.situacao().catch(() => contasCache.s) }
    const ch = await minhaChave().catch(() => null)
    const windows = typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent)
    const tampa = p.tampa && windows ? await p.tampa.ajustada().catch(() => null) : null
    const versao = p.atualizacao?.situacao ? (await p.atualizacao.situacao().catch(() => null))?.versaoAtual ?? null : null
    const versaoNova = p.atualizacao ? await p.atualizacao.pronta().catch(() => null) : null
    if (contasCache.s?.fly?.ligado) esquecerContas(['fly'])
    const pag = p.contas?.situacaoPagamento ? await p.contas.situacaoPagamento().catch(() => null) : null
    if (pag?.ligado) esquecerContas(['pagamento'])
    const pedidas = lerContasPedidas()
    const pedidasPor = obrasQuePediram()
    if (supabaseEntrada && (contasCache.s?.supabase?.ligado || Date.now() - supabaseEntrada.desde > 15 * 60_000)) supabaseEntrada = null
    const semChave = !!(p.contas?.supabaseEndereco && p.contas?.supabaseCodigo)
    const cfgNuvem = p.nuvem?.liberarNoAr ? await p.nuvem.config().catch(() => null) : null
    const noarPergunta = !!(cfgNuvem && cfgNuvem.ligada && !cfgNuvem.noarPerguntado)
    const n: NotebookCelular = { contas: contasCache.s ? { ...contasCache.s, ...(pag ? { pagamento: { ligado: pag.ligado, usuario: null, gateway: pag.gateway, teste: pag.teste } } : {}) } : contasCache.s, login: login ? { conta: login.conta, codigo: login.codigo } : null, loginErro, chave: ch?.publica ?? null, tampa, ...(tampa !== null ? { tampaPeloCelular: true } : {}), ...(p.sucesso ? { olha: true as const } : {}), versao, versaoNova, pedidas, ...(Object.keys(pedidasPor).length ? { pedidasPor } : {}), ...(semChave ? { entrarSupabase: true } : {}), ...(p.contas?.chaveVercel ? { vercelChave: true } : {}), ...(p.contas?.chaveGithub ? { githubChave: true } : {}), ...(ch?.fixa ? { fechaduraFixa: true } : {}), ...(noarPergunta ? { noarPergunta: true as const } : {}), ...(supabaseEntrada ? { supabase: { url: supabaseEntrada.url } } : {}), ...(paraOCelular() ? { percebeu: paraOCelular()! } : {}) }
    const k = JSON.stringify(n)
    if (!forcar && k === ultimoNotebook.chave && Date.now() - ultimoNotebook.em < 5 * 60_000) return
    await canal.notebook(n)
    ultimoNotebook = { chave: k, em: Date.now() }
  }

  // Testar a ideia: o que foi publicado por último de cada obra (só reenvia o que mudou; força a cada 5 min).
  const ultimoTeste = new Map<string, { chave: string; em: number }>()
  async function publicarTeste(obraId: string, pasta: string, forcar = false) {
    if (!p.testar || !canal.teste) return
    const r = await montarResumoTeste(p.testar, pasta)
    if (!r) return
    const chave = JSON.stringify(r)
    const u = ultimoTeste.get(obraId)
    if (!forcar && u && u.chave === chave && Date.now() - u.em < 5 * 60_000) return
    await canal.teste(obraId, r)
    ultimoTeste.set(obraId, { chave, em: Date.now() })
  }
  /** Confere os testes de todas as obras daqui (o celular vê o andamento ao vivo). Só sobe o que mudou. */
  async function publicarTestes() {
    if (!p.testar || !canal.teste) return
    const ligadas = memoria.ler()
    const porPasta = new Map(Object.entries(ligadas).map(([id, o]) => [o.pasta, id]))
    const pastas = await p.obras.listar().catch(() => [] as string[])
    for (const o of Object.values(ligadas)) if (!pastas.includes(o.pasta)) pastas.push(o.pasta)
    for (const pasta of pastas.slice(0, 20)) {
      const id = porPasta.get(pasta) ?? pasta
      if (!/^[\w.-]{1,64}$/.test(id)) continue
      await publicarTeste(id, pasta).catch(() => {})
    }
  }

  // O protótipo de cada obra no celular do dono (Luiz, 16/12/2026): sobe quando as telas mudam e renova a cada 7 dias
  // (no servidor ele vale 60). Fica num lugar próprio: o "projeto" do celular não muda.
  const ultimoPrototipo = new Map<string, { chave: string; em: number }>()
  async function publicarPrototipos() {
    const subir = canal.prototipo
    if (!subir) return
    const ligadas = memoria.ler()
    const porPasta = new Map(Object.entries(ligadas).map(([id, o]) => [o.pasta, id]))
    const pastas = await p.obras.listar().catch(() => [] as string[])
    for (const o of Object.values(ligadas)) if (!pastas.includes(o.pasta)) pastas.push(o.pasta)
    for (const pasta of pastas.slice(0, 40)) {
      const id = porPasta.get(pasta) ?? pasta
      if (!/^[\w.-]{1,64}$/.test(id)) continue
      try {
        const est = await p.prototipo.estado(pasta)
        const versao = est.versoes.find((v) => v.numero === est.atual) ?? est.versoes[est.versoes.length - 1]
        // Navegar já (Luiz, 17/12/2026): sem versão ainda, vão as telas já prontas do desenho, na ordem do caminho (mapa).
        let telas = versao?.telas ?? []
        let marca = versao ? String(versao.numero) : ''
        if (!versao && p.prototipo.progresso) {
          const a = await p.prototipo.progresso(pasta).catch(() => null)
          const prontas = new Map((a?.telas ?? []).map((t) => [t.id, t]))
          telas = (a?.mapa ?? []).map((m) => prontas.get(m.id)).filter((t): t is NonNullable<typeof t> => !!t)
          marca = `desenhando-${telas.length}`
        }
        telas = telasDoCelular(telas)
        if (!telas.length) continue
        const doc = montarNavegavel(telas, telas[0].id, { celular: true })
        if (!doc || doc.length > MAX_DOC_CELULAR) continue
        const chave = `${marca}:${doc.length}`
        const u = ultimoPrototipo.get(id)
        if (u && u.chave === chave && Date.now() - u.em < RENOVAR_PROTOTIPO_MS) continue
        const nome = (p.obras.situacao ? (await p.obras.situacao(pasta).catch(() => null))?.nome : undefined) || ligadas[id]?.nome || pasta.replace(/-/g, ' ')
        await subir(id, nome.slice(0, 60), doc)
        ultimoPrototipo.set(id, { chave, em: Date.now() })
      } catch { /* obra sem protótipo, ou servidor fora: tenta na próxima */ }
    }
  }

  // Luiz (17/12/2026 14h17): obra excluída ou com a pasta trocada seguia no celular ("4 obras, o aplicativo marca 7"). Manda ao
  // servidor as obras que existem aqui; ele tira as outras. Sem conseguir ler as obras, não manda nada (nada some por engano).
  let ultimasVivas = { chave: '', em: 0 }
  async function publicarObrasVivas() {
    const enviar = canal.obrasVivas
    if (!enviar) return
    let pastas: string[]
    try { pastas = await p.obras.listar() } catch { return }
    if (!pastas.length) return
    const existe = new Set(pastas)
    const vivas = new Set(pastas.filter((x) => /^[\w.-]{1,64}$/.test(x)))
    for (const [id, o] of Object.entries(memoria.ler())) if (/^[\w.-]{1,64}$/.test(id) && (existe.has(o.pasta) || o.pendente)) vivas.add(id)
    const lista = [...vivas].sort().slice(0, 300)
    const chave = lista.join('|')
    if (chave === ultimasVivas.chave && Date.now() - ultimasVivas.em < 10 * 60_000) return
    await enviar(lista)
    ultimasVivas = { chave, em: Date.now() }
  }

  async function trabalhar() {
    while (fila.length) {
      atual = fila.shift()!
      const ped = atual
      try {
        const r = await executar(ped)
        if (falhou.get(ped.obra_id)?.tipo === ped.tipo) falhou.delete(ped.obra_id)
        if (ped.tipo !== 'atualizar') await canal.responder(ped.id, 'feito', typeof r === 'string' ? r : '').catch(() => {})
      } catch (e) {
        if (ped.tipo !== 'repetir' && ped.tipo !== 'ajuda') falhou.set(ped.obra_id, ped)
        ultimoErro.set(ped.obra_id, frase(e))
        const base = ped.tipo === 'repetir' ? falhou.get(ped.obra_id) ?? ped : ped
        if (base.tipo === 'obra_nova' || base.tipo === 'ajuste') {
          const o = memoria.ler()[ped.obra_id]
          if (o) await canal.projeto(ped.obra_id, vazio(o.nome, 'erro', { mensagem: frase(e) })).catch(() => {})
        }
        // Teste e entrevista: o celular mostra a mesma explicação do computador, então vai o código do erro (ex.: claude-cota).
        const cod = (ped.tipo === 'testar' || ped.tipo === 'entrevistar') && !(e instanceof ErroLeigo) && e instanceof Error && /^[a-z][a-z0-9-]{2,40}$/.test(e.message) ? e.message : null
        await canal.responder(ped.id, 'erro', cod ? `codigo:${cod}` : frase(e)).catch(() => {})
      }
      atual = null
      conhecidos.delete(ped.id)
    }
  }

  // Travas recentes no admin (Luiz, 01/12/2026): o diário do Eduardo mostrou 4 horas religando sem avançar e ninguém viu.
  // Manda as paradas novas de cada obra (só o texto em palavras simples, nunca o detalhe técnico); o servidor ignora repetidas.
  const travaEnviadaAte = new Map<string, string>()
  const consumoEnviadoAte = new Map<string, string>()
  async function enviarConsumo(id: string, nome: string, pasta: string) {
    if (!p.painel.consumo || !canal.consumo) return
    const desde = Math.max(Date.now() - 7 * 24 * 60 * 60_000, Date.parse(consumoEnviadoAte.get(pasta) ?? '') || 0)
    const novas = (await p.painel.consumo(pasta).catch(() => [] as RodadaConsumo[])).filter((r) => Date.parse(r.fim) > desde)
    if (!novas.length) return
    try {
      await canal.consumo(novas.slice(-200).map((r) => ({ ...r, obra_id: id, obra_nome: nome.slice(0, 80) })))
      consumoEnviadoAte.set(pasta, novas.reduce((m2, r) => (r.fim > m2 ? r.fim : m2), ''))
    } catch { /* tenta de novo na próxima batida */ }
  }
  async function travasDaObra(id: string, nome: string, pasta: string): Promise<TravaEnvio[]> {
    if (!p.painel.diario) return []
    const linhas = await p.painel.diario(pasta).catch(() => [] as LinhaDiario[])
    const desde = Math.max(Date.now() - 7 * 24 * 60 * 60_000, Date.parse(travaEnviadaAte.get(pasta) ?? '') || 0)
    return linhas
      .filter((l) => TIPOS_TRAVA.includes(l.tipo as TravaEnvio['tipo']) && Date.parse(l.em) > desde)
      .map((l) => ({ obra_id: id, obra_nome: nome.slice(0, 80), tipo: l.tipo as TravaEnvio['tipo'], texto: l.texto.slice(0, 300), em: l.em }))
  }

  // O que foi mandado por último (sem a hora): não reenvia o mesmo andamento; reenvia de qualquer jeito a cada 5 min.
  let ultimoEnvio = { chave: '', em: 0 }
  // Luiz, 11/12/2026 13h56: a atividade ao vivo no celular. Manda só quando mudou: com o celular olhando, a cada mudança; sem
  // ninguém olhando, no máximo a cada 10 s (é como o notebook fica sabendo que alguém abriu a tela da obra).
  const atividadeEnviada = new Map<string, { chave: string; em: number; olhando: boolean }>()
  async function publicarAtividade(relogio: () => number = Date.now) {
    if (!canal.atividade || !p.painel.atividade) return
    const ligadas = memoria.ler()
    const porPasta = new Map(Object.entries(ligadas).map(([id, o]) => [o.pasta, id]))
    const pastas = await p.obras.listar().catch(() => [] as string[])
    for (const o of Object.values(ligadas)) if (!pastas.includes(o.pasta)) pastas.push(o.pasta)
    for (const pasta of pastas.slice(0, 20)) {
      const id = porPasta.get(pasta) ?? pasta
      if (!/^[\w.-]{1,64}$/.test(id)) continue
      let linhas: LinhaAtividade[]
      try { linhas = await p.painel.atividade(pasta) } catch { linhas = [] }
      if (!linhas.length) continue
      const chave = JSON.stringify(linhas)
      const antes = atividadeEnviada.get(id)
      const t = relogio()
      if (antes && antes.chave === chave) continue
      if (antes && !antes.olhando && t - antes.em < ATIVIDADE_SEM_OLHAR_MS) continue
      try { const r = await canal.atividade(id, linhas); atividadeEnviada.set(id, { chave, em: t, olhando: !!r?.assistindo }) } catch { /* tenta na próxima */ }
    }
  }

  // Saúde das obras (Luiz, 18/12/2026): desde quando cada obra espera o dono (precisa de você), e o retrato de todas as obras
  // para o admin, no máximo a cada meia hora.
  const precisaDesde = new Map<string, string>()
  let saudeEnviadaEm = 0
  async function publicarSaude(forcar = false) {
    if (!canal.saude || !p.obras.retrato) return
    if (!forcar && Date.now() - saudeEnviadaEm < 30 * 60_000) return
    const pastas = (await p.obras.listar().catch(() => [] as string[])).filter((x) => /^[\w.-]{1,64}$/.test(x)).slice(0, 300)
    const obras = []
    let versao = ''
    for (const pasta of pastas) {
      const r = await p.obras.retrato(pasta, precisaDesde.get(pasta) ?? null).catch(() => null)
      if (!r) continue
      versao = r.versao || versao
      const nome = ((p.obras.situacao ? (await p.obras.situacao(pasta).catch(() => null))?.nome : undefined) || pasta.replace(/-/g, ' ')).slice(0, 80)
      obras.push({ obra_id: pasta, obra_nome: nome, etapas: r.etapas, alertas: r.alertas })
    }
    if (!obras.length || !versao) return
    await canal.saude(obras, versao)
    saudeEnviadaEm = Date.now()
  }

  async function publicarStatus(forcar = false) {
    const ligadas = memoria.ler()
    const porPasta = new Map(Object.entries(ligadas).map(([id, o]) => [o.pasta, { id, nome: o.nome }]))
    const pastas = await p.obras.listar().catch(() => [] as string[])
    for (const o of Object.values(ligadas)) if (!pastas.includes(o.pasta)) pastas.push(o.pasta)
    const obras: ObraStatus[] = []
    let achouAtiva = false
    for (const pasta of pastas.slice(0, 20)) {
      const e = await p.painel.ler(pasta).catch(() => null)
      if (!e || e.tarefas === 0) { await projetoDoNotebook(pasta).catch(() => {}); continue }
      const lig = porPasta.get(pasta)
      const id = lig?.id ?? pasta
      if (!/^[\w.-]{1,64}$/.test(id)) continue
      // Luiz (25/11/2026): o celular dizia "Construindo" com ninguém trabalhando (a obra esperava outra, ou a cota tinha acabado).
      // Agora o celular diz o MESMO que o painel do notebook: o momento da obra (trabalhando, esperando, precisa de você, com defeito).
      const modo = (await p.modos.ler(pasta).catch(() => null)) ?? 'automatico'
      const m = momentoDaObra(e, situacaoDaObra(modo, e))
      if (m.nivel === 'precisa') { if (!precisaDesde.has(pasta)) precisaDesde.set(pasta, new Date().toISOString()) } else precisaDesde.delete(pasta)
      // "Parada" (com "Continuar a obra") só quando a PESSOA pausou. Esperando (entre uma parte e outra, cota, fila, religando)
      // continua "construindo": o notebook segue sozinho (achado em 26/11/2026, Eduardo viu "Parada" com a obra andando).
      const estado: ObraStatus['estado'] = m.nivel === 'pronta' ? 'pronta' : m.nivel === 'precisa' || m.nivel === 'defeito' ? 'aguardando_aprovacao' : m.nivel === 'pausada' ? 'pausada' : 'construindo'
      const ativa = !achouAtiva && estado === 'construindo' && e.agora.length > 0
      if (ativa) achouAtiva = true
      const noticia = m.nivel === 'trabalhando' ? (e.etapa ? `Trabalhando em: ${e.etapa.nome}.` : m.titulo)
        : m.nivel === 'precisa' || m.nivel === 'defeito' ? `${m.titulo} Toque na obra para ver o motivo e o que fazer.`
          : m.nivel === 'esperando' && !e.agora.length && m.rotulo === 'NINGUÉM TRABALHANDO' ? 'Entre uma parte e outra. O Atlas religa sozinho; você não precisa fazer nada.'
            : m.nivel === 'esperando' ? `${m.titulo} Você não precisa fazer nada.`
              : m.titulo
      obras.push({
        id, nome: ((p.obras.situacao ? (await p.obras.situacao(pasta).catch(() => null))?.nome : undefined) || lig?.nome || pasta.replace(/-/g, ' ')).slice(0, 80),
        etapa_atual: { numero: e.etapa?.n ?? e.etapas.length, rotulo: (e.etapa?.nome ?? 'Tudo pronto').slice(0, 80) },
        total_etapas: e.etapas.length, percentual: Math.max(0, Math.min(100, Math.floor(e.pct * 100 + 1e-6) / 100)), estado, ativa_agora: ativa,
        ultima_noticia: noticia.slice(0, 200), quando: new Date().toISOString(),
      })
      const novas = await travasDaObra(id, (lig?.nome ?? pasta.replace(/-/g, ' ')), pasta)
      if (novas.length && canal.travas) {
        try {
          await canal.travas(novas.slice(-100))
          travaEnviadaAte.set(pasta, novas.reduce((m2, t) => (t.em > m2 ? t.em : m2), ''))
        } catch { /* tenta de novo na próxima batida */ }
      }
      await enviarConsumo(id, (lig?.nome ?? pasta.replace(/-/g, ' ')), pasta)
      await publicarMomento(id, m, forcar, { pasta, modo: modo === 'passo-a-passo' ? 'passo' : 'auto', ...(await extrasDaObra(id, pasta, (lig?.nome ?? pasta.replace(/-/g, ' ')), e, m).catch(() => ({}))) })
    }
    await publicarNotebook(forcar).catch(() => {})
    await publicarSaude().catch(() => {})
    const chave = JSON.stringify(obras.map((o) => ({ ...o, quando: '' })))
    if (!forcar && chave === ultimoEnvio.chave && Date.now() - ultimoEnvio.em < 5 * 60_000) return
    await canal.status(obras)
    ultimoEnvio = { chave, em: Date.now() }
  }

  return {
    /** Uma batida: avisa o servidor que está ligado e pega os pedidos novos. Chamar de tempos em tempos (~20 s). */
    async batida() {
      const novos = await canal.sinal(atual ? OCUPADO[atual.tipo] : null)
      for (const ped of novos) {
        if (conhecidos.has(ped.id)) continue
        conhecidos.add(ped.id)
        fila.push(ped)
      }
      if (!rodando && fila.length) rodando = trabalhar().finally(() => { rodando = null })
      await vigiarLogin().catch(() => {})
      await visualNoComputadorAndou().catch(() => {})
    },
    /** Espera a fila esvaziar (testes e desligamento). */
    async ocioso() { while (rodando) await rodando },
    publicarStatus,
    publicarSaude,
    publicarAtividade,
    publicarTestes,
    publicarPrototipos,
    publicarObrasVivas,
    publicarNotebook,
    /** Ao abrir: as obras que andavam antes de uma atualização pedida pelo celular continuam sozinhas. */
    async religarDepoisDeAtualizar() {
      const pastas = memoria.religar?.() ?? []
      for (const pasta of pastas) await religarLinha({ painel: p.painel, cota: p.cota }, pasta).catch(() => {})
      if (pastas.length) await publicarStatus(true).catch(() => {})
      return pastas
    },
    /** Se agora a batida deve ser rápida (alguém está entrevistando um agente pelo celular). */
    rapido: () => Date.now() < rapidoAte,
  }
}

const CHAVE = 'atlas:celular:obras'
/** Lembra as obras do celular no próprio computador (só id do servidor → pasta e nome; nada de segredo). */
const RELIGAR = 'atlas:celular:religar'
export function criarMemoriaRemotoLocal(): MemoriaRemoto {
  return {
    ler() { try { const v = JSON.parse(localStorage.getItem(CHAVE) ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } },
    gravar(m) { try { localStorage.setItem(CHAVE, JSON.stringify(m)) } catch { /* sem armazenamento: vale nesta sessão */ } },
    religar(pastas) {
      try {
        if (pastas) { localStorage.setItem(RELIGAR, JSON.stringify(pastas)); return pastas }
        const v = JSON.parse(localStorage.getItem(RELIGAR) ?? '[]')
        localStorage.removeItem(RELIGAR)
        return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^[\w.-]{1,64}$/.test(x)).slice(0, 20) : []
      } catch { return [] }
    },
  }
}
export function criarMemoriaRemotoFixture(): MemoriaRemoto {
  let m: Record<string, ObraLigada> = {}
  let r: string[] = []
  return { ler: () => structuredClone(m), gravar: (n) => { m = structuredClone(n) }, religar: (p) => { if (p) { r = [...p]; return p } const x = r; r = []; return x } }
}

/** Liga o notebook ao celular enquanto `executor` existir: batida a cada 20 s e o andamento das obras conferido a cada 30 s
 *  (só sobe quando mudou). Antes era a cada 2 min e o celular mostrava 1% com o notebook em 2,72% (Eduardo, 26/11/2026). */
export const BATIDA_MS = 20_000
export const BATIDA_RAPIDA_MS = 5_000
export const STATUS_MS = 30_000
export const TESTES_MS = 15_000
export const PROTOTIPOS_MS = 60_000
/** De quanto em quanto tempo o protótipo de uma obra parada sobe de novo (no servidor ele vale 60 dias). */
export const RENOVAR_PROTOTIPO_MS = 7 * 24 * 60 * 60_000
export const ATIVIDADE_MS = 3_000
export const ATIVIDADE_SEM_OLHAR_MS = 10_000
/** `aoAcordar`: o motor percebeu a janela muda e pede uma batida agora (29/12/2026). */
export function ligarCelularRemoto(ex: ReturnType<typeof criarExecutorRemoto>, aoAcordar?: (f: () => void) => () => void): () => void {
  let ultima = 0
  void ex.religarDepoisDeAtualizar().catch(() => {})
  const bater = () => { ultima = Date.now(); void ex.batida().catch(() => {}) }
  const status = () => { void ex.publicarStatus().catch(() => {}) }
  const testes = () => { void ex.publicarTestes().catch(() => {}) }
  const atividade = () => { void ex.publicarAtividade().catch(() => {}) }
  const prototipos = () => { void ex.publicarPrototipos().catch(() => {}); void ex.publicarObrasVivas().catch(() => {}) }
  bater(); status(); testes(); prototipos()
  // Batida a cada 20 s; a cada 5 s enquanto alguém entrevista um agente pelo celular.
  const t = setInterval(() => { if (Date.now() - ultima >= (ex.rapido() ? BATIDA_RAPIDA_MS : BATIDA_MS) - 500) bater() }, BATIDA_RAPIDA_MS)
  const s = setInterval(status, STATUS_MS)
  const q = setInterval(testes, TESTES_MS)
  const a = setInterval(atividade, ATIVIDADE_MS)
  const pr = setInterval(prototipos, PROTOTIPOS_MS)
  const soltar = aoAcordar?.(() => { bater(); status() })
  return () => { soltar?.(); clearInterval(t); clearInterval(s); clearInterval(q); clearInterval(a); clearInterval(pr) }
}
