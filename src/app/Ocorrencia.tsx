import { textoDaObra } from './ponte-cota'
import { linkDoSite, linksDoPasso } from './links-do-passo'
import { useEffect, useRef, useState } from 'react'
import { textoDaTrava } from './explicar-trava'
import { Botao, Icone, Trabalhando } from '../ui'
import { GuiaSite } from './GuiaSite'
import { guiaChaveGateway } from './guias-site'
import type { PonteNavegador } from './ponte-navegador'
import type { AvisoEnviado, Ocorrencia as DadosOcorrencia, PonteOcorrencias } from './ponte-ocorrencia'
import './ocorrencia.css'

interface Props {
  pasta: string
  ocorrencias: PonteOcorrencias
  /** O cliente fez: a obra continua. */
  onResolvida: () => void
  /** "Fazer depois": volta ao painel; a obra segue com o que não depende disso. */
  onAdiada: () => void
  /** Abre a Ajuda do Atlas (nunca atendimento humano). */
  /** Luiz (24/12/2026): a Ajuda já abre sabendo a tela e o passo em que a pessoa travou. */
  onPedirAjuda?: (c?: { origem: 'tela'; tela: string; onde: string; pedido?: string; naoAparece?: string }) => void
  /** Luiz (25/12/2026): a Ajuda já abre ao lado, explicando o passo atual (uma vez por ocorrência). */
  ajudaAberta?: boolean
  /** Luiz (25/12/2026 07h20): mudanças da lista prontas para o dono ver (podem resolver esta parada); esta tela cobre a obra, então mostra aqui. */
  prontas?: ReadonlyArray<{ id: string; titulo: string }>
  onVerMudancas?: () => void
  /** Luiz (25/12/2026 10h52): o sistema da obra no ar; passo que manda entrar nele ganha "Abrir o <nome>" (abre o Usar o sistema). */
  sistema?: { nome: string; abrir: () => void }
  /** Entrega um arquivo à obra (arquivos-do-cliente) e devolve o nome; null se a pessoa desistiu. O kit manda o cliente usar este botão. */
  enviarArquivo?: () => Promise<string | null>
  /** O navegador dentro do Atlas: na parada da chave de pagamento, o site abre ao lado (10/12/2026). */
  navegador?: PonteNavegador
}

const recado = (e: unknown) =>
  e instanceof Error && e.message === 'indisponivel'
    ? 'Quem acompanha as paradas da obra ainda não está ligado neste computador. Quando estiver, o passo a passo aparece aqui; você não precisa refazer nada.'
    : textoDaTrava(e, 'Não consegui fazer isso.')

/**
 * F11: ocorrência. É o ÚNICO tipo de parada que exige o cliente (nota u11). Passo a passo com prints e aviso no celular e no e-mail.
 * Vale nos DOIS modos da obra: mesmo no automático a obra para aqui e chama o cliente. Tudo o que vem da ocorrência é DADO:
 * entra como texto (o React escapa), sem link vindo de dado, sem imagem de endereço vindo de dado e sem executar nada.
 * Os links dos passos saem da lista fixa de links-do-passo.ts: o texto só diz QUAL site, nunca o endereço.
 */
/** O que deu errado na parada da chave, em português de gente. */
function recadoReceita(e: unknown, r: NonNullable<DadosOcorrencia['receita']>): string {
  const m = e instanceof Error ? e.message : ''
  const nome = r.gateway === 'asaas' ? `do Asaas${r.modo === 'teste' ? ' de teste' : ''}` : `da Stripe${r.modo === 'teste' ? ' de teste' : ''}`
  if (m === 'chave-invalida') return `Isso não é uma chave ${nome}. Confira se copiou a chave inteira (${r.gateway === 'asaas' ? 'começa com $aact_' : r.modo === 'teste' ? 'começa com sk_test_' : 'começa com sk_live_'}) e cole de novo.`
  if (m === 'segredo-obrigatorio') return 'A conta ligada em "Suas contas" não serve aqui. Cole a chave para o Atlas continuar.'
  if (m === 'sem-endereco') return 'O seu sistema ainda não tem endereço na internet, então o aviso de pagamento não tem para onde ir. Coloque o sistema no ar e tente de novo.'
  if (m === 'vercel-variaveis') return 'A Vercel não aceitou agora. Confira se a conta da Vercel está ligada em "Suas contas" e tente de novo.'
  if (m === 'gateway-aviso') return `O ${r.gateway === 'asaas' ? 'Asaas' : 'Stripe'} não aceitou ligar o aviso de pagamento agora. Tente de novo em instantes.`
  return 'Não deu certo desta vez. Tente de novo; se repetir, chame o Claude.'
}

