// Relatório do "Testar a ideia", com a mesma cara do protótipo aprovado (TI1TestarIdeia, Luiz em 28/11/2026): aviso amarelo de
// termômetro, o veredito com o anel (usariam, não usariam, em dúvida), quanto pagariam, pontos fortes e fracos, o mapa de calor
// por tipo de agente em barras de duelo (tocar na linha mostra o que o grupo disse), as entrevistas e as ideias para o protótipo.
// Os números vêm do programa; o Claude só agrupa os motivos em temas.
import { useContext, useState, useSyncExternalStore } from 'react'
import { AvisoPlano } from './AvisoPlano'
import { ContextoPlanoAtlas, libera } from './plano-atlas'
import { CampoFalado } from '../ui'
import { textoDaTrava } from './explicar-trava'
import { GavetaEntrevistas } from './GavetaEntrevistas'
import { esquecerRevisao, ouvirRevisoes, pedidoDeRevisao, revisaoDe, revisar } from './revisao-teste'
import type { AgenteNaCena, CenaTeste, ContagemTeste, PonteTestar, RelatorioTeste, ResumoTeste, TemaRelatorio } from './ponte-testar'
import { AVISO_IA, frasesDoVeredito } from './testar-ideia-util'
import { localDaTela } from '../i18n/formato'

interface Props {
  rel: RelatorioTeste; resumo: ResumoTeste; nome: string; cena: CenaTeste; pasta: string; ponte: PonteTestar; onVoltar: () => void; onDeNovo: () => void
  /** Abre já com a gaveta de entrevistas (botão "Entrevistar agentes" da lista). */
  entrevistar?: boolean
  /** Revisa o protótipo com o pedido e devolve o número da versão nova (para aprovar na aba Protótipo). */
  revisarPrototipo?: (pedido: string) => Promise<number>
  onVerPrototipo?: () => void
  /** "Construir assim mesmo". */
  onConstruir?: () => void
  ondeAprovar?: string
}
const mil = (n: number) => n.toLocaleString(localDaTela())
const corDe = (a: AgenteNaCena) => (a.r === 'usaria' ? 'var(--azul)' : a.r === 'nao' ? 'var(--verm)' : '#5A6068')
const curto = (s: string) => (s.length > 120 ? s.slice(0, 117) + '…' : s)

