import { criarAcumulador } from './voz-pcm'
import { marcarLenta, registrarPassada, vozLenta } from './voz-ritmo'
// Motor de voz do Atlas. Dois caminhos:
//  - Site (navegador comum): reconhecimento de fala do próprio navegador (voz.ts).
//  - Atlas instalado (Electron): o reconhecimento do navegador NÃO funciona dentro de apps Electron (erro "network"),
//    então o Atlas grava o áudio e transcreve NO COMPUTADOR com o Whisper (decisão do Luiz em 22/11/2026): sem custo
//    por uso, o áudio não sai do computador e funciona sem internet depois da primeira vez (o modelo é baixado uma vez).
// O estado (preparando/ouvindo/escrevendo/erro) é um só para o app inteiro: <StatusVoz/> mostra para o cliente.

export type FaseVoz = 'livre' | 'preparando' | 'ouvindo' | 'escrevendo' | 'erro'
export interface EstadoVoz { fase: FaseVoz; /** 0..100 enquanto baixa o modelo na primeira vez. */ progresso?: number; recado?: string; /** Enquanto ouve: rascunho ao vivo do trecho ainda não confirmado (modelo rápido). */ rascunho?: string; /** Escrevendo: segundos de fala já escritos e o total (progresso de verdade, 02/12/2026). */ escrito?: { feitos: number; total: number } }

let estado: EstadoVoz = { fase: 'livre' }
const ouvintes = new Set<() => void>()
export const estadoVoz = () => estado
export function assinarVoz(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f) } }
export function definirEstadoVoz(e: EstadoVoz) { estado = e; ouvintes.forEach((f) => f()) }

export const RECADO_SEM_MICROFONE = 'Não consegui usar o microfone. Confira se ele está ligado e se o Windows deixa o Atlas usar o microfone (Configurações > Privacidade > Microfone).'
export const RECADO_SEM_SOM = 'O microfone não mandou som. Confira no Windows qual microfone está ligado (Configurações > Sistema > Som > Entrada) e fale um pouco mais perto.'
/** Mac (revisão Mac x Windows, 28/11/2026): o caminho certo nos Ajustes do Sistema. */
const ehMacAqui = (): boolean => typeof window !== 'undefined' && (window as unknown as { atlasDesktop?: { plataforma?: string } }).atlasDesktop?.plataforma === 'mac'
export const recadoSemMicrofone = (): string => (ehMacAqui()
  ? 'Não consegui usar o microfone. Abra Ajustes do Sistema > Privacidade e Segurança > Microfone e ligue o Atlas. Depois feche e abra o Atlas.'
  : RECADO_SEM_MICROFONE)
export const recadoSemSom = (): string => (ehMacAqui()
  ? 'O microfone não mandou som. Confira em Ajustes do Sistema > Som > Entrada qual microfone está ligado e fale um pouco mais perto.'
  : RECADO_SEM_SOM)
export const RECADO_NAO_ENTENDI = 'Não consegui entender o que você falou. Fale um pouco mais perto do microfone e tente de novo, ou digite no campo.'
/** Pico abaixo disto = silêncio (o microfone não mandou som de verdade). */
export const PICO_SILENCIO = 0.003
export const soSilencio = (a: Float32Array) => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i]) >= PICO_SILENCIO) return false; return true }
export const RECADO_NAO_ESCREVI = 'Não consegui escrever o que você falou. Tente de novo, ou digite no campo.'

/** Quem transcreve: o Whisper no computador (padrão) ou um falso nos testes. */
export interface Transcritor {
  preparar(onProgresso: (pct: number) => void): Promise<void>
  transcrever(audio16k: Float32Array): Promise<string>
}
/** Gravação em andamento: `parar` devolve o áudio em 16 kHz, mono. */
export interface Gravacao {
  parar(): Promise<Float32Array>
  cancelar(): void
  /** O áudio gravado até agora, sem parar (para ir transcrevendo em partes). */
  parcial?(): Promise<Float32Array>
}

