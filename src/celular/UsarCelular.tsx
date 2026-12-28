// Luiz, 11/12/2026 18h15 (protótipo aprovado às 18h16): "Quando o usuário acessar essa tela com o app 100%, o que ele quer é
// usar!". O cartão "Usar o <obra>" vai no topo da obra pronta: fora do ar, um toque para colocar no ar; no ar, abrir, instalar
// no celular (o iPhone não deixa um botão instalar app de site: são 3 toques no Safari) e mandar o link.
import { useId, useState } from 'react'
import type { NoArCelular } from '../app/celular-remoto'
import { Icone } from '../ui/Icone'
import { Alca } from './Alca'
import type { Pedir } from './TudoCelular'

export type Sistema = 'ios' | 'android' | 'outro'
export function sistemaDoCelular(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent): Sistema {
  return /iPhone|iPad|iPod/i.test(ua) ? 'ios' : /Android/i.test(ua) ? 'android' : 'outro'
}

/** O endereço .vercel.app a partir do nome da obra (3 a 50 letras: minúsculas, números e hífen). */
export function enderecoSugerido(nome: string): string {
  let s = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '')
  if (s.length < 3) s = `${s || 'meu'}-app`
  return s
}

export function CartaoUsar({ nome, noar, ligado, pedir, sistema = sistemaDoCelular(), naNuvem = false }: { nome: string; noar: NoArCelular | null | undefined; ligado: boolean; pedir: Pedir; sistema?: Sistema; /** A nuvem do GitHub assume com o computador desligado (Luiz, 11/12/2026). */ naNuvem?: boolean }) {
  const [indo, setIndo] = useState(false)
  const [recado, setRecado] = useState<{ texto: string; erro: boolean } | null>(null)
  const [instalar, setInstalar] = useState(false)
  const quando = ligado ? 'O notebook faz em até 20 segundos.' : noar?.soNoComputador ? 'O computador está desligado, e só ele publica este sistema. O pedido está guardado: ele publica sozinho assim que o Atlas abrir lá.' : naNuvem ? 'O computador está desligado: a nuvem do seu GitHub coloca no ar (leva uns 5 a 10 minutos).' : 'O notebook está desligado: ele faz assim que ligar.'
  const fazer = async (dados: Record<string, unknown>, ok: string) => {
    setIndo(true); setRecado(null)
    try { await pedir('publicar', dados); setRecado({ texto: `${ok} ${quando}`, erro: false }) } catch (e) { setRecado({ texto: e instanceof Error ? e.message : 'Não deu para mandar agora. Tente de novo.', erro: true }) } finally { setIndo(false) }
  }
  // Luiz (25/12/2026 13h36, FIO): no ar com o endereço vazio mostrava "Colocar no ar". O nome já diz o endereço da Vercel.
  const endereco = noar?.fase === 'noar' ? (noar.endereco || (noar.nome && /^[a-z0-9-]{3,63}$/.test(noar.nome) ? `https://${noar.nome}.vercel.app` : null)) : null
  const mandarLink = async () => {
    if (!endereco) return
    try {
      if (navigator.share) { await navigator.share({ title: nome, url: endereco }); return }
      await navigator.clipboard.writeText(endereco); setRecado({ texto: 'Link copiado. É só colar na conversa.', erro: false })
    } catch { /* a pessoa desistiu de compartilhar */ }
  }
  const avisos = recado && <p role={recado.erro ? 'alert' : 'status'} className={`cel-sub${recado.erro ? ' cel-erro' : ''}`}>{recado.texto}</p>
  return (
    <section className="cel-cartao cel-usar" aria-label={`Usar o ${nome}`}>
      <span className="cel-rotulo" style={{ color: 'var(--lime)' }}>{endereco ? `Usar o ${nome} · no ar` : `Usar o ${nome}`}</span>
      {endereco ? <>
        <b className="cel-forte" style={{ fontSize: 20 }}>{`Seu ${nome} está no ar`}</b>
        <span className="cel-usar__end">{endereco.replace(/^https:\/\//, '')}</span>
        <a className="cel-botao" href={endereco} target="_blank" rel="noopener noreferrer">{`Abrir o ${nome}`} <Icone nome="seta" tamanho={16} /></a>
        <button type="button" className="cel-botao cel-botao--sec" onClick={() => setInstalar(true)}>Instalar no celular</button>
        {noar?.acesso && <PrimeiroAcesso nome={nome} acesso={noar.acesso} />}
        <button type="button" className="cel-botao cel-botao--sec" onClick={() => void mandarLink()}>Mandar o link para alguém</button>
        {noar?.novidade
          ? <button type="button" className="cel-botao cel-botao--sec" disabled={indo} onClick={() => void fazer({ acao: 'colocar', nome: noar.nome ?? enderecoSugerido(nome) }, 'Pedido enviado: o Atlas publica a versão nova.')}>Publicar a versão nova</button>
          : <button type="button" className="cel-link" disabled={indo} onClick={() => void fazer({ acao: 'agora' }, 'Pedido enviado: o Atlas publica de novo o que está pronto.')}>Publicar agora</button>}
      </> : <>
        <b className="cel-forte" style={{ fontSize: 20 }}>{`Seu ${nome} está pronto. Falta 1 passo para usar.`}</b>
        <span className="cel-sub">{`Colocar no ar cria o endereço do seu ${nome} na internet. Depois é só abrir no celular, como um aplicativo.`}</span>
        <button type="button" className="cel-botao" disabled={indo} onClick={() => void fazer({ acao: 'colocar', nome: enderecoSugerido(nome) }, `Pedido enviado: o Atlas coloca no ar em ${enderecoSugerido(nome)}.vercel.app.`)}>Colocar no ar</button>
        <span className="cel-sub" style={{ fontSize: 13 }}>De graça, nas suas contas. Leva uns 10 minutos. O Atlas avisa aqui quando terminar.</span>
      </>}
      {avisos}
      {instalar && endereco && <FolhaInstalar nome={nome} endereco={endereco} sistema={sistema} onFechar={() => setInstalar(false)} />}
    </section>
  )
}

function FolhaInstalar({ nome, endereco, sistema, onFechar }: { nome: string; endereco: string; sistema: Sistema; onFechar: () => void }) {
  const id = useId()
  const android = sistema === 'android'
  const passos = android
    ? [<>Toque em <b>Abrir no Chrome</b> (logo abaixo).</>, <>No Chrome, toque nos <b>três pontinhos</b> no canto de cima.</>, <>Toque em <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>) e confirme.</>]
    : [<>Toque em <b>Abrir no Safari</b> (logo abaixo).</>, <>No Safari, toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</>, <>Toque em <b>Adicionar à Tela de Início</b> e depois em <b>Adicionar</b>.</>]
  return (
    <div className="cel-folha" role="dialog" aria-modal="true" aria-labelledby={id}>
      <div className="cel-folha__fundo" onClick={onFechar} />
      <div className="cel-folha__in cel-folha__in--curta">
        <Alca onFechar={onFechar} />
        <span id={id} className="cel-rotulo" style={{ color: 'var(--lime)' }}>Instalar no celular</span>
        <b className="cel-forte" style={{ fontSize: 20 }}>{`3 toques e o ${nome} vira um ícone na sua tela`}</b>
        <ol className="cel-usar__passos">{passos.map((p, i) => <li key={i} className="cel-cartao"><span className="cel-bolinha">{i + 1}</span><span>{p}</span></li>)}</ol>
        <a className="cel-botao" href={endereco} target="_blank" rel="noopener noreferrer" onClick={onFechar}>{android ? 'Abrir no Chrome' : 'Abrir no Safari'}</a>
      </div>
    </div>
  )
}

/** Luiz, 11/12/2026 18h26: login e senha do primeiro acesso. A senha nunca passa pelo celular nem pelo servidor do Atlas: quem ainda
 *  não criou entra por "Esqueci minha senha" no próprio sistema, com o código de 6 números que chega no e-mail. */
function PrimeiroAcesso({ nome, acesso }: { nome: string; acesso: { email: string; senha: boolean } }) {
  const id = useId()
  const [copiado, setCopiado] = useState(false)
  return (
    <div className="cel-usar__acesso" role="group" aria-labelledby={id}>
      <span id={id} className="cel-rotulo">Primeiro acesso</span>
      <span className="cel-usar__linha"><span className="cel-sub">Login</span><b>{acesso.email}</b>
        <button type="button" className="cel-link" aria-label="Copiar o login" onClick={() => { void navigator.clipboard?.writeText(acesso.email).then(() => setCopiado(true), () => {}) }}>{copiado ? 'Copiado' : 'Copiar'}</button></span>
      {acesso.senha
        ? <p className="cel-sub cel-usar__txt"><b>Senha:</b> a que você criou no Atlas. Esqueceu? No {nome}, toque em <b>Esqueci minha senha</b>: chega um código de 6 números no seu e-mail para criar outra.</p>
        : <p className="cel-sub cel-usar__txt"><b>Senha:</b> você ainda não criou. No {nome}, toque em <b>Esqueci minha senha</b>, digite o login acima e use o código de 6 números que chega no seu e-mail para criar a sua senha.</p>}
    </div>
  )
}
