// Versões do protótipo (Luiz, 03/12/2026, protótipo aprovado "Versões · 3"). Cada pedido de mudança vira uma versão nova;
// antes de voltar, o cliente vê lado a lado o que volta, o que sai e o que continua igual. O HTML das telas só vive em
// iframe com sandbox vazio (como no quadro).
import { useEffect, useState } from 'react'
import { compararVersoes, oQueMudou, quandoFoi, type ParDeTela } from './comparar-versoes'
import { aparelhoDaTela, montarSrcDoc, SANDBOX_PREVIEW, type TelaDesenhada, type VersaoProto } from './ponte-prototipo'
import { ALTURA_CELULAR, ALTURA_COMPUTADOR, LARGURA_CELULAR, LARGURA_COMPUTADOR } from './tamanhos-tela'
import './gaveta-versoes.css'

interface Props {
  versoes: VersaoProto[]
  atual: number
  ocupado?: boolean
  onVoltar: (numero: number) => Promise<void> | void
  onFechar: () => void
  /** Só para os testes (o "hoje"/"ontem"). */
  agora?: Date
}

const MAX_PARES = 6

function tituloDaVolta(voltam: number, saem: number): string {
  const v = voltam === 1 ? '1 tela volta a ser como era' : `${voltam} telas voltam a ser como eram`
  const sa = saem === 1 ? '1 tela sai do protótipo' : `${saem} telas saem do protótipo`
  if (voltam && saem) return `${v}. ${sa}`
  if (voltam) return v
  if (saem) return `${sa}. As outras ficam iguais`
  return 'Nenhuma tela muda'
}

function Miniatura({ tela, titulo, destaque }: { tela: TelaDesenhada | null; titulo: string; destaque?: boolean }) {
  const cls = `at-versoes__mini${destaque ? ' at-versoes__mini--fica' : ''}`
  if (!tela) return <div className={`${cls} at-versoes__mini--vazia`}><span>{titulo}</span></div>
  const pc = aparelhoDaTela(tela) === 'computador'
  const w = pc ? LARGURA_COMPUTADOR : LARGURA_CELULAR
  const h = pc ? ALTURA_COMPUTADOR : ALTURA_CELULAR
  const escala = pc ? 0.2 : 0.28
  const doc = montarSrcDoc(tela.html)
  return (
    <div className={cls}>
      <div style={{ width: w * escala, height: h * escala, overflow: 'hidden', position: 'relative' }}>
        {doc === null
          ? <span className="at-versoes__grande">Tela grande demais para mostrar aqui.</span>
          : <iframe title={titulo} sandbox={SANDBOX_PREVIEW} srcDoc={doc} referrerPolicy="no-referrer" tabIndex={-1}
              style={{ width: w, height: h, transform: `scale(${escala})`, transformOrigin: '0 0', border: 0, pointerEvents: 'none' }} />}
      </div>
    </div>
  )
}

