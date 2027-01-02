// Tudo que faz a obra andar também pelo celular (Luiz, 28/11/2026: "ele está longe do notebook, a obra parou, ele pode dar
// sequência por aqui e fazer a coisa progredir"). Cada cartão é o MESMO passo do Atlas no computador, feito de longe:
//  - Suas contas: GitHub e Vercel pelo código (o site abre no celular), Supabase pela chave cifrada para o notebook;
//  - Trava de uma conta: a ficha do computador, com os sites abertos aqui e "deixar público";
//  - Ocorrência ("só você pode fazer"): o passo a passo, a chave cifrada, "Já fiz" e "Fazer depois";
//  - Colocar no ar / publicar a versão nova / corrigir a vistoria;
//  - Pedir mudança depois de pronta (o Atlas explica antes, você dá o OK) e publicar ou descartar o que ficou pronto.
// Nada aqui faz o trabalho: o celular deixa o pedido e o notebook faz, com o Claude do cliente.
import { LinkForca } from './ForcaCelular'
import { semOsQueJaEntraram } from './pedidos-esperando'
import { fraseDoResultado, resumoRevisao, type EstadoRevisao, type ResultadoRevisao } from '../app/ponte-revisao'
import { useEffect, useId, useRef, useState } from 'react'
import { Icone } from '../ui/Icone'
import { useVoz } from '../ui'
import { TelasCelular } from './TelasCelular'
import type { MudancaCelular, NoArCelular, NotebookCelular, OcorrenciaCelular } from '../app/celular-remoto'
import { cifrarBytesParaNotebook, cifrarParaNotebook, type Cifra } from '../app/cifra-celular'
import { fichaDaTrava, SITE_DA_TRAVA, type TravaObra } from '../app/travas'
import type { PedidoResumo, TipoPedido } from './api'
import { TEXTO_ANDAMENTO, type EstadoItemLista } from '../app/ponte-posobra'
import { jaMarcada, juntarRepetidas, resultadoDoTeste, ROTULO_SITUACAO, situacaoDoTeste } from '../app/mudancas-prontas'
import { CartaoServico } from '../app/CartaoServico'
import { textoDaChave } from '../app/servico-textos'
import { Alca } from './Alca'
import { conferirChave } from './conferir-chave'
import { lerChaveFly, textoChaveFly } from '../app/ponte-ligar-contas'

export type Pedir = (tipo: TipoPedido, dados?: Record<string, unknown>) => Promise<void>

/** Sites oficiais onde a pessoa confirma o código (os mesmos que o Atlas abre ao lado no computador). */
export const SITE_CODIGO = { github: 'https://github.com/login/device', hosp: 'https://vercel.com/device' } as const
export const SITE_CHAVE_SUPABASE = 'https://supabase.com/dashboard/account/tokens'
/** Fly.io (29/11/2026): só aparece quando uma obra pede. Criar a conta (com o GitHub), pôr o cartão e criar a chave. */
export const SITE_FLY = 'https://fly.io/app/sign-up'
/** A página do GitHub já abre com o nome e as permissões certas marcadas (26/12/2026). */
export const SITE_CHAVE_GITHUB = 'https://github.com/settings/tokens/new?description=Atlas&scopes=repo,workflow,read:org,gist'
export const SITE_CHAVE_VERCEL = 'https://vercel.com/account/settings/tokens'
/** Pagamento da obra (30/11/2026): a conta é do dono; ele escolhe uma das duas. */
export const SITE_ASAAS = 'https://www.asaas.com/onboarding/createAccount'
export const SITE_STRIPE = 'https://dashboard.stripe.com/register'
/** Atlas antigo no computador: a fechadura muda quando ele reabre, então a chave só vai com ele ligado. O novo guarda a fechadura no cofre. */
const SO_LIGADO = 'O notebook está desligado. Ligue o notebook (com o Atlas aberto) e mande a chave de novo: ela só vai com ele ligado, para chegar trancada com a fechadura certa.'
const NOME_CONTA = { github: 'GitHub (o cofre do código)', hosp: 'Vercel (a vitrine)', supabase: 'Supabase (o caderno de dados)' } as const

