// Luiz, 11/12/2026 21h49: "toda vez que ele entrar no Atlas, pedir a cidade dele, caso ele não tenha ainda cadastrado ... só vai
// solicitar a cidade do estado se realmente não tiver ... para não ficar um negócio chato". A mesma pergunta no app do computador
// e no celular: escolher a cidade na lista (o estado vem junto), "Salvar" ou "Agora não" (pergunta de novo na próxima entrada).
import { useState } from 'react'
import { CampoCidade } from '../web/CampoCidade'
import { paisesOrdenados } from '../web/paises'
import './pergunta-cidade.css'

interface Props {
  /** uf: o estado (Brasil) ou vazio (fora); pais: a sigla do país (22h11: "pode ser para usuários estrangeiros também"). */
  onGuardar: (cidade: string, uf: string, pais: string) => Promise<void>
  onAgoraNao: () => void
  /** O país que já vem escolhido (Brasil, ou o do navegador para quem comprou em dólar). */
  paisInicial?: string
}

export function PerguntaCidade({ onGuardar, onAgoraNao, paisInicial = 'BR' }: Props) {
  const [pais, setPais] = useState(paisInicial)
  const [cidade, setCidade] = useState('')
  const [uf, setUf] = useState('')
  const [paises] = useState(() => paisesOrdenados())
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const salvar = async () => {
    setErro(''); setSalvando(true)
    try { await onGuardar(cidade.trim(), pais === 'BR' ? uf : '', pais) } catch (e) { setErro(e instanceof Error && e.message ? e.message : 'Não consegui salvar agora. Tente de novo.') } finally { setSalvando(false) }
  }
  return (
    <div className="pc-fundo">
      <section className="pc" role="dialog" aria-modal="true" aria-labelledby="pc-titulo">
        <span className="pc-rotulo">UMA PERGUNTA SÓ</span>
        <h2 id="pc-titulo">De qual cidade você é?</h2>
        <p className="pc-txt">Assim o Atlas sabe onde estão os clientes dele e consegue te atender melhor. Você responde uma vez e pronto.</p>
        <label className="pc-pais">
          <span className="at-campo-rotulo">País</span>
          <select value={pais} onChange={(e) => { setPais(e.target.value); setCidade(''); setUf('') }}>
            {!paisInicial && <option value="">Escolha o país</option>}
            {paises.map((p) => <option key={p.sigla} value={p.sigla}>{p.nome}</option>)}
          </select>
        </label>
        {pais && <CampoCidade pais={pais} valor={cidade} uf={uf} onDigitar={(t) => { setCidade(t); setUf('') }} onEscolher={(c, u) => { setCidade(c); setUf(u) }} />}
        {erro && <p className="pc-erro" role="alert">{erro}</p>}
        <div className="pc-acoes">
          <button type="button" className="pc-bt pc-bt--sec" onClick={onAgoraNao}>Agora não</button>
          <button type="button" className="pc-bt" disabled={!pais || !cidade.trim() || !uf || salvando} onClick={() => void salvar()}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </section>
    </div>
  )
}
