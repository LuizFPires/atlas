// Luiz, 11/12/2026 21h49: "toda vez que ele entrar no Atlas, pedir a cidade dele, caso ele não tenha ainda cadastrado ... só vai
// solicitar a cidade do estado se realmente não tiver ... para não ficar um negócio chato". A mesma pergunta no app do computador
// e no celular: escolher a cidade na lista (o estado vem junto), "Salvar" ou "Agora não" (pergunta de novo na próxima entrada).
import { useState } from 'react'
import { CampoCidade } from '../web/CampoCidade'
import './pergunta-cidade.css'

interface Props {
  onGuardar: (cidade: string, uf: string) => Promise<void>
  onAgoraNao: () => void
}

export function PerguntaCidade({ onGuardar, onAgoraNao }: Props) {
  const [cidade, setCidade] = useState('')
  const [uf, setUf] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const salvar = async () => {
    setErro(''); setSalvando(true)
    try { await onGuardar(cidade.trim(), uf) } catch (e) { setErro(e instanceof Error && e.message ? e.message : 'Não consegui salvar agora. Tente de novo.') } finally { setSalvando(false) }
  }
  return (
    <div className="pc-fundo">
      <section className="pc" role="dialog" aria-modal="true" aria-labelledby="pc-titulo">
        <span className="pc-rotulo">UMA PERGUNTA SÓ</span>
        <h2 id="pc-titulo">De qual cidade você é?</h2>
        <p className="pc-txt">Assim o Atlas sabe onde estão os clientes dele e consegue te atender melhor. Você responde uma vez e pronto.</p>
        <CampoCidade valor={cidade} uf={uf} onDigitar={(t) => { setCidade(t); setUf('') }} onEscolher={(c, u) => { setCidade(c); setUf(u) }} />
        {erro && <p className="pc-erro" role="alert">{erro}</p>}
        <div className="pc-acoes">
          <button type="button" className="pc-bt pc-bt--sec" onClick={onAgoraNao}>Agora não</button>
          <button type="button" className="pc-bt" disabled={!cidade.trim() || !uf || salvando} onClick={() => void salvar()}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </section>
    </div>
  )
}
