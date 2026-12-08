// Melhoria no login (Luiz, 07/12/2026, caminho 2): o Atlas acha sozinho as obras que mandam LINK por e-mail para entrar ou
// criar a senha nova (o link chega vencido: Guilherme) e oferece trocar por código de 6 números, com o pedido já escrito.
export interface EstadoMelhoriaLogin { mostrar: boolean; texto?: string }
export interface PonteMelhoria {
  login(pasta: string): Promise<EstadoMelhoriaLogin>
  dispensarLogin(pasta: string): Promise<{ ok: true }>
}
export const TEXTO_MELHORIA_EXEMPLO = 'Melhoria no login: hoje o sistema manda um link por e-mail para entrar e para criar a senha nova, e esse link pode chegar vencido (o antivírus do e-mail gasta o link antes) ou não abrir em outro aparelho. Troque o link por um código de 6 números que chega no e-mail e a pessoa digita na tela de entrada. Vale para entrar, para o "esqueci a senha" e para confirmar o cadastro.'
export function criarMelhoriaFixture(mostrar = true): PonteMelhoria & { dispensadas: string[] } {
  const dispensadas: string[] = []
  return {
    dispensadas,
    async login(pasta) { return mostrar && !dispensadas.includes(pasta) ? { mostrar: true, texto: TEXTO_MELHORIA_EXEMPLO } : { mostrar: false } },
    async dispensarLogin(pasta) { dispensadas.push(pasta); return { ok: true } },
  }
}
