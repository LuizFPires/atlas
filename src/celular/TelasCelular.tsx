// Aprovar tela por tela no celular (protótipo aprovado pelo Luiz em 26/12/2026 09h16): uma tela por vez, com "Hoje" e "Como vai
// ficar", e a decisão em cada uma. As decisões vão juntas para o computador no fim (um pedido só).
import { useId, useState } from 'react'
import type { VisorTelas } from '../app/celular-remoto'
import type { DecisaoTela } from '../app/ponte-posobra'
import { Icone, Microfone, useVoz } from '../ui'

export type DecisaoDoVisor = { tela: string; d: 'aprovada' } | { tela: string; d: 'ajustar'; quer: string }

/** O documento do visor mostrando só uma tela e um lado. */
const soEsta = (doc: string, id: string) => `${doc}<style>section{display:none!important}#tela-${id}{display:block!important}</style>`

export function TelasCelular({ pedido, doc, visor, ocupado, soVer = false, onConcluir, onFechar }: { pedido: string; doc: string; visor: VisorTelas; ocupado: boolean; soVer?: boolean; onConcluir: (decisoes: DecisaoDoVisor[]) => void; onFechar: () => void }) {
  const { telas } = visor
  const n = telas.length
  const [dec, setDec] = useState<Record<string, DecisaoTela>>(() => Object.fromEntries(telas.filter((t) => t.decisao).map((t) => [t.id, t.decisao!])))
  const [i, setI] = useState(() => { const k = telas.findIndex((t) => !t.decisao); return k < 0 ? 0 : k })
  const [lado, setLado] = useState<'hoje' | 'depois'>('depois')
  const [fim, setFim] = useState(false)
  /** Tela de computador fica pequena no celular: ampliar mostra no tamanho de ler, e a pessoa arrasta. */
  const [grande, setGrande] = useState(false)
  const [pedindo, setPedindo] = useState(false)
  const [texto, setTexto] = useState('')
  const { gravando, alternar } = useVoz((t) => setTexto((c) => [c, t].filter(Boolean).join(' ')))
  const idTit = useId()
  const idTxt = useId()
  const t = telas[i]
  const ok = telas.filter((x) => dec[x.id]?.d === 'aprovada').length
  const dif = telas.filter((x) => dec[x.id]?.d === 'ajustar').length
  const ir = (k: number) => { if (k < 0 || k >= n) return; setI(k); setLado('depois'); setPedindo(false); setTexto(''); setFim(false) }
  const votar = (d: DecisaoTela) => {
    const novo = { ...dec, [t.id]: d }
    setDec(novo)
    for (let s = 1; s < n; s++) { const k = (i + s) % n; if (!novo[telas[k].id]) { ir(k); return } }
    setPedindo(false); setTexto(''); setFim(true)
  }
  const temHoje = t.tipo === 'existe' || t.tipo === 'desenho'
  const nota = lado === 'depois' ? 'Desenho. Nada foi construído ainda.'
    : t.tipo === 'existe' ? `Foto do seu sistema${t.quando ? `, ${t.quando}` : ''}.${visor.amostra ? ' Nomes e números de exemplo.' : ''}`
      : t.tipo === 'desenho' ? 'É o desenho anterior, não uma foto do seu sistema.' : ''
  return (
    <div className="cel-mud__tela" role="dialog" aria-modal="true" aria-labelledby={idTit}>
      <header className="cel-mud__topo">
        <button type="button" className="cel-mud__voltar" aria-label="Fechar as telas" onClick={onFechar}><Icone nome="x" /></button>
        <span className="cel-sub cel-telas__pedido">{pedido}{!soVer && <><br />{ok} {ok === 1 ? 'aprovada' : 'aprovadas'} · {dif} para ajustar · {n - ok - dif} para ver</>}</span>
      </header>
      {fim ? (
        <div className="cel-mud__corpo cel-telas__fim">
          <b id={idTit} className="cel-mud__titulo">{dif ? <>O Atlas vai redesenhar {dif} {dif === 1 ? 'tela' : 'telas'}</> : n === 1 ? 'A tela está aprovada' : <>As {n} telas estão aprovadas</>}</b>
          <span className="cel-sub">{dif ? 'Você só vai ver de novo as que pediu diferente.' : 'O Atlas constrói exatamente assim. O sistema no ar só muda quando você publicar.'}</span>
          <button type="button" className="cel-botao" disabled={ocupado} onClick={() => onConcluir(telas.map((x) => { const d = dec[x.id]; return d.d === 'aprovada' ? { tela: x.id, d: 'aprovada' } : { tela: x.id, d: 'ajustar', quer: d.quer } }))}>{dif ? 'Redesenhar' : 'Pode construir'}</button>
          <button type="button" className="cel-botao cel-botao--sec" disabled={ocupado} onClick={() => ir(0)}>Rever as telas</button>
        </div>
      ) : <>
        <div className="cel-telas__nav">
          <button type="button" className="cel-mud__voltar" aria-label="Tela anterior" disabled={i === 0} onClick={() => ir(i - 1)}><Icone nome="seta-esquerda" /></button>
          <b id={idTit}>Tela {i + 1} de {n}: {t.nome}</b>
          <button type="button" className="cel-mud__voltar" aria-label="Próxima tela" disabled={i === n - 1} onClick={() => ir(i + 1)}><Icone nome="seta" /></button>
        </div>
        <div className="cel-telas__lados" role="group" aria-label="O que mostrar">
          <button type="button" aria-pressed={lado === 'hoje'} onClick={() => setLado('hoje')}>{t.tipo === 'desenho' ? 'Desenho anterior' : 'Hoje'}</button>
          <button type="button" aria-pressed={lado === 'depois'} onClick={() => setLado('depois')}>Como vai ficar</button>
        </div>
        <div className="cel-telas__nota"><span className="cel-sub">{nota}</span>{(lado === 'depois' || temHoje) && <button type="button" className="cel-link" aria-pressed={grande} onClick={() => setGrande((g) => !g)}>{grande ? 'Reduzir' : 'Ampliar'}</button>}</div>
        {lado === 'hoje' && !temHoje
          ? <div className="cel-telas__sem"><b>{t.tipo === 'nova' ? 'Esta tela ainda não existe' : 'É uma conversa, não uma tela do sistema'}</b><span>{t.tipo === 'nova' ? 'Ela será criada nesta mudança.' : 'O Atlas não consegue fotografar a conversa de hoje.'}</span></div>
          : <div className="cel-telas__rola"><iframe key={`${t.id}-${lado}`} className={`cel-telas__quadro${grande ? ' cel-telas__quadro--grande' : ''}`} title={`${t.nome}: ${lado === 'hoje' ? (t.tipo === 'desenho' ? 'desenho anterior' : 'hoje') : 'como vai ficar'}`} sandbox="" srcDoc={soEsta(doc, `${t.id}-${lado}`)} referrerPolicy="no-referrer" /></div>}
        <div className="cel-telas__pe">
          {t.naoSaiu && <span className="cel-sub">O desenho novo desta tela não saiu. Este é o de antes: conte de outro jeito.</span>}
          {t.muda && <span className="cel-momento__txt"><b>O que muda aqui:</b> {t.muda}</span>}
          {i === n - 1 && visor.faltaram.length > 0 && <span className="cel-sub">Não consegui fotografar: {visor.faltaram.join(', ')}.</span>}
          {soVer ? null : pedindo ? <>
            <label htmlFor={idTxt} className="cel-rotulo">O que você quer diferente nesta tela?</label>
            <div className="cel-telas__quer"><textarea id={idTxt} className="cel-campo" rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} /><Microfone gravando={gravando} onAlternar={alternar} /></div>
            <button type="button" className="cel-botao" disabled={!texto.trim()} onClick={() => votar({ d: 'ajustar', quer: texto.trim().slice(0, 1000) })}>{n > 1 ? 'Guardar e continuar' : 'Guardar'}</button>
            <button type="button" className="cel-link" onClick={() => setPedindo(false)}>Voltar</button>
          </> : <>
            <button type="button" className="cel-botao" onClick={() => votar({ d: 'aprovada' })}>Aprovar esta tela</button>
            <button type="button" className="cel-botao cel-botao--sec" onClick={() => { const d = dec[t.id]; setTexto(d?.d === 'ajustar' ? d.quer : ''); setPedindo(true) }}>Quero diferente</button>
            {ok + dif === n && <button type="button" className="cel-link" onClick={() => setFim(true)}>Ir para o fim</button>}
          </>}
        </div>
      </>}
    </div>
  )
}
