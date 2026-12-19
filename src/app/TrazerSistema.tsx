import { useEffect, useState, type ReactNode } from 'react'
import { Botao, Icone, Microfone, useVoz } from '../ui'
import { haQuanto, type InventarioSistema, type PonteSistema, type RepoGithub } from './ponte-sistema'
import './contas.css'
import './trazer-sistema.css'
import './trazer.css'

interface Props {
  sistema: PonteSistema
  /** Atlas\Obras, para mostrar. */
  raiz: string
  /** A trilha das contas (Contas) só com as contas que o sistema usa; `seguir` vai para o "pronto". */
  contas: (apenas: string[], seguir: () => void) => ReactNode
  onMelhorar: (obra: { pasta: string; nome: string }, texto: string) => void
  onVerCanteiro: () => void
  /** Volta para "O que você já tem?". */
  onVoltar?: () => void
}

type Fase = 'origem' | 'repos' | 'olhando' | 'contas' | 'pronto'

const recado = (e: unknown) => {
  switch (e instanceof Error ? e.message : '') {
    case 'nao-clonou': return 'Não consegui copiar o repositório do GitHub. Confira a internet e se o GitHub está ligado no Atlas (Contas), e tente de novo.'
    case 'grande-demais': return 'Essa pasta é grande demais para trazer assim (mais de 20 mil arquivos ou 1 GB sem as peças baixadas). Escolha a pasta do sistema, não uma pasta maior.'
    case 'pasta-das-obras': return 'Essa pasta já é a pasta das obras do Atlas. Escolha a pasta onde o sistema está.'
    case 'nao-e-pasta': return 'Isso não é uma pasta. Escolha a pasta onde o sistema está guardado.'
    default: return 'Não consegui trazer o sistema agora. Nada foi mudado no original. Tente de novo.'
  }
}

/**
 * "Já tenho um sistema" (Luiz, 29/11/2026, protótipo aprovado). Traz um sistema feito fora do Atlas sem mudar nada nele:
 * de onde vem (pasta ou GitHub) → o Atlas olha (só lê) → só as contas que o sistema usa → pronto para pedir a primeira melhoria.
 */
