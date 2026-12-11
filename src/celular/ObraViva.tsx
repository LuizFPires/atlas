// Luiz, 11/12/2026 09h26 (protótipo "B com C" aprovado): a tela da obra no celular mostra que ela está andando.
//  - Anel de avanço (o número da obra), andares prontos, quanto falta e o sinal "ao vivo".
//  - Equipe na obra agora: quem trabalha e o que faz (o mesmo "Agora na obra" do notebook).
//  - Linha do tempo dos andares: os prontos resumidos, o atual aberto com a barra das tarefas, os próximos resumidos.
//  - "Andar N pronto!": aparece alguns segundos quando um andar termina.
// Leve de propósito: animações só de transform/opacity (o celular faz sem esforço), um relógio de 5 s que para com o app em
// segundo plano, e nada se mexe para quem pediu menos movimento no telefone (prefers-reduced-motion, em celular.css).
import { useEffect, useRef, useState } from 'react'
import { textoAvanco } from '../app/avanco'
import { Icone, type NomeIcone } from '../ui/Icone'

export interface VivaObra {
  equipe: { sigla: string; quem: string; oque: string; tom: 'ativo' | 'espera' }[]
  /** Último sinal da linha (ISO); null sem ninguém trabalhando. */
  sinal: string | null
  etapas: { n: number; nome: string; feitas: number; total: number }[]
  /** "≈ 6 h"; null sem medida. */
  restante: string | null
}

interface Props {
  pct: number
  total: number
  prontos: number
  etapaAtual: { numero: number; rotulo: string }
  pronta: boolean
  noticia: string
  quando: string
  viva?: VivaObra | null
  /** Luiz, 11/12/2026 13h56: as últimas ações ao vivo (frase simples e o arquivo), a mais nova por último. */
  atividade?: { linhas: { t: string; ic: string; txt: string; arq?: string }[]; em: string } | null
  agora?: () => number
  /** O nome da obra (o selo "<obra> entregue!"). */
  nome?: string
}

const ICONE_ATIVIDADE: Record<string, NomeIcone> = { escrever: 'martelo', ler: 'livro', procurar: 'lupa', testar: 'check', guardar: 'pasta', enviar: 'nuvem', equipe: 'pessoas', organizar: 'lista', publicar: 'enviar', trabalhar: 'obra' }

const R = 33
const VOLTA = 2 * Math.PI * R

function useRelogio(agora: () => number, ligado: boolean) {
  const [t, setT] = useState(agora)
  useEffect(() => {
    if (!ligado) return
    let id: ReturnType<typeof setInterval> | null = null
    const ligar = () => { if (!id) id = setInterval(() => setT(agora()), 5000) }
    const desligar = () => { if (id) { clearInterval(id); id = null } }
    const ver = () => { if (document.hidden) desligar(); else { setT(agora()); ligar() } }
    ligar()
    document.addEventListener('visibilitychange', ver)
    return () => { desligar(); document.removeEventListener('visibilitychange', ver) }
  }, [agora, ligado])
  return t
}

function textoSinal(sinal: string, agora: number) {
  const s = Math.max(0, Math.round((agora - Date.parse(sinal)) / 1000))
  if (!Number.isFinite(s)) return null
  return s < 60 ? `sinal há ${s} s` : `sinal há ${Math.round(s / 60)} min`
}

const nomeBonito = (n: string) => (n ? n.charAt(0).toLocaleUpperCase('pt-BR') + n.slice(1) : '')
/** "hoje às 17h58" · "ontem às 9h10" · "em 09/12 às 17h58" (Brasília). */
function quandoTerminou(iso: string, agoraMs: number) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const dia = (x: Date) => x.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
  const h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(':', 'h')
  const agora = new Date(agoraMs)
  return dia(d) === dia(agora) ? `hoje às ${h}` : dia(d) === dia(new Date(agoraMs - 86_400_000)) ? `ontem às ${h}` : `em ${dia(d)} às ${h}`
}
const hora = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(':', 'h') }

