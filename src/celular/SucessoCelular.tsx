// O agente de sucesso no celular (protótipo aprovado pelo Luiz em 27/12/2026): o mesmo próximo passo do computador, com um botão só.
// As regras moram em src/app/caminho-obra.ts e chegam prontas do notebook.
import { useId, useState } from 'react'
import { Icone, Microfone, useVoz } from '../ui'
import type { SucessoCelular as Dados } from '../app/celular-remoto'
import type { TipoPedido } from './api'
import '../app/sucesso.css'

type Pedir = (tipo: TipoPedido, dados?: Record<string, unknown>) => Promise<void>

export function SucessoCelular({ s, ligado, pedir, onIr, onAjuda, abrirSistema }: { s: Dados; ligado: boolean; pedir: Pedir; onIr: (onde: 'usar' | 'mudancas') => void; onAjuda: () => void; abrirSistema: string | null }) {
  const { caminho: c, objetivo } = s
  const id = useId()
  const [texto, setTexto] = useState('')
  const voz = useVoz((f) => setTexto((a) => [a, f].filter(Boolean).join(' ').slice(0, 300)))
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  const [abrir, setAbrir] = useState(false)
  // Mandado: some o botão até o notebook responder com o passo seguinte.
  const [mandado, setMandado] = useState<{ de: string; recado: string } | null>(null)
  const passo = `${c.acao ?? ''}|${c.titulo}|${objetivo.falhouEm ?? ''}`
  const mandar = async (tipo: TipoPedido, dados: Record<string, unknown>, recado: string) => {
    setIndo(true); setErro('')
    try { await pedir(tipo, dados); setAbrir(false); setMandado({ de: passo, recado }); return true } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para mandar agora. Tente de novo.'); return false } finally { setIndo(false) }
  }
  const quando = ligado ? 'O notebook faz em até 20 segundos.' : 'O notebook está desligado: ele faz assim que ligar.'
  const naoFuncionou = async () => {
    if (!(await mandar('mudanca', { etapa: 'objetivo_prova', funcionou: false }, 'Anotado. O Claude está procurando o motivo.'))) return
    try { await pedir('ajuda', { mensagem: `Testei o sistema no ar e ainda não funcionou. O que ele precisa fazer: ${objetivo.texto}. Descubra o motivo e me diga o próximo passo.` }) } catch { /* a conversa abre do mesmo jeito */ }
    onAjuda()
  }
  if (mandado?.de === passo) return <section className="cel-cartao" aria-label="Próximo passo da obra"><p role="status" className="cel-sub">{mandado.recado} {quando}</p></section>
  if (c.modo === 'linha' && !abrir) return (
    <section className={`at-suc at-suc--linha at-suc--${c.tom}`} aria-label="Próximo passo da obra">
      <span className="at-suc__ponto" aria-hidden="true" /><span className="at-suc__frase"><b>{c.titulo}</b> <span>{c.texto}</span></span>
      {c.botao && <button type="button" className="at-suc__link" onClick={() => setAbrir(true)}>{c.botao}</button>}
    </section>
  )
  return (
    <section className="cel-cartao cel-suc" aria-label="Próximo passo da obra">
      <b className="cel-momento__tit">{abrir ? 'Vamos testar de novo?' : c.titulo}</b>
      <span className="cel-momento__txt">{abrir ? 'Use o sistema no ar e faça o que está no seu objetivo.' : c.texto}</span>
      {c.acao === 'objetivo' && <>
        <div className="cel-campo"><label htmlFor={id} className="cel-rotulo">O que o sistema precisa fazer</label>
          <textarea id={id} maxLength={300} style={{ minHeight: 110 }} value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
        {voz.suportado && <Microfone gravando={voz.gravando} onAlternar={voz.alternar} />}
        <button type="button" className="cel-botao" disabled={indo || texto.trim().length < 3} onClick={() => void mandar('mudanca', { etapa: 'objetivo', texto: texto.trim() }, 'Guardado.')}>É isso</button>
      </>}
      {c.acao === 'testar' && <>
        <span className="cel-sub">O seu objetivo</span><b>{objetivo.texto}</b>
        {abrirSistema && <a className="cel-botao cel-botao--sec" href={abrirSistema} target="_blank" rel="noreferrer">Abrir o sistema para testar</a>}
        <button type="button" className="cel-botao" disabled={indo} onClick={() => void mandar('mudanca', { etapa: 'objetivo_prova', funcionou: true }, 'Que bom! O objetivo está cumprido.')}>Funcionou</button>
        <button type="button" className="cel-link cel-link--centro" disabled={indo} onClick={() => void naoFuncionou()}>Não funcionou</button>
      </>}
      {c.acao === 'publicar' && <button type="button" className="cel-botao" disabled={indo} onClick={() => void mandar('publicar', { acao: 'agora' }, 'Pedido enviado: o Atlas publica a versão nova.')}>{c.botao}</button>}
      {c.acao === 'no-ar' && <button type="button" className="cel-botao" onClick={() => onIr('usar')}>{c.botao}</button>}
      {c.acao === 'pedidos' && <button type="button" className="cel-botao" onClick={() => onIr('mudancas')}>{c.botao}</button>}
      {erro && <p role="alert" className="cel-sub cel-erro">{erro}</p>}
      <ol className="at-suc__passos" aria-label="Os passos até funcionar">
        {c.passos.map((p, i) => <li key={p.nome} className={p.feito ? 'feito' : p.agora ? 'agora' : ''} aria-current={p.agora ? 'step' : undefined}><span className="at-suc__num">{p.feito ? <Icone nome="check" tamanho={14} /> : i + 1}</span><span>{p.nome}</span></li>)}
      </ol>
    </section>
  )
}