/** O passo manda entrar/abrir/acessar o próprio sistema da obra ("Entre no FIO…", "Abra o seu sistema…"). */
function entraNoSistema(texto: string, nome: string): boolean {
  const n = nome.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (!n) return false
  return new RegExp(`\\b(entre|abra|acesse|entrar|abrir|acessar)\\b[^.]{0,20}\\b(no|o|na|a)\\s+(${n}|seu sistema|sistema)\\b`, 'i').test(texto)
}

export function Ocorrencia({ pasta, ocorrencias, onResolvida, onAdiada, onPedirAjuda, enviarArquivo, navegador, ajudaAberta = false, prontas = [], onVerMudancas, sistema }: Props) {
  const [fazendo, setFazendo] = useState(false)
  const [erroReceita, setErroReceita] = useState('')
  const [outraChave, setOutraChave] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  // Eduardo (04/12/2026): o passo mandava "enviar pelo botão Enviar arquivo" e a tela não tinha o botão.
  const [enviadosAgora, setEnviados] = useState<string[]>([])
  const [erroArquivo, setErroArquivo] = useState('')
  const [inteiro, setInteiro] = useState(false)
  const pegarArquivo = async () => {
    if (!enviarArquivo) return
    try {
      const nome = await enviarArquivo()
      if (nome) { setEnviados((l) => [...l, nome]); setErroArquivo('') }
    } catch (x) {
      const c = x instanceof Error ? x.message : ''
      setErroArquivo(c === 'tipo-nao-aceito' ? 'Esse tipo de arquivo eu não aceito. Mande um zip, planilha, PDF, Word ou texto.'
        : c === 'grande-demais' ? 'Esse arquivo passa de 200 MB. Mande só a parte que a obra precisa.'
          : 'Não consegui pegar esse arquivo. Tente de novo.')
    }
  }
  const [o, setO] = useState<DadosOcorrencia | null>(null)
  // O que já chegou por esta parada (mesmo de antes de fechar o Atlas) mais o que foi mandado agora, sem repetir.
  const enviados = [...new Set([...(o?.arquivosEnviados ?? []), ...enviadosAgora])]
  const [carregou, setCarregou] = useState(false)
  const [feito, setFeito] = useState(0)
  const [chave, setChave] = useState('')
  const [aviso, setAviso] = useState<AvisoEnviado | null>(null)
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [jaResolvida, setJaResolvida] = useState(false)
  const avisada = useRef<number | null>(null)

  useEffect(() => {
    let vivo = true
    ocorrencias.ler(pasta).then(
      (r) => { if (vivo) { setO(r); setCarregou(true) } },
      (x) => { if (vivo) { setErro(recado(x)); setCarregou(true) } },
    )
    return () => { vivo = false }
  }, [ocorrencias, pasta])

  // Luiz (24/12/2026 19h34): a Ajuda abre sabendo a tela e o passo em que a pessoa travou, e já responde sobre ele.
  // Luiz (25/12/2026 07h22): abrir a Ajuda não manda pedido (não parece que a pessoa pediu algo); ela só sabe a tela e o passo.
  const pedidoDaTela = (x: DadosOcorrencia, feitos: number) => {
    const n = x.passos.length
    const i = Math.min(feitos, Math.max(0, n - 1))
    const tela = textoDaObra(x.titulo, 70)
    return { origem: 'tela' as const, tela, onde: n ? `a tela "${tela}", passo ${i + 1} de ${n}` : `a tela "${tela}"` }
  }
  // Luiz (25/12/2026 07h14): com ajudaAberta, a conversa do Claude já abre ao lado explicando o passo, sem clicar (uma vez por ocorrência).
  const ajudaAbertaPara = useRef<number | null>(null)
  useEffect(() => {
    if (!ajudaAberta || !onPedirAjuda || !o || ajudaAbertaPara.current === o.id) return
    ajudaAbertaPara.current = o.id
    onPedirAjuda(pedidoDaTela(o, feito))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez por ocorrência, no passo em que ela abriu
  }, [o, ajudaAberta])

  // Avisa o celular e o e-mail uma vez por ocorrência.
  useEffect(() => {
    if (!o || avisada.current === o.id) return
    avisada.current = o.id
    let vivo = true
    ocorrencias.avisar(pasta, o.id).then((a) => { if (vivo) setAviso(a) }, () => { if (vivo) setAviso({ celular: false, email: false }) })
    return () => { vivo = false }
  }, [o, ocorrencias, pasta])

  // Depois de cada ação a tela RELÊ o livro: mostra a próxima parada, ou diz que está resolvido. Nunca fica numa ocorrência velha
  // (Eduardo, 03/12/2026: a obra já tinha fechado a parada e o botão respondeu "defeito do Atlas (ocorrencia-inexistente)").
  const agir = async (fn: () => Promise<void>, depois: () => void) => {
    setErro('')
    setOcupado(true)
    try {
      try { await fn() } catch (x) {
        if (!(x instanceof Error && x.message === 'ocorrencia-inexistente')) throw x
        const agora = await ocorrencias.ler(pasta).catch(() => null)
        if (agora && o && agora.id === o.id) throw x
        setO(agora); setFeito(0); setJaResolvida(!agora)
        onResolvida()
        return
      }
      const prox = await ocorrencias.ler(pasta).catch(() => null)
      if (prox && o && prox.id !== o.id) { setO(prox); setFeito(0) }
      depois()
    } catch (x) { setErro(recado(x)) } finally { setOcupado(false) }
  }

  if (!carregou) return <p role="status">O Atlas está preparando o passo a passo…</p>
  if (!o) {
    return (
      <div className="at-oc">
        {erro && <p className="at-oc__erro" role="alert">{erro}</p>}
        {!erro && <p role="status">{jaResolvida ? 'Isto já foi resolvido. Você não precisa fazer mais nada: a obra continua sozinha.' : 'Não há nada esperando por você agora.'}</p>}
        <div><Botao className="at-oc__btn" onClick={onAdiada}>Voltar ao painel</Botao></div>
      </div>
    )
  }

  // Parada de chave de pagamento (Luiz, 10/12/2026): o site ao lado, a pessoa cola a chave e o Atlas faz o resto, com a barra.
  if (o.receita) {
    const r = o.receita
    const nome = `${r.gateway === 'asaas' ? 'Asaas' : 'Stripe'}${r.modo === 'teste' ? ' (teste)' : ''}`
    const fazer = async (valor?: string) => {
      setFazendo(true); setErroReceita('')
      try { await ocorrencias.resolver(pasta, o.id, valor); onResolvida() } catch (x) { setErroReceita(recadoReceita(x, r)); setTentativa((t) => t + 1) } finally { setFazendo(false) }
    }
    if (fazendo) {
      return (
        <div className="at-oc at-oc--receita">
          <Trabalhando titulo="O Atlas está fazendo o resto" segundos={60}
            etapas={['Pondo a chave no servidor do seu sistema', 'Criando a senha do aviso de pagamento', `Ligando o aviso de pagamento no ${r.gateway === 'asaas' ? 'Asaas' : 'Stripe'}`, 'Avisando a obra para continuar']} />
        </div>
      )
    }
    const cabecalho = (
      <div className="at-oc__receita-topo">
        <span className="at-oc__selo"><Icone nome="relogio" tamanho={14} /> A obra precisa de você · {o.minutos} minutos</span>
        <h1>{o.titulo}</h1>
        <p className="at-oc__texto">{o.motivo}</p>
        {erroReceita && (
          <div className="at-oc__erro" role="alert">
            <span>{erroReceita}</span>
            <button type="button" className="at-oc__link at-oc__link--forte" onClick={() => setErroReceita('')}>Tentar de novo</button>
          </div>
        )}
        <button type="button" className="at-oc__link" onClick={() => void agir(() => ocorrencias.adiar(pasta, o.id), onAdiada)}>{o.opcional ? 'Pular este passo (é opcional)' : 'Fazer depois (a obra segue sem isso)'}</button>
      </div>
    )
    if (r.jaLigada && !outraChave) {
      return (
        <div className="at-oc at-oc--receita">
          {cabecalho}
          {!erroReceita && (
            <div className="at-oc__receita-ja">
              <p className="at-oc__texto">Você já ligou a conta do {nome} em "Suas contas". O Atlas usa essa mesma conta: põe a chave no servidor do seu sistema e liga o aviso de pagamento.</p>
              <Botao className="at-oc__btn" onClick={() => void fazer()}>Usar a conta do {nome} que você já ligou</Botao>
              <button type="button" className="at-oc__link" onClick={() => setOutraChave(true)}>Usar outra chave</button>
            </div>
          )}
        </div>
      )
    }
    return (
      <div className="at-oc at-oc--receita">
        {cabecalho}
        {!erroReceita && (
          <GuiaSite key={tentativa} guia={guiaChaveGateway(r.gateway, r.modo, { aoLado: true })} navegador={navegador} onFim={() => {}}
            inicio={tentativa > 0 ? 99 : 0}
            onAjuda={onPedirAjuda ? () => onPedirAjuda() : undefined}
            campo={{ rotulo: o.campo?.rotulo ?? `Chave de API do ${nome}`, placeholder: r.gateway === 'asaas' ? '$aact_…' : r.modo === 'teste' ? 'sk_test_…' : 'sk_live_…', enviar: (v) => void fazer(v) }} />
        )}
      </div>
    )
  }

  const precisaChave = !!o.campo
  const ajudaDaTela = () => { if (onPedirAjuda) onPedirAjuda(pedidoDaTela(o, feito)) }
  const concluir = () => {
    if (precisaChave && !chave.trim()) { setErro('Cole a chave no campo ao lado antes de continuar.'); return }
    void agir(() => (enviados.length ? ocorrencias.resolver(pasta, o.id, precisaChave ? chave.trim() : undefined, enviados) : ocorrencias.resolver(pasta, o.id, precisaChave ? chave.trim() : undefined)), () => { setChave(''); onResolvida() })
  }

  const avisoTxt = !aviso || (aviso.celular && aviso.email)
    ? 'Também mandamos este passo a passo para o seu e-mail e celular.'
    : aviso.celular ? 'Também mandamos este passo a passo para o seu celular.'
      : aviso.email ? 'Também mandamos este passo a passo para o seu e-mail.'
        : 'O passo a passo fica guardado aqui. Pode sair e voltar quando quiser: nada se perde.'

  return (
    <div className="at-oc">
      <div className="at-oc__col">
        <span className="at-oc__selo"><Icone nome="relogio" tamanho={14} /> A obra precisa de você · {o.minutos} {o.minutos === 1 ? 'minuto' : 'minutos'}</span>
        <h1>{o.titulo}</h1>
        <p className="at-oc__texto">{o.motivo}</p>
        {o.semPasso && (
          <p className="at-oc__texto">Você não precisa entender a parte técnica. Toque em “Pedir para o Atlas me explicar”: ele olha o caso e te diz, em palavras simples, o que fazer. Se preferir, a obra pode seguir sem isso por enquanto e você resolve depois.</p>
        )}
        {o.passos.length > 0 && <p className="at-oc__texto at-oc__como">Faça um passo de cada vez. Toque no passo quando terminar, e ele fica marcado. No fim, toque no botão grande aqui embaixo.</p>}
        <ol className="at-oc__passos" aria-label="Passo a passo">
          {o.passos.map((p, i, todos) => {
            const contexto = todos.map((x) => `${x.titulo} ${x.desc ?? ''}`).join(' ')
            // Regra fixa (25/12/2026): o destino do kit garante o botão certo, mesmo que o texto não diga o nome.
            const sistemaAqui = !!sistema && (entraNoSistema(`${p.titulo} ${p.desc ?? ''}`, sistema.nome) || (o.destino === 'sistema' && i === 0 && !todos.some((x) => entraNoSistema(`${x.titulo} ${x.desc ?? ''}`, sistema.nome))))
            const links = linksDoPasso(`${p.titulo} ${p.desc ?? ''}`, contexto)
            const doDestino = o.destino?.startsWith('site:') && i === 0 ? linkDoSite(o.destino.slice(5)) : null
            if (doDestino && !todos.some((x) => linksDoPasso(`${x.titulo} ${x.desc ?? ''}`, contexto).some((l) => l.href === doDestino.href))) links.unshift(doDestino)
            const ok = i < feito
            const atual = i === feito
            return (
              <li key={i}>
                <button type="button" className={`at-oc__passo ${atual ? 'at-oc__passo--atual' : ''}`} aria-current={atual ? 'step' : undefined} onClick={() => setFeito(i + 1)}>
                  <span className={`at-oc__bola ${ok ? 'at-oc__bola--ok' : ''}`}>{ok ? <Icone nome="check" tamanho={14} /> : i + 1}</span>
                  <span className="at-oc__passo-txt">
                    <b>{p.titulo}</b>
                    {p.desc && <span>{p.desc}</span>}
                    {atual && p.print && (
                      <span className="at-oc__print" role="img" aria-label={`Print do passo: ${p.print}`}><Icone nome="imagem" tamanho={22} /><span>{p.print}</span></span>
                    )}
                  </span>
                </button>
                {sistema && sistemaAqui && <button type="button" className="at-oc__site" onClick={sistema.abrir}>Abrir o {textoDaObra(sistema.nome, 40)} <span aria-hidden="true">↗</span></button>}
                {links.map((l) => (
                  <a key={l.href} className="at-oc__site" href={l.href} target="_blank" rel="noopener noreferrer">{l.rotulo} ↗</a>
                ))}
                {/* MELHORIAS-AJUDA-ATLAS.md (25/12/2026): saída para quem não acha o que o passo pede (painel diferente, menu que não existe). */}
                {atual && onPedirAjuda && <button type="button" className="at-oc__link at-oc__nao-aparece" onClick={() => onPedirAjuda({ ...pedidoDaTela(o, i), naoAparece: textoDaObra(`${p.titulo}${p.desc ? ` ${p.desc}` : ''}`, 300) })}>Não aparece isso para mim</button>}
              </li>
            )
          })}
        </ol>
        {enviarArquivo && (
          <div className="at-oc__arquivo">
            <Botao variante="secundario" className="at-oc__btn" disabled={ocupado} onClick={() => void pegarArquivo()}>Enviar arquivo</Botao>
            <span>Se o passo pede um arquivo, é por aqui que você manda. Pode mandar mais de um.</span>
            {enviados.length > 0 && <p role="status" aria-label="Arquivos enviados" className="at-oc__enviados"><b>Arquivos enviados:</b> {enviados.join(', ')}. {o.semPasso && !precisaChave ? 'Agora toque em “Já enviei o arquivo: continuar”, aqui embaixo.' : 'O Atlas usa na obra quando você tocar em continuar.'}</p>}
            {erroArquivo && <p className="at-oc__erro" role="alert">{erroArquivo}</p>}
          </div>
        )}
        {erro && <p className="at-oc__erro" role="alert">{erro}</p>}
        <div className="at-oc__acoes">
          {o.semPasso && !precisaChave
            ? <>
                {/* Eduardo, 04/12/2026: mandou a planilha e não havia como continuar. Com arquivo enviado, este é o botão principal. */}
                {enviados.length > 0 && <Botao className="at-oc__btn" disabled={ocupado} onClick={concluir}>Já enviei o arquivo: continuar</Botao>}
                {onPedirAjuda && <Botao variante={enviados.length > 0 ? 'secundario' : undefined} className="at-oc__btn" disabled={ocupado} onClick={ajudaDaTela}>Pedir para o Atlas me explicar</Botao>}
                <button type="button" className="at-oc__link" disabled={ocupado} onClick={() => void agir(() => ocorrencias.adiar(pasta, o.id), onAdiada)}>Seguir a obra sem isso por enquanto</button>
              </>
            : <>
                <Botao className="at-oc__btn" disabled={ocupado} onClick={concluir}>{precisaChave ? 'Já colei a chave: continuar' : 'Já fiz: continuar'}</Botao>
                <button type="button" className="at-oc__link" disabled={ocupado} onClick={() => void agir(() => ocorrencias.adiar(pasta, o.id), onAdiada)}>{o.opcional ? 'Pular este passo (é opcional)' : 'Fazer depois (a obra segue sem isso)'}</button>
              </>}
        </div>
        {o.tecnico && (
          <details className="at-oc__tecnico">
            <summary>Ver o detalhe técnico (você não precisa ler: é o que o Atlas usa para te ajudar)</summary>
            <span>{o.tecnico}</span>
            {o.tecnicoInteiro && <button type="button" className="at-oc__link at-oc__inteiro" onClick={() => setInteiro(true)}>Ver o texto inteiro</button>}
          </details>
        )}
        {inteiro && o.tecnicoInteiro && (
          <div className="at-oc__janela-fundo" onClick={() => setInteiro(false)}>
            <div role="dialog" aria-modal="true" aria-label="Detalhe técnico inteiro" className="at-oc__janela" onClick={(e) => e.stopPropagation()}>
              <b>Detalhe técnico</b>
              <span className="at-oc__janela-nota">Você não precisa entender isto: é o que o Atlas usa para te ajudar.</span>
              <p>{o.tecnicoInteiro}</p>
              <Botao variante="secundario" onClick={() => setInteiro(false)}>Fechar</Botao>
            </div>
          </div>
        )}
      </div>
      <aside className="at-oc__lado">
        {o.campo && (
          <div className="at-oc__cartao">
            <span className="at-oc__rotulo">ONDE COLAR A CHAVE</span>
            <label htmlFor="oc-chave">{o.campo.rotulo}</label>
            <input id="oc-chave" type="password" autoComplete="off" spellCheck={false} placeholder="Cole aqui" value={chave} onChange={(e) => setChave(e.target.value)} />
            <span className="at-oc__nota">{o.campo.dica}</span>
          </div>
        )}
        {prontas.length > 0 && onVerMudancas && (
          <section className="at-oc__cartao at-oc__cartao--2" aria-label="Mudança pronta para você ver">
            <b>{prontas.length === 1 ? 'Uma mudança sua está pronta para você ver' : `${prontas.length} mudanças suas estão prontas para você ver`}</b>
            <span className="at-oc__texto">{prontas.slice(0, 3).map((x) => textoDaObra(x.titulo, 80)).join(' · ')}. Ela pode resolver esta parada.</span>
            <Botao variante="secundario" className="at-oc__btn" onClick={onVerMudancas}>Ver a mudança</Botao>
          </section>
        )}
        {/* Luiz (25/12/2026 15h07): com a conversa do Claude já aberta ao lado, este cartão sobra. */}
        {!ajudaAberta && <div className="at-oc__cartao at-oc__cartao--2">
          <b>Travou em algum passo?</b>
          <span className="at-oc__texto">Mande um print para a Ajuda do Atlas. Ela olha e diz o que fazer.</span>
          {onPedirAjuda && <button type="button" className="at-oc__link at-oc__link--forte" onClick={ajudaDaTela}>Abrir a Ajuda do Atlas</button>}
        </div>}
        <span className="at-oc__aviso" role="status">{avisoTxt}</span>
      </aside>
    </div>
  )
}
