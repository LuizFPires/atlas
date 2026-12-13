import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { CampoFalado, Icone } from '../ui'
import type { NomeIcone } from '../ui/Icone'
import { Monograma, NomeAtlas } from '../marca/Marca'
import { CampoSenha } from './Admin'
import { juntarFalaEmail } from './compra'
import { linkDeRecuperacaoComErro, MSG_LINK_VENCIDO, MSG_SENHA_ENVIADA, tokenDeRecuperacao, validarNovaSenha, type MeuCliente, type PainelDoRepresentante, type RepresentanteApi, type SituacaoRep } from './representante-api'
import { Agenda } from './RepresentanteAgenda'
import { Contatos, NegociosNoInicio, Propostas } from './RepresentanteCrm'
import { MenuDeBaixo } from './MenuDeBaixo'
import './admin.css'

// M91 — Painel do representante (Luiz, 04 e 05/12/2026). Entra com e-mail e senha. Vê só a carteira dele:
// quanto recebe no mês, a faixa, os clientes (inclusive os atrasados) e os recebimentos mês a mês.
// Propostas (quadro) e Contatos vêm do Pipeflow CRM do Luiz (RepresentanteCrm.tsx). Agenda (M92) em RepresentanteAgenda.tsx; o envio da nota fiscal é o próximo passo.

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pct = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '')
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const nomeDoMes = (chave: string) => { const [a, m] = chave.split('-').map(Number); return `${MESES[m - 1] ?? chave} de ${a}` }
const semHttps = (link: string) => link.replace(/^https?:\/\//, '')
const PLANO = { start: 'Start', team: 'Team', master: 'Master' } as const
const SITUACAO_CLIENTE: Record<MeuCliente['situacao'], { texto: string; classe: string }> = {
  em_dia: { texto: 'Em dia', classe: 'ad-st--ok' },
  atrasada: { texto: 'Atrasado', classe: 'ad-st--aviso' },
  pausada: { texto: 'Pausado', classe: 'ad-st--aviso' },
  cancelada: { texto: 'Cancelou', classe: 'ad-st--erro' },
}
type Aba = 'inicio' | 'agenda' | 'propostas' | 'contatos' | 'clientes' | 'recebimentos'
const MENU: Array<{ id: Aba; nome: string; icone: NomeIcone }> = [
  { id: 'inicio', nome: 'Início', icone: 'grade' },
  { id: 'agenda', nome: 'Agenda', icone: 'relogio' },
  { id: 'propostas', nome: 'Funil de vendas', icone: 'alvo' },
  { id: 'contatos', nome: 'Contatos', icone: 'atendente' },
  { id: 'clientes', nome: 'Clientes', icone: 'pessoas' },
  { id: 'recebimentos', nome: 'Recebimentos', icone: 'moeda' },
]

export function Representante({ api }: { api: RepresentanteApi }) {
  const [nome, setNome] = useState<string | null>(null)
  const [situacao, setSituacao] = useState<SituacaoRep>('ativo')
  const [carregando, setCarregando] = useState(api.logado())
  const [aviso, setAviso] = useState('')
  const [info, setInfo] = useState('')
  // Link do e-mail de criar senha: o token vem no #hash. Lemos uma vez e apagamos do endereço.
  const [recuperacao, setRecuperacao] = useState<{ token: string; vencido: boolean } | null>(() => {
    const h = window.location.hash
    const token = tokenDeRecuperacao(h)
    return token || linkDeRecuperacaoComErro(h) ? { token, vencido: !token } : null
  })
  useEffect(() => {
    if (recuperacao) window.history.replaceState(null, '', window.location.pathname + window.location.search)
  }, [recuperacao])
  useEffect(() => {
    if (recuperacao || !api.logado()) return
    let vivo = true
    api.eu().then((r) => {
      if (!vivo) return
      if (r.ok) { setNome(r.nome); setSituacao(r.situacao) } else setAviso(r.mensagem)
      setCarregando(false)
    })
    return () => { vivo = false }
  }, [api, recuperacao])

  if (recuperacao) return <NovaSenha api={api} token={recuperacao.token} vencido={recuperacao.vencido} onVoltar={(msg) => { setRecuperacao(null); setInfo(msg) }} />
  if (carregando) return <div className="ad-solo"><p role="status" className="ad-mute">Abrindo o seu painel…</p></div>
  if (nome === null) return <Entrada api={api} aviso={aviso} info={info} onEntrou={(n, s) => { setNome(n); setSituacao(s); setInfo('') }} />
  return <PainelRepresentante api={api} nome={nome} situacao={situacao} onSair={() => { api.sair(); setNome(null); setAviso('') }} />
}

const Marca = () => <div className="ad-marca"><Monograma fundo="escuro" largura={40} altura={22} /><NomeAtlas fundo="escuro" largura={96} altura={14} /></div>
// Luiz, 13/12/2026: o menu recolhe como o do admin (só os ícones). Luiz, 13/12/2026 (10h31): começa recolhido, como o do admin;
// a escolha fica guardada neste aparelho.
const CHAVE_MENU = 'atlas.representante.menu-recolhido'
const lerRecolhido = () => { try { return localStorage.getItem(CHAVE_MENU) !== '0' } catch { return true } }
const guardarRecolhido = (v: boolean) => { try { localStorage.setItem(CHAVE_MENU, v ? '1' : '0') } catch { /* vale só nesta carga */ } }

function Entrada({ api, aviso, info: infoInicial, onEntrou }: { api: RepresentanteApi; aviso: string; info: string; onEntrou: (nome: string, situacao: SituacaoRep) => void }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState(aviso)
  const [info, setInfo] = useState(infoInicial)
  const [ocupado, setOcupado] = useState(false)

  const pedirSenha = async () => {
    setErro(''); setInfo(''); setOcupado(true)
    const r = await api.recuperarSenha(email)
    setOcupado(false)
    if (r.ok) setInfo(MSG_SENHA_ENVIADA); else setErro(r.mensagem)
  }
  const confirmar = async (ev: FormEvent) => {
    ev.preventDefault(); setErro(''); setInfo(''); setOcupado(true)
    const r = await api.entrar(email, senha)
    if (!r.ok) { setOcupado(false); setErro(r.mensagem); return }
    const eu = await api.eu() // o servidor decide se é representante; se não for, a sessão já cai
    setOcupado(false); setSenha('')
    if (eu.ok) onEntrou(eu.nome, eu.situacao); else setErro(eu.mensagem)
  }
  return (
    <div className="ad-solo">
      <form className="ad-login" onSubmit={confirmar} noValidate>
        <Marca />
        <span className="ad-rotulo-lime">REPRESENTANTE</span>
        <h1>Entrar no seu painel</h1>
        <CampoFalado rotulo="Seu e-mail" type="email" autoComplete="email" valor={email} onChange={setEmail} placeholder="voce@exemplo.com.br" juntar={juntarFalaEmail} />
        <CampoSenha id="rp-senha" rotulo="Senha" autoComplete="current-password" valor={senha} onChange={setSenha} />
        {erro && <p role="alert" className="ad-erro">{erro}</p>}
        {info && <p role="status" className="ad-info">{info}</p>}
        <button type="submit" className="ad-botao ad-botao--lime" disabled={ocupado}>{ocupado ? 'Um instante…' : <>Entrar <Icone nome="seta" /></>}</button>
        <button type="button" className="ad-link ad-link--centro" disabled={ocupado} onClick={pedirSenha}>Criar ou trocar a minha senha</button>
        <p className="ad-mute2">É o seu primeiro acesso? Escreva o seu e-mail e toque em “Criar ou trocar a minha senha”. Você recebe um link no e-mail para escolher a senha. Use o mesmo e-mail do seu cadastro de representante.</p>
      </form>
    </div>
  )
}

function NovaSenha({ api, token, vencido, onVoltar }: { api: RepresentanteApi; token: string; vencido: boolean; onVoltar: (aviso: string) => void }) {
  const [senha, setSenha] = useState('')
  const [conf, setConf] = useState('')
  const [erro, setErro] = useState(vencido ? MSG_LINK_VENCIDO.replace('“Esqueci minha senha”', '“Criar ou trocar a minha senha”') : '')
  const [ocupado, setOcupado] = useState(false)
  const gravar = async (ev: FormEvent) => {
    ev.preventDefault(); setErro('')
    const falha = validarNovaSenha(senha, conf)
    if (falha) { setErro(falha); return }
    setOcupado(true)
    const r = await api.definirNovaSenha(token, senha)
    setOcupado(false)
    if (!r.ok) { setErro(r.mensagem); return }
    setSenha(''); setConf('')
    onVoltar('Senha salva. Agora é só entrar.')
  }
  return (
    <div className="ad-solo">
      <form className="ad-login" onSubmit={gravar} noValidate>
        <Marca />
        <span className="ad-rotulo-lime">REPRESENTANTE</span>
        <h1>Crie a sua senha</h1>
        {!vencido && (
          <>
            <CampoSenha id="rp-nova-senha" rotulo="Senha nova" autoComplete="new-password" valor={senha} onChange={setSenha} />
            <CampoSenha id="rp-nova-senha2" rotulo="Repita a senha nova" autoComplete="new-password" valor={conf} onChange={setConf} />
            <p className="ad-mute">Use pelo menos 8 caracteres. Só você deve saber essa senha.</p>
          </>
        )}
        {erro && <p role="alert" className="ad-erro">{erro}</p>}
        {!vencido && <button type="submit" className="ad-botao ad-botao--lime" disabled={ocupado}>{ocupado ? 'Um instante…' : <>Salvar a minha senha <Icone nome="seta" /></>}</button>}
        <button type="button" className="ad-link ad-link--centro" onClick={() => onVoltar('')}>Voltar para a entrada</button>
      </form>
    </div>
  )
}

/** No app do celular (perfis, 13/12/2026): `noApp.topo` vai no alto e a barra de baixo troca o menu da esquerda.
 *  `consulta` = o administrador vendo como este representante: tudo só para ler. */
export function PainelRepresentante({ api, nome, situacao, onSair, noApp, consulta = false }: { api: RepresentanteApi; nome: string; situacao: SituacaoRep; onSair: () => void; noApp?: { topo: ReactNode }; consulta?: boolean }) {
  const [aba, setAba] = useState<Aba>('inicio')
  const [p, setP] = useState<PainelDoRepresentante | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    let vivo = true
    api.painel().then((r) => {
      if (!vivo) return
      if (r.ok) setP({ representante: r.representante, clientes: r.clientes, recebimentos: r.recebimentos }); else setErro(r.mensagem)
    })
    return () => { vivo = false }
  }, [api])
  const primeiroNome = nome.trim().split(/\s+/)[0]
  const [recolhido, setRecolhido] = useState(lerRecolhido)
  const alternarMenu = () => { const novo = !recolhido; setRecolhido(novo); guardarRecolhido(novo) }
  const mexe = !consulta
  return (
    <div className={`ad rp ${noApp ? 'ad--app' : ''}`}>
      {!noApp && <aside className={`ad-lateral ${recolhido ? 'ad-lateral--recolhida' : ''}`}>
        {recolhido ? <div className="ad-marca"><Monograma fundo="escuro" largura={40} altura={22} /></div> : <Marca />}
        {!recolhido && <span className="ad-rotulo-lime">REPRESENTANTE</span>}
        <nav aria-label="Menu do representante">
          {MENU.map((m) => (
            <a key={m.id} href={`#/${m.id}`} title={m.nome} aria-label={m.nome} className={`ad-item ${aba === m.id ? 'ad-item--ativo' : ''}`} aria-current={aba === m.id ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setAba(m.id) }}>
              <Icone nome={m.icone} tamanho={20} />{!recolhido && <span>{m.nome}</span>}
            </a>
          ))}
        </nav>
        <div className="ad-eu">
          <button type="button" className="ad-recolher" aria-expanded={!recolhido} aria-label={recolhido ? 'Abrir o menu' : 'Recolher o menu'} title={recolhido ? 'Abrir o menu' : 'Recolher o menu'} onClick={alternarMenu}>
            <Icone nome="chevron" tamanho={18} />
          </button>
          {!recolhido && <span>{nome}</span>}
          <button type="button" className="ad-link" aria-label="Sair" title="Sair" onClick={onSair}>{recolhido ? <Icone nome="x" tamanho={18} /> : 'Sair'}</button>
        </div>
      </aside>}
      <main className="ad-main">
        {noApp?.topo}
        {consulta && <p role="status" className="ad-aviso-msg rp-consulta">{`Só para consulta: você está vendo o painel de ${nome}. Aqui nada muda; quem muda é o próprio representante.`}</p>}
        {situacao === 'suspenso' && <p role="status" aria-label="Sua situação" className="ad-aviso-msg">Você está suspenso: o seu link não recebe vendas novas por enquanto. A sua carteira e os seus recebimentos continuam valendo.</p>}
        {situacao === 'desligado' && <p role="status" aria-label="Sua situação" className="ad-aviso-msg">A sua parceria com o Atlas foi encerrada{p?.representante.desligado_em ? ` em ${dia(p.representante.desligado_em)}` : ''}. Você recebe o que os seus clientes pagaram até esse dia, com o percentual do dia da saída. A indenização da lei dos representantes, quando couber, é paga à parte.</p>}
        {erro && <p role="alert" className="ad-erro">{erro}</p>}
        {!p && !erro && (aba === 'inicio' || aba === 'clientes' || aba === 'recebimentos') && <p role="status" className="ad-mute">Carregando a sua carteira…</p>}
        {aba === 'inicio' && <div className="ad-titulo"><h1>Olá, {primeiroNome}</h1><span className="ad-mute">a sua carteira hoje</span></div>}
        {p && aba === 'inicio' && <Inicio p={p} />}
        {p && aba === 'inicio' && <NegociosNoInicio api={api} />}
        {aba === 'agenda' && <Agenda api={api} podeMexer={mexe && situacao === 'ativo'} />}
        {aba === 'propostas' && <Propostas api={api} podeMexer={mexe && situacao !== 'desligado'} />}
        {aba === 'contatos' && <Contatos api={api} podeMexer={mexe && situacao !== 'desligado'} />}
        {p && aba === 'clientes' && <Clientes p={p} />}
        {p && aba === 'recebimentos' && <Recebimentos p={p} />}
      </main>
      {noApp && <MenuDeBaixo rotulo="Menu do representante" itens={MENU} principais={['inicio', 'agenda', 'propostas']} aba={aba} onAba={setAba} />}
    </div>
  )
}

