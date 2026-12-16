import { useEffect, useRef, useState } from 'react'
import { Botao } from '../ui'
import { textoDaTrava } from './explicar-trava'
import type { EstiloProposto, PonteEstilo } from './ponte-estilo'
import { corValida, cor6, harmonias, trioDoTema, type Trio } from './jeitos/cores'
import { estiloDoJeito, JEITOS, limparFrases, PASSOS, telasDoComputador, telasParaGuardar } from './jeitos/jeitos'
import { FRASES } from './jeitos/moldes'
import { TelaJeito } from './jeitos/TelaJeito'
import { temaValido, type TemaArte } from './jeitos/arte'
import './escolher-jeito.css'

interface Props {
  obra: { nome: string; pasta: string }
  estilo: PonteEstilo
  /** O jeito e as cores já estão no design system da obra. */
  onGuardado: (r: { estilo: EstiloProposto; caminho: string }) => void
  /** Nenhum dos 10 agradou: segue pelo caminho da referência. */
  onReferencia: () => void
  onConectarClaude?: () => void
}

// Luiz (16/12/2026): a barra anda pelo tempo de verdade (≈2 min) e nunca chega a 100% antes das telas ficarem prontas.
const ETAPAS: [number, string][] = [[0, 'Lendo a sua ideia'], [20, 'Desenhando as telas do celular'], [55, 'Desenhando as telas do computador'], [95, 'Montando os 10 jeitos de usar']]
const DEMORA = 150
/** Quanto da barra mostrar depois de `s` segundos: sobe rápido no começo, desacelera e para antes de 95%. */
export const avancoDaEspera = (s: number) => Math.round(95 * (1 - Math.exp(-Math.max(0, s) / 75)))
const PARTES = [
  { q: 'a', pct: '60%', nome: 'fundo', de: 'Fundo das telas e áreas grandes' },
  { q: 'b', pct: '30%', nome: 'apoio', de: 'Menus, faixas e fundos suaves' },
  { q: 'c', pct: '10%', nome: 'destaque', de: 'Botões e o que precisa chamar atenção' },
] as const
const SEM_CLAUDE = 'O Claude ainda não está conectado neste computador. É ele quem escreve as telas com as palavras da sua ideia. Enquanto isso, elas aparecem com o exemplo de uma barbearia: o jeito e as cores valem igual.'
const SEM_FRASES = 'Não consegui escrever as telas com as palavras da sua ideia agora. Elas aparecem com o exemplo de uma barbearia: o jeito e as cores valem igual.'

const Seta = ({ para }: { para: 'e' | 'd' }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={para === 'e' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} /></svg>
)

