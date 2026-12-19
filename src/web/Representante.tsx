import { fusoDaTela, localDaTela } from '../i18n/formato'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { CampoFalado, Icone } from '../ui'
import type { NomeIcone } from '../ui/Icone'
import { Monograma, NomeAtlas } from '../marca/Marca'
import { CampoSenha } from './Admin'
import { juntarFalaEmail } from './compra'
import { linkDeRecuperacaoComErro, MSG_LINK_VENCIDO, MSG_SENHA_ENVIADA, tokenDeRecuperacao, validarNovaSenha, type PainelDoRepresentante, type RepresentanteApi, type SituacaoRep } from './representante-api'
import { Agenda } from './RepresentanteAgenda'
import { NegociosNoInicio, Propostas } from './RepresentanteCrm'
import { Carteira } from './RepresentanteCarteira'
import { Hoje } from './RepresentanteHoje'
import { MapaRepresentante } from './RepresentanteMapa'
import { RecebimentosPainel } from './RepresentanteRecebimentos'
import { MenuDeBaixo } from './MenuDeBaixo'
import { SinoDeAvisos } from './RepresentanteAvisos'
import { Anotacoes } from './RepresentanteAnotacoes'
import { Analises } from './RepresentanteAnalises'
import './admin.css'
import { guardarIdioma, lerCookieIdioma, type Idioma } from '../i18n/idioma'
import { usarIdiomaNaTela } from '../i18n/app'

// M91 — Painel do representante (Luiz, 04 e 05/12/2026). Entra com e-mail e senha. Vê só a carteira dele:
// quanto recebe no mês, a faixa, os clientes (inclusive os atrasados) e os recebimentos mês a mês.
// Propostas (quadro) e Contatos vêm do Pipeflow CRM do Luiz (RepresentanteCrm.tsx). Agenda (M92) em RepresentanteAgenda.tsx; o envio da nota fiscal é o próximo passo.

