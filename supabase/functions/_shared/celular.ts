// M33 — Atlas no celular: o celular é o controle remoto do notebook do cliente.
// O celular (login do Portal) deixa PEDIDOS numa fila; o notebook (credencial da ativação) bate de tempos em tempos, leva os
// pedidos, executa com o Claude DO CLIENTE e publica o resultado (fase, progresso, telas, nomes). Aqui nunca roda Claude, nunca
// passa código nem segredo: só recados, as telas já protegidas (mesmo armazém do link do celular) e fotos de referência que
// ficam só até o notebook baixar.
import { clienteLogado, type DepsPortal } from './portal.ts'
import { limparTexto } from './status-obras.ts'
import { type ArmazemPrototipos, guardarTelasDoProjeto, VALIDADE_PROTOTIPO_DA_OBRA_MS } from './prototipo-link.ts'
import { ErroRegra, type Deps } from './tipos.ts'
import { motivoDaLicenca, verificar } from './verificar.ts'

export const TIPOS_PEDIDO = ['obra_nova', 'ajuste', 'aprovar_telas', 'nome', 'construir', 'pausar', 'continuar', 'foto_ajuda', 'testar', 'entrevistar', 'aprovar_etapa', 'decidir', 'ajuda', 'ligar_conta', 'chave_conta', 'ocorrencia', 'trava', 'publicar', 'mudanca', 'teste_pausa', 'repetir', 'modo', 'atualizar', 'app_pronto', 'revisao_geral', 'decisoes', 'jeito', 'tampa', 'olhar'] as const
export type TipoPedido = (typeof TIPOS_PEDIDO)[number]
export const FASES = ['na_fila', 'perguntas', 'visual_no_computador', 'desenhando', 'telas_prontas', 'ajustando', 'pensando_nomes', 'nomes_prontos', 'pronto_para_construir', 'construindo', 'erro', 'jeitos'] as const
export type FaseProjeto = (typeof FASES)[number]
// 'nuvem' (Luiz, 19/12/2026): pedido que o computador deixou para a nuvem do GitHub fazer (o notebook nunca leva).
export type EstadoPedido = 'pendente' | 'entregue' | 'feito' | 'erro' | 'nuvem'

export interface Pedido {
  id: string
  licenca_id: string
  tipo: TipoPedido
  obra_id: string
  dados: Record<string, unknown>
  estado: EstadoPedido
  mensagem: string
  criado_em: Date
  entregue_em: Date | null
}
export interface PerguntaCelular { assunto?: string; pergunta: string; porque: string; opcoes?: Array<{ titulo: string; detalhe?: string }>; recomendada?: number; varias?: boolean }
export interface JeitosCelular { frases: string[]; tema: string; cores?: 'quentes' | 'frias' }
export interface ProjetoCelular {
  obra_id: string
  nome: string
  fase: FaseProjeto
  progresso: { feitas: number; total: number; atual: string; telas: Array<{ nome: string; pronta: boolean }> }
  nomes: Array<{ nome: string; porque: string }>
  /** Luiz (14/12/2026): na fase 'perguntas', o que faltou decidir (as mesmas perguntas da tela do computador). */
  perguntas?: PerguntaCelular[]
  /** M154 (Luiz, 19/12/2026): na fase 'jeitos', as frases das telas na ideia do cliente, o tema das imagens e as cores. */
  jeitos?: JeitosCelular
  mensagem: string
  telas_token: string | null
  atualizado_em: Date
}
/** Testar a ideia (28/11/2026): o resumo que o notebook publica de uma obra (testes, relatórios, a Praça, entrevistas). */
export interface TesteCelular { obra_id: string; dados: Record<string, unknown>; atualizado_em: Date }
/** O momento da obra (28/11/2026): o mesmo que o painel do notebook mostra (motivo, opções, botões, conversa da Ajuda). */
export interface MomentoCelular { obra_id: string; dados: Record<string, unknown>; atualizado_em: Date }
export interface Referencia { licenca_id: string; imagem: string; criada_em: Date }

/** Porta do armazenamento do canal (tabelas celular_* e pasta privada "referencias"). Sempre filtrada pela licença. */
export interface CanalCelular {
  sinal(licencaId: string, agora: Date, ocupado: string | null): Promise<void>
  /** Sinal de vida de qualquer recado do computador: só adianta a hora (não mexe no "ocupado", não grava mais de uma vez a cada 20 s). */
  contato?(licencaId: string, agora: Date): Promise<void>
  ultimoSinal(licencaId: string): Promise<{ visto_em: Date; ocupado: string | null } | null>
  criarPedido(p: Pedido): Promise<void>
  contarAbertos(licencaId: string): Promise<number>
  /** Atômico: devolve os pendentes (e os entregues sem resposta há mais de `reentregaMs`) e marca como entregues. */
  levarPedidos(licencaId: string, agora: Date, reentregaMs: number, limite: number): Promise<Pedido[]>
  responder(licencaId: string, id: string, estado: 'feito' | 'erro', mensagem: string): Promise<boolean>
  /** Luiz, 11/12/2026: a nuvem pega um pedido só se ainda ninguém pegou (pendente → feito, numa vez só). */
  tomarPedido?(licencaId: string, id: string, mensagem: string, de?: 'pendente' | 'nuvem'): Promise<boolean>
  pedidosRecentes(licencaId: string, limite: number): Promise<Pedido[]>
  salvarProjeto(licencaId: string, p: ProjetoCelular): Promise<void>
  salvarTeste(licencaId: string, t: TesteCelular): Promise<void>
  testes(licencaId: string): Promise<TesteCelular[]>
  salvarMomento(licencaId: string, m: MomentoCelular): Promise<void>
  momentos(licencaId: string): Promise<MomentoCelular[]>
  projetos(licencaId: string): Promise<ProjetoCelular[]>
  guardarReferencia(id: string, r: Referencia): Promise<void>
  contarReferencias(licencaId: string): Promise<number>
  /** Lê e apaga numa vez só (a foto só existe até o notebook baixar). null = não existe ou é de outra licença. */
  tirarReferencia(licencaId: string, id: string): Promise<Referencia | null>
  referenciaExiste(licencaId: string, id: string): Promise<boolean>
  /** Luiz, 11/12/2026: a atividade ao vivo da obra (as últimas ações). Devolve até quando alguém está olhando no celular. */
  salvarAtividade?(licencaId: string, a: AtividadeCelular): Promise<Date | null>
  assistir?(licencaId: string, obraId: string, ate: Date): Promise<void>
  /** Luiz, 16/12/2026: o protótipo da obra para o dono abrir no celular a qualquer hora (um por obra; o novo troca o antigo). */
  salvarPrototipo?(licencaId: string, p: PrototipoDaObra): Promise<void>
  /** Luiz, 17/12/2026: tira do celular os projetos (e protótipos) de obras fora de `vivas` mexidos antes de `antesDe`. Devolve quantos. */
  podarProjetos?(licencaId: string, vivas: string[], antesDe: Date): Promise<number>
  prototipos?(licencaId: string): Promise<PrototipoDaObra[]>
  atividades?(licencaId: string): Promise<AtividadeCelular[]>
}
export interface PrototipoDaObra { obra_id: string; token: string; atualizado_em: Date }
export interface LinhaAtividade { t: string; ic: string; txt: string; arq?: string }
export interface AtividadeCelular { obra_id: string; linhas: LinhaAtividade[]; em: Date }
export const ICONES_ATIVIDADE = ['escrever', 'ler', 'procurar', 'testar', 'guardar', 'enviar', 'equipe', 'organizar', 'publicar', 'trabalhar'] as const
const MAX_LINHAS_ATIVIDADE = 8
/** Quanto tempo vale o "estou olhando" do celular (ele confirma a cada 4 s enquanto a tela da obra está aberta). */
export const ASSISTINDO_MS = 25_000