/** Mandar um pedido com o recado de "enviado" e o erro em português. */
function useEnviar(pedir: Pedir, ligado: boolean) {
  const [indo, setIndo] = useState(false)
  const [enviado, setEnviado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const quando = ligado ? 'O notebook faz em até 20 segundos.' : 'O notebook está desligado: ele faz assim que ligar.'
  const fazer = async (tipo: TipoPedido, dados: Record<string, unknown> | undefined, recado: string) => {
    setIndo(true); setErro(null); setEnviado(null)
    try { await pedir(tipo, dados); setEnviado(`${recado} ${quando}`); return true } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para mandar agora. Tente de novo.'); return false } finally { setIndo(false) }
  }
  const avisos = <>{enviado && <p role="status" className="cel-sub cel-momento__nota">{enviado}</p>}{erro && <p role="alert" className="cel-sub cel-erro cel-momento__nota">{erro}</p>}</>
  return { indo, fazer, avisos, setErro, limpar: () => setEnviado(null) }
}

/** O Fly.io aparece quando uma obra pediu e ele ainda não está ligado. */
const flyPedido = (nb: NotebookCelular | null | undefined) => !!nb?.pedidas?.includes('fly') && !nb?.contas?.fly?.ligado
const pagamentoPedido = (nb: NotebookCelular | null | undefined) => !!nb?.pedidas?.includes('pagamento') && !nb?.contas?.pagamento?.ligado
/** Hora de Brasília (hoje) ou data e hora. */
function horaBrasilia(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/** Faltam contas para a obra (GitHub, Vercel e Supabase, e o Fly.io quando uma obra pediu)? */
export function contasFaltando(nb: NotebookCelular | null | undefined): ('github' | 'hosp' | 'supabase' | 'fly' | 'pagamento')[] {
  if (!nb?.contas) return []
  const de: ('github' | 'hosp' | 'supabase' | 'fly' | 'pagamento')[] = (['github', 'hosp', 'supabase'] as const).filter((c) => !nb.contas![c].ligado)
  if (flyPedido(nb)) de.push('fly')
  if (pagamentoPedido(nb)) de.push('pagamento')
  return de
}

// Luiz (10/12/2026): "se é específico da obra FIO, tinha que ser explícito na tela".
const obrasDe = (nb: NotebookCelular | null | undefined, c: 'fly' | 'pagamento') => {
  const l = nb?.pedidasPor?.[c] ?? []
  return l.length ? l.join(' e ') : ''
}
const tituloCobranca = (nb: NotebookCelular | null | undefined) => (obrasDe(nb, 'pagamento') ? `Cobrança · ${obrasDe(nb, 'pagamento')}` : 'Cobrança (onde o dinheiro das vendas cai)')

// ── Suas contas ──
export function FolhaContas({ notebook, ligado, pedir, onFechar }: { notebook: NotebookCelular | null | undefined; ligado: boolean; pedir: Pedir; onFechar: () => void }) {
  const { indo, fazer, avisos, setErro } = useEnviar(pedir, ligado)
  const [chave, setChave] = useState('')
  const [chaveFly, setChaveFly] = useState('')
  const [chavePag, setChavePag] = useState('')
  const idPag = useId()
  const [copiado, setCopiado] = useState(false)
  const idChave = useId()
  const idFly = useId()
  const idVercel = useId()
  const [chaveVercel, setChaveVercel] = useState('')
  const idCodSb = useId()
  const [codSb, setCodSb] = useState('')
  const [colarSb, setColarSb] = useState(false)
  const c = notebook?.contas
  const login = notebook?.login ?? null
  // Igor (26/12/2026 11h58): "queria que fosse possível direto pelo celular, com o computador ligado ou não."
  const podeMandar = ligado || !!notebook?.fechaduraFixa
  const [chaveGithub, setChaveGithub] = useState('')
  const [conferindo, setConferindo] = useState(false)
  const [guardadas, setGuardadas] = useState<Record<string, string | null>>({}) // conta → de quem é (o site confirmou agora)
  const [refazer, setRefazer] = useState<Record<string, boolean>>({})
  const idGithub = useId()
  const chaveEsperando = (k: string) => k in guardadas || !!notebook?.chavesEsperando?.includes(k)
  /** Confere no site, tranca com o cadeado do computador e manda. true = foi. */
  const trancarEMandar = async (conta: 'github' | 'vercel', t: string) => {
    if (!podeMandar) { setErro(SO_LIGADO); return false }
    if (!notebook?.chave) { setErro('O notebook ainda não mandou o cadeado para a chave. Espere ele ligar e tente de novo.'); return false }
    setConferindo(true)
    try {
      const v = await conferirChave(conta, t)
      const nome = conta === 'github' ? 'O GitHub' : 'A Vercel'
      if (!v.ok) { setErro(v.motivo === 'permissoes' ? 'Faltam permissões nessa chave. Crie outra pelo botão “Abrir o site do GitHub”, sem mudar o que já vem marcado.' : `${nome} não aceitou essa chave. Copie de novo no site ou crie outra.`); return false }
      const foi = await fazer('chave_conta', { conta, cifra: await cifrarParaNotebook(notebook.chave, t) }, 'A chave foi, trancada: só o seu notebook abre.')
      if (foi) { setGuardadas((x) => ({ ...x, [conta]: v.usuario })); setRefazer((x) => ({ ...x, [conta]: false })) }
      return foi
    } finally { setConferindo(false) }
  }
  const mandarChaveGithub = async () => {
    const t = chaveGithub.trim()
    if (!/^gh[po]_[A-Za-z0-9]{30,251}$/.test(t)) { setErro('Essa não parece a chave do GitHub: ela começa com ghp_. Copie de novo no site.'); return }
    if (await trancarEMandar('github', t)) setChaveGithub('')
  }
  const naoDeu = (k: string) => (notebook?.chavesErro?.[k] ? <span className="cel-sub cel-erro" role="alert">{notebook.chavesErro[k]}</span> : null)
  const avisoGuardada = (k: string) => (
    <>
      <span className="cel-sub" role="status"><span className="cel-ponto cel-ponto--vivo" />{guardadas[k] ? <>Conta <b>{guardadas[k]}</b> confirmada. </> : null}{ligado ? 'A chave está guardada. O computador termina de ligar em até 20 segundos.' : 'A chave está guardada e trancada. O computador termina de ligar sozinho quando abrir o Atlas: você não precisa fazer mais nada.'}</span>
      <button type="button" className="cel-link" onClick={() => setRefazer((x) => ({ ...x, [k]: true }))}>Mandar outra chave</button>
    </>
  )
  const mandarChave = async () => {
    const t = chave.trim()
    if (!/^sbp_[A-Za-z0-9]{20,}$/.test(t)) { setErro('Essa chave não tem o formato do Supabase: ela começa com sbp_. Copie de novo no site.'); return }
    if (!podeMandar) { setErro(SO_LIGADO); return }
    if (!notebook?.chave) { setErro('O notebook ainda não mandou o cadeado para a chave. Espere ele ligar e tente de novo.'); return }
    const cifra = await cifrarParaNotebook(notebook.chave, t)
    await fazer('chave_conta', { conta: 'supabase', cifra }, 'A chave foi, trancada: só o seu notebook abre.')
    setChave('')
  }
  const mandarChavePag = async () => {
    const t = chavePag.trim()
    if (!/^((sk|rk)_(test|live)_[A-Za-z0-9]{20,}|\$aact_[A-Za-z0-9_=+/:.-]{20,})$/.test(t)) { setErro('Essa não parece a chave secreta do Asaas ($aact_…) nem do Stripe (sk_…). Copie de novo no site.'); return }
    if (!podeMandar) { setErro(SO_LIGADO); return }
    if (!notebook?.chave) { setErro('O notebook ainda não mandou o cadeado para a chave. Espere ele ligar e tente de novo.'); return }
    const cifra = await cifrarParaNotebook(notebook.chave, t)
    await fazer('chave_conta', { conta: 'pagamento', cifra }, 'A chave foi, trancada: só o seu notebook abre.')
    setChavePag('')
  }
  const mandarChaveVercel = async () => {
    const t = chaveVercel.trim()
    if (!/^[A-Za-z0-9_-]{20,200}$/.test(t)) { setErro('Essa não parece a chave da Vercel. Ela é um código comprido de letras e números. Copie de novo pelo botão Copy do site.'); return }
    if (await trancarEMandar('vercel', t)) setChaveVercel('')
  }
  const mandarChaveFly = async () => {
    const lida = lerChaveFly(chaveFly)
    if ('erro' in lida) { setChaveFly(''); setErro(textoChaveFly(lida.erro)); return }
    const t = lida.chave
    if (!podeMandar) { setErro(SO_LIGADO); return }
    if (!notebook?.chave) { setErro('O notebook ainda não mandou o cadeado para a chave. Espere ele ligar e tente de novo.'); return }
    const cifra = await cifrarParaNotebook(notebook.chave, t)
    await fazer('chave_conta', { conta: 'fly', cifra }, 'A chave foi, trancada: só o seu notebook abre.')
    setChaveFly('')
  }
  return (
    <div className="cel-folha" role="dialog" aria-label="Suas contas">
      <div className="cel-folha__fundo" onClick={onFechar} />
      <div className="cel-folha__in">
        <Alca onFechar={onFechar} />
        <div className="cel-folha__topo"><span className="cel-rotulo">Suas contas</span><button type="button" className="cel-voltar" aria-label="Fechar as contas" onClick={onFechar}>✕</button></div>
        <div className="cel-folha__chat">
          {!c && <p className="cel-texto">{ligado ? 'Este notebook ainda não manda as contas para o celular. Atualize o Atlas no computador.' : 'O notebook está desligado. As contas aparecem quando ele ligar.'}</p>}
          {notebook?.noarPergunta && (
            <section className="cel-cartao cel-contas__item cel-noar" aria-label="A nuvem agora também coloca no ar">
              <span className="cel-forte">A nuvem agora também coloca no ar</span>
              <span className="cel-sub cel-usar__txt">Para colocar o sistema no ar pelo celular, com o computador desligado, o Atlas precisa guardar as chaves da sua Vercel e do seu Supabase no cofre do seu GitHub. Elas nunca passam pelo servidor do Atlas.</span>
              {!ligado && <span className="cel-sub cel-erro">{SO_LIGADO}</span>}
              <div className="cel-momento__acoes">
                <button type="button" className="cel-botao" disabled={indo || !ligado} onClick={() => void fazer('chave_conta', { conta: 'noar', sim: true }, 'Liberado. O notebook guarda as chaves no cofre do seu GitHub.')}>Liberar</button>
                <button type="button" className="cel-botao cel-botao--sec" disabled={indo || !ligado} onClick={() => void fazer('chave_conta', { conta: 'noar', sim: false }, 'Combinado. Com o computador ligado, ele continua colocando no ar.')}>Agora não</button>
              </div>
            </section>
          )}
          {c && (['github', 'hosp'] as const).map((k) => (
            <section key={k} className="cel-cartao cel-contas__item" aria-label={NOME_CONTA[k]}>
              <span className="cel-forte">{NOME_CONTA[k]}</span>
              {c[k].ligado
                ? <span className="cel-sub"><span className="cel-ponto cel-ponto--vivo" />Ligada{c[k].usuario ? ` como ${c[k].usuario}` : ''}</span>
                : chaveEsperando(k === 'hosp' ? 'vercel' : k) && !refazer[k === 'hosp' ? 'vercel' : k]
                  ? avisoGuardada(k === 'hosp' ? 'vercel' : k)
                : k === 'hosp' && notebook?.vercelChave
                  ? <>
                      {naoDeu('vercel')}
                      <span className="cel-sub cel-usar__txt">1. Abra o site e toque em Create Token. 2. Nome: Atlas nuvem. Scope: Full Account. 3. Toque em Create, depois em Copy, e cole aqui.</span>
                      <div className="cel-validade" role="note" aria-label="Atenção à validade da chave"><b>ATENÇÃO À VALIDADE</b><span>Em Expiration, escolha <b>No expiration</b> (sem validade). Com uma data, a chave vence nesse dia e colocar no ar pelo celular para até você trocar a chave. O Atlas avisa antes.</span></div>
                      <a className="cel-botao cel-botao--sec" href={SITE_CHAVE_VERCEL} target="_blank" rel="noopener noreferrer">Abrir o site da Vercel ↗︎</a>
                      <div className="cel-campo"><label htmlFor={idVercel} className="cel-rotulo">Chave da Vercel</label><input id={idVercel} value={chaveVercel} onChange={(e) => setChaveVercel(e.target.value)} autoComplete="off" spellCheck={false} /></div>
                      {!podeMandar && <span className="cel-sub cel-erro">{SO_LIGADO}</span>}
                      <button type="button" className="cel-botao" disabled={indo || conferindo || !chaveVercel.trim() || !podeMandar} onClick={() => void mandarChaveVercel()}>{conferindo ? 'Conferindo na Vercel…' : 'Ligar a Vercel com esta chave'}</button>
                    </>
                : login?.conta === k
                  ? <>
                      <span className="cel-sub">1. Toque em “Copiar o código”. 2. Abra o site, cole o código e confirme. A conta liga sozinha aqui.</span>
                      <b className="cel-contas__codigo" aria-label={`Código: ${login.codigo}`}>{login.codigo}</b>
                      <div className="cel-momento__acoes">
                        <button type="button" className="cel-botao cel-botao--sec" onClick={() => { void navigator.clipboard?.writeText(login.codigo).then(() => setCopiado(true), () => {}) }}>{copiado ? 'Copiado ✓' : 'Copiar o código'}</button>
                        <a className="cel-botao" href={SITE_CODIGO[k]} target="_blank" rel="noopener noreferrer">Abrir o site ↗︎</a>
                      </div>
                    </>
                  : k === 'github' && !ligado && notebook?.githubChave && notebook.fechaduraFixa
                    ? <>
                        {naoDeu('github')}
                        <span className="cel-sub cel-usar__txt">1. Abra o site e entre na sua conta do GitHub. A página já vem preenchida. 2. Em Expiration, escolha No expiration. 3. Desça até o fim, toque em Generate token, copie a chave e cole aqui.</span>
                        <a className="cel-botao cel-botao--sec" href={SITE_CHAVE_GITHUB} target="_blank" rel="noopener noreferrer">Abrir o site do GitHub ↗︎</a>
                        <div className="cel-campo"><label htmlFor={idGithub} className="cel-rotulo">Chave do GitHub</label><input id={idGithub} value={chaveGithub} onChange={(e) => setChaveGithub(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} /></div>
                        <button type="button" className="cel-botao" disabled={indo || conferindo || !chaveGithub.trim()} onClick={() => void mandarChaveGithub()}>{conferindo ? 'Conferindo no GitHub…' : 'Ligar o GitHub com esta chave'}</button>
                      </>
                  : !ligado
                    ? <span className="cel-sub">O computador está desligado, e a versão do Atlas nele ainda não liga esta conta assim. Ligue o computador e abra o Atlas uma vez: ele se atualiza e, daí em diante, dá para ligar daqui com ele desligado.</span>
                  : <button type="button" className="cel-botao" disabled={indo} onClick={() => void fazer('ligar_conta', { conta: k }, 'Pedido enviado: o código aparece aqui.')}>Ligar {k === 'github' ? 'o GitHub' : 'a Vercel'}</button>}
            </section>
          ))}
          {c && (
            <section className="cel-cartao cel-contas__item" aria-label={NOME_CONTA.supabase}>
              <span className="cel-forte">{NOME_CONTA.supabase}</span>
              {c.supabase.ligado ? <span className="cel-sub"><span className="cel-ponto cel-ponto--vivo" />Ligada</span> : notebook?.entrarSupabase && !colarSb && (ligado || !notebook.fechaduraFixa) ? (
                notebook.supabase ? <>
                  <span className="cel-sub">1. Toque em “Entrar no Supabase” e entre na sua conta. 2. O site mostra um código curto. 3. Volte aqui, digite o código e mande. Você não cria chave nenhuma.</span>
                  <a className="cel-botao cel-botao--sec" href={notebook.supabase.url} target="_blank" rel="noopener noreferrer">Entrar no Supabase ↗︎</a>
                  <div className="cel-campo"><label htmlFor={idCodSb} className="cel-rotulo">Código do Supabase</label><input id={idCodSb} value={codSb} onChange={(e) => setCodSb(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} /></div>
                  {!ligado && <span className="cel-sub cel-erro">{SO_LIGADO}</span>}
                  <button type="button" className="cel-botao" disabled={indo || !codSb.trim() || !ligado} onClick={() => void fazer('chave_conta', { conta: 'supabase', etapa: 'codigo', codigo: codSb.trim() }, 'Código enviado: o notebook está conferindo.').then(() => setCodSb(''))}>Mandar o código</button>
                </> : <>
                  <span className="cel-sub">Você entra na sua conta do Supabase pelo site e confirma um código curto. Não precisa criar chave.</span>
                  {!ligado && <span className="cel-sub cel-erro">{SO_LIGADO}</span>}
                  <button type="button" className="cel-botao" disabled={indo || !ligado} onClick={() => void fazer('chave_conta', { conta: 'supabase', etapa: 'entrar' }, 'Pedido enviado: o botão de entrar aparece aqui.')}>Ligar o Supabase</button>
                  <button type="button" className="cel-link" onClick={() => setColarSb(true)}>Prefiro colar uma chave</button>
                </>
              ) : <>
                <span className="cel-sub">1. Abra o site e crie uma chave (Generate new token). 2. Copie e cole aqui. Ela vai trancada: só o seu notebook abre.</span>
                <a className="cel-botao cel-botao--sec" href={SITE_CHAVE_SUPABASE} target="_blank" rel="noopener noreferrer">Abrir o site do Supabase ↗︎</a>
                <div className="cel-campo"><label htmlFor={idChave} className="cel-rotulo">Chave do Supabase</label><input id={idChave} value={chave} onChange={(e) => setChave(e.target.value)} autoComplete="off" spellCheck={false} /></div>
                {!podeMandar && <span className="cel-sub cel-erro">{SO_LIGADO}</span>}
                <button type="button" className="cel-botao" disabled={indo || !chave.trim() || !podeMandar} onClick={() => void mandarChave()}>Mandar a chave para o notebook</button>
              </>}
            </section>
          )}
          {c && (flyPedido(notebook) || c.fly?.ligado) && (
            <section className="cel-cartao cel-contas__item" aria-label="Fly.io (o funcionário dos fundos)">
              <span className="cel-forte">Fly.io (o funcionário dos fundos)</span>
              {c.fly?.ligado ? <span className="cel-sub"><span className="cel-ponto cel-ponto--vivo" />Ligada</span> : <>
                <span className="cel-sub">Uma obra sua tem um robô que trabalha sozinho, e ele mora aqui. 1. Abra o site e entre com o GitHub (Sign up with GitHub). 2. Coloque um cartão: o plano grátis dá US$ 5 de uso por mês e o robô usa cerca de US$ 2,19. 3. Crie uma chave (Create token), copie e cole aqui.</span>
                <a className="cel-botao cel-botao--sec" href={SITE_FLY} target="_blank" rel="noopener noreferrer">Abrir o site do Fly.io ↗︎</a>
                <div className="cel-campo"><label htmlFor={idFly} className="cel-rotulo">Chave do Fly.io</label><input id={idFly} value={chaveFly} onChange={(e) => setChaveFly(e.target.value)} autoComplete="off" spellCheck={false} /></div>
                {!podeMandar && <span className="cel-sub cel-erro">{SO_LIGADO}</span>}
                <button type="button" className="cel-botao" disabled={indo || !chaveFly.trim() || !podeMandar} onClick={() => void mandarChaveFly()}>Mandar a chave</button>
              </>}
            </section>
          )}
          {c && (pagamentoPedido(notebook) || c.pagamento?.ligado) && (
            <section className="cel-cartao cel-contas__item" aria-label={tituloCobranca(notebook)}>
              <span className="cel-forte">{tituloCobranca(notebook)}</span>
              {!c.pagamento?.ligado && <span className="cel-sub">Ligue quando quiser cobrar os clientes. O sistema funciona sem isso.</span>}
              {c.pagamento?.ligado ? <span className="cel-sub"><span className="cel-ponto cel-ponto--vivo" />Ligada: {c.pagamento.gateway === 'stripe' ? 'Stripe' : 'Asaas'}{c.pagamento.teste ? ' (modo de teste)' : ''}</span> : <>
                <span className="cel-sub">{obrasDe(notebook, 'pagamento') ? `${obrasDe(notebook, 'pagamento')} pode cobrar online.` : 'Uma obra sua cobra online.'} O dinheiro cai numa conta sua, no seu nome: escolha uma. O Asaas é brasileiro, com Pix (recomendado). 1. Abra o site e crie a conta. 2. Gere a chave (no Asaas: Integrações, Chaves de API; no Stripe: Chave secreta). 3. Cole aqui.</span>
                <a className="cel-botao cel-botao--sec" href={SITE_ASAAS} target="_blank" rel="noopener noreferrer">Abrir o site do Asaas ↗︎</a>
                <a className="cel-botao cel-botao--sec" href={SITE_STRIPE} target="_blank" rel="noopener noreferrer">Abrir o site do Stripe ↗︎</a>
                <div className="cel-campo"><label htmlFor={idPag} className="cel-rotulo">Chave do pagamento</label><input id={idPag} value={chavePag} onChange={(e) => setChavePag(e.target.value)} autoComplete="off" spellCheck={false} /></div>
                {!podeMandar && <span className="cel-sub cel-erro">{SO_LIGADO}</span>}
                <button type="button" className="cel-botao" disabled={indo || !chavePag.trim() || !podeMandar} onClick={() => void mandarChavePag()}>Mandar a chave</button>
              </>}
            </section>
          )}
          {notebook?.loginErro && <p role="alert" className="cel-sub cel-erro">{notebook.loginErro}</p>}
          {avisos}
          <LinkForca />
        </div>
      </div>
    </div>
  )
}

// ── Trava de uma conta (a obra continua; a ficha explica) ──
export function CartaoTrava({ trava, ligado, pedir, onContas }: { trava: TravaObra; ligado: boolean; pedir: Pedir; onContas: () => void }) {
  const f = fichaDaTrava(trava)
  const { indo, fazer, avisos } = useEnviar(pedir, ligado)
  const [confirmar, setConfirmar] = useState(false)
  const [fechada, setFechada] = useState(false)
  if (fechada || f.resolvido) return null
  const site = SITE_DA_TRAVA[trava.tipo]
  return (
    <section className={`cel-cartao cel-momento${f.precisaDeVoce ? ' cel-cartao--aviso' : ''}`} aria-label="Aviso de uma conta">
      <span className="cel-forte cel-momento__selo"><Icone nome="alerta" />{f.selo}</span>
      <b className="cel-momento__tit">{f.titulo}</b>
      {f.blocos.slice(0, 2).map((b) => <span key={b.rotulo} className="cel-momento__txt"><b>{/[?:]$/.test(b.rotulo) ? `${b.rotulo} ` : `${b.rotulo}: `}</b>{b.texto}</span>)}
      <div className="cel-momento__opcoes" role="group" aria-label="O que você pode fazer">
        {f.opcoes.map((o) => {
          const acao = () => {
            if (o.acao === 'feito' || o.acao === 'depois') setFechada(true)
            else if (o.acao === 'ligar') onContas()
            else if (o.acao === 'publico') setConfirmar(true)
          }
          const conteudo = <><b>{o.nome}{o.recomendado ? ' · recomendado' : ''}</b><span>{o.desc}</span></>
          return o.acao === 'site' && site
            ? <a key={o.nome} className="cel-momento__opcao" href={site} target="_blank" rel="noopener noreferrer">{conteudo}</a>
            : <button key={o.nome} type="button" disabled={indo} className={`cel-momento__opcao${o.recomendado ? ' cel-momento__opcao--rec' : ''}`} onClick={acao}>{conteudo}</button>
        })}
      </div>
      {confirmar && (
        <div className="cel-cartao cel-cartao--aviso">
          <span className="cel-momento__txt">O código do sistema fica visível para qualquer pessoa enquanto estiver público. O Atlas volta para privado sozinho quando o GitHub liberar.</span>
          <div className="cel-momento__acoes">
            <button type="button" className="cel-botao cel-botao--sec" onClick={() => setConfirmar(false)}>Agora não</button>
            <button type="button" className="cel-botao" disabled={indo} onClick={() => { setConfirmar(false); void fazer('trava', { id: trava.id, acao: 'publico' }, 'Pedido enviado: o projeto fica público até o GitHub liberar.') }}>Deixar público</button>
          </div>
        </div>
      )}
      {avisos}
    </section>
  )
}

// ── Ocorrência: só o dono resolve (F11) ──
// Arquivo que a obra pediu numa parada (planilha, PDF), mandado pelo celular (Luiz, 04/12/2026). Os mesmos formatos de dado do
// "Enviar arquivo" do computador, menos o zip (é grande); até 5 MB e 3 arquivos. Vai trancado: só o notebook abre.
const TIPOS_ARQUIVO = ['pdf', 'xlsx', 'xlsm', 'xls', 'csv', 'txt', 'json', 'xml', 'docx', 'doc', 'odt', 'ods', 'md', 'png', 'jpg', 'jpeg', 'webp']
const MAX_ARQUIVO = 5 * 1024 * 1024
/** Acima disto o pedido vai como arquivo trancado (o servidor aceita até 4000 letras de texto aberto). */
const LIMITE_TEXTO_PEDIDO = 3500

export function CartaoOcorrencia({ oc, notebook, ligado, pedir, subirArquivo }: { oc: OcorrenciaCelular; notebook: NotebookCelular | null | undefined; ligado: boolean; pedir: Pedir; /** Sobe o arquivo já trancado e devolve o id dele. */ subirArquivo?: (c: Cifra) => Promise<string> }) {
  const { indo, fazer, avisos, setErro } = useEnviar(pedir, ligado)
  const [chave, setChave] = useState('')
  const id = useId()
  const idArq = useId()
  const [arquivos, setArquivos] = useState<{ ref: string; nome: string }[]>([])
  const [subindo, setSubindo] = useState(false)
  const [avisoArq, setAvisoArq] = useState('')
  const mandarArquivo = async (f: File | undefined) => {
    if (!f || !subirArquivo) return
    const ext = f.name.includes('.') ? f.name.slice(f.name.lastIndexOf('.') + 1).toLowerCase() : ''
    if (!TIPOS_ARQUIVO.includes(ext)) { setAvisoArq('O Atlas não aceita esse tipo de arquivo. Mande planilha, PDF, texto, Word ou foto.'); return }
    if (f.size > MAX_ARQUIVO) { setAvisoArq('Esse arquivo passou de 5 MB, que é o máximo pelo celular. Mande um menor ou só a parte que a obra pediu.'); return }
    if (!notebook?.chave) { setAvisoArq('O notebook ainda não mandou o cadeado para trancar o arquivo. Tente de novo daqui a um minuto.'); return }
    setSubindo(true); setAvisoArq('Trancando e mandando o arquivo…')
    try {
      const ref = await subirArquivo(await cifrarBytesParaNotebook(notebook.chave, new Uint8Array(await f.arrayBuffer())))
      setArquivos((x) => [...x, { ref, nome: f.name.slice(0, 120) }].slice(0, 3)); setAvisoArq('')
    } catch (e) { setAvisoArq(e instanceof Error && e.message ? e.message : 'O arquivo não foi. Tente de novo.') } finally { setSubindo(false) }
  }
  const comArquivos = arquivos.length ? { arquivos } : {}
  const resolver = async () => {
    if (oc.campo) {
      const t = chave.trim()
      if (!t) { setErro('Cole a chave antes de mandar.'); return }
      if (!ligado) { setErro(SO_LIGADO); return }
      if (!notebook?.chave) { setErro('O notebook ainda não mandou o cadeado para a chave. Espere ele ligar e tente de novo.'); return }
      await fazer('ocorrencia', { id: oc.id, acao: 'resolver', cifra: await cifrarParaNotebook(notebook.chave, t), ...comArquivos }, 'A chave foi, trancada: só o seu notebook abre. A obra continua sozinha.')
      setChave('')
    } else await fazer('ocorrencia', { id: oc.id, acao: 'resolver', ...comArquivos }, arquivos.length ? 'O arquivo foi, trancado: só o seu notebook abre. A obra continua sozinha com ele.' : 'Combinado: a obra continua sozinha.')
    // Os embrulhos são de uso único (o notebook baixa e o servidor apaga): se precisar mandar de novo, sobe de novo.
    setArquivos([])
  }
  // Sem passo a passo de leigo (a linha não escreveu): o celular não oferece "Já fiz" para algo que ninguém explicou.
  const semPasso = oc.passos.length === 0 && !oc.campo
  return (
    <section className="cel-cartao cel-momento cel-cartao--aviso" aria-label="Só você pode fazer">
      <span className="cel-forte cel-momento__selo"><Icone nome="alerta" />Só você pode fazer · ~{oc.minutos || 5} min</span>
      <b className="cel-momento__tit">{oc.titulo}</b>
      {oc.motivo && <span className="cel-momento__txt">{oc.motivo}</span>}
      {semPasso && <span className="cel-momento__txt">Você não precisa entender a parte técnica. Toque no botão abaixo e a obra segue sem isso. Se quiser que o Atlas te explique o que fazer, abra o menu e mande uma foto desta tela em “Foto para a Ajuda”.</span>}
      {oc.passos.length > 0 && <ol className="cel-ocorrencia__passos">{oc.passos.map((p) => <li key={p.titulo}><b>{p.titulo}</b>{p.desc ? ` ${p.desc}` : ''}</li>)}</ol>}
      {oc.campo && <div className="cel-campo"><label htmlFor={id} className="cel-rotulo">{oc.campo.rotulo}</label><input id={id} value={chave} onChange={(e) => setChave(e.target.value)} autoComplete="off" spellCheck={false} placeholder={oc.campo.dica} /><span className="cel-sub">Vai trancada: só o seu notebook abre. O servidor do Atlas não vê.</span></div>}
      {oc.campo && !ligado && <span className="cel-sub cel-erro">{SO_LIGADO}</span>}
      {subirArquivo && (
        <div className="cel-campo">
          <span className="cel-sub">A obra pediu um arquivo (planilha, PDF, tabela)? Mande por aqui. Ele vai trancado: só o seu notebook abre, o servidor do Atlas não vê. Até 5 MB cada, no máximo 3.</span>
          {arquivos.length > 0 && <span className="cel-sub" role="status"><b>{arquivos.length === 1 ? 'Arquivo pronto para ir:' : 'Arquivos prontos para ir:'}</b> {arquivos.map((a) => a.nome).join(', ')}{'. Agora toque no botão aqui embaixo para a obra continuar.'}</span>}
          {avisoArq && <span className="cel-sub" role="status">{avisoArq}</span>}
          {arquivos.length < 3 && <>
            <input id={idArq} className="cel-mud__arquivo" type="file" accept={TIPOS_ARQUIVO.map((t) => `.${t}`).join(',')} disabled={subindo} onChange={(e) => { void mandarArquivo(e.target.files?.[0]); e.target.value = '' }} />
            <label htmlFor={idArq} className="cel-botao cel-botao--sec cel-mud__foto">Mandar planilha, PDF ou outro arquivo</label>
          </>}
        </div>
      )}
      <div className="cel-momento__acoes">
        <button type="button" className={semPasso && !arquivos.length ? 'cel-botao' : 'cel-botao cel-botao--sec'} disabled={indo} onClick={() => void fazer('ocorrencia', { id: oc.id, acao: 'adiar' }, 'Combinado: a obra segue com o que não depende disso.')}>{semPasso ? 'Seguir a obra sem isso por enquanto' : 'Fazer depois'}</button>
        {!semPasso && <button type="button" className="cel-botao" disabled={indo || subindo || (!!oc.campo && !ligado)} onClick={() => void resolver()}>{oc.campo ? 'Mandar e continuar' : 'Já fiz'}</button>}
        {semPasso && arquivos.length > 0 && <button type="button" className="cel-botao" disabled={indo || subindo} onClick={() => void resolver()}>Já mandei o arquivo: continuar</button>}
      </div>
      {avisos}
    </section>
  )
}

// ── Colocar no ar ──
export function CartaoNoAr({ noar, ligado, pedir, onContas }: { noar: NoArCelular; ligado: boolean; pedir: Pedir; onContas: () => void }) {
  const { indo, fazer, avisos, setErro } = useEnviar(pedir, ligado)
  const [nome, setNome] = useState(noar.nome ?? noar.sugestao ?? '')
  const id = useId()
  const colocar = (n: string) => {
    const v = n.trim().toLowerCase()
    if (!/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$/.test(v)) { setErro('Use só letras minúsculas, números e hífen (de 3 a 50 letras).'); return }
    void fazer('publicar', { acao: 'colocar', nome: v }, `Pedido enviado: o Atlas coloca no ar em ${v}.vercel.app.`)
  }
  const rodando = noar.fase === 'rodando' || noar.fase === 'corrigindo'
  return (
    <section className="cel-cartao cel-momento" aria-label="Colocar no ar">
      <span className="cel-forte cel-momento__selo"><Icone nome="play" />{noar.fase === 'noar' ? 'No ar' : 'Colocar no ar'}</span>
      {noar.fase === 'noar' && noar.endereco && <>
        <b className="cel-momento__tit">O sistema está no ar.</b>
        <a className="cel-link" href={noar.endereco} target="_blank" rel="noopener noreferrer">{noar.endereco.replace(/^https:\/\//, '')} ↗︎</a>
        {noar.novidade
          ? <><span className="cel-momento__txt">Tem mudança nova pronta que ainda não está no ar.</span><button type="button" className="cel-botao" disabled={indo} onClick={() => colocar(noar.nome ?? '')}>Publicar a versão nova</button></>
          : <>
            <span className="cel-sub">Tudo o que está pronto já está no ar.</span>
            {/* Guilherme (02/12/2026): igual ao "Publicar agora ↑" do computador, para obra já publicada (publica o que está pronto, nunca o que está pela metade). */}
            <button type="button" className="cel-botao cel-botao--sec" disabled={indo} onClick={() => void fazer('publicar', { acao: 'agora' }, 'Pedido enviado: o Atlas publica de novo o que está pronto.')}>Publicar agora</button>
          </>}
      </>}
      {noar.fase === 'parado' && <>
        <b className="cel-momento__tit">A obra está pronta. Falta colocar no ar.</b>
        <span className="cel-momento__txt">De graça, num endereço .vercel.app, nas suas contas. Leva uns 10 minutos.</span>
        {noar.aviso && <p className="cel-sub cel-erro" role="alert">{noar.aviso} {/Supabase \(o caderno/.test(noar.aviso) && <button type="button" className="cel-link" onClick={onContas}>Ligar agora</button>}</p>}
        <div className="cel-campo"><label htmlFor={id} className="cel-rotulo">Endereço</label><input id={id} value={nome} onChange={(e) => setNome(e.target.value)} autoCapitalize="none" spellCheck={false} /><span className="cel-sub">{(nome.trim() || 'nome').toLowerCase()}.vercel.app</span></div>
        <button type="button" className="cel-botao" disabled={indo || !nome.trim()} onClick={() => colocar(nome)}>Colocar no ar</button>
      </>}
      {(rodando || noar.fase === 'vistoria' || noar.fase === 'erro') && <>
        <b className="cel-momento__tit">{noar.fase === 'corrigindo' ? 'Deu um problema ao colocar no ar. O Atlas já está consertando e publica de novo quando terminar: você não precisa fazer nada.' : rodando ? (noar.nuvem ? 'Colocando no ar pela nuvem do seu GitHub…' : 'Colocando no ar…') : noar.fase === 'vistoria' ? 'A vistoria achou pontos para corrigir.' : 'Colocar no ar parou.'}</b>
        <ul className="cel-momento__chec">{noar.passos.map((p) => <li key={p.titulo} className={p.estado === 'feito' || p.estado === 'pulado' ? 'ok' : p.estado === 'erro' || p.estado === 'atencao' ? 'nao' : ''}><span aria-hidden="true">{p.estado === 'feito' ? '✓' : p.estado === 'agora' ? '…' : p.estado === 'erro' ? '✗' : '·'}</span><span>{p.titulo}</span></li>)}</ul>
        {noar.achados.length > 0 && <ul className="cel-ocorrencia__passos">{noar.achados.map((a) => <li key={a}>{a}</li>)}</ul>}
        {noar.erro && <span className="cel-momento__txt">{noar.erro}</span>}
        {noar.fase === 'vistoria' && <button type="button" className="cel-botao" disabled={indo} onClick={() => void fazer('publicar', { acao: 'corrigir' }, 'Pedido enviado: o Atlas corrige e continua.')}>Corrigir e continuar</button>}
        {noar.fase === 'erro' && <button type="button" className="cel-botao" disabled={indo || !(noar.nome ?? noar.sugestao)} onClick={() => colocar(noar.nome ?? noar.sugestao ?? '')}>Tentar de novo</button>}
      </>}
      {avisos}
    </section>
  )
}

// ── Pedir mudança depois de pronta ──
const STATUS_MUDANCA: Record<MudancaCelular['pedidos'][number]['status'], string> = { 'no-ar': 'No ar', 'para-conferir': 'Pronta para conferir', 'em-andamento': 'Fazendo', cancelada: 'Cancelada', descartada: 'Descartada' }
type PedidoMud = MudancaCelular['pedidos'][number]
const ORIGEM_MUDANCA: Record<NonNullable<PedidoMud['origem']>, string> = { pedido: 'Pedido', ajuda: 'Pela Ajuda', print: 'Pelo print', vistoria: 'Achado pelo Atlas' }
const tituloDaMudanca = (p: PedidoMud) => p.titulo || p.nome
/** "hoje, 19h40" · "ontem, 16h10" · "02/12, 11h42" (horário de Brasília). */
function quandoPronta(iso: string | undefined, agora = new Date()): string {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  const dia = (x: Date) => x.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
  const hora = d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).replace(':', 'h')
  const quando = dia(d) === dia(agora) ? 'hoje' : dia(d) === dia(new Date(agora.getTime() - 86_400_000)) ? 'ontem' : dia(d)
  return `${quando}, ${hora}`
}
const Seta = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
const SetaVoltar = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>

/**
 * Mudanças da obra no celular (Luiz, 03/12/2026, protótipo "Atlas · Mudanças no celular" aprovado): separadas por situação
 * (fazendo agora, prontas para conferir, já no ar), com título curto e de onde o pedido veio. Os botões de cada mudança ficam no
 * detalhe (tocar na mudança); na lista há um só botão principal ("Publicar as N prontas") e o "Pedir mudança".
 */
const ROTULO_LISTA: Record<EstadoItemLista, string> = { fila: 'Na fila', desenhando: 'Desenhando', pronto: 'Pronto para você ver', aprovado: 'Aprovado', bloqueado: 'O Atlas não faz este', erro: 'Não deu para desenhar', servico: 'Precisa de um serviço de fora' }

// Uma por etapa, na ordem em que acontece (Luiz, 27/12/2026 17h17 e 17h20).
type AbaPedidos = 'desenho' | 'aprovar' | 'obra' | 'publicar' | 'noar'
const ABAS_PEDIDOS: readonly AbaPedidos[] = ['desenho', 'aprovar', 'obra', 'publicar', 'noar']
const NOME_ABA_PEDIDOS: Record<AbaPedidos, string> = { desenho: 'Desenho', aprovar: 'Aprovar', obra: 'Em obra', publicar: 'Publicar', noar: 'No ar' }
const VAZIO_ABA_PEDIDOS: Record<AbaPedidos, string> = {
  desenho: 'Nada sendo desenhado agora.', aprovar: 'Nada para aprovar agora.', obra: 'Nenhum pedido em obra agora.', publicar: 'Nada pronto para publicar agora.', noar: 'Nenhuma mudança no ar ainda.',
}

const CORTE_PEDIDO = 160
/** O texto do pedido: curto aparece inteiro; longo mostra o começo com "…" e "Ver tudo" (Luiz, 27/12/2026). */
function TextoDoPedido({ texto = '' }: { texto?: string }) {
  const [tudo, setTudo] = useState(false)
  const longo = texto.length > CORTE_PEDIDO + 40
  return (
    <>
      <b>“{longo && !tudo ? `${texto.slice(0, CORTE_PEDIDO).replace(/\s+\S*$/, '')}…` : texto}”</b>
      {longo && <button type="button" className="cel-mud__vertudo" aria-expanded={tudo} onClick={() => setTudo((v) => !v)}>{tudo ? 'Ver menos' : 'Ver tudo'}</button>}
    </>
  )
}

export function CartaoMudanca({ atualizando = false, noar = null, falhaPublicar = '', esperando = [], mudanca, ligado, pedir, abrirDesenho, mandarFoto, paradaPorVoce = false, notebook, subirArquivo }: { /** O Atlas do notebook está se atualizando: ele lê o pedido quando voltar. */ atualizando?: boolean; /** Colocar no ar: durante a publicação, o passo aparece no lugar do botão (Luiz, 27/12/2026 15h31). */ noar?: NoArCelular | null; /** Por que o notebook recusou a última publicação pedida pelo celular (Luiz, 27/12/2026). */ falhaPublicar?: string; /** Arquivo junto do pedido (Luiz, 25/12/2026): sobe trancado para o notebook. */ notebook?: NotebookCelular | null; subirArquivo?: (c: Cifra) => Promise<string>; /** A obra está parada esperando o dono (aba Obra): a mudança da vez não está andando (Luiz, 25/12/2026, FIO). */ paradaPorVoce?: boolean; esperando?: PedidoResumo[]; mudanca: MudancaCelular | null | undefined; ligado: boolean; pedir: Pedir; abrirDesenho?: () => Promise<string>; /** Sobe a foto e devolve o id dela (o notebook baixa depois). */ mandarFoto?: (f: File) => Promise<string> }) {
  const [ajuste, setAjuste] = useState('')
  const [naoFicou, setNaoFicou] = useState(false)
  const [naoFicouTxt, setNaoFicouTxt] = useState('')
  const [aberta, setAberta] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [pedindo, setPedindo] = useState(false)
  // Abre onde o pedido espera ele; depois disso a aba só muda no toque dele, ou quando ele manda um pedido novo.
  const [abaPedidos, setAbaPedidos] = useState<AbaPedidos | null>(null)
  const [desenhoDoc, setDesenhoDoc] = useState<string | null>(null)
  const [desenhoErro, setDesenhoErro] = useState('')
  const idAjuste = useId()
  const idNaoFicou = useId()
  const idTit = useId()
  const idPedir = useId()
  const { indo, fazer, avisos, limpar } = useEnviar(pedir, ligado)
  const publicando = noar?.fase === 'rodando' || noar?.fase === 'corrigindo'
  // Entre o toque em Publicar e o notebook começar, o botão não volta (tocar de novo não adianta nada).
  const [mandouPublicar, setMandouPublicar] = useState(false)
  const [viu, setViu] = useState({ publicando, falhaPublicar })
  if (viu.publicando !== publicando || viu.falhaPublicar !== falhaPublicar) {
    setViu({ publicando, falhaPublicar })
    if (publicando || falhaPublicar) { setMandouPublicar(false); limpar() }
  }
  useEffect(() => { if (!mandouPublicar || !ligado) return; const t = setTimeout(() => setMandouPublicar(false), 60_000); return () => clearTimeout(t) }, [mandouPublicar, ligado])
  const passosPub = (noar?.passos ?? []).filter((x) => x.estado !== 'pulado')
  const passoPub = passosPub.findIndex((x) => x.estado === 'agora')
  const [texto, setTexto] = useState('')
  const id = useId()
  const idFoto = useId()
  const { gravando, alternar, suportado } = useVoz((t) => setTexto((c) => [c, t].filter(Boolean).join(' ')))
  // Print junto do pedido e "Ver como ficou" (03/12/2026).
  const [fotos, setFotos] = useState<string[]>([])
  const [fotoAviso, setFotoAviso] = useState('')
  // Luiz (25/12/2026 22h01, FIO): um documento .md colado deu "Pedido inválido" (o servidor aceita até 4000 letras). Agora dá para
  // mandar o arquivo junto (trancado: só o notebook abre) e o texto colado longo vira arquivo trancado sozinho.
  const idDoc = useId()
  // Luiz (27/12/2026 16h26): o cartão entra na hora do toque, antes de o servidor responder, e fica até o pedido de verdade aparecer.
  const [recem, setRecem] = useState<{ texto: string; arquivos: string[]; antes: string[] } | null>(null)
  const idsAgora = [...esperando.map((x) => x.id), ...(mudanca?.lista ?? []).map((x) => x.id), ...(mudanca?.pedidos ?? []).map((x) => x.id), ...(mudanca?.plano ? [`plano:${mudanca.plano.entendi}`] : [])]
  const chegou = !!recem && idsAgora.some((x) => !recem.antes.includes(x))
  useEffect(() => { if (!recem) return; const t = setTimeout(() => setRecem(null), 5 * 60_000); return () => clearTimeout(t) }, [recem])
  const [docs, setDocs] = useState<{ ref: string; nome: string }[]>([])
  const [docAviso, setDocAviso] = useState('')
  const [subindoDoc, setSubindoDoc] = useState(false)
  const trancar = async (bytes: Uint8Array) => {
    if (!subirArquivo) throw new Error('Atualize o Atlas no notebook para mandar arquivos pelo celular.')
    if (!notebook?.chave) throw new Error('O notebook ainda não mandou o cadeado para trancar o arquivo. Tente de novo daqui a um minuto.')
    return subirArquivo(await cifrarBytesParaNotebook(notebook.chave, bytes))
  }
  const subirDoc = async (f: File | undefined) => {
    if (!f) return
    const ext = f.name.includes('.') ? f.name.slice(f.name.lastIndexOf('.') + 1).toLowerCase() : ''
    if (!TIPOS_ARQUIVO.includes(ext)) { setDocAviso('O Atlas não aceita esse tipo de arquivo. Mande texto (.md, .txt), PDF, Word, planilha ou foto.'); return }
    if (f.size > MAX_ARQUIVO) { setDocAviso('Esse arquivo passou de 5 MB, que é o máximo pelo celular. Mande um menor.'); return }
    setSubindoDoc(true); setDocAviso('Trancando e mandando o arquivo…')
    try {
      const ref = await trancar(new Uint8Array(await f.arrayBuffer()))
      setDocs((x) => [...x, { ref, nome: f.name.slice(0, 120) }].slice(0, 3)); setDocAviso('')
    } catch (e) { setDocAviso(e instanceof Error && e.message ? e.message : 'O arquivo não foi. Tente de novo.') } finally { setSubindoDoc(false) }
  }
  const textoLongo = texto.trim().length > LIMITE_TEXTO_PEDIDO
  const mandarPedido = async () => {
    let arquivos = docs
    let t = texto.trim()
    if (t.length > LIMITE_TEXTO_PEDIDO) {
      if (docs.length >= 3) { setDocAviso('Já há 3 arquivos neste pedido. Tire um ou encurte o texto.'); return }
      setSubindoDoc(true); setDocAviso('Trancando o texto longo e mandando como arquivo…')
      try { arquivos = [...docs, { ref: await trancar(new TextEncoder().encode(t)), nome: 'pedido.md' }]; t = ''; setDocAviso('') } catch (e) { setDocAviso(e instanceof Error && e.message ? e.message : 'O texto não foi. Tente de novo.'); return } finally { setSubindoDoc(false) }
    }
    setRecem({ texto: t || (arquivos.length ? '' : 'Print que você mandou'), arquivos: arquivos.map((a) => a.nome), antes: idsAgora })
    const guardado = { texto, fotos, docs }
    void fazer('mudanca', { etapa: 'entender', texto: t, ...(fotos.length ? { referencias: fotos } : {}), ...(arquivos.length ? { arquivos } : {}) }, lista ? 'Pedido na lista: o Atlas já prepara como vai ficar. Pode pedir o próximo.' : 'Pedido enviado: o Atlas explica o que entendeu aqui.').then((ok) => {
      // Não foi: o que ele escreveu volta para o campo, para mandar de novo sem repetir.
      if (!ok) { setRecem(null); setTexto(guardado.texto); setFotos(guardado.fotos); setDocs(guardado.docs) }
    })
    setTexto(''); setFotos([]); setDocs([]); setPedindo(false); setAbaPedidos('desenho')
  }
  const [printDoc, setPrintDoc] = useState<string | null>(null)
  const [esperandoPrint, setEsperandoPrint] = useState<string | null>(null)
  const printPronto = mudanca?.comoFicou ?? null
  useEffect(() => {
    if (!esperandoPrint || printPronto !== esperandoPrint || !abrirDesenho) return
    let vivo = true
    abrirDesenho().then((d) => { if (vivo) { setPrintDoc(d); setEsperandoPrint(null) } }, () => { if (vivo) setEsperandoPrint(null) })
    return () => { vivo = false }
  }, [esperandoPrint, printPronto, abrirDesenho])
  const subirFoto = async (f: File | undefined) => {
    if (!f || !mandarFoto) return
    setFotoAviso('Mandando o print…')
    try { const idf = await mandarFoto(f); setFotos((x) => [...x, idf].slice(0, 3)); setFotoAviso('') } catch (e) { setFotoAviso(e instanceof Error ? e.message : 'Esse print não foi. Tente outro.') }
  }
  // Lista de pedidos (Luiz, 10/12/2026 20h45).
  const [itemAberto, setItemAberto] = useState<string | null>(null)
  // Luiz (26/12/2026 06h23, FIO): deslizar o cartão do pedido para a esquerda mostra o Tirar; tirar sempre pede confirmação.
  const [escolha, setEscolha] = useState<Record<string, boolean>>({}) // as marcadas para publicar
  const [deslizado, setDeslizado] = useState<string | null>(null)
  const [confirmarTirar, setConfirmarTirar] = useState<string | null>(null)
  // Já pediu para tirar: com o notebook desligado, o pedido só some quando ele ligar. O cartão mostra isso na hora.
  const [cancelando, setCancelando] = useState<string[]>([]) // Luiz (26/12/2026 20h20): o toque em Cancelar aparece no cartão na hora
  // O computador faz em segundos. Passou de 1 minuto e o pedido continua aqui: não deu; o botão volta para tentar de novo.
  useEffect(() => { if (!cancelando.length || !ligado) return; const t = setTimeout(() => setCancelando([]), 60_000); return () => clearTimeout(t) }, [cancelando, ligado])
  const [tirados, setTirados] = useState<string[]>([])
  const arrasto = useRef<{ id: string; x: number; moveu: boolean } | null>(null)
  const ignorarToque = useRef(false)
  const [ajusteItem, setAjusteItem] = useState('')
  const [visorItem, setVisorItem] = useState<string | null>(null)
  // Aprovar tela por tela (26/12/2026): pede as telas ao computador e abre sozinho quando elas chegam.
  const [esperandoTelas, setEsperandoTelas] = useState<string | null>(null)
  const visorPronto = mudanca?.visor ? mudanca.listaNoVisor ?? null : null
  useEffect(() => {
    if (!esperandoTelas || visorPronto !== esperandoTelas || !abrirDesenho) return
    let vivo = true
    abrirDesenho().then((d) => { if (vivo) { setVisorItem(d); setEsperandoTelas(null) } }, () => { if (vivo) setEsperandoTelas(null) })
    return () => { vivo = false }
  }, [esperandoTelas, visorPronto, abrirDesenho])
  // Atlas antigo no computador: manda o desenho sem as telas separadas (vale o botão de antes).
  const semTelas = (id: string) => mudanca?.listaNoVisor === id && !mudanca.visor
  const verTelas = (id: string) => {
    if (visorPronto === id && abrirDesenho) { abrirDesenho().then(setVisorItem, () => setVisorItem(null)); return }
    setEsperandoTelas(id)
    void fazer('mudanca', { etapa: 'lista_ver', id }, 'Pedido enviado: as telas abrem aqui.').then((foi) => { if (!foi) setEsperandoTelas(null) })
  }
  const [mandando, setMandando] = useState<string | null>(null)
  const [mandados, setMandados] = useState<string[]>([]) // "Construir sem ver": até o computador tirar da lista
  const idAjusteItem = useId()
  const lista = mudanca?.lista ?? null
  const aprovadosLista = (lista ?? []).filter((x) => x.estado === 'aprovado').length
  const pl = mudanca?.plano ?? null
  // Luiz (24/12/2026 20h45): depois do "Pode fazer", o plano fica marcado como autorizado (sem botão) até o notebook tirar ele da tela.
  const [autorizado, setAutorizado] = useState<string | null>(null)
  const jaAutorizado = !!pl && autorizado === pl.entendi
  const autorizar = (recado: string) => { const e = pl?.entendi ?? null; setAutorizado(e); void fazer('mudanca', { etapa: 'fazer' }, recado).then((ok) => { if (!ok) setAutorizado(null) }) }
  const todos = mudanca?.pedidos ?? []
  // Na ordem em que acontecem: o que está sendo feito agora em cima, depois a 1ª da fila, a 2ª... (Luiz, 27/12/2026 18h52).
  const ordemFila = (p: PedidoMud) => (p.fila === 'fila' ? 1 + (p.posicao ?? 99) : p.fila === 'agora' ? 0 : 1)
  const fazendo = todos.filter((p) => p.status === 'em-andamento').sort((a, b) => ordemFila(a) - ordemFila(b))
  // Luiz (25/12/2026, FIO p005 e p008): o mesmo pedido duas vezes. A cópia (a que veio depois na fila) diz que é repetida.
  const repetido = (p: PedidoMud) => !!p.texto && p.fila !== 'agora' && fazendo.some((q) => q.id !== p.id && q.texto === p.texto && (q.fila === 'agora' || (q.posicao ?? 0) < (p.posicao ?? 0)))
  const prontas = todos.filter((p) => p.status === 'para-conferir')
  const noAr = todos.filter((p) => p.status === 'no-ar')
  const sel = aberta ? todos.find((p) => p.id === aberta) ?? null : null
  const abrir = (pid: string) => { setAberta(pid); setConfirmar(false); setNaoFicou(false); setNaoFicouTxt(''); setPrintDoc(null); setEsperandoPrint(null) }
  const fechar = () => { setAberta(null); setConfirmar(false); setNaoFicou(false); setPrintDoc(null); setEsperandoPrint(null) }
  const etiqueta = (p: PedidoMud) => (p.origem ? <span className="cel-mud__origem">{ORIGEM_MUDANCA[p.origem]}</span> : null)
  const linha = (p: PedidoMud, sub: string) => (
    <li key={p.id}>
      <button type="button" className="cel-mud__item" onClick={() => abrir(p.id)}>
        <span className="cel-mud__item-txt"><b>{tituloDaMudanca(p)}</b><span className="cel-mud__meta">{etiqueta(p)}{sub && <small>{sub}</small>}</span></span>
        <Seta />
      </button>
    </li>
  )
  // "Com você" e "Com o Atlas" (protótipo aprovado em 26/12/2026 09h16), as mesmas regras do computador.
  const grupos = juntarRepetidas(prontas)
  const quantos = (s: string) => grupos.filter((g) => g.situacao === s).length
  const testandoN = quantos('testando'); const faltaN = quantos('falta'); const atencaoN = quantos('erro') + quantos('nao-deu')
  const marcada = (g: (typeof grupos)[number]) => grupos.length === 1 || (escolha[g.id] ?? jaMarcada(g.situacao))
  const marcadas = grupos.filter(marcada)
  const publicarPrimeiro = marcadas.length > 0 && marcadas.every((g) => jaMarcada(g.situacao))
  const botaoPublicar = <button type="button" className={publicarPrimeiro ? 'cel-botao' : 'cel-botao cel-botao--sec'} disabled={indo || marcadas.length === 0} onClick={() => void fazer('publicar', marcadas.length === grupos.length ? { acao: 'agora' } : { acao: 'escolhidas', ids: marcadas.flatMap((g) => g.itens.map((x) => x.id)) }, 'Pedido enviado: o Atlas publica as mudanças marcadas.').then((ok) => { if (ok) setMandouPublicar(true) })}>{grupos.length === 1 ? (publicarPrimeiro ? 'Publicar' : 'Publicar sem testar') : marcadas.length === 0 ? 'Marque o que publicar' : marcadas.length === grupos.length ? `Publicar as ${grupos.length}` : marcadas.length === 1 ? 'Publicar só a marcada' : `Publicar as ${marcadas.length} marcadas`}</button>
  // Luiz (29/12/2026 21h04, FIO): tocou em "Construir" e a tela seguiu em "Desenhando · 4%" por 40 s. O pedido vai para "Em obra" no toque;
  // o computador também diz que recebeu (indo), então vale mesmo fechando e abrindo o app.
  const recebidos = (lista ?? []).filter((x) => !['servico', 'erro', 'bloqueado', 'aprovado'].includes(x.estado) && !tirados.includes(x.id) && (mandados.includes(x.id) || x.indo === true))
  const listaAtlas = (lista ?? []).filter((x) => (x.estado === 'fila' || x.estado === 'desenhando') && !recebidos.includes(x))
  const listaVoce = (lista ?? []).filter((x) => !listaAtlas.includes(x) && !recebidos.includes(x))
  const esperandoTudo: { id: string; texto?: string; arquivos?: string[]; criado_em: string }[] = [...(recem && !chegou ? [{ id: 'recem', texto: recem.texto, arquivos: recem.arquivos, criado_em: '' }] : []), ...semOsQueJaEntraram(esperando, lista)]
  const esperaVoce = listaVoce.length + (pl ? 1 : 0) + (!pl && mudanca?.guardado ? 1 : 0)
  const numeros: Record<AbaPedidos, number> = {
    desenho: listaAtlas.length + esperandoTudo.length,
    aprovar: esperaVoce,
    obra: recebidos.length + fazendo.length,
    publicar: grupos.length,
    noar: Math.max(noAr.length, mudanca?.noAr ?? 0),
  }
  const vezDele = (a: AbaPedidos) => (a === 'aprovar' || a === 'publicar') && numeros[a] > 0
  const sugerida = ABAS_PEDIDOS.find(vezDele) ?? ABAS_PEDIDOS.find((a) => numeros[a] > 0) ?? null
  if (abaPedidos === null && sugerida) setAbaPedidos(sugerida)
  const abaAtual = abaPedidos ?? sugerida ?? 'obra'
  const itemDaLista = (it: NonNullable<MudancaCelular['lista']>[number]) => (
              <li key={it.id} className="cel-mud__lista-li">
                {!it.lembrete && <div className="cel-mud__desliza">
                  <button type="button" className="cel-mud__tirar-atras" tabIndex={deslizado === it.id ? 0 : -1} aria-hidden={deslizado !== it.id} aria-label={`Tirar o pedido ${it.titulo} da lista`} onClick={() => setConfirmarTirar(it.id)}><Icone nome="lixeira" /><span>Tirar</span></button>
                <button type="button" className={`cel-mud__item${deslizado === it.id ? ' cel-mud__item--deslizado' : ''}`} aria-expanded={itemAberto === it.id}
                  onPointerDown={(e) => { arrasto.current = { id: it.id, x: e.clientX, moveu: false }; ignorarToque.current = false }}
                  onPointerMove={(e) => { const a = arrasto.current; if (!a || a.id !== it.id) return; const dx = e.clientX - a.x; if (Math.abs(dx) > 12) a.moveu = true; if (dx < -40) setDeslizado(it.id); else if (dx > 40) setDeslizado(null) }}
                  onPointerUp={() => { if (arrasto.current?.moveu) ignorarToque.current = true; arrasto.current = null }}
                  onPointerCancel={() => { arrasto.current = null }}
                  onClick={() => { if (ignorarToque.current) { ignorarToque.current = false; return } if (deslizado === it.id) { setDeslizado(null); return } setItemAberto(itemAberto === it.id ? null : it.id); setAjusteItem(''); setVisorItem(null); setConfirmarTirar(null) }}>
                  <span className="cel-mud__item-txt"><b>{it.estado === 'pronto' ? (it.semTela ? <>Aprovar: {it.titulo}</> : <>Aprovar o desenho: {it.titulo}</>) : it.titulo}</b><span className="cel-mud__meta"><small className={`cel-lp__chip cel-lp__chip--${it.estado}`}>{tirados.includes(it.id) ? 'Saindo da lista' : !ligado && (it.estado === 'desenhando' || it.estado === 'fila') ? 'Espera o notebook ligar' : ROTULO_LISTA[it.estado]}{ligado && it.estado === 'desenhando' && it.andamento ? ` · ${it.andamento.pct}%` : ''}</small>{ligado && it.estado === 'desenhando' && it.andamento && <small>{it.andamento.txt}</small>}</span></span>
                </button>
                </div>}
                {it.versaoNovaDe && !tirados.includes(it.versaoNovaDe.id) && it.estado !== 'aprovado' && (
                  <div className="cel-mud__confirma" role="group" aria-label="Versão nova do mesmo arquivo">
                    <span className="cel-sub">Este arquivo é a versão nova do pedido “{it.versaoNovaDe.titulo}”. Construir os dois faria o trabalho duas vezes.</span>
                    <button type="button" className="cel-botao cel-botao--sec" disabled={indo} onClick={() => { const velho = it.versaoNovaDe!.id; void fazer('mudanca', { etapa: 'lista_tirar', id: velho }, 'Combinado: fica só a versão nova.').then((ok) => { if (ok) setTirados((x) => [...x, velho]) }) }}>Ficar só com este</button>
                  </div>
                )}
                {confirmarTirar === it.id && (
                  <div role="alertdialog" aria-label="Tirar este pedido?" className="cel-mud__confirma">
                    <span className="cel-forte">Tirar este pedido?</span>
                    <span className="cel-sub">{it.estado === 'desenhando' ? 'O Atlas para de desenhar este pedido e ele sai da lista. Nada muda no sistema.' : 'Ele sai da lista. Nada muda no sistema.'}</span>
                    <button type="button" className="cel-botao" disabled={indo} onClick={() => { void fazer('mudanca', { etapa: 'lista_tirar', id: it.id }, 'Combinado: o pedido sai da lista.').then((ok) => { if (ok) setTirados((x) => [...x, it.id]) }); setConfirmarTirar(null); setDeslizado(null); setItemAberto(null) }}>Sim, tirar</button>
                    <button type="button" className="cel-link" onClick={() => { setConfirmarTirar(null); setDeslizado(null) }}>Não, manter</button>
                  </div>
                )}
                {it.estado === 'servico' && it.servicos && (
                  <div className="cel-mud__lista-det">
                    <CartaoServico servicos={it.servicos} ocupado={indo} lembrete={it.lembrete} acoes={{
                      guardar: async (s, c) => {
                        const t = c.replace(/\s/g, '')
                        if (!t) return textoDaChave({ erro: 'chave-vazia' })
                        if (!notebook?.chave) return { certo: false, titulo: 'O computador ainda não mandou o cadeado para trancar a chave.', fazer: 'Espere ele ligar com o Atlas aberto e tente de novo.' }
                        const foi = await fazer('mudanca', { etapa: 'servico_chave', servico: s, cifra: await cifrarParaNotebook(notebook.chave, t) }, 'A chave foi, trancada: só o seu notebook abre.')
                        return foi ? { certo: true, titulo: 'A chave foi, trancada.', fazer: 'O computador guarda e testa. O resultado aparece aqui.' } : null
                      },
                      retestar: async (s) => { await fazer('mudanca', { etapa: 'servico_testar', servico: s }, 'Pedido enviado: o computador testa a chave de novo.'); return null },
                      abrir: (s, d) => { const x = it.servicos!.find((y) => y.id === s); const u = d === 'saldo' ? x?.saldo : x?.criar; if (u) window.open(u, '_blank', 'noopener,noreferrer') },
                      ligarFly: () => window.open(SITE_FLY, '_blank', 'noopener,noreferrer'),
                      depois: () => { void fazer('mudanca', { etapa: 'lista_servico_depois', id: it.id }, 'Combinado: o Atlas constrói. A chave que falta continua aqui, em “Com você”.').then((ok) => { if (ok) setMandados((x) => [...x, it.id]) }) },
                    }} />
                    {it.servicos.some((s) => s.id === 'fly' && s.situacao === 'falta') && <span className="cel-sub">Depois de criar a conta no Fly.io, ligue ela em Ajustes, na parte das contas.</span>}
                  </div>
                )}
                {itemAberto === it.id && (
                  <div className="cel-mud__lista-det">
                    <section className="cel-mud__pediu" aria-label="O que você pediu">
                      <span className="cel-rotulo">O que você pediu</span>
                      {it.texto ? <p className="cel-mud__pediu-txt">{it.texto}</p> : !it.arquivos?.length && <span className="cel-sub">Sem texto: o pedido foi só com print ou arquivo.</span>}
                      {!!it.arquivos?.length && <span className="cel-sub"><b>{it.arquivos.length === 1 ? 'Arquivo junto:' : 'Arquivos juntos:'}</b> {it.arquivos.join(', ')}</span>}
                    </section>
                    {it.semTela && <span className="cel-sub">Este pedido não muda nenhuma tela: é só por dentro do sistema.</span>}
                    {(it.estado === 'pronto' || it.estado === 'aprovado') && !it.semTela && <>
                      <button type="button" className="cel-botao" disabled={indo || (esperandoTelas === it.id && !semTelas(it.id))} onClick={() => verTelas(it.id)}>{it.estado === 'pronto' ? 'Ver e aprovar tela por tela' : 'Ver as telas'}</button>
                      {esperandoTelas === it.id && !semTelas(it.id) && <p role="status" className="cel-sub">{ligado ? 'O computador está mandando as telas. Elas abrem aqui sozinhas em alguns segundos.' : 'As telas estão no computador, e ele está desligado. Elas abrem aqui quando ele ligar.'}</p>}
                      {mudanca?.listaNoVisor === it.id && !mudanca.visor && abrirDesenho && !visorItem && <button type="button" className="cel-botao cel-botao--sec" onClick={() => { abrirDesenho().then(setVisorItem, () => setVisorItem(null)) }}>Abrir o desenho</button>}
                      {visorItem && mudanca?.visor && mudanca.listaNoVisor === it.id && <TelasCelular pedido={it.titulo} doc={visorItem} visor={mudanca.visor} ocupado={indo} soVer={it.estado !== 'pronto'} onFechar={() => setVisorItem(null)}
                        onConcluir={(telas) => { void fazer('mudanca', { etapa: 'lista_decidir', id: it.id, telas }, telas.every((x) => x.d === 'aprovada') ? 'Aprovado. Vai junto quando você tocar em Implementar.' : 'Pedido enviado: o Atlas redesenha só as telas que você pediu diferente.').then((foi) => { if (foi) { setVisorItem(null); setItemAberto(null) } }) }} />}
                      {visorItem && !mudanca?.visor && <iframe className="cel-proto__quadro" title={`Como vai ficar: ${it.titulo}`} sandbox="" srcDoc={visorItem} referrerPolicy="no-referrer" />}
                    </>}
                    {it.estado === 'pronto' && (it.semTela || (mudanca?.listaNoVisor === it.id && !mudanca.visor)) && <button type="button" className="cel-botao" disabled={indo} onClick={() => { void fazer('mudanca', { etapa: 'lista_aprovar', id: it.id }, 'Aprovado. Vai junto quando você tocar em Implementar.'); setItemAberto(null) }}>Aprovar</button>}
                    {['aprovado', 'erro'].includes(it.estado) && <>
                      <label htmlFor={idAjusteItem} className="cel-rotulo">O que mudar no desenho</label>
                      <textarea id={idAjusteItem} className="cel-campo" rows={2} value={ajusteItem} onChange={(e) => setAjusteItem(e.target.value)} />
                      <button type="button" className="cel-botao cel-botao--sec" disabled={indo || !ajusteItem.trim()} onClick={() => { void fazer('mudanca', { etapa: 'lista_ajustar', id: it.id, texto: ajusteItem.trim() }, 'Pedido enviado: o Atlas desenha de novo.'); setItemAberto(null); setAjusteItem('') }}>Redesenhar</button>
                    </>}
                    {mudanca?.semVer && !it.semTela && it.estado !== 'servico' && it.estado !== 'bloqueado' && it.estado !== 'aprovado' && <>
                      <button type="button" className="cel-botao cel-botao--sec" disabled={indo} onClick={() => {
                        setMandando(it.id); setMandados((x) => [...x, it.id]); setItemAberto(null); setAbaPedidos('obra')
                        void fazer('mudanca', { etapa: 'lista_construir', id: it.id }, 'Combinado: o Atlas constrói sem mostrar as telas antes.').then((ok) => { setMandando(null); if (ok) limpar() /* o cartão em "Em obra" já diz que recebeu */; else { setMandados((x) => x.filter((y) => y !== it.id)); setAbaPedidos(null) } })
                      }}>{it.estado === 'pronto' ? 'Construir' : 'Construir sem esperar o desenho'}</button>
                      <span className="cel-sub">{it.estado === 'pronto' ? '“Construir” começa já, sem mostrar as telas antes. O sistema no ar só muda quando você publicar.' : 'O Atlas pula o desenho e já constrói. O sistema no ar só muda quando você publicar. Quer ver antes? Espere: o pedido vai sozinho para Aprovar.'}</span>
                    </>}
                    <button type="button" className="cel-link" disabled={indo} onClick={() => setConfirmarTirar(it.id)}>Tirar da lista</button>
                  </div>
                )}
              </li>
  )
  return (
    <section className="cel-mud cel-mud--abas" aria-label="Mudanças">
      {/* Uma aba por etapa (Luiz, 27/12/2026 14h09, protótipo A aprovado). O número fica laranja quando espera ele. */}
      <div className="cel-mud__abas" role="group" aria-label="Etapas dos pedidos">
        {ABAS_PEDIDOS.map((a) => (
          <button key={a} type="button" aria-pressed={abaAtual === a} className={vezDele(a) ? 'cel-mud__aba cel-mud__aba--vez' : 'cel-mud__aba'} onClick={() => { setAbaPedidos(a); setItemAberto(null) }}><b>{numeros[a]}</b> <span>{NOME_ABA_PEDIDOS[a]}</span></button>
        ))}
      </div>
      {avisos}
      {numeros[abaAtual] === 0 && <p className="cel-vazio">{VAZIO_ABA_PEDIDOS[abaAtual]}</p>}
      {abaAtual === 'aprovar' && <>
        {pl && <>
          <b className="cel-momento__tit">O Atlas entendeu assim:</b>
          <span className="cel-momento__txt">{pl.entendi}</span>
          {pl.passos.length > 0 && <ol className="cel-ocorrencia__passos">{pl.passos.map((p) => <li key={p}>{p}</li>)}</ol>}
          {pl.bloqueado ? <p className="cel-sub cel-erro" role="alert">{pl.bloqueado}</p> : <span className="cel-sub">Leva uns {pl.minutos || 30} minutos. O sistema no ar só muda quando você publicar.</span>}
          {mudanca?.previa ? <>
            <b className="cel-momento__tit">Como vai ficar</b>
            <span className="cel-momento__txt">{mudanca.previa.real
              ? <>Print do seu sistema de verdade, com a mudança{mudanca.previa.resumo ? <>: {mudanca.previa.resumo}</> : null}. O Atlas só constrói depois do seu OK.</>
              : <>Desenho {mudanca.previa.desenho} · {mudanca.previa.telas.join(', ') || 'nenhuma tela mudou'}. O Atlas só constrói depois do seu OK.</>}</span>
            {abrirDesenho && (!desenhoDoc || mudanca.previa.visor) && <button type="button" className="cel-botao cel-botao--sec" onClick={() => { setDesenhoErro(''); abrirDesenho().then(setDesenhoDoc, (e: Error) => setDesenhoErro(e.message || 'O desenho não abriu.')) }}>{mudanca.previa.visor ? 'Ver e aprovar tela por tela' : 'Ver o desenho'}</button>}
            {desenhoDoc && !mudanca.previa.visor && <iframe className="cel-proto__quadro" title="Como vai ficar" sandbox="" srcDoc={desenhoDoc} referrerPolicy="no-referrer" />}
            {desenhoDoc && mudanca.previa.visor && <TelasCelular key={mudanca.previa.desenho} pedido={pl.entendi} doc={desenhoDoc} visor={mudanca.previa.visor} ocupado={indo} soVer={!!pl.bloqueado || jaAutorizado} onFechar={() => setDesenhoDoc(null)}
              onConcluir={(ds) => {
                setDesenhoDoc(null)
                const nome = (id: string) => mudanca.previa!.visor!.telas.find((t) => t.id === id)?.nome ?? ''
                if (ds.every((d) => d.d === 'aprovada')) autorizar('Combinado: o Atlas constrói igual ao desenho.')
                else void fazer('mudanca', { etapa: 'desenho_ajustar', texto: ds.map((d) => (d.d === 'ajustar' ? `Na tela "${nome(d.tela)}": ${d.quer}` : `A tela "${nome(d.tela)}" está aprovada: não mude nada nela.`)).join('\n').slice(0, 2000) }, 'Pedido enviado: o Atlas redesenha e mostra aqui.')
              }} />}
            {desenhoErro && <span className="cel-sub cel-erro" role="alert">{desenhoErro}</span>}
            <div className="cel-campo">
              <label htmlFor={idAjuste} className="cel-rotulo">{mudanca.previa.real ? 'O que mudar em como vai ficar' : 'O que mudar no desenho'}</label>
              <input id={idAjuste} value={ajuste} onChange={(e) => setAjuste(e.target.value)} placeholder="Ex.: as setas maiores" />
            </div>
            <div className="cel-momento__acoes">
              <button type="button" className="cel-botao cel-botao--sec" disabled={indo || ajuste.trim().length < 3} onClick={() => { void fazer('mudanca', { etapa: 'desenho_ajustar', texto: ajuste.trim() }, 'Pedido enviado: o Atlas redesenha e mostra aqui.'); setAjuste(''); setDesenhoDoc(null) }}>Redesenhar</button>
              <button type="button" className="cel-botao cel-botao--sec" disabled={indo} onClick={() => void fazer('mudanca', { etapa: 'desistir' }, 'Combinado: o desenho foi desfeito e nada mudou.')}>Desistir</button>
              {!pl.bloqueado && !jaAutorizado && <button type="button" className="cel-botao" disabled={indo} onClick={() => autorizar('Combinado: o Atlas constrói igual ao desenho.')}>Está assim, pode construir</button>}
            </div>
          </> : jaAutorizado ? null : (
            <div className="cel-momento__acoes">
              <button type="button" className="cel-botao cel-botao--sec" disabled={indo} onClick={() => { setTexto(''); setPedindo(true) }}>Não era isso, pedir de novo</button>
              {!pl.bloqueado && <button type="button" className="cel-botao" disabled={indo} onClick={() => autorizar('Combinado: o Atlas começa a mudança.')}>Pode fazer</button>}
            </div>
          )}
          {jaAutorizado && <p role="status" className="cel-sub cel-momento__nota">Autorizado: o notebook começa em até 20 segundos. Você não precisa tocar de novo.</p>}
        </>}
        {!pl && mudanca?.guardado && (
          <div className="cel-mud__guardado" role="group" aria-label="Pedido guardado">
            <span className="cel-rotulo">Pedido guardado{horaBrasilia(mudanca.guardado.criadoEm) ? ` · ${horaBrasilia(mudanca.guardado.criadoEm)}` : ''}</span>
            <b>“{mudanca.guardado.texto}”</b>
            <span className="cel-sub">Ficou guardado no computador: o Claude não terminou de ler (o Atlas fechou ou deu erro). Nada se perdeu.</span>
            <div className="cel-momento__acoes">
              <button type="button" className="cel-botao" disabled={indo} onClick={() => void fazer('mudanca', { etapa: 'continuar_guardado' }, 'Pedido enviado: o Claude lê de novo e mostra aqui o que entendeu.')}>Continuar de onde parou</button>
              <button type="button" className="cel-botao cel-botao--sec" disabled={indo} onClick={() => void fazer('mudanca', { etapa: 'descartar_guardado' }, 'Combinado: o pedido foi descartado.')}>Descartar</button>
            </div>
          </div>
        )}
        {listaVoce.length > 0 && <ul className="cel-lista" aria-label="Seus pedidos">{listaVoce.map(itemDaLista)}</ul>}
        {aprovadosLista > 0 && <button type="button" className="cel-botao" disabled={indo} onClick={() => void fazer('mudanca', { etapa: 'lista_implementar' }, 'Combinado: os aprovados foram para a obra. O Atlas avisa quando ficarem prontos.')}>{aprovadosLista === 1 ? 'Implementar 1 aprovado' : `Implementar ${aprovadosLista} aprovados`}</button>}
      </>}
      {abaAtual === 'desenho' && <>
        {!ligado && listaAtlas.length > 0 && <span className="cel-sub" role="status">O notebook está desligado: quem desenha e constrói é ele. Os pedidos continuam sozinhos quando ele ligar com o Atlas aberto.</span>}
        {esperandoTudo.map((e) => (
          <div key={e.id} className="cel-mud__guardado" role="group" aria-label="Pedido esperando o notebook">
            <span className="cel-rotulo">{e.id === 'recem' ? 'Mandando o pedido' : atualizando ? 'Esperando o Atlas voltar' : ligado ? 'O notebook está lendo' : 'Esperando o notebook ligar'}{horaBrasilia(e.criado_em) ? ` · ${horaBrasilia(e.criado_em)}` : ''}</span>
            {e.texto && <TextoDoPedido texto={e.texto} />}
            {!!e.arquivos?.length && <span className="cel-sub cel-mud__arquivos"><Icone nome="clipe" />{e.arquivos.join(' · ')}</span>}
            <span className="cel-sub">{atualizando ? 'O Atlas está se atualizando no notebook. Ele lê o seu pedido assim que voltar, em uns 2 minutos.' : ligado ? 'Já já o Atlas mostra aqui o que entendeu.' : 'O pedido está guardado. Quando o notebook ligar, o Atlas lê e mostra aqui o que entendeu. Nada se perde.'}</span>
          </div>
        ))}
        {listaAtlas.length > 0 && ligado && <span className="cel-sub">O Atlas está desenhando. Quando ficar pronto, vai para Aprovar.</span>}
        {listaAtlas.length > 0 && <ul className="cel-lista" aria-label="Pedidos sendo desenhados">{listaAtlas.map(itemDaLista)}</ul>}
      </>}
      {abaAtual === 'obra' && <>
        {numeros.obra > 0 && ligado && !paradaPorVoce && !fazendo.some((p) => p.andamento && p.andamento !== 'publicando') && <span className="cel-sub">O Atlas está cuidando destes. Você não precisa fazer nada.</span>}
        {recebidos.map((it) => (
          <div key={it.id} className="cel-mud__fazendo" role="group" aria-label={`Recebido: ${it.titulo}`}>
            <span className="cel-mud__item-txt"><b>{it.titulo}</b></span>
            <small role="status">{mandando === it.id ? 'Mandando para a obra…' : ligado ? 'Recebido. Começando a construir…' : 'Recebido. Começa quando o notebook ligar.'}</small>
            {ligado && mandando !== it.id && <small>O Atlas está lendo o pedido. Leva até 1 minuto.</small>}
          </div>
        ))}
        {fazendo.length > 0 && (
          <div role="group" aria-label={`Fazendo agora · ${fazendo.length}`} className="cel-mud__grupo">
            {fazendo.map((p) => (
              <div key={p.id} className="cel-mud__fazendo">
                <div className="cel-mud__fazendo-topo">
                  <span className="cel-mud__item-txt"><b>{tituloDaMudanca(p)}</b><span className="cel-mud__meta">{etiqueta(p)}</span></span>
                  {p.podeCancelar && !cancelando.includes(p.id) && <button type="button" className="cel-mud__mini" disabled={indo} onClick={() => void fazer('mudanca', { etapa: 'cancelar', id: p.id }, 'Pedido de cancelar enviado.').then((ok) => { if (ok) setCancelando((x) => [...x, p.id]) })}>Cancelar</button>}
                </div>
                {p.origem === 'vistoria' && <small>{noar?.fase === 'corrigindo' ? 'O Atlas achou isto antes de publicar. Quando a correção terminar, ele publica sozinho.' : 'O Atlas achou isto antes de publicar.'}</small>}
                {cancelando.includes(p.id) && <small className="cel-mud__travou" role="status">{ligado ? 'Cancelando… some daqui em alguns segundos.' : 'Cancelamento pedido. Acontece quando o notebook ligar.'}</small>}
                {p.fila === 'agora' && typeof p.pct === 'number'
                  ? <><div className={`cel-mud__barra${paradaPorVoce || p.andamento === 'publicando' ? ' cel-mud__barra--parada' : ''}`} aria-hidden="true"><div style={{ width: `${p.pct}%` }} /></div><small>{p.andamento === 'publicando' ? `Pausado enquanto publica · ${p.pct}%` : paradaPorVoce ? `Parada · ${p.pct}% · espera você na aba Obra` : `${p.etapa === 'testando' ? 'Testando agora' : 'Construindo agora'} · ${p.pct}%${p.terminaEm ? ` · termina por volta das ${quandoPronta(p.terminaEm).split(', ')[1]}` : ''}`}</small></>
                  : p.andamento === 'teste' || p.andamento === 'publicar' || p.andamento === 'publicando' ? null : <small>{p.fila === 'fila' ? `${p.posicao ? `${p.posicao}ª da fila` : 'Esperando a vez'}: ${!ligado ? 'começa quando o notebook ligar' : `começa sozinha${publicando && !fazendo.some((q) => q.fila === 'agora') ? ' quando a publicação terminar' : p.comecaEm ? ` por volta das ${quandoPronta(p.comecaEm).split(', ')[1]}` : ' quando a anterior terminar'}`}` : paradaPorVoce ? 'Parada · espera você na aba Obra' : 'Sendo feita agora'}</small>}
                {p.andamento && !(paradaPorVoce && p.fila === 'agora') && <small className={p.andamento === 'publicando' ? undefined : 'cel-mud__travou'}>{TEXTO_ANDAMENTO[p.andamento]}</small>}
                {p.andamento === 'publicar' && <button type="button" className="cel-botao" disabled={indo} onClick={() => void fazer('publicar', { acao: 'agora' }, 'Pedido enviado: o Atlas publica o que está pronto.')}>Publicar agora</button>}
                {repetido(p) && <small className="cel-mud__travou">Repetido: é igual a outro pedido da lista. Pode cancelar este.</small>}
              </div>
            ))}
          </div>
        )}
      </>}
      {abaAtual === 'publicar' && <>
        {grupos.length > 0 && (
          <div className="cel-mud__prontas" role="group" aria-label={grupos.length === 1 ? 'Publicar 1 mudança' : `Publicar ${grupos.length} mudanças`}>
            {grupos.length > 1 && testandoN === 0 && !publicando && !mandouPublicar && <span>Deixe marcadas as que vão para o ar agora. As outras continuam prontas, esperando você.</span>}
            <ul className="cel-mud__lista" aria-label="Mudanças prontas">{grupos.map((g) => {
              const resultado = resultadoDoTeste(g.itens.find((x) => x.prova !== 'vista') ?? g.principal)
              return (
                <li key={g.id} className="cel-mud__pronta">
                  {grupos.length > 1 && <input type="checkbox" className="cel-mud__marca" checked={marcada(g)} disabled={indo || testandoN > 0 || publicando || mandouPublicar} aria-label={`Publicar: ${tituloDaMudanca(g.principal)}`} onChange={(e) => { const v = e.target.checked; setEscolha((x) => ({ ...x, [g.id]: v })) }} />}
                  <button type="button" className="cel-mud__item" onClick={() => abrir(g.principal.id)}>
                    <span className="cel-mud__item-txt"><b>{tituloDaMudanca(g.principal)}</b><span className="cel-mud__meta">{etiqueta(g.principal)}<small>{ROTULO_SITUACAO[g.situacao]}{g.itens.length > 1 ? ` · você pediu ${g.itens.length} vezes` : ''}</small></span></span>
                    <Seta />
                  </button>
                  {resultado && (g.situacao === 'erro' || g.situacao === 'nao-deu') && <span className="cel-sub cel-mud__resultado">{resultado}</span>}
                </li>
              )
            })}</ul>
            {noar?.fase === 'corrigindo' ? (
              <div role="status" aria-label="Esperando uma correção" className="cel-mud__publicando">
                <strong>Esperando uma correção</strong>
                <span>O Atlas achou um ponto para corrigir antes de publicar e já está cuidando dele. Quando terminar, ele publica sozinho. Você não precisa tocar de novo.</span>
              </div>
            ) : publicando ? (
              <div role="status" aria-label="Publicando agora" className="cel-mud__publicando">
                <strong>Publicando agora</strong>
                {passoPub >= 0 && <>
                  <div className="cel-mud__barra" aria-hidden="true"><div style={{ width: `${Math.max(4, Math.round(passoPub / passosPub.length * 100))}%` }} /></div>
                  <span>{`Passo ${passoPub + 1} de ${passosPub.length}: ${passosPub[passoPub].titulo}`}</span>
                </>}
                <span>Costuma levar uns 5 minutos. Você não precisa tocar de novo.</span>
              </div>
            ) : mandouPublicar ? (
              <div role="status" className="cel-mud__publicando">
                <strong>{ligado ? 'Começando a publicação' : 'Publica quando o notebook ligar'}</strong>
                <span>{ligado ? 'O notebook começa em até 20 segundos. O andamento aparece aqui.' : 'O pedido está guardado. Você não precisa tocar de novo.'}</span>
              </div>
            ) : testandoN > 0 ? <span role="status"><strong>O Atlas está testando.</strong> Leva alguns minutos cada. O resultado aparece aqui, embaixo do nome da mudança.</span> : <>
              {faltaN > 0 ? <span><strong>Falta o Atlas testar {faltaN}.</strong> {ligado ? 'Ele testa no seu computador e avisa aqui.' : 'Ele testa no seu computador assim que ele ligar.'}</span>
                : atencaoN > 0 ? <span><strong>{atencaoN === 1 ? '1 precisa de atenção.' : `${atencaoN} precisam de atenção.`}</strong> Está escrito acima o que fazer.</span>
                  : <span>{grupos.length === 1 ? 'Ela foi testada.' : 'Todas foram testadas.'} O sistema no ar só muda quando você publicar.</span>}
              {falhaPublicar && <span className="cel-erro" role="alert">{falhaPublicar}</span>}
              <div className="cel-mud__publicar">
                {publicarPrimeiro && botaoPublicar}
                {faltaN + atencaoN > 0 && <button type="button" className={publicarPrimeiro ? 'cel-botao cel-botao--sec' : 'cel-botao'} disabled={indo} onClick={() => void fazer('mudanca', { etapa: 'testar_prontas' }, 'Pedido enviado: o Atlas testa e mostra o resultado aqui.')}>{faltaN === 0 ? 'Testar de novo' : faltaN === 1 ? 'Testar agora' : `Testar as ${faltaN} agora`}</button>}
                {!publicarPrimeiro && botaoPublicar}
              </div>
              {!ligado && marcadas.length > 0 && marcadas.length < grupos.length && <span className="cel-sub">Publicar só algumas é feito pelo seu computador: começa quando ele ligar com o Atlas aberto.</span>}
            </>}
          </div>
        )}
      </>}
      {abaAtual === 'noar' && noAr.length > 0 && numeros.noar > noAr.length && <span className="cel-sub">{`As ${noAr.length} mais novas, de ${numeros.noar}.`}</span>}
      {abaAtual === 'noar' && noAr.length > 0 && <ul className="cel-mud__lista" aria-label="Já no ar">{noAr.map((p) => linha(p, 'No ar'))}</ul>}
      {/* Sempre embaixo, em qualquer aba (Luiz, 27/12/2026 17h22). */}
      <div className="cel-mud__rodape">
        <button type="button" className="cel-mud__pedir" onClick={() => setPedindo(true)}>
          <span className="cel-mud__pedir-mic" aria-hidden="true"><Icone nome="microfone" tamanho={28} /></span>
          <span className="cel-mud__item-txt"><b>Pedir mudança</b><small>Fale ou escreva o que quer mudar</small></span>
          <Seta />
        </button>
      </div>
      {sel && (
        <div className="cel-mud__tela" role="dialog" aria-modal="true" aria-labelledby={idTit}>
          <header className="cel-mud__topo">
            <button type="button" className="cel-mud__voltar" aria-label="Voltar para as mudanças" onClick={fechar}><SetaVoltar /></button>
            <span className="cel-rotulo">{STATUS_MUDANCA[sel.status]}</span>
          </header>
          <div className="cel-mud__corpo">
            <b id={idTit} className="cel-mud__titulo">{tituloDaMudanca(sel)}</b>
            <span className="cel-mud__meta">{etiqueta(sel)}{sel.status === 'para-conferir' && <small className="cel-mud__ok">● Pronta{sel.prontoEm ? ` ${quandoPronta(sel.prontoEm)}` : ''}</small>}</span>
            {sel.status === 'para-conferir' && <p className={`cel-mud__prova cel-mud__prova--${sel.prova ?? 'sem-prova'}`}>{sel.respostaTeste ? sel.respostaTeste : situacaoDoTeste(sel) === 'nao-deu' ? resultadoDoTeste(sel) : situacaoDoTeste(sel) === 'erro' ? 'O Atlas abriu o sistema e a tela mostrou erro. Toque em “Não ficou assim”: o Atlas conserta.' : ROTULO_SITUACAO[situacaoDoTeste(sel)]}</p>}
            {sel.texto && sel.origem !== 'vistoria' && <><span className="cel-rotulo">Você pediu</span><p className="cel-mud__pedido">“{sel.texto}”</p></>}
            {sel.origem === 'vistoria' && <p className="cel-sub">O Atlas achou isto antes de publicar.</p>}
            {(sel.combinado?.length ?? 0) > 1 && <>
              <span className="cel-rotulo">O que o Atlas combinou fazer</span>
              <ul className="cel-mud__fez">{sel.combinado!.slice(1).map((c) => <li key={c}>{c}</li>)}</ul>
            </>}
            {printDoc && <iframe className="cel-proto__quadro" title="Como ficou" sandbox="" srcDoc={printDoc} referrerPolicy="no-referrer" />}
            {esperandoPrint === sel.id && <p role="status" className="cel-sub">O notebook está mandando o print. Ele abre aqui sozinho em alguns segundos.</p>}
            {naoFicou && (
              <div className="cel-campo">
                <label htmlFor={idNaoFicou} className="cel-rotulo">O que ficou diferente</label>
                <input id={idNaoFicou} value={naoFicouTxt} onChange={(e) => setNaoFicouTxt(e.target.value)} placeholder="Ex.: a foto abre pequena" />
                <button type="button" className="cel-botao" disabled={indo || naoFicouTxt.trim().length < 3} onClick={() => { void fazer('mudanca', { etapa: 'nao_ficou', id: sel.id, texto: naoFicouTxt.trim() }, 'Combinado: o Atlas ajusta esta mesma mudança.'); fechar() }}>Ajustar esta mudança</button>
              </div>
            )}
            {confirmar && (
              <div role="alert" className="cel-mud__confirma">
                <span>Descartar desfaz esta mudança. O que está no ar não muda. Quer mesmo?</span>
                <div className="cel-momento__acoes">
                  <button type="button" className="cel-botao cel-mud__perigo" disabled={indo} onClick={() => { void fazer('mudanca', { etapa: 'descartar', id: sel.id }, 'Pedido de descartar enviado.'); fechar() }}>Sim, descartar</button>
                  <button type="button" className="cel-botao cel-botao--sec" onClick={() => setConfirmar(false)}>Não</button>
                </div>
              </div>
            )}
          </div>
          {sel.temPrint && !printDoc && (
            <div className="cel-mud__rodape cel-mud__rodape--principal">
              <button type="button" className="cel-botao" disabled={indo || esperandoPrint === sel.id} onClick={() => {
                if (printPronto === sel.id && abrirDesenho) { abrirDesenho().then(setPrintDoc, () => {}); return }
                setEsperandoPrint(sel.id); void fazer('mudanca', { etapa: 'ver', id: sel.id }, 'Pedido enviado: o notebook manda o print de como ficou.')
              }}>Ver como ficou</button>
            </div>
          )}
          <footer className="cel-mud__rodape">
            {!naoFicou && <button type="button" className="cel-botao cel-botao--sec" disabled={indo} onClick={() => { setNaoFicou(true); setConfirmar(false) }}>Não ficou assim</button>}
            {sel.podeDescartar && !confirmar && <button type="button" className="cel-botao cel-botao--sec cel-mud__descartar" disabled={indo} onClick={() => { setConfirmar(true); setNaoFicou(false) }}>Descartar</button>}
          </footer>
        </div>
      )}
      {pedindo && (
        <div className="cel-mud__tela" role="dialog" aria-modal="true" aria-labelledby={idPedir}>
          <header className="cel-mud__topo">
            <button type="button" className="cel-mud__voltar" aria-label="Voltar para as mudanças" onClick={() => setPedindo(false)}><SetaVoltar /></button>
            <b id={idPedir} className="cel-mud__titulo">Pedir mudança</b>
          </header>
          <div className="cel-mud__corpo">
            <span className="cel-momento__txt">Fale do seu jeito o que quer mudar ou o que não está funcionando. O Atlas explica o que entendeu antes de mexer em qualquer coisa.</span>
            {suportado && (
              <div className="cel-mud__falar">
                <button type="button" className={`cel-mud__mic${gravando ? ' cel-mud__mic--gravando' : ''}`} aria-label={gravando ? 'Terminei de falar' : 'Começar a falar'} aria-pressed={gravando} onClick={alternar}><Icone nome="microfone" tamanho={44} /></button>
                <span className="cel-sub">{gravando ? 'Estou ouvindo… toque de novo para terminar' : 'Toque e fale'}</span>
              </div>
            )}
            <div className="cel-campo">
              <label htmlFor={id} className="cel-rotulo">O que você quer mudar</label>
              <textarea id={id} rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} />
              {textoLongo && <span className="cel-sub" role="status">Texto longo: ele vai como arquivo, trancado, inteiro. Só o seu notebook abre.</span>}
            </div>
            {fotos.length > 0 && <span className="cel-sub" role="status">{fotos.length === 1 ? '1 print vai junto' : `${fotos.length} prints vão junto`}</span>}
            {fotoAviso && <span className="cel-sub" role="status">{fotoAviso}</span>}
            {docs.length > 0 && <span className="cel-sub" role="status"><b>{docs.length === 1 ? 'Arquivo pronto para ir:' : 'Arquivos prontos para ir:'}</b> {docs.map((d) => d.nome).join(', ')}</span>}
            {docAviso && <span className="cel-sub" role="status">{docAviso}</span>}
            {subirArquivo && docs.length < 3 && <>
              <input id={idDoc} className="cel-mud__arquivo" type="file" accept={TIPOS_ARQUIVO.map((t) => `.${t}`).join(',')} disabled={subindoDoc} onChange={(e) => { void subirDoc(e.target.files?.[0]); e.target.value = '' }} />
              <label htmlFor={idDoc} className="cel-botao cel-botao--sec cel-mud__foto">Mandar um arquivo (.md, PDF, Word…)</label>
            </>}
          </div>
          <footer className="cel-mud__rodape">
            {mandarFoto && fotos.length < 3 && <>
              <label htmlFor={idFoto} className="cel-botao cel-botao--sec cel-mud__foto">Mandar um print</label>
              <input id={idFoto} className="cel-mud__arquivo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { void subirFoto(e.target.files?.[0]); e.target.value = '' }} />
            </>}
            <button type="button" className="cel-botao" disabled={indo || subindoDoc || (texto.trim().length < 3 && fotos.length === 0 && docs.length === 0)} onClick={() => { void mandarPedido() }}>{lista ? 'Mandar para a lista' : 'Mandar o pedido'}</button>
          </footer>
        </div>
      )}
    </section>
  )
}

// ── Revisão geral (Luiz, 07/12/2026: protótipo aprovado nas telas do celular, com a revisão permanente) ──
/** Melhoria no login (caminho 2): o sistema manda link por e-mail; "Aplicar" manda o pedido de mudança já escrito. */
export function CartaoMelhoriaLogin({ texto, ligado, pedir }: { texto: string; ligado: boolean; pedir: Pedir }) {
  const { indo, fazer, avisos } = useEnviar(pedir, ligado)
  const [escondido, setEscondido] = useState(false)
  if (escondido) return null
  return (
    <section className="cel-cartao cel-cartao--sel cel-linha" aria-label="Melhoria no login" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
      <span className="cel-linha" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 12 }}><span className="cel-bolinha"><Icone nome="link" /></span><span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}><span className="cel-forte">Melhoria no login</span><span className="cel-sub">O Atlas ficou melhor desde que este sistema foi construído.</span></span></span>
      <span className="cel-texto">Hoje o sistema manda um link por e-mail para entrar e criar a senha nova. Esse link pode chegar vencido. Trocando por um código de 6 números, a pessoa digita o código e entra.</span>
      <span className="cel-sub">O pedido já vem escrito. Você vê como a tela vai ficar antes de aprovar.</span>
      <button type="button" className="cel-botao" disabled={indo} onClick={() => void fazer('mudanca', { etapa: 'entender', texto }, 'Pedido enviado: o Atlas mostra aqui o que entendeu.')}>Aplicar</button>
      <button type="button" className="cel-link cel-link--centro" disabled={indo} onClick={() => setEscondido(true)}>Agora não</button>
      {avisos}
    </section>
  )
}

export function CartaoRevisao({ revisao: r, ligado, pedir, agora = new Date() }: { revisao: EstadoRevisao; ligado: boolean; pedir: Pedir; agora?: Date }) {
  const { indo, fazer, avisos } = useEnviar(pedir, ligado)
  const [vendo, setVendo] = useState(false)
  const iniciar = () => fazer('revisao_geral', { acao: 'iniciar' }, 'Pedido enviado: os especialistas começam a conferir.')
  if (r.situacao === 'nunca' && r.convite) {
    return (
      <section className="cel-cartao cel-cartao--sel cel-linha" aria-label="Revisão geral" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <span className="cel-linha" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 12 }}><span className="cel-bolinha"><Icone nome="lupa" /></span><span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}><span className="cel-forte">Revisão geral</span><span className="cel-sub">O Atlas ficou mais exigente desde que este sistema foi construído.</span></span></span>
        <span className="cel-texto">Quer que os especialistas do Atlas confiram o seu sistema inteiro, do começo ao fim? Eles só olham e testam. Nada muda sem você aprovar.</span>
        <span className="cel-sub">Leva de 20 a 40 minutos e usa a sua cota do Claude. Pode sair desta tela: o Atlas avisa quando terminar.</span>
        <button type="button" className="cel-botao" disabled={indo} onClick={() => void iniciar()}>Fazer a revisão geral</button>
        <button type="button" className="cel-link cel-link--centro" disabled={indo} onClick={() => void fazer('revisao_geral', { acao: 'dispensar' }, 'Combinado: a revisão fica guardada aqui para quando você quiser.')}>Agora não</button>
        {avisos}
      </section>
    )
  }
  const emDia = r.situacao === 'em-dia'
  return (
    <section className="cel-cartao cel-linha" aria-label="Revisão geral" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
      <span className="cel-linha" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 12 }}>
        <span className="cel-bolinha"><Icone nome={emDia ? 'check' : 'lupa'} /></span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}><span className="cel-forte">{emDia ? 'Revisão geral em dia' : 'Revisão geral'}</span><span className="cel-sub">{resumoRevisao(r, agora)}</span></span>
      </span>
      {emDia && <span className="cel-sub">O sistema é o mesmo que os especialistas já conferiram. Não precisa gastar a sua cota de novo.</span>}
      {r.situacao === 'revisando' && <>
        <span className="cel-barra" role="progressbar" aria-label="Avanço da revisão geral" aria-valuenow={r.pct ?? 0} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${r.pct ?? 0}%` }} /></span>
        <ul className="cel-passos" aria-label="Passos da revisão">{(r.passos ?? []).map((p) => <li key={p.nome} data-feito={p.feito ? 'sim' : 'nao'}><Icone nome={p.feito ? 'check' : 'relogio'} tamanho={16} />{p.nome}</li>)}</ul>
        <span className="cel-sub">O seu sistema continua no ar, igual. A revisão só lê e testa.</span>
      </>}
      {r.conserto && <span className="cel-sub">O conserto está na obra (pedido {r.conserto.pedido}). Você acompanha pelas notícias da obra.</span>}
      {r.ultima && r.situacao !== 'revisando' && <button type="button" className="cel-botao cel-botao--sec" onClick={() => setVendo(true)}>Ver o resultado</button>}
      {(r.situacao === 'nunca' || r.situacao === 'pronta') && <button type="button" className={r.ultima ? 'cel-link cel-link--centro' : 'cel-botao'} disabled={indo} onClick={() => void iniciar()}>Fazer a revisão geral</button>}
      {avisos}
      {vendo && r.ultima && <FolhaRevisao r={r.ultima} indo={indo} onFechar={() => setVendo(false)} consertar={async (ids) => { await fazer('revisao_geral', { acao: 'consertar', ids }, 'Pedido enviado: o conserto entra na obra como uma etapa.') }} />}
    </section>
  )
}

function FolhaRevisao({ r, indo, onFechar, consertar }: { r: ResultadoRevisao; indo: boolean; onFechar: () => void; consertar: (ids: string[] | 'todos') => Promise<void> }) {
  const [escolhendo, setEscolhendo] = useState(false)
  const [marcados, setMarcados] = useState<string[]>([])
  return (
    <div className="cel-folha" role="dialog" aria-label="Resultado da revisão geral">
      <div className="cel-folha__fundo" onClick={onFechar} />
      <div className="cel-folha__in">
        <Alca onFechar={onFechar} />
        <div className="cel-folha__topo"><span className="cel-rotulo">Resultado da revisão geral</span><button type="button" className="cel-voltar" aria-label="Fechar o resultado" onClick={onFechar}>✕</button></div>
        <div className="cel-folha__chat">
          <p className="cel-texto">{fraseDoResultado(r)}</p>
          {r.achados.map((a) => (
            <div key={a.id} className="cel-cartao cel-achado">
              {escolhendo
                ? <label className="cel-achado__escolha"><input type="checkbox" checked={marcados.includes(a.id)} onChange={(e) => setMarcados((m) => e.target.checked ? [...m, a.id] : m.filter((x) => x !== a.id))} /><span><b>{a.titulo}</b></span></label>
                : <span className="cel-forte">{a.titulo}</span>}
              <span className={`cel-selo ${a.classe === 'consertar' ? 'cel-selo--consertar' : 'cel-selo--melhorar'}`}>{a.classe === 'consertar' ? 'CONSERTAR' : 'MELHORAR'}</span>
              <span className="cel-sub">{a.explica}</span>
            </div>
          ))}
          {r.certo.length > 0 && <div className="cel-cartao"><span className="cel-rotulo">Conferido e certo</span><span className="cel-sub">{r.certo.join(' · ')}</span></div>}
        </div>
        {r.achados.length > 0 && (escolhendo
          ? <button type="button" className="cel-botao" disabled={indo || marcados.length === 0} onClick={() => void consertar(marcados)}>Consertar os escolhidos</button>
          : <button type="button" className="cel-botao cel-botao--sec" onClick={() => setEscolhendo(true)}>Escolher o que consertar</button>)}
        {r.achados.length > 0 && <button type="button" className="cel-botao" disabled={indo} onClick={() => void consertar('todos')}>Consertar tudo</button>}
      </div>
    </div>
  )
}