export function RelatorioTesteView({ rel, resumo, nome, cena, pasta, ponte, entrevistar, onVoltar, onDeNovo, revisarPrototipo, onVerPrototipo, onConstruir, ondeAprovar = 'na aba Protótipo' }: Props) {
  // Planos (28/11/2026): entrevistar as pessoas do teste é do Master. Nos outros, o toque explica e leva aos planos.
  const plano = useContext(ContextoPlanoAtlas)
  const podeEntrevistar = libera(plano, 'entrevistas')
  const [avisoPlano, setAvisoPlano] = useState(false)
  const [gaveta, setGavetaBruta] = useState<{ aberto: string | 'lista'; busca?: string } | null>(entrevistar && podeEntrevistar && cena.agentes.length ? { aberto: 'lista' } : null)
  const setGaveta = (g: { aberto: string | 'lista'; busca?: string } | null) => { if (g && !podeEntrevistar) { setAvisoPlano(true); return } setGavetaBruta(g) }
  const g = rel.geral
  const v = frasesDoVeredito(rel)
  const dims = Object.keys(rel.porTipo).filter((k) => rel.porTipo[k].length > 1)
  const [dim, setDim] = useState(dims.includes('Profissão') ? 'Profissão' : dims[0])
  const [linha, setLinha] = useState<string | null>(null)
  const maxPreco = Math.max(1, ...rel.preco.map((p) => p.n))
  const topo = rel.preco.reduce<{ rotulo: string; n: number } | null>((m, p) => (!m || p.n > m.n ? p : m), null)
  const u = g.pctUsaria, n = g.pctNao
  const det = dim && linha ? rel.porTipo[dim].find((x) => x.valor === linha) : null
  const doGrupo = det ? cena.agentes.filter((a) => a.tracos[dim] === det.valor && a.fala) : []
  const fala = (r: AgenteNaCena['r']) => { const a = doGrupo.find((x) => x.r === r); return a ? `“${curto(a.fala!)}” (${a.nome}, ${a.idade})` : null }
  return (
    <>
      <div className="ti-topo"><small><button type="button" onClick={onVoltar}>← {nome.toUpperCase()} · TESTAR A IDEIA</button> · TESTE {resumo.n}{resumo.versao ? ` · PROTÓTIPO ${resumo.versao.toUpperCase()}` : ''} · SALVO</small><h1>O que {mil(g.total)} agentes de IA acharam do {nome}</h1></div>
      <div className="ti-rel">
        <div className="ti-termo ti-span3" role="note"><span className="ti-qi" aria-hidden="true">!</span><div><b>Isto é um termômetro, não uma pesquisa de mercado.</b><span>As {mil(resumo.quantidade)} “pessoas” são agentes de IA, não pessoas reais: uma IA só fazendo {mil(resumo.quantidade)} papéis, a partir do seu briefing. Ninguém provou que ela acerta, e rodar de novo pode dar números diferentes. Use para achar problemas e ideias. O Atlas não recomenda nem garante nada: a decisão de construir, mudar ou lançar é sua.</span></div></div>
        <div className="ti-card ti-span2">
          <span className="ti-r">O TERMÔMETRO · AGENTES DE IA</span>
          <div className="ti-veredito">
            <div className="ti-anel" style={{ background: `conic-gradient(var(--azul) 0 ${u}%, var(--verm) ${u}% ${u + n}%, #3A3F46 ${u + n}% 100%)` }} role="img" aria-label={`${u}% usariam, ${n}% não usariam, ${g.pctDuvida}% em dúvida`}><div><span><b>{u}%</b><br /><small>usariam</small></span></div></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <b style={{ fontSize: 22, lineHeight: 1.25 }}>{v.titulo}</b>
              <span style={{ fontSize: 14, color: 'var(--mute)', lineHeight: 1.5 }}>{mil(g.usaria)} agentes usariam, {mil(g.nao)} não, {mil(g.duvida)} ficaram em dúvida.{v.quem ? ` ${v.quem}` : ''}</span>
              {rel.mudaram > 0 && <span className="ti-nota">Depois da conversa entre eles, {mil(rel.mudaram)} mudaram de ideia ({mil(rel.passaramAGostar)} passaram a gostar).</span>}
              {rel.semResposta > 0 && <span className="ti-nota">{mil(rel.semResposta)} agentes não responderam e ficaram fora das contas.</span>}
            </div>
          </div>
        </div>
        <div className="ti-card">
          <span className="ti-r">QUANTO PAGARIAM POR MÊS</span>
          <div className="ti-hist" role="img" aria-label={rel.preco.map((p) => `${p.rotulo}: ${p.n}`).join(', ')}>
            {rel.preco.map((p) => <div key={p.rotulo}><i className={p === topo ? 'on' : ''} style={{ height: `${Math.max(4, (p.n / maxPreco) * 100)}%` }} />{p.rotulo}</div>)}
          </div>
          <span className="ti-nota">{topo && topo.n > 0 ? `O mais escolhido: ${topo.rotulo}.` : 'Ninguém disse quanto pagaria.'}{rel.produto.preco ? ` Hoje o ${nome} está em R$ ${mil(rel.produto.preco)}.` : ''}</span>
        </div>
        {/* Luiz, 18/12/2026 19h37: pontos fortes e fracos na largura toda, metade cada (sem o vazio preto à direita). */}
        <div className="ti-span3 ti-dois">
          <Temas titulo="PONTOS FORTES" lista={rel.fortes} cor="var(--azul)" />
          <Temas titulo="PONTOS FRACOS" lista={rel.fracos} cor="var(--verm)" />
        </div>
        {dim && (
          <div className="ti-card ti-span3">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}><span className="ti-r">MAPA DE CALOR · QUEM GOSTOU, POR TIPO DE AGENTE</span><span className="ti-nota">Toque numa linha para ver o que esse grupo disse.</span></div>
            <div className="ti-dims">{dims.map((k) => <button key={k} type="button" aria-pressed={k === dim} onClick={() => { setDim(k); setLinha(null) }}>{k}</button>)}</div>
            <div className="ti-calor">{rel.porTipo[dim].map((x) => <Duelo key={x.valor} x={x} on={x.valor === linha} onClick={() => setLinha(x.valor === linha ? null : x.valor)} />)}</div>
            <div className="ti-calor-leg"><span><i style={{ background: '#4C8DFF' }} />a favor</span><span><i style={{ background: '#5A6068' }} />em dúvida</span><span><i style={{ background: '#FF5A4E' }} />contra</span><span className="ti-nota" style={{ marginLeft: 'auto' }}>Cada linha soma os agentes daquele tipo. Grupos com menos de 20 agentes aparecem apagados: são poucos para tirar conclusão.</span></div>
            {det && (
              <div className="ti-calor-det" role="status">
                <b>{det.valor} · {mil(det.total)} agentes.</b>{' '}
                {fala('usaria') ? <>Quem gostou disse: {fala('usaria')}. </> : 'Ninguém desse grupo deixou uma fala a favor. '}
                {fala('nao') ? <>Quem não gostou disse: {fala('nao')}. </> : 'Ninguém desse grupo deixou uma fala contra. '}
                {cena.agentes.length > 0 && <button type="button" className="ti-bt mini" onClick={() => setGaveta({ aberto: 'lista', busca: det.valor })}>Entrevistar alguém desse grupo →</button>}
              </div>
            )}
          </div>
        )}
        {cena.agentes.length > 0 && (
          <div className="ti-card ti-span3">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}><span className="ti-r">ENTREVISTE QUALQUER UM DOS {mil(cena.agentes.length)} AGENTES</span><span className="ti-nota">As conversas ficam salvas neste teste.</span></div>
            <span style={{ fontSize: 14, color: 'var(--mute)' }}>Escolha um agente e pergunte o que quiser. A conversa abre ao lado e fica guardada.</span>
            <div className="ti-ags">
              {sugeridos(cena.agentes).map((a) => (
                <button key={a.id} type="button" className="ti-ag" onClick={() => setGaveta({ aberto: a.id })}>
                  <span className="ti-av" style={{ ['--c' as string]: corDe(a) }}>{a.nome.charAt(0)}</span>
                  <span><b>{a.nome}, {a.idade}</b>{Object.values(a.tracos).slice(0, 2).join(' · ')}</span>
                  <span className={`ti-tag${a.mudou ? ' ok' : ''}`} style={a.mudou ? undefined : { color: corDe(a) }}>{a.mudou ? 'MUDOU DE IDEIA' : a.r === 'usaria' ? 'FÃ' : a.r === 'nao' ? 'CONTRA' : 'EM DÚVIDA'}</span>
                </button>
              ))}
              <button type="button" className="ti-ag busca" onClick={() => setGaveta({ aberto: 'lista' })}><span className="ti-av" style={{ ['--c' as string]: 'var(--mute2)' }} aria-hidden="true">⌕</span><span><b>Procurar outro agente</b>por nome, profissão, cidade ou opinião</span></button>
            </div>
          </div>
        )}
        {revisarPrototipo && <Ideias pasta={pasta} n={resumo.n} rel={rel} revisarPrototipo={revisarPrototipo} onVerPrototipo={onVerPrototipo} onConstruir={onConstruir} ondeAprovar={ondeAprovar} />}
        <div className="ti-span3" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span className="ti-nota">{AVISO_IA}</span>
          <div style={{ display: 'flex', gap: 8 }}><button type="button" className="ti-bt mini" onClick={onVoltar}>← Testes</button><button type="button" className="ti-bt mini" onClick={onDeNovo}>Rodar de novo com os mesmos agentes</button></div>
        </div>
      </div>
      {avisoPlano && <AvisoPlano recurso="entrevistas" plano={plano} onFechar={() => setAvisoPlano(false)} />}
      {gaveta && <GavetaEntrevistas pasta={pasta} n={resumo.n} ponte={ponte} agentes={cena.agentes} aberto={gaveta.aberto} busca={gaveta.busca} onFechar={() => setGaveta(null)} />}
    </>
  )
}

