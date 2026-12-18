import { useEffect, useState } from 'react'
import { Botao, Icone } from '../ui'
import { LateralPassos } from './Ativacao'
import { codigoDe, explicarTrava } from './explicar-trava'
import type { JeitoDeTrabalhar, NuvemDaObra, PonteNuvem } from './ponte-nuvem'
import { pctUsado, textoMinutos } from './nuvem-textos'
import './app.css'
import './claude.css'
import './contas.css'
import './nuvem.css'

interface Props {
  nuvem: PonteNuvem
  onVoltar: () => void
  /** Fecha o começo e vai para as obras. */
  onConcluir: () => void
}

type Passo = 'parado' | 'fazendo' | 'feito'

/** Tela 1 do protótipo aprovado (07/12/2026): onde a obra vai trabalhar. Último passo da instalação. */
export function OndeTrabalha({ nuvem, onVoltar, onConcluir }: Props) {
  const [escolha, setEscolha] = useState<JeitoDeTrabalhar>('nuvem')
  const [disponivel, setDisponivel] = useState(true)
  const [claude, setClaude] = useState<Passo>('parado')
  const [github, setGithub] = useState<Passo>('parado')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    let vivo = true
    void Promise.all([nuvem.config(), nuvem.app().catch(() => null)]).then(([c, a]) => {
      if (!vivo) return
      if (c.claudeAutorizado) setClaude('feito')
      if (a?.app_instalado) setGithub('feito')
      if (!a) { setDisponivel(false); setEscolha('computador') }
    })
    return () => { vivo = false }
  }, [nuvem])

  const explicar = (e: unknown) => { const x = explicarTrava(codigoDe(e)); return `${x.houve} ${x.fazer}` }

  const autorizar = async () => {
    setErro(''); setClaude('fazendo')
    try { await nuvem.autorizarClaude(); setClaude('feito') } catch (e) { setClaude('parado'); setErro(explicar(e)) }
  }
  const liberar = async () => {
    setErro(''); setGithub('fazendo')
    try {
      await nuvem.instalarApp()
      // O dono instala na página do GitHub; o Atlas confere sozinho por até 2 minutos.
      for (let i = 0; i < 24; i++) {
        const a = await nuvem.app().catch(() => null)
        if (a?.app_instalado) { setGithub('feito'); return }
        await new Promise((r) => setTimeout(r, 5000))
      }
      setGithub('parado')
    } catch (e) { setGithub('parado'); setErro(explicar(e)) }
  }
  // Quem prefere sem a nuvem: guarda "computador" e segue (é a exceção, num link discreto).
  const soComputador = async () => {
    setErro(''); setSalvando(true)
    try { await nuvem.escolher('computador') } catch { /* segue só com o computador */ }
    setSalvando(false)
    onConcluir()
  }
  const continuar = async () => {
    setErro('')
    if (escolha === 'nuvem' && claude !== 'feito') { setErro('Falta autorizar o Claude na nuvem. Toque em "Autorizar o Claude na nuvem" ao lado.'); return }
    setSalvando(true)
    try {
      await nuvem.escolher(escolha)
      // Luiz, 11/12/2026 20h22: a mesma autorização libera o colocar no ar pela nuvem (o passo 3 explica as chaves).
      if (escolha === 'nuvem') await nuvem.liberarNoAr?.(true)
      // M156: a próxima vez que a obra abrir, ela confirma com todas as letras que a nuvem está ligada.
      if (escolha === 'nuvem') pedirConfirmacaoDaNuvem()
    } catch { /* sem a nuvem disponível: segue só com o computador */ }
    setSalvando(false)
    onConcluir()
  }

  // Luiz, 08/12/2026: cada passo diz o que fazer na página que abre (antes e enquanto o Atlas espera), sem deixar dúvida.
  const item = (icone: 'nuvem' | 'link' | 'cadeado', titulo: string, sub: string, passo: Passo, feito: string, acao?: () => void, esperando = 'Esperando você no navegador…') => (
    <div className={`at-nuv__item ${passo === 'feito' ? 'at-nuv__item--feito' : ''}`}>
      <span className="at-nuv__bola" aria-hidden="true"><Icone nome={icone} tamanho={18} /></span>
      <div className="at-nuv__item-txt">
        {acao && passo !== 'feito'
          ? <button type="button" className="at-nuv__acao" onClick={acao} disabled={passo === 'fazendo'}>{titulo}</button>
          : <b>{passo === 'feito' ? feito : titulo}</b>}
        <span>{passo === 'fazendo' ? esperando : sub}</span>
      </div>
      <span className="at-nuv__marca" aria-hidden="true">{passo === 'feito' ? <Icone nome="check" tamanho={16} /> : passo === 'fazendo' ? '…' : ''}</span>
    </div>
  )

  return (
    <div className="at-ativ-fundo">
      <div className="at-ativ at-contas at-nuv">
        <LateralPassos agora={6} />
        <section className="at-nuv__corpo">
          <div className="at-nuv__col">
            {/* Luiz, 16/12/2026 10h48: a nuvem é o padrão do Atlas ("se o usuário quiser, ele depois desliga"). Sem cartões de escolha. */}
            <span className="at-claude__rotulo">ÚLTIMO PASSO · A OBRA NÃO PARA</span>
            <h1>A obra continua mesmo com o computador desligado</h1>
            <span className="at-ativ__txt">É o jeito padrão do Atlas. Ligado, a obra anda no computador. Desligado, ela segue numa máquina do GitHub, que é seu: constrói, testa a ideia e coloca no ar. Você acompanha e decide tudo pelo celular. Quando o computador liga de novo, a obra volta para ele sozinha. Usa os minutos grátis do GitHub (cerca de 33 horas de obra por mês).</span>
            {!disponivel && <p className="at-nuv__calmo" role="status">A nuvem ainda não está disponível neste computador. A obra trabalha no computador; dá para ligar a nuvem depois, em Conta.</p>}
            {disponivel && <p className="at-nuv__nota">Dá para desligar depois, em Conta. <button type="button" className="at-nuv__link" onClick={() => { void soComputador() }} disabled={salvando}>Prefiro só com o computador ligado</button></p>}
          </div>
          <div className="at-nuv__lado">
            {escolha === 'nuvem' && (
              <div className="at-nuv__cartao">
                <span className="at-claude__rotulo">O QUE O ATLAS FAZ AGORA (≈ 1 MINUTO)</span>
                {item('nuvem', 'Autorizar o Claude na nuvem', '1. Abre o site do Claude: você entra na sua conta e clica em Autorizar.', claude, 'Claude autorizado', () => { void autorizar() }, 'No navegador: entre na sua conta do Claude e clique em Autorizar. Depois volte aqui: o Atlas percebe sozinho.')}
                {item('link', 'Liberar o Atlas no seu GitHub', '2. Abre o GitHub: deixe "All repositories" marcado e clique no botão verde Install. Assim cada obra nova já nasce liberada.', github, 'Atlas liberado no GitHub', () => { void liberar() }, 'Na página do GitHub: deixe "All repositories" marcado e clique no botão verde Install. Depois volte aqui: o Atlas confere sozinho.')}
                {item('cadeado', '3. Guardar as chaves no cofre do GitHub', 'Para você poder colocar o sistema no ar pelo celular, com o computador desligado, a nuvem precisa das chaves da sua Vercel (onde o site fica) e do seu Supabase (onde ficam os dados). Você não faz nada: o Atlas guarda essas chaves e a do Claude no cofre do seu GitHub, em cada obra. Elas nunca ficam em arquivo nem passam pelo servidor do Atlas.', 'parado', '')}
              </div>
            )}
            {erro && <p className="at-nuv__erro" role="alert">{erro}</p>}
            <div className="at-ativ__rodape">
              <Botao variante="secundario" onClick={onVoltar}>← Voltar</Botao>
              <Botao onClick={() => { void continuar() }} disabled={salvando}>Continuar</Botao>
            </div>
            {escolha === 'nuvem' && <span className="at-nuv__nota">Pagamento de minutos extras, se um dia precisar, é com o GitHub. O Atlas não cobra nada por isso.</span>}
          </div>
        </section>
      </div>
    </div>
  )
}

