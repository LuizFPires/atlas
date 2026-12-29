import { useEffect, useState, useId } from 'react'
import { AVISO_EMAIL } from '../ui/aviso-email'
import { CampoFalado, Icone } from '../ui'
import { Monograma, NomeAtlas } from '../marca/Marca'
import { juntarFalaEmail } from './compra'
import type { ContaPortal, PerfilPortal, PortalApi } from './portal-api'
import { LinksLegais } from './Legal'
import { MinhasObras } from './Obras'
import { Computadores, NOME, PlanoConta } from './PlanoConta'
import type { PonteStatusObras } from './obras-status'
import './web.css'

/** Portal do cliente (F15) em /conta: login próprio do Atlas (e-mail + código), independente do login do Claude. */
export function Portal({ api, obras, intervaloPagamento }: { api: PortalApi; obras?: PonteStatusObras; /** Testes: espera da diferença paga (ms). */ intervaloPagamento?: number }) {
  const [perfil, setPerfil] = useState<PerfilPortal | null>(null)
  const [carregando, setCarregando] = useState(api.logado())
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    if (!api.logado()) return
    let vivo = true
    api.eu().then((r) => {
      if (!vivo) return
      if (r.ok) setPerfil(r.perfil)
      else setAviso(r.mensagem)
      setCarregando(false)
    })
    return () => { vivo = false }
  }, [api])

  const sair = () => { api.sair(); setPerfil(null); setAviso('') }
  const contaExcluida = () => { setPerfil(null); setAviso('') }
  const rotulo = perfil ? [perfil.nome, perfil.empresa].filter(Boolean).join(' · ') : ''

  return (
    <div className="c">
      <header className="c-topo">
        <Monograma fundo="escuro" largura={40} altura={22} /><NomeAtlas fundo="escuro" largura={96} altura={14} />
        <span>atlas-ia.app.br/conta</span>
        {perfil && <span className="p-quem">{rotulo}</span>}
        {perfil && <button type="button" className="p-sair" onClick={sair}>Sair</button>}
      </header>
      {carregando ? (
        <main className="p-main"><p className="c-lead" role="status">Abrindo a sua conta…</p></main>
      ) : perfil ? (
        <Conta api={api} obras={obras} onExcluida={contaExcluida} intervaloPagamento={intervaloPagamento} />
      ) : (
        <Entrada api={api} aviso={aviso} onEntrou={(p) => setPerfil(p)} />
      )}
    </div>
  )
}

export function Entrada({ api, aviso, onEntrou }: { api: PortalApi; aviso: string; onEntrou: (p: PerfilPortal) => void }) {
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [etapa, setEtapa] = useState<'email' | 'codigo'>('email')
  const [erro, setErro] = useState(aviso)
  const [ocupado, setOcupado] = useState(false)

  const pedir = async (ev: React.FormEvent) => {
    ev.preventDefault()
    setErro(''); setOcupado(true)
    const r = await api.pedirCodigoLogin(email)
    setOcupado(false)
    if (r.ok) setEtapa('codigo')
    else setErro(r.mensagem)
  }
  const confirmar = async (ev: React.FormEvent) => {
    ev.preventDefault()
    setErro(''); setOcupado(true)
    const r = await api.entrar(email, codigo)
    if (!r.ok) { setOcupado(false); setErro(r.mensagem); return }
    const eu = await api.eu()
    setOcupado(false)
    if (eu.ok) onEntrou(eu.perfil)
    else { api.sair(); setErro(eu.mensagem) }
  }

  return (
    <main className="p-entrada">
      <form className="c-form p-form" onSubmit={etapa === 'email' ? pedir : confirmar} noValidate>
        <span className="c-ok"><Icone nome="check" tamanho={26} /></span>
        <h1>Entrar na minha conta</h1>
        {etapa === 'email' ? (
          <>
            <p className="c-lead">Use o e-mail que você usou na compra. A gente manda um código para ele. Não precisa de senha.</p>
            <CampoFalado rotulo="Qual o seu e-mail?" type="email" autoComplete="email" valor={email} onChange={setEmail} placeholder="voce@suaempresa.com.br" juntar={juntarFalaEmail} />
          </>
        ) : (
          <>
            <p className="c-lead">Mandamos um código para o seu e-mail. Digite os números aqui. Ele vale por alguns minutos.</p>
            <p className="aviso-email">{AVISO_EMAIL}</p>
            <CampoFalado rotulo="Código que chegou no e-mail" valor={codigo} onChange={(v) => setCodigo(v.replace(/[^\d\s]/g, ''))} placeholder="Os números do e-mail" autoComplete="one-time-code" />
          </>
        )}
        {erro && <p role="alert" className="v-erro">{erro}</p>}
        <button type="submit" className="v-acao" disabled={ocupado}>
          {ocupado ? 'Um instante…' : etapa === 'email' ? <>Receber o código <Icone nome="seta" /></> : <>Entrar <Icone nome="seta" /></>}
        </button>
        {etapa === 'codigo' && (
          <button type="button" className="p-link" onClick={() => { setEtapa('email'); setCodigo(''); setErro('') }}>Usar outro e-mail ou pedir um novo código</button>
        )}
        <span className="c-mute" style={{ fontSize: 13, lineHeight: 1.5 }}>Esta conta é só sua: ela mostra apenas a sua licença e os seus pagamentos. Qualquer dúvida, a Ajuda do Atlas te guia.</span>
      </form>
    </main>
  )
}