function Temas({ titulo, lista, cor }: { titulo: string; lista: TemaRelatorio[]; cor: string }) {
  return (
    <div className="ti-card">
      <span className="ti-r">{titulo}</span>
      <div className="ti-lista-it">
        {lista.length === 0 && <span className="ti-nota">Nada que muitos agentes tenham dito.</span>}
        {lista.slice(0, 5).map((t) => (
          <div key={t.tema} className="ti-it" style={{ ['--c' as string]: cor }}>
            <b>{t.tema}</b><span className="n">{mil(t.n)}</span>
            {t.exemplo && <q>“{t.exemplo.fala}” · {t.exemplo.quem}</q>}
          </div>
        ))}
      </div>
    </div>
  )
}

function Duelo({ x, on, onClick }: { x: ContagemTeste & { valor: string }; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`ti-cl${x.total < 20 ? ' poucos' : ''}${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}>
      <span>{x.valor}<small>{mil(x.total)} agentes</small></span>
      <div className="ti-duelo">
        <b className="fa">{x.pctUsaria}%<small>a favor</small></b>
        <div className="ti-db" aria-label={`${x.valor}: ${x.pctUsaria}% a favor, ${x.pctNao}% contra`}><i className="a" style={{ width: `${x.pctUsaria}%` }} /><i className="d" style={{ width: `${x.pctDuvida}%` }} /><i className="c" style={{ width: `${x.pctNao}%` }} /></div>
        <b className="co">{x.pctNao}%<small>contra</small></b>
      </div>
    </button>
  )
}

/** 4 agentes para começar: o contra mais falante, um fã, quem mudou de ideia e outro contra (sem repetir). */
function sugeridos(agentes: AgenteNaCena[]): AgenteNaCena[] {
  const com = agentes.filter((a) => a.fala)
  const escolhas = [com.find((a) => a.r === 'nao'), com.find((a) => a.r === 'usaria'), com.find((a) => a.mudou), com.filter((a) => a.r === 'nao')[1], com.find((a) => a.r === 'duvida')]
  return [...new Map(escolhas.filter((a): a is AgenteNaCena => !!a).map((a) => [a.id, a])).values()].slice(0, 4)
}

function Ideias({ pasta, n, rel, revisarPrototipo, onVerPrototipo, onConstruir, ondeAprovar }: { pasta: string; n: number; rel: RelatorioTeste; revisarPrototipo: (pedido: string) => Promise<number>; onVerPrototipo?: () => void; onConstruir?: () => void; ondeAprovar: string }) {
  const [marcadas, setMarcadas] = useState<Set<number>>(() => new Set(rel.ideias.slice(0, 2).map((_, i) => i)))
  const [outra, setOutra] = useState('')
  const [escrevendo, setEscrevendo] = useState(false)
  const chave = `${pasta}#${n}`
  const rev = useSyncExternalStore(ouvirRevisoes, () => revisaoDe(chave))
  const total = marcadas.size + (outra.trim() ? 1 : 0)
  const enviar = () => {
    const escolhidas = rel.ideias.filter((_, i) => marcadas.has(i))
    revisar(chave, [...escolhidas.map((i) => i.titulo), ...(outra.trim() ? [outra.trim()] : [])], () => revisarPrototipo(pedidoDeRevisao(n, escolhidas, outra)))
  }
  return (
    <div className="ti-card ti-span3">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}><span className="ti-r">IDEIAS PARA O PROTÓTIPO · TIRADAS DAS CRÍTICAS DOS AGENTES</span>{!rev && <span className="ti-nota">Marque as que você quer. A decisão é sua.</span>}</div>
      {rev ? (
        <div className="ti-feito" role="status">
          <span className="ti-qi" style={rev.estado === 'erro' ? undefined : { background: 'var(--lime)', color: '#141619' }} aria-hidden="true">{rev.estado === 'erro' ? '!' : '✓'}</span>
          <div style={{ flex: 1 }}>
            {rev.estado === 'revisando' && <><b>O Atlas está revisando o protótipo.</b><span>Vai virar uma versão nova, com {rev.ideias.map((t) => `“${t}”`).join(', ')}. A versão de agora continua guardada. Pode sair desta tela: quando ficar pronta, você aprova {ondeAprovar}.</span></>}
            {rev.estado === 'pronta' && <><b>{rev.versao ? `A versão ${rev.versao} do protótipo está pronta.` : 'A versão nova do protótipo está pronta.'}</b><span>Revise e aprove {ondeAprovar}. Depois, rode o teste de novo com os mesmos agentes para comparar.</span></>}
            {rev.estado === 'erro' && <><b>Não deu para revisar o protótipo agora.</b><span>{textoDaTrava(rev.erro, 'A revisão do protótipo')}</span></>}
            <div className="ti-passinhos"><span className="ok">✓ Ideias enviadas</span><span className={rev.estado === 'revisando' ? 'ag' : rev.estado === 'pronta' ? 'ok' : ''}>{rev.estado === 'pronta' ? '✓ Protótipo revisado' : 'Revisando as telas…'}</span><span>Você aprova a versão {rev.estado === 'pronta' && rev.versao ? rev.versao : 'nova'}</span><span>Testar de novo com os mesmos agentes</span></div>
            {rev.estado === 'pronta' && onVerPrototipo && <div className="ti-acoes" style={{ justifyContent: 'flex-start', marginTop: 10 }}><button type="button" className="ti-bt lime" onClick={() => { esquecerRevisao(chave); onVerPrototipo() }}>Ver a versão {rev.versao} no Protótipo →</button></div>}
            {rev.estado === 'erro' && <div className="ti-acoes" style={{ justifyContent: 'flex-start', marginTop: 10 }}><button type="button" className="ti-bt" onClick={() => esquecerRevisao(chave)}>Voltar às ideias</button></div>}
          </div>
        </div>
      ) : (
        <>
          {rel.ideias.length === 0 && <span style={{ fontSize: 14, color: 'var(--mute)' }}>Os agentes não deixaram nenhuma ideia clara desta vez. Você pode escrever a sua mudança abaixo.</span>}
          {rel.ideias.map((i, k) => (
            <label key={k} className={`ti-sug${marcadas.has(k) ? ' sel' : ''}`}>
              <input type="checkbox" checked={marcadas.has(k)} onChange={(e) => setMarcadas((m) => { const x = new Set(m); if (e.target.checked) x.add(k); else x.delete(k); return x })} />
              <span><b>{i.titulo}</b>{i.como}{i.n ? ` (${mil(i.n)} agentes falaram disso.)` : ''}</span>
              {i.telas ? <span className="ti-tag">{i.telas.toUpperCase()}</span> : <span />}
            </label>
          ))}
          {escrevendo
            ? <CampoFalado rotulo="Outra mudança sua" valor={outra} onChange={setOutra} placeholder="Escreva ou fale o que mais quer mudar, junto com essas" />
            : <div className="ti-sug outra"><span className="ti-qi" aria-hidden="true">+</span><span><b>Outra mudança sua</b>Escreva ou fale o que mais quer mudar, junto com essas.</span><button type="button" className="ti-bt mini" onClick={() => setEscrevendo(true)}>Escrever</button></div>}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span className="ti-nota">{total === 0 ? 'Marque pelo menos uma ideia (ou escreva a sua).' : `${total} ${total === 1 ? 'mudança marcada' : 'mudanças marcadas'}. O Atlas revisa o protótipo e mostra a versão nova para você aprovar antes de qualquer construção.`}</span>
            <div className="ti-acoes">
              {onConstruir && <button type="button" className="ti-bt" onClick={onConstruir}>Construir assim mesmo</button>}
              <button type="button" className="ti-bt lime" disabled={total === 0} onClick={enviar}>Revisar o protótipo com as ideias marcadas →</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
