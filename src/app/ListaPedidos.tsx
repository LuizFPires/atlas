// Lista de pedidos de mudança (Luiz, 10/12/2026 20h45): "vamos acumular a lista. O Atlas vai preparando as telas de como
// ficarão… O usuário clica na lista, o Atlas mostra como vai ficar. O usuário aprova ou pede mais algum ajuste. E aí, a hora que
// ele gostar, ele dispara para implementação."
// Cada pedido mostra o andamento (na fila, desenhando com barra, pronto para ver, aprovado). Tocar abre o carrossel (Hoje × Como
// vai ficar), com a decisão tela por tela (26/12/2026). "Implementar N aprovados" manda para a obra. Nada muda antes disso.
import { pctDoDesenho } from './andamento-desenho'
import { useCallback, useEffect, useRef, useState } from 'react'
import { textoDaTrava } from './explicar-trava'
import { textoDaObra } from './ponte-cota'
import { recadoLicenca, type EstadoItemLista, type ItemLista, type ItemListaComPrevia, type PontePosObra } from './ponte-posobra'
import { CarrosselTelas } from './CarrosselTelas'
import { telasParaVer } from './telas-para-ver'
import { CartaoServico, linhaDosServicos, type AcoesServico } from './CartaoServico'
import { textoDaChave } from './servico-textos'
import { pedirContas } from './contas-pedidas'
import './lista-pedidos.css'

const ROTULO: Record<EstadoItemLista, string> = {
  fila: 'Na fila',
  desenhando: 'Desenhando',
  pronto: 'Pronto para você ver',
  aprovado: 'Aprovado',
  bloqueado: 'O Atlas não faz este',
  erro: 'Não deu para desenhar',
  servico: 'Precisa de um serviço de fora',
}
/** Quanto leva, em média, para desenhar um pedido (entender + prévia). A barra anda pelo tempo e para em 95%. */

interface Props {
  pasta: string
  posobra: PontePosObra
  /** De quanto em quanto tempo a lista é lida de novo enquanto há pedido andando. */
  intervaloMs?: number
  /** Muda quando a tela manda um pedido novo (a lista lê na hora). */
  versao?: number
  onImplementou?: (n: number) => void
  /** Quadro do pós-obra (protótipo B, 25/12/2026): só os pedidos nestas situações (cada coluna mostra os dela). */
  so?: readonly EstadoItemLista[]
  /** Algo mudou (aprovou, tirou, ajustou): a outra coluna lê de novo. */
  onMudou?: () => void
  /** Quantos pedidos esta coluna mostra (para o "nada aqui"). */
  onItens?: (n: number) => void
  /** Quadro: a tela lê a lista uma vez só e entrega a mesma a cada coluna (sem ler duas vezes). */
  dados?: readonly ItemLista[]
  /** Leva à tela Contas para ligar o Fly.io. */
  onLigarConta?: () => void
}

const semTela = (it: ItemListaComPrevia) => !!it.previa && telasParaVer(it.previa).length === 0

