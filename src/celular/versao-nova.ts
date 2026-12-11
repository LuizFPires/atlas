// Luiz, 11/12/2026 09h53: o app do celular sempre na versão mais nova. A página (index.html) nunca fica guardada (vite.config.ts),
// então abrir o app já traz a versão nova. Mas o iPhone às vezes "acorda" o app que estava em segundo plano sem recarregar: ao
// voltar para o app, confere a página publicada e, se o arquivo principal mudou, recarrega antes de a pessoa usar.

/** O arquivo principal (/assets/index-xxxx.js) citado numa página. */
export function scriptPrincipal(html: string): string | null {
  const m = /<script[^>]+type="module"[^>]+src="(\/assets\/[^"]+\.js)"/.exec(html) ?? /<script[^>]+src="(\/assets\/[^"]+\.js)"[^>]*type="module"/.exec(html)
  return m ? m[1] : null
}

export async function conferirVersaoNova({ atual, buscar, recarregar }: { atual: string | null; buscar: () => Promise<string>; recarregar: () => void }) {
  if (!atual) return
  let html: string
  try { html = await buscar() } catch { return }
  const publicado = scriptPrincipal(html)
  if (publicado && publicado !== atual) recarregar()
}

/** Liga a conferência ao voltar para o app (no máximo uma vez por minuto). Devolve o desligar. */
export function vigiarVersaoNova(janela: Window = window): () => void {
  const atual = (() => { const s = janela.document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]'); return s ? new URL(s.src, janela.location.href).pathname : null })()
  let ultima = 0
  const ver = () => {
    if (janela.document.visibilityState !== 'visible' || Date.now() - ultima < 60_000) return
    ultima = Date.now()
    void conferirVersaoNova({ atual, buscar: async () => (await fetch(`/?v=${Date.now()}`, { cache: 'no-store' })).text(), recarregar: () => janela.location.reload() })
  }
  janela.document.addEventListener('visibilitychange', ver)
  return () => janela.document.removeEventListener('visibilitychange', ver)
}
