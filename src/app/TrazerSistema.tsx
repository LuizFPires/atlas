import { useEffect, useState, type ReactNode } from 'react'
import { Botao, Icone, Microfone, useVoz } from '../ui'
import { haQuanto, type InventarioSistema, type PonteSistema, type RepoGithub } from './ponte-sistema'
import './contas.css'
import './trazer-sistema.css'

interface Props {
  sistema: PonteSistema
  /** Atlas\Obras, para mostrar. */
  raiz: string
  /** A trilha das contas (Contas) só com as contas que o sistema usa; `seguir` vai para o "pronto". */
  contas: (apenas: string[], seguir: () => void) => ReactNode
  onMelhorar: (obra: { pasta: string; nome: string }, texto: string) => void
  onVerCanteiro: () => void
}

type Fase = 'origem' | 'olhando' | 'contas' | 'pronto'
const ETAPAS: { id: Fase; nome: string }[] = [{ id: 'origem', nome: 'DE ONDE VEM' }, { id: 'olhando', nome: 'O ATLAS OLHA' }, { id: 'contas', nome: 'AS CONTAS' }, { id: 'pronto', nome: 'PRONTO PARA MELHORAR' }]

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
export function TrazerSistema({ sistema, raiz, contas, onMelhorar, onVerCanteiro }: Props) {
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

  const iFase = ETAPAS.findIndex((e) => e.id === fase)
  const filtrados = (repos ?? []).filter((r) => r.nome.toLowerCase().includes(busca.trim().toLowerCase()))
  const rotuloRepo = escolhido ? escolhido.split('/')[1] : ''

  return (
    <div className="at-ts">
      <ol className="at-ts__etapas" aria-label="Trazer um sistema">
        {ETAPAS.map((e, i) => <li key={e.id} className={i < iFase ? 'at-ts__etapa--feita' : i === iFase ? 'at-ts__etapa--agora' : ''} aria-current={i === iFase ? 'step' : undefined}><i aria-hidden="true" />{i + 1} · {e.nome}</li>)}
      </ol>

      {fase === 'origem' && <>
        <header className="at-ts__cab">
          <span className="at-ts__rot at-ts__rot--lime">NOVA OBRA · JÁ TENHO UM SISTEMA</span>
          <h1>De onde vem o seu sistema?</h1>
          <span>Pode ser um sistema feito no Claude Code, por um programador ou em outra ferramenta. O Atlas faz uma cópia em {raiz} e trabalha nela: o original fica como está.</span>
        </header>
        <section className="at-ts__origem">
          <div className="at-ts__card">
            <span className="at-ts__ic" aria-hidden="true"><Icone nome="pasta" tamanho={28} /></span>
            <b className="at-ts__tit">Uma pasta deste computador</b>
            <span className="at-ts__sub">A pasta onde o sistema está guardado. Se ela estiver na Área de Trabalho ou nos Documentos, sem problema: o Atlas copia para a pasta das obras.</span>
            <Botao variante="secundario" className="at-ts__fim" onClick={() => void daPasta()} disabled={ocupado}>Escolher a pasta</Botao>
          </div>
          <div className="at-ts__card at-ts__card--vez">
            <div className="at-ts__linha"><span className="at-ts__ic at-ts__ic--lime" aria-hidden="true"><Icone nome="lista" tamanho={26} /></span><span className="at-ts__col"><b className="at-ts__tit">Do meu GitHub</b><span className="at-ts__sub">Só os seus repositórios. O código continua no seu GitHub.</span></span></div>
            {semRepos ? <p className="at-ts__aviso">Não consegui ver os seus repositórios. Ligue o GitHub nas Contas do Atlas, ou traga pela pasta do computador.</p> : <>
              <label className="at-ts__busca"><Icone nome="lupa" tamanho={18} /><input type="text" aria-label="Procurar repositório" placeholder="Procurar pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
              <div className="at-ts__repos" role="radiogroup" aria-label="Seus repositórios">
                {repos === null && <span className="at-ts__sub">Procurando os seus repositórios…</span>}
                {filtrados.map((r) => (
                  <button key={r.repo} type="button" role="radio" aria-checked={escolhido === r.repo} className={`at-ts__repo${escolhido === r.repo ? ' at-ts__repo--on' : ''}`} onClick={() => setEscolhido(r.repo)}>
                    <span className="at-ts__col"><b>{r.nome}</b><small>{r.privado ? 'Privado' : 'Público'}{r.atualizado ? ` · mudou ${haQuanto(r.atualizado)}` : ''}</small></span>
                    {escolhido === r.repo && <span className="at-ts__marca" aria-hidden="true"><Icone nome="check" tamanho={14} /></span>}
                  </button>
                ))}
                {repos !== null && repos.length > 0 && filtrados.length === 0 && <span className="at-ts__sub">Nenhum repositório com esse nome.</span>}
              </div>
            </>}
            <div className="at-ts__rodape">
              <span className="at-ts__sub">O Atlas só lê. Nada muda no seu repositório agora.</span>
              <Botao className={escolhido ? 'at-contas__chama' : ''} disabled={!escolhido || ocupado} onClick={() => void trazer({ tipo: 'github', repo: escolhido })}>{ocupado ? 'Copiando…' : escolhido ? `Trazer ${rotuloRepo} →` : 'Trazer o sistema →'}</Botao>
            </div>
          </div>
        </section>
      </>}

      {fase === 'olhando' && <>
        <header className="at-ts__cab">
          <span className="at-ts__rot at-ts__rot--lime">JÁ TENHO UM SISTEMA · 2 DE 4</span>
          <h1>O Atlas está olhando o seu sistema</h1>
          <span>Ele só lê e anota. Nada do que já funciona é mudado nesta etapa.</span>
        </header>
        <section className="at-ts__olhando">
          <div className="at-ts__card">
            <span className="at-ts__rot">O QUE O ATLAS JÁ FEZ</span>
            <ul className="at-ts__feitos">
              <li className="at-ts__ok"><Icone nome="check" tamanho={14} /> Copiei para a pasta das obras ({obra?.pasta})</li>
              <li className={inv ? 'at-ts__ok' : 'at-ts__agora'}>{inv ? <Icone nome="check" tamanho={14} /> : <i aria-hidden="true" />} {inv ? `Li ${inv.arquivos} arquivos` : 'Lendo os arquivos…'}</li>
              {inv && <li className="at-ts__ok"><Icone nome="check" tamanho={14} /> Achei {inv.telas} telas e {inv.testes} testes</li>}
              {inv && <li className="at-ts__ok"><Icone nome="check" tamanho={14} /> Conferi o banco e onde o sistema fica no ar</li>}
            </ul>
            {inv && <Botao className="at-contas__chama at-ts__fim" onClick={() => setFase('contas')}>Seguir para as contas →</Botao>}
          </div>
          <div className="at-ts__card">
            <section className="at-ts__achou" aria-label="O que o Atlas encontrou">
              <span className="at-ts__rot">O QUE O ATLAS ENCONTROU</span>
              {inv ? (
                <div className="at-ts__fichas">
                  <div><span className="at-ts__rot">FEITO COM</span><b>{inv.stack.join(' + ')}</b></div>
                  <div><span className="at-ts__rot">BANCO</span><b>{inv.banco ?? 'Nenhum encontrado'}</b></div>
                  <div><span className="at-ts__rot">NO AR</span><b>{inv.hospedagem ? `Pela ${inv.hospedagem}` : 'Ainda não'}</b></div>
                  <div><span className="at-ts__rot">TELAS</span><b>{inv.telas}</b></div>
                  <div><span className="at-ts__rot">TESTES</span><b>{inv.testes}</b></div>
                </div>
              ) : <span className="at-ts__sub">Lendo…</span>}
            </section>
            {inv && <div className="at-ts__duas">
              <section className="at-ts__cuida" aria-label="O Atlas cuida daqui para a frente">
                <span className="at-ts__rot at-ts__rot--lime">O ATLAS CUIDA DAQUI PARA A FRENTE</span>
                <ul>{['Pedir melhorias por voz ou texto, com print', 'Testar cada mudança antes de ir ao ar', 'Publicar de novo no mesmo lugar', 'Acompanhar tudo pelo celular'].map((t) => <li key={t}><Icone nome="check" tamanho={14} /> {t}</li>)}</ul>
              </section>
              {inv.avisos.length > 0 && (
                <section className="at-ts__avisa" aria-label="O Atlas avisa">
                  <span className="at-ts__rot at-ts__rot--laranja">O ATLAS AVISA</span>
                  {inv.avisos.map((a) => <span key={a} className="at-ts__linha"><Icone nome="alerta" tamanho={18} /> {a}</span>)}
                </section>
              )}
            </div>}
          </div>
        </section>
      </>}

      {fase === 'contas' && <>
        <header className="at-ts__cab">
          <span className="at-ts__rot at-ts__rot--lime">JÁ TENHO UM SISTEMA · 3 DE 4</span>
          <h1>Só as contas que o seu sistema usa</h1>
          <span>O mesmo jeito das obras novas: cria (se faltar) e liga, uma conta de cada vez.</span>
        </header>
        {contas(inv?.contas ?? ['github', 'supabase', 'hosp'], () => void adotar())}
      </>}

      {fase === 'pronto' && obra && inv && <>
        <header className="at-ts__cab">
          <span className="at-ts__rot at-ts__rot--lime">JÁ TENHO UM SISTEMA · 4 DE 4</span>
          <h1>Pronto. {obra.nome} agora é uma obra do Atlas.</h1>
          <span>Do jeito que estava: nada foi mudado. Daqui para a frente, é só pedir o que quer melhorar.</span>
        </header>
        <section className="at-ts__pronto">
          <div className="at-ts__card">
            <span className="at-ts__rot">JÁ VEIO PRONTO</span>
            <ul className="at-ts__feitos" aria-label="O que já veio pronto">
              {(inv.nomesTelas.length ? inv.nomesTelas : ['O sistema como estava']).map((t) => <li key={t} className="at-ts__ok"><Icone nome="check" tamanho={14} /> {t}</li>)}
            </ul>
            {inv.guardados && inv.guardados.length > 0 && <span className="at-ts__sub">As instruções do Claude Code que vieram no sistema ({inv.guardados.join(', ')}) foram guardadas à parte: aqui o Atlas usa as dele.</span>}
            <Botao variante="secundario" className="at-ts__fim" onClick={onVerCanteiro}>Ver no Canteiro</Botao>
          </div>
          <div className="at-ts__card at-ts__card--vez">
            <span className="at-ts__rot at-ts__rot--lime">PRIMEIRA MELHORIA</span>
            <b className="at-ts__grande">O que você quer melhorar?</b>
            <span className="at-ts__sub">Fale como se contasse para um amigo. Cada pedido vira uma versão de teste: o sistema no ar só muda quando você aprovar.</span>
            <div className="at-ts__fala">
              <Microfone gravando={voz.gravando} onAlternar={voz.alternar} />
              <label className="at-ts__col at-ts__cresce"><span className="at-ts__rotulo">O que você contou</span><textarea aria-label="O que você quer melhorar" value={melhoria} onChange={(e) => setMelhoria(e.target.value)} placeholder="Ex.: quero que o cliente receba um lembrete um dia antes do horário" /></label>
            </div>
            <Botao className={melhoria.trim() ? 'at-contas__chama at-ts__fim' : 'at-ts__fim'} disabled={!melhoria.trim()} onClick={() => onMelhorar(obra, melhoria.trim())}>Pedir esta melhoria →</Botao>
          </div>
        </section>
      </>}

      {erro && <p className="at-nova__erro" role="alert">{erro}</p>}
    </div>
  )
}
