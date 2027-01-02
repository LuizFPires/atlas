import { publicarDeNovo } from './publicar-de-novo'
import { isValidElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { detalheExplicado } from './explicar-trava'
import { StatusVoz } from '../ui'
import { prepararVozAntes } from '../ui/voz-motor'
import { Shell, type IdTela } from '../shell/Shell'
import { ImagemAssinatura } from '../marca/Marca'
import { Ativacao } from './Ativacao'
import { idiomaAntesDeAtivar, ProvedorIdioma, usarIdiomaNaTela } from '../i18n/app'
import type { Idioma } from '../i18n/idioma'
import { Claude } from './Claude'
import type { PedidoAjudaPasso } from './ajuda-passo'
import { voltarAObraDepoisDeResolver } from './ajuda-deu-certo'
import { Ajuda } from './Ajuda'
import { conversaDaAjuda, guardarConversaDaAjuda } from './conversas-ajuda'
import { BotaoForca, JanelaForca } from './ForcaTotal'
import { criarForcaFixture, pedidoDeConferencia, type PonteForca, type VoltaDaForca } from './ponte-forca'
import { ContextoForca, telaComPalavras } from './forca-contexto'
import { NovaVersao, useVersaoDoAtlas } from './NovaVersao'
import { ajudaIndisponivel, contextoDoPasso, criarAjudaFixture, type ContextoAjuda, type PonteAjuda, type PrintAjuda } from './ponte-ajuda'
import { casosIndisponivel, criarCasosFixture, type PonteCasosAdmin } from './ponte-ajuda-casos'
import { Celular } from './Celular'
import { Contas } from './Contas'
import { ComecarPlanilha } from './ComecarPlanilha'
import { criarPlanilhaFixture, type PontePlanilha } from './ponte-planilha'
import { FaixaDesenho } from './ContasNoDesenho'
import { pedirEEsperar } from './fila-pedidos'
import { LigarContas } from './LigarContas'
import { ConferindoContas, ContasProntas, motivoDasContas, todasLigadas } from './ContasProntas'
import { criarLigarContasFixture, type PonteLigarContas, type SituacaoContas } from './ponte-ligar-contas'
import { criarResendFixture, type PonteResend } from './ponte-resend'
import { criarTravasFixture, type PonteTravas } from './ponte-travas'
import { Obras as ListaObras, type ModoComecar, type ObraParaContinuar } from './Obras'
import { TrazerSistema } from './TrazerSistema'
import { criarSistemaFixture, sistemaIndisponivel, type PonteSistema } from './ponte-sistema'
import { Canteiro } from './Canteiro'
import { AbasDaObra } from './AbasDaObra'
import { UsarOSistema } from './UsarOSistema'
import { TestarIdeia } from './TestarIdeia'
import { criarTestarFixture, type PonteTestar } from './ponte-testar'
import { CronogramaDaObra } from './CronogramaDaObra'
import { DesempenhoDaObra } from './DesempenhoDaObra'
import { Ideia } from './Ideia'
import { EtapasObra, type EtapaDoCaminho } from './EtapasObra'
import { EtapaFeita } from './EtapaFeita'
import { criarConsultaFixture, type EtapaConsultavel, type PonteConsulta } from './ponte-consulta'
import { criarTesteFixture, type PonteTeste, type TelaDoTeste } from './ponte-teste'
import { TesteGratis } from './TesteGratis'
import { AproveitarTeste } from './AproveitarTeste'
import { useCompletarDoPlano } from './completar-do-plano'
import { criarIdeiaFixture, ideiaIndisponivel, type PonteIdeia } from './ponte-ideia'
import { Estilo, type ObraDoEstilo } from './Estilo'
import { TrazerPrototipo } from './Trazer'
import { Prototipo } from './Prototipo'
import { Batismo } from './Batismo'
import { Aprovar } from './Aprovar'
import { Painel } from './Painel'
import { ColocarNoAr } from './ColocarNoAr'
import { Publicando } from './Publicando'
import { Entrega, type ResumoEntrega } from './Entrega'
import { PosObra } from './PosObra'
import { PublicarAgora } from './PublicarAgora'
import { corrigirNaObra, criarLicencaApi, criarLicencaFixture, criarPosObraFixture, licencaIndisponivel, posObraIndisponivel, type PonteLicenca, type PontePosObra } from './ponte-posobra'
import { criarPublicarFixture, publicarIndisponivel, type PontePublicar } from './ponte-publicar'
import { criarNoArFixture, noArIndisponivel, type PonteNoAr } from './ponte-no-ar'
import { criarDominioFixture, dominioIndisponivel, type PonteDominio } from './ponte-dominio'
import { GuiaSite } from './GuiaSite'
import { Lancamento, Lancamentos } from './Lancamento'
import { criarVendasFixture, vendasIndisponivel, type PonteVendas } from './ponte-vendas'
import { criarLancamentoFixture, lancamentoIndisponivel, type PonteLancamento } from './ponte-lancamento'
import { criarLojasFixture, lojasIndisponivel, type ContaLoja, type PonteLojas } from './ponte-lojas'
import { guiaRegistro, guiaSupabasePlano, type Guia } from './guias-site'
import { criarPoliticaFixture, politicaIndisponivel, type PontePolitica } from './ponte-politica'
import type { Selecao } from './publicar-dados'
import { SemObra } from './SemObra'
import { Retomar } from './Retomar'
import { criarRetomarFixture, retomarIndisponivel, religarLinha, type CausaTrazer, type ObraParada, type PonteRetomar } from './ponte-retomar'
import { criarPainelFixture, painelIndisponivel, type PontePainel } from './ponte-painel'
import { criarOcorrenciasFixture, ocorrenciasIndisponivel, type PonteOcorrencias } from './ponte-ocorrencia'
import { cotaIndisponivel, criarCotaFixture, type PonteCota } from './ponte-cota'
import { construcaoIndisponivel, criarConstrucaoFixture, criarModoObraFixture, modoObraIndisponivel, type PonteConstrucao, type PonteModoObra } from './ponte-construcao'
import { batismoIndisponivel, criarBatismoFixture, criarNomesFixture, nomesIndisponivel, type PonteBatismo, type PonteNomes } from './ponte-batismo'
import type { EstiloProposto } from './ponte-estilo'
import { criarPrototipoFixture, prototipoIndisponivel, type PontePrototipo } from './ponte-prototipo'
import { criarEstiloFixture, estiloIndisponivel, type PonteEstilo } from './ponte-estilo'
import { criarImportarFixture, importarIndisponivel, type PonteImportar } from './ponte-importar'
import { arquivosIndisponivel, criarArquivosFixture, type PonteArquivos } from './ponte-arquivos'
import { criarObrasFixture, obrasIndisponivel, type PonteObras } from './ponte-obras'
import { celularIndisponivel, criarCelularFixture, type PonteCelular } from './ponte-celular'
import { contasIndisponivel, criarContasFixture, type PonteContas } from './ponte-contas'
import { esquecerContas, type ContaNova } from './contas-pedidas'
import { criarAvisosFixture } from './ponte-avisos'
import { claudeIndisponivel, criarClaudeFixture, type PonteClaude } from './ponte-claude'
import { ContextoPlano, usePlanoNoMenu } from './plano-no-menu'
import { ContextoConectarClaude, ContextoTrocarClaude } from './conectar-claude'
import { CHAVE_COFRE, criarAtivacaoApi, criarAtivacaoFixture, lerAtivacao, modoFixture, type AtivacaoApi } from './ativacao-api'
import { fetchPelaPonte } from './ponte-servidor'
import { tokenDoTextoColado, useTokenDoLink } from './link-instalacao'
import { guardarCidadeNoServidor, lerResumo, type ResumoLicenca } from './licenca-resumo'
import { PerguntaCidade } from './PerguntaCidade'
import { paisDoNavegador } from '../web/paises'
import { CHAVE_ENCERRADO, ContextoLicenca, useLicencaNoApp } from './licenca-no-app'
import { ContextoAssinante, ContextoPlanoAtlas, libera, type RecursoPlano } from './plano-atlas'
import { AvisoPlano } from './AvisoPlano'
import { AcessoEncerrado } from './AcessoEncerrado'
import { chaveDoCofre } from './cifra-celular'
import { criarExecutorRemoto, criarMemoriaRemotoLocal, ligarCelularRemoto } from './celular-remoto'
import { criarCanalRemotoApi } from './celular-canal'
import { ComprarAtlas, type PedidoCompraNoApp } from './ComprarAtlas'
import { AppsProntos } from './AppsProntos'
import { criarAppsProntosApi, criarAppsProntosFixture, type PonteAppsProntos } from './apps-prontos'
import { configCompra, iniciarCompra, type ResultadoCompra } from '../web/compra'
import { criarRevisaoFixture, type PonteRevisao } from './ponte-revisao'
import { criarPonteFixture, ponteDoAmbiente, type EstadoPreparo, type PonteDesktop } from './ponte'
import { AgenteSucesso } from './sucesso/AgenteSucesso'
import { guardarLonge, type AcaoSucesso, type NivelEscolhido } from './sucesso/ponte-sucesso'
import { telaInicial, TELA_ATIVACAO, TELA_CELULAR, TELA_CLAUDE, TELA_CONTAS, TELA_NUVEM, TELA_RETOMAR } from './tela'
import { OndeTrabalha } from './Nuvem'
import { criarMelhoriaFixture, type PonteMelhoria } from './ponte-melhoria'
import { criarNuvemFixture, nuvemIndisponivel, type PonteNuvem } from './ponte-nuvem'
import { useImpedirSono } from './sono'

/** Só em modo fixture (desenvolvimento): `?teste=3` mostra o contador com 3 dias, `?teste=0` mostra o teste vencido. Sem o parâmetro, nada. */
function resumoDeDemonstracao(): ResumoLicenca | null {
  const v = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('teste')
  if (v === null || !/^\d{1,2}$/.test(v)) return null
  const agora = new Date()
  const dias = Number(v)
  return { tipo: 'cortesia', origem: 'degustacao', validade_em: new Date(agora.getTime() + dias * 24 * 60 * 60_000).toISOString(), vencida: dias === 0, agora: agora.toISOString() }
}

/** Estamos dentro do app desktop (Electron) ou no modo fixture de desenvolvimento (?app=1)? */
export const noAppDesktop = () => ponteDoAmbiente() !== null

/** As telas com o menu lateral já têm o botão do Força total nele. */
const ehComMenu = (n: ReactNode) => isValidElement(n) && n.type === Obras

function Obras({ ativo, onNavegar, onFalar, children }: { ativo: IdTela; onNavegar: (t: IdTela) => void; onFalar?: () => void; children?: ReactNode }) {
  // Contador do teste grátis / cortesia e a compra de dentro do app (docs/prd-contador-degustacao.md).
  const licenca = useContext(ContextoLicenca)
  const plano = useContext(ContextoPlano)
  const conectarClaude = useContext(ContextoConectarClaude)
  const trocarClaude = useContext(ContextoTrocarClaude)
  const versao = useVersaoDoAtlas(ponteDoAmbiente()?.atualizacao)
  const abrirForca = useContext(ContextoForca)
  return (
    <Shell ativo={ativo} onNavegar={onNavegar} onForca={abrirForca ?? undefined} onFalar={onFalar ?? (() => {})} licenca={licenca?.cartao} plano={plano} onComprar={licenca?.comprar} onTrocarConta={licenca?.trocarConta} onConectarClaude={conectarClaude ?? undefined} onTrocarClaude={trocarClaude ?? undefined} topo={<NovaVersao ponte={ponteDoAmbiente()?.atualizacao} />} versao={versao}>
      {children ?? (
        <>
          <p className="rotulo">Minhas obras</p>
          <h1>Bem-vindo ao Atlas</h1>
          <ImagemAssinatura />
        </>
      )}
    </Shell>
  )
}

/** App desktop: decide a tela inicial (--tela= manda; senão F05 se já ativado, F02 se não) e mantém o computador acordado na obra. */
let ponteFixture: PonteDesktop | null = null
const ponteInicial = () => ponteDoAmbiente() ?? (ponteFixture ??= criarPonteFixture())

/** O nome que o agente de sucesso (e o Claude) dá a cada tela de fora da obra. */
const NOME_DA_TELA: Record<string, string> = { [TELA_ATIVACAO]: 'ativar', [TELA_CLAUDE]: 'entrar-no-claude', [TELA_CONTAS]: 'contas', [TELA_CELULAR]: 'ligar-celular', [TELA_NUVEM]: 'ligar-nuvem', [TELA_RETOMAR]: 'continuar-obra' }

export function AppDesktop({ ponte = ponteInicial(), api, claude, contas, celular, obras, arquivos, estilo, importar, prototipo, batismo, consulta, nomes, construcao, modos, painel, cota, ocorrencias, retomar, publicar, noAr, dominio, lojas, lancamento, vendas, posobra, revisao, licenca, ajuda, casos, resumoLicenca, iniciarCompraNoApp, guardarCidade }: { /** Luiz, 11/12/2026: guarda a cidade de quem ainda não disse. Padrão: servidor, pela ponte. */ guardarCidade?: (cidade: string, uf: string, pais: string) => Promise<void>; ponte?: PonteDesktop; api?: AtivacaoApi; /** Lê o tipo e a validade da licença (contador do teste). Padrão: servidor, pela ponte. */ resumoLicenca?: () => Promise<ResumoLicenca | null>; /** Abre o checkout da compra de dentro do app. Padrão: servidor, pela ponte. */ iniciarCompraNoApp?: (p: PedidoCompraNoApp) => Promise<ResultadoCompra>; claude?: PonteClaude; contas?: PonteContas; celular?: PonteCelular; obras?: PonteObras; arquivos?: PonteArquivos; estilo?: PonteEstilo; importar?: PonteImportar; prototipo?: PontePrototipo; batismo?: PonteBatismo; consulta?: PonteConsulta; nomes?: PonteNomes; construcao?: PonteConstrucao; modos?: PonteModoObra; painel?: PontePainel; cota?: PonteCota; ocorrencias?: PonteOcorrencias; retomar?: PonteRetomar; publicar?: PontePublicar; noAr?: PonteNoAr; dominio?: PonteDominio; lojas?: PonteLojas; lancamento?: PonteLancamento; vendas?: PonteVendas; posobra?: PontePosObra; revisao?: PonteRevisao; licenca?: PonteLicenca; ajuda?: PonteAjuda; casos?: PonteCasosAdmin }) {
  const [tela, setTela] = useState<string | null>(null)
  const [ativo, setAtivo] = useState<IdTela>('obras')
  const [instalando, setInstalando] = useState(false)
  // Voz pronta antes do primeiro toque no microfone (Luiz, 28/11/2026): quem já tinha o Atlas (e não passou pela
  // instalação nova) prepara a voz em segundo plano logo depois de abrir. Já pronta = nada acontece; erro = tenta no uso.
  useEffect(() => { const t = setTimeout(() => { void prepararVozAntes().catch(() => {}) }, 8000); return () => clearTimeout(t) }, [])
  // A Ajuda do Atlas (F17) é um painel lateral por cima de qualquer tela; `n` renova a conversa a cada abertura.
  const [painelAjuda, setPainelAjuda] = useState<{ contexto: ContextoAjuda; n: number; toque?: number } | null>(null)
  const [fotoCelular, setFotoCelular] = useState<PrintAjuda | null>(null)
  const pastaDaAjuda = useRef<string | undefined>(undefined)
  useEffect(() => { pastaDaAjuda.current = painelAjuda?.contexto.pasta })
  const [computador, setComputador] = useState('')
  const [dono, setDono] = useState('')
  const [paradaF12, setParadaF12] = useState<ObraParada | null>(null)
  const [outrasF12, setOutrasF12] = useState<ObraParada[]>([])
  // Dentro de Minhas obras: lista (F05), nova obra (F06) ou trazer protótipo (F06c, do M15).
  const [fluxo, setFluxo] = useState<'lista' | 'tenho' | 'como' | 'ideia' | 'planilha' | 'trazer' | 'sistema' | 'estilo' | 'telas' | 'batismo' | 'contas' | 'aprovar' | 'publicar' | 'publicando' | 'entrega' | 'guia'>('lista')
  // "Quero mudar algo" pediu uma tela que não existe: o pedido vai escrito para a caixa de mudar do protótipo.
  const [pedidoDoPlano, setPedidoDoPlano] = useState('')
  const [obraAtual, setObraAtual] = useState<ObraDoEstilo | null>(null)
  // A obra que acabou de nascer em "Nova obra": o Voltar do estilo volta para ela ("Obra começada!"), não para o início.
  // Caminho novo: o relato da obra criada agora (para o Voltar do estilo mostrar de novo a ideia). null = obra que veio de Minhas obras.
  const [relatoDaObra, setRelatoDaObra] = useState<string | null>(null)
  const [selecaoPub, setSelecaoPub] = useState<Selecao>({})
  const [enderecoNoAr, setEnderecoNoAr] = useState<string | null>(null)
  // M58: passo a passo com o site ao lado (por enquanto aberto pelo domínio próprio; lojas e recebimento usam nos M59/M60).
  // Luiz (21/12/2026 16h00): a "página certa" da Ajuda abre dentro do Atlas, com os passos ao lado; a Ajuda fica escondida e volta no fim.
  const [guiaAjuda, setGuiaAjuda] = useState<Guia | null>(null)
  const [guiaAberto, setGuiaAberto] = useState<{ guia: Guia; conferirFim?: () => Promise<boolean>; volta: 'dominio' | 'lojas' | 'lancamento'; conta?: ContaLoja } | null>(null)
  // M60: a obra aberta em Lançamentos (null = a lista).
  const [lancObra, setLancObra] = useState<string | null>(null)
  const [resumoEntrega, setResumoEntrega] = useState<ResumoEntrega | null>(null)
  const [estiloEscolhido, setEstiloEscolhido] = useState<EstiloProposto | null>(null)
  // Luiz (12/12/2026): a tela de obra nova é o microfone grande; a ideia abre já no modo que a pessoa escolheu lá.
  const [modoIdeia, setModoIdeia] = useState<ModoComecar>('roteiro')
  useImpedirSono(ponte, instalando)

  // Sem adaptador real e fora do modo fixture, o app não finge conexão (adaptador real: pendência de /entregar).
  const ponteClaude = useMemo<PonteClaude>(() => claude ?? (modoFixture() ? criarClaudeFixture({ conectado: false }, { loginAutomatico: true }) : (ponte.claude ?? claudeIndisponivel)), [claude, ponte])
  const planoNoMenu = usePlanoNoMenu(ponteClaude)

  // Idem para as contas do cliente (GitHub, Supabase, Vercel): sem adaptador real, não finge que ficaram prontas.
  // A Ajuda do Atlas: o Claude por baixo, atrás de uma porta. Sem adaptador real, não finge que entendeu.
  const ponteAjuda = useMemo<PonteAjuda>(() => ajuda ?? (modoFixture() ? criarAjudaFixture() : (ponte.ajuda ?? ajudaIndisponivel)), [ajuda, ponte])
  // Casos que o Atlas não resolveu vão ao painel do administrador (ocorrencias_admin, M7); sem adaptador real, não finge que anotou.
  const [nivelDoAgente, setNivelDoAgente] = useState<NivelEscolhido>('auto')
  useEffect(() => { void ponte.sucesso?.resumo?.().then((r) => setNivelDoAgente(r.nivel), () => {}) }, [ponte])
  const ponteCasos = useMemo<PonteCasosAdmin>(() => casos ?? (modoFixture() ? criarCasosFixture() : (ponte.casos ?? casosIndisponivel)), [casos, ponte])
  // "Chamar o Claude" do menu com a Ajuda já aberta: liga/desliga o microfone dela, sem recriar o painel (recriar cancelava a
  // gravação e recomeçava: a fala nunca era escrita; Luiz, 24/11/2026).
  // O código da trava chega à Ajuda já explicado (explicar-trava.ts): ela sabe o que houve e o que o cliente faz.
  const abrirAjuda = (bruto: ContextoAjuda) => { const contexto: ContextoAjuda = bruto.erro ? { ...bruto, erro: { ...bruto.erro, detalhe: detalheExplicado(bruto.erro.detalhe) } } : bruto; setPainelAjuda((a) => (a && contexto.origem === 'menu' && contexto.ouvir
    ? { ...a, toque: (a.toque ?? 0) + 1 }
    : { contexto: { obra: obraAtual?.nome, pasta: obraAtual?.pasta, ...contexto }, n: (a?.n ?? 0) + 1 })) }
  const ponteForca = useMemo<PonteForca | undefined>(() => (modoFixture() ? criarForcaFixture() : ponte.forca), [ponte])
  const [janelaForca, setJanelaForca] = useState(false)
  const [voltaDasTelas, setVoltaDasTelas] = useState(0) // as telas ajustadas no Claude entram no protótipo sem reabrir a obra
  const pedirAjudaPasso = (p: PedidoAjudaPasso) => abrirAjuda(contextoDoPasso(p))

  const pontePlanilha = useMemo<PontePlanilha | null>(() => (modoFixture() ? criarPlanilhaFixture() : (ponte.planilha ?? null)), [ponte])
  const ponteLigar = useMemo<PonteLigarContas | null>(() => (modoFixture() ? criarLigarContasFixture(['github', 'supabase', 'hosp']) : (ponte.ligarContas ?? null)), [ponte])
  const ponteResend = useMemo<PonteResend | undefined>(() => (modoFixture() ? criarResendFixture() : ponte.resend), [ponte])
  const ponteTestar = useMemo<PonteTestar | undefined>(() => (modoFixture() ? criarTestarFixture() : ponte.testar), [ponte])
  // Depois de criar as contas nos sites, a mesma etapa 'contas' liga cada uma a este computador (C1Contas, 24/11/2026).
  const [ligandoContas, setLigandoContas] = useState(false)
  // Etapa das contas (Luiz, 27/11/2026): antes do passo a passo, pergunta às contas se já estão ligadas (obra anterior).
  // undefined = conferindo; null = não deu para conferir (segue o passo a passo normal).
  const [situacaoContas, setSituacaoContas] = useState<SituacaoContas | null | undefined>(undefined)
  const [outrasContas, setOutrasContas] = useState(false)
  // Luiz, 18/12/2026 19h33: o ícone Testar a ideia do protótipo abre direto em "Quem vai testar".
  const [testarNovo, setTestarNovo] = useState(false)
  // Luiz, 18/12/2026 (canvas EsperaContas/EsperaContasGuia): ligando as contas enquanto as telas são desenhadas.
  const [contasNoDesenho, setContasNoDesenho] = useState<string | null>(null) // a pasta da obra
  const voltarAsTelas = useCallback(() => { setContasNoDesenho(null); setSituacaoContas(undefined) }, [])
  // Ficha "conta desligada" dentro da obra: liga de novo e volta para a obra.
  // 'github': veio de "Ligar o GitHub" (só essa conta, já com o site aberto; ao ligar, volta sozinho).
  const [religandoConta, setReligandoConta] = useState<boolean | 'github'>(false)
  const [githubVoltou, setGithubVoltou] = useState(false)
  // Conta nova que a obra pediu (Fly.io, 29/11/2026): a trilha das contas abre só com ela e volta para onde estava.
  const [contaNova, setContaNova] = useState<{ conta: ContaNova; volta: 'posobra' | 'noar'; trocar?: boolean } | null>(null)
  // Conta religada (27/11/2026): faixa "X ligado de novo. A obra continuou sozinha." e o painel "Publicar agora".
  const [contaVoltou, setContaVoltou] = useState<{ pasta: string; servicos: string[]; continuou: boolean } | null>(null)
  const [publicarAgoraAberto, setPublicarAgoraAberto] = useState(false)
  const fecharPublicarAgora = useCallback(() => setPublicarAgoraAberto(false), [])
  const [obraPublicada, setObraPublicada] = useState<{ pasta: string; endereco: string } | null>(null)
  /** "Abrir para clientes" (aba Usar o sistema) leva direto ao domínio ou às lojas dentro do Colocar no ar. */
  const [abrirNoAr, setAbrirNoAr] = useState<'dominio' | 'lojas' | null>(null)
  const naEtapaContas = fluxo === 'contas' || (fluxo === 'telas' && !!contasNoDesenho)
  useEffect(() => {
    if (!naEtapaContas || !ponteLigar) return
    let vivo = true
    void ponteLigar.situacao().then((s) => { if (vivo) setSituacaoContas(s) }, () => { if (vivo) setSituacaoContas(null) })
    return () => { vivo = false }
  }, [naEtapaContas, ponteLigar])
  const ponteTravas = useMemo<PonteTravas | undefined>(() => (modoFixture() ? criarTravasFixture() : ponte.travas), [ponte])
  const ponteContasBase = useMemo<PonteContas>(() => contas ?? (modoFixture() ? criarContasFixture() : (ponte.contas ?? contasIndisponivel)), [contas, ponte])
  // Conta já ligada neste computador conta como pronta: o passo a passo começa direto na que falta.
  const ponteContas = useMemo<PonteContas>(() => ({ ...ponteContasBase, pronta: async (c) => (situacaoContas?.[c]?.ligado ? true : ponteContasBase.pronta(c)) }), [ponteContasBase, situacaoContas])

  // Idem para o celular (Remote Control): sem adaptador real, não finge que o celular está ligado.
  const ponteCelular = useMemo<PonteCelular>(() => celular ?? (modoFixture() ? criarCelularFixture() : (ponte.celular ?? celularIndisponivel)), [celular, ponte])

  // Idem para a pasta das obras (Atlas\Obras): sem adaptador real, não finge que criou a pasta.
  const ponteObras = useMemo<PonteObras>(() => obras ?? (modoFixture() ? criarObrasFixture(dono || 'Zé') : (ponte.obras ?? obrasIndisponivel)), [obras, dono, ponte])
  // Com obras já começadas, o Atlas abre no Canteiro de obras (Milestone 37); sem nenhuma, fica no começo (Nova obra). Uma vez só.
  // Etapa mais adiantada que a obra aberta já alcançou: até ela dá para navegar pela faixa das etapas (Luiz, 23/11/2026).
  const [alcancada, setAlcancada] = useState<EtapaDoCaminho>('ideia')
  const ORDEM_ETAPAS: readonly EtapaDoCaminho[] = ['ideia', 'estilo', 'batismo', 'telas', 'contas', 'aprovar']
  useEffect(() => {
    const k = ORDEM_ETAPAS.indexOf(fluxo as EtapaDoCaminho)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- guarda o máximo alcançado; só muda quando a etapa avança
    if (k >= 0) setAlcancada((a) => (ORDEM_ETAPAS.indexOf(a) >= k ? a : ORDEM_ETAPAS[k]))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ORDEM_ETAPAS é fixa
  }, [fluxo])
  // Obra sendo aberta enquanto o Atlas confere as telas dela: mostra "Abrindo..." em vez da tela de obra nova.
  const [abrindoObra, setAbrindoObra] = useState<string | null>(null)
  // Luiz (18/12/2026 09h25): um clique a menos. A tela de obra nova é a própria ideia (falar e escrever), sem a tela de antes.
  useEffect(() => {
    if (ativo !== 'obras' || fluxo !== 'lista') return
    // Abrindo uma obra que está conferindo as telas (adotarImportado): não é obra nova (Luiz, 20/12/2026 15h14).
    if (abrindoObra) return
    /* eslint-disable react-hooks/set-state-in-effect -- obra nova: começa do zero na etapa da ideia */
    setModoIdeia('roteiro'); setRelatoDaObra(null); setAlcancada('ideia'); setObraAtual(null); setFluxo('ideia')
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [ativo, fluxo, abrindoObra])
  const decidiuInicio = useRef(false)
  const fluxoAgora = useRef('lista')
  useEffect(() => { fluxoAgora.current = fluxo })
  useEffect(() => {
    if (decidiuInicio.current) return
    decidiuInicio.current = true
    void ponteObras.listar().then((l) => { if (l.length > 0 && (fluxoAgora.current === 'lista' || fluxoAgora.current === 'ideia')) setAtivo((a) => (a === 'obras' ? 'canteiro' : a)) }, () => {})
  }, [ponteObras])

  // Idem para os arquivos que o cliente sobe para a obra (print, logo, manual): sem adaptador real, não finge que subiu.
  const ponteArquivos = useMemo<PonteArquivos>(() => arquivos ?? (modoFixture() ? criarArquivosFixture(ponteObras.raiz()) : (ponte.arquivos ?? arquivosIndisponivel)), [arquivos, ponteObras, ponte])

  // Idem para o Claude que propõe os 3 estilos e escreve o design-system.md: sem adaptador real, não finge.
  const ponteEstilo = useMemo<PonteEstilo>(() => estilo ?? (modoFixture() ? criarEstiloFixture(ponteObras.raiz()) : (ponte.estilo ?? estiloIndisponivel)), [estilo, ponteObras, ponte])

  // Idem para o .zip que vem de outra IA (não confiável): sem adaptador real, não finge que recebeu nem abre nada.
  const ponteSistema = useMemo<PonteSistema>(() => (modoFixture() ? criarSistemaFixture() : (ponte.sistema ?? sistemaIndisponivel)), [ponte])
  // Primeira melhoria de um sistema trazido: vai pronta para o Pedir mudança.
  /** Veio de um botão "pedir mudança": a tela Pedidos já abre com o formulário (26/12/2026). */
  const [pedirJa, setPedirJa] = useState(false)
  const [melhoriaInicial, setMelhoriaInicial] = useState<string | undefined>(undefined)
  const [propostaJa, setPropostaJa] = useState(false)
  // Ligar a nuvem depois da instalação (07/12/2026): a mesma tela 1, voltando para as obras.
  const [nuvemDepois, setNuvemDepois] = useState(false)
  const ponteImportar = useMemo<PonteImportar>(() => importar ?? (modoFixture() ? criarImportarFixture(ponteObras.raiz()) : (ponte.importar ?? importarIndisponivel)), [importar, ponteObras, ponte])

  // Idem para o Claude que desenha e ajusta as telas (HTML não confiável: só em iframe sandbox): sem adaptador real, não finge.
  const ponteIdeia = useMemo<PonteIdeia>(() => (modoFixture() ? criarIdeiaFixture() : (ponte.ideia ?? ideiaIndisponivel)), [ponte])
  const pontePrototipo = useMemo<PontePrototipo>(() => prototipo ?? (modoFixture() ? criarPrototipoFixture(ponteObras.raiz()) : (ponte.prototipo ?? prototipoIndisponivel)), [prototipo, ponteObras, ponte])

  // Luiz (18/12/2026 05h15, 05h42 e 05h52): tocar numa etapa já feita (ideia, visual, nome) abre a CONSULTA do que foi decidido,
  // com o selo Guardado; nada é refeito sozinho. Mudar é um toque explícito na consulta.
  const ponteConsulta = useMemo<PonteConsulta>(() => consulta ?? ponte.consulta ?? criarConsultaFixture(), [consulta, ponte])
  const ponteTeste = useMemo<PonteTeste | null>(() => ponte.teste ?? (modoFixture() ? criarTesteFixture() : null), [ponte])
  const [conferindo, setConferindo] = useState<{ etapa: EtapaConsultavel; volta: EtapaDoCaminho } | null>(null)
  const abrirParaFazer = async (e: EtapaDoCaminho) => {
    // Voltar à ideia de uma obra já criada: traz o que foi contado (senão o Atlas criaria outra obra).
    if (e === 'ideia' && obraAtual && relatoDaObra === null) setRelatoDaObra((await pontePrototipo.relato?.(obraAtual.pasta).catch(() => '')) ?? '')
    setFluxo(e)
  }
  const irParaEtapa = async (e: EtapaDoCaminho) => {
    const feita = (e === 'ideia' || e === 'estilo' || e === 'batismo') && obraAtual && ORDEM_ETAPAS.indexOf(e) < ORDEM_ETAPAS.indexOf(alcancada)
    if (feita && e !== fluxo) { setConferindo({ etapa: e, volta: fluxo as EtapaDoCaminho }); setFluxo(e); return }
    setConferindo(null)
    await abrirParaFazer(e)
  }
  // Idem para o Claude que sugere os nomes e grava a marca na pasta da obra: sem adaptador real, não finge.
  const ponteBatismo = useMemo<PonteBatismo>(() => batismo ?? (modoFixture() ? criarBatismoFixture(ponteObras.raiz()) : (ponte.batismo ?? batismoIndisponivel)), [batismo, ponteObras, ponte])
  // Idem para conferir nomes parecidos e endereço livre (consulta pública): sem adaptador real, não finge que conferiu.
  // Idem para o plano da obra e o modo (automático ou passo a passo): o mesmo armazém de preferências é o que o painel da obra (M19) lê.
  const pontesModo = useMemo(() => {
    const m = modos ?? (modoFixture() ? criarModoObraFixture() : (ponte.modos ?? modoObraIndisponivel))
    return { modos: m, construcao: construcao ?? (modoFixture() ? criarConstrucaoFixture(m, ponteObras.raiz()) : (ponte.construcao ?? construcaoIndisponivel)) }
  }, [modos, construcao, ponteObras, ponte])

  // Idem para o painel da obra (PLAN.md, prazo, canteiro 3D): sem adaptador real, não finge andamento.
  // Cota do plano (F10) e ocorrências (F11) andam junto do painel: no fixture, esgotar a cota ou abrir uma ocorrência liga e desliga
  // a parada correspondente do mesmo painel. Sem adaptador real, nada é fingido.
  const pontesObra = useMemo(() => {
    if (painel || ponte.painel || !modoFixture()) {
      const fixture = modoFixture()
      return { painel: painel ?? ponte.painel ?? painelIndisponivel, cota: cota ?? (fixture ? criarCotaFixture() : (ponte.cota ?? cotaIndisponivel)), ocorrencias: ocorrencias ?? (fixture ? criarOcorrenciasFixture() : (ponte.ocorrencias ?? ocorrenciasIndisponivel)) }
    }
    const w = window as unknown as { __fx?: ReturnType<typeof criarPainelFixture> }; const fx = (w.__fx ??= criarPainelFixture()) // VIDEO-LOCAL
    return {
      painel: fx as PontePainel,
      cota: cota ?? criarCotaFixture((esgotada) => fx.simular.pararPor(esgotada ? 'cota' : null)),
      ocorrencias: ocorrencias ?? criarOcorrenciasFixture((precisa) => fx.simular.pararPor(precisa ? 'voce' : null)),
    }
  }, [painel, cota, ocorrencias, ponte])
  const pontePainel = pontesObra.painel
  // "Pode corrigir" na Ajuda só quando a obra já tem plano de construção (antes disso, o ajuste é no protótipo).
  const [obraComPlano, setObraComPlano] = useState<string | null>(null)
  const pastaAjudaAberta = painelAjuda?.contexto.pasta
  useEffect(() => {
    if (!pastaAjudaAberta) return
    let vivo = true
    pontePainel.ler(pastaAjudaAberta).then((e) => { if (vivo) setObraComPlano(e && e.tarefas > 0 ? pastaAjudaAberta : null) }, () => { if (vivo) setObraComPlano(null) })
    return () => { vivo = false }
  }, [pastaAjudaAberta, pontePainel])
  const pastaAtual = obraAtual?.pasta
  // O que o sistema tem (quadro CapUsar, 29/11/2026): o registro gravado ao começar a obra.
  const lerCapacidades = useCallback(() => (pastaAtual && pontesModo.construcao.capacidades ? pontesModo.construcao.capacidades(pastaAtual) : Promise.resolve(null)), [pastaAtual, pontesModo])
  const lerPctDaObra = useCallback(() => (pastaAtual ? pontePainel.ler(pastaAtual).then((e) => e.pct) : Promise.resolve(0)), [pastaAtual, pontePainel])
  // Luiz, 18/12/2026 12h18 (opção 1): a aba "Usar o sistema" só aparece com a obra a 100% (ou já no ar). Relê a cada minuto.
  const [pronta, setPronta] = useState<{ pasta: string; sim: boolean } | null>(null)
  const obraPronta = !!pastaAtual && pronta?.pasta === pastaAtual && pronta.sim
  useEffect(() => {
    let vivo = true
    if (!pastaAtual) return () => { vivo = false }
    const ler = () => { lerPctDaObra().then((p) => { if (vivo) setPronta({ pasta: pastaAtual, sim: p >= 100 }) }, () => undefined) }
    ler()
    const id = setInterval(ler, 60_000)
    return () => { vivo = false; clearInterval(id) }
  }, [pastaAtual, lerPctDaObra])
  const ponteCota = pontesObra.cota
  const ponteOcorrencias = pontesObra.ocorrencias

  // Retomar (F12): detecta a obra em andamento e religa a linha por PontePainel/PonteCota. No fixture, sem obra informada, não há nada em andamento.
  const ponteRetomar = useMemo<PonteRetomar>(() => {
    if (retomar) return retomar
    if (!modoFixture()) return ponte.retomar ?? retomarIndisponivel
    const base = criarRetomarFixture(null)
    return { obraEmAndamento: base.obraEmAndamento, continuar: (o) => religarLinha({ painel: pontePainel, cota: ponteCota }, o.pasta) }
  }, [retomar, pontePainel, ponteCota, ponte])

  // Publicação (Vercel, Registro.br, lojas): pagamentos e "Enviar para revisão" são do cliente; sem adaptador real, não finge que publicou.
  const pontePolitica = useMemo<PontePolitica>(() => (modoFixture() ? criarPoliticaFixture() : (ponte.politica ?? politicaIndisponivel)), [ponte])
  const ponteDominio = useMemo<PonteDominio>(() => dominio ?? (modoFixture() ? criarDominioFixture() : (ponte.dominio ?? dominioIndisponivel)), [dominio, ponte])
  const ponteVendas = useMemo<PonteVendas>(() => vendas ?? (modoFixture() ? criarVendasFixture() : (ponte.vendas ?? vendasIndisponivel)), [vendas, ponte])
  // M82: apps prontos (situação, pegar o incluso, comprar). Pelo processo principal, com a credencial deste computador.
  const ponteAppsProntos = useMemo<PonteAppsProntos>(() => {
    const url = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/[/]+$/, '')
    if (modoFixture()) return criarAppsProntosFixture()
    // Sem servidor não finge: a tela mostra "não consegui falar com o servidor" e o botão de tentar de novo.
    if (!url || !ponte.servidor) { const nao = () => Promise.reject(new Error('sem-servidor')); return { situacao: nao, pegar: nao, comprar: nao } }
    return criarAppsProntosApi(ponte, url, configCompra()?.contaId ?? null, fetchPelaPonte(ponte.servidor, url))
  }, [ponte])
  const ponteLancamento = useMemo<PonteLancamento>(() => lancamento ?? (modoFixture() ? criarLancamentoFixture() : (ponte.lancamento ?? lancamentoIndisponivel)), [lancamento, ponte])
  const ponteLojas = useMemo<PonteLojas>(() => lojas ?? (modoFixture() ? criarLojasFixture() : (ponte.lojas ?? lojasIndisponivel)), [lojas, ponte])
  const ponteNoAr = useMemo<PonteNoAr>(() => noAr ?? (modoFixture() ? criarNoArFixture() : (ponte.noAr ?? noArIndisponivel)), [noAr, ponte])
  const [andaresNoAr, setAndaresNoAr] = useState(12)
  useEffect(() => { if (fluxo === 'publicar' && obraAtual) void pontePainel.ler(obraAtual.pasta).then((e) => setAndaresNoAr(Math.max(1, e.etapas.length)), () => {}) }, [fluxo, obraAtual, pontePainel])
  // "Publicar agora ↑" só para obra já publicada (27/11/2026).
  useEffect(() => {
    if (!obraAtual || !['obra', 'cronograma', 'desempenho', 'prototipo', 'testar', 'posobra', 'usar'].includes(ativo)) return
    let vivo = true
    const pasta = obraAtual.pasta
    ponteNoAr.estado(pasta).then((e) => { if (vivo) setObraPublicada(e.endereco ? { pasta, endereco: e.endereco } : null) }, () => {})
    return () => { vivo = false }
  }, [obraAtual, ativo, fluxo, ponteNoAr])
  // Luiz (26/12/2026 08h34): o clique no aviso do computador leva direto ao que a obra precisa.
  useEffect(() => ponte.aoAbrirObra?.((o) => {
    setObraAtual({ nome: o.nome, pasta: o.pasta }); setFluxo('lista'); setAtivo('obra'); setTela('F05'); setReligandoConta(false); setPainelAjuda(null)
    let vezes = 0
    const t = setInterval(() => {
      const alvo = document.querySelector<HTMLElement>('.at-pn__faixa--precisa, .at-pn__faixa--defeito, .at-trava--voce')
      if (alvo || ++vezes > 40) clearInterval(t)
      if (alvo && !alvo.classList.contains('at-trava--voce')) document.querySelector<HTMLElement>('.at-pn__alerta[aria-expanded="false"]')?.click() // o aviso mora na gaveta (29/12/2026)
      if (alvo) { alvo.scrollIntoView?.({ block: 'center' }); alvo.classList.add('at-pn__faixa--chegou'); setTimeout(() => alvo.classList.remove('at-pn__faixa--chegou'), 2500) }
    }, 250)
  }), [ponte])
  const voltarDasContas = (pasta: string) => {
    setReligandoConta(false)
    if (!ponteLigar?.aposLigar) return
    void ponteLigar.aposLigar(pasta).then((r) => { if (r.servicos.length) setContaVoltou({ pasta, ...r }) }, () => {})
  }
  const pontePublicar = useMemo<PontePublicar>(() => publicar ?? (modoFixture() ? criarPublicarFixture() : (ponte.publicar ?? publicarIndisponivel)), [publicar, ponte])

  // Pós-obra (F14): sem adaptador real, não finge que entendeu nem que mexeu na obra.
  const ponteAvisos = useMemo(() => (modoFixture() ? criarAvisosFixture() : ponte.avisos), [ponte])
  const pontePosObra = useMemo<PontePosObra>(() => posobra ?? (modoFixture() ? criarPosObraFixture() : (ponte.posobra ?? posObraIndisponivel)), [posobra, ponte])
  const mudancasDaObra = useCallback((pasta: string) => pontePosObra.historico(pasta), [pontePosObra])
  const estadoDaObra = useCallback((pasta: string) => pontePainel.ler(pasta), [pontePainel])
  const listaDaObra = useMemo(() => (pontePosObra.listaPedidos ? (pasta: string) => pontePosObra.listaPedidos!(pasta) : undefined), [pontePosObra])
  // Revisão geral (07/12/2026): Atlas antigo sem o canal fica sem o botão (undefined), em vez de mostrar algo que não funciona.
  const ponteMelhoria = useMemo<PonteMelhoria | undefined>(() => (modoFixture() ? criarMelhoriaFixture() : ponte.melhoria), [ponte])
  const ponteNuvem = useMemo<PonteNuvem>(() => (modoFixture() ? criarNuvemFixture() : (ponte.nuvem ?? nuvemIndisponivel)), [ponte])
  const ponteRevisao = useMemo<PonteRevisao | undefined>(() => revisao ?? (modoFixture() ? criarRevisaoFixture() : ponte.revisao), [revisao, ponte])

  // Licença em dia (S4 /verificar) é exigida ANTES de qualquer correção. Sem adaptador/endereço, nega (fail-closed); nunca finge licença fora do fixture.
  const ponteLicenca = useMemo<PonteLicenca>(() => {
    if (licenca) return licenca
    if (modoFixture()) return criarLicencaFixture()
    const url = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/[/]+$/, '')
    return url ? criarLicencaApi(ponte, url, ponte.servidor ? fetchPelaPonte(ponte.servidor, url) : undefined) : licencaIndisponivel
  }, [licenca, ponte])

  const ponteNomes = useMemo<PonteNomes>(() => nomes ?? (modoFixture() ? criarNomesFixture() : (ponte.nomes ?? nomesIndisponivel)), [nomes, ponte])

  const prepararMac = usePrepararMac(ponte)
  const tokenDoLink = useTokenDoLink(ponte)
  // "Cole aqui o link do e-mail" (28/11/2026): quando o Mac abre o link numa cópia errada do Atlas, a pessoa cola o link.
  const [tokenColado, setTokenColado] = useState('')
  const tokenLink = tokenDoLink || tokenColado
  // M31: o idioma do app. Antes de ativar, português (ou o da licença, assim que o link do e-mail é conferido); depois, o da licença (fixo).
  const [idioma, setIdioma] = useState<Idioma>(() => idiomaAntesDeAtivar())
  // M31: em inglês, a tela inteira passa pelo dicionário (src/i18n/en) antes de ser pintada.
  useEffect(() => usarIdiomaNaTela(idioma), [idioma])
  const ativacao = useMemo<AtivacaoApi>(
    () => {
      const base = api ?? (modoFixture() ? criarAtivacaoFixture(ponte) : (() => {
        const url = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/[/]+$/, '')
        return criarAtivacaoApi(ponte, url ? { api: url, linkToken: tokenLink } : null, url && ponte.servidor ? fetchPelaPonte(ponte.servidor, url) : undefined)
      })())
      // M31: pelo link do e-mail o servidor já diz o idioma da licença (a tela do código sai no idioma certo); na confirmação, de vez.
      const peloLink = base.pedirCodigoPeloLink
      return {
        ...base,
        ...(peloLink ? { pedirCodigoPeloLink: async () => { const r = await peloLink(); if (r.ok && r.idioma) setIdioma(r.idioma); return r } } : {}),
        confirmar: async (email, codigo) => { const r = await base.confirmar(email, codigo); if (r.ok && r.idioma) setIdioma(r.idioma); return r },
      }
    },
    [api, ponte, tokenLink],
  )

  // Contador do teste e compra de dentro do app. Sem servidor (ou em modo fixture sem `?teste=N`) não há contador.
  const lerLicenca = useCallback(async (): Promise<ResumoLicenca | null> => {
    if (resumoLicenca) return resumoLicenca()
    if (modoFixture()) return resumoDeDemonstracao()
    const url = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/[/]+$/, '') ?? null
    return lerResumo(ponte, url, url && ponte.servidor ? fetchPelaPonte(ponte.servidor, url) : undefined)
  }, [resumoLicenca, ponte])
  const licencaNoApp = useLicencaNoApp(lerLicenca)
  // Teste grátis novo (19/12/2026): o processo principal desenha só 10 + 5 telas para quem está no teste do site. Sem resposta, não muda.
  const testeGratis = licencaNoApp.testeGratis
  useEffect(() => { if (testeGratis !== null) void ponte?.testeGratis?.(testeGratis).catch(() => {}) }, [testeGratis, ponte])
  // No teste grátis do site, "Ligar as contas" e "Começar a obra" dão lugar ao sistema funcionando no computador (M159).
  const naTelaDoTeste = testeGratis === true && !!ponteTeste
  const [telasDoTeste, setTelasDoTeste] = useState<TelaDoTeste[]>([])
  useEffect(() => {
    if (!naTelaDoTeste || (fluxo !== 'contas' && fluxo !== 'aprovar') || !obraAtual) return
    let vivo = true
    void pontePrototipo.estado(obraAtual.pasta).then((e) => {
      const v = e.versoes.find((x) => x.numero === e.atual)
      if (vivo) setTelasDoTeste((v?.telas ?? []).map((t) => ({ id: t.id, nome: t.nome, aparelho: t.aparelho === 'computador' ? 'computador' : 'celular' })))
    }, () => {})
    return () => { vivo = false }
  }, [naTelaDoTeste, fluxo, obraAtual, pontePrototipo])
  useCompletarDoPlano(testeGratis, obraAtual?.pasta ?? null, ponteTeste)
  // Assinou depois do teste (M159): a obra começada no teste mostra uma vez o que é aproveitado e desenha as telas que faltam.
  const [aproveitar, setAproveitar] = useState<{ pasta: string; funcionando: number; faltam: string[] } | null>(null)
  useEffect(() => {
    if (testeGratis !== false || fluxo !== 'contas' || !obraAtual || !ponteTeste) return
    const chave = `atlas:aproveitado:${obraAtual.pasta}`
    try { if (localStorage.getItem(chave)) return } catch { /* sem armazenamento: mostra */ }
    let vivo = true
    void (async () => {
      const e = await ponteTeste.estado(obraAtual.pasta).catch(() => null)
      if (!vivo || !e || e.fase !== 'pronto') return
      const faltam = await ponteTeste.comOPlano(obraAtual.pasta).catch(() => [])
      if (vivo) setAproveitar({ pasta: obraAtual.pasta, funcionando: e.telas.length, faltam: faltam.map((t) => t.nome) })
    })()
    return () => { vivo = false }
  }, [testeGratis, fluxo, obraAtual, ponteTeste])
  const fecharAproveitar = useCallback(() => {
    if (aproveitar) { try { localStorage.setItem(`atlas:aproveitado:${aproveitar.pasta}`, '1') } catch { /* só nesta sessão */ } }
    setAproveitar(null)
  }, [aproveitar])
  // Luiz, 11/12/2026 21h49: quem ainda não disse a cidade é perguntado ao entrar ("Agora não" = pergunta na próxima vez que abrir).
  const [cidadeRespondida, setCidadeRespondida] = useState(false)
  const salvarCidade = useCallback(async (cidade: string, uf: string, pais: string) => {
    if (guardarCidade) await guardarCidade(cidade, uf, pais)
    else {
      const url = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/[/]+$/, '') ?? null
      await guardarCidadeNoServidor(ponte, url, cidade, uf, pais, url && ponte.servidor ? fetchPelaPonte(ponte.servidor, url) : undefined)
    }
    setCidadeRespondida(true)
    void licencaNoApp.conferir()
  }, [guardarCidade, ponte, licencaNoApp])
  const perguntaCidade = licencaNoApp.faltaCidade && !cidadeRespondida ? <PerguntaCidade paisInicial={idioma === 'en' ? paisDoNavegador() ?? '' : 'BR'} onGuardar={salvarCidade} onAgoraNao={() => setCidadeRespondida(true)} /> : null
  // Planos (28/11/2026): o que o plano não libera abre o aviso "Disponível no ..." em vez da tela.
  const [avisoPlano, setAvisoPlano] = useState<RecursoPlano | null>(null)
  const exige = (recurso: RecursoPlano, f?: () => void) => (f ? () => { if (libera(licencaNoApp.plano, recurso)) f(); else setAvisoPlano(recurso) } : undefined)
  /** Vender: Start não vende; Team vende 1 sistema (o que já está à venda continua liberado); Master, sem limite. */
  const exigeVenda = (pasta: string, f?: () => void) => (f ? () => {
    if (!libera(licencaNoApp.plano, 'vender')) { setAvisoPlano('vender'); return }
    if (libera(licencaNoApp.plano, 'venderMais')) { f(); return }
    void ponteLancamento.listar().then((l) => { if (l.some((x) => x.pasta !== pasta)) setAvisoPlano('venderMais'); else f() }, () => f())
  } : undefined)
  const [emailCompra, setEmailCompra] = useState<string | null>(null)
  const abrirCompra = useCallback(() => { void lerAtivacao(ponte.cofre).then((a) => { if (a?.email) setEmailCompra(a.email) }) }, [ponte])
  const iniciarCompraPeloApp = useCallback((p: PedidoCompraNoApp): Promise<ResultadoCompra> => {
    if (iniciarCompraNoApp) return iniciarCompraNoApp(p)
    const cfg = configCompra()
    return iniciarCompra(p.email, cfg, cfg && ponte.servidor ? fetchPelaPonte(ponte.servidor, cfg.api) : undefined, p.versaoTermos, 1, undefined, p.origem, undefined, p.documento, { plano: p.plano, ciclo: p.ciclo, forma: p.forma })
  }, [iniciarCompraNoApp, ponte])
  const abrirPagamento = useCallback(async (url: string) => {
    if (ponte.pagamento) return ponte.pagamento.abrir(url)
    if (!modoFixture()) throw new Error('pagamento-indisponivel') // sem o processo principal não há como abrir o navegador: não finge
  }, [ponte])
  // "Conectar o Claude agora" de qualquer tela: vai para a tela de conectar e, ao terminar, volta para onde estava.
  const voltarDoClaude = useRef<string | null>(null)
  const pastaAberta = obraAtual?.pasta ?? null
  const progressoDaObra = useMemo(() => (pastaAberta && pontePrototipo.progresso ? () => pontePrototipo.progresso!(pastaAberta) : undefined), [pastaAberta, pontePrototipo])
  const conectarClaude = useCallback(() => { voltarDoClaude.current = tela; setTela(TELA_CLAUDE) }, [tela])
  // Trocar de conta do Claude: o mesmo login oficial (o Claude Code troca a credencial ao autorizar); o menu relê a conta ao voltar à janela.
  const trocarClaude = useCallback(() => { void ponteClaude.abrirLogin().catch(() => {}) }, [ponteClaude])
  // Trocar o e-mail do Atlas neste computador (Luiz, 28/11/2026): apaga só a ativação guardada no cofre e o aviso de acesso
  // encerrado, e recomeça na ativação. As obras ficam onde estão (Atlas/Obras).
  const trocarConta = useCallback(() => {
    void ponte.cofre.apagar(CHAVE_COFRE).catch(() => {}).then(() => {
      try { localStorage.removeItem(CHAVE_ENCERRADO) } catch { /* sem armazenamento: nada a limpar */ }
      // Sem recarregar a página: a janela do Atlas bloqueia navegação (will-navigate) e o reload não acontecia (Luiz, 28/11/2026).
      setDono('')
      setTela(TELA_ATIVACAO)
    })
  }, [ponte])
  const contextoLicenca = useMemo(() => ({ cartao: licencaNoApp.cartao, comprar: abrirCompra, trocarConta }), [licencaNoApp.cartao, abrirCompra, trocarConta])

  // M33: o celular como controle remoto deste notebook. Só no Atlas instalado, ativado e com acesso em dia; nunca no modo fixture.
  const remotoLigado = tela !== null && tela !== TELA_ATIVACAO && !licencaNoApp.encerrado && !modoFixture() && !!ponte.servidor
  useEffect(() => {
    const url = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/[/]+$/, '')
    if (!remotoLigado || !url || !ponte.servidor) return
    const canal = criarCanalRemotoApi(ponte, url, fetchPelaPonte(ponte.servidor, url))
    // M58: a foto que o celular mandou para a Ajuda: vira anexo e aparece na Ajuda (abre a Ajuda se estiver fechada).
    const aoFotoAjuda = async (dataUrl: string) => {
      const pasta = pastaDaAjuda.current
      const foto = await ponteAjuda.fotoDoCelular?.(pasta, dataUrl).catch(() => null)
      if (!foto) return
      setFotoCelular(foto)
      setPainelAjuda((a) => a ?? { contexto: { origem: 'menu', ...(pasta ? { pasta } : {}) }, n: Date.now() })
    }
    const ex = criarExecutorRemoto({ ideia: ponteIdeia, melhoria: ponteMelhoria, obras: ponteObras, prototipo: pontePrototipo, estilo: ponteEstilo, batismo: ponteBatismo, construcao: pontesModo.construcao, modos: pontesModo.modos, painel: pontePainel, arquivos: ponteArquivos, aoFotoAjuda, testar: ponteTestar, ajuda: ponteAjuda, forca: ponteForca, contas: ponteLigar ?? undefined, nuvem: ponteNuvem, ocorrencias: ponteOcorrencias, travas: ponteTravas, noAr: ponteNoAr, posobra: pontePosObra, licenca: ponteLicenca, cota: ponteCota, tampa: ponte.tampa, sucesso: ponte.sucesso, atualizacao: ponte.atualizacao, appsProntos: ponte.appsProntos, chave: () => chaveDoCofre(ponte.cofre) }, canal, criarMemoriaRemotoLocal())
    return ligarCelularRemoto(ex, ponte.celular?.aoAcordar)
  }, [remotoLigado, ponte, ponteIdeia, ponteObras, pontePrototipo, ponteEstilo, ponteBatismo, pontesModo, pontePainel, ponteArquivos, ponteAjuda, ponteForca, ponteTestar, ponteLigar, ponteOcorrencias, ponteTravas, ponteNoAr, pontePosObra, ponteLicenca, ponteCota, ponteMelhoria, ponteNuvem])

  useEffect(() => {
    let vivo = true
    void (async () => {
      const [ativ, desc] = await Promise.all([lerAtivacao(ponte.cofre), ponte.descricaoComputador()])
      if (!vivo) return
      setComputador(desc)
      setDono(ativ?.nome ?? '')
      // Ativado antes do M31 (sem idioma guardado) = português.
      if (ativ) setIdioma(ativ.idioma ?? 'pt')
      // Ativado: confere se há obra em andamento (ligou o computador no meio da obra => Retomar, F12). Falha ao conferir => Minhas obras.
      let parada: ObraParada | null = null
      if (ativ !== null) parada = await ponteRetomar.obraEmAndamento().catch(() => null)
      // M37: com mais de uma obra parada, o F12 oferece "Continuar todas".
      const todas = parada && ponteRetomar.paradas ? await ponteRetomar.paradas().catch(() => [] as ObraParada[]) : []
      if (!vivo) return
      setOutrasF12(parada ? todas.filter((o) => o.pasta !== parada.pasta) : [])
      // O instalador reabre com --tela=F02 também depois de uma atualização: já ativado, ignora e abre normal (Obras ou Retomar).
      const argv = ativ !== null ? ponte.argv.filter((x) => x !== `--tela=${TELA_ATIVACAO}`) : ponte.argv
      const inicial = telaInicial(argv, ativ !== null, parada !== null)
      // Pedir Retomar (--tela=F12) sem obra em andamento não tem o que mostrar: cai em Minhas obras.
      setParadaF12(parada)
      setTela(inicial === TELA_RETOMAR && parada === null ? 'F05' : inicial)
    })()
    return () => { vivo = false }
  }, [ponte, ponteRetomar])

  if (tela === null) return null
  // Minhas obras → "Continuar": cada obra volta para a etapa em que parou (fase-obra.ts). O estilo escolhido fica no design-system.md da pasta.
  // M82: o app pronto vira obra nova; abre a obra montada (ela já vem construída: o próximo passo é colocar no ar).
  const montarAppPronto = ponte.appsProntos || modoFixture()
    ? async (segmento: string, nome: string) => {
      const r = ponte.appsProntos ? await ponte.appsProntos.montar(segmento, nome) : { pasta: segmento, nome }
      continuarObra({ pasta: r.pasta, nome: r.nome, etapa: 'obra' })
    }
    : undefined
  const continuarObra = (o: ObraParaContinuar) => {
    setAlcancada(o.etapa === 'obra' ? 'aprovar' : o.etapa)
    setAtivo('obras')
    setObraAtual({ nome: o.nome, pasta: o.pasta })
    setRelatoDaObra(null)
    setEstiloEscolhido(null)
    if (o.etapa === 'obra') { setFluxo('lista'); setAtivo('obra'); return }
    // Protótipo trazido de outra IA que ainda não virou versão (obra recebida antes desta correção): adota antes de abrir as telas.
    if (o.etapa === 'telas' && pontePrototipo.adotarImportado) { setAbrindoObra(o.nome); void pontePrototipo.adotarImportado(o.pasta).catch(() => {}).finally(() => { setAbrindoObra(null); setFluxo('telas') }); return }
    setFluxo(o.etapa)
  }
  // Força total: o Claude terminou. No protótipo, mostra a versão nova; na obra, a linha confere tudo antes de ir para o ar.
  const aoVoltarDaForca = async (pasta: string, v: VoltaDaForca, historico: { de: 'cliente' | 'atlas'; texto: string }[]): Promise<string> => {
    if (v.fase === 'prototipo') { setVoltaDasTelas((n) => n + 1); return `Pronto. As telas novas viraram a versão ${v.versao ?? 'mais nova'} do protótipo. Não gostou? Use Desfazer.` }
    const r = await corrigirNaObra(pontePosObra, ponteLicenca, pasta, historico, pedidoDeConferencia(v))
    return r.naFila ? 'Vi o que o Claude mudou. Assim que a obra terminar a parte de agora, o Atlas confere tudo. Depois disso você coloca no ar.' : 'Vi o que o Claude mudou. O Atlas já está conferindo: lê as mudanças, testa e repete o seu passo. Quando ficar pronto, você coloca no ar.'
  }
  const painelDeAjuda = painelAjuda ? <Ajuda forca={ponteForca} telaAtual={nomeDestaTela()} onVoltouForca={(v, h) => aoVoltarDaForca(painelAjuda.contexto.pasta!, v, h)} sucesso={ponte.sucesso} onNivel={setNivelDoAgente} key={painelAjuda.n} toqueVoz={painelAjuda.toque ?? 0} ajuda={ponteAjuda} casos={ponteCasos} contexto={painelAjuda.contexto} nome={dono.split(' ')[0] || undefined} fotoCelular={fotoCelular} corrigir={painelAjuda.contexto.pasta && obraComPlano === painelAjuda.contexto.pasta ? (h, oQue) => corrigirNaObra(pontePosObra, ponteLicenca, painelAjuda.contexto.pasta!, h, oQue) : undefined} propor={painelAjuda.contexto.pasta && obraComPlano === painelAjuda.contexto.pasta ? (texto) => { setObraAtual({ nome: painelAjuda.contexto.obra ?? obraAtual?.nome ?? '', pasta: painelAjuda.contexto.pasta! }); setMelhoriaInicial(texto); setPropostaJa(true); setAtivo('posobra') } : undefined} escolher={painelAjuda.contexto.pasta && pontePainel.decidir ? (rotulo) => pontePainel.decidir!(painelAjuda.contexto.pasta!, rotulo) : undefined} onDeuCerto={painelAjuda.contexto.pasta ? () => voltarAObraDepoisDeResolver(pontePainel, painelAjuda.contexto.pasta!) : undefined} onLigarConta={ponteLigar && painelAjuda.contexto.pasta ? (conta) => {
    const { obra, pasta } = painelAjuda.contexto
    setPainelAjuda(null); setFotoCelular(null); setGuiaAjuda(null)
    if (!(tela === TELA_RETOMAR && paradaF12)) { setObraAtual({ nome: obra ?? obraAtual?.nome ?? '', pasta: pasta! }); setFluxo('lista'); setAtivo('obra') }
    setGithubVoltou(false); setReligandoConta(conta === 'GitHub' ? 'github' : true)
  } : undefined} abrirGuia={!modoFixture() && ponte.navegador?.abrirGuia ? setGuiaAjuda : undefined} escondida={!!guiaAjuda} historico={conversaDaAjuda(painelAjuda.contexto.pasta)} onConversa={(m) => guardarConversaDaAjuda(painelAjuda.contexto.pasta, m)} onFechar={() => { setPainelAjuda(null); setFotoCelular(null); setGuiaAjuda(null) }} /> : null
  // Pagou: o cartão já virou "Licença ativa" e a tela de compra some sozinha.
  const compra = emailCompra && !licencaNoApp.pagou ? <ComprarAtlas aberto email={emailCompra} onFechar={() => setEmailCompra(null)} iniciar={iniciarCompraPeloApp} abrirPagamento={abrirPagamento} onPagamentoAberto={licencaNoApp.esperarPagamento} /> : null
  // Agente de sucesso: que tela é esta, se ela espera a pessoa ou o Atlas, e o que dá para fazer daqui.
  const telaDoAgente = guiaAjuda ? 'guia' : religandoConta ? (religandoConta === 'github' ? 'ligar-github' : 'ligar-contas') : tela !== 'F05' ? (NOME_DA_TELA[tela] ?? tela) : (ativo === 'obras' || ativo === 'obra') && fluxo !== 'lista' ? fluxo : ativo
  function nomeDestaTela() { return telaComPalavras(guiaAjuda ? 'guia' : religandoConta ? 'contas' : tela !== 'F05' ? (NOME_DA_TELA[tela ?? ''] ?? '') : (ativo === 'obras' || ativo === 'obra') && fluxo !== 'lista' ? fluxo : ativo) }
  const papelDaTela = ['guia', 'ligar-github', 'ligar-contas', ...Object.values(NOME_DA_TELA)].includes(telaDoAgente) ? 'passo' as const : ['publicar', 'publicando'].includes(telaDoAgente) ? 'espera' as const : 'livre' as const
  const pastaDoAgente = tela === TELA_RETOMAR && paradaF12 ? { nome: paradaF12.nome, pasta: paradaF12.pasta } : obraAtual
  const irParaObra = (f: 'lista' | 'publicar') => { setReligandoConta(false); setFluxo(f); setTela('F05'); setAtivo('obra') }
  const acoesDoAgente: Partial<Record<AcaoSucesso, () => void>> = {
    ...(ponteLigar && pastaDoAgente && !religandoConta ? { 'ligar-github': () => { setGithubVoltou(false); if (tela !== TELA_RETOMAR) irParaObra('lista'); setReligandoConta('github') }, 'ligar-contas': () => { if (tela !== TELA_RETOMAR) irParaObra('lista'); setReligandoConta(true) } } : {}),
    ...(ponteLigar && telaDoAgente === 'ligar-github' ? { 'codigo-github': () => { const b = document.querySelector<HTMLButtonElement>('[data-codigo-fora]'); if (b) b.click(); else void ponteLigar.siteFora('github').catch(() => {}) } } : {}),
    ...(tela !== TELA_CLAUDE && tela !== TELA_ATIVACAO ? { 'entrar-claude': conectarClaude } : {}),
    ...(obraAtual && obraPronta && telaDoAgente !== 'publicar' ? { 'abrir-publicar': () => irParaObra('publicar') } : {}),
    ...(obraAtual && telaDoAgente !== 'obra' ? { 'abrir-obra': () => irParaObra('lista') } : {}),
  }
  const agente = ponte.sucesso && !modoFixture() ? <AgenteSucesso ponte={ponte.sucesso} tela={telaDoAgente} papel={papelDaTela} pasta={pastaDoAgente?.pasta} acoes={acoesDoAgente} pausado={!!painelAjuda || !!emailCompra}
    nivel={nivelDoAgente === 'sempre' || (nivelDoAgente === 'auto' && planoNoMenu?.valor.toLocaleLowerCase('pt-BR').startsWith('max')) ? 'sempre' : 'sinais'}
    onLonge={(a) => { guardarLonge({ em: new Date().toISOString(), aviso: a, ...(pastaDoAgente ? { obra: pastaDoAgente.pasta } : {}) }); void ponte.sucesso?.avisarCelular?.(a.titulo, a.texto).catch(() => {}) }}
    onConversar={(a) => abrirAjuda({ origem: 'menu', ...(pastaDoAgente ? { obra: pastaDoAgente.nome, pasta: pastaDoAgente.pasta } : {}), pedido: `O Atlas percebeu: ${a.titulo}. ${a.texto} Me ajude a resolver.` })} /> : null
  const com = (n0: ReactNode) => { const n = guiaAjuda ? <GuiaSite guia={guiaAjuda} navegador={modoFixture() ? undefined : ponte.navegador} onFim={() => setGuiaAjuda(null)} onVoltar={() => setGuiaAjuda(null)} /> : n0; return <ProvedorIdioma value={idioma}><ContextoConectarClaude.Provider value={conectarClaude}><ContextoTrocarClaude.Provider value={trocarClaude}><ContextoPlano.Provider value={planoNoMenu}><ContextoLicenca.Provider value={contextoLicenca}><ContextoPlanoAtlas.Provider value={licencaNoApp.plano}><ContextoAssinante.Provider value={licencaNoApp.assinante}>{/* Luiz, 02/01/2027 12h16: o Força total fica em QUALQUER tela; onde não há menu lateral, um botão fixo. */}<ContextoForca.Provider value={ponteForca ? () => setJanelaForca(true) : null}>{n}{ponteForca && !painelDeAjuda && !ehComMenu(n) && <BotaoForca onClick={() => setJanelaForca(true)} />}{ponteForca && janelaForca && <JanelaForca onFechar={() => setJanelaForca(false)} uso={{ forca: ponteForca, pasta: pastaDoAgente?.pasta ?? null, tela: nomeDestaTela(), historico: () => (conversaDaAjuda(pastaDoAgente?.pasta) ?? []).map((m) => ({ de: m.de, texto: m.texto })), onVoltou: (v) => aoVoltarDaForca(pastaDoAgente!.pasta, v, (conversaDaAjuda(pastaDoAgente?.pasta) ?? []).map((m) => ({ de: m.de, texto: m.texto }))), onBaixar: () => void ponteAjuda.abrirPagina('claude-app').catch(() => {}) }} />}</ContextoForca.Provider>{avisoPlano && <AvisoPlano recurso={avisoPlano} plano={licencaNoApp.plano} onFechar={() => setAvisoPlano(null)} />}</ContextoAssinante.Provider></ContextoPlanoAtlas.Provider>{painelDeAjuda}{agente}{compra}{painelDeAjuda ? null : <StatusVoz />}{perguntaCidade}</ContextoLicenca.Provider></ContextoPlano.Provider></ContextoTrocarClaude.Provider></ContextoConectarClaude.Provider></ProvedorIdioma> }
  // Cortesia/teste vencido: nada funciona, nenhum menu, nenhuma Ajuda. Só o aviso e a compra (que fecha sozinha ao pagar).
  if (licencaNoApp.encerrado && tela !== TELA_ATIVACAO) {
    return <>{<AcessoEncerrado encerrado={licencaNoApp.encerrado} onComprar={abrirCompra} onTrocarConta={trocarConta} onConferir={licencaNoApp.conferir} />}{compra}</>
  }
  if (tela === TELA_ATIVACAO) {
    return com(<Ativacao api={ativacao} computador={computador} plataforma={ponte.plataforma} onColarLink={(texto) => { const t = tokenDoTextoColado(texto); if (t) setTokenColado(t); return !!t }} onInstalando={(sim) => { setInstalando(sim); if (sim) prepararMac.iniciar() }} {...(ponte.prepararMac ? { preparo: prepararMac.estado, onTentarPreparo: prepararMac.iniciar } : {})} onContinuar={() => { void licencaNoApp.conferir(); setTela(TELA_CLAUDE) }} />)
  }
  if (tela === TELA_CLAUDE) return com(<Claude claude={ponteClaude} onContinuar={() => { const v = voltarDoClaude.current; voltarDoClaude.current = null; setTela(v ?? TELA_CELULAR) }} onPedirAjuda={() => abrirAjuda({ origem: 'menu', onde: 'a conexão com o Claude' })} />)
  // Caminho novo (23/11/2026): as contas saíram da instalação e vêm antes de começar a construção (fluxo 'contas'). --tela=F04 ainda abre.
  // Luiz (26/12/2026 07h23): o aviso do Retomar sobrevive à ida até a tela das contas, e a Ajuda recebe o motivo.
  const avisoDoRetomar = {
    githubLigado: githubVoltou,
    onLigarGithub: ponteLigar ? () => { setGithubVoltou(false); setReligandoConta('github') } : undefined,
    onImpedida: (o: ObraParada, causa: CausaTrazer) => {
      const por = (x: ObraParada) => (x.pasta === o.pasta ? { ...x, impedida: causa } : x)
      setGithubVoltou(false)
      setParadaF12((p) => (p ? por(p) : p)); setOutrasF12((l) => l.map(por))
    },
    onAjuda: (o: ObraParada, causa: CausaTrazer) => abrirAjuda({ origem: 'erro', obra: o.nome, pasta: o.pasta, onde: 'a tela de continuar a obra', erro: { titulo: 'A obra não continuou neste computador', detalhe: causa } }),
  }
  /** "Agora não" numa obra que voltaria sozinha: fica pausada até você continuar. */
  const agoraNaoRetomar = () => { for (const o of paradaF12 ? [paradaF12, ...outrasF12] : []) if (o.religaSozinha) void pontePainel.pausar(o.pasta).catch(() => {}) }
  const voltarAoRetomar = () => { if (paradaF12) voltarDasContas(paradaF12.pasta); else setReligandoConta(false) }
  const paradaImpedida = [paradaF12, ...outrasF12].find((o) => o?.impedida === 'trazer-sem-github')
  const contasDoRetomar = ponteLigar ? <Contas contas={ponteContas} ligar={ponteLigar} resend={ponteResend} apenas={['github']} direto daObra={(paradaImpedida ?? paradaF12)?.pasta} jaExistem rotuloFim="Tudo ligado · Voltar à obra →" navegador={modoFixture() ? undefined : ponte.navegador} onVoltar={voltarAoRetomar} onContinuar={() => { setGithubVoltou(true); voltarAoRetomar() }} onPedirAjuda={pedirAjudaPasso} /> : null
  if (tela === TELA_CONTAS) return com(<Contas contas={ponteContas} ligar={ponteLigar ?? undefined} resend={ponteResend} navegador={modoFixture() ? undefined : ponte.navegador} onContinuar={() => setTela(TELA_CELULAR)} onPedirAjuda={pedirAjudaPasso} />)
  if (tela === TELA_CELULAR) return com(<Celular celular={ponteCelular} onVoltar={() => setTela(TELA_CLAUDE)} onConcluir={() => setTela(TELA_NUVEM)} />)
  if (tela === TELA_NUVEM) return com(<OndeTrabalha nuvem={ponteNuvem} onVoltar={() => { if (nuvemDepois) { setNuvemDepois(false); setTela('F05') } else setTela(TELA_CELULAR) }} onConcluir={() => { setNuvemDepois(false); setTela('F05') }} />)
  if (tela === TELA_RETOMAR && paradaF12 && religandoConta && ponteLigar) return com(contasDoRetomar)
  if (tela === TELA_RETOMAR && paradaF12) {
    return com(
      <Retomar
        obra={paradaF12}
        outras={outrasF12}
        nome={dono || undefined}
        retomar={ponteRetomar}
        onContinuou={(o) => { setObraAtual({ nome: o.nome, pasta: o.pasta }); setFluxo('lista'); setAtivo('obra'); setTela('F05') }}
        onDeixarNaNuvem={(o) => { setObraAtual({ nome: o.nome, pasta: o.pasta }); setFluxo('lista'); setAtivo('obra'); setTela('F05') }}
        onAgoraNao={() => { agoraNaoRetomar(); setTela('F05') }}
        {...avisoDoRetomar}
      />,
    )
  }
  // Demais telas (F05+ vêm nos próximos milestones): por ora cai em Obras.
  let conteudo: ReactNode
  const sairDaContaNova = (ligou: boolean) => {
    if (!contaNova) return
    if (ligou) esquecerContas([contaNova.conta === 'fly' ? 'fly' : 'pagamento'])
    const volta = contaNova.volta
    setContaNova(null)
    if (volta === 'noar') { setFluxo('publicar'); setAtivo('obra') } else setAtivo('posobra')
  }
  const ligadaNova = (conta: ContaNova) => (!ponteLigar ? Promise.resolve(false)
    : conta === 'fly' ? ponteLigar.situacao().then((s) => !!s.fly?.ligado)
      : (ponteLigar.situacaoPagamento?.() ?? Promise.resolve(null)).then((p) => !!p && p.ligado && p.gateway === conta))
  // Só abre a conta que este Atlas sabe ligar (o processo principal antigo não tem os canais novos).
  const abrirContaNova = ponteLigar ? (conta: ContaNova, volta: 'posobra' | 'noar') => {
    if (!(conta === 'fly' ? ponteLigar.abrirFly : ponteLigar.chavePagamento)) return
    // Pagamento já ligado (trocar a chave de teste pela de verdade): abre direto no "ligar".
    if (conta === 'fly') { setContaNova({ conta, volta }); return }
    void ligadaNova(conta).then((ja) => setContaNova({ conta, volta, trocar: ja }))
  } : undefined
  if (contaNova && obraAtual && ponteLigar) conteudo = <Contas key={`nova-${contaNova.conta}`} contas={ponteContas} ligar={ponteLigar} apenas={[contaNova.conta]} jaExistem={contaNova.trocar} trocar={contaNova.trocar} rotuloFim="Tudo ligado · Voltar →" navegador={modoFixture() ? undefined : ponte.navegador} onVoltar={() => sairDaContaNova(false)} onContinuar={() => sairDaContaNova(true)} onPedirAjuda={pedirAjudaPasso} />
  else if (ativo === 'obras' && fluxo === 'trazer') conteudo = <TrazerPrototipo obras={ponteObras} importar={ponteImportar} onVoltar={() => setFluxo('lista')} onConcluir={async ({ pasta, nome }) => {
    // Luiz (26/11/2026): antes voltava para a tela inicial. Agora o protótipo trazido vira a versão 1 e a obra segue nas telas.
    await pontePrototipo.adotarImportado?.(pasta)
    setObraAtual({ nome, pasta })
    setEstiloEscolhido(null)
    setAlcancada('telas')
    setFluxo('telas')
  }} />
  else if (ativo === 'obras' && obraAtual && conferindo && fluxo === conferindo.etapa) {
    const c = conferindo
    conteudo = <EtapaFeita key={c.etapa} etapa={c.etapa} obra={obraAtual} consulta={ponteConsulta} volta={c.volta} onVoltar={() => { setConferindo(null); setFluxo(c.volta) }} onMudar={() => { setConferindo(null); void abrirParaFazer(c.etapa) }} />
  }
  else if (ativo === 'obras' && fluxo === 'estilo' && obraAtual) conteudo = <Estilo obra={obraAtual} arquivos={ponteArquivos} estilo={ponteEstilo} onAvancar={ORDEM_ETAPAS.indexOf(alcancada) > 1 ? () => setFluxo('batismo') : undefined} onVoltar={() => setFluxo(relatoDaObra !== null ? 'ideia' : 'lista')} onConcluir={(r) => { setEstiloEscolhido(r.estilo); void pontePrototipo.pintar?.(obraAtual.pasta, obraAtual.nome, r.estilo).catch(() => {}); setFluxo('batismo') }} />
  else if (ativo === 'obras' && abrindoObra) conteudo = <SemObra rotulo="ABRINDO A OBRA" titulo={`Abrindo ${abrindoObra}...`} texto="O Atlas está conferindo as telas desta obra. Leva um instante." />
  else if (ativo === 'obras' && fluxo === 'telas' && obraAtual && contasNoDesenho === obraAtual.pasta) conteudo = <div className="at-cnd-trilha"><FaixaDesenho pasta={obraAtual.pasta} progresso={pontePrototipo.progresso ? (p) => pontePrototipo.progresso!(p) : undefined} onVoltar={voltarAsTelas} />{situacaoContas === undefined && ponteLigar ? <ConferindoContas /> : <Contas porQue={motivoDasContas(situacaoContas)} contas={ponteContas} ligar={ponteLigar ?? undefined} resend={ponteResend} navegador={modoFixture() ? undefined : ponte.navegador} rotuloFim="Tudo ligado · Voltar às telas →" onVoltar={voltarAsTelas} onContinuar={voltarAsTelas} onPedirAjuda={pedirAjudaPasso} />}</div>
  else if (ativo === 'obras' && fluxo === 'telas' && obraAtual) conteudo = <Prototipo key={`${pedidoDoPlano}${voltaDasTelas || ''}`} obra={obraAtual} estilo={estiloEscolhido} prototipo={pontePrototipo} arquivos={ponteArquivos} onVoltar={() => setFluxo('batismo')} onConcluir={() => { setPedidoDoPlano(''); setFluxo('contas') }} pedidoInicial={pedidoDoPlano} teste={naTelaDoTeste} contasNoDesenho={ponteLigar && !naTelaDoTeste ? { situacao: () => ponteLigar.situacao(), onLigar: () => setContasNoDesenho(obraAtual.pasta) } : undefined} />
  else if (ativo === 'obras' && fluxo === 'batismo' && obraAtual) conteudo = <Batismo obra={obraAtual} batismo={ponteBatismo} nomes={ponteNomes} arquivos={ponteArquivos} onVoltar={() => setFluxo('estilo')} onConcluir={() => setFluxo('telas')} />
  else if (ativo === 'cronograma') conteudo = obraAtual ? <CronogramaDaObra obra={obraAtual} painel={pontePainel} /> : <p>Escolha uma obra para ver o cronograma dela.</p>
  else if (ativo === 'desempenho') conteudo = obraAtual ? <DesempenhoDaObra obra={obraAtual} painel={pontePainel} posobra={pontePosObra} /> : <p>Escolha uma obra para ver o desempenho dela.</p>
  else if (ativo === 'posobra') conteudo = obraAtual ? <PosObra key={melhoriaInicial ?? ''} esperas={ponteOcorrencias.paraVoce ? { ler: () => ponteOcorrencias.paraVoce!(obraAtual.pasta), feito: (id) => ponteOcorrencias.resolver(obraAtual.pasta, id) } : undefined} abrirPedido={pedirJa} onPedidoAberto={() => setPedirJa(false)} publicacao={async () => { const f = (await ponteNoAr.estado(obraAtual.pasta)).fase; return f === 'rodando' || f === 'corrigindo' ? f : null }} estadoObra={estadoDaObra} textoInicial={melhoriaInicial} comecarJa={propostaJa} obra={obraAtual} posobra={pontePosObra} politica={pontePolitica} arquivos={ponteArquivos} licenca={ponteLicenca} onAcompanhar={() => setAtivo('obra')} onVerTeste={() => pontePainel.abrirTeste(obraAtual.pasta)} onColocarNoAr={async (ids, todas) => {
    // Aprovar antes: obra já publicada => publica de novo com o mesmo nome (vistoria, banco, publicar e teste); senão, abre o Colocar no ar.
    const e = await ponteNoAr.estado(obraAtual.pasta)
    // Já publicada: pelo "Publicar agora", que para a linha e publica a base (nunca o que está pela metade) e depois devolve a obra.
    // A última tentativa deu erro: o clique tenta de novo, em vez de só mostrar o erro velho (publicar-de-novo.ts).
    const comecou = await publicarDeNovo(e, { publicarAgora: pontePosObra.publicarAgora ? (nome, so) => pontePosObra.publicarAgora!(obraAtual.pasta, nome, so) : undefined, iniciar: (nome) => ponteNoAr.iniciar(obraAtual.pasta, nome) }, ids)
    if (!comecou && todas === false) throw new Error('escolha-primeira-vez')
    setGuiaAberto(null); setAbrirNoAr(null); setFluxo('publicar'); setAtivo('obra')
  }} onAjuda={(c) => abrirAjuda({ origem: 'erro', obra: obraAtual.nome, pasta: obraAtual.pasta, onde: c.onde, erro: c.erro ? { titulo: 'Pedido de mudança', detalhe: c.erro } : undefined })} contaLigada={ligadaNova} onLigarConta={abrirContaNova ? (c) => abrirContaNova(c, 'posobra') : undefined} /> : <p>Escolha uma obra em Minhas obras para pedir uma mudança nela.</p>
  else if (ativo === 'obra' && obraAtual && fluxo === 'publicar' && !religandoConta) conteudo = <ColocarNoAr key={guiaAberto ? 'volta-guia' : 'noar'} obra={obraAtual} noAr={ponteNoAr} dominio={ponteDominio.indisponivel ? undefined : ponteDominio} abrirRegistro={() => pontePublicar.abrirSite('registro')} dominioAberto={guiaAberto?.volta === 'dominio' || abrirNoAr === 'dominio'} lojas={ponteLojas.indisponivel ? undefined : ponteLojas} lojasAberto={guiaAberto?.volta === 'lojas' || abrirNoAr === 'lojas'} abrirSiteLojas={(d) => pontePublicar.abrirSite(d)} onVender={ponteLancamento.indisponivel ? undefined : exigeVenda(obraAtual.pasta, () => { setLancObra(obraAtual.pasta); setGuiaAberto(null); setAtivo('lancamentos') })} onGuiaLojas={(g, conta) => { setGuiaAberto({ guia: g, volta: 'lojas', conta }); setFluxo('guia') }} onGuiaRegistro={(e) => { if (!e.dominio) return; const pasta = obraAtual.pasta; setGuiaAberto({ guia: guiaRegistro({ dominio: e.dominio, servidores: e.servidores, registros: e.registros }), volta: 'dominio', conferirFim: () => ponteDominio.estado(pasta).then((d) => d.fase === 'noar' || d.fase === 'cadeado') }); setFluxo('guia') }} andares={andaresNoAr} onVoltar={() => setFluxo('lista')} onDominio={(e) => { setEnderecoNoAr(e); setSelecaoPub({ dominio: true }); setFluxo('publicando') }} onLojas={(e) => { if (!libera(licencaNoApp.plano, 'lojas')) { setAvisoPlano('lojas'); return } setEnderecoNoAr(e); setSelecaoPub({ lojas: true }); setFluxo('publicando') }} onAjuda={(c) => abrirAjuda({ origem: 'erro', obra: obraAtual.nome, pasta: obraAtual.pasta, onde: c.onde, erro: c.erro ? { titulo: 'Colocar no ar', detalhe: c.erro } : undefined })} onLigarContas={ponteLigar ? () => setReligandoConta(true) : undefined} onGuiaSupabasePlano={() => setGuiaAjuda(guiaSupabasePlano())} onLigarConta={abrirContaNova ? (c) => abrirContaNova(c, 'noar') : undefined} onPronto={() => { setAbrirNoAr(null); setFluxo('lista'); setAtivo('usar') }} />
  else if (ativo === 'obra' && obraAtual && fluxo === 'guia' && guiaAberto) conteudo = <GuiaSite guia={guiaAberto.guia} navegador={modoFixture() ? undefined : ponte.navegador} abrirFora={(d) => pontePublicar.abrirSite(d)} conferirFim={guiaAberto.conferirFim} onFim={() => { const c = guiaAberto.conta; if (c) void ponteLojas.marcarConta(obraAtual.pasta, c, true).catch(() => {}).finally(() => setFluxo('publicar')); else setFluxo('publicar') }} onVoltar={() => setFluxo('publicar')} onAjuda={(p) => { const pasta = obraAtual.pasta; void ponteAjuda.tirarPrint(pasta).catch(() => null).then((img) => abrirAjuda({ ...contextoDoPasso(p), obra: obraAtual.nome, pasta, ...(img ? { print: img } : {}) })) }} />
  else if (ativo === 'obra' && obraAtual && fluxo === 'publicando') conteudo = <Publicando obra={obraAtual} selecao={selecaoPub} publicar={pontePublicar} jaNoAr={enderecoNoAr} onVoltar={() => setFluxo('publicar')} onConcluir={(noAr) => { setEnderecoNoAr(noAr); setResumoEntrega(null); void pontePainel.ler(obraAtual.pasta).then((e) => setResumoEntrega({ etapas: e.etapas.length, tarefas: e.feitas }), () => {}); setFluxo('entrega') }} onPedirAjuda={pedirAjudaPasso} onErro={(p, e) => abrirAjuda({ ...contextoDoPasso(p), origem: 'erro', onde: 'a publicação', erro: e })} />
  else if (ativo === 'obra' && obraAtual && fluxo === 'entrega') conteudo = <Entrega obra={obraAtual} endereco={enderecoNoAr} resumo={resumoEntrega} onMudar={() => { setPedirJa(true); setAtivo('posobra') }} />
  else if (ativo === 'obra' && obraAtual && religandoConta && ponteLigar) conteudo = <Contas contas={ponteContas} ligar={ponteLigar} resend={ponteResend} {...(religandoConta === 'github' ? { apenas: ['github'], direto: true } : {})} daObra={obraAtual.pasta} jaExistem rotuloFim="Tudo ligado · Voltar à obra →" navegador={modoFixture() ? undefined : ponte.navegador} onVoltar={() => voltarDasContas(obraAtual.pasta)} onContinuar={() => voltarDasContas(obraAtual.pasta)} onPedirAjuda={pedirAjudaPasso} />
  else if (ativo === 'obra' && obraAtual) conteudo = <>{<Painel arquivos={ponteArquivos} filaObras={pontesModo.construcao} plano={planoNoMenu?.valor.toLocaleLowerCase('pt-BR').startsWith('max') ? 'max' : 'pro'} obra={obraAtual} abas={<AbasDaObra so="abas" nome={obraAtual.nome} atual="obra" comUsar={obraPublicada?.pasta === obraAtual.pasta} pronta={obraPronta} onIr={(p) => setAtivo(p)} onCanteiro={() => setAtivo('canteiro')} />} onCanteiro={() => setAtivo('canteiro')} painel={pontePainel} modos={pontesModo.modos} cota={ponteCota} ocorrencias={ponteOcorrencias} onPedirAjuda={(c) => abrirAjuda(c?.origem === 'tela' ? { origem: 'menu', onde: c.onde ?? (c.tela ? `a tela "${c.tela}"` : 'a obra'), ...(c.pedido ? { pedido: c.pedido } : {}), ...(c.naoAparece ? { naoAparece: c.naoAparece } : {}) } : c ? { origem: 'erro', onde: 'a obra', pedido: c.pedido, ...(c.erro ? { erro: { titulo: 'A obra parou', detalhe: c.erro } } : {}) } : { origem: 'menu' })} onVerMax={() => { void ponteClaude.abrirSite('planos') }} onPublicar={() => { setGuiaAberto(null); setAbrirNoAr(null); setFluxo('publicar') }} travas={ponteTravas} navegador={modoFixture() ? undefined : ponte.navegador} onPedirMudanca={() => setAtivo('posobra')} sistema={obraPublicada?.pasta === obraAtual.pasta ? { nome: obraAtual.nome, abrir: () => setAtivo('usar') } : undefined} mudancas={mudancasDaObra} listaMudancas={listaDaObra} melhoria={ponteMelhoria} onAplicarMelhoria={(texto) => { setMelhoriaInicial(texto); setPropostaJa(false); setAtivo('posobra') }} nuvem={ponteNuvem} onLigarNuvem={() => { setNuvemDepois(true); setTela(TELA_NUVEM) }} onVerDesempenho={() => setAtivo('desempenho')} revisao={ponteRevisao} onLigarContas={ponteLigar ? () => setReligandoConta(true) : undefined} onVerCronograma={() => setAtivo('cronograma')}  onPublicarAgora={obraPublicada?.pasta === obraAtual.pasta && pontePosObra.publicarAgora ? () => setPublicarAgoraAberto(true) : undefined} contaVoltou={contaVoltou?.pasta === obraAtual.pasta ? contaVoltou : null} onFecharContaVoltou={() => setContaVoltou(null)} />}{publicarAgoraAberto && <PublicarAgora obra={obraAtual} posobra={pontePosObra} endereco={obraPublicada?.endereco} novidade={ponteNoAr.novidade ? () => ponteNoAr.novidade!(obraAtual.pasta) : undefined} onFechar={fecharPublicarAgora} onVerTeste={() => { void pontePainel.abrirTeste(obraAtual.pasta).catch(() => {}) }} onPublicando={() => { setPublicarAgoraAberto(false); setGuiaAberto(null); setAbrirNoAr(null); setFluxo('publicar') }} />}</>
  else if (ativo === 'obras' && fluxo === 'contas' && aproveitar && obraAtual && aproveitar.pasta === obraAtual.pasta && ponteTeste) conteudo = <AproveitarTeste funcionando={aproveitar.funcionando} faltam={aproveitar.faltam} completar={() => ponteTeste.completar(aproveitar.pasta)} onContas={fecharAproveitar} onTelas={() => { fecharAproveitar(); setFluxo('telas') }} />
  else if (ativo === 'obras' && (fluxo === 'contas' || fluxo === 'aprovar') && naTelaDoTeste && obraAtual && ponteTeste) conteudo = <TesteGratis pasta={obraAtual.pasta} ponte={ponteTeste} telasDoMapa={telasDoTeste} diasRestantes={licencaNoApp.diasRestantes} onVoltar={() => setFluxo('telas')} onComprar={abrirCompra} />
  else if (ativo === 'obras' && fluxo === 'aprovar' && obraAtual) conteudo = <Aprovar obra={obraAtual} construcao={pontesModo.construcao} claude={ponteClaude} modos={pontesModo.modos} nuvem={ponteNuvem} onLigarNuvem={() => { setNuvemDepois(true); setTela(TELA_NUVEM) }} onVoltar={() => setFluxo('contas')} onDesenhar={(pedido) => { setPedidoDoPlano(pedido); setFluxo('telas') }} onComecou={() => { setFluxo('lista'); setAtivo('obra') }} tampa={modoFixture() ? undefined : ponte.tampa} onTestarIdeia={ponteTestar ? () => { setFluxo('lista'); setAtivo('testar') } : undefined} />
  else if (ativo === 'obras' && fluxo === 'planilha' && pontePlanilha) conteudo = <ComecarPlanilha politica={pontePolitica} planilha={pontePlanilha} arquivos={ponteArquivos} criarObra={(nome) => ponteObras.criarSubpasta(nome)} onVoltar={() => setFluxo('lista')} onConcluir={({ pasta, nome, relato }) => {
    // A obra nasceu da planilha: segue o caminho (visual, nome, protótipo) com o relato que veio dela.
    setObraAtual({ nome, pasta })
    setRelatoDaObra(relato)
    setEstiloEscolhido(null)
    void pontePrototipo.mapear?.(pasta, nome, relato).catch(() => {})
    setFluxo('estilo')
  }} />
  else if (ativo === 'obras' && (fluxo === 'tenho' || fluxo === 'como')) conteudo = <ListaObras key={fluxo} parteInicial={fluxo} onVoltarIdeia={() => setFluxo('ideia')} obras={ponteObras} painel={pontePainel} nome={dono || undefined} onComecar={(modo) => { setModoIdeia(modo); setFluxo('ideia') }} onTrazer={() => setFluxo('trazer')} onTrazerSistema={() => setFluxo('sistema')} onPlanilha={pontePlanilha ? () => setFluxo('planilha') : undefined} onVerCanteiro={() => setAtivo('canteiro')} />
  else if (ativo === 'obras' && fluxo === 'ideia') conteudo = <Ideia key={relatoDaObra === null ? 'nova' : 'volta'} {...(relatoDaObra === null ? { nome: dono.split(' ')[0] || undefined, onTrazer: () => setFluxo('tenho'), onComoFunciona: () => setFluxo('como') } : {})} ideia={ponteIdeia} politica={pontePolitica} relatoInicial={relatoDaObra ?? undefined} iniciar={relatoDaObra === null && modoIdeia !== 'roteiro' ? modoIdeia : undefined} onVoltar={() => setFluxo('lista')} onConcluir={async ({ relato, titulo }) => {
    // Já criada nesta sessão (voltou do estilo): segue, sem criar outra pasta. Nova: cria a pasta e começa o mapa em segundo plano.
    if (relatoDaObra !== null && obraAtual) { setRelatoDaObra(relato); setFluxo('estilo'); return }
    const nome = titulo.trim() || 'Nova obra'
    const criada = await ponteObras.criarSubpasta(nome)
    setObraAtual({ nome, pasta: criada.pasta })
    setRelatoDaObra(relato)
    setEstiloEscolhido(null)
    void pontePrototipo.mapear?.(criada.pasta, nome, relato).catch(() => {})
    setFluxo('estilo')
  }} />
  else if (ativo === 'obras' && fluxo === 'contas' && ligandoContas && ponteLigar) conteudo = <LigarContas ponte={ponteLigar} navegador={modoFixture() ? undefined : ponte.navegador} onVoltar={() => setLigandoContas(false)} onContinuar={() => { setLigandoContas(false); setFluxo('aprovar') }} resend={ponteResend} />
  else if (ativo === 'obras' && fluxo === 'contas' && ponteLigar && !outrasContas && situacaoContas === undefined) conteudo = <ConferindoContas />
  else if (ativo === 'obras' && fluxo === 'contas' && ponteLigar && !outrasContas && situacaoContas && todasLigadas(situacaoContas)) conteudo = <ContasProntas situacao={situacaoContas} onContinuar={() => setFluxo('aprovar')} onOutras={() => setOutrasContas(true)} />
  // Criar e ligar juntos (Luiz, 29/11/2026): a tela das contas já liga cada uma; ao terminar, segue direto.
  else if (ativo === 'obras' && fluxo === 'contas') conteudo = <Contas porQue={outrasContas ? null : motivoDasContas(situacaoContas)} contas={ponteContas} ligar={ponteLigar ?? undefined} resend={ponteResend} navegador={modoFixture() ? undefined : ponte.navegador} onContinuar={() => setFluxo('aprovar')} onPedirAjuda={pedirAjudaPasso} />
  else if (ativo === 'retomar' && paradaF12 && religandoConta && ponteLigar) conteudo = contasDoRetomar
  else if (ativo === 'retomar') conteudo = paradaF12
    ? <Retomar obra={paradaF12} outras={outrasF12} nome={dono || undefined} retomar={ponteRetomar} onContinuou={(o) => { setObraAtual({ nome: o.nome, pasta: o.pasta }); setFluxo('lista'); setAtivo('obra') }} onDeixarNaNuvem={(o) => { setObraAtual({ nome: o.nome, pasta: o.pasta }); setFluxo('lista'); setAtivo('obra') }} onAgoraNao={() => { agoraNaoRetomar(); setAtivo('obras') }} {...avisoDoRetomar} />
    : <SemObra rotulo="COMO RETOMAR" titulo="Nenhuma obra parada agora." texto="Se o computador desligar ou a cota do Claude acabar, a obra para no ponto em que estava. Quando você abrir o Atlas pelo ícone, ele mostra a obra aqui, com um botão só: Continuar obra." onIrObras={() => setAtivo('obras')} />
  // Luiz, 18/12/2026 16h40: dentro da obra, o protótipo tem uma linha só no topo, como o painel (abas e Testar a ideia nela).
  else if (ativo === 'prototipo' && obraAtual) conteudo = <Prototipo obra={obraAtual} estilo={estiloEscolhido} prototipo={pontePrototipo} arquivos={ponteArquivos} onVoltar={() => setAtivo('obras')} onConcluir={() => { setAtivo('obras'); setFluxo('batismo') }}
    onCanteiro={() => setAtivo('canteiro')} onTestarIdeia={() => { setTestarNovo(true); setAtivo('testar') }}
    abas={<AbasDaObra so="abas" nome={obraAtual.nome} atual="prototipo" comUsar={obraPublicada?.pasta === obraAtual.pasta} pronta={obraPronta} onIr={(p) => setAtivo(p)} onCanteiro={() => setAtivo('canteiro')} />} />
  else if (ativo === 'prototipo' || ativo === 'obra') conteudo = <SemObra rotulo={ativo === 'prototipo' ? 'PROTÓTIPO' : 'OBRA'} titulo="Escolha uma obra primeiro." texto="Escolha uma obra em Minhas obras (ou comece a primeira). Depois é aqui que você vê as telas dela e acompanha a construção." onIrObras={() => setAtivo('obras')} />
  else if (ativo === 'lancamentos' && lancObra && guiaAberto?.volta === 'lancamento') conteudo = <GuiaSite guia={guiaAberto.guia} navegador={modoFixture() ? undefined : ponte.navegador} abrirFora={(d) => pontePublicar.abrirSite(d)} onFim={() => { const p = lancObra; setGuiaAberto(null); void ponteLancamento.contaPronta(p).catch(() => {}) }} onVoltar={() => setGuiaAberto(null)} onAjuda={(p) => { void ponteAjuda.tirarPrint(lancObra).catch(() => null).then((img) => abrirAjuda({ ...contextoDoPasso(p), pasta: lancObra, ...(img ? { print: img } : {}) })) }} />
  else if (ativo === 'lancamentos' && lancObra) conteudo = <Lancamento key={lancObra} obra={{ pasta: lancObra, nome: obraAtual?.pasta === lancObra ? obraAtual.nome : lancObra.charAt(0).toLocaleUpperCase('pt-BR') + lancObra.slice(1) }} lancamento={ponteLancamento} vendas={ponteVendas.indisponivel ? undefined : ponteVendas} onGuia={(g) => setGuiaAberto({ guia: g, volta: 'lancamento' })} onVoltar={() => setLancObra(null)} />
  else if (ativo === 'usar' && obraAtual && religandoConta && ponteLigar) conteudo = <Contas contas={ponteContas} ligar={ponteLigar} resend={ponteResend} jaExistem rotuloFim="Tudo ligado · Voltar a Usar o sistema →" navegador={modoFixture() ? undefined : ponte.navegador} onVoltar={() => voltarDasContas(obraAtual.pasta)} onContinuar={() => voltarDasContas(obraAtual.pasta)} onPedirAjuda={pedirAjudaPasso} />
  else if (ativo === 'usar' && obraAtual) conteudo = <UsarOSistema key={obraAtual.pasta} onColocarNoAr={() => { setGuiaAberto(null); setAbrirNoAr(null); setFluxo('publicar'); setAtivo('obra') }} obra={obraAtual} noAr={ponteNoAr} lerPct={lerPctDaObra} avisos={ponteAvisos} capacidades={lerCapacidades} onPedir={(texto) => { setMelhoriaInicial(texto); setPropostaJa(false); setAtivo('posobra') }}
    onDominio={ponteDominio.indisponivel ? undefined : () => { setGuiaAberto(null); setAbrirNoAr('dominio'); setFluxo('publicar'); setAtivo('obra') }}
    onEmails={ponteLigar && ponteResend ? exige('emails', () => setReligandoConta(true)) : undefined}
    onLojas={ponteLojas.indisponivel ? undefined : exige('lojas', () => { setGuiaAberto(null); setAbrirNoAr('lojas'); setFluxo('publicar'); setAtivo('obra') })}
    onVender={ponteLancamento.indisponivel ? undefined : exigeVenda(obraAtual.pasta, () => { setLancObra(obraAtual.pasta); setGuiaAberto(null); setAtivo('lancamentos') })} />
  else if (ativo === 'testar' && obraAtual && ponteTestar) conteudo = <TestarIdeia key={`${obraAtual.pasta}${testarNovo ? ':novo' : ''}`} inicio={testarNovo ? 'novo' : undefined} pasta={obraAtual.pasta} nome={obraAtual.nome} ponte={ponteTestar}
    lerVersao={() => pontePrototipo.estado(obraAtual.pasta).then((e) => (e.versoes.length ? `v${e.atual}` : null))}
    revisarPrototipo={(pedido) => {
      // Luiz, 18/12/2026 19h38: a revisão do teste entra na mesma fila de pedidos (a aba Protótipo mostra o Atlas trabalhando nela).
      const pasta = obraAtual.pasta
      if (pontePrototipo.pedir && pontePrototipo.filaPedidos) return pedirEEsperar({ pedir: (t, x, c) => pontePrototipo.pedir!(pasta, t, x, c), ler: () => pontePrototipo.filaPedidos!(pasta) }, null, 'Ideias do teste com agentes de IA', pedido).then(() => pontePrototipo.estado(pasta)).then((e) => e.atual)
      return pontePrototipo.ajustar(pasta, pedido).then((r) => r.estado.atual)
    }}
    onVerPrototipo={() => setAtivo('prototipo')} onConstruir={() => setAtivo('obra')} />
  else if (ativo === 'testar' && obraAtual) conteudo = <p className="ti-nota">Esta versão do Atlas ainda não tem o teste com agentes de IA. Atualize o Atlas para usar.</p>
  else if (ativo === 'prontos') conteudo = <AppsProntos apps={ponteAppsProntos} abrirPagamento={abrirPagamento} onMontar={montarAppPronto} prateleira={ponte.appsProntos?.enviar ? { obras: () => ponteObras.listar(), enviar: (p, seg) => ponte.appsProntos!.enviar!(p, seg) } : undefined} />
  else if (ativo === 'lancamentos') conteudo = <Lancamentos lancamento={ponteLancamento} vendas={ponteVendas.indisponivel ? undefined : ponteVendas} onAbrir={setLancObra} />
  else if (ativo === 'canteiro' || ativo === 'concluidas') conteudo = <Canteiro modo={ativo} obras={ponteObras} painel={pontePainel} retomar={ponteRetomar} construcao={pontesModo.construcao} plano={planoNoMenu?.valor.toLocaleLowerCase('pt-BR').startsWith('max') ? 'max' : 'pro'} onAbrir={continuarObra} onNova={() => { setAtivo('obras'); setFluxo('lista') }} />
  // "Já tenho um sistema" (Luiz, 29/11/2026, protótipo aprovado): traz, olha, liga só as contas que o sistema usa e abre o Pedir mudança.
  else if (ativo === 'obras' && fluxo === 'sistema') conteudo = <TrazerSistema sistema={ponteSistema} raiz={ponteObras.raiz()} onVoltar={() => setFluxo('tenho')}
    contas={(apenas, seguir) => <Contas contas={ponteContas} ligar={ponteLigar ?? undefined} resend={ponteResend} apenas={apenas} jaExistem navegador={modoFixture() ? undefined : ponte.navegador} onContinuar={seguir} onPedirAjuda={pedirAjudaPasso} />}
    onVerCanteiro={() => { setFluxo('lista'); setAtivo('concluidas') }}
    onMelhorar={(o, texto) => { setObraAtual({ nome: o.nome, pasta: o.pasta }); setMelhoriaInicial(texto); setPropostaJa(false); setFluxo('lista'); setAtivo('posobra') }} />
  else if (ativo === 'obras') conteudo = <ListaObras obras={ponteObras} painel={pontePainel} nome={dono || undefined} onComecar={(modo) => { setModoIdeia(modo); setRelatoDaObra(null); setAlcancada('ideia'); setObraAtual(null); setFluxo('ideia') }} onTrazer={() => setFluxo('trazer')} onTrazerSistema={() => setFluxo('sistema')} onPlanilha={pontePlanilha ? () => setFluxo('planilha') : undefined} onVerCanteiro={() => setAtivo('canteiro')} />
  // Dentro da obra (Milestone 37): nome no topo, volta ao Canteiro e as partes (Construção, Protótipo, Pedir mudança).
  // M50: na Construção as abas moram na linha do título do Painel (PalcoObra); nas outras partes, a linha própria continua.
  if (obraAtual && (ativo === 'cronograma' || ativo === 'desempenho' || ativo === 'posobra' || ativo === 'testar' || ativo === 'usar')) {
    // Opção A (07/12/2026): Testar a ideia deixou de ser aba e mora no Protótipo; quem está nele volta pelo mesmo lugar.
    const sub = ativo === 'testar' ? <button type="button" className="at-abobra__sub" onClick={() => setAtivo('prototipo')}>← Voltar às telas do protótipo</button>
        : ativo === 'cronograma' || ativo === 'desempenho' ? <button type="button" className="at-abobra__sub" onClick={() => setAtivo('obra')}>← Voltar à obra</button> : null
    conteudo = <><AbasDaObra nome={obraAtual.nome} atual={ativo} comUsar={obraPublicada?.pasta === obraAtual.pasta} pronta={obraPronta} onIr={(p) => setAtivo(p)} onCanteiro={() => setAtivo('canteiro')} />{sub}{conteudo}</>
  }
  // Caminho novo: faixa das 6 etapas no topo; fora das telas, o aviso do protótipo em segundo plano leva até elas.
  const CAMINHO: readonly string[] = ['ideia', 'estilo', 'batismo', 'telas', 'contas', 'aprovar']
  if (ativo === 'obras' && CAMINHO.includes(fluxo)) {
    conteudo = <><EtapasObra atual={fluxo as EtapaDoCaminho} alcancada={obraAtual ? alcancada : undefined} onIr={obraAtual ? (e) => { void irParaEtapa(e) } : undefined} progresso={fluxo !== 'telas' ? progressoDaObra : undefined} onVerTelas={() => setFluxo('telas')} />{conteudo}</>
  }
  // "Ajuda do Atlas" no menu abre o painel por cima da tela atual (não troca de tela).
  return com(<Obras ativo={ativo} onFalar={() => abrirAjuda({ origem: 'menu', ouvir: true })} onNavegar={(t) => { if (t === 'ajuda') { abrirAjuda({ origem: 'menu' }); return } setAtivo(t); if (t === 'obras') setFluxo('lista'); if (t === 'lancamentos') { setLancObra(null); setGuiaAberto(null) } }}>{conteudo}</Obras>)
}

/** M47: primeiro uso no Mac. Começa quando a ativação passa para "instalando" e acompanha cada passo até ficar pronto. */
function usePrepararMac(ponte: PonteDesktop) {
  const [estado, setEstado] = useState<EstadoPreparo | null>(null)
  const ativo = useRef(false)
  const iniciar = useCallback(() => {
    const pm = ponte.prepararMac
    if (!pm || ativo.current) return
    ativo.current = true
    const olhar = window.setInterval(() => { void pm.estado().then((e) => { if (e) setEstado(e) }).catch(() => {}) }, 1500)
    void pm.iniciar().then((e) => { if (e) setEstado(e) }).catch(() => {}).finally(() => { window.clearInterval(olhar); ativo.current = false })
  }, [ponte])
  return { estado, iniciar }
}
