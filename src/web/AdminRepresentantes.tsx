import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CampoFalado, Icone } from '../ui'
import type { AdminApi, ClienteDaCarteira, LinhaRepresentante, PainelRepresentantes, SituacaoRepresentante, VendaSemRepresentante } from './admin-api'
import { juntarFalaEmail } from './compra'
import { ESTADOS } from './mapa-brasil'

// M89 — Aba "Representantes" do painel do administrador (Luiz, 04/12/2026).
// Quem vende o Atlas, quanto cada carteira faturou, a faixa do mês e quanto cada um recebe. Daqui o Luiz cria, suspende,
// desliga e liga uma venda à mão. Nada aqui move dinheiro: a divisão em cada cobrança é outro milestone.

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pct = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '')
const semHttps = (link: string) => link.replace(/^https?:\/\//, '')
const SITUACAO: Record<SituacaoRepresentante, { texto: string; classe: string }> = {
  ativo: { texto: 'Ativo', classe: 'ad-st--ok' },
  suspenso: { texto: 'Suspenso', classe: 'ad-st--aviso' },
  desligado: { texto: 'Desligado', classe: 'ad-st--erro' },
}
const SITUACAO_CLIENTE: Record<ClienteDaCarteira['situacao'], { texto: string; classe: string }> = {
  em_dia: { texto: 'Em dia', classe: 'ad-st--ok' },
  atrasada: { texto: 'Atrasado', classe: 'ad-st--aviso' },
  pausada: { texto: 'Pausado', classe: 'ad-st--aviso' },
  cancelada: { texto: 'Cancelou', classe: 'ad-st--erro' },
}
const PLANO = { start: 'Start', team: 'Team', master: 'Master' } as const
const limparCodigo = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20)
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** Busca (07/12/2026): nome, código, cidade, estado ou e-mail, sem ligar para acento e maiúscula. */
export const achaRepresentante = (x: LinhaRepresentante, busca: string) => {
  const b = semAcento(busca.trim())
  return !b || semAcento([x.nome, x.codigo, x.cidade, x.uf, x.email].filter(Boolean).join(' ')).includes(b)
}

