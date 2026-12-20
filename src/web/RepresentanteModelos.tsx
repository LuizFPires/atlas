// Luiz, 13/12/2026 (14h22): modelos de mensagem do representante (ideia 3 das referências de CRM).
// "Mensagem pronta" na Carteira: escolhe um modelo, o texto sai com os dados da pessoa (dá para mudar, falando ou escrevendo)
// e vai pelo WhatsApp ou por e-mail. "Modelos de mensagem": ele cria, muda e apaga os dele (a lista toda é salva no servidor).
import { useEffect, useState } from 'react'
import { Icone, Microfone, useVoz } from '../ui'
import type { RepresentanteApi } from './representante-api'
import { linkWhatsapp } from './representante-agenda'
import { CAMPOS_DO_MODELO, noIdioma, preencherModelo, type ModeloMensagem } from './representante-modelos'

function useEsc(fechar: () => void) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [fechar])
}

function Gaveta({ titulo, onFechar, children }: { titulo: string; onFechar: () => void; children: React.ReactNode }) {
  useEsc(onFechar)
  return (
    <div className="ag-gaveta-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <aside className="ag-gaveta" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="ag-gaveta-topo"><h2>{titulo}</h2><button type="button" className="ad-gaveta-x" aria-label="Fechar" onClick={onFechar}><Icone nome="x" tamanho={18} /></button></div>
        {children}
      </aside>
    </div>
  )
}

/** Texto longo com microfone (regra do Luiz: texto longo sempre pode ser falado). */
function TextoFalado({ rotulo, valor, onChange, linhas = 6 }: { rotulo: string; valor: string; onChange: (v: string) => void; linhas?: number }) {
  const { gravando, alternar, suportado } = useVoz((falado) => onChange([valor, falado].filter(Boolean).join(' ')))
  return (
    <label className="ad-campo md-texto">
      <span>{rotulo}</span>
      <span className="md-texto-caixa">
        <textarea rows={linhas} value={valor} onChange={(e) => onChange(e.target.value)} />
        {suportado && <Microfone gravando={gravando} onAlternar={alternar} className="at-mic--campo md-mic" />}
      </span>
    </label>
  )
}

export interface Destinatario { nome: string; empresa: string | null; telefone: string | null; email: string | null }

export function MandarMensagem({ para, modelos, meuNome, meuLink, onFechar }: { para: Destinatario; modelos: readonly ModeloMensagem[]; meuNome: string; meuLink: string; onFechar: () => void }) {
  const [modelo, setModelo] = useState<ModeloMensagem | null>(null)
  const [texto, setTexto] = useState(noIdioma(`Oi, ${para.nome.split(' ')[0]}! Tudo bem?`, `Hi, ${para.nome.split(' ')[0]}! How are you?`))
  const escolher = (m: ModeloMensagem) => { setModelo(m); setTexto(preencherModelo(m.texto, { nome: para.nome, empresa: para.empresa, meuNome, meuLink })) }
  const assunto = modelo?.titulo ?? 'Atlas'
  return (
    <Gaveta titulo={`Mensagem para ${para.nome}`} onFechar={onFechar}>
      <span className="ad-rotulo">ESCOLHA UM MODELO</span>
      <div className="ag-dias" role="group" aria-label="Modelos">
        {modelos.map((m) => <button key={m.id} type="button" className="ag-chip" aria-pressed={modelo?.id === m.id} onClick={() => escolher(m)}>{m.titulo}</button>)}
      </div>
      <TextoFalado rotulo="Mensagem" valor={texto} onChange={setTexto} linhas={7} />
      <div className="md-mandar">
        {para.telefone
          ? <a className="ad-botao ad-botao--lime" href={linkWhatsapp(para.telefone, texto)} target="_blank" rel="noreferrer" aria-label="Mandar no WhatsApp"><Icone nome="whatsapp" tamanho={16} />WhatsApp</a>
          : <span className="ad-mute2">Sem WhatsApp na ficha.</span>}
        {para.email && <a className="ad-botao" href={`mailto:${para.email}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`} aria-label="Mandar por e-mail"><Icone nome="email" tamanho={16} />E-mail</a>}
      </div>
      <p className="ad-mute2">Para mudar os modelos, toque em “Modelos de mensagem”, no topo da Carteira.</p>
    </Gaveta>
  )
}

export function ModelosDeMensagem({ api, modelos, onSalvo, onFechar }: { api: RepresentanteApi; modelos: readonly ModeloMensagem[]; onSalvo: (m: ModeloMensagem[]) => void; onFechar: () => void }) {
  const [lista, setLista] = useState<ModeloMensagem[]>(() => modelos.map((m) => ({ ...m })))
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const mudar = (i: number, campo: 'titulo' | 'texto', v: string) => setLista((l) => l.map((m, j) => (j === i ? { ...m, [campo]: v } : m)))
  const salvar = async () => {
    setIndo(true)
    setErro('')
    const r = await api.salvarModelos(lista.map((m) => ({ ...m, titulo: m.titulo.trim(), texto: m.texto.trim() })))
    setIndo(false)
    if (r.ok) onSalvo(r.modelos); else setErro(r.mensagem)
  }
  return (
    <Gaveta titulo="Modelos de mensagem" onFechar={onFechar}>
      <p className="ad-mute2">Textos que você reusa no WhatsApp e no e-mail. Na hora de mandar, estes campos viram os dados da pessoa:</p>
      <ul className="md-campos">{CAMPOS_DO_MODELO.map((c) => <li key={c.campo}><code>{c.campo}</code> {c.quer_dizer}</li>)}</ul>
      {erro && <p role="alert" className="ad-erro">{erro}</p>}
      {lista.map((m, i) => (
        <div key={m.id || `novo-${i}`} className="md-modelo" role="group" aria-label={`Modelo ${i + 1}`}>
          <div className="md-modelo-topo">
            <label className="ad-campo"><span>{`Título do modelo ${i + 1}`}</span><input maxLength={40} value={m.titulo} onChange={(e) => mudar(i, 'titulo', e.target.value)} /></label>
            <button type="button" className="ad-gaveta-x" aria-label={`Apagar o modelo ${m.titulo || i + 1}`} onClick={() => setLista((l) => l.filter((_, j) => j !== i))}><Icone nome="x" tamanho={16} /></button>
          </div>
          <TextoFalado rotulo={`Texto do modelo ${i + 1}`} valor={m.texto} onChange={(v) => mudar(i, 'texto', v)} linhas={4} />
        </div>
      ))}
      {lista.length < 20 && <button type="button" className="ad-botao ag-mais" onClick={() => setLista((l) => [...l, { id: '', titulo: '', texto: '' }])}><Icone nome="mais" tamanho={16} />Novo modelo</button>}
      <button type="button" className="ad-botao ad-botao--lime" disabled={indo} onClick={() => void salvar()}>{indo ? 'Salvando…' : 'Salvar os modelos'}</button>
    </Gaveta>
  )
}
