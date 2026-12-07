// M96 — Porta entre a tela e a nuvem do GitHub (07/12/2026). Tela 1 do protótipo aprovado (docs/prototipos/nuvem-da-obra).
// O jeito de trabalhar do dono: "computador" (a obra espera o computador ligar) ou "nuvem" (desligado, a obra segue na nuvem do
// GitHub dele). A chave do Claude nunca passa pela tela: o adaptador real (app/adaptadores/nuvem.cjs) a guarda no cofre do computador.

export type JeitoDeTrabalhar = 'computador' | 'nuvem'
export interface ConfigNuvem { escolha: JeitoDeTrabalhar | null; ligada: boolean; claudeAutorizado: boolean }
export interface AppNoGithub { app_instalado: boolean; instalar_url?: string }

export interface PonteNuvem {
  config(): Promise<ConfigNuvem>
  escolher(escolha: JeitoDeTrabalhar): Promise<ConfigNuvem>
  /** Login oficial do Claude Code (`claude setup-token`): abre o navegador e espera o clique em Autorizar. */
  autorizarClaude(): Promise<boolean>
  /** null = não dá para saber agora (GitHub não ligado no computador ou servidor sem o app configurado). */
  app(): Promise<AppNoGithub | null>
  /** Abre a página do GitHub para instalar o app do Atlas na conta do dono. */
  instalarApp(): Promise<void>
}

export function criarNuvemFixture(inicio: Partial<ConfigNuvem> = {}, { appInstalado = false } = {}): PonteNuvem & { appInstalado: boolean } {
  let c: ConfigNuvem = { escolha: null, ligada: false, claudeAutorizado: false, ...inicio }
  const f = {
    appInstalado,
    async config() { return { ...c } },
    async escolher(e: JeitoDeTrabalhar) { c = { ...c, escolha: e, ligada: e === 'nuvem', claudeAutorizado: e === 'nuvem' ? c.claudeAutorizado : false }; return { ...c } },
    async autorizarClaude() { c = { ...c, claudeAutorizado: true }; return true },
    async app() { return { app_instalado: f.appInstalado, instalar_url: 'https://github.com/apps/atlas-ia/installations/new' } },
    async instalarApp() { f.appInstalado = true },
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