/** Luiz, 11/12/2026 20h24 (texto aprovado): quem já usa a nuvem libera o colocar no ar com um toque. Aparece uma vez só. */
export function AvisoNoArNuvem({ nuvem, onFechar }: { nuvem: PonteNuvem; onFechar: () => void }) {
  const [indo, setIndo] = useState(false)
  const responder = async (sim: boolean) => { setIndo(true); try { await nuvem.liberarNoAr?.(sim) } catch { /* tenta na próxima abertura */ } setIndo(false); onFechar() }
  return (
    <section className="at-nv-obra at-nv-noar" aria-label="A nuvem agora também coloca no ar">
      <span className="at-pn__rotulo">NOVIDADE</span>
      <b className="at-nv-noar__tit">A nuvem agora também coloca no ar</b>
      <span className="at-nv-obra__txt">Para colocar o sistema no ar pelo celular, com o computador desligado, o Atlas precisa guardar as chaves da sua Vercel e do seu Supabase no cofre do seu GitHub. Elas nunca passam pelo servidor do Atlas.</span>
      <div className="at-nv-noar__acoes">
        <Botao onClick={() => void responder(true)} disabled={indo}>Liberar</Botao>
        <Botao variante="secundario" onClick={() => void responder(false)} disabled={indo}>Agora não</Botao>
      </div>
    </section>
  )
}