const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '')
const dinheiro = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const STATUS_LICENCA = {
  ativa: 'Ativa',
  atrasada: 'Pagamento atrasado',
  pausada: 'Pausada',
  cancelada: 'Cancelada',
} as const
const STATUS_PAGAMENTO = { pago: 'Pago', pendente: 'Aguardando', falhou: 'Não passou', estornado: 'Devolvido' } as const

/** Tela principal (F15): licença, computador com a licença e pagamentos. Tudo vem do servidor, já escopado pelo login. */
function Conta({ api, obras, onExcluida, intervaloPagamento }: { api: PortalApi; obras?: PonteStatusObras; onExcluida: () => void; intervaloPagamento?: number }) {
  const [conta, setConta] = useState<ContaPortal | null>(null)
  const [erro, setErro] = useState('')
  const [fora, setFora] = useState(false)

  const recarregar = async () => {
    const r = await api.conta()
    if (r.ok) { setConta(r.conta); setErro('') } else { setErro(r.mensagem); setFora(!api.logado()) }
  }
  useEffect(() => {
    let vivo = true
    api.conta().then((r) => {
      if (!vivo) return
      if (r.ok) setConta(r.conta); else { setErro(r.mensagem); setFora(!api.logado()) }
    })
    return () => { vivo = false }
  }, [api])

  if (fora) return <main className="p-main"><p role="alert" className="v-erro">{erro} Atualize a página para entrar de novo.</p></main>
  if (!conta) return <main className="p-main">{erro ? <p role="alert" className="v-erro">{erro}</p> : <p className="c-lead" role="status">Abrindo a sua conta…</p>}</main>
  return <ContaTela api={api} obras={obras} conta={conta} erro={erro} recarregar={recarregar} onExcluida={onExcluida} intervaloPagamento={intervaloPagamento} />
}