export function ObraViva({ pct, total, prontos, etapaAtual, pronta, noticia, quando, viva = null, atividade = null, agora = Date.now, nome = '' }: Props) {
  const agoraMs = useRelogio(agora, !!viva?.sinal || !!atividade)
  // Ao vivo: só o que chegou nos últimos 2 minutos (o notebook manda enquanto a tela está aberta).
  const feed = atividade && atividade.linhas.length && agoraMs - Date.parse(atividade.em) <= 120_000 ? [...atividade.linhas].reverse().slice(0, 5) : []
  const sinal = viva?.sinal ? textoSinal(viva.sinal, agoraMs) : null
  // "Andar N pronto!": compara com o que estava na tela antes (nunca na primeira vez que abre).
  const antes = useRef(prontos)
  const [festa, setFesta] = useState<{ andar: number; faltam: number } | null>(null)
  useEffect(() => {
    if (prontos > antes.current && !pronta) {
      const f = { andar: prontos, faltam: Math.max(0, total - prontos) }
      const t0 = setTimeout(() => setFesta(f), 0)
      const t1 = setTimeout(() => setFesta(null), 5000)
      antes.current = prontos
      return () => { clearTimeout(t0); clearTimeout(t1) }
    }
    antes.current = prontos
  }, [prontos, total, pronta])

  const etapas = viva?.etapas?.length ? viva.etapas : null
  const atual = etapas?.find((x) => x.n === etapaAtual.numero) ?? null
  const pctAndar = atual && atual.total ? Math.round((atual.feitas / atual.total) * 100) : null
  const feitosAntes = etapas ? etapas.filter((x) => x.n < etapaAtual.numero) : []
  const depois = etapas ? etapas.filter((x) => x.n > etapaAtual.numero) : []
  const prontosVisiveis = feitosAntes.slice(-2)
  const prontosEscondidos = feitosAntes.length - prontosVisiveis.length
  const proximos = depois.slice(0, 1)
  const restantes = etapas ? depois.length - proximos.length : Math.max(0, total - etapaAtual.numero)
  const valor = Math.max(0, Math.min(100, pct))

  return (
    <>
      {/* Luiz, 11/12/2026 18h59 (opção A aprovada às 19h00): obra pronta = o selo "<obra> entregue!" no lugar do anel fechado. */}
      {pronta ? (
        <section className="cel-cartao cel-viva-entregue" aria-label="Obra entregue">
          <svg className="cel-viva-selo" width="76" height="76" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" /><path d="M25 41l10 10 20-22" /></svg>
          <span className="cel-viva-entregue__txt">
            <b>{`${nomeBonito(nome) || 'Obra'} entregue!`}</b>
            <span className="cel-sub">{total > 0 ? `Os ${total} andares estão prontos.` : 'Todos os andares estão prontos.'}</span>
            {quandoTerminou(quando, agoraMs) && <span className="cel-sub">{`Terminou ${quandoTerminou(quando, agoraMs)}.`}</span>}
          </span>
        </section>
      ) : (
      <section className="cel-cartao cel-viva-topo" aria-label="Avanço da obra">
          <svg className="cel-viva-anel" width="80" height="80" viewBox="0 0 80 80" role="progressbar" aria-label="Avanço da obra" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(valor)}>
            <circle cx="40" cy="40" r={R} className="cel-viva-anel__fundo" />
            <circle cx="40" cy="40" r={R} className="cel-viva-anel__feito" strokeDasharray={VOLTA} strokeDashoffset={VOLTA * (1 - valor / 100)} transform="rotate(-90 40 40)" />
          </svg>
          <div className="cel-viva-topo__txt">
            <span className="cel-viva-pct">{textoAvanco(pct)}%</span>
            <span className="cel-sub">{pronta ? 'Todos os andares prontos' : `${prontos} de ${total} andares prontos${viva?.restante ? ` · ${viva.restante} para acabar` : ''}`}</span>
            {sinal && <span className="cel-viva-sinal"><span className="cel-viva-ponto" aria-hidden="true" />{`ao vivo · ${sinal}`}</span>}
          </div>
        </section>
      )}

      {feed.length > 0 && (
        <section className="cel-cartao cel-viva-feed" aria-label="Agora na obra">
          <span className="cel-viva-sinal"><span className="cel-viva-ponto" aria-hidden="true" />Agora na obra · ao vivo</span>
          <ul className="cel-viva-feed__lista" aria-label="Agora na obra, ao vivo">
            {feed.map((l) => (
              <li key={`${l.t}-${l.txt}-${l.arq ?? ''}`} className="cel-viva-feed__linha">
                <span className="cel-viva-feed__ic" aria-hidden="true"><Icone nome={ICONE_ATIVIDADE[l.ic] ?? 'obra'} tamanho={14} /></span>
                <span className="cel-viva-feed__txt"><span>{l.txt}</span>{l.arq && <small>{l.arq}</small>}</span>
                <time>{hora(l.t)}</time>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!feed.length && !!viva?.equipe?.length && (
        <section className="cel-cartao cel-viva-equipe" aria-label="Equipe na obra agora">
          <span className="cel-rotulo">Equipe na obra agora</span>
          {viva.equipe.map((q) => (
            <div key={`${q.quem}-${q.oque}`} className={`cel-viva-pessoa${q.tom === 'espera' ? ' cel-viva-pessoa--espera' : ''}`}>
              <span className="cel-viva-sigla" aria-hidden="true">{q.sigla}</span>
              <span className="cel-viva-pessoa__txt"><b>{q.quem}</b><small>{q.oque}{q.tom === 'ativo' && <span className="cel-viva-digita" aria-hidden="true">…</span>}</small></span>
            </div>
          ))}
        </section>
      )}

      {!pronta && <section className="cel-cartao" aria-label="Linha do tempo da obra">
        <ol className="cel-viva-linha" aria-label="Andares da obra">
          {!pronta && prontosEscondidos > 0 && <li className="cel-viva-andar cel-viva-andar--feito cel-viva-andar--resumo"><span className="cel-viva-bola" aria-hidden="true" />{`+ ${prontosEscondidos} ${prontosEscondidos === 1 ? 'andar pronto' : 'andares prontos'}`}</li>}
          {!pronta && prontosVisiveis.map((x) => (
            <li key={x.n} className="cel-viva-andar cel-viva-andar--feito"><span className="cel-viva-bola" aria-hidden="true"><Icone nome="check" tamanho={10} /></span><span className="cel-viva-andar__nome">{`Andar ${x.n} · ${x.nome}`}</span><small>pronto</small></li>
          ))}
          {!pronta && (
            <li className="cel-viva-andar cel-viva-andar--atual" aria-current="step">
              <span className="cel-viva-bola cel-viva-bola--atual" aria-hidden="true" />
              <b>{`Andar ${etapaAtual.numero} · ${etapaAtual.rotulo}`}</b>
              {atual && pctAndar !== null && <>
                <span className="cel-viva-barra" role="progressbar" aria-label={`Tarefas do andar ${etapaAtual.numero}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctAndar}><i style={{ transform: `scaleX(${pctAndar / 100})` }} /></span>
                <small>{`${atual.feitas} de ${atual.total} tarefas`}</small>
              </>}
              {!viva?.equipe?.length && noticia && <small className="cel-viva-noticia"><time>{hora(quando)}</time> {noticia}</small>}
            </li>
          )}
          {!pronta && proximos.map((x) => (
            <li key={x.n} className="cel-viva-andar cel-viva-andar--falta"><span className="cel-viva-bola" aria-hidden="true" /><span className="cel-viva-andar__nome">{`Andar ${x.n} · ${x.nome}`}</span></li>
          ))}
          {!pronta && restantes > 0 && <li className="cel-viva-andar cel-viva-andar--falta cel-viva-andar--resumo"><span className="cel-viva-bola" aria-hidden="true" />{`+ ${restantes} ${restantes === 1 ? 'andar' : 'andares'}`}</li>}
        </ol>
      </section>}

      {festa && <div className="cel-viva-festa" role="status"><Icone nome="check" tamanho={16} /> {`Andar ${festa.andar} pronto! ${festa.faltam ? `Faltam ${festa.faltam}.` : 'Era o último.'}`}</div>}
    </>
  )
}
