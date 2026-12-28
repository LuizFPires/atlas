import { explicarTrava } from './explicar-trava'
// Ponte do "Colocar no ar com um clique" (M56; telas prototipo/caminho-novo/PB1Publicar … PB5NoAr).
// O processo principal (app/adaptadores/no-ar.cjs) faz tudo nas contas do cliente; a tela só acompanha.

export type IdPassoNoAr = 'vistoria' | 'banco' | 'publicar' | 'robo' | 'github' | 'teste' | 'acesso' | 'celular'
export type EstadoPassoNoAr = 'falta' | 'agora' | 'feito' | 'pulado' | 'atencao' | 'erro'
export type FaseNoAr = 'parado' | 'rodando' | 'vistoria' | 'corrigindo' | 'noar' | 'erro'
export type SituacaoNomeNoAr = 'livre' | 'ocupado' | 'seu' | 'incerto' | 'invalido'

export interface EstadoNoAr {
  fase: FaseNoAr
  /** Luiz, 19/12/2026: a publicação está na nuvem do GitHub do cliente (o computador só acompanha). */
  nuvem?: boolean
  /** Sistema com robô ou cobrança: a nuvem não publica, só o computador (FIO, 28/12/2026). */
  soNoComputador?: boolean
  /** A nuvem já deu notícia: só então a pessoa pode fechar o Atlas. */
  nuvemComecou?: boolean
  /** Foi pelo computador (e não pela nuvem) por este motivo. */
  porQueNoComputador?: string
  /** Fase 'corrigindo' que o Atlas abriu por conta própria (04/12/2026): a publicação deu problema e ele já está consertando. */
  sozinho?: boolean
  nome: string | null
  passos: { id: IdPassoNoAr; estado: EstadoPassoNoAr }[]
  /** Pontos da vistoria, em português simples (só na fase 'vistoria'). */
  achados: string[]
  /** https://<nome>.vercel.app — só quando está mesmo no ar. */
  endereco: string | null
  /** `detalhe`: resumo técnico do erro (sem segredos), quando a ferramenta disse algo útil. */
  erro: { passo: IdPassoNoAr; motivo: string; detalhe?: string } | null
  avisos: string[]
  /** A conta de dono que o Atlas criou no sistema (e-mail da licença). A senha o dono cria em "Esqueci minha senha". */
  acesso?: { email: string; novo: boolean; senha?: boolean } | null
  /** Resend ligado nesta obra (28/11/2026): os e-mails do sistema saem do domínio do cliente. */
  email?: { dominio: string } | null
  /** A cota do plano do Claude acabou: a obra espera renovar sozinha e continua de onde parou (não é erro). */
  esperandoCota?: boolean
  /** O que a etapa de agora está fazendo (PG1Progresso). pct = contagem real; null = a tela anda pelo tempo de costume (s). */
  sub?: SubNoAr | null
  /** Quanto cada etapa já feita levou (ms). */
  duracoes?: Partial<Record<IdPassoNoAr, number>>
  /** Notícias de verdade, com hora (ISO), da mais velha para a mais nova. */
  diario?: { hora: string; texto: string }[]
}

export interface SubNoAr { texto: string; pct: number | null; costume: [number, number] | null; inicio: number; noticia: number }

/** Tempo de costume de cada etapa (segundos), para o "faltam ~N min". */
export const COSTUME_NO_AR: Record<IdPassoNoAr, number> = { vistoria: 120, banco: 240, publicar: 180, robo: 180, github: 20, teste: 20, acesso: 10, celular: 1 }