export function Representantes({ api }: { api: AdminApi }) {
  const [painel, setPainel] = useState<PainelRepresentantes | null>(null)
  const [erro, setErro] = useState('')
  const [aberto, setAberto] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [busca, setBusca] = useState('')
  const [convite, setConvite] = useState<{ email: string } | null>(null)

  const aplicar = useCallback((r: Awaited<ReturnType<AdminApi['representantes']>>) => {
    if (r.ok) { setPainel({ representantes: r.representantes, resumo: r.resumo, sem_representante: r.sem_representante }); setErro('') } else setErro(r.mensagem)
  }, [])
  const carregar = useCallback(async () => { aplicar(await api.representantes()) }, [api, aplicar])
  useEffect(() => {
    let vivo = true
    api.representantes().then((r) => { if (vivo) aplicar(r) })
    return () => { vivo = false }
  }, [api, aplicar])

  if (aberto) return <UmRepresentante api={api} id={aberto} onVoltar={() => { setAberto(null); void carregar() }} />

  const r = painel?.resumo
  const ativos = painel?.representantes.filter((x) => x.situacao === 'ativo') ?? []
  const visiveis = painel?.representantes.filter((x) => achaRepresentante(x, busca)) ?? []
  return (
    <>
      <div className="ad-titulo"><h1>Representantes</h1><span className="ad-mute">quem vende o Atlas e quanto cada um carrega</span></div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {!painel && !erro && <p role="status" className="ad-mute">Carregando os representantes…</p>}
      {painel && r && (
        <>
          <div className="ad-kpis" role="group" aria-label="Resumo dos representantes">
            <div className="ad-kpi"><span className="ad-kpi-nome">Representantes ativos</span><span className="ad-kpi-v">{r.ativos}</span><span className="ad-mute2">{r.suspensos} {r.suspensos === 1 ? 'suspenso' : 'suspensos'} · {r.desligados} {r.desligados === 1 ? 'desligado' : 'desligados'}</span></div>
            <div className="ad-kpi"><span className="ad-kpi-nome">Clientes nas carteiras</span><span className="ad-kpi-v">{r.clientes_carteiras.toLocaleString('pt-BR')}</span><span className="ad-mute2">de {r.clientes_atlas.toLocaleString('pt-BR')} clientes do Atlas</span></div>
            <div className="ad-kpi"><span className="ad-kpi-nome">Faturamento das carteiras</span><span className="ad-kpi-v">{reais(r.faturamento_carteiras)}</span><span className="ad-mute2">líquido, depois da taxa: {reais(r.liquido_carteiras)}</span></div>
            <div className="ad-kpi"><span className="ad-kpi-nome">Vai para os representantes</span><span className="ad-kpi-v">{reais(r.vai_para_representantes)}</span><span className="ad-mute2">a parte deles neste mês</span></div>
          </div>

          <div className="ad-linha">
            <button type="button" className="ad-botao ad-botao--lime" onClick={() => { setCriando(true); setAviso('') }}>Novo representante</button>
            {aviso && <span role="status" className="ad-mute">{aviso}</span>}
          </div>
          {criando && <NovoRepresentante api={api} onFechar={() => setCriando(false)} onCriado={(novo, enviado) => { setCriando(false); setConvite(enviado ? { email: novo.email } : null); setAviso(enviado ? '' : `${novo.nome} foi criado, mas o e-mail do convite não saiu agora. Abra ${novo.nome} na lista e toque em “Mandar o convite de novo”.`); void carregar() }} />}
          {convite && (
            <section className="ad-card ad-card--ok" role="status" aria-label="Convite enviado">
              <b>Convite enviado para {convite.email}</b>
              <span className="ad-mute">Ele recebe um e-mail, lê o contrato, aceita e cria a senha. Só depois disso o link de venda dele começa a valer. O convite vale 7 dias.</span>
            </section>
          )}

          {painel.sem_representante.length > 0 && (
            <SemRepresentante api={api} vendas={painel.sem_representante} ativos={ativos} onMudou={carregar} />
          )}

          <section className="ad-card" aria-label="Lista dos representantes">
            <span className="ad-rotulo">REPRESENTANTES</span>
            {painel.representantes.length === 0 && <p className="ad-mute">Você ainda não tem representantes. Toque em “Novo representante” para criar o primeiro.</p>}
            {painel.representantes.length > 0 && (
              <div className="ad-filtro">
                <label className="ad-campo-data">Buscar
                  <input type="search" aria-label="Buscar representante" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, código, cidade ou e-mail" autoComplete="off" />
                </label>
              </div>
            )}
            {busca.trim() && <p aria-live="polite" className="ad-mute2">{visiveis.length === 0 ? `Ninguém com “${busca.trim()}”.` : `${visiveis.length} de ${painel.representantes.length} representantes`}</p>}
            {painel.representantes.length > 0 && (
              <div className="ad-tabela ad-tabela--rep ad-tabela--cab" aria-hidden="true">
                <span>Representante</span><span>Cidade</span><span className="ad-dir">Clientes</span><span className="ad-dir">Faturou no mês</span><span className="ad-dir">Faixa</span><span className="ad-dir">Recebe no mês</span><span className="ad-dir">Situação</span>
              </div>
            )}
            {visiveis.map((x) => (
              <button key={x.id} type="button" className="ad-tabela ad-tabela--rep ad-rep-linha" onClick={() => setAberto(x.id)}>
                <span><b>{x.nome}</b><br /><span className="ad-mute2">código {x.codigo}</span></span>
                <span className="ad-mute">{[x.cidade, x.uf].filter(Boolean).join(', ')}</span>
                <span className="ad-dir ad-num">{x.clientes.toLocaleString('pt-BR')}</span>
                <span className="ad-dir ad-num">{reais(x.faturou_mes)}</span>
                <span className="ad-dir ad-num">{pct(x.faixa)}</span>
                <span className="ad-dir ad-num">{reais(x.recebe_mes)}</span>
                <span className="ad-dir">{x.convite_pendente && x.situacao !== 'desligado' ? <span className="ad-st ad-st--aviso">Convite enviado</span> : <span className={`ad-st ${SITUACAO[x.situacao].classe}`}>{SITUACAO[x.situacao].texto}</span>}</span>
              </button>
            ))}
            <p className="ad-mute2">A faixa de cada mês é a que a carteira fechou no mês anterior. No primeiro mês do representante, é 20,00%. O faturamento bruto define a faixa; o percentual é aplicado sobre o líquido (o que os clientes pagaram, menos a taxa do meio de pagamento e as devoluções). Toque em um representante para ver a carteira, suspender ou desligar.</p>
          </section>
        </>
      )}
    </>
  )
}

