import { CampoChave } from './CampoChave'
import { useEffect, useRef, useState } from 'react'
import { Esperando } from '../ui/Progresso'
import { Botao, Icone } from '../ui'
import { textoDaTrava, comMotivo } from './explicar-trava'
import { palavras } from './plataforma'
import { paginaDoCodigo, paginaSupabase } from './ligar-passo'
import { EntrarSupabase, PassoSupabase, PlanoB, ValidadeCodigo } from './LigarContas'
import type { Retangulo } from './ponte-navegador'
import { PASSO_ORGANIZACAO_SUPABASE, passoAtivacaoPagamento, lerChaveFly, textoChaveFly, chaveVercelValida, chavePagamentoDe, type ContaLigavel, type Gateway, type PonteLigarContas } from './ponte-ligar-contas'
import './ligar-contas.css'

/**
 * Ligar a conta a este computador LOGO DEPOIS de criá-la, na mesma tela (Luiz, 29/11/2026: "cria e liga o GitHub, depois cria e
 * liga o Supabase… fica menos confuso"). Mesmo caminho da tela "Ligar as contas" (PonteLigarContas): GitHub e Vercel por código,
 * Supabase pela chave. O site usado é o mesmo aberto ao lado.
 */
export function LigarAqui({ ponte, conta, nome, onde, urlSite, siteVazio = false, onLigado, onEstado, sondagemMs = 3000, usuario = null, comecar = false }: {
  ponte: PonteLigarContas
  /** 'fly' (29/11/2026): cartão e chave, no mesmo site ao lado. */
  conta: ContaLigavel | 'fly' | Gateway
  /** "o GitHub", "o Supabase", "a Vercel", "o Fly.io". */
  nome: string
  onde: () => Retangulo
  urlSite: string
  /** O site ao lado abriu em branco. */
  siteVazio?: boolean
  onLigado: (usuario: string | null) => void
  /** Para a tela saber onde está a ação (o botão aqui ou o site ao lado) e acender a borda certa. */
  onEstado?: (e: 'pendente' | 'esperando' | 'erro') => void
  sondagemMs?: number
  /** A conta certa (o dono do repositório da obra): a tela diz o nome e avisa se a pessoa entrar com outra. */
  usuario?: string | null
  /** Já começa: pede o código e abre o site, sem mais um botão. */
  comecar?: boolean
}) {
  const [outra, setOutra] = useState<string | null>(null)
  const [estado, setEstado] = useState<'pendente' | 'esperando' | 'erro'>('pendente')
  const [codigo, setCodigo] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [desde, setDesde] = useState<number | null>(null)
  const [chave, setChave] = useState('')
  const [aviso, setAviso] = useState('')
  // Chave ligada, conta do gateway ainda sem aprovação: diz o que falta e só segue quando a pessoa leu (21/12/2026).
  const [faltaAtivar, setFaltaAtivar] = useState('')
  const [testando, setTestando] = useState(false)
  const [colarChave, setColarChave] = useState(false)
  // Fly.io: primeiro o cartão (o site pede), depois a chave.
  const [etapaFly, setEtapaFly] = useState<'cartao' | 'chave'>('cartao')
  useEffect(() => { onEstado?.(estado) }, [estado, onEstado])
  // Vercel por chave (Luiz, 11/12/2026): a mesma chave serve ao computador e à nuvem do GitHub.
  const vercelPorChave = conta === 'hosp' && !!(ponte.abrirVercel && ponte.chaveVercel)

  // Código: confere de tempos em tempos se a pessoa já confirmou no site.
  useEffect(() => {
    if (estado !== 'esperando' || vercelPorChave || conta === 'supabase' || conta === 'fly' || conta === 'asaas' || conta === 'stripe') return
    const t = setInterval(() => {
      void ponte.estado(conta).then(async (e) => {
        if (e === 'ligado') { const s = await ponte.situacao().catch(() => null)
          const entrou = s?.[conta].usuario ?? null
          if (usuario && entrou && entrou.toLowerCase() !== usuario.toLowerCase()) { setOutra(entrou); setEstado('pendente') } else onLigado(entrou) }
        else if (e === 'erro') setEstado('erro')
      }, () => {})
    }, sondagemMs)
    return () => clearInterval(t)
  }, [estado, conta, ponte, sondagemMs, onLigado, usuario, vercelPorChave])
  useEffect(() => () => { if (conta !== 'fly' && conta !== 'asaas' && conta !== 'stripe') void ponte.cancelar(conta).catch(() => {}) }, [ponte, conta])

  const ligar = async () => {
    setAviso(''); setOutra(null)
    setEstado('esperando')
    setDesde(Date.now())
    if (conta === 'supabase') { setColarChave(false); try { await (ponte.supabaseEntrar ? ponte.supabaseEntrar(onde()) : ponte.abrirChaves(onde())) } catch { /* o plano B resolve */ } return }
    if (conta === 'asaas' || conta === 'stripe') { try { await ponte.abrirPagamento?.(conta, onde()) } catch { /* o plano B resolve */ } return }
    if (conta === 'hosp' && ponte.abrirVercel && ponte.chaveVercel) { setChave(''); try { await ponte.abrirVercel(onde()) } catch { /* o plano B resolve */ } return }
    if (conta === 'fly') { setEtapaFly('cartao'); try { await ponte.abrirFly?.('cartao', onde()) } catch { /* o plano B resolve */ } return }
    setCodigo(null)
    try {
      const r = await ponte.ligar(conta, onde())
      let ok = false
      try { await navigator.clipboard?.writeText(r.codigo); ok = true } catch { /* a pessoa copia da tela */ }
      setCodigo(r.codigo); setCopiado(ok)
    } catch (e) { setEstado('erro'); setAviso(comMotivo(e, 'Não consegui começar a ligação agora. Confira a internet e tente de novo.')) }
  }

  const ligarRef = useRef(ligar)
  useEffect(() => { ligarRef.current = ligar })
  useEffect(() => {
    if (!comecar) return
    const t = setTimeout(() => { void ligarRef.current() }, 0) // depois de a área do site existir na tela
    return () => clearTimeout(t)
  }, [comecar])

  const pagina = paginaDoCodigo(conta, urlSite)
  const abrirCodigo = () => { if (conta === 'github' || conta === 'hosp') void ponte.abrirCodigo?.(conta, onde()).catch(() => {}) }

  // O endereço certo à vista (Luiz, 27/12/2026: "como o Igor saberia que tinha que acessar esse site?"), com o código copiado de novo.
  const enderecoCodigo = conta === 'hosp' ? 'vercel.com/device' : 'github.com/login/device'
  const abrirFora = () => {
    if (codigo) void navigator.clipboard?.writeText(codigo).then(() => setCopiado(true), () => {})
    void ponte.siteFora(conta).catch(() => {})
  }

  const enviarChave = async () => {
    setAviso(''); setTestando(true)
    try {
      const r = await ponte.chaveSupabase(chave)
      if (r.ok && r.semOrganizacao) setAviso(PASSO_ORGANIZACAO_SUPABASE)
      else if (r.ok) { setChave(''); onLigado(null) }
      else setAviso(r.motivo === 'formato'
        ? 'Essa não parece a chave. A chave do Supabase começa com sbp_ e tem 44 letras e números. Copie de novo pelo botão de copiar do site.'
        : r.motivo === 'sem-internet'
          ? 'Não consegui falar com o Supabase agora para conferir a chave (a chave pode estar certa). Confira a internet e toque em Pronto de novo.'
          : 'O Supabase não aceitou esta chave. Gere outra no site (Generate new token) e cole de novo.')
    } catch (e) { setAviso(textoDaTrava(e, 'Não consegui conferir a chave.')) } finally { setTestando(false) }
  }

  const enviarChaveVercel = async () => {
    setAviso('')
    const t = chave.trim()
    if (!chaveVercelValida(t)) { setAviso('Essa não parece a chave da Vercel. Ela é um código comprido de letras e números. Copie de novo pelo botão Copy do site.'); return }
    setTestando(true)
    try {
      const r = await ponte.chaveVercel!(t)
      if (r.ok) { setChave(''); onLigado(r.usuario ?? null) }
      else setAviso(r.motivo === 'sem-internet'
        ? 'Não consegui falar com a Vercel agora para conferir a chave (a chave pode estar certa). Confira a internet e toque em Pronto de novo.'
        : r.motivo === 'formato' ? 'Essa não parece a chave da Vercel. Copie de novo pelo botão Copy do site.'
          : 'A Vercel não aceitou esta chave. Crie outra no site (Create Token) e cole de novo.')
    } catch (e) { setAviso(textoDaTrava(e, 'Não consegui conferir a chave.')) } finally { setTestando(false) }
  }

  const irParaChaveFly = () => { setAviso(''); setEtapaFly('chave'); void ponte.abrirFly?.('chave', onde()).catch(() => {}) }
  const enviarChaveFly = async () => {
    setAviso('')
    const lida = lerChaveFly(chave)
    // Errou: o campo fica limpo, para a próxima colagem não se juntar com esta.
    if ('erro' in lida) { setChave(''); setAviso(textoChaveFly(lida.erro)); return }
    const t = lida.chave
    setTestando(true)
    try {
      const r = await ponte.chaveFly!(t)
      if (r.ok && r.semCartao) {
        // A chave fica no campo: depois do cartão é só tocar em Pronto de novo.
        setEtapaFly('cartao'); void ponte.abrirFly?.('cartao', onde()).catch(() => {})
        setAviso('A chave está certa, mas o Fly.io ainda não mostra um cartão na sua conta, e sem ele o robô do sistema não sobe. Coloque o cartão no site ao lado, toque em Já coloquei o cartão e depois em Pronto de novo (a chave continua no campo).')
      } else if (r.ok) { setChave(''); onLigado(null) }
      else setAviso(r.motivo === 'sem-internet'
        ? 'Não consegui falar com o Fly.io agora para conferir a chave (a chave pode estar certa). Confira a internet e toque em Pronto de novo.'
        : r.motivo === 'formato' ? 'Essa não parece a chave do Fly.io. Copie de novo pelo botão de copiar do site.'
          : 'O Fly.io não aceitou esta chave. Crie outra no site (Create token) e cole de novo.')
    } catch (e) { setAviso(textoDaTrava(e, 'Não consegui conferir a chave.')) } finally { setTestando(false) }
  }

  const enviarChavePagamento = async () => {
    setAviso('')
    const t = chave.trim()
    const k = chavePagamentoDe(t)
    const nomeG = conta === 'stripe' ? 'Stripe' : 'Asaas'
    if (!k || k.gateway !== conta) { setAviso(conta === 'stripe' ? 'Essa não parece a chave secreta do Stripe. Ela começa com sk_ e é bem comprida. Copie de novo no site.' : 'Essa não parece a chave do Asaas. Ela começa com $aact_ e é bem comprida. Copie de novo no site.'); return }
    setTestando(true)
    try {
      const r = await ponte.chavePagamento!(t)
      if (r.ok && r.ativacao === 'pendente') { setChave(''); setFaltaAtivar(passoAtivacaoPagamento(r.gateway)) }
      else if (r.ok) { setChave(''); onLigado(null) }
      else setAviso(r.motivo === 'sem-internet' ? `Não consegui falar com o ${nomeG} agora para conferir a chave (a chave pode estar certa). Confira a internet e toque em Pronto de novo.` : r.motivo === 'formato' ? `Essa não parece a chave do ${nomeG}. Copie de novo no site.` : `O ${nomeG} não aceitou esta chave. Gere uma nova no site e cole de novo.`)
    } catch (e) { setAviso(textoDaTrava(e, 'Não consegui conferir a chave.')) } finally { setTestando(false) }
  }

  return (
    <section className="at-claude__passo at-contas__ligar" aria-label={`Ligar ${nome} a este computador`}>
      {/* Mesmo jeito dos passos de criar (Luiz, 29/11/2026: "um padrão único para todas as etapas"). */}
      <div className="at-claude__prog"><span className="at-claude__prog-n">ÚLTIMO PASSO · LIGAR</span><span className="at-contas__selo at-contas__selo--voce">VOCÊ</span></div>
      {usuario && <div className="at-ligar__conta"><span>CONTA DO GITHUB DESTA OBRA</span><b>{usuario}</b></div>}
      {outra && usuario ? (
        <>
          <p className="at-ativ__erro" role="alert">{`Você entrou com a conta ${outra}, mas esta obra está guardada na conta ${usuario}.`}</p>
          <span className="at-ativ__txt">Antes de tentar de novo, saia da outra conta no site do GitHub: toque na sua foto e em Sign out (Sair).</span>
          <Botao className="at-contas__chama" onClick={() => void ligar()}>Entrar com a conta certa</Botao>
          <button type="button" className="at-ativ__link" onClick={() => onLigado(outra)}>Seguir com esta conta mesmo</button>
        </>
      ) : estado !== 'esperando' ? (
        <>
          <span className="at-claude__faca">{usuario ? <>Ligue de novo {nome} a este computador.</> : <>Conta pronta! Agora ligue {nome} a este computador.</>}</span>
          <span className="at-ativ__txt">{conta === 'fly' ? 'É a permissão para o Atlas colocar o robô no ar e cuidar dele.' : conta === 'asaas' || conta === 'stripe' ? 'É a permissão para o seu sistema criar as cobranças e saber quem pagou. O dinheiro continua só na sua conta.' : 'É a permissão para o Atlas guardar, anotar e publicar daqui.'}</span>
          <Botao className="at-contas__chama" onClick={() => void ligar()}>{estado === 'erro' ? 'Tentar de novo' : `Ligar ${nome} →`}</Botao>
        </>
      ) : vercelPorChave ? (
        <>
          <span className="at-claude__faca">No site ao lado, toque em <b>Create Token</b>. Em nome, escreva <b>Atlas nuvem</b>; em Scope, deixe <b>Full Account</b>. Toque em <b>Create</b>, depois em <b>Copy</b>, e cole aqui.</span>
          <div className="at-ligar__validade" role="note" aria-label="Atenção à validade da chave">
            <b>ATENÇÃO À VALIDADE</b>
            <span>Em <b>Expiration</b>, escolha <b>No expiration</b> (sem validade). Se escolher uma data, a chave vence nesse dia e colocar no ar pelo celular para de funcionar até você trocar a chave. O Atlas avisa antes.</span>
          </div>
          <div className="at-ligar__campo">
            <label htmlFor="chave-vercel-aqui" className="at-ligar__oculto">Chave da Vercel</label>
            <CampoChave id="chave-vercel-aqui" valor={chave} onMudar={setChave} />
            <Botao onClick={() => void enviarChaveVercel()} disabled={!chave.trim() || testando}>{testando ? 'Conferindo…' : 'Pronto'}</Botao>
          </div>
          <span className="at-ativ__txt">A chave fica guardada {palavras().cofre} e no cofre do seu GitHub (para a nuvem colocar no ar pelo celular), nunca num arquivo nem no servidor do Atlas.</span>
          <PlanoB desde={desde} onAbrir={() => void ponte.siteFora('hosp')} />
        </>
      ) : conta === 'asaas' || conta === 'stripe' ? (
        <>
          {conta === 'asaas'
            ? <span className="at-claude__faca">No site ao lado, abra o menu do seu usuário, depois <b>Integrações</b> e <b>Chaves de API</b>, e clique em <b>Gerar nova chave de API</b>. Copie a chave e cole aqui.</span>
            : <span className="at-claude__faca">No site ao lado, em <b>Chave secreta</b>, clique para revelar e copie. Ela começa com <b>sk_</b>. Cole aqui embaixo.</span>}
          <span className="at-ativ__txt">{conta === 'asaas' ? 'A chave aparece uma vez só: copie antes de fechar a tela.' : 'Se a chave começar com sk_test_, as cobranças são de teste (de mentira) até você trocar pela de verdade.'}</span>
          <div className="at-ligar__campo">
            <label htmlFor="chave-pagamento-aqui" className="at-ligar__oculto">Chave do {conta === 'stripe' ? 'Stripe' : 'Asaas'}</label>
            <CampoChave id="chave-pagamento-aqui" valor={chave} onMudar={setChave} />
            <Botao onClick={() => void enviarChavePagamento()} disabled={!chave.trim() || testando}>{testando ? 'Conferindo…' : 'Pronto'}</Botao>
          </div>
          <span className="at-ativ__txt">A chave fica guardada {palavras().cofre}, nunca num arquivo. O Atlas nunca vê o seu dinheiro.</span>
          <PlanoB desde={desde} onAbrir={() => void ponte.siteFora(conta)} />
        </>
      ) : conta === 'fly' && etapaFly === 'cartao' ? (
        <>
          {/* Quadro FlyCartao (Luiz, 29/11/2026): o custo claro antes do cartão. */}
          <span className="at-claude__faca">O Fly.io pede um cartão de crédito. Coloque o seu no site ao lado.</span>
          <span className="at-contas__custo">O plano grátis dá <b>US$ 5 de uso por mês</b>. O robô do seu sistema é pequeno (cerca de <b>US$ 2,19 por mês</b>): costuma caber no grátis.</span>
          <span className="at-ativ__txt">Se um dia passar, a cobrança é no seu cartão e o Atlas avisa antes. O Atlas nunca vê o número do cartão.</span>
          <Botao onClick={irParaChaveFly}>Já coloquei o cartão →</Botao>
        </>
      ) : conta === 'fly' ? (
        <>
          <span className="at-claude__faca">No site ao lado, clique em <b>Create token</b> e depois copie a chave que aparecer. Cole aqui embaixo.</span>
          <span className="at-claude__palavra"><Icone nome="ajuda" tamanho={16} /> <b>Create token</b> quer dizer <b>&quot;Criar uma chave&quot;</b></span>
          <div className="at-ligar__campo">
            <label htmlFor="chave-fly-aqui" className="at-ligar__oculto">Chave do Fly.io</label>
            <CampoChave id="chave-fly-aqui" valor={chave} onMudar={setChave} />
            <Botao onClick={() => void enviarChaveFly()} disabled={!chave.trim() || testando}>{testando ? 'Conferindo…' : 'Pronto'}</Botao>
          </div>
          <span className="at-ativ__txt">A chave fica guardada {palavras().cofre}, nunca num arquivo.</span>
          <button type="button" className="at-ativ__link" onClick={() => { setEtapaFly('cartao'); void ponte.abrirFly?.('cartao', onde()).catch(() => {}) }}>← Voltar ao cartão</button>
          <PlanoB desde={desde} onAbrir={() => void ponte.siteFora('fly')} />
        </>
      ) : conta === 'supabase' && ponte.supabaseEntrar && ponte.supabaseCodigo && !colarChave ? (
        <>
          <EntrarSupabase ponte={ponte} idCampo="codigo-supabase-aqui" abrir={() => ponte.supabaseEntrar!(onde())} onLigado={() => onLigado(null)} onColarChave={() => { setColarChave(true); void ponte.abrirChaves(onde()).catch(() => {}) }} />
          <PlanoB desde={desde} onAbrir={() => void ponte.supabaseEntrar!(null)} />
        </>
      ) : conta === 'supabase' ? (
        <>
          <PassoSupabase pagina={paginaSupabase(urlSite)} dica={{ en: 'Generate new token', pt: 'Criar uma chave nova' }} onAbrirChaves={() => void ponte.abrirChaves(onde()).catch(() => {})} />
          <div className="at-ligar__campo">
            <label htmlFor="chave-supabase-aqui" className="at-ligar__oculto">Chave do Supabase</label>
            <CampoChave id="chave-supabase-aqui" valor={chave} onMudar={setChave} />
            <Botao onClick={() => void enviarChave()} disabled={!chave.trim() || testando}>{testando ? 'Conferindo…' : 'Pronto'}</Botao>
          </div>
          <span className="at-ativ__txt">A chave fica guardada {palavras().cofre}, nunca num arquivo.</span>
          <PlanoB desde={desde} onAbrir={() => void ponte.siteFora('supabase')} />
        </>
      ) : codigo ? (
        <>
          {siteVazio ? (
            <>
              <span role="note">O site não apareceu aqui ao lado. Abra no seu navegador, entre com a sua conta e cole o código abaixo.</span>
              <Botao onClick={abrirFora}>{`Abrir ${enderecoCodigo}`}</Botao>
            </>
          ) : ponte.abrirCodigo && (pagina === 'criar' || pagina === 'outra') ? (
            <>
              <span role="note">{pagina === 'criar' ? 'O site ao lado abriu a página de criar conta, mas você já tem a sua.' : 'O site ao lado saiu da página do código.'}</span>
              <Botao onClick={abrirCodigo}>Abrir a página do código</Botao>
            </>
          ) : pagina === 'codigo' || pagina === 'criar' || pagina === 'outra' ? (
            <span>{copiado ? <>Já copiamos o código. No site ao lado, toque no <b>campo aceso</b>, cole (<b>{palavras().sistema === 'o Mac' ? '⌘ + V' : 'Ctrl + V'}</b>) e toque em <b>Continue</b>.</> : <>No site ao lado, escreva este código no <b>campo aceso</b> e toque em <b>Continue</b>.</>}</span>
          ) : pagina === 'github-entrar' ? (
            usuario ? <span role="note">Primeiro, no site ao lado, entre com a conta <b>{usuario}</b> e a senha dela. Esqueceu a senha? Toque em <b>Forgot password?</b> no site. Depois aparece o campo do código abaixo.</span>
            : <span role="note">Primeiro, entre no <b>GitHub</b> no site ao lado, com o seu e-mail e senha do GitHub. Depois o site mostra o campo do código abaixo.</span>
          ) : (
            <span role="note">Primeiro, entre na sua conta da Vercel no site ao lado: toque em <b>Continue with GitHub</b>, que é o jeito mais rápido. Depois o site mostra o campo do código abaixo.</span>
          )}
          <div className="at-ligar__codigo"><span>{codigo}</span>{copiado && <em>✓ COPIADO</em>}</div>
          <span className="at-ligar__espera" role="status"><b>Esperando você confirmar no site… o Atlas percebe sozinho.</b><ValidadeCodigo desde={desde} cadaS={Math.max(1, Math.round(sondagemMs / 1000))} /></span>
          {!siteVazio && <button type="button" className="at-ativ__link" data-codigo-fora onClick={abrirFora}>{`Prefere o seu navegador? Abrir ${enderecoCodigo}`}</button>}
        </>
      ) : <span className="at-ligar__espera" role="status"><Esperando rotulo="Preparando o código" agora="Pedindo o código à conta" costume={[2, 15]} /></span>}
      {aviso && <p className="at-ativ__erro" role="alert">{aviso}</p>}
      {faltaAtivar && <>
        <p className="at-ativ__erro" role="alert">{faltaAtivar}</p>
        <Botao onClick={() => { setFaltaAtivar(''); onLigado(null) }}>Entendi, continuar →</Botao>
      </>}
    </section>
  )
}