export interface PonteNoAr {
  readonly indisponivel?: boolean
  sugerir(pasta: string, obraNome: string, extra?: string): Promise<{ nome: string | null; livres: string[] }>
  nomeLivre(nome: string, pasta?: string): Promise<SituacaoNomeNoAr>
  iniciar(pasta: string, nome: string): Promise<EstadoNoAr>
  estado(pasta: string): Promise<EstadoNoAr>
  /** A obra já publicada mudou depois da publicação? (Guilherme, 28/11/2026.) Sem o método: nunca (Atlas antigo). */
  novidade?(pasta: string): Promise<{ temNovidade: boolean }>
  corrigir(pasta: string): Promise<EstadoNoAr>
  /** Antes de começar: precisa de banco, a conta está ligada e quantos bancos ativos ela já tem (grátis = 2). Opcional. */
  conferirAntes?(pasta: string): Promise<AntesDoNoAr>
  /** Senha do dono criada no Atlas (28/11/2026): grava direto na conta do sistema, sem e-mail. Nunca é guardada. */
  definirSenha?(pasta: string, senha: string): Promise<{ ok: true }>
  /** Pessoas da equipe (U1UsarSistema, 28/11/2026): papéis internos da obra, quem entra, colocar, nova senha e tirar acesso.
   *  A senha inicial volta só na resposta (para o dono mandar pelo WhatsApp) e nunca é guardada. */
  papeis?(pasta: string): Promise<PapelDaEquipe[]>
  pessoas?(pasta: string): Promise<PessoaDaEquipe[]>
  colocarPessoa?(pasta: string, p: { nome: string; email: string; papel: string }): Promise<{ ok: true; id: string | null; senha: string }>
  novaSenha?(pasta: string, id: string): Promise<{ ok: true; senha: string }>
  tirarAcesso?(pasta: string, id: string): Promise<{ ok: true }>
}

export interface PapelDaEquipe { id: string; nome: string; descricao: string }
export interface PessoaDaEquipe { id: string; email: string; nome: string; papel: string; voce: boolean; bloqueado: boolean; trocarSenha: boolean }

export interface AntesDoNoAr {
  precisaBanco: boolean; bancoNovo: boolean; contaLigada: boolean; bancosAtivos: number | null
  /** A obra tem robô (fly.toml) e o Fly.io está ligado? (29/11/2026). Atlas antigo não manda: sem robô. */
  precisaRobo?: boolean; roboLigado?: boolean
  /** A obra cobra (capacidade ou função do webhook) e a conta do pagamento está ligada? (30/11/2026) */
  supabasePago?: boolean; precisaPagamento?: boolean; pagamentoLigado?: boolean; pagamentoGateway?: 'asaas' | 'stripe' | null; pagamentoTeste?: boolean
}

export const PASSOS_NO_AR: { id: IdPassoNoAr; titulo: string; sub: string }[] = [
  { id: 'vistoria', titulo: 'Vistoria final', sub: 'Segurança, privacidade (LGPD) e cada pessoa vendo só o que é dela.' },
  { id: 'banco', titulo: 'Banco de dados na sua conta Supabase', sub: 'Na primeira vez, cria o banco em São Paulo. Depois, usa sempre o mesmo, com os seus dados.' },
  { id: 'publicar', titulo: 'Publicando na sua conta Vercel', sub: 'Montando o sistema e ligando ao banco.' },
  // Só aparece na obra que tem robô (Luiz, 29/11/2026, quadro FlyNoAr); nas outras, o passo é pulado e some da tela.
  { id: 'robo', titulo: 'O robô na sua conta do Fly.io', sub: 'O funcionário dos fundos: trabalha sozinho, sem ninguém clicar.' },
  { id: 'github', titulo: 'Publicação só com a sua aprovação', sub: 'Mudança pedida depois só entra no ar quando você clicar em Colocar no ar.' },
  { id: 'teste', titulo: 'Teste de verdade no endereço', sub: 'O Atlas abre o sistema e confere que ele responde.' },
  { id: 'acesso', titulo: 'Seu acesso de dono', sub: 'O Atlas cria a sua conta no sistema com o seu e-mail.' },
  { id: 'celular', titulo: 'Pronto para instalar no celular', sub: 'Ícone, nome e o QR code para a equipe.' },
]

