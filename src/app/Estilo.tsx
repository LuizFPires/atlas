import { useContext, useEffect, useRef, useState } from 'react'
import { textoDaTrava } from './explicar-trava'
import { Botao, CampoFalado, Icone, Microfone, useVoz } from '../ui'
import type { PonteArquivos } from './ponte-arquivos'
import type { EntradaEstilo, EstiloProposto, PonteEstilo } from './ponte-estilo'
import { entenderReferencias, MAX_REFERENCIAS, MIN_REFERENCIAS, MODOS, normalizarLink, seuNegocio, SENTIMENTOS, UPLOADS } from './estilo-dados'
import { ContextoConectarClaude } from './conectar-claude'
import { PaletaCores } from './PaletaCores'
import { Pintor } from './Pintor'
import './estilo.css'
import { PreviaEstilo } from './PreviaEstilo'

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
  // Conversa (Luiz, 29/11/2026, opção B): o Atlas pergunta; a resposta vem pela barra de baixo. `respostas` = o que a pessoa disse.
  const [resposta, setResposta] = useState('')
  const [respostas, setRespostas] = useState<string[]>([])
  const [sentir, setSentir] = useState<string[]>([])
  const [extra, setExtra] = useState('')
  const [aviso, setAviso] = useState('')
  const [propostos, setPropostos] = useState<EstiloProposto[] | null>(null)
  const [escolhido, setEscolhido] = useState('')
  const [ocupado, setOcupado] = useState<'' | 'propondo' | 'guardando'>('')
  const [erro, setErro] = useState('')
  const conectarClaude = useContext(ContextoConectarClaude)
  const [guardado, setGuardado] = useState<{ estilo: EstiloProposto | null; caminho: string } | null>(null)
  const [modo, setModo] = useState<'criar' | 'tenho'>('criar')
  // Identidade que o cliente já tem: nomes dos arquivos guardados na obra, por tipo.
  const [enviados, setEnviados] = useState<Record<string, string[]>>({})
  const [coresTxt, setCoresTxt] = useState('')
  const [paleta, setPaleta] = useState<string[]>([])
  const [figma, setFigma] = useState('')
  // Nome REALMENTE gravado na raiz da obra do design-system.md pronto ('' = não veio nenhum).
  const [prontoDS, setProntoDS] = useState('')

  const { gravando, alternar, suportado } = useVoz((falado) => setResposta((v) => [v, falado].filter(Boolean).join(' ')))
  const total = refs.length
  const cheio = total >= MAX_REFERENCIAS
  // A pergunta da vez: primeiro as referências; com pelo menos uma, o sentimento (e o que vier escrito vira o "do seu jeito").
  const [vez, setVez] = useState<'refs' | 'sentir'>('refs')
  // A conversa rola sozinha até a última fala (a barra de resposta fica sempre à vista embaixo).
  const falas = useRef<HTMLDivElement>(null)
  useEffect(() => { const f = falas.current; if (f) f.scrollTop = f.scrollHeight }, [refs.length, respostas.length, sentir.length, vez])

  const enviar = () => {
    const t = resposta.trim()
    if (!t) return
    if (gravando) alternar()
    setResposta('')
    setRespostas((r) => [...r, t])
    if (vez === 'sentir') { setExtra((x) => [x, t].filter(Boolean).join('. ')); return }
    const novas = entenderReferencias(t).filter((n) => !refs.some((r) => r.texto.toLowerCase() === n.nome.toLowerCase()))
    if (!novas.length) { setAviso('Não entendi um nome de site ou app aí. Pode falar só o nome, tipo "Apple" ou "Nubank".'); return }
    const cabem = novas.slice(0, Math.max(0, MAX_REFERENCIAS - refs.length))
    setAviso(cabem.length < novas.length ? 'Três referências já bastam. Fiquei com as primeiras.' : '')
    setRefs([...refs, ...cabem.map((n): Ref => n.tipo === 'link' ? { tipo: 'link', valor: n.site!, texto: n.nome } : { tipo: 'nome', valor: n.nome, texto: n.nome, site: n.site })])
    if (refs.length + cabem.length > 0) setVez('sentir')
  }

  const mandarPrint = async () => {
    if (cheio) { setAviso('Três referências já bastam. Tire uma para colocar outra.'); return }
    try {
      const a = await arquivos.escolher('imagem')
      if (!a) return
      const g = await arquivos.guardar(obra.pasta, 'estilo/referencias', a.token)
      setAviso('')
      setRefs((r) => [...r, { tipo: 'print', valor: g.nome, texto: `Print: ${g.nome}` }])
      setVez('sentir')
    } catch (e) { setAviso(recadoPrint(e)) }
  }

  const entrada = (): EntradaEstilo => ({
    // O nome de marca vai como "fala": o Claude usa o que já sabe dela (links seguem sendo só texto para ele).
    referencias: refs.map((r) => (r.tipo === 'nome' ? { tipo: 'fala' as const, valor: `marca: ${r.valor}${r.site ? ` (${r.site})` : ''}` } : { tipo: r.tipo, valor: r.valor })),
    sentimentos: sentir,
    extra: extra.trim(),
  })
  const faltaRef = total < MIN_REFERENCIAS
  const faltaSentir = sentir.length === 0 && !extra.trim()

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

  const usar = async () => {
    const e = propostos?.find((p) => p.id === escolhido)
    if (!e) return
    setErro('')
    setOcupado('guardando')
    try {
      const { caminho } = await estilo.materializar(obra.pasta, { tipo: 'estilo', estilo: e, entrada: entrada() })
      setGuardado({ estilo: e, caminho })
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
        identidade: { arquivos: todosArquivos.filter((n) => n !== prontoDS), cores: [paleta.length ? `Cores da marca: ${paleta.join(', ')}` : '', coresTxt.trim(), figmaOk ?? ''].filter(Boolean).join(String.fromCharCode(10)), prontoDS: prontoDS || undefined },
      })
      setGuardado({ estilo: null, caminho })
    } catch (x) { setErro(textoDaTrava(x, 'Não consegui guardar o design system na pasta da obra. O que você mandou continua aqui.')) }
    finally { setOcupado('') }
  }

  const alternarSentir = (s: string) => setSentir(sentir.includes(s) ? sentir.filter((x) => x !== s) : [...sentir, s])

  return (
    <div className="at-estilo">
      {/* As etapas ficam só na faixa de cima (EtapasObra); aqui, só o nome da obra. */}
      <div className="at-estilo__fases"><span className="at-estilo__proj">OBRA · {obra.nome.toUpperCase()}</span></div>
      <header className="at-estilo__cab">
        <h1>Que visual combina com {seuNegocio(obra.nome)}?</h1>
        <span>Antes de desenhar as telas, vamos escolher as cores, as letras e o jeito dos botões. Assim o protótipo já nasce com o jeito {seuNegocio(obra.nome).replace(/^a /, 'da ').replace(/^o /, 'do ')}.</span>
      </header>

      <div className="at-estilo__modos" role="group" aria-label="Como você quer começar">
        {MODOS.map((m) => <button key={m.id} type="button" aria-pressed={modo === m.id} className={`at-estilo__modo ${modo === m.id ? 'at-estilo__modo--on' : ''}`} onClick={() => { setModo(m.id); setErro(''); setAviso(''); setGuardado(null) }}>{m.nome}</button>)}
      </div>
      <div className={`at-estilo__grade${modo === 'tenho' ? ' at-estilo__grade--uma' : ''}`}>
      {modo === 'criar' && (
      <div className="at-estilo__conversa">
        <div className="at-estilo__falas" ref={falas} role="log" aria-label="Conversa com o Atlas">
          <Balao>Me conta: quais sites ou apps você acha bonitos? Pode ser de qualquer ramo. <b>Pode falar só o nome</b>, que eu acho o site.</Balao>
          {respostas[0] && <Balao voce>{respostas[0]}</Balao>}
          {refs.length > 0 && (
            <Balao>
              {refs.length === 1 ? 'Anotei esta. Confere se é isso:' : `Anotei estas ${refs.length}. Confere se é isso:`}
              <ul className="at-estilo__achados" aria-label="Referências que o Atlas entendeu">
                {refs.map((r) => (
                  <li key={r.texto} className="at-estilo__achado">
                    <span className="at-estilo__achado-ic" aria-hidden="true">{r.texto.slice(0, 1).toUpperCase()}</span>
                    <span className="at-estilo__achado-txt"><b>{r.texto}</b>{r.tipo === 'nome' && <em>{r.site ?? 'o Atlas conhece pelo nome'}</em>}</span>
                    <span className="at-estilo__achado-ok" aria-hidden="true"><Icone nome="check" tamanho={14} /></span>
                    <button type="button" className="at-estilo__tirar" aria-label={`Tirar ${r.texto}`} onClick={() => { const resto = refs.filter((x) => x !== r); setRefs(resto); if (!resto.length) setVez('refs') }}><Icone nome="x" tamanho={14} /></button>
                  </li>
                ))}
              </ul>
              {!cheio && vez === 'sentir' && <button type="button" className="at-estilo__mais" onClick={() => setVez('refs')}>Quero mandar mais uma</button>}
            </Balao>
          )}
          {refs.length > 0 && (
            <Balao>
              E o que o seu cliente deve sentir ao abrir o sistema? Toque em um ou mais, ou fale do seu jeito.
              <div className={`at-estilo__sentir${faltaSentir ? ' at-estilo__chama' : ''}`} role="group" aria-label="O que o cliente deve sentir">
                {SENTIMENTOS.map((s) => {
                  const on = sentir.includes(s)
                  return <button key={s} type="button" aria-pressed={on} className={`at-estilo__chip ${on ? 'at-estilo__chip--on' : ''}`} onClick={() => alternarSentir(s)}>{on && <Icone nome="check" tamanho={14} />}{s}</button>
                })}
              </div>
            </Balao>
          )}
          {respostas.slice(1).map((r, k) => <Balao key={k} voce>{r}</Balao>)}
          {refs.length > 0 && !faltaSentir && !propostos && ocupado === '' && <Balao>Pronto! Já dá para eu montar 3 estilos. Toque em <b>Mostrar 3 estilos</b>.</Balao>}
        </div>
        {aviso && <p className="at-nova__erro at-estilo__aviso" role="alert">{aviso}</p>}
        <form className={`at-estilo__barra${vez === 'refs' && !refs.length ? ' at-estilo__chama' : ''}`} onSubmit={(e) => { e.preventDefault(); enviar() }}>
          <Microfone gravando={gravando} onAlternar={alternar} className="at-estilo__barra-mic" />
          <label htmlFor="at-estilo-resposta" className="at-estilo__so-leitor">Sua resposta</label>
          <textarea id="at-estilo-resposta" rows={1} value={resposta} onChange={(e) => setResposta(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() } }}
            placeholder={vez === 'refs' ? 'Ex.: gosto da loja da Apple, da Simpla e do Airbnb' : 'Quer dizer do seu jeito? Ex.: barbearia de bairro, mas com capricho'} />
          <button type="button" className="at-estilo__barra-clipe" aria-label="Mandar print" title="Mandar o print de um app ou site que você gosta" onClick={mandarPrint}><Icone nome="clipe" tamanho={18} /></button>
          <Botao type="submit" disabled={!resposta.trim()}>Enviar</Botao>
        </form>
        {!suportado && <span className="at-estilo__sub">Este computador não liberou o microfone. Pode digitar normalmente.</span>}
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
            </div>
          </div>
          {aviso && <p className="at-nova__erro" role="alert">{aviso}</p>}
        </div>
      )}

      {modo === 'criar' && <section className="at-estilo__estilos" aria-label="Estilos">
        {(propostos || ocupado === 'propondo') && <div className="at-estilo__estilos-cab"><b>O Atlas montou 3 estilos para você</b><span>toque para escolher</span></div>}
        {ocupado === 'propondo' ? (
          <Pintor />
        ) : propostos ? (
          <div className="at-estilo__tres" role="radiogroup" aria-label="Escolha um estilo">
            {propostos.map((e) => (
              <button key={e.id} type="button" role="radio" aria-checked={e.id === escolhido} className={`at-estilo__opcao ${e.id === escolhido ? 'at-estilo__opcao--on' : ''}`} onClick={() => { setEscolhido(e.id); setGuardado(null) }}>
                <PreviaEstilo estilo={e} />
                <div className="at-estilo__bolas" aria-hidden="true"><span style={{ background: e.topo }} /><span style={{ background: e.destaque }} /><span style={{ background: e.fundo }} /></div>
                <b>{e.nome}</b>
                <span>{e.de}</span>
              </button>
            ))}
          </div>
        ) : (
          <aside className="at-estilo__sabe" aria-label="O que o Atlas já sabe">
            <span className="at-estilo__sabe-rot">O QUE O ATLAS JÁ SABE</span>
            <span className="at-estilo__sabe-linha"><span>Referências</span><b className={total >= MIN_REFERENCIAS ? 'at-estilo__sabe-ok' : ''}>{total} de {MAX_REFERENCIAS}{total >= MIN_REFERENCIAS ? ' ✓' : ''}</b></span>
            <span className="at-estilo__sabe-linha"><span>O cliente deve sentir</span><b>{sentir.length ? sentir.join(', ') : '—'}</b></span>
            <span className="at-estilo__sabe-linha"><span>Do seu jeito</span>{extra ? <b>{extra}</b> : <em>opcional</em>}</span>
            <span className="at-estilo__sabe-dica">Os 3 estilos aparecem aqui assim que você responder.</span>
          </aside>
        )}
        {/* Luiz (29/11/2026): o botão só aparece depois da conversa (referência e sentimento) e chega piscando. */}
        {(!faltaRef && !faltaSentir) && <Botao className={!propostos && ocupado === '' ? 'at-estilo__chama' : ''} onClick={propor} disabled={ocupado !== ''}>{ocupado === 'propondo' ? 'Montando os estilos…' : propostos ? 'Montar os 3 estilos de novo' : 'Mostrar 3 estilos'}</Botao>}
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
          : modo === 'tenho'
            ? <Botao disabled={!temIdentidade || ocupado !== ''} onClick={usarIdentidade}>{ocupado === 'guardando' ? 'Guardando…' : 'Usar a minha identidade e seguir para o nome →'}</Botao>
            : propostos && <Botao disabled={ocupado !== ''} onClick={usar}>{ocupado === 'guardando' ? 'Guardando…' : `Usar "${propostos?.find((p) => p.id === escolhido)?.nome ?? ''}" e desenhar as telas →`}</Botao>}
        <span>Vira o design system do seu sistema. Dá para ajustar depois.</span>
        {onAvancar && !guardado && <Botao variante="secundario" className="at-estilo__avancar" onClick={onAvancar}>Manter o visual de agora e seguir →</Botao>}
      </div>
    </div>
  )
}

/** Um balão da conversa: do Atlas (à esquerda, com a bolinha "A") ou da pessoa (à direita, verde). */
function Balao({ voce = false, children }: { voce?: boolean; children: React.ReactNode }) {
  return voce
    ? <div className="at-estilo__balao at-estilo__balao--voce"><span className="at-estilo__balao-rot">VOCÊ</span>{children}</div>
    : <div className="at-estilo__balao-linha"><span className="at-estilo__balao-a" aria-hidden="true">A</span><div className="at-estilo__balao">{children}</div></div>
}