const reais = (v: number) => v.toLocaleString(localDaTela(), { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pct = (v: number) => `${v.toLocaleString(localDaTela(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(localDaTela(), { timeZone: fusoDaTela() }) : '')
const semHttps = (link: string) => link.replace(/^https?:\/\//, '')
// Luiz, 13/12/2026: Contatos e Clientes viraram a Carteira (abas Leads e Clientes); o Mapa entrou no menu.
type Aba = 'inicio' | 'agenda' | 'propostas' | 'carteira' | 'anotacoes' | 'mapa' | 'recebimentos' | 'analises'
const MENU: Array<{ id: Aba; nome: string; icone: NomeIcone }> = [
  { id: 'inicio', nome: 'Início', icone: 'grade' },
  { id: 'agenda', nome: 'Agenda', icone: 'relogio' },
  { id: 'propostas', nome: 'Funil de vendas', icone: 'alvo' },
  { id: 'carteira', nome: 'Carteira', icone: 'pessoas' },
  { id: 'anotacoes', nome: 'Anotações', icone: 'lista' },
  { id: 'mapa', nome: 'Mapa', icone: 'mapa' },
  { id: 'recebimentos', nome: 'Recebimentos', icone: 'moeda' },
  { id: 'analises', nome: 'Análises', icone: 'grafico' },
]

/** M157 (Luiz, 13/12/2026): o idioma do painel. Começa pelo ?idioma= do endereço, depois pela escolha guardada; senão português. */
function idiomaInicial(): Idioma {
  const q = new URLSearchParams(window.location.search).get('idioma')
  return q === 'en' || q === 'pt' ? q : lerCookieIdioma() ?? 'pt'
}

/** As duas opções de idioma, sempre escritas no próprio idioma (não passam pela tradução). */
export function TrocaIdioma({ idioma, onTrocar }: { idioma: Idioma; onTrocar: (i: Idioma) => void }) {
  return (
    <div className="rp-idioma" role="group" aria-label="Idioma / Language" translate="no">
      <button type="button" aria-pressed={idioma === 'pt'} lang="pt-BR" onClick={() => onTrocar('pt')}>Português</button>
      <button type="button" aria-pressed={idioma === 'en'} lang="en" onClick={() => onTrocar('en')}>English</button>
    </div>
  )
}

export function Representante({ api }: { api: RepresentanteApi }) {
  const [idioma, setIdioma] = useState<Idioma>(idiomaInicial)
  useEffect(() => usarIdiomaNaTela(idioma), [idioma])
  const [logado, setLogado] = useState(false)
  // M157 item 3: no painel, a troca também vai para o cadastro (com o fuso do aparelho), para os e-mails saírem no idioma dele.
  const trocarIdioma = (i: Idioma) => {
    guardarIdioma(i); setIdioma(i)
    if (logado) void api.salvarIdioma(i, Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo').catch(() => {})
  }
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
      if (r.ok) {
        setNome(r.nome); setSituacao(r.situacao); setLogado(true)
        // Sem escolha guardada neste navegador, o painel abre no idioma do cadastro.
        if (!lerCookieIdioma() && !new URLSearchParams(window.location.search).get('idioma') && r.idioma) setIdioma(r.idioma)
      } else setAviso(r.mensagem)
      setCarregando(false)
    })
    return () => { vivo = false }
  }, [api, recuperacao])

  // A troca de idioma monta a tela de novo (key): o texto em português volta inteiro ao sair do inglês.
  const troca = <TrocaIdioma idioma={idioma} onTrocar={trocarIdioma} />
  let tela: ReactNode
  if (recuperacao) tela = <NovaSenha api={api} token={recuperacao.token} vencido={recuperacao.vencido} onVoltar={(msg) => { setRecuperacao(null); setInfo(msg) }} troca={troca} />
  else if (carregando) tela = <div className="ad-solo"><p role="status" className="ad-mute">Abrindo o seu painel…</p></div>
  else if (nome === null) tela = <Entrada api={api} aviso={aviso} info={info} onEntrou={(n, s) => { setNome(n); setSituacao(s); setInfo(''); setLogado(true) }} troca={troca} />
  else tela = <PainelRepresentante api={api} nome={nome} situacao={situacao} onSair={() => { api.sair(); setNome(null); setAviso(''); setLogado(false) }} troca={troca} />
  return <div key={idioma} className="rp-idioma-raiz">{tela}</div>
}

const Marca = () => <div className="ad-marca"><Monograma fundo="escuro" largura={40} altura={22} /><NomeAtlas fundo="escuro" largura={96} altura={14} /></div>
// Luiz, 13/12/2026: o menu recolhe como o do admin (só os ícones). Luiz, 13/12/2026 (10h31): começa recolhido, como o do admin;
// Luiz, 13/12/2026 (12h48): sempre abre recolhido; aberto vale só até recarregar a página (não guarda mais a escolha).

function Entrada({ api, aviso, info: infoInicial, onEntrou, troca }: { api: RepresentanteApi; aviso: string; info: string; onEntrou: (nome: string, situacao: SituacaoRep) => void; troca?: ReactNode }) {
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
        {troca}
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

function NovaSenha({ api, token, vencido, onVoltar, troca }: { api: RepresentanteApi; token: string; vencido: boolean; onVoltar: (aviso: string) => void; troca?: ReactNode }) {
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
        {troca}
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
export function PainelRepresentante({ api, nome, situacao, onSair, noApp, consulta = false, troca }: { api: RepresentanteApi; nome: string; situacao: SituacaoRep; onSair: () => void; noApp?: { topo: ReactNode }; consulta?: boolean; /** M157: a troca de idioma, no topo, ao lado do sino. */ troca?: ReactNode }) {
  const [aba, setAba] = useState<Aba>('inicio')
  const [p, setP] = useState<PainelDoRepresentante | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    let vivo = true
    api.painel().then((r) => {
      if (!vivo) return
      if (r.ok) setP({ representante: r.representante, clientes: r.clientes, recebimentos: r.recebimentos, faixas: r.faixas, metas: r.metas, modelos: r.modelos }); else setErro(r.mensagem)
    })
    return () => { vivo = false }
  }, [api])
  const primeiroNome = nome.trim().split(/\s+/)[0]
  const [recolhido, setRecolhido] = useState(true)
  const alternarMenu = () => setRecolhido((v) => !v)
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
        {mexe && <div className="rp-topo">{troca}<SinoDeAvisos api={api} p={p} onIr={setAba} /></div>}
        {consulta && <p role="status" className="ad-aviso-msg rp-consulta">{`Só para consulta: você está vendo o painel de ${nome}. Aqui nada muda; quem muda é o próprio representante.`}</p>}
        {situacao === 'suspenso' && <p role="status" aria-label="Sua situação" className="ad-aviso-msg">Você está suspenso: o seu link não recebe vendas novas por enquanto. A sua carteira e os seus recebimentos continuam valendo.</p>}
        {situacao === 'desligado' && <p role="status" aria-label="Sua situação" className="ad-aviso-msg">A sua parceria com o Atlas foi encerrada{p?.representante.desligado_em ? ` em ${dia(p.representante.desligado_em)}` : ''}. Você recebe o que os seus clientes pagaram até esse dia, com o percentual do dia da saída. A indenização da lei dos representantes, quando couber, é paga à parte.</p>}
        {erro && <p role="alert" className="ad-erro">{erro}</p>}
        {!p && !erro && (aba === 'inicio' || aba === 'recebimentos') && <p role="status" className="ad-mute">Carregando a sua carteira…</p>}
        {aba === 'inicio' && <div className="ad-titulo"><h1>Olá, {primeiroNome}</h1><span className="ad-mute">{new Date().toLocaleDateString(localDaTela(), { timeZone: fusoDaTela(), weekday: 'long', day: 'numeric', month: 'long' })}</span></div>}
        {aba === 'inicio' && <Hoje api={api} p={p} podeMexer={situacao !== 'desligado'} onAgenda={() => setAba('agenda')} />}
        {p && aba === 'inicio' && <Inicio p={p} />}
        {p && aba === 'inicio' && <NegociosNoInicio api={api} />}
        {aba === 'agenda' && <Agenda api={api} podeMexer={mexe && situacao === 'ativo'} />}
        {aba === 'propostas' && <Propostas api={api} podeMexer={mexe && situacao !== 'desligado'} />}
        {aba === 'carteira' && <Carteira api={api} p={p} podeMexer={mexe && situacao !== 'desligado'} />}
        {aba === 'anotacoes' && <Anotacoes api={api} podeMexer={mexe && situacao !== 'desligado'} />}
        {aba === 'mapa' && <MapaRepresentante api={api} p={p} />}
        {p && aba === 'recebimentos' && <RecebimentosPainel api={api} p={p} podeMexer={mexe && situacao !== 'desligado'} />}
        {aba === 'analises' && <Analises api={api} p={p} onIr={setAba} />}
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
        <div className="ad-kpi"><span className="ad-kpi-nome">Clientes na carteira</span><span className="ad-kpi-v">{r.clientes.toLocaleString(localDaTela())}</span><span className="ad-mute2">veja cada um na “Carteira”</span></div>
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