function Inicio({ p }: { p: PainelDoRepresentante }) {
  const r = p.representante
  const [copiado, setCopiado] = useState(false)
  const copiar = async () => {
    try { await navigator.clipboard.writeText(r.link); setCopiado(true) } catch { setCopiado(false) }
  }
  return (
    <>
      <div className="ad-kpis" role="group" aria-label="Seu mês até agora">
        <div className="ad-kpi"><span className="ad-kpi-nome">Você recebe neste mês</span><span className="ad-kpi-v">{reais(r.recebe_mes)}</span><span className="ad-mute2">{pct(r.faixa)} do valor líquido de {reais(r.liquido_mes)}</span></div>
        <div className="ad-kpi"><span className="ad-kpi-nome">Sua faixa neste mês</span><span className="ad-kpi-v">{pct(r.faixa)}</span><span className="ad-mute2">a carteira fechou o mês passado com {reais(r.fechou_mes_anterior)}</span></div>
        <div className="ad-kpi"><span className="ad-kpi-nome">Clientes na carteira</span><span className="ad-kpi-v">{r.clientes.toLocaleString('pt-BR')}</span><span className="ad-mute2">veja cada um em “Clientes”</span></div>
        <div className="ad-kpi"><span className="ad-kpi-nome">A carteira faturou no mês</span><span className="ad-kpi-v">{reais(r.faturou_mes)}</span><span className="ad-mute2">valor cheio, até hoje</span></div>
      </div>
      {r.proxima && <p className="ad-aviso-msg">Faltam {reais(r.proxima.falta)} de faturamento neste mês para a sua faixa do mês que vem subir para {pct(r.proxima.faixa)}.</p>}
      {!r.proxima && r.situacao !== 'desligado' && <p className="ad-aviso-msg">A sua carteira já está na faixa mais alta do programa.</p>}
      <section className="ad-card" aria-label="Seu link de venda">
        <span className="ad-rotulo">SEU LINK DE VENDA</span>
        <p className="ad-p"><span className="ad-num">{semHttps(r.link)}</span> · código <span className="ad-num">{r.codigo}</span></p>
        <div className="ad-linha">
          <button type="button" className="ad-botao ad-botao--lime" onClick={copiar}>Copiar o meu link</button>
          {copiado && <span role="status" className="ad-mute">Link copiado. Agora é só colar na conversa com o cliente.</span>}
        </div>
        <p className="ad-mute2">A venda só é sua pelo seu link: quem assina por ele entra na sua carteira sozinho. Quem compra direto no site, sem o link, não entra.</p>
      </section>
      <p className="ad-mute2">O faturamento bruto da carteira define a faixa. O percentual é aplicado sobre o valor líquido: o que os clientes pagaram, menos a taxa do meio de pagamento e as devoluções. A faixa de cada mês é a que a carteira fechou no mês anterior.</p>
    </>
  )
}