let transcritor: Transcritor | null = null
let rapido: Transcritor | null | undefined
let gravador: () => Promise<Gravacao> = gravarDoMicrofone
let forcarWhisper = false
let agoraMs: () => number = () => Date.now()
/** Cria de novo o Whisper bom (depois de marcar o computador como lento, o Worker novo já nasce no modo leve). */
let recriarBom: () => Transcritor = () => criarTranscritorWhisper(MODELO_BOM)
/** Só para testes: troca o transcritor/gravador e liga o caminho do Atlas instalado. */
export function usarMotorDeVoz(t: Transcritor | null, g?: () => Promise<Gravacao>, o: { forcar?: boolean; rapido?: Transcritor | null; relogio?: () => number; recriarBom?: () => Transcritor } = {}) {
  agoraMs = o.relogio ?? (() => Date.now())
  recriarBom = o.recriarBom ?? (() => criarTranscritorWhisper(MODELO_BOM))
  transcritor = t
  rapido = t ? (o.rapido ?? null) : undefined // nos testes, sem `rapido` não há rascunho
  gravador = g ?? gravarDoMicrofone
  if (o.forcar !== undefined) forcarWhisper = o.forcar
  vozAntes = null
  definirEstadoVoz({ fase: 'livre' })
}

/** Dentro do Atlas instalado (Electron) o reconhecimento do navegador não funciona: usa o Whisper. */
export const noAtlasInstalado = () => forcarWhisper || (typeof navigator !== 'undefined' && /\bElectron\//.test(navigator.userAgent))

export const gravacaoSuportada = () =>
  typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

export function transcritorAtual(): Transcritor {
  if (!transcritor) transcritor = criarTranscritorWhisper(MODELO_BOM) // o Worker escolhe: grande com placa, small sem (voz-modelo.ts)
  return transcritor
}
/** Whisper pequeno e rápido, só para o rascunho ao vivo (a pessoa vê as palavras quase na hora; o bom corrige depois). */
export function transcritorRapido(): Transcritor | null {
  if (rapido === undefined) rapido = criarTranscritorWhisper(MODELO_RAPIDO)
  return rapido
}
export const iniciarGravacao = () => gravador()

/** Luiz (28/11/2026): "melhor demorar um pouco mais na instalação do que o usuário esperar a voz no meio do uso". Prepara os dois
 *  modelos (o bom e o rápido) ANTES de alguém apertar o microfone: na instalação (com a barra) e, depois, a cada abertura do
 *  Atlas, em segundo plano (vindo do disco é rápido). Sem aviso "Preparando a voz": quem mostra o progresso é quem chamou.
 *  Fora do Atlas instalado não há o que preparar. Falha não trava nada: o microfone tenta de novo quando for usado. */
let vozAntes: Promise<void> | null = null
export function prepararVozAntes(onPct: (pct: number) => void = () => {}): Promise<void> {
  if (!noAtlasInstalado()) { onPct(100); return Promise.resolve() }
  const pcts = [0, 0]
  const avisar = () => onPct(Math.round((pcts[0] * 0.85 + pcts[1] * 0.15)))
  const r = transcritorRapido()
  vozAntes ??= Promise.all([
    transcritorAtual().preparar((p) => { pcts[0] = p; avisar() }).then(() => { pcts[0] = 100; avisar() }),
    r ? r.preparar((p) => { pcts[1] = p; avisar() }).then(() => { pcts[1] = 100; avisar() }) : Promise.resolve().then(() => { pcts[1] = 100; avisar() }),
  ]).then(() => medirVelocidade()).catch((e) => { vozAntes = null; throw e })
  return vozAntes
}

/** Caso do Elias (02/12/2026): mede o Whisper bom com 6 s de áudio de teste logo depois de preparar. Se ele levar mais que 4,5 s
 *  (não acompanha a fala), o computador fica marcado como lento e o modelo leve é preparado agora, antes do primeiro microfone. */
export const LIMITE_TESTE_MS = 4500
async function medirVelocidade(): Promise<void> {
  if (vozLenta()) return
  const amostra = Float32Array.from({ length: 6 * 16000 }, (_, i) => Math.sin(i / 7) * 0.2 * Math.sin(i / 4000))
  const t0 = agoraMs()
  try { await transcritorAtual().transcrever(amostra) } catch { return }
  if (agoraMs() - t0 <= LIMITE_TESTE_MS) return
  marcarLenta()
  transcritor = recriarBom()
  await transcritor.preparar(() => {}).catch(() => {})
}

/** Grava do microfone direto em números (16 kHz mono, o formato do Whisper), sem decodificar arquivo: pegar o trecho de agora é
 *  só copiar o que já chegou (voz-pcm.ts). */
async function gravarDoMicrofone(): Promise<Gravacao> {
  const fluxo = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
  const ctx = new AudioContext()
  // Sem gesto recente (ex.: a Ajuda abrindo já ouvindo), o Chromium pode criar o áudio "suspenso": nada chega e a fala some.
  if (ctx.state === 'suspended') await ctx.resume().catch(() => {})
  const fonte = ctx.createMediaStreamSource(fluxo)
  // ScriptProcessor: simples e presente em todo Chromium; 4096 amostras ≈ 85 ms a 48 kHz.
  const proc = ctx.createScriptProcessor(4096, 1, 1)
  const acc = criarAcumulador(ctx.sampleRate)
  proc.onaudioprocess = (e) => { acc.somar(e.inputBuffer.getChannelData(0)) }
  fonte.connect(proc)
  proc.connect(ctx.destination) // sem isso o Chromium não chama onaudioprocess (a saída é silêncio)
  const desligar = () => {
    try { proc.disconnect(); fonte.disconnect() } catch { /* já desligado */ }
    fluxo.getTracks().forEach((t) => t.stop())
    void ctx.close().catch(() => {})
  }
  return {
    cancelar: desligar,
    parcial: async () => acc.tudo(),
    parar: async () => { const tudo = acc.tudo(); desligar(); return tudo },
  }
}

/** Whisper num Worker (não trava a tela). O modelo é baixado uma vez e fica guardado no computador. */
/** Modelos: o bom confirma o texto; o rápido (base) desenha o rascunho ao vivo. Cada um no seu Worker (não disputam fila). */
export const MODELO_BOM = 'onnx-community/whisper-small'
export const MODELO_RAPIDO = 'onnx-community/whisper-tiny'

function criarTranscritorWhisper(modelo: string = MODELO_BOM): Transcritor {
  let worker: Worker | null = null
  let pronto: Promise<void> | null = null
  let seq = 0
  const pendentes = new Map<number, { ok: (t: string) => void; erro: (e: Error) => void }>()
  let aoProgresso: (pct: number) => void = () => {}
  // "Lento" é lido uma vez, quando o Worker nasce: no meio do uso o modelo não troca (nada de baixar outro modelo na hora).
  let lenta = false
  const obter = () => {
    if (worker) return worker
    lenta = modelo === MODELO_BOM && vozLenta()
    worker = new Worker(new URL('./voz-whisper.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (ev: MessageEvent) => {
      const m = ev.data as { tipo: string; id?: number; texto?: string; pct?: number; erro?: string }
      if (m.tipo === 'progresso' && typeof m.pct === 'number') aoProgresso(m.pct)
      if ((m.tipo === 'texto' || m.tipo === 'erro') && typeof m.id === 'number') {
        const p = pendentes.get(m.id)
        pendentes.delete(m.id)
        if (m.tipo === 'texto') p?.ok(m.texto ?? '')
        else p?.erro(new Error(m.erro ?? 'whisper'))
      }
    }
    return worker
  }
  const pedir = (msg: Record<string, unknown>, transferir: Transferable[] = []) => new Promise<string>((ok, erro) => {
    const id = ++seq
    pendentes.set(id, { ok, erro })
    // M31: quem comprou em inglês fala em inglês (o app marca o idioma em <html lang>).
    const idioma = typeof document !== 'undefined' && document.documentElement.lang.startsWith('en') ? 'en' : 'pt'
    obter().postMessage({ ...msg, id, modelo, lenta, idioma }, transferir)
  })
  return {
    preparar(onProgresso) {
      aoProgresso = onProgresso
      if (!pronto) pronto = pedir({ tipo: 'preparar' }).then(() => undefined).catch((e) => { pronto = null; throw e })
      return pronto
    },
    transcrever: (audio) => {
      const t0 = Date.now()
      const p = pedir({ tipo: 'transcrever', audio }, [audio.buffer])
      if (modelo === MODELO_BOM) void p.then(() => registrarPassada(Date.now() - t0)).catch(() => {})
      return p
    },
  }
}