export const LIGADO_MS = 90_000
export const REENTREGA_MS = 10 * 60_000
export const MAX_ABERTOS = 20
export const MAX_REFERENCIAS = 6
export const MAX_IMAGEM_BYTES = 2 * 1024 * 1024
// Arquivo que a obra pediu numa parada (planilha, PDF), mandado pelo celular (04/12/2026). Sobe TRANCADO com o cadeado do
// notebook (o mesmo das chaves): o servidor guarda o embrulho sem conseguir abrir e apaga quando o notebook baixa.
// DECISÃO MINHA (para o Luiz conferir): até 5 MB e 3 arquivos por parada; maior que isso segue só pelo computador.
export const MAX_ARQUIVO_BYTES = 5 * 1024 * 1024
export const MAX_ARQUIVOS_PARADA = 3
const MARCA_ARQUIVO = 'atlas-cifra:'
export const MAX_TESTE_BYTES = 60_000
export const QUANTIDADES_TESTE = [100, 250, 500, 1000]
const AGENTE_RE = /^a\d{4}$/
const OBRA_RE = /^[\w.-]{1,64}$/
const ID_RE = /^[0-9a-f]{32}$/
const HEX_RE = /^#[0-9A-Fa-f]{6}$/
const MODOS_VISUAL = ['prints', 'marca', 'sugere', 'computador'] // 'computador': o visual se escolhe entre os 10 jeitos (18/12/2026)

const invalido = (msg = 'Pedido inválido.') => new ErroRegra('pedido_invalido', msg, 400)
const indisponivel = () => new ErroRegra('celular_indisponivel', 'O Atlas no celular ainda não está disponível. Tente mais tarde.', 503)
const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('')

/** Texto livre do PRÓPRIO dono para o Claude dele: tira só controle/bidi e corta. (E-mail ou link dentro do relato são do dono.) */
function textoLivre(v: unknown, min: number, max: number): string {
  if (typeof v !== 'string') throw invalido()
  const limpo = [...v].filter((c) => {
    const n = c.codePointAt(0) ?? 0
    return !(n < 32 && c !== '\n' && c !== '\t') && n !== 127 && !(n >= 0x80 && n <= 0x9f) && !(n >= 0x200b && n <= 0x200f) && !(n >= 0x202a && n <= 0x202e) && !(n >= 0x2066 && n <= 0x2069) && n !== 0xfeff
  }).join('').trim()
  if ([...limpo].length < min || [...limpo].length > max) throw invalido()
  return limpo
}

export async function licencaDoCelular(d: DepsPortal, jwt: string) {
  const { licenca } = await clienteLogado(d, jwt)
  if (motivoDaLicenca(licenca as never, d.agora()) !== 'ok') throw new ErroRegra('licenca_inativa', 'Seu acesso ao Atlas não está ativo. Fique com o Atlas para continuar.', 403)
  return licenca
}

export async function licencaDoComputador(d: Deps, a: { email: unknown; computador_hash: unknown; token_dispositivo: string }) {
  const v = await verificar(d, { email: typeof a.email === 'string' ? a.email : '', computador_hash: typeof a.computador_hash === 'string' ? a.computador_hash : '', token_dispositivo: a.token_dispositivo })
  if (!v.pode_construir || !v.licenca_id) throw new ErroRegra('nao_autorizado', 'A licença não foi reconhecida neste computador (ela vale para um computador ativo por vez). Confira no portal do Atlas qual computador está ativo.', 403)
  return v.licenca_id
}

/** Luiz, 29/12/2026 08h11: "Notebook está ligado e olha a mensagem no celular". O aviso de ligado atrasava e o andamento chegava;
 *  agora todo recado do computador conta como sinal de vida. Falhar aqui nunca derruba o recado. */
export const CONTATO_MS = 20_000
async function licencaViva(d: Deps, canal: CanalCelular, a: Auth) {
  const lic = await licencaDoComputador(d, a)
  await canal.contato?.(lic, d.agora()).catch(() => {})
  return lic
}

