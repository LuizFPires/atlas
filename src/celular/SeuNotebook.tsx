// Tela "Seu notebook" (Luiz, 27/12/2026 14h34: "Qual deveria ser a função dessa setinha? Hoje não funciona para nada").
// Quatro respostas: o que ele está fazendo, a versão do Atlas, as contas ligadas e a tampa.
import { useState, type ReactNode } from 'react'
import type { NotebookCelular } from '../app/celular-remoto'
import { Icone } from '../ui/Icone'

export interface FazendoAgora { id: string; nome: string; texto: string }
type ContaMostrada = 'github' | 'supabase' | 'hosp' | 'fly' | 'pagamento'
const CONTAS: readonly ContaMostrada[] = ['github', 'supabase', 'hosp', 'fly', 'pagamento']
const NOME: Record<ContaMostrada, string> = { github: 'GitHub', supabase: 'Supabase', hosp: 'Vercel', fly: 'Fly.io', pagamento: 'Cobrança' }

export function SeuNotebook({ notebook, fazendo, atualizar, onAbrirObra, onContas, onTampa, construindo }: {
  notebook: NotebookCelular | null
  fazendo: FazendoAgora[]
  /** O cartão "Atualizar agora", quando há versão nova. */
  atualizar?: ReactNode
  /** O Atlas devolve a tampa ao normal quando não há obra em construção: sem obra, o botão não teria efeito. */
  construindo: boolean
  onAbrirObra: (id: string) => void
  onContas: () => void
  onTampa: () => Promise<void>
}) {
  const [tampaPedida, setTampaPedida] = useState(false)
  const [erro, setErro] = useState('')
  const contas = notebook?.contas ?? null
  const pedidas = notebook?.pedidas ?? []
  // Fly.io e cobrança só aparecem quando já estão ligados ou quando uma obra pediu.
  const mostradas = CONTAS.filter((c) => c === 'github' || c === 'supabase' || c === 'hosp' || contas?.[c]?.ligado || pedidas.includes(c))
  return (
    <>
      <div className="cel-linha">
        <span className="cel-bolinha"><Icone nome="computador" /></span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}><h1 className="cel-titulo" style={{ fontSize: 25 }}>Notebook do escritório</h1><span className="cel-sub"><span className="cel-ponto cel-ponto--vivo" />Ligado · Atlas aberto</span></div>
      </div>
      <section className="cel-nb" aria-label="Fazendo agora">
        <h2>Fazendo agora</h2>
        {fazendo.length === 0 && <p className="cel-sub">Nenhuma obra andando neste momento.</p>}
        {fazendo.map((f) => (
          <button key={f.id} type="button" className="cel-mud__item" onClick={() => onAbrirObra(f.id)}>
            <span className="cel-mud__item-txt"><b>{f.nome}</b><small>{f.texto}</small></span>
            <Icone nome="chevron" style={{ transform: 'rotate(180deg)' }} />
          </button>
        ))}
      </section>
      <section className="cel-nb" aria-label="Versão do Atlas">
        <h2>Versão do Atlas</h2>
        {notebook?.versao && <p className="cel-forte">{notebook.versao}</p>}
        {atualizar ?? <p className="cel-sub">O notebook baixa as versões novas sozinho. Quando chegar uma, o botão de atualizar aparece aqui.</p>}
      </section>
      <section className="cel-nb" aria-label="Contas ligadas">
        <h2>Contas ligadas</h2>
        {!contas ? <p className="cel-sub">O notebook ainda não mandou as contas. Elas aparecem aqui em alguns segundos.</p>
          : <ul className="cel-nb__contas">{mostradas.map((c) => <li key={c}><span>{NOME[c]}</span>{contas[c]?.ligado ? <b>Ligada</b> : <b className="falta">Falta ligar</b>}</li>)}</ul>}
        <button type="button" className="cel-botao cel-botao--sec" onClick={onContas}>Ver as contas</button>
      </section>
      {typeof notebook?.tampa === 'boolean' && (
        <section className="cel-nb" aria-label="Tampa fechada">
          <h2>Tampa fechada</h2>
          {notebook.tampa ? <p className="cel-sub"><span className="cel-ponto cel-ponto--vivo" />Ajustada: na tomada, ele continua a obra com a tampa fechada. Volta ao normal quando a obra acabar.</p>
            : !construindo ? <p className="cel-sub">Quando houver uma obra andando, dá para ajustar aqui o notebook para trabalhar com a tampa fechada.</p>
            : <>
                <p className="cel-sub">Hoje, fechar a tampa faz o notebook dormir e a obra para.</p>
                {tampaPedida ? <p role="status" className="cel-sub">Pedido enviado. O notebook ajusta em até 20 segundos.</p>
                  : notebook.tampaPeloCelular ? <button type="button" className="cel-botao cel-botao--sec" onClick={() => { setErro(''); onTampa().then(() => setTampaPedida(true), (e) => setErro(e instanceof Error ? e.message : 'Não deu para mandar agora.')) }}>Trabalhar com a tampa fechada</button>
                    : <p className="cel-sub">Atualize o Atlas do notebook para ajustar isso pelo celular.</p>}
                {erro && <p role="alert" className="cel-sub cel-erro">{erro}</p>}
              </>}
        </section>
      )}
    </>
  )
}