/** Etapa do visual (Luiz, 12/12/2026): o cliente escolhe um dos 10 jeitos de usar, já com as telas da ideia dele. */
export function EscolherJeito({ obra, estilo, onGuardado, onReferencia, onConectarClaude }: Props) {
  const [frases, setFrases] = useState<readonly string[] | null>(null)
  const [aviso, setAviso] = useState('')
  // O assunto das imagens: o que o Claude escolheu; no exemplo da barbearia (sem Claude), a barbearia.
  const [tema, setTema] = useState<TemaArte>('geral')
  const [espera, setEspera] = useState(0)
  const [passou, setPassou] = useState(false)
  const [pag, setPag] = useState(0)
  const [vista, setVista] = useState<'celular' | 'computador'>('celular')
  const [cores, setCores] = useState<Record<number, Trio>>({})
  const [parte, setParte] = useState<'a' | 'b' | 'c' | null>(null)
  const [codigo, setCodigo] = useState('')
  const [escolhido, setEscolhido] = useState<number | null>(null)
  const [ampliada, setAmpliada] = useState<number | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [erro, setErro] = useState('')
  // As 5 telas do celular (e as 3 do computador) cabem lado a lado: o tamanho acompanha a largura do palco.
  const palco = useRef<HTMLDivElement>(null)
  const [vao, setVao] = useState(0)

  useEffect(() => {
    let vivo = true
    estilo.adaptarFrases(obra.pasta, FRASES)
      .then((r) => { if (!vivo) return; const lista = Array.isArray(r) ? r : r?.frases; const limpas = limparFrases(lista); setTema(limpas.every((x, i) => x === FRASES[i]) ? 'barbearia' : temaValido(Array.isArray(r) ? undefined : r?.tema)); setFrases(limpas) })
      .catch((e: unknown) => {
        if (!vivo) return
        const c = e instanceof Error ? e.message : ''
        setAviso(c === 'claude-nao-logado' || c === 'claude-nao-instalado' ? SEM_CLAUDE : SEM_FRASES)
        setTema('barbearia')
        setFrases(FRASES)
      })
    return () => { vivo = false }
  }, [estilo, obra.pasta])

  // Enquanto espera, conta os segundos de verdade: a frase e a barra seguem o tempo que o Claude costuma levar.
  useEffect(() => {
    if (frases) return
    const inicio = Date.now()
    const t = setInterval(() => setEspera(Math.floor((Date.now() - inicio) / 1000)), 1000)
    return () => clearInterval(t)
  }, [frases])

  const pronto = frases !== null
  useEffect(() => {
    const el = palco.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const medir = () => setVao(el.clientWidth)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [pronto])

  if (!frases) {
    return (
      <div className="at-jeitos">
        <div className="at-jeitos__espera" role="status">
          <b>Pensando em algumas telas para você escolher…</b>
          <span>{ETAPAS.filter(([t]) => espera >= t).at(-1)![1]}</span>
          <span className="at-jeitos__trilho" role="progressbar" aria-label="Montando as telas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={avancoDaEspera(espera)}><i style={{ width: `${avancoDaEspera(espera)}%` }} /></span>
          <span>{espera >= DEMORA ? 'Está levando um pouco mais que o normal. Já está quase: as telas aparecem aqui sozinhas.' : 'O Atlas monta as suas telas em 10 jeitos diferentes de usar. Leva cerca de 2 minutos.'}</span>
        </div>
      </div>
    )
  }

  const jeito = JEITOS[pag]
  const trio = cores[jeito.k] ?? null
  const doJeito = trioDoTema(jeito.tema)
  const atual = trio ?? doJeito
  const sugestoes = harmonias(atual.c)
  const igual = (x: Trio) => !!trio && cor6(x.a) === cor6(trio.a) && cor6(x.b) === cor6(trio.b) && cor6(x.c) === cor6(trio.c)
  const usar = (t: Trio | null) => { setCores((c) => { const n = { ...c }; if (t) n[jeito.k] = { a: t.a, b: t.b, c: t.c }; else delete n[jeito.k]; return n }); setEscolhido(null) }
  const irPara = (n: number) => { setPassou(true); setPag(Math.max(0, Math.min(JEITOS.length - 1, n))); setParte(null); setAmpliada(null); setErro('') }
  const abrirParte = (q: 'a' | 'b' | 'c') => { setParte(parte === q ? null : q); setCodigo(atual[q].toUpperCase()) }
  const trocarCor = (q: 'a' | 'b' | 'c', valor: string) => {
    setCodigo(valor)
    const v = valor.trim().startsWith('#') ? valor.trim() : `#${valor.trim()}`
    if (/^#[0-9a-f]{6}$/i.test(v) && corValida(v)) usar({ ...atual, [q]: cor6(v) })
  }
  const nomesComputador = telasDoComputador(frases)
  const cabe = (n: number, borda: number, min: number, max: number, padrao: number) => (vao ? Math.max(min, Math.min(max, Math.floor((vao - 40 - (n - 1) * 18) / n) - borda)) : padrao)
  const largCelular = cabe(5, 12, 150, 236, 236)
  const largComputador = cabe(3, 0, 280, 420, 400)

  const guardar = async () => {
    setErro('')
    setGuardando(true)
    try {
      const doEstilo = estiloDoJeito(jeito, trio)
      const { caminho } = await estilo.materializar(obra.pasta, { tipo: 'jeito', jeito: { k: jeito.k }, estilo: doEstilo, telas: telasParaGuardar(jeito, frases, trio, tema) })
      onGuardado({ estilo: { ...doEstilo, id: `jeito-${jeito.k}` }, caminho })
    } catch (e) { setErro(textoDaTrava(e, 'Não consegui guardar o visual na pasta da obra. Sua escolha continua aqui.')) }
    finally { setGuardando(false) }
  }

  const mini = (t: Trio, rotulo: string, on: boolean, aoTocar: () => void) => (
    <button key={rotulo} type="button" className={`at-jeitos__par${on ? ' at-jeitos__par--on' : ''}`} aria-label={rotulo} aria-pressed={on} title={rotulo} onClick={aoTocar}>
      <i style={{ flex: 6, background: t.a }} /><i style={{ flex: 3, background: t.b }} /><i style={{ flex: 1, background: t.c }} />
    </button>
  )

  return (
    <div className="at-jeitos">
      <div className="at-jeitos__topo">
        <button type="button" className="at-jeitos__ref" onClick={onReferencia}>+ Criar outro pela minha referência</button>
      </div>
      {aviso && <p className="at-jeitos__aviso" role="alert">{aviso}</p>}
      {aviso === SEM_CLAUDE && onConectarClaude && <Botao onClick={onConectarClaude}>Conectar o Claude agora</Botao>}

      <nav className="at-jeitos__pontos" aria-label="Os 10 jeitos">
        {JEITOS.map((j, n) => (
          <button key={j.k} type="button" className={n === pag ? 'on' : ''} aria-label={`Ver o jeito ${n + 1}`} aria-current={n === pag ? 'true' : undefined} title={j.nome} onClick={() => irPara(n)} />
        ))}
        <span>{`${pag + 1} de ${JEITOS.length}`}</span>
      </nav>

      <div className="at-jeitos__carro">
        <button type="button" className="at-jeitos__seta at-jeitos__seta--e" aria-label="Jeito anterior" disabled={pag === 0} onClick={() => irPara(pag - 1)}><Seta para="e" /></button>
        <article className={`at-jeitos__cartao${escolhido === jeito.k ? ' at-jeitos__cartao--sel' : ''}`} aria-label={jeito.nome}>
          <div className="at-jeitos__cab">
            <div><b>{jeito.nome}</b><span>{jeito.de}</span></div>
            <span className="at-jeitos__num">{`${String(pag + 1).padStart(2, '0')} / ${JEITOS.length}`}</span>
          </div>
          <div className="at-jeitos__vista" role="group" aria-label="Onde ver">
            <button type="button" aria-pressed={vista === 'celular'} onClick={() => { setVista('celular'); setAmpliada(null) }}>No celular</button>
            <button type="button" aria-pressed={vista === 'computador'} onClick={() => setVista('computador')}>No computador</button>
          </div>

          <div className="at-jeitos__paleta">
            <div className="at-jeitos__cores" role="group" aria-label="Cores">
              <span aria-hidden="true">CORES</span>
              {mini(doJeito, 'Cores deste jeito', !trio, () => usar(null))}
              {sugestoes.map((s) => mini(s, s.nome, igual(s), () => usar(s)))}
            </div>
            <div className="at-jeitos__graf">
              <div className="at-jeitos__barra">
                {PARTES.map((p, i) => (
                  <button key={p.q} type="button" className={parte === p.q ? 'at-jeitos__seg--on' : ''} style={{ flex: [6, 3, 1][i], background: atual[p.q] }}
                    aria-label={`Trocar a cor de ${p.nome} (${p.pct})`} aria-expanded={parte === p.q} title={`${p.pct} ${p.nome}: toque para trocar`} onClick={() => abrirParte(p.q)} />
                ))}
              </div>
              <small>60 · 30 · 10 · TOQUE PARA TROCAR</small>
            </div>
            {parte && (() => {
              const p = PARTES.find((x) => x.q === parte)!
              return (
                <div className="at-jeitos__pick">
                  <div><b>{`${p.pct} · ${p.nome[0].toUpperCase()}${p.nome.slice(1)}`}</b><span>{p.de}</span></div>
                  <label>Escolher a cor<input type="color" value={cor6(atual[parte])} onChange={(e) => trocarCor(parte, e.target.value)} /></label>
                  <label>Código da cor<input type="text" value={codigo} maxLength={7} spellCheck={false} autoComplete="off" onChange={(e) => trocarCor(parte, e.target.value)} /></label>
                  <Botao variante="secundario" onClick={() => setParte(null)}>Pronto</Botao>
                </div>
              )
            })()}
          </div>

          <div ref={palco} className={`at-jeitos__palco at-jeitos__palco--${vista}`}>
            {vista === 'celular'
              ? PASSOS.map((p, n) => (
                <figure key={p.nome} className="at-jeitos__passo" style={{ width: largCelular + 12 }}>
                  <div className="at-jeitos__fone"><TelaJeito jeito={jeito} tipo="celular" n={n} largura={largCelular} frases={frases} trio={trio} tema={tema} /></div>
                  <figcaption><i>{`0${n + 1}`}</i><b>{p.nome}</b><span>{p.de}</span></figcaption>
                </figure>
              ))
              : nomesComputador.map((nome, n) => (
                <figure key={n} className="at-jeitos__passo" style={{ width: largComputador }}>
                  <button type="button" className="at-jeitos__web" aria-label={`Ampliar a tela ${nome}`} onClick={() => setAmpliada(n)}>
                    <TelaJeito jeito={jeito} tipo="computador" n={n} largura={largComputador} frases={frases} trio={trio} tema={tema} />
                  </button>
                  <figcaption><i>{`0${n + 1}`}</i><b>{nome}</b><span>Toque para ampliar</span></figcaption>
                </figure>
              ))}
          </div>

          {escolhido === jeito.k ? (
            <div className="at-jeitos__escolha">
              <span className="at-jeitos__ok">Você escolheu este</span>
              <Botao disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Usar este visual →'}</Botao>
              <button type="button" className="at-jeitos__link" disabled={guardando} onClick={() => setEscolhido(null)}>Trocar</button>
            </div>
          ) : (
            <Botao className="at-jeitos__quero" onClick={() => { setEscolhido(jeito.k); setErro('') }}>Quero este</Botao>
          )}
          {erro && <p className="at-nova__erro" role="alert">{erro}</p>}
        </article>
        <button type="button" className={`at-jeitos__seta at-jeitos__seta--d${passou ? '' : ' at-jeitos__seta--chama'}`} aria-label="Próximo jeito" disabled={pag === JEITOS.length - 1} onClick={() => irPara(pag + 1)}><Seta para="d" /></button>
      </div>

      <button type="button" className="at-jeitos__nenhum" onClick={onReferencia}>Nenhum me agradou: criar outro pela minha referência</button>

      {ampliada !== null && vista === 'computador' && (
        <div className="at-jeitos__zoom" role="dialog" aria-modal="true" aria-label={`${jeito.nome} · ${nomesComputador[ampliada]}`} onClick={() => setAmpliada(null)}>
          <TelaJeito jeito={jeito} tipo="computador" n={ampliada} largura={Math.max(320, Math.min(1180, (typeof window === 'undefined' ? 1280 : window.innerWidth) - 48))} frases={frases} trio={trio} tema={tema} />
          <button type="button" className="at-jeitos__fechar" aria-label="Fechar" onClick={() => setAmpliada(null)}>Fechar</button>
        </div>
      )}
    </div>
  )
}