/** Chave cifrada no celular (RSA-OAEP + AES-GCM, chave pública do notebook): só base64, tamanhos fixos. O servidor não abre. */
const B64_RE = /^[A-Za-z0-9+/]+={0,2}$/
function cifra(v: unknown): { k: string; iv: string; c: string } {
  const o = (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>
  const ok = (x: unknown, min: number, max: number) => typeof x === 'string' && x.length >= min && x.length <= max && B64_RE.test(x)
  if (!ok(o.k, 300, 700) || !ok(o.iv, 16, 16) || !ok(o.c, 24, 6000)) throw invalido()
  return { k: o.k as string, iv: o.iv as string, c: o.c as string }
}
/** O embrulho de um arquivo: mesmo formato da chave trancada, com o miolo do tamanho de um arquivo (até 5 MB). */
function cifraDeArquivo(v: unknown): { k: string; iv: string; c: string } {
  const o = (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>
  const ok = (x: unknown, min: number, max: number) => typeof x === 'string' && x.length >= min && x.length <= max && B64_RE.test(x)
  // +16 bytes do selo do AES-GCM; em base64 cada 3 bytes viram 4 letras.
  if (!ok(o.k, 300, 700) || !ok(o.iv, 16, 16) || !ok(o.c, 24, Math.ceil((MAX_ARQUIVO_BYTES + 16) / 3) * 4)) throw invalido('Esse arquivo não deu certo. Pelo celular vai até 5 MB.')
  return { k: o.k as string, iv: o.iv as string, c: o.c as string }
}

async function validarDados(canal: CanalCelular, licencaId: string, tipo: TipoPedido, dados: Record<string, unknown>): Promise<Record<string, unknown>> {
  switch (tipo) {
    case 'obra_nova': {
      const v = (dados.visual ?? {}) as Record<string, unknown>
      if (!MODOS_VISUAL.includes(v.modo as string)) throw invalido()
      const cores = v.cores ?? []
      if (!Array.isArray(cores) || cores.length > 3 || !cores.every((c) => typeof c === 'string' && HEX_RE.test(c))) throw invalido()
      const refs = v.referencias ?? []
      if (!Array.isArray(refs) || refs.length > MAX_REFERENCIAS || !refs.every((r) => typeof r === 'string' && ID_RE.test(r))) throw invalido()
      for (const r of refs) if (!(await canal.referenciaExiste(licencaId, r as string))) throw invalido()
      return {
        relato: textoLivre(dados.relato, 20, 20_000),
        visual: { modo: v.modo, observacao: v.observacao ? textoLivre(v.observacao, 0, 500) : '', cores, referencias: refs },
      }
    }
    case 'ajuste': return { texto: textoLivre(dados.texto, 1, 4000) }
    // M154: o jeito escolhido no celular (1 a 10), as três cores e, se quiser, um ajuste (até 600 letras).
    case 'jeito': {
      const k = dados.k
      const t = (dados.trio ?? null) as Record<string, unknown> | null
      if (typeof k !== 'number' || !Number.isInteger(k) || k < 1 || k > 10 || !t || typeof t !== 'object' || !['a', 'b', 'c'].every((q) => typeof t[q] === 'string' && HEX_RE.test(t[q] as string))) throw invalido()
      const trio = { a: t.a as string, b: t.b as string, c: t.c as string }
      return dados.ajuste === undefined ? { k, trio } : { k, trio, ajuste: textoLivre(dados.ajuste, 1, 600) }
    }
    // Luiz (14/12/2026): as respostas das perguntas que mudam a construção, já em linhas ("- pergunta resposta").
    case 'decisoes': {
      const l = dados.linhas
      if (!Array.isArray(l) || l.length < 1 || l.length > 7) throw invalido()
      return { linhas: l.map((x) => textoLivre(x, 3, 600)) }
    }
    case 'nome': {
      const nome = limparTexto(dados.nome, 60)
      if (!nome) throw invalido()
      return { nome }
    }
    case 'construir':
      if (dados.modo !== 'auto' && dados.modo !== 'passo') throw invalido()
      return { modo: dados.modo, tampa: dados.tampa === true }
    // M58: foto tirada no celular para a Ajuda do Atlas (a foto já subiu como referência; só o id vai no pedido).
    case 'foto_ajuda': {
      const r = dados.referencia
      if (typeof r !== 'string' || !ID_RE.test(r) || !(await canal.referenciaExiste(licencaId, r))) throw invalido()
      return { referencia: r }
    }
    // Testar a ideia (28/11/2026): quantos agentes e se usa os mesmos do último teste; entrevista a um agente de um teste.
    case 'testar': {
      if (!QUANTIDADES_TESTE.includes(dados.quantidade as number)) throw invalido()
      return { quantidade: dados.quantidade, mesmos: dados.mesmos === true }
    }
    case 'entrevistar': {
      const n = dados.teste
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 9999 || typeof dados.agente !== 'string' || !AGENTE_RE.test(dados.agente)) throw invalido()
      return { teste: n, agente: dados.agente, pergunta: textoLivre(dados.pergunta, 1, 400) }
    }
    // Destravar a obra pelo celular (Luiz, 28/11/2026: "100% das ações têm que poder avançar pelo aplicativo").
    case 'aprovar_etapa': return {}
    case 'decidir': return { opcao: textoLivre(dados.opcao, 1, 80) }
    // "Pode corrigir" (01/12/2026): só a ação; o que corrigir o notebook já sabe.
    // 02/01/2027: "Ver a proposta" (propor) era recusado aqui, e o toque no celular não fazia nada. Força total: abriu, voltou, não resolveu.
    case 'ajuda': return typeof dados.acao === 'string' && ['corrigir', 'propor', 'forca_abriu', 'forca_voltou', 'forca_nao'].includes(dados.acao) ? { acao: dados.acao } : { mensagem: textoLivre(dados.mensagem, 1, 1000) }
    // Tudo pelo celular (Luiz, 28/11/2026: "o telefone precisa ser uma forma do usuário fazer a obra andar").
    // Ligar GitHub/Vercel: o notebook começa o login e publica o código; a pessoa confirma no site, pelo celular.
    case 'ligar_conta':
      if (dados.conta !== 'github' && dados.conta !== 'hosp') throw invalido()
      return { conta: dados.conta }
    // Chave (Supabase ou a de uma ocorrência): CIFRADA no celular com a chave pública do notebook. O servidor nunca vê a chave.
    // 11/12/2026: Fly, pagamento e Vercel também vão cifrados; o Supabase sem chave manda "entrar" e depois o código curto;
    // "noar" é a licença do dono (Liberar / Agora não) para a nuvem colocar no ar (as chaves vão do computador ao GitHub dele).
    case 'chave_conta':
      if (dados.conta === 'noar') { if (typeof dados.sim !== 'boolean') throw invalido(); return { conta: 'noar', sim: dados.sim } }
      if (dados.conta === 'supabase' && dados.etapa === 'entrar') return { conta: 'supabase', etapa: 'entrar' }
      if (dados.conta === 'supabase' && dados.etapa === 'codigo') {
        const codigo = typeof dados.codigo === 'string' ? dados.codigo.trim() : ''
        if (!/^[A-Za-z0-9-]{4,80}$/.test(codigo)) throw invalido()
        return { conta: 'supabase', etapa: 'codigo', codigo }
      }
      if (!['supabase', 'fly', 'pagamento', 'vercel', 'github'].includes(dados.conta as string)) throw invalido()
      return { conta: dados.conta, cifra: cifra(dados.cifra) }
    case 'ocorrencia': {
      const id = dados.id
      if (typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id > 1e6 || (dados.acao !== 'resolver' && dados.acao !== 'adiar')) throw invalido()
      // Arquivos que a obra pediu (04/12/2026): já subiram trancados; no pedido vão só o id e o nome de cada um.
      let arquivos: { ref: string; nome: string }[] | undefined
      if (dados.arquivos !== undefined && dados.acao === 'resolver') {
        const a = dados.arquivos
        if (!Array.isArray(a) || a.length < 1 || a.length > MAX_ARQUIVOS_PARADA) throw invalido()
        arquivos = []
        for (const x of a as Record<string, unknown>[]) {
          const nome = x && typeof x === 'object' ? limparTexto(x.nome, 120) : ''
          if (!x || typeof x.ref !== 'string' || !ID_RE.test(x.ref) || !nome || !(await canal.referenciaExiste(licencaId, x.ref))) throw invalido()
          arquivos.push({ ref: x.ref, nome })
        }
      }
      return { id, acao: dados.acao, ...(dados.cifra !== undefined && dados.acao === 'resolver' ? { cifra: cifra(dados.cifra) } : {}), ...(arquivos ? { arquivos } : {}) }
    }
    case 'trava': {
      const id = dados.id
      if (typeof id !== 'number' || !Number.isInteger(id) || id < 0 || id > 1e9 || dados.acao !== 'publico') throw invalido()
      return { id, acao: 'publico' }
    }
    // Colocar no ar / publicar a versão nova / corrigir o que a vistoria achou / publicar já as mudanças prontas.
    case 'publicar': {
      if (!['colocar', 'corrigir', 'agora', 'escolhidas'].includes(dados.acao as string)) throw invalido()
      if (dados.acao === 'escolhidas') { // ação própria: um Atlas antigo recusa, em vez de publicar todas
        // Só as mudanças marcadas (Luiz, 26/12/2026): os ids dos pedidos da obra. Quem publica é o computador (a nuvem leva tudo).
        const ids = dados.ids
        if (!Array.isArray(ids) || !ids.length || ids.length > 50 || !ids.every((x) => typeof x === 'string' && /^p\d{1,6}$/.test(x))) throw invalido()
        return { acao: 'escolhidas', ids }
      }
      if (dados.acao !== 'colocar') return { acao: dados.acao }
      const nome = typeof dados.nome === 'string' ? dados.nome.trim().toLowerCase() : ''
      if (!/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$/.test(nome)) throw invalido()
      return { acao: 'colocar', nome }
    }
    // Pedir mudança depois da obra pronta: entender (o Atlas explica), fazer (depois do OK), descartar ou cancelar.
    case 'mudanca': {
      if (dados.etapa === 'entender') {
        // Print mandado pelo celular (03/12/2026): só ids de referência desta licença.
        const refs = dados.referencias ?? []
        if (!Array.isArray(refs) || refs.length > 3 || !refs.every((r) => typeof r === 'string' && ID_RE.test(r))) throw invalido()
        for (const r of refs) if (!(await canal.referenciaExiste(licencaId, r as string))) throw invalido()
        // Arquivo do pedido (Luiz, 25/12/2026: um documento .md): sobe trancado; aqui só o id e o nome. Com arquivo, o texto é opcional.
        const arquivos: { ref: string; nome: string }[] = []
        if (dados.arquivos !== undefined) {
          const a = dados.arquivos
          if (!Array.isArray(a) || a.length < 1 || a.length > MAX_ARQUIVOS_PARADA) throw invalido()
          for (const x of a as Record<string, unknown>[]) {
            const nome = x && typeof x === 'object' ? limparTexto(x.nome, 120) : ''
            if (!x || typeof x.ref !== 'string' || !ID_RE.test(x.ref) || !nome || !(await canal.referenciaExiste(licencaId, x.ref))) throw invalido()
            arquivos.push({ ref: x.ref, nome })
          }
        }
        const vazio = typeof dados.texto !== 'string' || !dados.texto.trim()
        // Só o print, sem escrever nada (o botão do celular deixa): vai com esta frase, que qualquer versão do Atlas entende.
        const texto = vazio && arquivos.length ? '' : vazio && refs.length ? 'Faça a mudança que está no print que mandei.' : textoLivre(dados.texto, 3, 4000)
        return { etapa: 'entender', texto, ...(refs.length ? { referencias: refs } : {}), ...(arquivos.length ? { arquivos } : {}) }
      }
      // Etapas sem dado (Luiz, 10/12/2026: o celular já mandava estas e eram recusadas aqui).
      if (['fazer', 'desistir', 'continuar_guardado', 'descartar_guardado', 'lista_implementar', 'testar_prontas'].includes(dados.etapa as string)) return { etapa: dados.etapa }
      if (dados.etapa === 'desenho_ajustar') return { etapa: 'desenho_ajustar', texto: textoLivre(dados.texto, 1, 2000) }
      const idDe = (re: RegExp) => { if (typeof dados.id !== 'string' || !re.test(dados.id)) throw invalido(); return dados.id }
      if (dados.etapa === 'descartar' || dados.etapa === 'cancelar' || dados.etapa === 'ver') return { etapa: dados.etapa, id: idDe(/^[\w.-]{1,64}$/) }
      if (dados.etapa === 'nao_ficou') return { etapa: 'nao_ficou', id: idDe(/^[\w.-]{1,64}$/), texto: textoLivre(dados.texto, 3, 4000) }
      // Lista de pedidos (10/12/2026).
      if (dados.etapa === 'lista_ver' || dados.etapa === 'lista_aprovar' || dados.etapa === 'lista_construir' || dados.etapa === 'lista_servico_depois' || dados.etapa === 'lista_tirar') return { etapa: dados.etapa, id: idDe(/^l-[0-9a-f]{10}$/) }
      // Aprovar tela por tela (Luiz, 26/12/2026 09h00): as decisões vão juntas, no fim do carrossel.
      if (dados.etapa === 'lista_decidir') {
        const id = idDe(/^l-[0-9a-f]{10}$/)
        const t = dados.telas
        if (!Array.isArray(t) || t.length < 1 || t.length > 40) throw invalido()
        const telas = (t as Record<string, unknown>[]).map((x) => {
          if (!x || typeof x !== 'object' || typeof x.tela !== 'string' || !/^[a-z0-9][a-z0-9-]{0,60}$/.test(x.tela)) throw invalido()
          if (x.d === 'aprovada') return { tela: x.tela, d: 'aprovada' }
          if (x.d !== 'ajustar') throw invalido()
          return { tela: x.tela, d: 'ajustar', quer: textoLivre(x.quer, 1, 1000) }
        })
        return { etapa: 'lista_decidir', id, telas }
      }
      // Serviço de fora (26/12/2026): a chave vai trancada; o servidor não abre.
      if (dados.etapa === 'servico_chave' || dados.etapa === 'servico_testar') {
        if (typeof dados.servico !== 'string' || !/^[a-z]{2,20}$/.test(dados.servico)) throw invalido()
        return dados.etapa === 'servico_testar' ? { etapa: 'servico_testar', servico: dados.servico } : { etapa: 'servico_chave', servico: dados.servico, cifra: cifra(dados.cifra) }
      }
      // Agente de sucesso (27/12/2026): o objetivo da obra e o resultado do teste do dono.
      if (dados.etapa === 'objetivo') return { etapa: 'objetivo', texto: textoLivre(dados.texto, 3, 300) }
      if (dados.etapa === 'objetivo_prova') { if (typeof dados.funcionou !== 'boolean') throw invalido(); return { etapa: 'objetivo_prova', funcionou: dados.funcionou } }
      if (dados.etapa === 'lista_ajustar') return { etapa: 'lista_ajustar', id: idDe(/^l-[0-9a-f]{10}$/), texto: textoLivre(dados.texto, 1, 1000) }
      throw invalido()
    }
    case 'teste_pausa': {
      const n = dados.teste
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 9999 || typeof dados.pausar !== 'boolean') throw invalido()
      return { teste: n, pausar: dados.pausar }
    }
    // Automático ou etapa por etapa, no meio da obra (como no painel do computador).
    case 'modo':
      if (dados.modo !== 'auto' && dados.modo !== 'passo') throw invalido()
      return { modo: dados.modo }
    // Instalar a versão nova do Atlas no notebook (fecha, instala, reabre e as obras religam sozinhas).
    case 'atualizar': return {}
    // Luiz (27/12/2026): ajustar a tampa pela tela "Seu notebook".
    case 'tampa': return {}
    // Agente de sucesso no celular (27/12/2026): a tela em que a pessoa travou, em texto, para o Claude dela olhar no notebook.
    case 'olhar': {
      if (typeof dados.sinal !== 'string' || !/^[a-z-]{3,30}$/.test(dados.sinal) || typeof dados.tela !== 'string' || !/^[a-z:-]{2,40}$/.test(dados.tela)) throw invalido()
      return { sinal: dados.sinal, tela: dados.tela, texto: limparTexto(dados.texto, 2000), detalhe: limparTexto(dados.detalhe, 300) }
    }
    // M82: montar o app pronto como obra nova no notebook. Se o app não for do dono, o servidor recusa a entrega lá.
    case 'app_pronto': {
      const nome = limparTexto(dados.nome, 60)
      if (!['barbearia', 'restaurante', 'mercearia', 'academia'].includes(dados.segmento as string) || !nome) throw invalido()
      return { segmento: dados.segmento, nome }
    }
    // Revisão geral (07/12/2026): começar, consertar os escolhidos (ids da lista ou "todos") e "Agora não".
    case 'revisao_geral': {
      if (dados.acao === 'iniciar' || dados.acao === 'dispensar') return { acao: dados.acao }
      if (dados.acao !== 'consertar') throw invalido()
      if (dados.ids === 'todos') return { acao: 'consertar', ids: 'todos' }
      if (!Array.isArray(dados.ids) || dados.ids.length === 0 || dados.ids.length > 12 || !dados.ids.every((x) => typeof x === 'string' && /^r\d{1,2}$/.test(x))) throw invalido()
      return { acao: 'consertar', ids: dados.ids }
    }
    // O último pedido desta obra deu erro: o notebook roda ele de novo.
    case 'repetir': return {}
    default: return {}
  }
}