function ContaTela({ api, obras, conta, erro, recarregar, onExcluida, intervaloPagamento }: { api: PortalApi; obras?: PonteStatusObras; conta: ContaPortal; erro: string; recarregar: () => Promise<void>; onExcluida: () => void; intervaloPagamento?: number }) {
  const { licenca: l } = conta
  const [msgPag, setMsgPag] = useState('')
  const mudarPagamento = async () => {
    setMsgPag('')
    const r = await api.formaPagamento()
    if (r.ok) window.location.assign(r.url)
    else setMsgPag(r.mensagem)
  }
  const ativa = l.status === 'ativa'
  const varios = (conta.plano?.computadores ?? 1) > 1
  return (
    <main className="p-main">
      <h1>Minha conta</h1>
      {erro && <p role="alert" className="v-erro">{erro}</p>}
      {obras && <MinhasObras ponte={obras} />}
      <div className="p-grade">
        <section className="p-card" aria-labelledby="p-lic">
          <span className="v-mono p-rotulo" id="p-lic">Licença</span>
          <span className={`p-selo${ativa ? '' : ' p-selo--aviso'}`}>● {STATUS_LICENCA[l.status]}</span>
          {l.comprada_em && <span className="c-mute">Implantação paga em {dia(l.comprada_em)}</span>}
          {l.cortesia ? <span className="c-mute">Cortesia: você não paga nada</span> : conta.plano
            ? <span className="c-mute">Plano {NOME[conta.plano.plano]}: <b className="p-forte">{dinheiro(conta.plano.valor)}{conta.plano.ciclo === 'anual' ? '/ano' : '/mês'}</b></span>
            : <span className="c-mute">Manutenção: <b className="p-forte">{dinheiro(l.mensalidade_valor)}/mês</b></span>}
          {l.mensalidade_encerra_em ? (
            <span className="c-mute">Mensalidade cancelada. Sua licença vale até <b className="p-forte">{dia(l.mensalidade_encerra_em)}</b>.</span>
          ) : l.proxima_cobranca_em ? (
            <span className="c-mute">Próxima cobrança: {dia(l.proxima_cobranca_em)}</span>
          ) : null}
          {l.pode_mudar_pagamento && <button type="button" className="p-link p-fim" onClick={mudarPagamento}>Trocar forma de pagamento</button>}
          {msgPag && <span role="alert" className="v-erro">{msgPag}</span>}
        </section>

        <section className="p-card p-larga" aria-labelledby="p-pc">
          <span className="v-mono p-rotulo" id="p-pc">{varios ? 'Computadores com a licença' : 'Computador com a licença'}</span>
          {varios ? <Computadores api={api} conta={conta} recarregar={recarregar} /> : <Computador api={api} conta={conta} recarregar={recarregar} />}
        </section>
      </div>
      <PlanoConta api={api} conta={conta} recarregar={recarregar} intervaloPagamento={intervaloPagamento} />

      <section className="p-card" aria-labelledby="p-pg">
        <span className="v-mono p-rotulo" id="p-pg">Pagamentos</span>
        {conta.pagamentos.length === 0 && <p className="c-mute p-p">Ainda não há pagamentos por aqui.</p>}
        {/* Luiz, 08/12/2026: só os últimos 6, com etiqueta colorida (o servidor manda do mais novo para o mais velho). */}
        {conta.pagamentos.slice(0, 6).map((p, i) => (
          <div className="p-pag" key={i}>
            <span className="p-pag-data">{dia(p.data)}</span>
            <span className="p-pag-desc">{p.descricao}</span>
            <b>{dinheiro(p.valor)}</b>
            <span className={`p-pag-st${p.status === 'pago' ? '' : p.status === 'falhou' ? ' p-pag-st--erro' : p.status === 'pendente' ? ' p-pag-st--espera' : ' p-pag-st--mute'}`}>{STATUS_PAGAMENTO[p.status]}</span>
          </div>
        ))}
        {l.proxima_cobranca_em && !l.mensalidade_encerra_em && (
          <div className="p-pag">
            <span className="p-pag-data">{dia(l.proxima_cobranca_em)}</span>
            <span className="p-pag-desc">{conta.plano ? `Plano ${NOME[conta.plano.plano]} ${conta.plano.ciclo}` : 'Manutenção mensal'}</span>
            <b>{dinheiro(conta.plano?.valor ?? l.mensalidade_valor)}</b>
            <span className="p-pag-st p-pag-st--mute">Agendado</span>
          </div>
        )}
      </section>
      <Cancelamentos api={api} conta={conta} recarregar={recarregar} />
      <ExcluirConta api={api} conta={conta} onExcluida={onExcluida} />
      <span className="c-mute v-rodape-links" style={{ fontSize: 13, margin: 0 }}><LinksLegais /></span>
    </main>
  )
}

