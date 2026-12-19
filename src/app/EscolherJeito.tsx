import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Botao, CampoFalado } from '../ui'
import { textoDaTrava } from './explicar-trava'
import type { EstiloProposto, PonteEstilo } from './ponte-estilo'
import type { PonteArquivos } from './ponte-arquivos'
import { corValida, cor6, harmonias, temperatura, trioDoTema, type Trio } from './jeitos/cores'
import { estiloDoJeito, jeitoNovoValido, JEITOS, limparFrases, PASSOS, telasDoComputador, telasParaGuardar, type Jeito, type JeitoExtra } from './jeitos/jeitos'
import { FRASES } from './jeitos/moldes'
import { TelaJeito } from './jeitos/TelaJeito'
import { temaValido, type TemaArte } from './jeitos/arte'
import './escolher-jeito.css'

interface Props {
  /** Luiz (18/12/2026 05h34): os botões de "Como você quer começar" ficam na MESMA linha do "+ Criar outro", menores. */
  acoesAntes?: ReactNode
  obra: { nome: string; pasta: string }
  estilo: PonteEstilo
  /** O jeito e as cores já estão no design system da obra. */
  onGuardado: (r: { estilo: EstiloProposto; caminho: string }) => void
  /** Para a pessoa escolher o print de referência do jeito novo (fica em estilo/referencias da obra). */
  arquivos?: Pick<PonteArquivos, 'escolher' | 'guardar'>
  /** Só num Atlas sem a criação do jeito novo: segue pelo caminho da referência de antes. */
  onReferencia: () => void
  onConectarClaude?: () => void
}

// Luiz (16/12/2026): a barra anda pelo tempo de verdade (≈2 min) e nunca chega a 100% antes das telas ficarem prontas.
const ETAPAS: [number, string][] = [[0, 'Lendo a sua ideia'], [20, 'Desenhando as telas do celular'], [55, 'Desenhando as telas do computador'], [95, 'Montando os 10 jeitos de usar']]
const DEMORA = 150
// O jeito novo é desenhado do zero (Luiz, 19/12/2026): 8 telas levam mais que escolher cores.
const DEMORA_DESENHO = 300
/** Quanto da barra mostrar depois de `s` segundos: sobe rápido no começo, desacelera e para antes de 95%. */
export const avancoDaEspera = (s: number) => Math.round(95 * (1 - Math.exp(-Math.max(0, s) / 75)))
const PARTES = [
  { q: 'a', pct: '60%', nome: 'fundo', de: 'Fundo das telas e áreas grandes' },
  { q: 'b', pct: '30%', nome: 'apoio', de: 'Menus, faixas e fundos suaves' },
  { q: 'c', pct: '10%', nome: 'destaque', de: 'Botões e o que precisa chamar atenção' },
] as const
const SEM_CLAUDE = 'O Claude ainda não está conectado neste computador. É ele quem escreve as telas com as palavras da sua ideia. Enquanto isso, elas aparecem com o exemplo de uma barbearia: o jeito e as cores valem igual.'
const SEM_FRASES = 'Não consegui escrever as telas com as palavras da sua ideia agora. Elas aparecem com o exemplo de uma barbearia: o jeito e as cores valem igual.'

/** Quantos jeitos novos cabem numa escolha (do 11 ao 20). */
const MAX_EXTRAS = 10
type Item = { id: string; jeito: Jeito; extra: (JeitoExtra & { porReferencia: boolean; ajusteDe?: string }) | null }
// 'ajuste' (PLAN M153 item 1, Luiz 19/12/2026): "Quero este, com um ajuste" a partir de um dos 10.
type Pergunta = { modo: 'referencia' | 'ideia' | 'ajuste'; print: string | null; extra: string; erro: string; base?: { k: number; nome: string }; texto?: string }
const IMAGEM = <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-8 8" /></svg>
const FAISCA = <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" /></svg>

const Seta = ({ para }: { para: 'e' | 'd' }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={para === 'e' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} /></svg>
)