/** Só JSON simples, com texto limpo e tamanhos limitados: o resumo do teste é lido pelo celular como dado, nunca como código. */
const CHAVE_RE = /^[\p{L}\p{N} _.-]{1,40}$/u
export function limparJson(x: unknown, fundo = 0): unknown {
  if (fundo > 7) throw invalido()
  if (x === null || typeof x === 'boolean') return x
  if (typeof x === 'number') { if (!Number.isFinite(x)) throw invalido(); return x }
  // Luiz (29/12/2026 21h04): o pedido dele aparecia cortado no meio da palavra. Cabe o pedido inteiro (2.000 letras); maior que isso, diz que continua.
  if (typeof x === 'string') { const t = limparTexto(x, 2001); return t.length > 2000 ? `${t.slice(0, 1999)}…` : t }
  if (Array.isArray(x)) { if (x.length > 160) throw invalido(); return x.map((v) => limparJson(v, fundo + 1)) }
  if (typeof x === 'object') {
    const e = Object.entries(x as Record<string, unknown>)
    if (e.length > 160) throw invalido()
    const o: Record<string, unknown> = {}
    for (const [k, v] of e) { if (!CHAVE_RE.test(k) || k === '__proto__' || k === 'constructor' || k === 'prototype') throw invalido(); o[k] = limparJson(v, fundo + 1) }
    return o
  }
  throw invalido()
}

// Luiz (10/12/2026, 07h45): pedido de mudança que espera o notebook mostra o texto no celular (é do próprio dono).
const textoEsperando = (p: Pedido) => {
  const d = (p.dados ?? {}) as Record<string, unknown>
  if (p.tipo === 'mudanca' && (p.estado === 'pendente' || p.estado === 'entregue') && typeof d.texto === 'string') {
    // Luiz (27/12/2026 16h23): pedido só com arquivo não aparecia esperando. Vai o nome do arquivo, nunca o id dele.
    const nomes = (Array.isArray(d.arquivos) ? d.arquivos : []).map((a) => String((a as { nome?: unknown })?.nome ?? '').slice(0, 120)).filter(Boolean).slice(0, 3)
    return { texto: String(d.texto).slice(0, 4000), ...(nomes.length ? { arquivos: nomes } : {}) }
  }
  // 21/12/2026: a ideia esperando o notebook volta com o texto (é do próprio dono), para o celular perguntar "é a mesma ideia?".
  if (p.tipo === 'obra_nova' && p.estado === 'pendente' && typeof d.relato === 'string') return { texto: String(d.relato).slice(0, 300) }
  // 26/12/2026: a chave trancada esperando o computador ligar. Só o nome da conta volta; nunca o embrulho.
  if (p.tipo === 'chave_conta' && p.estado !== 'feito' && d.cifra && typeof d.conta === 'string') return { conta: d.conta }
  return {}
}
const pedidoParaFora = (p: Pedido) => ({ id: p.id, tipo: p.tipo, obra_id: p.obra_id, estado: p.estado, mensagem: p.mensagem, criado_em: p.criado_em.toISOString(), ...textoEsperando(p) })
const projetoParaFora = (p: ProjetoCelular) => ({ ...p, atualizado_em: p.atualizado_em.toISOString() })

