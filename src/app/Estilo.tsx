import { useContext, useState } from 'react'
import { textoDaTrava } from './explicar-trava'
import { Botao, CampoFalado, Icone } from '../ui'
import type { PonteArquivos } from './ponte-arquivos'
import type { EntradaEstilo, EstiloProposto, PonteEstilo } from './ponte-estilo'
import { entenderReferencias, MAX_REFERENCIAS, MIN_REFERENCIAS, MODOS, normalizarLink, seuNegocio, SENTIMENTOS, UPLOADS } from './estilo-dados'
import { ContextoConectarClaude } from './conectar-claude'
import { PaletaCores } from './PaletaCores'
import { Pintor } from './Pintor'
import './estilo.css'
import { PreviaEstilo } from './PreviaEstilo'
import { EscolherJeito } from './EscolherJeito'

/** A obra que acabou de ser criada (nome e subpasta dentro de Atlas\Obras). */
export interface ObraDoEstilo { nome: string; pasta: string }

interface Props {
  obra: ObraDoEstilo
  arquivos: PonteArquivos
  estilo: PonteEstilo
  /** Sem uso desde 29/11/2026 (a faixa das etapas volta). */
  onVoltar?: () => void
  /** Depois que o design system foi guardado na pasta da obra. */
  onConcluir?: (resultado: { estilo: EstiloProposto | null; caminho: string }) => void
  /** A obra já tem visual (voltou pela faixa das etapas): seguir sem mudar nada. */
  onAvancar?: () => void
}

/** Referência anotada: link colado, nome de marca (com o site, se conhecido) ou print guardado na obra. */
interface Ref { tipo: 'link' | 'nome' | 'print'; valor: string; texto: string; site?: string }

const recado = (e: unknown, aceita: string, maior: string) => {
  const m = e instanceof Error ? e.message : ''
  if (m === 'tipo-nao-aceito') return `Esse tipo de arquivo eu não consigo ler. Pode ser ${aceita}.`
  if (m === 'grande-demais') return `Esse arquivo é grande demais. Tente ${maior}, de até 20 MB.`
  return textoDaTrava(e, 'Não consegui pegar esse arquivo.')
}
const recadoPrint = (e: unknown) => recado(e, 'PNG, JPG ou WEBP', 'um print menor')
const recadoUpload = (e: unknown) => recado(e, 'PNG, JPG, WEBP, PDF ou o design-system.md', 'um menor')

/** F06b: estilo do sistema (projeto 1/3). Referências (link, print ou fala) e o sentimento desejado. */
const SEM_CLAUDE = 'O Claude ainda não está conectado neste computador. É ele quem monta os estilos: conecte agora (leva um clique) e depois toque em Mostrar 3 estilos de novo. Suas referências continuam aqui.'

