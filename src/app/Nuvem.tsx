import { useEffect, useState } from 'react'
import { Botao, Icone } from '../ui'
import { LateralPassos } from './Ativacao'
import { codigoDe, explicarTrava } from './explicar-trava'
import type { JeitoDeTrabalhar, PonteNuvem } from './ponte-nuvem'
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
      if (!a) { setDisponivel(false); setEscolha('computador') } else if (c.escolha) setEscolha(c.escolha)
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
  const continuar = async () => {
    setErro('')
    if (escolha === 'nuvem' && claude !== 'feito') { setErro('Falta autorizar o Claude na nuvem. Toque em "Autorizar o Claude na nuvem" acima. Se preferir, escolha "Só com o computador ligado" e ligue a nuvem depois, em Conta.'); return }
    setSalvando(true)
    try { await nuvem.escolher(escolha) } catch { /* sem a nuvem disponível: segue só com o computador */ }
    setSalvando(false)
    onConcluir()
  }

  const item = (icone: 'nuvem' | 'link' | 'cadeado', titulo: string, sub: string, passo: Passo, feito: string, acao?: () => void) => (
    <div className={`at-nuv__item ${passo === 'feito' ? 'at-nuv__item--feito' : ''}`}>
      <span className="at-nuv__bola" aria-hidden="true"><Icone nome={icone} tamanho={18} /></span>
      <div className="at-nuv__item-txt">
        {acao && passo !== 'feito'
          ? <button type="button" className="at-nuv__acao" onClick={acao} disabled={passo === 'fazendo'}>{titulo}</button>
          : <b>{passo === 'feito' ? feito : titulo}</b>}
        <span>{passo === 'fazendo' ? 'Esperando você no navegador…' : sub}</span>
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
            <span className="at-claude__rotulo">ÚLTIMO PASSO · ONDE A SUA OBRA VAI TRABALHAR</span>
            <h1>Quer que a obra continue mesmo com o computador desligado?</h1>
            <span className="at-ativ__txt">Quando o computador desliga, a obra pode seguir numa máquina do GitHub, que é seu. Você acompanha e decide tudo pelo celular. Quando o computador liga de novo, a obra volta para ele sozinha.</span>
            {!disponivel && <p className="at-nuv__calmo" role="status">A nuvem ainda não está disponível neste computador. A obra trabalha no computador; dá para ligar a nuvem depois, em Conta.</p>}
            <div role="radiogroup" aria-label="Onde a obra trabalha" className="at-nuv__opcoes">
              <button type="button" role="radio" aria-checked={escolha === 'nuvem'} disabled={!disponivel} className={`at-nuv__opc ${escolha === 'nuvem' ? 'at-nuv__opc--sel' : ''}`} onClick={() => setEscolha('nuvem')}>
                <span className="at-nuv__radio" aria-hidden="true" />
                <span className="at-nuv__opc-txt"><b>Computador ou nuvem <span className="at-nuv__tag">RECOMENDADO</span></b><span>Ligado, a obra anda no computador. Desligado, anda na nuvem do seu GitHub. Usa os minutos grátis do GitHub (cerca de 33 horas de obra por mês).</span></span>
              </button>
              <button type="button" role="radio" aria-checked={escolha === 'computador'} className={`at-nuv__opc ${escolha === 'computador' ? 'at-nuv__opc--sel' : ''}`} onClick={() => setEscolha('computador')}>
                <span className="at-nuv__radio" aria-hidden="true" />
                <span className="at-nuv__opc-txt"><b>Só com o computador ligado</b><span>Desligou o computador, a obra espera. O celular continua mostrando tudo e guardando os seus pedidos.</span></span>
              </button>
            </div>
            <p className="at-nuv__nota">Dá para trocar depois, em Conta.</p>
          </div>
          <div className="at-nuv__lado">
            {escolha === 'nuvem' && (
              <div className="at-nuv__cartao">
                <span className="at-claude__rotulo">O QUE O ATLAS FAZ AGORA (≈ 1 MINUTO)</span>
                {item('nuvem', 'Autorizar o Claude na nuvem', 'Você só clica em Autorizar no navegador', claude, 'Claude autorizado', () => { void autorizar() })}
                {item('link', 'Liberar o Atlas no seu GitHub', 'Um clique: o Atlas só pode dar a partida na obra', github, 'Atlas liberado no GitHub', () => { void liberar() })}
                {item('cadeado', 'Guardar a chave no cofre do GitHub', 'O Atlas faz sozinho em cada obra. A chave não fica em arquivo nem com o Atlas', 'parado', '')}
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