/** Os passos que a tela mostra: o do robô só na obra que tem robô (ou quando ele já andou). */
export function passosDaObra(estado: EstadoNoAr | null, comRobo = false) {
  const robo = estado?.passos.find((x) => x.id === 'robo')?.estado ?? 'falta'
  return PASSOS_NO_AR.filter((p) => p.id !== 'robo' || comRobo || robo === 'agora' || robo === 'feito' || robo === 'erro' || robo === 'atencao')
}

/** O que dizer quando um passo deu erro: o que houve + o que fazer, do tradutor único (explicar-trava.ts). */
/** Erros que são defeito da obra: a linha corrige pelo "Corrigir e continuar" (app/adaptadores/no-ar.cjs, CORRIGIVEIS). */
export const CORRIGIVEIS_NO_AR = ['supabase-migrations', 'supabase-funcoes', 'vercel-build', 'vercel-404', 'fly-build', 'teste-falhou', 'dono-nao-entra']

export function explicarErro(motivo: string): { frase: string; fazer: string; conta?: 'supabase' | 'vercel' | 'github' } {
  const x = explicarTrava(motivo)
  return { frase: x.houve, fazer: x.fazer, ...(x.conta ? { conta: x.conta } : {}) }
}

const esperaFalsa = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Simulação para o modo fixture: os passos andam sozinhos; o nome "ponto" está ocupado (para testar as sugestões). */
export function criarNoArFixture({ passoMs = 700, reprovar = false, noArCom = null }: { passoMs?: number; reprovar?: boolean; noArCom?: { pasta: string; endereco: string; novidade: boolean } | null } = {}): PonteNoAr {
  const estados = new Map<string, EstadoNoAr>()
  const equipeFixture = new Map<string, PessoaDaEquipe[]>()
  // A obra de exemplo não tem robô: o passo do Fly.io fica pulado (no fim da lista, para os índices dos outros não mudarem).
  const PASSOS_FIX = PASSOS_NO_AR.filter((p) => p.id !== 'robo')
  const ids = PASSOS_FIX.map((p) => p.id)
  const pulado = { id: 'robo' as const, estado: 'pulado' as const }
  const base = (nome: string | null): EstadoNoAr => ({ fase: 'parado', nome, passos: [...ids.map((id) => ({ id, estado: 'falta' as const })), pulado], achados: [], endereco: null, erro: null, avisos: [] })
  let reprova = reprovar
  let novidade = noArCom?.novidade ?? false
  if (noArCom) estados.set(noArCom.pasta, { ...base('ponto'), fase: 'noar', endereco: noArCom.endereco, passos: [...ids.map((id) => ({ id, estado: 'feito' as const })), pulado] })
  async function andar(pasta: string, desde = 0) {
    const e = estados.get(pasta)
    if (!e) return
    e.duracoes = e.duracoes ?? {}
    e.diario = e.diario ?? []
    for (let i = desde; i < ids.length; i++) {
      e.passos[i].estado = 'agora'
      const inicio = Date.now()
      const textos = ['Conferindo segurança e privacidade', 'Criando as tabelas', 'Enviando arquivos', 'Ligando ao repositório', 'Abrindo o endereço', 'Preparando o QR code']
      for (let k = 1; k <= 4; k++) {
        e.sub = { texto: `${textos[i]} · ${k} de 4`, pct: (k - 1) * 25, costume: null, inicio, noticia: Date.now() }
        await esperaFalsa(passoMs / 4)
      }
      e.sub = null
      e.duracoes[ids[i]] = Date.now() - inicio
      e.diario.push({ hora: new Date().toISOString(), texto: `${PASSOS_FIX[i].titulo}: pronto.` })
      if (i === 0 && reprova) { e.passos[0].estado = 'atencao'; e.fase = 'vistoria'; e.achados = ['Um funcionário conseguia ver o ponto de outro funcionário. Vai ficar cada um vendo só o seu.', 'Falta a página de privacidade (LGPD) no rodapé do app.']; return }
      e.passos[i].estado = 'feito'
    }
    e.fase = 'noar'
    e.endereco = `https://${e.nome}.vercel.app`
  }
  return {
    async sugerir(_pasta, obraNome, extra = 'ampla') {
      const b = obraNome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meu-sistema'
      const livres = [`${b}${extra}`, `${b}-equipe`, `${extra}-${b}`, `meu${b}-${extra}`]
      return { nome: livres[0], livres }
    },
    async nomeLivre(nome) { return /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(nome) ? (nome === 'ponto' ? 'ocupado' : 'livre') : 'invalido' },
    async iniciar(pasta, nome) {
      const e = { ...base(nome), fase: 'rodando' as FaseNoAr }
      estados.set(pasta, e)
      novidade = false
      void andar(pasta)
      return structuredClone(e)
    },
    async estado(pasta) { return structuredClone(estados.get(pasta) ?? base(null)) },
    async novidade(pasta) { return { temNovidade: estados.get(pasta)?.fase === 'noar' && novidade } },
    async definirSenha(pasta, senha) {
      if (senha.length < 8) throw new Error('senha-curta')
      const e = estados.get(pasta)
      if (e?.acesso) estados.set(pasta, { ...e, acesso: { ...e.acesso, senha: true } })
      return { ok: true as const }
    },
    async papeis() { return [{ id: 'dono', nome: 'Dono', descricao: 'vê e muda tudo' }, { id: 'equipe', nome: 'Funcionário', descricao: 'usa o dia a dia' }] },
    async pessoas(pasta) {
      const e = estados.get(pasta)
      const dono: PessoaDaEquipe = { id: '00000000-0000-0000-0000-000000000000', email: e?.acesso?.email ?? 'voce@empresa.com.br', nome: '', papel: 'dono', voce: true, bloqueado: false, trocarSenha: false }
      return [dono, ...(equipeFixture.get(pasta) ?? [])].map((x) => ({ ...x }))
    },
    async colocarPessoa(pasta, { nome, email, papel }) {
      if (!nome.trim() || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email.trim())) throw new Error('pessoa-invalida')
      const lista = equipeFixture.get(pasta) ?? []
      if (lista.some((x) => x.email === email.trim().toLowerCase())) throw new Error('pessoa-ja-existe')
      const id = `${String(lista.length + 1).padStart(8, '0')}-0000-0000-0000-000000000000`
      lista.push({ id, email: email.trim().toLowerCase(), nome: nome.trim(), papel, voce: false, bloqueado: false, trocarSenha: true })
      equipeFixture.set(pasta, lista)
      return { ok: true as const, id, senha: 'ponte-azul-farol-47' }
    },
    async novaSenha(pasta, id) {
      const p = (equipeFixture.get(pasta) ?? []).find((x) => x.id === id)
      if (p) p.trocarSenha = true
      return { ok: true as const, senha: 'trilha-verde-ilha-12' }
    },
    async tirarAcesso(pasta, id) {
      const p = (equipeFixture.get(pasta) ?? []).find((x) => x.id === id)
      if (!p) throw new Error('nao-pode-tirar-dono')
      p.bloqueado = true
      return { ok: true as const }
    },
    async corrigir(pasta) {
      const e = estados.get(pasta)
      if (!e) throw new Error('nada-para-corrigir')
      e.fase = 'corrigindo'; e.achados = []; reprova = false
      void esperaFalsa(passoMs * 2).then(() => { e.fase = 'rodando'; void andar(pasta, 0) })
      return structuredClone(e)
    },
  }
}

/** Sem adaptador: não finge que publicou. */
export const noArIndisponivel: PonteNoAr = {
  indisponivel: true,
  async sugerir() { return { nome: null, livres: [] } },
  async nomeLivre() { return 'incerto' },
  async iniciar() { throw new Error('indisponivel') },
  async estado() { return { fase: 'parado', nome: null, passos: PASSOS_NO_AR.map((p) => ({ id: p.id, estado: 'falta' })), achados: [], endereco: null, erro: null, avisos: [] } },
  async corrigir() { throw new Error('indisponivel') },
}