export function GavetaVersoes({ versoes, atual, ocupado, onVoltar, onFechar, agora }: Props) {
  const anterior = [...versoes].reverse().find((v) => v.numero < atual)
  const [sel, setSel] = useState<number>(anterior?.numero ?? atual)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])

  const vAtual = versoes.find((v) => v.numero === atual)
  const vSel = versoes.find((v) => v.numero === sel)
  const c = vAtual && vSel && sel !== atual ? compararVersoes(vAtual, vSel) : null
  const pares: ParDeTela[] = c ? [...c.voltam, ...c.saem.map((t) => ({ id: t.id, nome: t.nome, agora: t, fica: null }))] : []

  return (
    <div className="at-versoes__fundo" onClick={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <section className="at-versoes" role="dialog" aria-modal="true" aria-label="Versões do protótipo">
        <div className="at-versoes__lista">
          <div className="at-versoes__cab">
            <h2>Versões</h2>
            <button type="button" className="at-versoes__x" aria-label="Fechar" onClick={onFechar}>×</button>
          </div>
          <p className="at-versoes__dica">Cada pedido de mudança vira uma versão nova, numerada na ordem. Nenhuma se perde.</p>
          {[...versoes].reverse().map((v) => {
            const i = versoes.indexOf(v)
            const quando = quandoFoi(v.em, agora)
            const pedido = v.pedido ?? (i === 0 ? 'Primeiras telas, a partir da sua ideia.' : v.resumo)
            return (
              <button key={v.numero} type="button" aria-label={`Versão ${v.numero}${v.numero === atual ? ' (a que você está vendo)' : ''}`} aria-pressed={v.numero === sel}
                className={`at-versoes__item${v.numero === sel ? ' at-versoes__item--on' : ''}`} onClick={() => setSel(v.numero)}>
                <span className="at-versoes__item-top"><b>VERSÃO {v.numero}</b>{quando && <> · {quando}</>}{v.numero === atual && <span className="at-versoes__agora">AGORA</span>}</span>
                <span className="at-versoes__pediu">{v.pedido ? 'Você pediu' : 'Começo'}</span>
                <span className="at-versoes__pedido">“{pedido}”</span>
                <span className="at-versoes__mudou">{oQueMudou(v, i > 0 ? versoes[i - 1] : null)}</span>
              </button>
            )
          })}
        </div>
        <div className="at-versoes__lado">
          {!c && <p className="at-versoes__vendo">Esta é a versão que você está vendo agora. Escolha outra versão à esquerda para ver o que muda antes de voltar para ela.</p>}
          {c && vSel && (
            <>
              <span className="at-versoes__rotulo">SE VOCÊ VOLTAR PARA A VERSÃO {sel}</span>
              <h3>{tituloDaVolta(c.voltam.length, c.saem.length)}</h3>
              <div className="at-versoes__numeros">
                <div aria-label="telas voltam como eram"><b>{c.voltam.length}</b><span>telas voltam como eram</span></div>
                <div aria-label="telas saem do protótipo" className={c.saem.length ? 'at-versoes__saem' : ''}><b>{c.saem.length}</b><span>telas saem do protótipo</span></div>
                <div aria-label="telas continuam iguais"><b>{c.iguais}</b><span>telas continuam iguais</span></div>
              </div>
              {pares.length > 0 && <b className="at-versoes__compare">Compare antes de decidir</b>}
              {pares.slice(0, MAX_PARES).map((p) => (
                <div key={p.id} className="at-versoes__par">
                  <span className="at-versoes__nome">{p.nome}</span>
                  <div className="at-versoes__dois">
                    <div><span className="at-versoes__rotulo">COMO ESTÁ AGORA · VERSÃO {atual}</span><Miniatura tela={p.agora} titulo={p.agora ? `${p.nome} como está agora, na versão ${atual}` : 'Esta tela não existe agora'} /></div>
                    <div><span className="at-versoes__rotulo at-versoes__rotulo--lime">COMO FICA · VERSÃO {sel}</span><Miniatura destaque tela={p.fica} titulo={p.fica ? `${p.nome} como fica na versão ${sel}` : `Esta tela não existe na versão ${sel}`} /></div>
                  </div>
                </div>
              ))}
              {pares.length > MAX_PARES && <p className="at-versoes__mais">{pares.length - MAX_PARES === 1 ? 'E mais 1 tela muda.' : `E mais ${pares.length - MAX_PARES} telas mudam.`}</p>}
              <p className="at-versoes__nada">Nada se perde: a versão {atual} continua guardada. Se mudar de ideia, abra Versões e volte para ela.</p>
              <div className="at-versoes__acoes">
                <button type="button" className="at-versoes__voltar" disabled={ocupado} onClick={() => void onVoltar(sel)}>Voltar para a versão {sel}</button>
                <button type="button" className="at-versoes__ficar" onClick={onFechar}>Continuar na versão {atual}</button>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