/** M157 (Luiz, 13/12/2026): os fusos mais comuns de quem vende o Atlas. O que não está aqui, o próprio representante manda do aparelho. */
const FUSOS: Array<[string, string]> = [
  ['America/Sao_Paulo', 'Brasília (UTC−3)'], ['America/Manaus', 'Manaus (UTC−4)'], ['America/Rio_Branco', 'Rio Branco (UTC−5)'], ['America/Noronha', 'Fernando de Noronha (UTC−2)'],
  ['America/New_York', 'Nova York'], ['America/Chicago', 'Chicago'], ['America/Denver', 'Denver'], ['America/Los_Angeles', 'Los Angeles'],
  ['America/Mexico_City', 'Cidade do México'], ['America/Bogota', 'Bogotá'], ['America/Argentina/Buenos_Aires', 'Buenos Aires'], ['America/Santiago', 'Santiago'],
  ['Europe/Lisbon', 'Lisboa'], ['Europe/London', 'Londres'], ['Europe/Madrid', 'Madri'], ['Europe/Paris', 'Paris'], ['Europe/Berlin', 'Berlim'], ['Asia/Dubai', 'Dubai'], ['Asia/Tokyo', 'Tóquio'], ['Australia/Sydney', 'Sydney'],
]

function EscolhaIdioma({ idioma, fuso, onIdioma, onFuso }: { idioma: 'pt' | 'en'; fuso: string; onIdioma: (i: 'pt' | 'en') => void; onFuso: (f: string) => void }) {
  const lista = FUSOS.some(([f]) => f === fuso) ? FUSOS : [...FUSOS, [fuso, fuso] as [string, string]]
  return (
    <>
      <label className="ad-campo-data">Idioma
        <select value={idioma} onChange={(e) => onIdioma(e.target.value === 'en' ? 'en' : 'pt')}>
          <option value="pt">Português</option>
          <option value="en">English</option>
        </select>
      </label>
      <label className="ad-campo-data">Fuso dos horários
        <select value={fuso} onChange={(e) => onFuso(e.target.value)}>
          {lista.map(([f, nome]) => <option key={f} value={f}>{nome}</option>)}
        </select>
      </label>
    </>
  )
}

/** Na ficha do representante: muda o idioma dos e-mails e do painel e o fuso dos horários. */
function IdiomaDoRepresentante({ api, rep, onMudou }: { api: AdminApi; rep: LinhaRepresentante; onMudou: () => Promise<void> }) {
  const [idioma, setIdioma] = useState<'pt' | 'en'>(rep.idioma === 'en' ? 'en' : 'pt')
  const [fuso, setFuso] = useState(rep.fuso ?? 'America/Sao_Paulo')
  const [aviso, setAviso] = useState('')
  const salvar = async () => {
    setAviso('')
    const r = await api.idiomaRepresentante(rep.id, idioma, fuso)
    if (!r.ok) { setAviso(r.mensagem); return }
    setAviso('Guardado.')
    await onMudou()
  }
  return (
    <div className="ad-card ad-rep-idioma" role="group" aria-label="Idioma e fuso">
      <span className="ad-rotulo">IDIOMA E FUSO</span>
      <p className="ad-mute2">Os e-mails para ele e o painel saem neste idioma, com os horários neste fuso. Ele também troca o idioma no próprio painel.</p>
      <div className="ad-linha"><EscolhaIdioma idioma={idioma} fuso={fuso} onIdioma={setIdioma} onFuso={setFuso} /></div>
      <div className="ad-linha"><button type="button" className="ad-botao" onClick={() => void salvar()}>Salvar idioma e fuso</button>{aviso && <span role="status" className="ad-mute2">{aviso}</span>}</div>
    </div>
  )
}

