import type { PonteNuvem } from './ponte-nuvem'
import { mensagemPolitica } from './ponte-politica'
import { textoDaTrava } from './explicar-trava'
import { useEffect, useState, useRef } from 'react'
import { palavras } from './plataforma'
import { Botao, Icone, Microfone, Trabalhando, useVoz } from '../ui'
import type { ObraDoEstilo } from './Estilo'
import type { PonteClaude, Plano } from './ponte-claude'
import { NOME_PLANO } from './claude-plano'
import { MODO_RECOMENDADO, MODOS_OBRA, PARADAS_REAIS, TEXTO_MODO, type Etapa, type ModoObra, type Planejamento, type PonteConstrucao, type PonteModoObra } from './ponte-construcao'
import { EscolherComeco } from './EscolherComeco'
import type { ComoComecar, EstadoFila, MudancaDoPlano } from './ponte-construcao'
import { CapacidadesObra, escolhaCompleta, etapasComCapacidades } from './CapacidadesObra'
import type { CapacidadeId } from '../kit/capacidades'
import './aprovar.css'

/** O notebook é o canteiro (TP1Tampa): ajustar a tampa na tomada (powercfg, com o clique da pessoa). Só no Atlas instalado. */
export interface PonteTampa {
  ajustada(): Promise<boolean>
  ajustar(): Promise<{ ok: true } | { ok: false; motivo: string; etapa?: string; saida?: string }>
  /** Luiz (25/12/2026): quando o Atlas não consegue ajustar, abre a tela do Windows onde a pessoa escolhe o que a tampa faz. */
  abrirConfiguracao?(): Promise<void>
}
const CHAVE_EU_CUIDO = 'atlas:tampa:eu-cuido'

interface Props {
  obra: ObraDoEstilo
  construcao: PonteConstrucao
  claude: PonteClaude
  /** Preferência do modo, guardada na pasta da obra (o painel da obra, M19, lê a mesma). */
  modos: PonteModoObra
  /** Volta ao protótipo (batismo). */
  /** Sem uso desde 29/11/2026 (a faixa das etapas volta). */
  onVoltar?: () => void
  /** "Quero mudar algo" pediu uma tela que não existe: leva ao protótipo com o pedido já escrito. */
  onDesenhar?: (pedido: string) => void
  /** Depois que a obra começou (PLAN.md gerado e construção disparada no modo escolhido): segue para o painel da obra (M19); até lá, volta às obras. */
  onComecou?: () => void
  tampa?: PonteTampa
  /** Luiz, 08/12/2026: o aviso "antes de começar" considera a nuvem (obra que anda com o notebook desligado). */
  nuvem?: PonteNuvem
  /** Abre a tela "computador ou nuvem" e volta para cá. */
  onLigarNuvem?: () => void
  /** TI1TestarIdeia (28/11/2026): "Quer ver como 500 clientes reagem?" antes de construir. Opcional: dá para construir direto. */
  onTestarIdeia?: () => void
}

export const recadoDoErroAprovar = (e: unknown) => {
  switch (e instanceof Error ? e.message : '') {
    case 'indisponivel': return 'Quem monta o plano da obra ainda não está ligado neste computador. Quando estiver, esta tela passa a funcionar; você não precisa refazer nada.'
    case 'ja-iniciada': return 'Esta obra já foi começada antes. Nada se perdeu: é só abrir o painel da obra.'
    case 'ja-rodando': return 'O Atlas está começando outra obra agora. Espere alguns segundos e toque em Começar a obra de novo.'
    case 'outra-obra-trabalhando': return 'Outra obra está trabalhando agora. Escolha como começar esta: na fila, ao mesmo tempo ou esta primeiro.'
    case 'claude-nao-logado': return 'O Claude não está conectado neste computador. Conecte o Claude (o Atlas te guia) e toque em Começar a obra de novo.'
    case 'claude-nao-instalado': return 'O Claude não está instalado neste computador. Peça ajuda no botão Chamar o Claude: ele te guia para instalar.'
    case 'plan-nao-gravado': case 'plan-invalido': return 'Não consegui gravar o plano da obra na pasta. Confira se a pasta da obra existe e tente de novo.'
    case 'claude-falhou': return 'O Claude não respondeu agora (pode ser o limite do seu plano por algumas horas). Tente de novo daqui a pouco.'
    case 'plano-invalido': return 'Não consegui ler o plano que o Claude montou. Toque em Começar a obra de novo: ele monta outro.'
    case 'obra-embargada': case 'uso-recusado': case 'politica-bloqueado': return mensagemPolitica((e as Error).message) ?? ''
    case 'kit-indisponivel': return 'Não consegui buscar no servidor do Atlas as instruções da obra. Confira a internet e toque em Começar a obra de novo.'
    case 'sem-etapas': return 'O plano da obra ainda não ficou pronto. Espere ele aparecer à esquerda e toque em Começar a obra.'
    default: {
      // Luiz, 23/11/2026: "erro na hora de começar uma obra" sem pista nenhuma. Um código curto (sem caminho nem dado) diz o que foi.
      const m = e instanceof Error ? /^([A-Za-z][\w-]{1,30})/.exec(e.message)?.[1] : undefined
      return textoDaTrava(m ?? '', 'Não consegui começar a obra.')
    }
  }
}