/** Etapa do visual (Luiz, 12/12/2026): o cliente escolhe um dos 10 jeitos de usar, já com as telas da ideia dele. */
export function EscolherJeito({ acoesAntes, obra, estilo, arquivos, onGuardado, onReferencia, onConectarClaude }: Props) {
  const [frases, setFrases] = useState<readonly string[] | null>(null)
  const [aviso, setAviso] = useState('')
  // O assunto das imagens: o que o Claude escolheu; no exemplo da barbearia (sem Claude), a barbearia.
  const [tema, setTema] = useState<TemaArte>('geral')
  // M152 item 6: as cores que a ideia pede (o Claude diz); esses jeitos vêm na frente, os outros continuam todos lá.
  const [coresIdeia, setCoresIdeia] = useState<'quentes' | 'frias' | null>(null)
  const [espera, setEspera] = useState(0)
  const [passou, setPassou] = useState(false)
  const [pag, setPag] = useState(0)
  const [vista, setVista] = useState<'celular' | 'computador'>('celular')
  const [cores, setCores] = useState<Record<string, Trio>>({})
  // "Nenhum me agradou": os jeitos novos (11, 12…) entram no mesmo carrossel.
  const [extras, setExtras] = useState<NonNullable<Item['extra']>[]>([])
  const [pergunta, setPergunta] = useState<Pergunta | null>(null)
  const [criando, setCriando] = useState(false)
  const [parte, setParte] = useState<'a' | 'b' | 'c' | null>(null)
  const [codigo, setCodigo] = useState('')
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const [ampliada, setAmpliada] = useState<number | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [erro, setErro] = useState('')
  // As 5 telas do celular (e as 3 do computador) cabem lado a lado: o tamanho acompanha a largura do palco.
  const palco = useRef<HTMLDivElement>(null)
  const [vao, setVao] = useState(0)

  useEffect(() => {
    let vivo = true
    estilo.adaptarFrases(obra.pasta, FRASES)
      .then((r) => { if (!vivo) return; const lista = Array.isArray(r) ? r : r?.frases; const limpas = limparFrases(lista); setTema(limpas.every((x, i) => x === FRASES[i]) ? 'barbearia' : temaValido(Array.isArray(r) ? undefined : r?.tema)); const c = Array.isArray(r) ? undefined : r?.cores; setCoresIdeia(c === 'quentes' || c === 'frias' ? c : null); setFrases(limpas) })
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
  const esperando = !frases || criando
  useEffect(() => {
    if (!esperando) return
    const inicio = Date.now()
    const t = setInterval(() => setEspera(Math.floor((Date.now() - inicio) / 1000)), 1000)
    return () => clearInterval(t)
  }, [esperando])

  const pronto = frases !== null && !pergunta && !criando
  useEffect(() => {
    const el = palco.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const medir = () => setVao(el.clientWidth)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [pronto])

  const ordem = coresIdeia ? [...JEITOS].sort((x, y) => peso(x) - peso(y)) : JEITOS
  function peso(j: Jeito) { const t = temperatura(j.tema.pri); return t === coresIdeia ? 0 : t === 'neutra' ? 1 : 2 }
  const lista: Item[] = [...ordem.map((j) => ({ id: `j${j.k}`, jeito: j, extra: null })), ...extras.map((x, i) => ({ id: `n${i}`, jeito: { ...JEITOS[x.base - 1], nome: x.nome, de: x.de }, extra: x }))]
  const proximo = lista.length + 1

  if (!frases || criando) {
    return (
      <div className="at-jeitos">
        {acoesAntes && <div className="at-jeitos__topo">{acoesAntes}</div>}
        <div className="at-jeitos__espera" role="status">
          <b>{criando ? `Criando o jeito ${proximo} para você…` : 'Pensando em algumas telas para você escolher…'}</b>
          <span>{criando ? (pergunta?.modo === 'ajuste' ? 'Aplicando o seu ajuste' : pergunta?.modo === 'referencia' ? 'Olhando o print que você mandou' : 'Pensando numa ideia diferente das que você viu') : ETAPAS.filter(([t]) => espera >= t).at(-1)![1]}</span>
          <span className="at-jeitos__trilho" role="progressbar" aria-label="Montando as telas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={avancoDaEspera(espera)}><i style={{ width: `${avancoDaEspera(espera)}%` }} /></span>
          <span>{espera >= (criando ? DEMORA_DESENHO : DEMORA) ? 'Está levando um pouco mais que o normal. Já está quase: as telas aparecem aqui sozinhas.' : criando ? 'O Atlas está desenhando um jeito novo do zero. Leva cerca de 4 minutos. Os outros jeitos continuam guardados.' : 'O Atlas monta as suas telas em 10 jeitos diferentes de usar. Leva cerca de 2 minutos.'}</span>
        </div>
      </div>
    )
  }

  const abrirPergunta = () => {
    if (!estilo.novoJeito) { onReferencia(); return }
    setEspera(0)
    setPergunta({ modo: arquivos ? 'referencia' : 'ideia', print: null, extra: '', erro: '' })
  }
  const escolherPrint = async () => {
    if (!arquivos || !pergunta) return
    try {
      const a = await arquivos.escolher('imagem')
      if (!a) return
      const g = await arquivos.guardar(obra.pasta, 'estilo/referencias', a.token)
      setPergunta((p) => (p ? { ...p, print: g.nome, erro: '' } : p))
    } catch (e) { setPergunta((p) => (p ? { ...p, erro: textoDaTrava(e, 'Não consegui guardar esse print. Tente outra imagem (PNG ou JPG).') } : p)) }
  }
  const criar = async () => {
    if (!pergunta || !estilo.novoJeito) return
    const porReferencia = pergunta.modo === 'referencia'
    const ajuste = pergunta.modo === 'ajuste' && pergunta.base ? { base: pergunta.base.k, texto: (pergunta.texto ?? '').trim() } : null
    if (ajuste && !ajuste.texto) { setPergunta({ ...pergunta, erro: 'Conte o que você quer mudar. Pode falar, escrever ou mandar um print.' }); return }
    if (porReferencia && !pergunta.print) { setPergunta({ ...pergunta, erro: 'Escolha o print primeiro. Sem print, toque em "Só quero ver mais uma ideia".' }); return }
    setEspera(0)
    setCriando(true)
    try {
      const feitos = extras.map((x) => ({ base: x.base, nome: x.nome, c: x.trio.c }))
      const novo = jeitoNovoValido(await estilo.novoJeito(obra.pasta, ajuste ? { print: pergunta.print, extra: '', feitos, ajuste } : { print: porReferencia ? pergunta.print : null, extra: pergunta.extra.trim(), feitos }))
      if (!novo) throw new Error('jeito-invalido')
      setExtras((e) => [...e, { ...novo, porReferencia, ...(ajuste && pergunta.base ? { ajusteDe: pergunta.base.nome } : {}) }])
      setPag(lista.length)
      setPassou(true); setParte(null); setAmpliada(null); setErro(''); setEscolhido(null)
      setPergunta(null)
    } catch (e) {
      setPergunta({ ...pergunta, erro: textoDaTrava(e, `Não consegui criar o jeito ${proximo} agora. Os outros continuam aqui: tente de novo em um minuto.`) })
    } finally { setCriando(false) }
  }

  if (pergunta && pergunta.modo === 'ajuste' && pergunta.base) {
    return (
      <div className="at-jeitos">
        {acoesAntes && <div className="at-jeitos__topo">{acoesAntes}</div>}
        <section className="at-jeitos__perg" aria-label="Quero este, com um ajuste">
          <span className="at-jeitos__olho">QUERO ESTE, COM UM AJUSTE</span>
          <h2>{`O que você quer mudar no ${pergunta.base.nome}?`}</h2>
          <p>{`O Atlas desenha o jeito ${proximo} a partir do ${pergunta.base.nome}, com a sua mudança. O ${pergunta.base.nome} e os outros continuam ali para comparar.`}</p>
          <CampoFalado rotulo="O que você quer mudar" valor={pergunta.texto ?? ''} onChange={(v) => setPergunta((p) => (p ? { ...p, texto: v.slice(0, 600), erro: '' } : p))} />
          {arquivos && (
            <div className="at-jeitos__print">
              <button type="button" onClick={() => { void escolherPrint() }}>{pergunta.print ? 'Trocar o print' : 'Mandar um print (se quiser)'}</button>
              <span>{pergunta.print ?? 'Um print mostrando o que você quer ajuda o Atlas a acertar.'}</span>
            </div>
          )}
          {pergunta.erro && <p className="at-nova__erro" role="alert">{pergunta.erro}</p>}
          <div className="at-jeitos__perg-acoes">
            <Botao onClick={() => { void criar() }}>{`Criar o jeito ${proximo} →`}</Botao>
            <button type="button" className="at-jeitos__link" onClick={() => setPergunta(null)}>{`Voltar aos ${lista.length} jeitos`}</button>
            <span>Leva cerca de 4 minutos</span>
          </div>
        </section>
      </div>
    )
  }

  if (pergunta) {
    const opcao = (modo: Pergunta['modo'], icone: ReactNode, titulo: string, texto: string) => (
      <button type="button" className={`at-jeitos__opcao${pergunta.modo === modo ? ' at-jeitos__opcao--on' : ''}`} aria-pressed={pergunta.modo === modo} onClick={() => setPergunta({ ...pergunta, modo, erro: '' })}>
        <span className="at-jeitos__opcao-bola">{icone}</span><b>{titulo}</b><span>{texto}</span>
      </button>
    )
    return (
      <div className="at-jeitos">
        {acoesAntes && <div className="at-jeitos__topo">{acoesAntes}</div>}
        <section className="at-jeitos__perg" aria-label="Criar mais um jeito">
          <span className="at-jeitos__olho">{`NENHUM DOS ${lista.length} AGRADOU`}</span>
          <h2>Sem problema. Como você quer o próximo?</h2>
          <p>{`O Atlas cria mais um jeito e coloca junto dos outros, como o número ${proximo}. Os que você já viu continuam ali para comparar.`}</p>
          <div className="at-jeitos__opcoes" role="group" aria-label="Como criar o próximo">
            {arquivos && opcao('referencia', IMAGEM, 'Vou mostrar um aplicativo que eu gosto', 'Mande um print. O Atlas olha as cores e a arrumação e desenha as suas telas num jeito parecido.')}
            {opcao('ideia', FAISCA, 'Só quero ver mais uma ideia', 'O Atlas cria sozinho um jeito diferente dos que você já viu.')}
          </div>
          {pergunta.modo === 'referencia' && (
            <div className="at-jeitos__print">
              <button type="button" onClick={() => { void escolherPrint() }}>{pergunta.print ? 'Trocar o print' : 'Escolher o print'}</button>
              <span>{pergunta.print ?? 'Pode ser de qualquer aplicativo ou site.'}</span>
            </div>
          )}
          <CampoFalado rotulo="Se quiser, conte o que não agradou" obs="(não é obrigatório)" valor={pergunta.extra} onChange={(v) => setPergunta((p) => (p ? { ...p, extra: v.slice(0, 600) } : p))} />
          {pergunta.erro && <p className="at-nova__erro" role="alert">{pergunta.erro}</p>}
          <div className="at-jeitos__perg-acoes">
            <Botao onClick={() => { void criar() }}>{`Criar o jeito ${proximo} →`}</Botao>
            <button type="button" className="at-jeitos__link" onClick={() => setPergunta(null)}>{`Voltar aos ${lista.length} jeitos`}</button>
            <span>Leva cerca de 4 minutos</span>
          </div>
        </section>
      </div>
    )
  }

  const item = lista[Math.min(pag, lista.length - 1)]
  const jeito = item.jeito
  const proprio = cores[item.id] ?? null
  const trio = proprio ?? item.extra?.trio ?? null
  const doJeito = item.extra?.trio ?? trioDoTema(jeito.tema)
  const atual = trio ?? doJeito
  const sugestoes = harmonias(atual.c)
  const igual = (x: Trio) => !!proprio && cor6(x.a) === cor6(proprio.a) && cor6(x.b) === cor6(proprio.b) && cor6(x.c) === cor6(proprio.c)
  const usar = (t: Trio | null) => { setCores((c) => { const n = { ...c }; if (t) n[item.id] = { a: t.a, b: t.b, c: t.c }; else delete n[item.id]; return n }); setEscolhido(null) }
  const irPara = (n: number) => { setPassou(true); setPag(Math.max(0, Math.min(lista.length - 1, n))); setParte(null); setAmpliada(null); setErro('') }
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
      const desenho = item.extra?.desenho
      const { caminho } = await estilo.materializar(obra.pasta, { tipo: 'jeito', jeito: desenho ? { k: jeito.k, desenhado: true, nome: jeito.nome, de: jeito.de } : { k: jeito.k }, estilo: doEstilo, telas: telasParaGuardar(jeito, frases, trio, tema, desenho) })
      onGuardado({ estilo: { ...doEstilo, id: `jeito-${jeito.k}` }, caminho })
    } catch (e) { setEscolhido(null); setErro(textoDaTrava(e, 'Não consegui guardar o visual na pasta da obra. Toque em "Quero este" de novo.')) }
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
        {acoesAntes}
        <button type="button" className="at-jeitos__ref" onClick={abrirPergunta}>+ Criar outro pela minha referência</button>
      </div>
      {aviso && <p className="at-jeitos__aviso" role="alert">{aviso}</p>}
      {coresIdeia && !aviso && <p className="at-jeitos__dica">{coresIdeia === 'quentes' ? 'A sua ideia combina com cores quentes: elas vêm primeiro. Os outros jeitos continuam aqui.' : 'A sua ideia combina com cores frias: elas vêm primeiro. Os outros jeitos continuam aqui.'}</p>}
      {aviso === SEM_CLAUDE && onConectarClaude && <Botao onClick={onConectarClaude}>Conectar o Claude agora</Botao>}

      <nav className="at-jeitos__pontos" aria-label="Os jeitos">
        {lista.map(({ id, jeito: j }, n) => (
          <button key={id} type="button" className={n === pag ? 'on' : ''} aria-label={`Ver o jeito ${n + 1}`} aria-current={n === pag ? 'true' : undefined} title={j.nome} onClick={() => irPara(n)} />
        ))}
        <span>{`${pag + 1} de ${lista.length}`}</span>
      </nav>

      <div className="at-jeitos__carro">
        <button type="button" className="at-jeitos__seta at-jeitos__seta--e" aria-label="Jeito anterior" disabled={pag === 0} onClick={() => irPara(pag - 1)}><Seta para="e" /></button>
        <article className={`at-jeitos__cartao${escolhido === item.id ? ' at-jeitos__cartao--sel' : ''}`} aria-label={jeito.nome}>
          <div className="at-jeitos__cab">
            <div><b>{jeito.nome}{item.extra && <em className="at-jeitos__novo">{item.extra.ajusteDe ? `NOVO · AJUSTE DO ${item.extra.ajusteDe.toUpperCase()}` : item.extra.porReferencia ? 'NOVO · PELA SUA REFERÊNCIA' : 'NOVO · IDEIA DO ATLAS'}</em>}</b><span>{jeito.de}</span></div>
            <span className="at-jeitos__num">{`${String(pag + 1).padStart(2, '0')} / ${lista.length}`}</span>
          </div>
          <div className="at-jeitos__vista" role="group" aria-label="Onde ver">
            <button type="button" aria-pressed={vista === 'celular'} onClick={() => { setVista('celular'); setAmpliada(null) }}>No celular</button>
            <button type="button" aria-pressed={vista === 'computador'} onClick={() => setVista('computador')}>No computador</button>
          </div>

          <div className="at-jeitos__paleta">
            <div className="at-jeitos__cores" role="group" aria-label="Cores">
              <span aria-hidden="true">CORES</span>
              {mini(doJeito, 'Cores deste jeito', !proprio, () => usar(null))}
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
                  <div className="at-jeitos__fone"><TelaJeito jeito={jeito} tipo="celular" n={n} largura={largCelular} frases={frases} trio={trio} tema={tema} desenho={item.extra?.desenho} /></div>
                  <figcaption><i>{`0${n + 1}`}</i><b>{p.nome}</b><span>{p.de}</span></figcaption>
                </figure>
              ))
              : nomesComputador.map((nome, n) => (
                <figure key={n} className="at-jeitos__passo" style={{ width: largComputador }}>
                  <button type="button" className="at-jeitos__web" aria-label={`Ampliar a tela ${nome}`} onClick={() => setAmpliada(n)}>
                    <TelaJeito jeito={jeito} tipo="computador" n={n} largura={largComputador} frases={frases} trio={trio} tema={tema} desenho={item.extra?.desenho} />
                  </button>
                  <figcaption><i>{`0${n + 1}`}</i><b>{nome}</b><span>Toque para ampliar</span></figcaption>
                </figure>
              ))}
          </div>

          {/* Luiz (18/12/2026 05h38): um toque só. "Quero este" já guarda e segue para o nome. */}
          <div className="at-jeitos__decide">
            <Botao className="at-jeitos__quero" disabled={guardando} onClick={() => { setEscolhido(item.id); void guardar() }}>{guardando ? 'Guardando…' : 'Quero este'}</Botao>
            {!item.extra && estilo.novoJeito && extras.length < MAX_EXTRAS && <button type="button" className="at-jeitos__outro" disabled={guardando} onClick={() => { setEspera(0); setPergunta({ modo: 'ajuste', print: null, extra: '', erro: '', base: { k: jeito.k, nome: jeito.nome }, texto: '' }) }}>Quero este, com um ajuste</button>}
            {item.extra && extras.length < MAX_EXTRAS && <button type="button" className="at-jeitos__outro" disabled={guardando} onClick={abrirPergunta}>{`Ainda não é isso: criar o jeito ${proximo}`}</button>}
          </div>
          {erro && <p className="at-nova__erro" role="alert">{erro}</p>}
        </article>
        <button type="button" className={`at-jeitos__seta at-jeitos__seta--d${passou ? '' : ' at-jeitos__seta--chama'}`} aria-label="Próximo jeito" disabled={pag === lista.length - 1} onClick={() => irPara(pag + 1)}><Seta para="d" /></button>
      </div>

      {extras.length < MAX_EXTRAS && <button type="button" className="at-jeitos__nenhum" onClick={abrirPergunta}>{estilo.novoJeito ? 'Nenhum me agradou: criar outro jeito' : 'Nenhum me agradou: criar outro pela minha referência'}</button>}

      {ampliada !== null && vista === 'computador' && (
        <div className="at-jeitos__zoom" role="dialog" aria-modal="true" aria-label={`${jeito.nome} · ${nomesComputador[ampliada]}`} onClick={() => setAmpliada(null)}>
          <TelaJeito jeito={jeito} tipo="computador" n={ampliada} largura={Math.max(320, Math.min(1180, (typeof window === 'undefined' ? 1280 : window.innerWidth) - 48))} frases={frases} trio={trio} tema={tema} desenho={item.extra?.desenho} />
          <button type="button" className="at-jeitos__fechar" aria-label="Fechar" onClick={() => setAmpliada(null)}>Fechar</button>
        </div>
      )}
    </div>
  )
}