function NovoRepresentante({ api, onFechar, onCriado }: { api: AdminApi; onFechar: () => void; onCriado: (r: LinhaRepresentante, conviteEnviado: boolean) => void }) {
  const [d, setD] = useState({ nome: '', email: '', telefone: '', cidade: '', uf: '', codigo: '', idioma: 'pt' as 'pt' | 'en', fuso: 'America/Sao_Paulo' })
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const pronto = d.nome.trim().length >= 2 && d.email.includes('@') && d.codigo.length >= 3
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!pronto || enviando) return
    setEnviando(true)
    const r = await api.criarRepresentante({ nome: d.nome, email: d.email, telefone: d.telefone || undefined, cidade: d.cidade || undefined, uf: d.uf || undefined, codigo: d.codigo, idioma: d.idioma, fuso: d.fuso })
    setEnviando(false)
    if (r.ok) onCriado(r.representante, r.convite_enviado !== false)
    else setErro(r.mensagem)
  }
  return (
    <form className="ad-card ad-rep-form" aria-label="Novo representante" onSubmit={enviar}>
      <span className="ad-rotulo">NOVO REPRESENTANTE</span>
      <div className="ad-rep-campos">
        <CampoFalado rotulo="Nome" valor={d.nome} onChange={(nome) => setD({ ...d, nome })} placeholder="Nome e sobrenome" />
        <CampoFalado rotulo="E-mail" type="email" valor={d.email} onChange={(email) => setD({ ...d, email })} placeholder="nome@exemplo.com.br" juntar={juntarFalaEmail} />
        <CampoFalado rotulo="Telefone (WhatsApp)" valor={d.telefone} onChange={(telefone) => setD({ ...d, telefone })} placeholder="(31) 90000-0000" />
        <CampoFalado rotulo="Cidade" valor={d.cidade} onChange={(cidade) => setD({ ...d, cidade })} placeholder="Belo Horizonte" />
        <label className="ad-campo-data">Estado
          <select value={d.uf} onChange={(e) => setD({ ...d, uf: e.target.value })}>
            <option value="">Escolha</option>
            {ESTADOS.map((uf) => <option key={uf.uf} value={uf.uf}>{uf.nome}</option>)}
          </select>
        </label>
        <CampoFalado rotulo="Código de venda" valor={d.codigo} onChange={(codigo) => setD({ ...d, codigo: limparCodigo(codigo) })} placeholder="marina" />
        <EscolhaIdioma idioma={d.idioma} fuso={d.fuso} onIdioma={(idioma) => setD({ ...d, idioma })} onFuso={(fuso) => setD({ ...d, fuso })} />
      </div>
      <p className="ad-p">O código vira o link de venda. Só letras e números, sem espaço e sem acento. O link fica assim: <span className="ad-num">{`atlas-ia.app.br/r/${d.codigo || 'codigo'}`}</span></p>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      <div className="ad-linha">
        <button type="submit" className="ad-botao ad-botao--lime" disabled={!pronto || enviando}>Criar representante</button>
        <button type="button" className="ad-botao" onClick={onFechar}>Não criar agora</button>
        {!pronto && <span className="ad-mute2">Preencha o nome, o e-mail e o código (3 letras ou mais) para liberar o botão.</span>}
      </div>
    </form>
  )
}