/** Texto do prazo em horas de trabalho (nunca em tokens). Luiz, 08/12/2026: a mesma conta do previsto da curva S. */
export const textoHoras = (horas: number) => `≈ ${horas} h de trabalho`

/** Texto do consumo da cota, em palavras simples. */
export function textoCota(pausas: number): string {
  if (pausas <= 0) return 'A obra deve caber na cota do seu plano, sem parar.'
  return `A obra deve usar a cota do seu plano até o fim ${pausas === 1 ? 'uma vez' : `umas ${pausas} vezes`}. Quando isso acontece, ela pausa sozinha e volta quando a cota renova. Nada se perde.`
}

/** F08: aprovar e começar a obra. Mostra etapas, prazo no plano do cliente e consumo da cota. */
export function Aprovar({ obra, construcao, claude, modos, onComecou, tampa, nuvem, onLigarNuvem, onTestarIdeia, onDesenhar }: Props) {
  const [plano, setPlano] = useState<Plano | undefined>()
  const [plan, setPlan] = useState<Planejamento | null>(null)
  const [erro, setErro] = useState('')
  const [erroComecar, setErroComecar] = useState<{ codigo: string; texto: string } | null>(null)
  const [modo, setModo] = useState<ModoObra>(MODO_RECOMENDADO)
  const [guardado, setGuardado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [comecou, setComecou] = useState<{ modo: ModoObra; plan: string } | null>(null)
  const [avisoTampa, setAvisoTampa] = useState<null | 'aberto' | 'ajustando' | 'ajustado' | 'nao-deu'>(null)
  // M51: outra obra trabalhando -> o cliente escolhe fila, ao mesmo tempo ou esta primeiro (Q1Escolher).
  const [escolhendo, setEscolhendo] = useState<EstadoFila | null>(null)
  // O que o sistema vai ter (quadros Cap*, 29/11/2026): o que o Atlas viu nas telas, ajustado pelo dono antes de começar.
  const [tem, setTem] = useState<CapacidadeId[] | null>(null)
  // "Quero mudar algo" (05/12/2026): o dono fala, o plano é refeito e o Atlas diz o que mudou. O plano de antes fica até o novo chegar.
  const [mudar, setMudar] = useState<'fechado' | 'aberto' | 'mudando'>('fechado')
  const [pedido, setPedido] = useState('')
  const [mudanca, setMudanca] = useState<{ linhas: MudancaDoPlano[]; telaNova: string; pedido: string; antes: Etapa[] } | null>(null)
  const [erroMudar, setErroMudar] = useState('')
  const voz = useVoz((falado) => setPedido((p) => [p, falado].filter(Boolean).join(' ')))
  // O que mudou aparece perto do botão de começar, longe do plano: a tela desce até ele uma vez, quando o plano novo chega.
  const refMudancas = useRef<HTMLElement | null>(null)
  useEffect(() => { const el = refMudancas.current; if (mudanca && el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, [mudanca])

  useEffect(() => {
    let vivo = true
    construcao.planejar(obra.pasta, obra.nome).then((p) => { if (vivo) { setPlan(p); setTem(p.capacidades ? escolhaCompleta(p.capacidades) : null) } }, (x) => { if (vivo) setErro(recadoDoErroAprovar(x)) })
    claude.estado().then((s) => { if (vivo) setPlano(s.plano) }, () => undefined)
    // Se o cliente já tinha escolhido antes (voltou a esta tela), respeita a escolha dele.
    modos.ler(obra.pasta).then((m) => { if (vivo && m) { setModo(m); setGuardado(true) } }, () => undefined)
    return () => { vivo = false }
  }, [construcao, claude, modos, obra.pasta, obra.nome])

  const mudarOPlano = async () => {
    const texto = pedido.trim()
    if (!plan || !construcao.replanejar || texto.length < 3 || mudar === 'mudando') return
    setMudar('mudando')
    setErroMudar('')
    try {
      const antes = etapas
      const novo = await construcao.replanejar(obra.pasta, obra.nome, antes, texto)
      setPlan({ etapas: novo.etapas, previsao: novo.previsao, ...(novo.capacidades ? { capacidades: novo.capacidades } : {}) })
      // Avisos e pagamento têm etapa própria: se o pedido tirou a etapa, a capacidade sai junto (senão ela voltaria sozinha).
      const base = novo.capacidades ?? tem
      if (base) setTem(escolhaCompleta(base.filter((id) => (id !== 'notificacoes' && id !== 'pagamento-cliente') || novo.etapas.some((e) => e.cap === id))))
      setMudanca({ linhas: novo.mudou, telaNova: novo.telaNova, pedido: texto, antes })
      setPedido('')
      setMudar('fechado')
    } catch {
      setErroMudar('Não consegui mudar o plano agora. O plano de antes continua valendo. Tente de novo, ou fale de outro jeito.')
      setMudar('aberto')
    }
  }
  /** A etapa é nova ou mudou em relação ao plano de antes do pedido? */
  const etapaMudou = (e: Etapa) => !!mudanca && !mudanca.antes.some((a) => a.nome === e.nome && a.desc === e.desc && JSON.stringify(a.tarefas ?? []) === JSON.stringify(e.tarefas ?? []))

  const escolher = async (novo: ModoObra) => {
    const anterior = modo
    setModo(novo)
    setErro('')
    try { await modos.gravar(obra.pasta, novo); setGuardado(true) } catch (x) { setModo(anterior); setErro(recadoDoErroAprovar(x)) }
  }

  // Antes de começar: "o notebook é o canteiro" (TP1Tampa). Aparece até a tampa estar ajustada ou a pessoa dizer que cuida disso.
  const [naNuvem, setNaNuvem] = useState(false)
  const pedirComecar = async () => {
    if (!plan || ocupado || comecou) return
    let euCuido = false
    try { euCuido = localStorage.getItem(CHAVE_EU_CUIDO) === '1' } catch { /* sem armazenamento */ }
    const ajustada = tampa ? await tampa.ajustada().catch(() => false) : true
    if (!tampa || ajustada || euCuido) { void comecar(); return }
    if (nuvem) { try { setNaNuvem((await nuvem.config()).ligada) } catch { setNaNuvem(false) } }
    setAvisoTampa('aberto')
  }
  const ajustarTampa = async () => {
    if (!tampa) return
    setAvisoTampa('ajustando')
    const r = await tampa.ajustar().catch(() => ({ ok: false as const, motivo: 'nao-deu' }))
    setAvisoTampa(r.ok ? 'ajustado' : 'nao-deu')
  }

  const comecar = async (como?: ComoComecar) => {
    if (!plan || ocupado || comecou) return
    setOcupado(true)
    setErroComecar(null)
    try {
      const r = tem ? await construcao.iniciar(obra.pasta, obra.nome, modo, etapas, como, tem) : await construcao.iniciar(obra.pasta, obra.nome, modo, plan.etapas, como)
      setEscolhendo(null)
      setComecou(r)
      onComecou?.() // deu certo: direto para o painel da obra, onde o prédio começa a subir (ou espera a vez, na fila)
    } catch (x) {
      const codigo = x instanceof Error ? x.message : ''
      // M51: outra obra trabalhando — o cliente escolhe como começar, vendo antes o que muda.
      if (codigo === 'outra-obra-trabalhando' && construcao.fila) {
        const f = await construcao.fila().catch(() => null)
        if (f && f.trabalhando.length > 0) { setEscolhendo(f); return }
      }
      setEscolhendo(null)
      // O recado fica logo acima do botão (não no topo da página, fora da vista de quem rolou até aqui).
      setErroComecar({ codigo, texto: recadoDoErroAprovar(x) })
    } finally { setOcupado(false) }
  }

  const comCaps = plan && tem ? etapasComCapacidades(plan.etapas, tem) : null
  const etapas: Etapa[] = comCaps?.etapas ?? plan?.etapas ?? []
  const meu = plano ?? 'pro'
  const previsao = plan?.previsao[meu]
  const outro: Plano = meu === 'pro' ? 'max' : 'pro'
  const previsaoOutro = plan?.previsao[outro]

  return (
    <div className="at-apr">
      {/* Luiz (17/12/2026 15h14): os dois botões no alto, ao lado do título; o que eles abrem aparece logo abaixo. */}
      <header className="at-apr__cab at-apr__cab--fixo">
        <div className="at-apr__titulo">
          <span className="at-apr__rotulo">PROTÓTIPO APROVADO · VERSÃO 3</span>
          <h1>Pronto para a obra. Confira antes de começar.</h1>
        </div>
        {plan && (
          <div className="at-apr__fim" role="group" aria-label="Começar a obra">
            {construcao.replanejar && !comecou && mudar === 'fechado' && <Botao variante="secundario" className="at-apr__quero" onClick={() => { setMudar('aberto'); setErroMudar('') }}>Quero mudar algo</Botao>}
            <Botao className="at-apr__comecar" disabled={ocupado || !!comecou || mudar === 'mudando'} onClick={() => void pedirComecar()}>{ocupado ? 'Começando a obra…' : 'Começar a obra'}</Botao>
            {erroComecar && (
              <div className="at-apr__erro at-apr__erro--perto" role="alert">
                <span>{erroComecar.texto}</span>
                {onComecou && erroComecar.codigo === 'ja-iniciada' && <button type="button" className="at-apr__link" onClick={onComecou}>Ver a obra</button>}
              </div>
            )}
          </div>
        )}
      </header>
      {erro && <p className="at-apr__erro" role="alert">{erro}</p>}
      {plan && (
        <div className="at-apr__topo">
        {comecou && (
          <p className="at-apr__ok" role="status">
            <b>A obra começou.</b> {comecou.modo === 'automatico' ? 'O Atlas vai tocar tudo sozinho e só te chama nas paradas de verdade.' : 'O Atlas vai parar no fim de cada etapa para você aprovar.'} O plano da obra foi guardado em {comecou.plan}.
            {onComecou && <> <button type="button" className="at-apr__link" onClick={onComecou}>Ver minhas obras</button></>}
          </p>
        )}
        {mudanca && mudar === 'fechado' && (
          <section className="at-apr__card at-apr__mudancas" aria-label="Depois do seu pedido" ref={refMudancas}>
            <span className="at-apr__rotulo at-apr__rotulo--lime">O QUE MUDOU NO PLANO</span>
            {mudanca.linhas.length > 0
              ? <ul className="at-apr__linhas" aria-label="O que mudou no plano">{mudanca.linhas.map((m) => <li key={m.tipo + m.texto} data-tipo={m.tipo}>{m.tipo === 'entrou' ? '+ ' : m.tipo === 'saiu' ? '− ' : ''}{m.texto}</li>)}</ul>
              : <span className="at-apr__texto" role="status">Não mudei nada no plano: não entendi o que você pediu. Toque em "Quero mudar algo" e fale de outro jeito.</span>}
            {mudanca.telaNova && (
              <div className="at-apr__telanova">
                <span>{mudanca.telaNova}</span>
                {onDesenhar && <button type="button" className="at-apr__link" aria-label="Desenhar no protótipo" onClick={() => onDesenhar(mudanca.pedido)}>Desenhar no protótipo →</button>}
              </div>
            )}
          </section>
        )}
        {mudar === 'aberto' && (
          <div className="at-apr__card at-apr__pedir" role="group" aria-label="Pedir uma mudança no plano">
            <label className="at-apr__rotulo at-apr__rotulo--lime" htmlFor="apr-pedido">O que você quer mudar?</label>
            <div className="at-apr__fala">
              <textarea id="apr-pedido" rows={3} value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="Ex.: tira o relatório e acrescenta controle de fiado." />
              {voz.suportado && <Microfone gravando={voz.gravando} onAlternar={voz.alternar} />}
            </div>
            <span className="at-apr__texto">Pode tirar, acrescentar ou mudar. Fale do seu jeito, ou escreva. O que você falou aparece aqui e dá para corrigir antes de mandar.</span>
            {erroMudar && <span className="at-apr__erro at-apr__erro--perto" role="alert">{erroMudar}</span>}
            <div className="at-apr__pedir-botoes">
              <Botao disabled={pedido.trim().length < 3} onClick={() => void mudarOPlano()}>Mudar o plano</Botao>
              <Botao variante="secundario" onClick={() => { setMudar('fechado'); setErroMudar('') }}>Deixar como está</Botao>
            </div>
          </div>
        )}
        {mudar === 'mudando' && <Trabalhando titulo="O Atlas está mudando o plano" segundos={90} etapas={['Entendendo o que você pediu', 'Mudando as etapas do plano', 'Vendo se precisa de alguma tela nova', 'Conferindo e mostrando o que mudou']} />}
        </div>
      )}
      {!plan && !erro && <Trabalhando titulo="O Atlas está montando o plano da obra" segundos={120} etapas={['Lendo as telas aprovadas do protótipo', 'Dividindo a obra em etapas', 'Escrevendo o que cada etapa entrega', 'Calculando o prazo no seu plano do Claude', 'Conferindo o plano antes de mostrar']} />}
      {plan && (
        <div className="at-apr__grade">
          <section className="at-apr__card" aria-label="O que vai ser construído">
            <span className="at-apr__rotulo">O QUE VAI SER CONSTRUÍDO · {etapas.length} ETAPAS</span>
            {etapas.map((e) => (
              <div key={e.n} className="at-apr__etapa"><span>{e.n}</span><div><b>{e.nome}{etapaMudou(e) && <em className="at-apr__marca">MUDOU</em>}</b><small>{e.desc}</small>
                {e.tarefas && e.tarefas.length > 0 && <ul className="at-apr__entregas" aria-label={`O que a etapa ${e.nome} entrega`}>{e.tarefas.map((t) => <li key={t}>{t}</li>)}</ul>}
              </div></div>
            ))}
            {comCaps && comCaps.entraram.length > 0 && <span className="at-apr__mudou">+ {comCaps.entraram.join(' e ')} {comCaps.entraram.length === 1 ? 'entrou' : 'entraram'} na obra.</span>}
            {comCaps && comCaps.sairam.length > 0 && <span className="at-apr__mudou">− {comCaps.sairam.join(' e ')} {comCaps.sairam.length === 1 ? 'saiu' : 'saíram'} da obra.</span>}
          </section>
          <div className="at-apr__lado">
            {tem && plan.capacidades && <CapacidadesObra detectadas={plan.capacidades} tem={tem} onMudar={setTem} />}
            {onTestarIdeia && (
              <section className="at-apr__card at-apr__testar" aria-label="Testar a ideia antes de construir">
                <span className="at-apr__rotulo">O ATLAS SUGERE · ANTES DE CONSTRUIR</span>
                <b>Quer ver como 500 clientes reagem ao {obra.nome}?</b>
                <span className="at-apr__texto">O Atlas cria 500 pessoas diferentes, do jeito do seu público, mostra as telas para cada uma e conta o que acharam: o que agradou, o que incomodou e quanto pagariam. Leva uns 25 minutos e usa a sua cota do Claude. Se preferir, é só construir direto.</span>
                <div className="at-apr__testar-acoes"><Botao variante="secundario" onClick={onTestarIdeia}>Testar a ideia →</Botao></div>
                <span className="at-apr__nota">São agentes de IA, não pessoas reais: serve como termômetro, não como pesquisa de mercado. O Atlas não recomenda nem garante nada. Dá para testar a qualquer momento na aba “Testar a ideia”.</span>
              </section>
            )}
            {previsao && (
              <section className="at-apr__card at-apr__previsao" aria-label="Previsão no seu plano">
                <span className="at-apr__rotulo">PREVISÃO NO SEU PLANO ({NOME_PLANO[meu].toUpperCase()})</span>
                <div className="at-apr__dias"><b>{textoHoras(previsao.horas)}</b><span>com pausas da cota</span></div>
                <span className="at-apr__texto">{previsaoOutro ? `No ${NOME_PLANO[outro]} seria cerca de ${previsaoOutro.horas} h. ` : ''}Você pode deixar rodando à noite: a obra pausa e volta sozinha.</span>
                <span className="at-apr__texto">{textoCota(previsao.pausas)}</span>
              </section>
            )}
            <section className="at-apr__card at-apr__modos" aria-label="Como você quer a obra">
              <span className="at-apr__rotulo">COMO VOCÊ QUER A OBRA</span>
              <div role="radiogroup" aria-label="Modo da obra" className="at-apr__opcoes">
                {MODOS_OBRA.map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={modo === m} className={`at-apr__modo ${modo === m ? 'at-apr__modo--on' : ''} ${m === MODO_RECOMENDADO ? 'at-apr__modo--destaque' : ''}`} onClick={() => void escolher(m)}>
                    <span className="at-apr__modo-cab"><b>{TEXTO_MODO[m].titulo}</b>{m === MODO_RECOMENDADO && <span className="at-apr__selo">RECOMENDADO</span>}</span>
                    <span className="at-apr__texto">{TEXTO_MODO[m].explica}</span>
                  </button>
                ))}
              </div>
              {modo === 'automatico' && (
                <div className="at-apr__paradas">
                  <b>O Atlas só vai te chamar nas paradas de verdade:</b>
                  {PARADAS_REAIS.map((t) => <span key={t} className="at-apr__item"><Icone nome="check" tamanho={16} />{t}</span>)}
                  <span className="at-apr__texto">Fora isso, ele segue sozinho do começo ao fim.</span>
                </div>
              )}
              <span className="at-apr__texto" role="status">{guardado ? 'Escolha guardada na pasta da obra. ' : ''}Você pode trocar de modo depois, no painel da obra, sem perder nada.</span>
            </section>
            <section className="at-apr__combinado" aria-label="Combinado antes de começar">
              <b>Combinado antes de começar</b>
              <span className="at-apr__item"><Icone nome="check" tamanho={16} />Você pode pausar quando quiser.</span>
              <span className="at-apr__item"><Icone nome="check" tamanho={16} />Pode desligar o computador: a obra é salva a cada passo.</span>
              <span className="at-apr__item"><Icone nome="check" tamanho={16} />Mudou de ideia? Ajustes entram no pós-obra, sem perder nada.</span>
              <span className="at-apr__item"><Icone nome="check" tamanho={16} />Depois de começar ainda dá para ajustar: é só pedir, falando, e o Atlas muda sem perder o que já está pronto.</span>
            </section>
            <section className="at-apr__combinado" aria-label="Aviso das lojas de aplicativos">
              <b>Quer o app na App Store ou no Google Play?</b>
              <span>Avise já: a papelada das lojas leva alguns dias, e o Atlas adianta durante a obra. Duas coisas costumam pegar quem nunca publicou:</span>
              <span className="at-apr__item"><Icone nome="relogio" tamanho={16} /><span><b>Apple (empresa):</b> pede o número D-U-N-S, que é um cadastro gratuito da sua empresa e pode demorar alguns dias para sair.</span></span>
              <span className="at-apr__item"><Icone nome="pessoas" tamanho={16} /><span><b>Google Play (conta nova):</b> exige 12 pessoas testando o app por 14 dias seguidos antes de poder publicar. O Atlas te ajuda a juntar essa turma.</span></span>
              <span>Se você só quer instalar pelo celular, sem loja, não precisa de nada disso.</span>
            </section>
          </div>
        </div>
      )}
      {avisoTampa && (
        <div className="at-apr__tampa-fundo">
          <div role="dialog" aria-modal="true" aria-labelledby="apr-tampa-tit" className="at-apr__tampa">
            <span className="at-apr__rotulo">ANTES DE COMEÇAR</span>
            <h2 id="apr-tampa-tit">{naNuvem ? 'O seu notebook é o canteiro. Se ele desligar, a obra segue na nuvem.' : 'O seu notebook é o canteiro. Enquanto ele estiver ligado, a obra anda.'}</h2>
            <ol>
              <li><b>Deixe na tomada.</b> Na bateria, {palavras().sistema} desliga para economizar.</li>
              <li>
                <b>Fechar a tampa faz o notebook dormir</b>, e a obra para.{palavras().ajustaTampa
                  ? ' O Atlas pode ajustar o Windows para continuar trabalhando de tampa fechada (na tomada) e desfaz sozinho quando a obra terminar.'
                  : ' Deixe a tampa aberta enquanto a obra anda. Se fechar, ela volta sozinha quando você abrir.'}
                <div className="at-apr__tampa-acoes">
                  {!palavras().ajustaTampa
                    ? <Botao onClick={() => { try { localStorage.setItem(CHAVE_EU_CUIDO, '1') } catch { /* nada */ } setAvisoTampa(null); void comecar() }}>Entendi, vou deixar aberta</Botao>
                    : avisoTampa === 'ajustado'
                    ? <span className="at-apr__tampa-ok" role="status">Ajustado ✓</span>
                    : <Botao onClick={() => void ajustarTampa()} disabled={avisoTampa === 'ajustando'}>{avisoTampa === 'ajustando' ? 'Ajustando…' : 'Ajustar para mim'}</Botao>}
                  {palavras().ajustaTampa && avisoTampa !== 'ajustado' && <Botao variante="secundario" onClick={() => { try { localStorage.setItem(CHAVE_EU_CUIDO, '1') } catch { /* nada */ } setAvisoTampa(null); void comecar() }}>Eu deixo a tampa aberta</Botao>}
                </div>
                {avisoTampa === 'nao-deu' && (tampa?.abrirConfiguracao
                  ? <span className="at-apr__tampa-erro" role="alert">Este Windows não deixou o Atlas mudar sozinho. Faça em 1 minuto: toque no botão abaixo; em “Ao fechar a tampa”, na coluna “Na tomada”, escolha “Nada a fazer” e toque em “Salvar alterações”. <Botao variante="secundario" onClick={() => { void tampa.abrirConfiguracao!().catch(() => undefined) }}>Abrir a configuração da tampa</Botao></span>
                  : <span className="at-apr__tampa-erro" role="alert">Não consegui ajustar o Windows daqui. Deixe a tampa aberta enquanto a obra anda.</span>)}
              </li>
              {naNuvem
                ? <li><b>Desligou? A obra segue na nuvem</b> do seu GitHub e volta para o notebook quando ele ligar de novo. Nada se perde.</li>
                : <li><b>Desligou? Sem problema.</b> Ao ligar de novo, o Atlas continua de onde parou. Nada se perde.</li>}
              {!naNuvem && nuvem && onLigarNuvem && (
                <li>
                  <b>Quer que a obra ande com o notebook desligado?</b> O Atlas pode continuar a obra na nuvem do seu GitHub quando o notebook desligar, e ela volta para ele sozinha.
                  <div className="at-apr__tampa-acoes">
                    <Botao variante="secundario" onClick={() => { setAvisoTampa(null); onLigarNuvem() }}>Trabalhar com o notebook desligado</Botao>
                  </div>
                </li>
              )}
            </ol>
            <div className="at-apr__tampa-acoes">
              <Botao onClick={() => { setAvisoTampa(null); void comecar() }}>Começar a obra →</Botao>
            </div>
          </div>
        </div>
      )}
      {escolhendo && plan && (
        <EscolherComeco nova={obra.nome} atual={escolhendo.trabalhando[0]} novaH={plan.previsao[plano ?? 'pro'] ? plan.previsao[plano ?? 'pro'].horas : null} plano={plano ?? 'pro'} ocupado={ocupado}
          onEscolher={(c) => void comecar(c)} onCancelar={() => setEscolhendo(null)} />
      )}
    </div>
  )
}
