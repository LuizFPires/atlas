// O agente de sucesso no topo da obra (protótipo aprovado pelo Luiz em 27/12/2026): cartão quando depende do dono, linha discreta
// quando o Atlas está cuidando ou quando já funciona. As regras moram em caminho-obra.ts; aqui só a tela.
import { useState } from 'react'
import { Icone, Microfone, useVoz } from '../ui'
import type { AcaoCaminho, CaminhoObra } from './caminho-obra'
import type { ObjetivoDaObra } from './ponte-objetivo'
import { localDaTela } from '../i18n/formato'
import { textoDaObra } from './ponte-cota'
import './sucesso.css'

interface Props {
  caminho: CaminhoObra
  objetivo: ObjetivoDaObra
  onIr: (acao: Exclude<AcaoCaminho, 'objetivo' | 'testar'>) => void
  onGravar: (texto: string) => Promise<unknown>
  onProvar: (funcionou: boolean) => Promise<unknown>
  /** "Não funcionou": abre a Ajuda já sabendo o objetivo que falhou. */
  onNaoFuncionou?: () => void
  onExplicar?: () => void
  abrirSistema?: () => void
}
const quando = (iso: string) => new Date(iso).toLocaleString(localDaTela(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

function PerguntaObjetivo({ inicial, botao, indo, onGravar, onCancelar }: { inicial: string; botao: string; indo: boolean; onGravar: (t: string) => void; onCancelar?: () => void }) {
  const [texto, setTexto] = useState(inicial)
  const voz = useVoz((f) => setTexto((a) => [a, f].filter(Boolean).join(' ').slice(0, 300)))
  return (
    <form className="at-suc__obj" onSubmit={(e) => { e.preventDefault(); if (texto.trim().length >= 3) onGravar(texto) }}>
      <label htmlFor="suc-obj">O que o sistema precisa fazer</label>
      <div className="at-suc__campo">
        <textarea id="suc-obj" rows={2} maxLength={300} value={texto} onChange={(e) => setTexto(e.target.value)} />
        {voz.suportado && <Microfone gravando={voz.gravando} onAlternar={voz.alternar} />}
      </div>
      <span className="at-suc__acoes">
        <button type="submit" className="at-suc__prim" disabled={indo || texto.trim().length < 3}>{botao}</button>
        {onCancelar && <button type="button" className="at-suc__link" onClick={onCancelar}>Cancelar</button>}
      </span>
    </form>
  )
}

export function SucessoDaObra({ caminho: c, objetivo, onIr, onGravar, onProvar, onNaoFuncionou, onExplicar, abrirSistema }: Props) {
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  const [mudando, setMudando] = useState(false)
  // "Testar de novo" e "Deixar para depois" valem só enquanto o passo é o mesmo.
  const [abrir, setAbrir] = useState(false)
  const [depois, setDepois] = useState('')
  const chave = `${c.acao ?? ''}|${c.titulo}`
  const fazer = async (f: () => Promise<unknown>, fim?: () => void) => {
    setIndo(true); setErro('')
    try { await f(); setMudando(false); setAbrir(false); fim?.() } catch { setErro('Não consegui guardar agora. Tente de novo.') } finally { setIndo(false) }
  }
  const testando = c.acao === 'testar' && (c.modo === 'cartao' || abrir)
  const cartao = mudando || ((c.modo === 'cartao' || abrir) && depois !== chave)
  if (!cartao) {
    const adiado = c.modo === 'cartao'
    return (
      <section className={`at-suc at-suc--linha at-suc--${c.tom}`} aria-label="Próximo passo da obra" aria-live="polite">
        <span className="at-suc__ponto" aria-hidden="true" />
        <span className="at-suc__frase"><b>{c.titulo}</b> {!adiado && <span>{c.tom === 'funcionando' && !c.acao && objetivo.provadoEm ? `Você testou em ${quando(objetivo.provadoEm)}.` : c.texto}</span>}</span>
        {adiado ? <button type="button" className="at-suc__link" onClick={() => setDepois('')}>Continuar</button>
          : c.botao ? <button type="button" className="at-suc__link" onClick={() => setAbrir(true)}>{c.botao}</button> : null}
      </section>
    )
  }
  const pergunta = mudando || c.acao === 'objetivo'
  return (
    <section className="at-suc at-suc--cartao" aria-label="Próximo passo da obra" aria-live="polite">
      <div className="at-suc__corpo">
        <h2>{mudando ? 'Quando você vai dizer “funcionou”?' : abrir ? 'Vamos testar de novo?' : c.titulo}</h2>
        {!mudando && <p>{abrir ? 'Use o sistema no ar e faça o que está no seu objetivo.' : c.texto}</p>}
        {pergunta
          ? <PerguntaObjetivo key={mudando ? 'm' : 'n'} inicial={mudando ? objetivo.texto : ''} botao={mudando ? 'Guardar' : c.botao!} indo={indo} onGravar={(t) => void fazer(() => onGravar(t))} onCancelar={mudando ? () => setMudando(false) : undefined} />
          : testando ? <>
            <div className="at-suc__meta"><span>O seu objetivo</span><b>{textoDaObra(objetivo.texto, 300)}</b><button type="button" className="at-suc__link" onClick={() => setMudando(true)}>Mudar</button></div>
            <span className="at-suc__acoes">
              <button type="button" className="at-suc__prim" disabled={indo} onClick={() => void fazer(() => onProvar(true))}>Funcionou</button>
              <button type="button" className="at-suc__sec" disabled={indo} onClick={() => void fazer(() => onProvar(false), onNaoFuncionou)}>Não funcionou</button>
              {abrirSistema && <button type="button" className="at-suc__link" onClick={abrirSistema}>Abrir o sistema para testar</button>}
            </span>
          </> : (
            <span className="at-suc__acoes">
              <button type="button" className="at-suc__prim" onClick={() => onIr(c.acao as 'no-ar')}>{c.botao}</button>
              {onExplicar && <button type="button" className="at-suc__link" onClick={onExplicar}>Me explica melhor</button>}
            </span>
          )}
        {!mudando && (c.acao === 'objetivo' || testando) && <button type="button" className="at-suc__link at-suc__depois" onClick={() => { setAbrir(false); setDepois(chave) }}>Deixar para depois</button>}
        {erro && <p role="alert" className="at-suc__erro">{erro}</p>}
      </div>
      <ol className="at-suc__passos" aria-label="Os passos até funcionar">
        {c.passos.map((p, i) => (
          <li key={p.nome} className={p.feito ? 'feito' : p.agora ? 'agora' : ''} aria-current={p.agora ? 'step' : undefined}>
            <span className="at-suc__num">{p.feito ? <Icone nome="check" tamanho={14} /> : i + 1}</span><span>{p.nome}</span>{p.feito && <span className="at-suc__sr">pronto</span>}
          </li>
        ))}
      </ol>
    </section>
  )
}