export function ListaPedidos({ pasta, posobra, intervaloMs = 4000, versao = 0, onImplementou, so, onMudou, onItens, dados, onLigarConta }: Props) {
  const [itensProprios, setItens] = useState<ItemLista[]>([])
  const [aberto, setAberto] = useState<ItemListaComPrevia | null>(null)
  /** O carrossel (tela cheia) do pedido aberto: ver e aprovar tela por tela. */
  const [vendo, setVendo] = useState(false)
  const [ajustando, setAjustando] = useState(false)
  const [ajuste, setAjuste] = useState('')
  const [faltaAjuste, setFaltaAjuste] = useState(false)
  const [confirmarTirar, setConfirmarTirar] = useState(false)
  const [fazendo, setFazendo] = useState(false)
  /** O pedido que está indo para a obra agora: o botão responde no mesmo instante (Luiz, 28/12/2026). */
  const [mandando, setMandando] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const [recado, setRecado] = useState('')
  const [agora, setAgora] = useState(() => Date.now())
  const soChave = so ? so.join(',') : ''
  const itens = dados ? dados.filter((x) => !so || so.includes(x.estado)) : itensProprios
  const vivo = useRef(true)
  const onItensRef = useRef(onItens)
  useEffect(() => { onItensRef.current = onItens })
  useEffect(() => () => { vivo.current = false }, [])

  const ler = useCallback(async () => {
    if (!posobra.listaPedidos || dados) return
    try { const l0 = await posobra.listaPedidos(pasta); const l = so ? l0.filter((x) => so.includes(x.estado)) : l0; if (vivo.current) { setItens(l); setAgora(Date.now()); onItensRef.current?.(l.length) } } catch { /* tenta na próxima */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `so` muda só pela chave (lista fixa por coluna)
  }, [pasta, posobra, soChave])
  useEffect(() => { const t = setTimeout(() => void ler(), 0); return () => clearTimeout(t) }, [ler, versao])
  const andando = itens.some((x) => x.estado === 'fila' || x.estado === 'desenhando')
  useEffect(() => {
    const t = setInterval(() => void ler(), andando ? intervaloMs : intervaloMs * 4)
    return () => clearInterval(t)
  }, [ler, andando, intervaloMs])
  // Com os itens vindos de fora (`dados`), ninguém lê aqui: o relógio do % precisa andar sozinho (ficava parado em 6%).
  useEffect(() => {
    if (!dados || !andando) return
    const t = setInterval(() => setAgora(Date.now()), Math.min(1000, intervaloMs))
    return () => clearInterval(t)
  }, [dados, andando, intervaloMs])

  const abrir = async (it: ItemLista) => {
    setErro(''); setRecado(''); setAjustando(false); setAjuste(''); setConfirmarTirar(false)
    if (aberto?.id === it.id) { setAberto(null); setVendo(false); return }
    if (!posobra.verPedido) return
    try { const v = await posobra.verPedido(pasta, it.id); if (vivo.current) { setAberto(v); setVendo(it.estado === 'pronto' && telasParaVer(v.previa).length > 0) } } catch (e) { setErro(textoDaTrava(e, 'Não consegui abrir este pedido.')) }
  }
  const agir = async (fn: () => Promise<unknown>, depois?: () => void) => {
    setFazendo(true); setErro('')
    try { await fn(); depois?.(); await ler(); onMudou?.() } catch (e) { setErro(e instanceof Error && e.message === 'sem-licenca' ? recadoLicenca(((e as Error & { motivo?: string }).motivo ?? 'negado') as Parameters<typeof recadoLicenca>[0]) : textoDaTrava(e, 'Não deu certo desta vez. Tente de novo.')) } finally { if (vivo.current) setFazendo(false) }
  }
  const aprovar = (id: string) => agir(() => posobra.aprovarPedido!(pasta, id), () => setAberto(null))
  const redesenhar = (id: string) => {
    if (!ajuste.trim()) { setFaltaAjuste(true); return }
    void agir(() => posobra.ajustarPedido!(pasta, id, ajuste.trim()), () => { setAberto(null); setAjustando(false); setAjuste('') })
  }
  const construir = (id: string) => { setMandando(id); setRecado(''); return agir(async () => {
    const r = await posobra.construirSemVer!(pasta, id)
    if (r.servico) return
    setRecado(r.construindo ? 'Combinado: o Atlas vai construir. Acompanhe em “Com o Atlas”, nesta tela. Se ele estiver ocupado, o pedido espera a vez e começa sozinho.' : 'Combinado: assim que o Atlas entender o pedido, ele já começa a construir.')
    if (r.construindo) onImplementou?.(1)
  }, () => setAberto(null)).finally(() => { if (vivo.current) setMandando(null) }) }
  // Serviço de fora: a resposta fica no próprio cartão; deu certo, a lista é lida de novo e o pedido segue sozinho.
  const acoesServico = (it: ItemLista): AcoesServico => {
    const chamar = async (f: () => ReturnType<NonNullable<PontePosObra['retestarServico']>>) => {
      try { const t = textoDaChave(await f()); if (t.certo) { await ler(); onMudou?.() } return t } catch (e) { return { certo: false, titulo: textoDaTrava(e, 'Não consegui guardar a chave.'), fazer: '' } }
    }
    return {
      guardar: (s, c) => chamar(() => posobra.guardarChaveServico!(pasta, s, c)),
      retestar: (s) => chamar(() => posobra.retestarServico!(pasta, s)),
      abrir: (s, d) => { posobra.abrirServico?.(s, d).catch((e) => setErro(textoDaTrava(e, 'Não consegui abrir o site.'))) },
      ligarFly: () => { pedirContas(['fly']); onLigarConta?.() },
      depois: () => void agir(async () => { await posobra.servicoDepois!(pasta, it.id); setRecado('Combinado: o Atlas vai construir. A chave que falta continua aqui, em “Com você”.'); onImplementou?.(1) }),
    }
  }
  const tirar = (id: string) => agir(() => posobra.tirarPedido!(pasta, id), () => setAberto(null))
  const aprovados = itens.filter((x) => x.estado === 'aprovado').length
  const prontos = itens.filter((x) => x.estado === 'pronto').length
  const implementar = () => agir(async () => {
    const r = await posobra.implementarAprovados!(pasta)
    setRecado(r.implementados === 1 ? '1 mudança foi para a obra. O Atlas avisa quando ficar pronta para você conferir.' : `${r.implementados} mudanças foram para a obra, uma depois da outra. O Atlas avisa quando cada uma ficar pronta para você conferir.`)
    onImplementou?.(r.implementados)
  })

  if (!posobra.listaPedidos || (itens.length === 0 && !recado)) return null

  const acoesDecisao = (it: ItemListaComPrevia) => (
    <div className="at-lp__acoes">
      <button type="button" className="at-lp__ok" disabled={fazendo} onClick={() => void aprovar(it.id)}>Aprovar</button>
      <button type="button" className="at-lp__sec" disabled={fazendo} onClick={() => { setAjustando(true); setFaltaAjuste(false) }}>Pedir ajuste</button>
    </div>
  )

  return (
    <section className="at-lp" aria-label={so ? undefined : 'Lista de pedidos'}>
      {!so && <><div className="at-lp__topo">
        <span className="at-lp__rotulo">SEUS PEDIDOS</span>
        <span className="at-lp__resumo">{itens.length === 1 ? '1 pedido' : `${itens.length} pedidos`}{prontos ? ` · ${prontos} para você ver` : ''}{aprovados ? ` · ${aprovados} ${aprovados === 1 ? 'aprovado' : 'aprovados'}` : ''}</span>
      </div>
      <p className="at-lp__nota">Pode pedir o próximo enquanto o Atlas desenha. Ele prepara um pedido por vez e nada muda no seu sistema antes de você aprovar e tocar em “Implementar”.</p></>}
      {itens.length > 0 && (
        <ul className="at-lp__lista" aria-label="Seus pedidos">
          {itens.map((it, i) => {
            const pct = it.estado === 'desenhando' ? (it.andamento?.pct ?? pctDoDesenho(it.desde, agora)) : 0
            const aberta = aberto?.id === it.id
            // Já tocou em "Construir": a tela diz que recebeu até o pedido entrar na obra (Luiz, 29/12/2026).
            const indo = mandando === it.id || (!!it.semVer && (it.estado === 'fila' || it.estado === 'desenhando'))
            const construirJa = aberta && (!indo || mandando === it.id) && !!posobra.construirSemVer && !['bloqueado', 'aprovado', 'servico'].includes(it.estado) && !semTela(aberto)
            const telas = aberta && telasParaVer(aberto.previa).length > 0 && (it.estado === 'pronto' || it.estado === 'aprovado')
            return (
              <li key={it.id} className={`at-lp__item at-lp__item--${it.estado}${aberta ? ' at-lp__item--aberto' : ''}`}>
                {!it.lembrete && <button type="button" className="at-lp__linha" aria-expanded={aberta} onClick={() => void abrir(it)}>
                  <span className="at-lp__n">{i + 1}</span>
                  <span className="at-lp__titulo">{so && it.estado === 'pronto' ? (it.semTela ? <>Aprovar: <b>{textoDaObra(it.titulo, 60)}</b></> : <>Aprovar o desenho: <b>{textoDaObra(it.titulo, 60)}</b></>) : textoDaObra(it.titulo, 60)}</span>
                  <span className={`at-lp__chip at-lp__chip--${it.estado}`}>{so && it.estado === 'pronto' ? (it.semTela ? 'Ver e aprovar' : 'Ver o desenho') : indo ? 'Recebido, começando' : ROTULO[it.estado]}{it.estado === 'desenhando' && !indo ? ` · ${pct}%` : ''}</span>
                </button>}
                {it.estado === 'desenhando' && !indo && <span className="at-lp__barra" role="progressbar" aria-label={`Desenhando ${textoDaObra(it.titulo, 60)}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></span>}
                {indo ? <span className="at-lp__andamento" role="status">O Atlas está lendo o pedido e já começa a construir. Leva até 1 minuto.</span> : it.estado === 'desenhando' && it.andamento && <span className="at-lp__andamento">{textoDaObra(it.andamento.txt, 120)}</span>}
                {it.estado === 'servico' && it.servicos && posobra.guardarChaveServico && <div className="at-lp__det"><CartaoServico servicos={it.servicos} acoes={acoesServico(it)} ocupado={fazendo} lembrete={it.lembrete} /></div>}
                {it.versaoNovaDe && posobra.tirarPedido && it.estado !== 'aprovado' && (
                  <div className="at-lp__det at-lp__versao" role="group" aria-label="Versão nova do mesmo arquivo">
                    <p className="at-lp__pediu">Este arquivo é a versão nova do pedido “{textoDaObra(it.versaoNovaDe.titulo, 60)}”. Construir os dois faria o trabalho duas vezes.</p>
                    <div className="at-lp__acoes"><button type="button" className="at-lp__sec" disabled={fazendo} onClick={() => void tirar(it.versaoNovaDe!.id)}>Ficar só com este</button></div>
                  </div>
                )}
                {aberta && aberto && (
                  <div className="at-lp__det" role="region" aria-label={it.estado === 'fila' || it.estado === 'desenhando' ? `O que você pediu: ${textoDaObra(it.titulo, 60)}` : `Como vai ficar: ${textoDaObra(it.titulo, 60)}`}>
                    {aberto.texto && <p className="at-lp__pediu">Você pediu: “{textoDaObra(aberto.texto, 2000)}”</p>}
                    {!!aberto.arquivos?.length && <p className="at-lp__pediu">{aberto.arquivos.length === 1 ? 'Arquivo junto:' : 'Arquivos juntos:'} {aberto.arquivos.map((n) => textoDaObra(n, 120)).join(', ')}</p>}
                    {aberto.ajustes.length > 0 && <p className="at-lp__pediu">Ajustes: {aberto.ajustes.map((a) => `“${textoDaObra(a, 120)}”`).join(', ')}</p>}
                    {it.estado === 'bloqueado' && <p className="at-lp__aviso">Este pedido o Atlas não faz (vai contra as regras de uso). Tire da lista.</p>}
                    {it.estado === 'erro' && <p className="at-lp__aviso">Não consegui desenhar como vai ficar. Peça um ajuste contando de outro jeito, ou tire da lista.</p>}
                    {telasParaVer(aberto.previa).length > 0 && (it.estado === 'pronto' || it.estado === 'aprovado') && (
                      <div className="at-lp__telas">
                        <ul aria-label="Telas que mudam">
                          {telasParaVer(aberto.previa).map((t) => { const d = aberto.decisoes?.[t.id]?.d; return <li key={t.id}><span>{textoDaObra(t.nome, 60)}</span><small>{it.estado === 'aprovado' || d === 'aprovada' ? 'aprovada' : d === 'ajustar' ? 'quero diferente' : 'para ver'}</small></li> })}
                        </ul>
                      </div>
                    )}
                    {vendo && aberto.previa && (
                      <CarrosselTelas key={`${aberto.id}-${aberto.previa.versao}`} pedido={it.titulo} previa={aberto.previa} decisoes={aberto.decisoes ?? {}} soVer={it.estado !== 'pronto'}
                        onDecidir={async (tela, d, quer) => { const r = await posobra.decidirTela!(pasta, aberto.id, tela, d, quer); if (vivo.current) setAberto((x) => (x && x.id === aberto.id ? { ...x, decisoes: r.decisoes } : x)) }}
                        onConcluir={async (acao) => { if (acao === 'construir') await posobra.aprovarPedido!(pasta, aberto.id); else await posobra.ajustarPedido!(pasta, aberto.id, ''); setVendo(false); setAberto(null); await ler(); onMudou?.() }}
                        onFechar={() => setVendo(false)} />
                    )}
                    {(it.estado === 'pronto' || it.estado === 'aprovado') && linhaDosServicos(it.servicos) && <p className="at-lp__pediu">Vai precisar de um serviço de fora: <b>{linhaDosServicos(it.servicos)!.nomes}</b>, cerca de R$ {linhaDosServicos(it.servicos)!.reais} por mês. O Atlas ajuda a ligar antes de construir.</p>}
                    {semTela(aberto) && <p className="at-lp__pediu">Este pedido não muda nenhuma tela: é só por dentro do sistema. Por isso não tem “como está × como vai ficar”.</p>}
                    {aberto.entendi && <p className="at-lp__pediu">{aberto.entendi}</p>}
                    {!!aberto.passos?.length && <ul className="at-lp__passos" aria-label="O que o Atlas vai fazer">{aberto.passos.map((x, k) => <li key={k}>{x}</li>)}</ul>}
                    {ajustando ? (
                      <div className="at-lp__ajuste">
                        <label htmlFor={`aj-${it.id}`}>O que mudar no desenho</label>
                        <textarea id={`aj-${it.id}`} rows={3} value={ajuste} disabled={fazendo} onChange={(e) => { setAjuste(e.target.value); setFaltaAjuste(false) }} />
                        {faltaAjuste && <span className="at-lp__erro" role="alert">Conte o que mudar no desenho.</span>}
                        <div className="at-lp__acoes">
                          <button type="button" className="at-lp__ok" disabled={fazendo} onClick={() => redesenhar(it.id)}>Redesenhar →</button>
                          <button type="button" className="at-lp__sec" disabled={fazendo} onClick={() => setAjustando(false)}>Voltar</button>
                        </div>
                      </div>
                    ) : it.estado === 'pronto' && semTela(aberto) ? acoesDecisao(aberto) : it.estado === 'aprovado' ? (
                      <div className="at-lp__acoes"><span className="at-lp__pediu">Aprovado. Vai junto quando você tocar em “Implementar”.</span><button type="button" className="at-lp__sec" disabled={fazendo} onClick={() => setAjustando(true)}>Pedir ajuste</button></div>
                    ) : it.estado === 'erro' ? (
                      <div className="at-lp__acoes"><button type="button" className="at-lp__sec" disabled={fazendo} onClick={() => setAjustando(true)}>Pedir ajuste</button></div>
                    ) : null}
                    {/* Luiz (27/12/2026 09h29): os dois botões juntos, embaixo do que o Atlas entendeu. */}
                    {!ajustando && (construirJa || telas) && <>
                        <div className="at-lp__acoes">
                          {construirJa && <button type="button" className="at-lp__sec" disabled={fazendo} aria-busy={mandando === it.id} onClick={() => void construir(it.id)}>{mandando === it.id ? 'Mandando para a obra…' : it.estado === 'pronto' ? 'Construir' : 'Construir sem esperar o desenho'}</button>}
                          {telas && <button type="button" className="at-lp__ok" onClick={() => setVendo(true)}>{it.estado === 'aprovado' ? 'Ver as telas' : 'Ver e aprovar tela por tela'}</button>}
                        </div>
                        {construirJa && <span className="at-lp__pediu">{it.estado === 'pronto' ? '“Construir” começa já, sem mostrar as telas antes. O sistema no ar só muda quando você publicar.' : 'O Atlas pula o desenho e já constrói. O sistema no ar só muda quando você publicar. Quer ver antes? Espere: o pedido vai sozinho para Aprovar.'}</span>}
                    </>}
                    {confirmarTirar
                      ? <div className="at-lp__acoes" role="group" aria-label="Confirmar tirar da lista"><span>Tirar “{textoDaObra(it.titulo, 60)}” da lista?</span><button type="button" className="at-lp__perigo" disabled={fazendo} onClick={() => void tirar(it.id)}>Sim, tirar</button><button type="button" className="at-lp__sec" disabled={fazendo} onClick={() => setConfirmarTirar(false)}>Manter</button></div>
                      : <button type="button" className="at-lp__tirar" disabled={fazendo} onClick={() => setConfirmarTirar(true)}>Tirar da lista</button>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {erro && <p className="at-lp__erro" role="alert">{erro}</p>}
      {recado && <p className="at-lp__recado" role="status">{recado}</p>}
      {aprovados > 0 && <button type="button" className="at-lp__impl" disabled={fazendo} onClick={() => void implementar()}>{fazendo ? 'Conferindo a licença…' : `Implementar ${aprovados} ${aprovados === 1 ? 'aprovado' : 'aprovados'} →`}</button>}
    </section>
  )
}