/** Ícones de traço das bolinhas do cancelamento (nunca emoji). */
const TRACOS_CANCELAR = {
  volta: <><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 5v4h4" /></>,
  pasta: <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />,
  trava: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></>,
  pausa: <><circle cx="12" cy="12" r="8.5" /><path d="M10 9v6M14 9v6" /></>,
  seta: <><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></>,
  cal: <><rect x="4" y="5.5" width="16" height="14" rx="2" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
  globo: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17" /></>,
}
function ItemCancelar({ icone, titulo, children }: { icone: keyof typeof TRACOS_CANCELAR; titulo: string; children: React.ReactNode }) {
  return (
    <div className="p-cn-item">
      <span className="p-cn-bola" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{TRACOS_CANCELAR[icone]}</svg></span>
      <div><b>{titulo}</b><p className="c-mute">{children}</p></div>
    </div>
  )
}

/** Cancelar compra (7 dias) e cancelar a assinatura (sem fidelidade). Protótipo aprovado pelo Luiz em 04/12/2026: a confirmação
 *  diz o que acontece com o que o cliente construiu, não pergunta o motivo e pede o e-mail da conta. */
function Cancelamentos({ api, conta, recarregar }: { api: PortalApi; conta: ContaPortal; recarregar: () => Promise<void> }) {
  const { licenca: l } = conta
  const [pedindo, setPedindo] = useState<'compra' | 'mensalidade' | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState('')
  const [email, setEmail] = useState('')
  const idEmail = useId()

  if (l.status === 'cancelada' && !feito) {
    return <section className="p-card" aria-labelledby="p-cn"><span className="v-mono p-rotulo" id="p-cn">Cancelamento</span><p className="p-p c-mute">Essa licença está cancelada. O que você construiu continua seu, na pasta Atlas › Obras do seu computador e no seu GitHub. Para continuar de onde parou, é só assinar de novo.</p></section>
  }
  if (!l.pode_cancelar_compra && !l.pode_cancelar_mensalidade && !feito) return null

  const abrir = (qual: 'compra' | 'mensalidade') => { setPedindo(qual); setErro(''); setEmail('') }
  const confirmar = async () => {
    if (!pedindo) return
    setErro('')
    const digitado = email.trim().toLowerCase()
    if (digitado !== conta.perfil.email.trim().toLowerCase()) return setErro('O e-mail digitado não é o desta conta. Confira e digite de novo.')
    setOcupado(true)
    const escrito = ' Mandamos um e-mail com tudo isto por escrito.'
    if (pedindo === 'compra') {
      const r = await api.cancelarCompra(digitado)
      setOcupado(false)
      if (!r.ok) return setErro(r.mensagem)
      setFeito(`Compra cancelada. Devolvemos o que você pagou, na mesma forma de pagamento. O estorno pode levar alguns dias para aparecer na fatura ou no extrato. O que você construiu continua seu, na pasta Atlas › Obras do seu computador e no seu GitHub.${escrito}`)
    } else {
      const r = await api.cancelarMensalidade(digitado)
      setOcupado(false)
      if (!r.ok) return setErro(r.mensagem)
      setFeito(`Assinatura cancelada. Não vamos cobrar mais. Sua licença continua valendo até ${dia(r.encerra_em)}. O que você construiu continua seu, e você pode voltar quando quiser.${escrito}`)
    }
    setPedindo(null)
    void recarregar()
  }
  const ate = dia(l.proxima_cobranca_em)
  const titulo = pedindo === 'compra' ? 'Desistir da compra' : 'Cancelar a assinatura'

  return (
    <section className="p-card" aria-labelledby="p-cn">
      <span className="v-mono p-rotulo" id="p-cn">Cancelamento</span>
      {feito && <p className="p-liberada" role="status">{feito}</p>}
      {l.pode_cancelar_compra && !feito && pedindo !== 'compra' && (
        <div className="p-cancela">
          <div className="p-cancela-txt">
            <b>Desistir da compra</b>
            <span className="c-mute">Você tem 7 dias para desistir, sem dar explicação (Código de Defesa do Consumidor, art. 49). Prazo até {dia(l.arrependimento_ate)}. Devolvemos tudo o que você pagou.</span>
          </div>
          <button type="button" className="p-botao p-botao--perigo" onClick={() => abrir('compra')}>Cancelar a compra</button>
        </div>
      )}
      {l.pode_cancelar_mensalidade && !feito && pedindo !== 'mensalidade' && (
        <div className="p-cancela">
          <div className="p-cancela-txt">
            <b>Cancelar a assinatura</b>
            <span className="c-mute">Sem fidelidade e sem multa, quando você quiser. Paramos de cobrar e a licença vale até o fim do período que você já pagou. As suas obras continuam sendo suas, no seu GitHub.</span>
          </div>
          <button type="button" className="p-botao" onClick={() => abrir('mensalidade')}>Cancelar a assinatura</button>
        </div>
      )}
      {pedindo && (
        <div className="p-confirma p-cn" role="alertdialog" aria-label={titulo}>
          <b className="p-cn-titulo">{titulo}</b>
          <span className="c-mute">{pedindo === 'compra' ? 'Você pode desistir quando quiser, sem explicar por quê. Veja o que acontece:' : 'Sem multa e sem fidelidade. Você pode cancelar quando quiser, sem explicar por quê. Veja o que acontece:'}</span>
          <div className="p-cn-lista">
            {pedindo === 'compra' ? <>
              <ItemCancelar icone="volta" titulo="O dinheiro volta inteiro">Devolvemos tudo o que você pagou, na mesma forma de pagamento.</ItemCancelar>
              <ItemCancelar icone="pasta" titulo="O que você construiu é seu">Os arquivos ficam no seu computador, na pasta <b>Atlas › Obras</b>, e no seu GitHub. Ninguém apaga.</ItemCancelar>
              <ItemCancelar icone="trava" titulo="Ele não vai para o ar">A publicação só libera a partir do 8º dia, com a assinatura paga. Desistindo agora, o sistema fica guardado, sem publicar.</ItemCancelar>
              <ItemCancelar icone="pausa" titulo="O Atlas para de construir agora">No seu computador, o Atlas deixa de construir e de ajustar o seu sistema.</ItemCancelar>
              <ItemCancelar icone="seta" titulo="Dá para voltar quando quiser">Assinou de novo, continua de onde parou: ajustes, melhorias e a publicação.</ItemCancelar>
            </> : <>
              <ItemCancelar icone="cal" titulo="A cobrança para">{ate ? <>Você usa o Atlas até <b>{ate}</b>, o fim do período que já pagou. Depois disso não cobramos mais nada.</> : 'Não cobramos mais nada. Você usa o Atlas até o fim do período que já pagou.'}</ItemCancelar>
              <ItemCancelar icone="pasta" titulo="O que você construiu é seu">Os arquivos ficam no seu computador, na pasta <b>Atlas › Obras</b>, e no seu GitHub. Ninguém apaga.</ItemCancelar>
              <ItemCancelar icone="globo" titulo="O que já está no ar continua no ar">Os seus clientes seguem usando. A sua área de dono mostra um aviso e, 30 dias depois do fim, fica só para consulta.</ItemCancelar>
              <ItemCancelar icone="pausa" titulo="O Atlas para de construir">{ate ? `Depois de ${ate}, não dá para ajustar, melhorar nem publicar coisa nova.` : 'Depois do fim do período pago, não dá para ajustar, melhorar nem publicar coisa nova.'}</ItemCancelar>
              <ItemCancelar icone="seta" titulo="Dá para voltar quando quiser">Assinou de novo, continua de onde parou: ajustes, melhorias e publicações.</ItemCancelar>
            </>}
          </div>
          <div className="p-cn-confirmar">
            <span className="v-mono p-rotulo">Para confirmar</span>
            <label htmlFor={idEmail}><b>Digite o e-mail da sua conta</b></label>
            <input id={idEmail} className="p-cn-campo" type="email" autoComplete="email" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@suaempresa.com.br" />
            <span className="c-mute">É só para ter certeza de que é você. Não perguntamos o motivo.</span>
            {erro && <span role="alert" className="v-erro">{erro}</span>}
            <button type="button" className="p-botao p-botao--perigo p-cn-botao" disabled={ocupado} onClick={confirmar}>{ocupado ? 'Um instante…' : titulo}</button>
            <button type="button" className="v-acao p-cn-botao" onClick={() => setPedindo(null)}>Não quero cancelar: voltar</button>
          </div>
          <span className="c-mute p-cn-nota">Depois de confirmar, você recebe um e-mail com tudo isto por escrito.</span>
        </div>
      )}
      {!pedindo && erro && <span role="alert" className="v-erro">{erro}</span>}
    </section>
  )
}

