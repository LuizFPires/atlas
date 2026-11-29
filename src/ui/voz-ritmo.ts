// Ritmo da voz neste computador (Luiz, 29/11/2026: "levando mais que o normal"). Cada passada do Whisper bom é medida; se a média
// das últimas 3 passar de 3,5 s, o computador fica marcado como "lento" (guardado) e, da próxima vez que a voz carregar, o
// texto confirmado usa o modelo mais leve (voz-modelo.ts). Uma passada lenta só (a 1ª, que ainda carrega o modelo) não marca.
const CHAVE = 'atlas.voz.lenta'
const LIMITE_MS = 3500
let ultimas: number[] = []

const ler = (): boolean => { try { return localStorage.getItem(CHAVE) === '1' } catch { return false } }

export function registrarPassada(ms: number) {
  ultimas = [...ultimas, ms].slice(-3)
  if (ultimas.length === 3 && ultimas.reduce((a, b) => a + b, 0) / 3 > LIMITE_MS) {
    try { localStorage.setItem(CHAVE, '1') } catch { /* sem armazenamento: só vale nesta abertura */ }
    lentaAqui = true
  }
}
let lentaAqui = false
export const vozLenta = (): boolean => lentaAqui || ler()
/** Só para testes. */
export function esquecerRitmo() { ultimas = []; lentaAqui = false; try { localStorage.removeItem(CHAVE) } catch { /* nada */ } }