// ── lado do celular (login do Portal) ──

export async function estadoDoCelular(d: DepsPortal, canal: CanalCelular | undefined, jwt: string, assistindo?: unknown) {
  if (!canal) throw indisponivel()
  const lic = await licencaDoCelular(d, jwt)
  // Luiz, 11/12/2026: a tela da obra aberta no celular avisa "estou olhando"; o notebook só manda a atividade ao vivo nessa hora.
  if (canal.assistir && typeof assistindo === 'string' && OBRA_RE.test(assistindo)) await canal.assistir(lic.id, assistindo, new Date(d.agora().getTime() + ASSISTINDO_MS)).catch(() => {})
  const recentes = canal.atividades ? (await canal.atividades(lic.id).catch(() => [])).filter((a) => d.agora().getTime() - a.em.getTime() <= 10 * 60_000) : []
  const [s, projetos, pedidos, testes, momentos] = await Promise.all([canal.ultimoSinal(lic.id), canal.projetos(lic.id), canal.pedidosRecentes(lic.id, 30), canal.testes(lic.id), canal.momentos(lic.id)])
  const prototipos = canal.prototipos ? await canal.prototipos(lic.id).catch(() => []) : []
  const ligado = !!s && d.agora().getTime() - s.visto_em.getTime() <= LIGADO_MS
  return {
    licenca_id: lic.id,
    computador: { ligado, visto_em: s ? s.visto_em.toISOString() : null, ocupado: ligado ? s!.ocupado : null },
    projetos: projetos.map(projetoParaFora),
    pedidos: pedidos.map(pedidoParaFora),
    momentos: momentos.map((m) => ({ ...m.dados, obra_id: m.obra_id, atualizado_em: m.atualizado_em.toISOString() })),
    testes: testes.map((t) => ({ ...t.dados, obra_id: t.obra_id, atualizado_em: t.atualizado_em.toISOString() })),
    atividades: recentes.map((a) => ({ obra_id: a.obra_id, linhas: a.linhas, em: a.em.toISOString() })),
    prototipos: prototipos.map((p) => ({ obra_id: p.obra_id, token: p.token, atualizado_em: p.atualizado_em.toISOString() })),
  }
}

/** Luiz, 11/12/2026 13h56: o notebook (ou a nuvem) manda as últimas ações da obra para o celular ver ao vivo. */
export async function publicarAtividade(d: Deps, canal: CanalCelular | undefined, a: Auth & { obra_id: unknown; linhas: unknown }) {
  if (!canal || !canal.salvarAtividade) throw indisponivel()
  const lic = await licencaViva(d, canal, a)
  if (typeof a.obra_id !== 'string' || !OBRA_RE.test(a.obra_id) || !Array.isArray(a.linhas) || a.linhas.length > MAX_LINHAS_ATIVIDADE) throw invalido()
  return guardarAtividade(d, canal, lic, a.obra_id, a.linhas)
}