/** Troca de computador por e-mail + código: não precisa da máquina antiga (roubo, perda, quebra). 1 troca a cada 7 dias. */
function Computador({ api, conta, recarregar }: { api: PortalApi; conta: ContaPortal; recarregar: () => Promise<void> }) {
  const [etapa, setEtapa] = useState<'inicio' | 'codigo' | 'pronto'>('inicio')
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [email, setEmail] = useState('')
  const [proxima, setProxima] = useState<string | null>(null)
  const [reenviado, setReenviado] = useState(false)

  const pedir = async () => {
    setErro(''); setOcupado(true)
    const r = await api.pedirCodigoTroca()
    setOcupado(false)
    if (r.ok) { setEmail(r.enviado_para); setEtapa('codigo') } else setErro(r.mensagem)
  }
  const desativar = async (ev: React.FormEvent) => {
    ev.preventDefault()
    setErro(''); setOcupado(true)
    const r = await api.desativarComputador(codigo)
    setOcupado(false)
    if (!r.ok) return setErro(r.mensagem)
    setEmail(r.enviado_para); setProxima(r.proxima_troca_em); setEtapa('pronto'); setCodigo('')
    void recarregar()
  }
  const reenviar = async () => {
    setErro(''); setOcupado(true)
    const r = await api.reenviarAcesso()
    setOcupado(false)
    if (r.ok) { setEmail(r.enviado_para); setReenviado(true) } else setErro(r.mensagem)
  }

  if (etapa === 'pronto' || (!conta.computador && conta.licenca.status !== 'cancelada')) {
    return (
      <>
        <div className="p-liberada" role="status">
          <b>Licença liberada.</b>
          <span>
            {reenviado || etapa === 'pronto'
              ? <>Mandamos um novo link de instalação para <b>{email || conta.perfil.email}</b>. Abra no computador novo. As suas obras continuam no seu GitHub e voltam lá sozinhas.</>
              : <>Nenhum computador está com a licença agora. Abra o link de instalação que mandamos para o seu e-mail no computador novo.</>}
          </span>
          {(proxima ?? conta.troca.proxima_troca_em) && <small className="c-mute">Próxima troca possível a partir de {dia(proxima ?? conta.troca.proxima_troca_em)}.</small>}
        </div>
        <button type="button" className="p-link" disabled={ocupado} onClick={reenviar}>Não chegou? Enviar o acesso de novo</button>
        {erro && <span role="alert" className="v-erro">{erro}</span>}
      </>
    )
  }
  if (!conta.computador) return <p className="c-mute p-p">Nenhum computador está com a licença agora.</p>
  const bloqueada = !conta.troca.pode_agora
  return (
    <>
      <div className="p-pc">
        <span className="p-pc-icone"><Icone nome="computador" tamanho={26} /></span>
        <div className="p-pc-txt"><b>Seu computador</b><span className="c-mute">Ativado em {dia(conta.computador.ativado_em)}</span></div>
        {etapa === 'inicio' && (
          <button type="button" className="p-botao p-pc-acao" disabled={bloqueada || ocupado} onClick={pedir}>Desativar este computador</button>
        )}
      </div>
      <span className="c-mute p-p">Trocou de computador, ele foi roubado ou estragou? Desative aqui e ative no novo pelo e-mail. Não precisa do computador antigo.</span>
      {bloqueada && <span className="c-mute p-p" role="status">Você já trocou há pouco. Só dá para trocar 1 vez a cada 7 dias: próxima troca possível a partir de {dia(conta.troca.proxima_troca_em)}.</span>}
      {etapa === 'codigo' && (
        <form className="p-troca" onSubmit={desativar} noValidate>
          <p className="p-p">Mandamos um código para <b>{email}</b>. Digite aqui para confirmar que é você.</p>
          <p className="aviso-email">{AVISO_EMAIL}</p>
          <CampoFalado rotulo="Código que chegou no e-mail" valor={codigo} onChange={(v) => setCodigo(v.replace(/[^\d\s]/g, ''))} placeholder="Os números do e-mail" autoComplete="one-time-code" />
          <div className="p-linha">
            <button type="submit" className="v-acao v-acao--pequeno" disabled={ocupado}>{ocupado ? 'Um instante…' : 'Desativar e liberar a licença'}</button>
            <button type="button" className="p-link" onClick={() => { setEtapa('inicio'); setCodigo(''); setErro('') }}>Agora não</button>
          </div>
        </form>
      )}
      {erro && <span role="alert" className="v-erro">{erro}</span>}
    </>
  )
}

