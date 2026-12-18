// M96 — Porta entre a tela e a nuvem do GitHub (07/12/2026). Tela 1 do protótipo aprovado (docs/prototipos/nuvem-da-obra).
// O jeito de trabalhar do dono: "computador" (a obra espera o computador ligar) ou "nuvem" (desligado, a obra segue na nuvem do
// GitHub dele). A chave do Claude nunca passa pela tela: o adaptador real (app/adaptadores/nuvem.cjs) a guarda no cofre do computador.

export type JeitoDeTrabalhar = 'computador' | 'nuvem'
export interface ConfigNuvem {
  escolha: JeitoDeTrabalhar | null; ligada: boolean; claudeAutorizado: boolean
  /** Colocar no ar pela nuvem (Luiz, 11/12/2026): o dono liberou guardar as chaves da Vercel e do Supabase no cofre do GitHub. */
  noar?: boolean
  /** Já respondeu (Liberar ou Agora não): o aviso não aparece de novo. */
  noarPerguntado?: boolean
}
export interface AppNoGithub { app_instalado: boolean; instalar_url?: string }
/** Partes 6 a 9: saldo dos minutos grátis do GitHub do dono (o computador conta; estimado = somado pelas máquinas das obras). */
export interface MinutosGithub { total: number; sobrando: number; renova: string | null; estimado: boolean }
/** Onde a obra está agora (computador, nuvem ou ninguém), se a nuvem está devolvendo e o "só com o computador ligado". */
export interface NuvemDaObra { com: JeitoDeTrabalhar | null; devolvendo: boolean; minutos: MinutosGithub | null; pausada: boolean }

export interface PonteNuvem {
  config(): Promise<ConfigNuvem>
  escolher(escolha: JeitoDeTrabalhar): Promise<ConfigNuvem>
  /** Login oficial do Claude Code (`claude setup-token`): abre o navegador e espera o clique em Autorizar. */
  autorizarClaude(): Promise<boolean>
  /** null = não dá para saber agora (GitHub não ligado no computador ou servidor sem o app configurado). */
  app(): Promise<AppNoGithub | null>
  /** Abre a página do GitHub para instalar o app do Atlas na conta do dono. */
  instalarApp(): Promise<void>
  /** null = esta obra não está na nuvem (ou a nuvem está desligada neste computador). */
  obra?(pasta: string): Promise<NuvemDaObra | null>
  /** "Só com o computador ligado" (computador) ou "computador e nuvem" (nuvem). Não esquece o Claude. */
  jeito?(valor: JeitoDeTrabalhar): Promise<ConfigNuvem & { pausada?: boolean }>
  /** "Liberar" (true) ou "Agora não" (false) o colocar no ar pela nuvem (as chaves vão do computador ao cofre do GitHub). */
  liberarNoAr?(sim: boolean): Promise<ConfigNuvem>
  /** Luiz (18/12/2026, obra APV do João): em que pé está a ligação desta obra com a nuvem (e o que falta). */
  ligacao?(pasta: string): Promise<LigacaoNuvem>
  /** Tenta ligar agora (sem esperar os 5 minutos) e devolve a situação nova. */
  ligarAgora?(pasta: string): Promise<LigacaoNuvem>
}

export type SituacaoLigacao = 'so-computador' | 'ligada' | 'sem-github' | 'sem-claude' | 'sem-app' | 'ligando' | 'falhou'
export interface LigacaoNuvem { situacao: SituacaoLigacao; erro?: string }

export function criarNuvemFixture(inicio: Partial<ConfigNuvem> = {}, { appInstalado = false } = {}): PonteNuvem & { appInstalado: boolean; pausada: boolean } {
  let c: ConfigNuvem = { escolha: null, ligada: false, claudeAutorizado: false, ...inicio }
  const f = {
    appInstalado,
    async config() { return { ...c } },
    async escolher(e: JeitoDeTrabalhar) { c = { ...c, escolha: e, ligada: e === 'nuvem', claudeAutorizado: e === 'nuvem' ? c.claudeAutorizado : false }; return { ...c } },
    async autorizarClaude() { c = { ...c, claudeAutorizado: true }; return true },
    async app() { return { app_instalado: f.appInstalado, instalar_url: 'https://github.com/apps/atlas-ia/installations/new' } },
    async instalarApp() { f.appInstalado = true },
    pausada: false,
    async obra() { return c.ligada ? { com: 'computador' as const, devolvendo: false, minutos: { total: 2000, sobrando: 1420, renova: '2027-01-01', estimado: false }, pausada: f.pausada } : null },
    async jeito(v: JeitoDeTrabalhar) { f.pausada = v === 'computador'; return { ...c, pausada: f.pausada } },
    async liberarNoAr(sim: boolean) { c = { ...c, ...(sim ? { noar: true } : { noar: undefined }), noarPerguntado: true }; return { ...c } },
  }
  return f
}

/** Sem adaptador real e fora do modo fixture: não finge que a nuvem existe. */
export const nuvemIndisponivel: PonteNuvem = {
  config: async () => ({ escolha: null, ligada: false, claudeAutorizado: false }),
  escolher: () => Promise.reject(new Error('nuvem-app-indisponivel')),
  autorizarClaude: () => Promise.reject(new Error('nuvem-app-indisponivel')),
  app: async () => null,
  instalarApp: () => Promise.reject(new Error('nuvem-app-indisponivel')),
}