/** Confere as linhas (no máximo 8, texto curto, ícone conhecido, nada de HTML) e guarda. Também usada pela máquina da nuvem. */
export async function guardarAtividade(d: Deps, canal: CanalCelular, lic: string, obraId: string, bruto: unknown[]) {
  if (!canal.salvarAtividade || bruto.length > MAX_LINHAS_ATIVIDADE) throw invalido()
  const texto = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max && !/[<>]/.test(v)
  const linhas: LinhaAtividade[] = bruto.map((x) => {
    const l = (x ?? {}) as Record<string, unknown>
    if (!texto(l.t, 40) || Number.isNaN(Date.parse(String(l.t))) || !(ICONES_ATIVIDADE as readonly string[]).includes(String(l.ic)) || !texto(l.txt, 100) || (l.arq !== undefined && !texto(l.arq, 120))) throw invalido()
    return { t: String(l.t), ic: String(l.ic), txt: String(l.txt), ...(l.arq !== undefined ? { arq: String(l.arq) } : {}) }
  })
  if (!(await d.store.tentarEvento(`celular-atividade:${lic}`, 1500, 60 * 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Muitas atualizações seguidas.', 429)
  const ate = await canal.salvarAtividade(lic, { obra_id: obraId, linhas, em: d.agora() })
  return { ok: true, assistindo: !!ate && ate.getTime() > d.agora().getTime() }
}

/** A ideia sem acento, pontuação, maiúsculas e espaços a mais: "a mesma ideia" para não criar obra repetida. */
const normalizarIdeia = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export async function pedirPeloCelular(d: DepsPortal, canal: CanalCelular | undefined, jwt: string, b: Record<string, unknown>) {
  if (!canal) throw indisponivel()
  const lic = await licencaDoCelular(d, jwt)
  const tipo = b.tipo as TipoPedido
  if (!TIPOS_PEDIDO.includes(tipo)) throw invalido()
  const dados = (b.dados && typeof b.dados === 'object' && !Array.isArray(b.dados) ? b.dados : {}) as Record<string, unknown>
  // Luiz (28/12/2026): a internet do celular oscila e ele manda de novo com a mesma chave. Se o pedido já entrou, devolve o mesmo.
  const chave = typeof b.chave === 'string' && /^[0-9a-f]{32}$/.test(b.chave) ? b.chave : null
  const jaEntrou = async () => { const x = chave ? (await canal.pedidosRecentes(lic.id, 30)).find((p) => p.id === chave) : undefined; return x ? { id: x.id, obra_id: x.obra_id, licenca_id: lic.id, repetida: true } : null }
  const antes = await jaEntrou()
  if (antes) return antes
  let obra_id: string
  if (tipo === 'obra_nova') {
    // João (14/12/2026): a mesma ideia falada de novo com o notebook desligado virou outra obra. Luiz (21/12/2026 17h59): várias
    // ideias DIFERENTES podem esperar na fila; a mesma ideia repetida devolve a obra que já está esperando, sem criar outra.
    const igual = normalizarIdeia(String(dados.relato ?? ''))
    const esperando = igual ? (await canal.pedidosRecentes(lic.id, 30)).find((p) => p.tipo === 'obra_nova' && p.estado === 'pendente' && normalizarIdeia(String((p.dados as { relato?: unknown }).relato ?? '')) === igual) : undefined
    if (esperando) return { id: esperando.id, obra_id: esperando.obra_id, licenca_id: lic.id, repetida: true }
    obra_id = `c${hex(8)}`
  }
  else if (typeof b.obra_id === 'string' && OBRA_RE.test(b.obra_id)) obra_id = b.obra_id
  else throw invalido()
  const limpos = await validarDados(canal, lic.id, tipo, dados)
  if ((await canal.contarAbertos(lic.id)) >= MAX_ABERTOS || !(await d.store.tentarEvento(`celular-pedido:${lic.id}`, 60, 60 * 60_000, d.agora()))) {
    throw new ErroRegra('muitas_solicitacoes', 'Muitos pedidos esperando o notebook. Espere ele terminar alguns.', 429)
  }
  const p: Pedido = { id: chave ?? hex(16), licenca_id: lic.id, tipo, obra_id, dados: limpos, estado: 'pendente', mensagem: '', criado_em: d.agora(), entregue_em: null }
  try { await canal.criarPedido(p) } catch (e) {
    const mesmo = await jaEntrou() // os dois envios chegaram juntos: o banco guardou um só
    if (mesmo) return mesmo
    throw e
  }
  return { id: p.id, obra_id, licenca_id: lic.id }
}

export async function enviarReferencia(d: DepsPortal, canal: CanalCelular | undefined, jwt: string, imagem: unknown, arquivo?: unknown) {
  if (!canal) throw indisponivel()
  const lic = await licencaDoCelular(d, jwt)
  if (arquivo !== undefined) {
    const c = cifraDeArquivo(arquivo)
    if ((await canal.contarReferencias(lic.id)) >= MAX_REFERENCIAS) throw new ErroRegra('muitas_solicitacoes', 'Já são 6 arquivos esperando o notebook. Ele baixa quando ligar.', 429)
    const id = hex(16)
    await canal.guardarReferencia(id, { licenca_id: lic.id, imagem: MARCA_ARQUIVO + JSON.stringify(c), criada_em: d.agora() })
    return { id }
  }
  const m = typeof imagem === 'string' ? /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(imagem) : null
  if (!m || m[2].length * 0.75 > MAX_IMAGEM_BYTES) throw invalido('Essa foto não deu certo. Tente outra, de até 2 MB.')
  if ((await canal.contarReferencias(lic.id)) >= MAX_REFERENCIAS) throw new ErroRegra('muitas_solicitacoes', 'Já são 6 fotos esperando o notebook. Ele baixa quando ligar.', 429)
  const id = hex(16)
  await canal.guardarReferencia(id, { licenca_id: lic.id, imagem: imagem as string, criada_em: d.agora() })
  return { id }
}

// ── lado do notebook (credencial da ativação; a licença vem do servidor) ──

type Auth = { email: unknown; computador_hash: unknown; token_dispositivo: string }

export async function sinalDoComputador(d: Deps, canal: CanalCelular | undefined, a: Auth & { ocupado: unknown; vida?: unknown }) {
  if (!canal) throw indisponivel()
  // 29/12/2026: a janela do Atlas ficou muda e quem avisa é o motor. Só diz que está ligado; os pedidos ficam para a janela.
  if (a.vida === true) {
    const l = await licencaViva(d, canal, a)
    return { pedidos: [], esperando: (await canal.pedidosRecentes(l, 30)).filter((p) => p.estado === 'pendente').length }
  }
  const lic = await licencaDoComputador(d, a)
  const ocupado = limparTexto(a.ocupado, 80) || null
  await canal.sinal(lic, d.agora(), ocupado)
  const pedidos = await canal.levarPedidos(lic, d.agora(), REENTREGA_MS, 10)
  return { pedidos: pedidos.map((p) => ({ id: p.id, tipo: p.tipo, obra_id: p.obra_id, dados: p.dados, criado_em: p.criado_em.toISOString() })) }
}

export async function responderPedido(d: Deps, canal: CanalCelular | undefined, a: Auth & { pedido_id: unknown; estado: unknown; mensagem: unknown }) {
  if (!canal) throw indisponivel()
  const lic = await licencaViva(d, canal, a)
  if (typeof a.pedido_id !== 'string' || !ID_RE.test(a.pedido_id) || (a.estado !== 'feito' && a.estado !== 'erro')) throw invalido()
  const ok = await canal.responder(lic, a.pedido_id, a.estado, limparTexto(a.mensagem, 280))
  if (!ok) throw new ErroRegra('pedido_nao_encontrado', 'Esse pedido não existe mais (ele pode já ter sido feito). Atualize a tela.', 404)
  return { ok: true }
}

/** Eram 40: uma obra com 43 telas era recusada e o computador repetia o envio para sempre (29/12/2026). */
export const MAX_TELAS_PROJETO = 200
function validarProjeto(obra_id: unknown, x: unknown): Omit<ProjetoCelular, 'telas_token' | 'atualizado_em'> {
  if (typeof obra_id !== 'string' || !OBRA_RE.test(obra_id) || !x || typeof x !== 'object') throw invalido()
  const p = x as Record<string, unknown>
  if (!FASES.includes(p.fase as FaseProjeto)) throw invalido()
  const g = (p.progresso ?? {}) as Record<string, unknown>
  const int = (v: unknown, max: number) => { if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > max) throw invalido(); return v }
  const telas = g.telas ?? []
  if (!Array.isArray(telas) || telas.length > MAX_TELAS_PROJETO) throw invalido()
  const nomes = p.nomes ?? []
  if (!Array.isArray(nomes) || nomes.length > 3) throw invalido()
  const perguntas = validarPerguntas(p.perguntas)
  const jeitos = validarJeitos(p.jeitos)
  return {
    obra_id,
    nome: limparTexto(p.nome, 80),
    fase: p.fase as FaseProjeto,
    progresso: {
      feitas: int(g.feitas, MAX_TELAS_PROJETO), total: int(g.total, MAX_TELAS_PROJETO), atual: limparTexto(g.atual, 80),
      telas: telas.map((t) => ({ nome: limparTexto((t as Record<string, unknown>)?.nome, 60), pronta: (t as Record<string, unknown>)?.pronta === true })),
    },
    nomes: nomes.map((n) => ({ nome: limparTexto((n as Record<string, unknown>)?.nome, 60), porque: limparTexto((n as Record<string, unknown>)?.porque, 140) })).filter((n) => n.nome),
    ...(perguntas.length ? { perguntas } : {}),
    ...(jeitos ? { jeitos } : {}),
    mensagem: limparTexto(p.mensagem, 280),
  }
}

/** M154: as frases que o notebook adaptou (DADO do Claude: só texto curto, sem < >), o tema e as cores. */
function validarJeitos(v: unknown): JeitosCelular | null {
  if (v === undefined || v === null) return null
  const j = objeto(v)
  if (!Array.isArray(j.frases) || j.frases.length < 1 || j.frases.length > 500 || !j.frases.every((f) => typeof f === 'string')) throw invalido()
  if (typeof j.tema !== 'string' || !ASSUNTO_RE.test(j.tema)) throw invalido()
  if (j.cores !== undefined && j.cores !== 'quentes' && j.cores !== 'frias') throw invalido()
  return { frases: j.frases.map((f) => limparTexto(f, 80).replace(/[<>]/g, '')), tema: j.tema, ...(j.cores ? { cores: j.cores as 'quentes' | 'frias' } : {}) }
}

const ASSUNTO_RE = /^[a-z]{1,20}$/
function validarPerguntas(v: unknown): PerguntaCelular[] {
  if (v === undefined || v === null) return []
  if (!Array.isArray(v) || v.length > 7) throw invalido()
  return v.map((x) => {
    const q = objeto(x)
    const pergunta = limparTexto(q.pergunta, 160)
    if (!pergunta) throw invalido()
    if (q.assunto !== undefined && (typeof q.assunto !== 'string' || !ASSUNTO_RE.test(q.assunto))) throw invalido()
    const base: PerguntaCelular = { ...(q.assunto ? { assunto: q.assunto as string } : {}), pergunta, porque: limparTexto(q.porque, 200) }
    if (q.opcoes === undefined) return base
    if (!Array.isArray(q.opcoes) || q.opcoes.length < 2 || q.opcoes.length > 4) throw invalido()
    const opcoes = q.opcoes.map((o) => { const r = objeto(o); const titulo = limparTexto(r.titulo, 80); if (!titulo) throw invalido(); const detalhe = limparTexto(r.detalhe, 120); return { titulo, ...(detalhe ? { detalhe } : {}) } })
    const rec = q.recomendada ?? 0
    if (typeof rec !== 'number' || !Number.isInteger(rec) || rec < 0 || rec >= opcoes.length) throw invalido()
    return { ...base, opcoes, recomendada: rec, varias: q.varias === true }
  })
}

export async function publicarProjeto(d: Deps, canal: CanalCelular | undefined, armazem: ArmazemPrototipos | undefined, a: Auth & { obra_id: unknown; projeto: unknown; documento: unknown }) {
  if (!canal) throw indisponivel()
  const lic = await licencaViva(d, canal, a)
  const base = validarProjeto(a.obra_id, a.projeto)
  if (!(await d.store.tentarEvento(`celular-projeto:${lic}`, 600, 60 * 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Muitas atualizações seguidas. Espere uns 10 minutos e tente de novo.', 429)
  const anterior = (await canal.projetos(lic)).find((p) => p.obra_id === base.obra_id)
  let telas_token = anterior?.telas_token ?? null
  if (a.documento !== undefined && a.documento !== null && a.documento !== '') {
    telas_token = await guardarTelasDoProjeto(d, armazem, base.nome || 'Protótipo', a.documento)
  }
  await canal.salvarProjeto(lic, { ...base, telas_token, atualizado_em: d.agora() })
  return { ok: true, telas_token }
}

/** Luiz, 16/12/2026: o notebook publica o protótipo da obra para o dono abrir no celular a qualquer hora (em construção ou pronta). */
export async function publicarPrototipoDaObra(d: Deps, canal: CanalCelular | undefined, armazem: ArmazemPrototipos | undefined, a: Auth & { obra_id: unknown; nome: unknown; documento: unknown }) {
  if (!canal?.salvarPrototipo) throw indisponivel()
  const lic = await licencaViva(d, canal, a)
  if (typeof a.obra_id !== 'string' || !OBRA_RE.test(a.obra_id)) throw invalido()
  if (!(await d.store.tentarEvento(`celular-prototipo:${lic}`, 60, 60 * 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Muitas atualizações seguidas. Espere uns 10 minutos e tente de novo.', 429)
  const token = await guardarTelasDoProjeto(d, armazem, limparTexto(a.nome, 60) || 'Protótipo', a.documento, VALIDADE_PROTOTIPO_DA_OBRA_MS)
  await canal.salvarPrototipo(lic, { obra_id: a.obra_id, token, atualizado_em: d.agora() })
  return { ok: true }
}

/** Luiz (17/12/2026 14h17: "4 obras em andamento, mas o aplicativo marca 7"): o notebook manda as obras que ainda existem nele;
 *  o projeto de qualquer outra sai do celular. A obra mexida nos últimos 30 minutos fica (pode ser a que o celular acabou de pedir). */
export const PODAR_DEPOIS_MS = 30 * 60_000
export async function podarObrasDoCelular(d: Deps, canal: CanalCelular | undefined, a: Auth & { vivas: unknown }) {
  if (!canal?.podarProjetos) throw indisponivel()
  const lic = await licencaViva(d, canal, a)
  const v = a.vivas
  if (!Array.isArray(v) || v.length === 0 || v.length > 300 || !v.every((x) => typeof x === 'string' && OBRA_RE.test(x))) throw invalido()
  if (!(await d.store.tentarEvento(`celular-podar:${lic}`, 120, 60 * 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Muitas atualizações seguidas. Espere uns 10 minutos e tente de novo.', 429)
  const removidas = await canal.podarProjetos(lic, [...new Set(v as string[])], new Date(d.agora().getTime() - PODAR_DEPOIS_MS))
  return { ok: true, removidas }
}

/** Testar a ideia: o notebook publica o resumo dos testes de uma obra (substitui o anterior). */
export async function publicarTeste(d: Deps, canal: CanalCelular | undefined, a: Auth & { obra_id: unknown; teste: unknown }) {
  if (!canal) throw indisponivel()
  const lic = await licencaViva(d, canal, a)
  if (typeof a.obra_id !== 'string' || !OBRA_RE.test(a.obra_id) || !a.teste || typeof a.teste !== 'object' || Array.isArray(a.teste)) throw invalido()
  return guardarResumoTeste(d, canal, lic, a.obra_id, a.teste, 'computador')
}

const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
/** Luiz, 11/12/2026 18h57: o computador e a nuvem publicam o resumo dos testes da mesma obra. Junta pelo número do teste: o que
 *  chega vale para os testes que traz; os que só o outro lado tem continuam (o notebook desligado não sabe do teste da nuvem até
 *  trazer o estado do GitHub). Os testes da nuvem vão marcados (nuvem: true); fica o resumo dos 6 mais novos. */
export async function guardarResumoTeste(d: Deps, canal: CanalCelular, lic: string, obraId: string, bruto: unknown, origem: 'computador' | 'nuvem') {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) throw invalido()
  const novo = limparJson(bruto) as Record<string, unknown>
  if (new TextEncoder().encode(JSON.stringify(novo)).length > MAX_TESTE_BYTES) throw invalido('O resumo do teste ficou grande demais.')
  if (!(await d.store.tentarEvento(`celular-teste:${lic}`, 900, 60 * 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Muitas atualizações seguidas. Espere uns 10 minutos e tente de novo.', 429)
  const velho = objeto((await canal.testes(lic)).find((t) => t.obra_id === obraId)?.dados)
  const numero = (t: unknown) => Number(objeto(t).n)
  const chegou = (Array.isArray(novo.testes) ? novo.testes : []).filter((t) => Number.isInteger(numero(t))).map((t) => (origem === 'nuvem' ? { ...objeto(t), nuvem: true } : t))
  const nsNovos = new Set(chegou.map(numero))
  const ficam = (Array.isArray(velho.testes) ? velho.testes : []).filter((t) => Number.isInteger(numero(t)) && !nsNovos.has(numero(t)))
  const testes = [...chegou, ...ficam].sort((a, b) => numero(b) - numero(a)).slice(0, 6)
  const manter = new Set(testes.map((t) => String(numero(t))))
  const junta = (k: string) => Object.fromEntries(Object.entries({ ...objeto(velho[k]), ...objeto(novo[k]) }).filter(([n]) => manter.has(n)))
  let dados: Record<string, unknown> = { ...novo, testes, relatorios: junta('relatorios'), cenas: junta('cenas'), entrevistas: junta('entrevistas') }
  if (new TextEncoder().encode(JSON.stringify(dados)).length > MAX_TESTE_BYTES) dados = novo // juntos não cabem: vale o que chegou
  await canal.salvarTeste(lic, { obra_id: obraId, dados, atualizado_em: d.agora() })
  return { ok: true }
}

/** A nuvem pergunta se há trabalho do celular esperando por esta obra e pega (numa vez só):
 *  - uma pergunta a um agente (Luiz, 11/12/2026 21h26), a mais antiga primeiro, para a conversa sair na ordem;
 *  - senão, o "Testar a ideia" mais novo, com o número do próximo teste. */
/** Pedido deixado para a nuvem vale 15 minutos: depois o computador já desistiu dela e publicar mais tarde seria sem o clique do dono. */
const NUVEM_VALE_MS = 15 * 60_000
const naNuvem = (x: Pedido, agora: Date) => x.estado === 'nuvem' && agora.getTime() - x.criado_em.getTime() <= NUVEM_VALE_MS

/** Há um "Colocar no ar" esperando a nuvem? (Ela espera a vez em vez de ir embora.) */
export async function esperandoPublicar(canal: CanalCelular | undefined, lic: string, obraCelular: string | null | undefined, agora: Date) {
  if (!canal || !obraCelular) return false
  return (await canal.pedidosRecentes(lic, 30)).some((x) => x.obra_id === obraCelular && x.tipo === 'publicar' && naNuvem(x, agora))
}

/** A nuvem não começou: o computador tira o pedido e publica ele mesmo. tirado = false se a nuvem já pegou (nunca os dois juntos). */
export async function desistirDaNuvem(canal: CanalCelular, lic: string, obraCelular: string) {
  let tirado = false, pegou = false
  if (!canal.tomarPedido) return { tirado }
  const meus = (await canal.pedidosRecentes(lic, 30)).filter((x) => x.obra_id === obraCelular && x.tipo === 'publicar' && x.estado === 'nuvem')
  for (const p of meus) { if (await canal.tomarPedido(lic, p.id, 'O computador está colocando no ar.', 'nuvem')) tirado = true; else pegou = true }
  return { tirado: tirado && !pegou }
}

export async function tarefaDaNuvem(canal: CanalCelular | undefined, lic: string, obraCelular: string | null | undefined, emailDono: string | null = null, agora = new Date(), soComputador = false) {
  if (!canal || !obraCelular || !canal.tomarPedido) return { tipo: null }
  const pendentes = (await canal.pedidosRecentes(lic, 30)).filter((x) => x.obra_id === obraCelular && x.estado === 'pendente')
  const pergunta = pendentes.filter((x) => x.tipo === 'entrevistar').sort((a, b) => a.criado_em.getTime() - b.criado_em.getTime())[0]
  if (pergunta && (await canal.tomarPedido(lic, pergunta.id, 'A nuvem do seu GitHub está respondendo.'))) {
    return { tipo: 'entrevistar' as const, pedido_id: pergunta.id, teste: Number(pergunta.dados.teste), agente: String(pergunta.dados.agente ?? ''), pergunta: String(pergunta.dados.pergunta ?? '') }
  }
  // Luiz, 11/12/2026 20h08: o "Colocar no ar" com o computador desligado. Vai o e-mail do dono (a conta dele no sistema publicado).
  // Luiz, 19/12/2026 04h24: o colocar no ar vai para a nuvem por padrão, também com o computador ligado (pedido em estado 'nuvem').
  // FIO, 28/12/2026: sistema com robô ou cobrança, e "corrigir", são do computador. O pedido fica esperando por ele, sem se perder.
  const recentes = soComputador ? [] : await canal.pedidosRecentes(lic, 30)
  const pub = recentes.filter((x) => x.obra_id === obraCelular && x.tipo === 'publicar' && x.dados.acao !== 'escolhidas' && x.dados.acao !== 'corrigir' && (x.estado === 'pendente' || naNuvem(x, agora))).sort((a, b) => a.criado_em.getTime() - b.criado_em.getTime())[0]
  if (pub && (await canal.tomarPedido(lic, pub.id, 'A nuvem do seu GitHub está colocando no ar.', pub.estado === 'nuvem' ? 'nuvem' : 'pendente'))) {
    return { tipo: 'publicar' as const, pedido_id: pub.id, acao: String(pub.dados.acao ?? 'colocar'), ...(typeof pub.dados.nome === 'string' ? { nome: pub.dados.nome } : {}), email_dono: emailDono ?? null }
  }
  const p = pendentes.filter((x) => x.tipo === 'testar').sort((a, b) => b.criado_em.getTime() - a.criado_em.getTime())[0]
  if (!p || !(await canal.tomarPedido(lic, p.id, 'O teste está rodando na nuvem do seu GitHub.'))) return { tipo: null }
  const r = objeto((await canal.testes(lic)).find((t) => t.obra_id === obraCelular)?.dados)
  const maior = Math.max(0, ...(Array.isArray(r.testes) ? r.testes : []).map((t) => Number(objeto(t).n)).filter((n) => Number.isInteger(n) && n > 0 && n < 10_000))
  const q = Number(p.dados.quantidade)
  return { tipo: 'testar' as const, pedido_id: p.id, quantidade: [100, 250, 500, 1000].includes(q) ? q : 100, mesmos: p.dados.mesmos === true, proximo: maior + 1 }
}

/** Luiz, 11/12/2026: o andamento do "Colocar no ar" que a nuvem está fazendo, dentro do momento da obra (o resto do momento fica). */
export async function guardarNoArDaNuvem(d: Deps, canal: CanalCelular, lic: string, obraId: string, bruto: unknown) {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) throw invalido()
  const noar = { ...(limparJson(bruto) as Record<string, unknown>), nuvem: true }
  if (new TextEncoder().encode(JSON.stringify(noar)).length > 8_000) throw invalido()
  if (!(await d.store.tentarEvento(`celular-momento:${lic}`, 900, 60 * 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Muitas atualizações seguidas. Espere uns 10 minutos e tente de novo.', 429)
  const atual = objeto((await canal.momentos(lic)).find((m) => m.obra_id === obraId)?.dados)
  await canal.salvarMomento(lic, { obra_id: obraId, dados: { ...atual, noar }, atualizado_em: d.agora() })
  return { ok: true }
}

/** Destravar pelo celular: o notebook publica o momento de uma obra (substitui o anterior). Mesmas regras do resumo do teste. */
export const MAX_MOMENTO_BYTES = 30_000
export async function publicarMomento(d: Deps, canal: CanalCelular | undefined, a: Auth & { obra_id: unknown; momento: unknown }) {
  if (!canal) throw indisponivel()
  const lic = await licencaViva(d, canal, a)
  if (typeof a.obra_id !== 'string' || !OBRA_RE.test(a.obra_id) || !a.momento || typeof a.momento !== 'object' || Array.isArray(a.momento)) throw invalido()
  const dados = limparJson(a.momento) as Record<string, unknown>
  if (new TextEncoder().encode(JSON.stringify(dados)).length > MAX_MOMENTO_BYTES) throw invalido('O momento da obra ficou grande demais.')
  if (!(await d.store.tentarEvento(`celular-momento:${lic}`, 900, 60 * 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Muitas atualizações seguidas. Espere uns 10 minutos e tente de novo.', 429)
  // Luiz, 19/12/2026: o colocar no ar da nuvem não some quando o computador publica o momento dele (que não sabe do andamento lá).
  const antes = objeto((await canal.momentos(lic)).find((m) => m.obra_id === a.obra_id)?.dados)
  const daNuvem = objeto(antes.noar).nuvem === true && dados.noar === undefined ? { noar: antes.noar } : {}
  await canal.salvarMomento(lic, { obra_id: a.obra_id, dados: { ...dados, ...daNuvem }, atualizado_em: d.agora() })
  return { ok: true }
}

/** Luiz, 19/12/2026 04h24: "Vamos deixar por default o colocar no ar com o computador desligado." O computador deixa o pedido
 *  para a nuvem (estado 'nuvem': o notebook nunca leva). Mesmas regras do pedido pelo celular. */
export async function pedidoParaANuvem(d: Deps, canal: CanalCelular, lic: string, obraCelular: string, dados: Record<string, unknown>) {
  const limpos = await validarDados(canal, lic, 'publicar', { acao: dados.acao, nome: dados.nome })
  if (!(await d.store.tentarEvento(`celular-pedido:${lic}`, 60, 60 * 60_000, d.agora()))) throw new ErroRegra('muitas_solicitacoes', 'Muitos pedidos seguidos. Espere uns minutos.', 429)
  // O andamento da vez anterior sai (o computador não confunde com o desta vez).
  const antes = (await canal.momentos(lic)).find((m) => m.obra_id === obraCelular)
  if (antes && objeto(antes.dados).noar !== undefined) { const resto = { ...objeto(antes.dados) }; delete resto.noar; await canal.salvarMomento(lic, { obra_id: obraCelular, dados: resto, atualizado_em: d.agora() }) }
  await canal.criarPedido({ id: hex(16), licenca_id: lic, tipo: 'publicar', obra_id: obraCelular, dados: limpos, estado: 'nuvem', mensagem: '', criado_em: d.agora(), entregue_em: null })
}

/** O andamento do colocar no ar que a nuvem contou (para o computador mostrar). */
export async function andamentoDaNuvem(canal: CanalCelular, lic: string, obraCelular: string) {
  const m = objeto((await canal.momentos(lic)).find((x) => x.obra_id === obraCelular)?.dados)
  const noar = objeto(m.noar)
  return { noar: noar.nuvem === true ? noar : null }
}

export async function baixarReferencia(d: Deps, canal: CanalCelular | undefined, a: Auth & { id: unknown }) {
  if (!canal) throw indisponivel()
  const lic = await licencaDoComputador(d, a)
  if (typeof a.id !== 'string' || !ID_RE.test(a.id)) throw invalido()
  const r = await canal.tirarReferencia(lic, a.id)
  if (!r) throw new ErroRegra('referencia_nao_encontrada', 'Essa foto não está mais aqui.', 404)
  if (r.imagem.startsWith(MARCA_ARQUIVO)) return { arquivo: JSON.parse(r.imagem.slice(MARCA_ARQUIVO.length)) as { k: string; iv: string; c: string } }
  return { imagem: r.imagem }
}