function Clientes({ p }: { p: PainelDoRepresentante }) {
  return (
    <>
      <div className="ad-titulo"><h1>Clientes</h1><span className="ad-mute">quem está na sua carteira</span></div>
      <section className="ad-card" aria-label="Clientes da sua carteira">
        {p.clientes.length === 0 && <p className="ad-mute">Você ainda não tem clientes na carteira. Mande o seu link de venda: quem assinar por ele aparece aqui.</p>}
        {p.clientes.length > 0 && <div className="ad-tabela ad-tabela--cart ad-tabela--cab" aria-hidden="true"><span>Cliente</span><span>Plano</span><span className="ad-dir">Rende para você no mês</span><span className="ad-dir">Situação</span></div>}
        {p.clientes.map((c) => (
          <div key={c.email} className="ad-tabela ad-tabela--cart" role="group" aria-label={c.nome}>
            <span><b>{c.nome}</b><br /><span className="ad-mute2">{[c.email, [c.cidade, c.uf].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</span></span>
            <span className="ad-mute">{c.plano ? `${PLANO[c.plano]} · ${c.ciclo ?? ''}` : 'sem plano'}</span>
            <span className="ad-dir"><span className="rp-rot">Rende para você no mês</span><span className="ad-num">{reais(c.rende_mes)}</span></span>
            <span className="ad-dir"><span className={`ad-st ${SITUACAO_CLIENTE[c.situacao].classe}`}>{SITUACAO_CLIENTE[c.situacao].texto}</span></span>
          </div>
        ))}
        <p className="ad-mute2">Cliente atrasado ou que cancelou não rende enquanto não pagar. A carteira é do Atlas: você tem direito à participação, nas regras do programa.</p>
      </section>
    </>
  )
}

function Recebimentos({ p }: { p: PainelDoRepresentante }) {
  return (
    <>
      <div className="ad-titulo"><h1>Recebimentos</h1><span className="ad-mute">mês a mês</span></div>
      <section className="ad-card" aria-label="Recebimentos mês a mês">
        <div className="ad-tabela ad-tabela--cart ad-tabela--cab" aria-hidden="true"><span>Mês</span><span>Faixa</span><span className="ad-dir">Valor líquido da carteira</span><span className="ad-dir">Sua parte</span></div>
        {p.recebimentos.map((m) => (
          <div key={m.mes} className="ad-tabela ad-tabela--cart" role="group" aria-label={`${nomeDoMes(m.mes)}${m.fechado ? '' : ' (mês em andamento)'}`}>
            <span><b>{nomeDoMes(m.mes)}</b><br /><span className="ad-mute2">{m.fechado ? 'mês fechado' : 'mês em andamento, até hoje'}</span></span>
            <span><span className="rp-rot">Faixa</span><span className="ad-num">{pct(m.faixa)}</span></span>
            <span className="ad-dir"><span className="rp-rot">Valor líquido da carteira</span><span className="ad-num">{reais(m.liquido)}</span></span>
            <span className="ad-dir"><span className="rp-rot">Sua parte</span><span className="ad-num">{reais(m.valor)}</span></span>
          </div>
        ))}
        <p className="ad-mute2">O pagamento é liberado uma vez por mês, depois que a nota fiscal do mês é conferida. Sem a nota, o valor fica guardado até ela chegar. O envio da nota por este painel ainda não está disponível.</p>
      </section>
    </>
  )
}