function SemRepresentante({ api, vendas, ativos, onMudou }: { api: AdminApi; vendas: VendaSemRepresentante[]; ativos: LinhaRepresentante[]; onMudou: () => Promise<void> }) {
  const [escolha, setEscolha] = useState<Record<string, string>>({})
  const [erro, setErro] = useState('')
  const ligar = async (v: VendaSemRepresentante, id: string | null) => {
    const r = await api.ligarClienteRepresentante(id, v.email)
    if (!r.ok) { setErro(r.mensagem); return }
    setErro('')
    await onMudou()
  }
  return (
    <section className="ad-card ad-card--aviso" aria-label="Vendas sem representante definido">
      <div className="ad-rep-topo"><span className="ad-bola"><Icone nome="alerta" /></span><div><b>{vendas.length} {vendas.length === 1 ? 'venda sem representante definido' : 'vendas sem representante definido'}</b><p className="ad-mute">Chegaram com um código que não é de nenhum representante ativo. Escolha de quem é cada uma, ou deixe sem.</p></div></div>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {vendas.map((v) => (
        <div key={v.cliente_id} className="ad-rep-pend" role="group" aria-label={`${v.nome} (${v.email})`}>
          <span><b>{v.nome}</b><br /><span className="ad-mute2">{v.email} · chegou com o código {v.codigo}</span></span>
          <label className="ad-campo-data">De quem é esta venda?
            <select value={escolha[v.cliente_id] ?? ''} onChange={(e) => setEscolha({ ...escolha, [v.cliente_id]: e.target.value })}>
              <option value="">Escolha o representante</option>
              {ativos.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
            </select>
          </label>
          <button type="button" className="ad-botao ad-botao--lime" disabled={!escolha[v.cliente_id]} onClick={() => void ligar(v, escolha[v.cliente_id])}>Ligar</button>
          <button type="button" className="ad-botao" onClick={() => void ligar(v, null)}>Deixar sem representante</button>
        </div>
      ))}
    </section>
  )
}

function UmRepresentante({ api, id, onVoltar }: { api: AdminApi; id: string; onVoltar: () => void }) {
  const [rep, setRep] = useState<LinhaRepresentante | null>(null)
  const [clientes, setClientes] = useState<ClienteDaCarteira[]>([])
  const [erro, setErro] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [email, setEmail] = useState('')
  const [aviso, setAviso] = useState('')
  const [avisoLogin, setAvisoLogin] = useState('')
  const reenviar = async () => {
    const r = await api.reenviarConvite(id)
    if (!r.ok) { setAvisoLogin(r.mensagem); return }
    setAvisoLogin(r.convite_enviado ? `Convite enviado de novo para ${rep?.email ?? 'o e-mail dele'}. O anterior parou de valer.` : 'O e-mail não saiu agora. Tente de novo daqui a alguns minutos.')
  }

  const aplicar = useCallback((r: Awaited<ReturnType<AdminApi['verRepresentante']>>) => {
    if (r.ok) { setRep(r.representante); setClientes(r.clientes); setErro('') } else setErro(r.mensagem)
  }, [])
  const carregar = useCallback(async () => { aplicar(await api.verRepresentante(id)) }, [api, id, aplicar])
  useEffect(() => {
    let vivo = true
    api.verRepresentante(id).then((r) => { if (vivo) aplicar(r) })
    return () => { vivo = false }
  }, [api, id, aplicar])

  const mudar = async (situacao: SituacaoRepresentante) => {
    const r = await api.situacaoRepresentante(id, situacao)
    setConfirmando(false)
    if (r.ok) { setRep(r.representante); setErro('') } else setErro(r.mensagem)
  }
  const ligar = async (e: FormEvent) => {
    e.preventDefault()
    const limpo = email.trim().toLowerCase()
    if (!rep || !limpo.includes('@')) return
    const r = await api.ligarClienteRepresentante(id, limpo)
    if (!r.ok) { setErro(r.mensagem); setAviso(''); return }
    setErro(''); setEmail(''); setAviso(`Pronto: ${limpo} agora está na carteira de ${rep.nome}.`)
    await carregar()
  }

  return (
    <>
      <button type="button" className="ad-botao ad-rep-voltar" onClick={onVoltar}>← Voltar aos representantes</button>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {!rep && !erro && <p role="status" className="ad-mute">Carregando o representante…</p>}
      {rep && (
        <>
          <div className="ad-titulo ad-rep-cab">
            <div><h1>{rep.nome}</h1><span className="ad-mute">{[[rep.cidade, rep.uf].filter(Boolean).join(', '), rep.email, rep.telefone].filter(Boolean).join(' · ')}</span></div>
            <span className={`ad-st ${SITUACAO[rep.situacao].classe}`}>{SITUACAO[rep.situacao].texto}</span>
          </div>
          <IdiomaDoRepresentante key={rep.id} api={api} rep={rep} onMudou={carregar} />
          <div className="ad-kpis" role="group" aria-label="Carteira do representante">
            <div className="ad-kpi"><span className="ad-kpi-nome">Faixa deste mês</span><span className="ad-kpi-v">{pct(rep.faixa)}</span><span className="ad-mute2">{rep.situacao === 'desligado' ? (rep.faixa > 0 ? `percentual do dia da saída, sobre o que foi pago até ${dia(rep.recebe_ate)}` : 'não recebe mais: a parceria terminou') : `a carteira fechou o mês anterior com ${reais(rep.fechou_mes_anterior)}`}</span></div>
            <div className="ad-kpi"><span className="ad-kpi-nome">Clientes na carteira</span><span className="ad-kpi-v">{rep.clientes.toLocaleString('pt-BR')}</span><span className="ad-mute2">representante desde {dia(rep.criado_em)}</span></div>
            <div className="ad-kpi"><span className="ad-kpi-nome">Faturou no mês</span><span className="ad-kpi-v">{reais(rep.faturou_mes)}</span><span className="ad-mute2">taxa do meio de pagamento: {reais(rep.taxa_mes)}</span></div>
            <div className="ad-kpi"><span className="ad-kpi-nome">Recebe no mês</span><span className="ad-kpi-v">{reais(rep.recebe_mes)}</span><span className="ad-mute2">{pct(rep.faixa)} do líquido de {reais(rep.liquido_mes)}</span></div>
          </div>
          {rep.pagamentos_sem_taxa > 0 && <p role="status" className="ad-mute">{rep.pagamentos_sem_taxa === 1 ? '1 pagamento deste mês ainda está sem a taxa lida' : `${rep.pagamentos_sem_taxa} pagamentos deste mês ainda estão sem a taxa lida`}: por enquanto {rep.pagamentos_sem_taxa === 1 ? 'entrou' : 'entraram'} pelo valor cheio, então o “Recebe no mês” pode estar um pouco acima do real.</p>}

          <section className="ad-card" aria-label="Link e código de venda">
            <span className="ad-rotulo">LINK E CÓDIGO DE VENDA</span>
            <p className="ad-p"><span className="ad-num">{semHttps(rep.link)}</span> · código <span className="ad-num">{rep.codigo}</span></p>
            <p className="ad-mute2">Quem assina por esse link entra na carteira sozinho. A venda só conta pelo link: quem compra direto no site, sem ele, fica sem representante até você ligar à mão.</p>
            {rep.situacao !== 'desligado' && (
              <form className="ad-linha" onSubmit={ligar}>
                <CampoFalado rotulo="E-mail da compra do cliente" type="email" valor={email} onChange={setEmail} placeholder="cliente@exemplo.com.br" juntar={juntarFalaEmail} />
                <button type="submit" className="ad-botao" disabled={!email.includes('@')}>{`Ligar este cliente a ${rep.nome}`}</button>
              </form>
            )}
            {aviso && <p role="status" className="ad-p">{aviso}</p>}
          </section>

          <section className="ad-card" aria-label="Painel do representante">
            <span className="ad-rotulo">PAINEL DO REPRESENTANTE</span>
            {rep.convite_pendente && rep.situacao !== 'desligado' ? <>
              <p className="ad-p">O convite foi para {rep.email}. Ele ainda não aceitou o contrato: até lá, o link de venda não leva vendas para a carteira dele.</p>
              <div className="ad-linha">
                <button type="button" className="ad-botao" onClick={() => void reenviar()}>Mandar o convite de novo</button>
                <span className="ad-mute2">Use se o e-mail não chegou ou o convite venceu (vale 7 dias). O anterior para de valer.</span>
              </div>
            </> : <p className="ad-p">Ele entra em <span className="ad-num">atlas-ia.app.br/login</span> com o e-mail {rep.email} e a senha que criou ao aceitar o contrato.</p>}
            {avisoLogin && <p role="status" className="ad-p">{avisoLogin}</p>}
          </section>

          <section className="ad-card" aria-label="Clientes da carteira">
            <span className="ad-rotulo">CLIENTES DA CARTEIRA</span>
            {clientes.length === 0 && <p className="ad-mute">Ainda não há clientes nesta carteira.</p>}
            {clientes.length > 0 && <div className="ad-tabela ad-tabela--cart ad-tabela--cab" aria-hidden="true"><span>Cliente</span><span>Plano</span><span className="ad-dir">Pagou no mês</span><span className="ad-dir">Situação</span></div>}
            {clientes.map((c) => (
              <div key={c.cliente_id} className="ad-tabela ad-tabela--cart">
                <span><b>{c.nome}</b><br /><span className="ad-mute2">{c.email}{c.origem === 'manual' ? ' · ligado à mão' : ''}</span></span>
                <span className="ad-mute">{c.plano ? `${PLANO[c.plano]} · ${c.ciclo ?? ''}` : 'sem plano'}</span>
                <span className="ad-dir ad-num">{reais(c.pagou_mes)}</span>
                <span className="ad-dir"><span className={`ad-st ${SITUACAO_CLIENTE[c.situacao].classe}`}>{SITUACAO_CLIENTE[c.situacao].texto}</span></span>
              </div>
            ))}
            <p className="ad-mute2">A carteira é do Atlas: o representante tem direito à participação, não aos clientes.</p>
          </section>

          {rep.situacao === 'desligado' ? (
            <section className="ad-card" aria-label="Parceria encerrada">
              <span className="ad-rotulo">PARCERIA ENCERRADA</span>
              <p className="ad-p">Desligado em {dia(rep.desligado_em)}. Recebe o que os clientes pagaram até esse dia, com {pct(rep.percentual_saida ?? rep.faixa)}. A indenização da lei dos representantes (quando couber) é paga à parte.</p>
            </section>
          ) : (
            <section className="ad-card" aria-label="Se der problema">
              <span className="ad-rotulo">SE DER PROBLEMA</span>
              <div className="ad-linha">
                {rep.situacao === 'ativo'
                  ? <button type="button" className="ad-botao" onClick={() => void mudar('suspenso')}>Suspender</button>
                  : <button type="button" className="ad-botao ad-botao--lime" onClick={() => void mudar('ativo')}>Reativar</button>}
                <span className="ad-mute2">Suspenso, ele para de receber vendas novas na hora. A carteira e o que ele recebe continuam.</span>
              </div>
              <div className="ad-linha">
                <button type="button" className="ad-botao ad-botao--aviso" onClick={() => setConfirmando(true)}>Desligar</button>
                <span className="ad-mute2">Encerra a parceria de vez.</span>
              </div>
              {confirmando && (
                <div role="alertdialog" aria-label={`Desligar ${rep.nome}?`} className="ad-rep-confirma">
                  <b>Desligar {rep.nome}?</b>
                  <p className="ad-p">A parceria termina agora. Ele recebe o que os clientes pagaram até hoje, com {pct(rep.faixa)}, e a indenização da lei dos representantes quando o desligamento não é por justa causa (1/12 de tudo o que ele recebeu, paga à parte). Confira o aviso de 30 dias do contrato. Isso não dá para desfazer: para voltar a vender, seria um cadastro novo.</p>
                  <div className="ad-linha">
                    <button type="button" className="ad-botao ad-botao--aviso" onClick={() => void mudar('desligado')}>Sim, desligar</button>
                    <button type="button" className="ad-botao" onClick={() => setConfirmando(false)}>Não desligar</button>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </>
  )
}