export function Estilo({ obra, arquivos, estilo, onConcluir, onAvancar }: Props) {
  const [refs, setRefs] = useState<Ref[]>([])
  const [resposta, setResposta] = useState('')
  const [sentir, setSentir] = useState<string[]>([])
  // Sentimentos escritos pela pessoa (Luiz, 29/11/2026, 15:22): entram na lista, já marcados, junto dos prontos.
  const [proprios, setProprios] = useState<string[]>([])
  const [novoSentir, setNovoSentir] = useState('')
  const [aviso, setAviso] = useState('')
  const [propostos, setPropostos] = useState<EstiloProposto[] | null>(null)
  const [escolhido, setEscolhido] = useState('')
  const [ocupado, setOcupado] = useState<'' | 'propondo' | 'guardando'>('')
  const [erro, setErro] = useState('')
  const conectarClaude = useContext(ContextoConectarClaude)
  const [guardado, setGuardado] = useState<{ estilo: EstiloProposto | null; caminho: string } | null>(null)
  const [modo, setModo] = useState<'criar' | 'tenho'>('criar')
  // Luiz (12/12/2026): o caminho da frente são os 10 jeitos de usar. As referências e os 3 estilos ficam para quem disser
  // "nenhum me agradou" (o 11º jeito, milestone 153, parte daqui).
  const [porReferencia, setPorReferencia] = useState(false)
  const nosJeitos = modo === 'criar' && !porReferencia
  // Identidade que o cliente já tem: nomes dos arquivos guardados na obra, por tipo.
  const [enviados, setEnviados] = useState<Record<string, string[]>>({})
  const [coresTxt, setCoresTxt] = useState('')
  const [paleta, setPaleta] = useState<string[]>([])
  const [figma, setFigma] = useState('')
  // Nome REALMENTE gravado na raiz da obra do design-system.md pronto ('' = não veio nenhum).
  const [prontoDS, setProntoDS] = useState('')

  const total = refs.length
  const cheio = total >= MAX_REFERENCIAS

  const enviar = () => {
    const t = resposta.trim()
    if (!t) return
    setResposta('')
    const novas = entenderReferencias(t).filter((n) => !refs.some((r) => r.texto.toLowerCase() === n.nome.toLowerCase()))
    if (!novas.length) { setAviso('Não entendi um nome de site ou app aí. Pode falar só o nome, tipo "Apple" ou "Nubank".'); return }
    const cabem = novas.slice(0, Math.max(0, MAX_REFERENCIAS - refs.length))
    setAviso(cabem.length < novas.length ? 'Oito referências já bastam. Fiquei com as primeiras.' : '')
    setRefs([...refs, ...cabem.map((n): Ref => n.tipo === 'link' ? { tipo: 'link', valor: n.site!, texto: n.nome } : { tipo: 'nome', valor: n.nome, texto: n.nome, site: n.site })])
  }

  const mandarPrint = async () => {
    if (cheio) { setAviso('Oito referências já bastam. Tire uma para colocar outra.'); return }
    try {
      const a = await arquivos.escolher('imagem')
      if (!a) return
      const g = await arquivos.guardar(obra.pasta, 'estilo/referencias', a.token)
      setAviso('')
      setRefs((r) => [...r, { tipo: 'print', valor: g.nome, texto: `Print: ${g.nome}` }])
    } catch (e) { setAviso(recadoPrint(e)) }
  }

  const entrada = (): EntradaEstilo => ({
    // O nome de marca vai como "fala": o Claude usa o que já sabe dela (links seguem sendo só texto para ele).
    referencias: refs.map((r) => (r.tipo === 'nome' ? { tipo: 'fala' as const, valor: `marca: ${r.valor}${r.site ? ` (${r.site})` : ''}` } : { tipo: r.tipo, valor: r.valor })),
    sentimentos: sentir,
    extra: '',
  })
  const faltaRef = total < MIN_REFERENCIAS
  const faltaSentir = sentir.length === 0
  // Com os estilos pedidos, os dois cartões viram um resumo e os 3 estilos ganham a largura toda (prévia em tamanho de verdade).
  const emEstilos = !!propostos || ocupado === 'propondo'

  // Não bloqueia pelo cartão do menu (a leitura dele pode estar velha, caso do Guilherme em 23/11/2026): quem diz se está
  // conectado é o próprio Claude, na hora de montar os estilos.
  const propor = async () => {
    if (faltaRef) { setErro('Mande pelo menos 1 referência: o nome de um site ou app, um link ou um print.'); return }
    if (faltaSentir) { setErro('Escolha pelo menos um jeito que o seu cliente deve se sentir.'); return }
    setErro('')
    setOcupado('propondo')
    try {
      const p = await estilo.propor(entrada(), obra.pasta)
      setPropostos(p)
      setEscolhido(p[0]?.id ?? '')
    } catch (e) {
      const codigo = e instanceof Error ? e.message : ''
      setErro(codigo === 'claude-nao-logado' || codigo === 'claude-nao-instalado' ? SEM_CLAUDE : textoDaTrava(e, 'Não consegui montar os estilos. Suas referências continuam aqui.'))
    }
    finally { setOcupado('') }
  }

  // Luiz (18/12/2026 05h38): escolheu, guardou, já segue para o nome. Sem tela de "guardado!" no meio.
  const concluir = (r: { estilo: EstiloProposto | null; caminho: string }) => { if (onConcluir) onConcluir(r); else setGuardado(r) }

  const usar = async () => {
    const e = propostos?.find((p) => p.id === escolhido)
    if (!e) return
    setErro('')
    setOcupado('guardando')
    try {
      const { caminho } = await estilo.materializar(obra.pasta, { tipo: 'estilo', estilo: e, entrada: entrada() })
      concluir({ estilo: e, caminho })
    } catch (x) { setErro(textoDaTrava(x, 'Não consegui guardar o estilo na pasta da obra. Sua escolha continua aqui.')) }
    finally { setOcupado('') }
  }

  const subir = async (id: (typeof UPLOADS)[number]['id']) => {
    try {
      const a = await arquivos.escolher(id)
      if (!a) return
      // Um design-system.md pronto vai direto para a raiz da obra; o resto fica em estilo/identidade.
      const pronto = id === 'manual' && a.nome.toLowerCase() === 'design-system.md'
      const g = await arquivos.guardar(obra.pasta, pronto ? 'raiz' : 'estilo/identidade', a.token)
      setAviso('')
      if (pronto) setProntoDS(g.nome)
      setEnviados((e) => ({ ...e, [id]: [...(e[id] ?? []), g.nome] }))
    } catch (e) { setAviso(recadoUpload(e)) }
  }
  const tirarEnvio = (id: string, nome: string) => {
    setEnviados((e) => ({ ...e, [id]: (e[id] ?? []).filter((n) => n !== nome) }))
    if (nome === prontoDS) setProntoDS('')
  }
  const figmaOk = figma.trim() ? normalizarLink(figma) : null
  const todosArquivos = Object.values(enviados).flat()
  const temIdentidade = todosArquivos.length > 0 || paleta.length > 0 || !!coresTxt.trim() || !!figmaOk

  const usarIdentidade = async () => {
    if (!temIdentidade) { setErro('Mande pelo menos uma coisa: a logo, as cores ou o manual.'); return }
    if (figma.trim() && !figmaOk) { setErro('Esse link do manual não parece certo. Cole o endereço completo.'); return }
    setErro('')
    setOcupado('guardando')
    try {
      const { caminho } = await estilo.materializar(obra.pasta, {
        tipo: 'identidade',
        identidade: { arquivos: todosArquivos.filter((n) => n !== prontoDS), cores: [paleta.length ? `Cores da marca: ${paleta.join(', ')}` : '', coresTxt.trim(), figmaOk ?? ''].filter(Boolean).join(String.fromCharCode(10)), prontoDS: prontoDS || undefined, logo: (enviados.logo ?? []).find((n) => /\.(png|jpe?g|webp)$/i.test(n)) },
      })
      concluir({ estilo: null, caminho })
    } catch (x) { setErro(textoDaTrava(x, 'Não consegui guardar o design system na pasta da obra. O que você mandou continua aqui.')) }
    finally { setOcupado('') }
  }

  const somarSentir = () => {
    const t = novoSentir.trim().replace(/\s+/g, ' ').slice(0, 40)
    if (!t) return
    setNovoSentir('')
    const ja = [...SENTIMENTOS, ...proprios].find((x) => x.toLowerCase() === t.toLowerCase())
    if (!ja) setProprios((p) => [...p, t])
    const nome = ja ?? t
    setSentir((v) => (v.includes(nome) ? v : [...v, nome]))
  }
  const alternarSentir = (s: string) => setSentir(sentir.includes(s) ? sentir.filter((x) => x !== s) : [...sentir, s])

  const modosDeComecar = (
    <div className="at-estilo__modos" role="group" aria-label="Como você quer começar">
      {MODOS.map((m) => <button key={m.id} type="button" aria-pressed={modo === m.id} className={`at-estilo__modo ${modo === m.id ? 'at-estilo__modo--on' : ''}`} onClick={() => { setModo(m.id); setErro(''); setAviso(''); setGuardado(null) }}>{m.nome}</button>)}
    </div>
  )

  return (
    <div className="at-estilo">
      {/* As etapas ficam só na faixa de cima (EtapasObra); aqui, só o nome da obra. */}
      <div className="at-estilo__fases"><span className="at-estilo__proj">OBRA · {obra.nome.toUpperCase()}</span></div>
      <header className="at-estilo__cab">
        <h1>{nosJeitos ? 'Como o seu sistema vai parecer?' : `Que visual combina com ${seuNegocio(obra.nome)}?`}</h1>
        {nosJeitos && !guardado && <span>Estas já são as telas de verdade do seu sistema, em 10 jeitos bem diferentes de usar, cada um com o caminho completo em 5 telas. Escolha o jeito que mais combina: as telas escolhidas seguem direto para o protótipo.</span>}
        {!nosJeitos && !(modo === 'criar' && emEstilos) && <span>Antes de desenhar as telas, vamos escolher as cores, as letras e o jeito dos botões. Assim o protótipo já nasce com o jeito {seuNegocio(obra.nome).replace(/^a /, 'da ').replace(/^o /, 'do ')}.</span>}
      </header>

      {!(nosJeitos && !guardado) && modosDeComecar}
      <div className="at-estilo__grade at-estilo__grade--uma">
      {/* Luiz (29/11/2026, 14:48): troca da conversa pelos 3 cartões em sequência (opção A do quadro, EstiloCartoes). O cartão da
          vez acende em verde; o seguinte só pisca quando chega a vez dele. */}
      {nosJeitos && !guardado && (
        <EscolherJeito acoesAntes={modosDeComecar} obra={obra} estilo={estilo} arquivos={arquivos} onConectarClaude={conectarClaude ?? undefined}
          onGuardado={(r) => { setErro(''); concluir(r) }} onReferencia={() => { setPorReferencia(true); setErro(''); setAviso('') }} />
      )}
      {modo === 'criar' && porReferencia && !emEstilos && <button type="button" className="at-estilo__mais" onClick={() => { setPorReferencia(false); setErro('') }}>← Ver os 10 jeitos de novo</button>}
      {modo === 'criar' && porReferencia && !emEstilos && (
      <div className="at-estilo__cartoes">
        <section className={`at-estilo__passo${faltaRef ? ' at-estilo__passo--vez' : ' at-estilo__passo--feito'}`} aria-label="Do que você gosta">
          <h2 className="at-estilo__passo-cab"><span className="at-estilo__passo-n" aria-hidden="true">{faltaRef ? '1' : <Icone nome="check" tamanho={14} />}</span>Do que você gosta</h2>
          <span className="at-estilo__sub">Diga quais sites ou apps você acha bonitos, de qualquer ramo. <b>Só o nome já basta</b>: o Atlas acha o site.</span>
          {/* Luiz (29/11/2026, 15:20): sem microfone aqui. Digita, dá Enter e a referência cai logo embaixo, no cartão de sempre, com o x para tirar. */}
          <form className={`at-estilo__digita${faltaRef ? ' at-estilo__chama' : ''}`} onSubmit={(e) => { e.preventDefault(); enviar() }}>
            <label htmlFor="at-estilo-resposta" className="at-estilo__so-leitor">Sites ou apps que você acha bonitos</label>
            <input id="at-estilo-resposta" type="text" value={resposta} onChange={(e) => setResposta(e.target.value)} disabled={cheio} autoComplete="off"
              placeholder={cheio ? 'Oito já bastam' : 'Digite um nome e aperte Enter'} />
            <span className="at-estilo__enter" aria-hidden="true">Enter ↵</span>
          </form>
          {refs.length > 0 && (
            <ul className="at-estilo__achados" aria-label="Referências que o Atlas entendeu">
              {refs.map((r) => (
                <li key={r.texto} className="at-estilo__achado">
                  <span className="at-estilo__achado-ic" aria-hidden="true">{r.texto.slice(0, 1).toUpperCase()}</span>
                  <span className="at-estilo__achado-txt"><b>{r.texto}</b>{r.tipo === 'nome' && <em>{r.site ?? 'o Atlas conhece pelo nome'}</em>}</span>
                  <span className="at-estilo__achado-ok" aria-hidden="true"><Icone nome="check" tamanho={14} /></span>
                  <button type="button" className="at-estilo__tirar" aria-label={`Tirar ${r.texto}`} onClick={() => setRefs(refs.filter((x) => x !== r))}><Icone nome="x" tamanho={14} /></button>
                </li>
              ))}
            </ul>
          )}
          {aviso && <p className="at-nova__erro at-estilo__aviso" role="alert">{aviso}</p>}
          <button type="button" className="at-estilo__print" aria-label="Mandar print" onClick={mandarPrint} disabled={cheio}><Icone nome="clipe" tamanho={16} /> Ou mande o print de um app que você gosta</button>
        </section>

        <span className="at-estilo__seta" aria-hidden="true"><Icone nome="seta" tamanho={18} /></span>

        <section className={`at-estilo__passo${faltaRef ? ' at-estilo__passo--depois' : faltaSentir ? ' at-estilo__passo--vez' : ' at-estilo__passo--vez at-estilo__passo--feito'}`} aria-label="O que o cliente sente">
          <h2 className="at-estilo__passo-cab"><span className="at-estilo__passo-n" aria-hidden="true">{!faltaRef && !faltaSentir ? <Icone nome="check" tamanho={14} /> : '2'}</span>O que o cliente sente</h2>
          <span className="at-estilo__sub">O que o seu cliente deve sentir ao abrir o sistema? Toque em um ou mais itens, ou escreva o que você deseja.</span>
          <form className="at-estilo__digita" onSubmit={(e) => { e.preventDefault(); somarSentir() }}>
            <label htmlFor="at-estilo-sentir" className="at-estilo__so-leitor">Escreva o que você deseja</label>
            <input id="at-estilo-sentir" type="text" value={novoSentir} onChange={(e) => setNovoSentir(e.target.value)} disabled={faltaRef} autoComplete="off" maxLength={40} placeholder="Ex.: tecnologia, acolhimento…" />
            <span className="at-estilo__enter" aria-hidden="true">Enter ↵</span>
          </form>
          <div className={`at-estilo__sentir${!faltaRef && faltaSentir ? ' at-estilo__chama' : ''}`} role="group" aria-label="O que o cliente deve sentir">
            {[...SENTIMENTOS, ...proprios].map((s) => {
              const on = sentir.includes(s)
              return <button key={s} type="button" aria-pressed={on} disabled={faltaRef} className={`at-estilo__chip ${on ? 'at-estilo__chip--on' : ''}`} onClick={() => alternarSentir(s)}>{s}{on && <Icone nome="check" tamanho={14} />}</button>
            })}
          </div>
          {/* Luiz (29/11/2026): o botão só aparece com referência e sentimento, e chega piscando. */}
          {!faltaRef && !faltaSentir && <Botao className="at-estilo__chama at-estilo__mostrar" onClick={propor} disabled={ocupado !== ''}>Mostrar 3 estilos</Botao>}
        </section>

        <span className="at-estilo__seta" aria-hidden="true"><Icone nome="seta" tamanho={18} /></span>

        <section className="at-estilo__passo at-estilo__passo--depois" aria-label="Escolha o estilo">
          <h2 className="at-estilo__passo-cab"><span className="at-estilo__passo-n" aria-hidden="true">3</span>Escolha o estilo</h2>
          <span className="at-estilo__sub">O Atlas monta 3 estilos com a tela inicial do seu sistema já pintada. Você toca no que mais gostar.</span>
          <div className="at-estilo__fantasmas" aria-hidden="true">{[0, 1, 2].map((k) => <span key={k}><i /><i /><i /></span>)}</div>
        </section>
      </div>
      )}

      {/* Luiz (29/11/2026): "Já tenho" ocupa a largura toda (sem a coluna da direita só com texto) e cabe sem rolar. */}
      {modo === 'tenho' && (
        <div className="at-estilo__card at-estilo__tenho">
          <div className="at-estilo__tenho-cab">
            <b className="at-estilo__tit">Mande o que você já tem</b>
            <span className="at-estilo__sub">O Atlas lê tudo e monta o design system do seu sistema a partir disso.</span>
            <span className="at-estilo__sub at-estilo__sub--miuda">Mandou um <b>design-system.md</b> pronto? Ele usa do jeito que veio. Os arquivos ficam na pasta da obra, no seu computador.</span>
          </div>
          <div className="at-estilo__ups">
            {UPLOADS.map((u) => {
              const nomes = enviados[u.id] ?? []
              return (
                <div key={u.id} className="at-estilo__up">
                  <button type="button" className={`at-estilo__upload ${nomes.length ? 'at-estilo__upload--ok' : ''}`} onClick={() => subir(u.id)} aria-label={`${u.nome}: escolher arquivo`}>
                    <span className="at-estilo__upload-ic"><Icone nome={u.icone} tamanho={24} /></span>
                    <span className="at-estilo__upload-txt"><b>{u.nome}</b><span>{u.desc}</span></span>
                    <span className="at-estilo__upload-go">Escolher arquivo</span>
                  </button>
                  {nomes.length > 0 && (
                    <ul className="at-estilo__enviados" aria-label={`Arquivos de ${u.nome}`}>
                      {nomes.map((n) => (
                        <li key={n}><Icone nome="check" tamanho={14} /> {n}{u.id === 'manual' && n === prontoDS && <em> · design system pronto</em>}
                          <button type="button" className="at-estilo__tirar" aria-label={`Tirar ${n}`} onClick={() => tirarEnvio(u.id, n)}><Icone nome="x" tamanho={14} /></button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>
          <div className="at-estilo__tenho-2">
            <div className="at-estilo__paleta">
              <span className="at-estilo__paleta-tit"><b>As cores da sua marca</b> (opcional)</span>
              <PaletaCores cores={paleta} onChange={setPaleta} />
            </div>
            <div className="at-estilo__tenho-campos">
              <CampoFalado rotulo="Ou conte as cores com as suas palavras" obs="(opcional)" valor={coresTxt} onChange={setCoresTxt} placeholder="Ex.: azul-marinho com detalhes dourados" />
              <CampoFalado rotulo="Link do manual ou do Figma" obs="(opcional)" valor={figma} onChange={setFigma} placeholder="figma.com/..." />
              {/* Luiz (29/11/2026): o botão de seguir fica aqui, à vista, sem precisar rolar até o rodapé. */}
              {!guardado && <Botao className={temIdentidade ? 'at-estilo__chama at-estilo__tenho-ir' : 'at-estilo__tenho-ir'} disabled={!temIdentidade || ocupado !== ''} onClick={usarIdentidade}>{ocupado === 'guardando' ? 'Guardando…' : 'Usar a minha identidade e seguir para o nome →'}</Botao>}
            </div>
          </div>
          {aviso && <p className="at-nova__erro" role="alert">{aviso}</p>}
        </div>
      )}

      {modo === 'criar' && porReferencia && emEstilos && <section className="at-estilo__estilos" aria-label="Estilos">
        <div className="at-estilo__resumo">
          <span><b>Você gosta de</b> {refs.map((r) => r.texto).join(', ')}</span>
          <span><b>O cliente deve sentir</b> {sentir.join(', ')}</span>
          <button type="button" className="at-estilo__mais" onClick={() => { setPropostos(null); setGuardado(null) }} disabled={ocupado !== ''}>Mudar as respostas</button>
          <b className="at-estilo__resumo-tit">{ocupado === 'propondo' ? 'Montando 3 estilos para você…' : 'O Atlas montou 3 estilos: toque no que mais gostar'}</b>
        </div>
        {ocupado === 'propondo' && !propostos ? (
          <Pintor />
        ) : propostos && (() => {
          const sel = propostos.find((p) => p.id === escolhido) ?? propostos[0]
          return (
            <div className="at-estilo__escolha">
              <div className="at-estilo__lista-estilos">
                <div className="at-estilo__tres" role="radiogroup" aria-label="Escolha um estilo">
                  {propostos.map((e) => (
                    <button key={e.id} type="button" role="radio" aria-checked={e.id === escolhido} className={`at-estilo__opcao ${e.id === escolhido ? 'at-estilo__opcao--on' : ''}`} onClick={() => { setEscolhido(e.id); setGuardado(null) }}>
                      <span className="at-estilo__faixa" aria-hidden="true"><i style={{ background: e.topo }} /><i style={{ background: e.destaque }} /><i style={{ background: e.fundo }} /></span>
                      <span className="at-estilo__opcao-txt">
                        <span className="at-estilo__opcao-nome"><b style={{ fontFamily: e.fonte }}>{e.nome}</b>{e.id === escolhido && <span className="at-estilo__opcao-sel"><Icone nome="check" tamanho={14} /> Escolhido</span>}</span>
                        <span className="at-estilo__opcao-de">{e.de}</span>
                      </span>
                    </button>
                  ))}
                </div>
                {!guardado && <Botao disabled={ocupado !== ''} onClick={usar}>{ocupado === 'guardando' ? 'Guardando…' : `Usar "${sel.nome}" e desenhar as telas →`}</Botao>}
                <Botao variante="secundario" onClick={propor} disabled={ocupado !== ''}>{ocupado === 'propondo' ? 'Montando os estilos…' : 'Montar outros 3 estilos'}</Botao>
              </div>
              <div className="at-estilo__vitrine" role="region" aria-label={`Como fica o estilo ${sel.nome}`}>
                <figure className="at-estilo__tela"><PreviaEstilo estilo={sel} /><figcaption>Início</figcaption></figure>
                <figure className="at-estilo__tela"><PreviaEstilo estilo={sel} tela="marcar" /><figcaption>Marcar horário</figcaption></figure>
                <figure className="at-estilo__tela"><PreviaEstilo estilo={sel} tela="caixa" /><figcaption>{sel.tela?.abas[3] ?? 'Caixa'}</figcaption></figure>
              </div>
            </div>
          )
        })()}
      </section>}
      </div>

      {erro && <p className="at-nova__erro" role="alert">{erro}</p>}
      {erro === SEM_CLAUDE && conectarClaude && <Botao onClick={conectarClaude}>Conectar o Claude agora</Botao>}
      {guardado && (
        <div className="at-estilo__feito" role="status">
          <b>{guardado.estilo ? `Estilo "${guardado.estilo.nome}" guardado!` : 'Identidade visual guardada!'}</b>
          <span>Ele já é o design system do seu sistema, guardado na pasta da obra. Dá para ajustar depois.</span>
          <code>{guardado.caminho}</code>
        </div>
      )}
      <div className="at-estilo__rodape">
        {guardado && <Botao variante="secundario" onClick={() => setGuardado(null)}>← Escolher outro estilo</Botao>}
        {guardado
          ? <Botao onClick={() => onConcluir?.(guardado)}>Seguir para o nome →</Botao>
          : null}
        <span>Vira o design system do seu sistema. Dá para ajustar depois.</span>
        {onAvancar && !guardado && <Botao variante="secundario" className="at-estilo__avancar" onClick={onAvancar}>Manter o visual de agora e seguir →</Botao>}
      </div>
    </div>
  )
}