/** Tela 2 (e a 6 no computador): onde a obra está trabalhando, o saldo do GitHub e o jeito de trabalhar (parte 9). */
/** Luiz (16/12/2026): deixar o computador ligado não acelera a obra. Só é verdade com a obra em construção e a nuvem ligada. */
export const AVISO_VELOCIDADE = 'Pode desligar o computador. Depois que a construção começa, a obra anda na mesma velocidade com ele ligado ou desligado: quem constrói é o Claude da sua assinatura.'

export function CartaoOndeTrabalha({ nuvem: n, onJeito, construindo = false }: { nuvem: NuvemDaObra; onJeito: (j: JeitoDeTrabalhar) => void; /** A obra já está em construção (e ainda não ficou pronta). */ construindo?: boolean }) {
  // Luiz, 11/12/2026 06h32 (protótipo aprovado): os dois cartões pareciam botões e não faziam nada. Agora: uma linha diz onde a
  // obra trabalha agora, e uma chave liga e desliga a nuvem, com o que acontece em cada caso.
  const ligada = !n.pausada
  const agora = n.com === 'computador' ? { icone: 'computador' as const, txt: 'Trabalhando agora: neste computador', sub: 'Mais rápido e não gasta minutos' }
    : n.com === 'nuvem' ? { icone: 'nuvem' as const, txt: 'Trabalhando agora: na nuvem do seu GitHub', sub: 'Usa os minutos grátis do GitHub' }
      : { icone: 'relogio' as const, txt: 'Ninguém trabalhando agora', sub: 'A obra continua de onde parou' }
  return (
    <>
      <section className="at-nv-obra" aria-label="Onde a obra está trabalhando">
        <span className="at-pn__rotulo">{n.devolvendo ? '● VOLTANDO PARA O COMPUTADOR' : 'ONDE A OBRA TRABALHA'}</span>
        <div className={`at-nv-obra__agora${n.com ? ' at-nv-obra__agora--ativo' : ''}`}>
          <span className="at-pn__acao-bola"><Icone nome={agora.icone} tamanho={17} /></span>
          <span><b>{agora.txt}</b><small>{agora.sub}</small></span>
        </div>
        {n.devolvendo
          ? <span className="at-nv-obra__txt">A nuvem termina a etapa que estava fazendo, guarda no GitHub e entrega a obra. Leva no máximo 10 minutos. Os dois nunca trabalham ao mesmo tempo.</span>
          : (
            <button type="button" role="switch" aria-checked={ligada} aria-label="Continuar na nuvem quando eu desligar" className="at-nv-obra__chave" onClick={() => onJeito(ligada ? 'computador' : 'nuvem')}>
              <span className="at-pn__acao-bola"><Icone nome="nuvem" tamanho={17} /></span>
              <span className="at-nv-obra__chave-txt"><b>Continuar na nuvem quando eu desligar</b><small>{ligada ? 'Ligada. Com o computador desligado ou parado por 20 minutos, a nuvem do seu GitHub assume.' : 'Desligada. Desligou o computador, a obra espera ele ligar.'}</small></span>
              <span className={`at-nv-obra__trilho${ligada ? ' at-nv-obra__trilho--on' : ''}`} aria-hidden="true"><i /></span>
            </button>
          )}
        {!n.devolvendo && ligada && <span className="at-nv-obra__txt">Você não precisa fazer nada. Pode desligar o computador quando quiser.</span>}
        {!n.devolvendo && ligada && construindo && <p className="at-nv-obra__veloz" role="note" aria-label="Sobre a velocidade da obra"><Icone nome="raio" tamanho={16} /><span>{AVISO_VELOCIDADE}</span></p>}
      </section>
      {n.minutos && !n.pausada && (
        <section className="at-nv-obra" aria-label="Minutos grátis do GitHub">
          <span className="at-nv-obra__cab"><span className="at-pn__rotulo">MINUTOS GRÁTIS DO GITHUB</span><b>{pctUsado(n.minutos)}% usado</b></span>
          <span className="at-nv-obra__barra" role="progressbar" aria-label="Minutos do GitHub usados" aria-valuenow={pctUsado(n.minutos)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pctUsado(n.minutos)}%` }} /></span>
          <small>{textoMinutos(n.minutos)}</small>
        </section>
      )}
    </>
  )
}

/** Onde fica guardado, neste computador, que a nuvem acabou de ser ligada e a obra ainda não confirmou isso ao dono. */
export const CHAVE_CONFIRMAR_NUVEM = 'atlas:nuvem:confirmar'
export const pedirConfirmacaoDaNuvem = () => { try { localStorage.setItem(CHAVE_CONFIRMAR_NUVEM, '1') } catch { /* sem armazenamento: só não confirma */ } }
export const confirmacaoDaNuvemPendente = () => { try { return localStorage.getItem(CHAVE_CONFIRMAR_NUVEM) === '1' } catch { return false } }
export const fecharConfirmacaoDaNuvem = () => { try { localStorage.removeItem(CHAVE_CONFIRMAR_NUVEM) } catch { /* nada a fazer */ } }

/** M156: selo que fica ao lado do nome da obra enquanto a nuvem está ligada. É situação, não botão. */
export function SeloNuvem() {
  return <span className="at-nv-selo" role="status" aria-label="Nuvem ligada nesta obra"><i aria-hidden="true" />Nuvem ligada</span>
}

interface PropsConfirmacao {
  claude: boolean
  /** null = não dá para saber agora (GitHub fora do ar ou não ligado neste computador): não afirma nem nega. */
  github: boolean | null
  chaves: boolean
  onde: NuvemDaObra | null
  pausada: boolean
  onEntendi: () => void
  onContinuar?: () => void
  onLiberarGithub?: () => void
}

/** M156 (Luiz, 12/12/2026, 15h30; desenho em docs/prototipos/nuvem-ligada): depois de ligar a nuvem, a obra diz com todas as
 *  letras que ela está ligada, o que já foi conferido e onde a obra trabalha agora. Só marca como pronto o que está pronto. */
export function ConfirmacaoNuvem({ claude, github, chaves, onde, pausada, onEntendi, onContinuar, onLiberarGithub }: PropsConfirmacao) {
  const falta = !claude || github === false
  const prontos = [claude && 'Claude autorizado', github === true && 'Atlas liberado no seu GitHub', chaves && 'Chaves guardadas no cofre do GitHub'].filter((x): x is string => !!x)
  const agora = onde?.com === 'nuvem' ? { txt: 'Trabalhando agora: na nuvem do seu GitHub', sub: 'Volta para este computador quando ele estiver ligado' }
    : onde?.com === 'computador' ? { txt: 'Trabalhando agora: neste computador', sub: 'A nuvem só entra quando ele desligar' } : null
  return (
    <section className="at-nv-conf" aria-label="A nuvem está ligada nesta obra">
      <span className="at-pn__rotulo">CONTINUAR COM O COMPUTADOR DESLIGADO</span>
      <h2><span className="at-nv-conf__bola" aria-hidden="true"><Icone nome={falta ? 'alerta' : 'check'} tamanho={17} /></span>{falta ? 'Falta um passo para a nuvem ligar nesta obra' : 'Pronto: a nuvem está ligada nesta obra'}</h2>
      {!falta && <p>Pode desligar o computador quando quiser. Em 1 a 2 minutos a obra continua numa máquina do seu GitHub, e volta para cá sozinha quando você ligar de novo.</p>}
      {falta && <p>{!claude ? 'Falta autorizar o Claude na nuvem. Isso se faz em Conta, na parte da nuvem.' : 'Falta liberar o Atlas no seu GitHub. Sem isso, a nuvem não consegue entrar na obra quando o computador desligar.'}</p>}
      {prontos.length > 0 && (
        <ul className="at-nv-conf__feitos" aria-label="O que já está pronto">
          {prontos.map((p) => <li key={p}><Icone nome="check" tamanho={14} /><span>{p}</span></li>)}
        </ul>
      )}
      {falta && claude && github === false && onLiberarGithub && <div className="at-nv-conf__acoes"><Botao onClick={onLiberarGithub}>Liberar o Atlas no meu GitHub</Botao><Botao variante="secundario" onClick={onEntendi}>Agora não</Botao></div>}
      {falta && !(claude && github === false && onLiberarGithub) && <div className="at-nv-conf__acoes"><Botao variante="secundario" onClick={onEntendi}>Entendi</Botao></div>}
      {!falta && pausada && (
        <>
          <p className="at-nv-conf__aviso" role="alert"><b>Esta obra está pausada.</b> Pausada, ela não anda nem aqui nem na nuvem.</p>
          <div className="at-nv-conf__acoes">{onContinuar && <Botao onClick={onContinuar}>Continuar a obra</Botao>}<Botao variante="secundario" onClick={onEntendi}>Deixar pausada</Botao></div>
        </>
      )}
      {!falta && !pausada && (
        <>
          {agora && <div className="at-nv-conf__agora"><b>{agora.txt}</b><small>{agora.sub}</small></div>}
          <div className="at-nv-conf__acoes"><Botao onClick={onEntendi}>Entendi</Botao></div>
        </>
      )}
    </section>
  )
}