/** Direito de apagar os dados (LGPD art. 18, VI). Irreversível, por isso diz o que some e o que fica, e pede confirmação. */
function ExcluirConta({ api, conta, onExcluida }: { api: PortalApi; conta: ContaPortal; onExcluida: () => void }) {
  const [pedindo, setPedindo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState(false)

  const excluir = async () => {
    setErro(''); setOcupado(true)
    const r = await api.excluirConta()
    setOcupado(false)
    if (r.ok) setFeito(true)
    else setErro(r.mensagem)
  }

  if (feito) {
    return (
      <section className="p-card" aria-labelledby="p-ex" role="status">
        <span className="v-mono p-rotulo" id="p-ex">Conta excluída</span>
        <p className="p-liberada">Pronto. A sua conta foi excluída e os seus dados pessoais foram apagados. Você já pode fechar esta página.</p>
        <button type="button" className="p-link" onClick={onExcluida}>Fechar</button>
      </section>
    )
  }
  return (
    <section className="p-card" aria-labelledby="p-ex">
      <span className="v-mono p-rotulo" id="p-ex">Seus dados</span>
      <div className="p-cancela">
        <div className="p-cancela-txt">
          <b>Excluir minha conta</b>
          <span className="c-mute">Apaga os seus dados pessoais do Atlas. Isso não pode ser desfeito.</span>
        </div>
        {!pedindo && <button type="button" className="p-botao p-botao--perigo" onClick={() => { setPedindo(true); setErro('') }}>Excluir minha conta</button>}
      </div>
      {pedindo && (
        <div className="p-confirma" role="alertdialog" aria-label="Confirmar exclusão da conta">
          <b>Tem certeza que quer excluir a sua conta, {conta.perfil.nome.split(' ')[0]}?</b>
          <span className="c-mute">O que será apagado, para sempre: o seu nome, o nome da empresa, o seu e-mail e as respostas do cadastro; o vínculo com o computador; e o seu login do Atlas.</span>
          <span className="c-mute">A licença é encerrada agora{conta.licenca.mensalidade_ativa ? ' e a mensalidade deixa de ser cobrada' : ''}, e o Atlas deixa de construir obras. Isso não devolve nenhum pagamento (para desistir da compra, use Cancelar a compra, se ainda estiver no prazo de 7 dias).</span>
          <span className="c-mute">O que a lei manda guardar fica, sem o seu nome: os valores e as datas dos pagamentos, para fins fiscais. As suas obras continuam sendo suas, no seu GitHub.</span>
          <div className="p-linha">
            <button type="button" className="p-botao p-botao--perigo" disabled={ocupado} onClick={excluir}>{ocupado ? 'Um instante…' : 'Sim, excluir tudo'}</button>
            <button type="button" className="p-link" disabled={ocupado} onClick={() => setPedindo(false)}>Não, voltar</button>
          </div>
        </div>
      )}
      {erro && <span role="alert" className="v-erro">{erro}</span>}
    </section>
  )
}
