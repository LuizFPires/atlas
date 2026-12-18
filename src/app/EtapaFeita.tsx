// Conferir uma etapa já feita (Luiz, 18/12/2026 05h15, 05h42 e 05h52; quadros "Consulta*" do canvas).
// Tocar em "1 · A ideia", "2 · O visual" ou "3 · O nome" depois de feitos mostra o que foi decidido, com o selo GUARDADO.
// Nada é recarregado nem refeito: mudar é sempre um toque explícito, e mudar o visual pede confirmação.
import { useEffect, useState } from 'react'
import { Botao, Icone } from '../ui'
import { Logo } from './Batismo'
import type { ObraDoEstilo } from './Estilo'
import type { EtapaDoCaminho } from './EtapasObra'
import { quandoCurto, type EtapaConsultavel, type IdeiaGuardada, type MarcaGuardada, type PonteConsulta, type VisualGuardado } from './ponte-consulta'
import { montarSrcDoc, SANDBOX_PREVIEW } from './ponte-prototipo'
import './etapa-feita.css'

const PARA_ONDE: Record<EtapaDoCaminho, string> = { ideia: 'a ideia', estilo: 'o visual', batismo: 'o nome', telas: 'o protótipo', contas: 'as contas', aprovar: 'o começo' }

interface Props {
  etapa: EtapaConsultavel
  obra: ObraDoEstilo
  consulta: PonteConsulta
  /** Para onde "Voltar" leva (a etapa em que a pessoa estava). */
  volta: EtapaDoCaminho
  onVoltar: () => void
  /** Abrir a etapa para fazer de novo (também quando não há nada guardado). */
  onMudar: () => void
}

type Lido = IdeiaGuardada | VisualGuardado | MarcaGuardada

export function EtapaFeita({ etapa, obra, consulta, volta, onVoltar, onMudar }: Props) {
  const [lido, setLido] = useState<Lido | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  useEffect(() => {
    let vivo = true
    consulta.ler(obra.pasta, etapa).then(
      (r) => { if (!vivo) return; if (r) setLido(r); else onMudar() },
      () => { if (vivo) onMudar() },
    )
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lê uma vez por etapa
  }, [obra.pasta, etapa])

  if (!lido) return <div className="at-feita" aria-busy="true" />

  const numero = etapa === 'ideia' ? 1 : etapa === 'estilo' ? 2 : 3
  const rotulo = etapa === 'ideia' ? 'A IDEIA' : etapa === 'estilo' ? 'O VISUAL' : 'O NOME'
  const titulo = etapa === 'ideia' ? 'A ideia que você contou' : etapa === 'estilo' ? 'O visual que você escolheu' : 'O nome do seu sistema'
  const sub = etapa === 'ideia'
    ? 'Está guardada. Foi ela que virou o mapa das telas. Aqui é só para conferir.'
    : etapa === 'estilo' ? 'Está guardado e já é o visual das telas do protótipo. Aqui é só para conferir.'
      : 'Está guardado e já aparece nas telas do protótipo. Aqui é só para conferir.'
  const mudar = etapa === 'ideia' ? 'Acrescentar ou mudar a ideia' : etapa === 'estilo' ? 'Mudar o visual' : 'Escolher outro nome'
  const quando = quandoCurto(lido.quando)

  return (
    <div className="at-feita">
      <header className="at-feita__topo">
        <div className="at-feita__linha"><span className="at-feita__olho">{`${numero} · ${rotulo}`}</span><span className="at-feita__selo"><Icone nome="check" tamanho={12} />GUARDADO</span></div>
        <h1>{titulo}</h1>
        <p>{sub}</p>
      </header>

      {etapa === 'ideia' && (
        <section className="at-feita__cartao" aria-label="O que você contou">
          <span className="at-feita__olho">{quando ? `O QUE VOCÊ CONTOU · ${quando.toUpperCase()}` : 'O QUE VOCÊ CONTOU'}</span>
          <p className="at-feita__relato">{(lido as IdeiaGuardada).relato}</p>
        </section>
      )}

      {etapa === 'estilo' && (() => {
        const v = lido as VisualGuardado
        return (
          <section className="at-feita__cartao" aria-label="O visual guardado">
            <div className="at-feita__visual-cab">
              <b>{v.tipo === 'identidade' ? 'A sua identidade visual' : v.nome}</b>
              {v.de && <span>{v.de}</span>}
              {v.cores && (
                <span className="at-feita__cores" aria-label="Cores">
                  <span className="at-feita__olho">CORES</span>
                  <span className="at-feita__trio"><i style={{ flex: 6, background: v.cores.fundo }} /><i style={{ flex: 3, background: v.cores.topo }} /><i style={{ flex: 1, background: v.cores.destaque }} /></span>
                </span>
              )}
            </div>
            {v.telas.length > 0 && (
              <div className="at-feita__telas">
                {v.telas.map((t, i) => {
                  const doc = montarSrcDoc(t.html)
                  return doc ? <div key={t.nome} className="at-feita__tela"><iframe title={`Tela ${i + 1} do visual guardado`} sandbox={SANDBOX_PREVIEW} srcDoc={doc} referrerPolicy="no-referrer" tabIndex={-1} /></div> : null
                })}
              </div>
            )}
            {quando && <span className="at-feita__olho at-feita__quando">{`ESCOLHIDO EM ${quando.toUpperCase()}`}</span>}
          </section>
        )
      })()}

      {etapa === 'batismo' && (() => {
        const m = lido as MarcaGuardada
        return (
          <section className="at-feita__cartao at-feita__marca" aria-label="O nome guardado">
            <span className="at-feita__logo">
              {m.logo?.tipo === 'imagem' ? <img src={m.logo.dataUrl} alt="Logo" /> : m.logo?.tipo === 'icone' ? <Logo id={m.logo.id} tamanho={64} /> : null}
            </span>
            <span className="at-feita__marca-txt">
              <b>{m.nome}</b>
              {m.slogan && <span>{m.slogan}</span>}
              {quando && <span className="at-feita__olho at-feita__quando">{`ESCOLHIDO EM ${quando.toUpperCase()}`}</span>}
            </span>
          </section>
        )
      })()}

      <div className="at-feita__acoes">
        <Botao onClick={onVoltar}>{`Voltar para ${PARA_ONDE[volta]} →`}</Botao>
        <Botao variante="secundario" onClick={() => (etapa === 'estilo' ? setConfirmar(true) : onMudar())}><Icone nome="lapis" tamanho={16} /> {mudar}</Botao>
        <span className="at-feita__nota">{`Nada muda sozinho: só se você tocar em "${mudar}".`}</span>
      </div>

      {confirmar && (
        <div className="at-feita__fundo">
          <section className="at-feita__confirma" role="dialog" aria-modal="true" aria-label="Mudar o visual?">
            <h2>Mudar o visual?</h2>
            <p>Você volta aos jeitos para escolher outro. Quando escolher, as telas do protótipo são pintadas de novo com o visual novo. O que você já pediu de mudança continua valendo.</p>
            <div className="at-feita__confirma-acoes">
              <Botao onClick={onMudar}>Sim, escolher outro visual</Botao>
              <Botao variante="secundario" onClick={() => setConfirmar(false)}>{`Manter o ${(lido as VisualGuardado).nome || 'visual de agora'}`}</Botao>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
