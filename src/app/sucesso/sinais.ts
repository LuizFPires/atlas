// Agente de sucesso, parte 2 (Luiz, 27/12/2026 19h51: "ficar ali monitorando o tempo todo para entender onde o usuário travou").
// Este arquivo só PERCEBE: olha a tela por regra fixa, de graça, o tempo todo. Quem entende o motivo é o Claude (agente-sucesso.cjs).
// Nada do que a pessoa digita entra aqui: só qual tela é, o que está escrito nela e se ela anda.

export type TipoSinal = 'erro-repetido' | 'erro-parado' | 'clique-sem-efeito' | 'vai-e-volta' | 'parado' | 'espera-longa' | 'ronda'
/** 'passo': a tela espera a pessoa fazer algo; 'espera': o Atlas trabalha e ela acompanha; 'livre': telas de olhar. */
export type PapelDaTela = 'passo' | 'espera' | 'livre'
export type Nivel = 'sempre' | 'sinais'
export interface Sinal { tipo: TipoSinal; tela: string; detalhe?: string }
export interface Observacao {
  agora: number
  tela: string
  papel: PapelDaTela
  /** O aviso de erro à vista ('' = nenhum). */
  alerta: string
  /** Tudo o que está escrito na tela. */
  conteudo: string
  /** Quando a pessoa mexeu pela última vez (mouse, toque ou teclado). */
  interagiu: number
  /** 'sempre': além dos sinais, o Claude olha de tempos em tempos. */
  nivel?: Nivel
}

export const MIN = 60_000
export const LIMITES = { erroParado: 45_000, parado: 3 * MIN, espera: 8 * MIN, voltas: 5 * MIN, cliques: 45_000, repetir: 20 * MIN, entre: 3 * MIN, silencio: 60 * MIN, ronda: 20 * MIN, emUso: 10 * MIN }

/** Relógios e contagens mudam sozinhos: não contam como "a tela andou". A porcentagem conta. */
export const semRelogio = (t: string) => t.replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, '').replace(/\bhá \d+ (s|seg\w*|min\w*|h|horas?)\b/gi, '').replace(/~?\d+ ?(s|seg\w*|min\w*)\b/gi, '').replace(/\s+/g, ' ').trim()

export function criarSentinela() {
  let tela = ''
  let entradas: { tela: string; em: number }[] = []
  let conteudo = ''
  let mudouEm = 0
  let alerta = ''
  let alertaDesde = 0
  const vezesDoAlerta = new Map<string, number>()
  let cliques: { rotulo: string; em: number; conteudo: string }[] = []
  const jaFoi = new Map<string, number>()
  const calada = new Map<string, number>()
  let ultimo = -Infinity
  let paradoAvisado = -1 // a interação que já rendeu um "parado": quem saiu de perto não gasta de novo
  let rondaEm = 0
  let conteudoDaRonda = ''

  const soltar = (agora: number, tipo: TipoSinal, detalhe?: string): Sinal | null => {
    const chave = `${tela}|${tipo}`
    if ((calada.get(tela) ?? 0) > agora) return null
    if (agora - (jaFoi.get(chave) ?? -Infinity) < LIMITES.repetir) return null
    if (agora - ultimo < LIMITES.entre) return null
    jaFoi.set(chave, agora); ultimo = agora
    return { tipo, tela, ...(detalhe ? { detalhe } : {}) }
  }

  return {
    observar(o: Observacao): Sinal | null {
      const agora = o.agora
      const visto = semRelogio(o.conteudo)
      if (!rondaEm) rondaEm = agora
      if (o.tela !== tela) {
        tela = o.tela; cliques = []; conteudo = visto; mudouEm = agora; alerta = ''
        entradas = [...entradas.filter((e) => agora - e.em <= LIMITES.voltas), { tela, em: agora }]
        if (o.papel !== 'livre' && entradas.filter((e) => e.tela === tela).length >= 3) { const s = soltar(agora, 'vai-e-volta'); if (s) return s }
      }
      if (visto !== conteudo) { conteudo = visto; mudouEm = agora }
      const erro = semRelogio(o.alerta).slice(0, 300)
      if (erro !== alerta) {
        alerta = erro; alertaDesde = agora
        if (erro) {
          const n = (vezesDoAlerta.get(erro) ?? 0) + 1
          vezesDoAlerta.set(erro, n)
          if (n >= 2) { const s = soltar(agora, 'erro-repetido', erro); if (s) return s }
        }
      } else if (erro && agora - alertaDesde >= LIMITES.erroParado) { const s = soltar(agora, 'erro-parado', erro); if (s) return s }
      const quieto = agora - Math.max(mudouEm, o.interagiu)
      if (o.papel === 'passo' && quieto >= LIMITES.parado && paradoAvisado !== o.interagiu) { const s = soltar(agora, 'parado'); if (s) { paradoAvisado = o.interagiu; return s } }
      if (o.papel === 'espera' && agora - mudouEm >= LIMITES.espera) { const s = soltar(agora, 'espera-longa'); if (s) return s }
      // O Claude olhando de tempos em tempos, só com a pessoa usando o Atlas e com algo diferente na tela.
      if (o.nivel === 'sempre' && agora - rondaEm >= LIMITES.ronda && agora - o.interagiu <= LIMITES.emUso && visto !== conteudoDaRonda) {
        const s = soltar(agora, 'ronda')
        if (s) { rondaEm = agora; conteudoDaRonda = visto; return s }
      }
      return null
    },
    /** A pessoa tocou num botão. Três vezes no mesmo, sem a tela mudar: ele não está funcionando para ela. */
    clicou(rotulo: string, agora: number): Sinal | null {
      const r = rotulo.replace(/\s+/g, ' ').trim().slice(0, 60)
      if (!r) return null
      cliques = [...cliques.filter((c) => agora - c.em <= LIMITES.cliques), { rotulo: r, em: agora, conteudo }]
      const iguais = cliques.filter((c) => c.rotulo === r && c.conteudo === conteudo)
      if (iguais.length < 3) return null
      const s = soltar(agora, 'clique-sem-efeito', r)
      if (s) cliques = []
      return s
    },
    /** "Agora não": esta tela fica uma hora sem aviso. */
    calar(agora: number) { calada.set(tela, agora + LIMITES.silencio) },
  }
}