export function TrazerSistema({ sistema, raiz, contas, onMelhorar, onVerCanteiro, onVoltar }: Props) {
  const [fase, setFase] = useState<Fase>('origem')
  const [repos, setRepos] = useState<RepoGithub[] | null>(null)
  const [semRepos, setSemRepos] = useState(false)
  const [busca, setBusca] = useState('')
  const [escolhido, setEscolhido] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [obra, setObra] = useState<{ pasta: string; nome: string } | null>(null)
  const [inv, setInv] = useState<InventarioSistema | null>(null)
  const [melhoria, setMelhoria] = useState('')
  const voz = useVoz((t) => setMelhoria((v) => [v, t].filter(Boolean).join(' ')))

  useEffect(() => {
    let vivo = true
    sistema.repos().then((r) => { if (vivo) setRepos(r) }, () => { if (vivo) { setRepos([]); setSemRepos(true) } })
    return () => { vivo = false }
  }, [sistema])

  const trazer = async (origem: Parameters<PonteSistema['trazer']>[0]) => {
    setErro(''); setOcupado(true)
    try {
      const o = await sistema.trazer(origem)
      setObra(o); setFase('olhando')
      setInv(await sistema.analisar(o.pasta))
    } catch (e) { setErro(recado(e)) } finally { setOcupado(false) }
  }
  const daPasta = async () => {
    setErro('')
    try { const p = await sistema.escolherPasta(); if (p) await trazer({ tipo: 'pasta', token: p.token }) } catch (e) { setErro(recado(e)) }
  }
  const adotar = async () => {
    if (!obra) return
    setErro(''); setOcupado(true)
    try { setInv(await sistema.adotar(obra.pasta, obra.nome)); setFase('pronto') } catch (e) { setErro(recado(e)) } finally { setOcupado(false) }
  }

  const filtrados = (repos ?? []).filter((r) => r.nome.toLowerCase().includes(busca.trim().toLowerCase()))
  const rot = (n: number) => <span className="at-trazer__rotulo">{`JÁ TENHO UM SISTEMA · ${n} DE 4`}</span>
  const voltar = (para: Fase | null) => <button type="button" className="at-trazer__voltar" onClick={() => { setErro(''); if (para) setFase(para); else onVoltar?.() }}>← Voltar</button>
  const falha = erro && <p className="at-nova__erro" role="alert">{erro}</p>

  // Luiz, 19/12/2026 13h26 (M155 item 5; desenho em docs/prototipos/obra-nova-sistema-planilha): um passo por tela, no molde
  // da obra nova. O que cada passo faz não mudou; mudou a arrumação.
  if (fase === 'origem') return (
    <div className="at-trazer at-trazer--centro">
      {onVoltar && voltar(null)}
      {rot(1)}
      <h1>De onde vem o seu sistema?</h1>
      <p className="at-trazer__sub">O Atlas faz uma cópia em {raiz} e trabalha nela: o original fica como está.</p>
      <div className="at-ts__portas">
        <button type="button" className="at-ts__porta at-ts__porta--pri" disabled={ocupado} onClick={() => { setErro(''); setFase('repos') }}>
          <span className="at-ts__ic at-ts__ic--lime" aria-hidden="true"><Icone nome="lista" tamanho={24} /></span>
          <b>Do meu GitHub</b><span>Só os seus repositórios. O código continua no seu GitHub.</span>
        </button>
        <button type="button" className="at-ts__porta" disabled={ocupado} onClick={() => void daPasta()}>
          <span className="at-ts__ic" aria-hidden="true"><Icone nome="pasta" tamanho={24} /></span>
          <b>Uma pasta deste computador</b><span>Feito no Claude Code, por um programador ou em outra ferramenta. Pode estar na Área de Trabalho: o Atlas copia.</span>
        </button>
      </div>
      {ocupado && <p className="at-trazer__aviso" role="status">Copiando…</p>}
      {falha}
    </div>
  )

  if (fase === 'repos') return (
    <div className="at-trazer at-trazer--centro">
      {voltar('origem')}
      {rot(2)}
      <h1>Qual deles?</h1>
      {semRepos ? <p className="at-ts__aviso">Não consegui ver os seus repositórios. Ligue o GitHub nas Contas do Atlas, ou volte e traga pela pasta do computador.</p> : <>
        <label className="at-ts__busca at-ts__largo"><Icone nome="lupa" tamanho={18} /><input type="text" aria-label="Buscar pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
        <div className="at-ts__repos at-ts__largo" role="radiogroup" aria-label="Seus repositórios">
          {repos === null && <span className="at-ts__sub">Procurando os seus repositórios…</span>}
          {filtrados.map((r) => (
            <button key={r.repo} type="button" role="radio" aria-checked={escolhido === r.repo} className={`at-ts__repo${escolhido === r.repo ? ' at-ts__repo--on' : ''}`} onClick={() => setEscolhido(r.repo)}>
              <span className="at-ts__col"><b>{r.nome}</b><small>{r.privado ? 'Privado' : 'Público'}{r.atualizado ? ` · mudou ${haQuanto(r.atualizado)}` : ''}</small></span>
              {escolhido === r.repo && <span className="at-ts__marca" aria-hidden="true"><Icone nome="check" tamanho={14} /></span>}
            </button>
          ))}
          {repos !== null && repos.length > 0 && filtrados.length === 0 && <span className="at-ts__sub">Nenhum repositório com esse nome.</span>}
        </div>
        <Botao disabled={!escolhido || ocupado} onClick={() => void trazer({ tipo: 'github', repo: escolhido })}>{ocupado ? 'Copiando…' : 'Trazer este →'}</Botao>
        <p className="at-trazer__sub">O Atlas só lê. Nada muda no seu repositório agora.</p>
      </>}
      {falha}
    </div>
  )

  if (fase === 'olhando') return (
    <div className="at-trazer at-trazer--centro">
      {rot(3)}
      <h1>O Atlas está olhando o seu sistema</h1>
      <p className="at-trazer__sub">Ele só lê e anota. Nada do que já funciona é mudado.</p>
      <ul className="at-ts__feitos at-ts__largo" aria-label="O que o Atlas encontrou">
        <li className="at-ts__ok"><Icone nome="check" tamanho={14} /> Copiei para a pasta das obras ({obra?.pasta})</li>
        <li className={inv ? 'at-ts__ok' : 'at-ts__agora'}>{inv ? <Icone nome="check" tamanho={14} /> : <i aria-hidden="true" />} {inv ? `Li ${inv.arquivos} arquivos` : 'Lendo os arquivos…'}</li>
        {inv && <li className="at-ts__ok"><Icone nome="check" tamanho={14} /> {`Feito com ${inv.stack.join(' + ')}`}</li>}
        {inv && <li className="at-ts__ok"><Icone nome="check" tamanho={14} /> {`${inv.telas} telas e ${inv.testes} testes`}</li>}
        {inv && <li className="at-ts__ok"><Icone nome="check" tamanho={14} /> {`Banco: ${inv.banco ?? 'nenhum encontrado'} · No ar: ${inv.hospedagem ? `pela ${inv.hospedagem}` : 'ainda não'}`}</li>}
      </ul>
      {inv && inv.avisos.length > 0 && (
        <section className="at-ts__avisa at-ts__largo" aria-label="O Atlas avisa">
          <span className="at-ts__rot at-ts__rot--laranja">O ATLAS AVISA</span>
          {inv.avisos.map((a) => <span key={a} className="at-ts__linha"><Icone nome="alerta" tamanho={18} /> {a}</span>)}
        </section>
      )}
      {inv && <Botao onClick={() => setFase('contas')}>Seguir para as contas →</Botao>}
      {falha}
    </div>
  )

  if (fase === 'contas') return (
    <div className="at-trazer at-ts__passo">
      <header className="at-trazer--topo">
        {voltar('olhando')}
        {rot(4)}
        <h1>Só as contas que o seu sistema usa</h1>
        <p className="at-trazer__sub">Uma de cada vez. As que ele não usa ficam de fora.</p>
      </header>
      {contas(inv?.contas ?? ['github', 'supabase', 'hosp'], () => void adotar())}
      {falha}
    </div>
  )

  return obra && inv ? (
    <div className="at-trazer at-trazer--centro">
      <span className="at-trazer__rotulo">PRONTO</span>
      <h1>{`${obra.nome} agora é uma obra do Atlas`}</h1>
      <p className="at-trazer__sub">Do jeito que estava: nada foi mudado. O que você quer melhorar? Fale ou escreva. Cada pedido vira uma versão de teste: o sistema no ar só muda quando você aprovar.</p>
      <ul className="at-ts__feitos at-ts__largo" aria-label="O que já veio pronto">
        {(inv.nomesTelas.length ? inv.nomesTelas : ['O sistema como estava']).slice(0, 6).map((t) => <li key={t} className="at-ts__ok"><Icone nome="check" tamanho={14} /> {t}</li>)}
      </ul>
      <div className="at-ts__fala at-ts__largo">
        <Microfone gravando={voz.gravando} onAlternar={voz.alternar} />
        <label className="at-ts__col at-ts__cresce"><span className="at-ts__rotulo">O que você quer melhorar</span><textarea aria-label="O que você quer melhorar" value={melhoria} onChange={(e) => setMelhoria(e.target.value)} /></label>
      </div>
      <Botao disabled={!melhoria.trim()} onClick={() => onMelhorar(obra, melhoria.trim())}>Pedir a melhoria →</Botao>
      <button type="button" className="at-trazer__sublink" onClick={onVerCanteiro}>Só abrir a obra</button>
      {inv.guardados && inv.guardados.length > 0 && <p className="at-trazer__sub">As instruções do Claude Code que vieram no sistema ({inv.guardados.join(', ')}) foram guardadas à parte: aqui o Atlas usa as dele.</p>}
      {falha}
    </div>
  ) : null
}
