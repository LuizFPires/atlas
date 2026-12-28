// "Com você" e "Com o Atlas" (protótipo aprovado pelo Luiz em 26/12/2026 09h16). Dois lados, nada solto:
//  - Com você: publicar (um cartão só, com as mudanças DENTRO), aprovar desenho, e a obra parada que depende dele.
//  - Com o Atlas: o que está sendo feito, o %, a etapa, o último sinal e, se parou, por que parou e o que acontece agora.
import { type ReactNode, useState } from 'react'
import { Icone } from '../ui'
import { jaMarcada, juntarRepetidas, resultadoDoTeste, ROTULO_SITUACAO } from './mudancas-prontas'
import type { ParadaExplicada } from './parada-obra'
import { textoDaObra } from './ponte-cota'
import { type PedidoAnterior, TEXTO_ANDAMENTO } from './ponte-posobra'
import './quadro-mudancas.css'

/** "há 20 segundos", "há 5 min", "há 2 h". */
export function haQuanto(iso: string | null | undefined, agora: number): string {
  const s = iso ? Math.round((agora - Date.parse(iso)) / 1000) : NaN
  if (!Number.isFinite(s) || s < 0) return ''
  return s < 60 ? 'há menos de 1 min' : s < 3600 ? `há ${Math.round(s / 60)} min` : `há ${Math.round(s / 3600)} h`
}

interface PropsProntas {
  prontas: PedidoAnterior[]
  /** Teste, publicação ou abertura em andamento. */
  ocupado: 'teste' | 'noar' | 'testar' | null
  onTestar?: () => void
  onOlhar?: () => void
  /** Os ids marcados e se são todos os que estão prontos. */
  onPublicar?: (ids: string[], todas: boolean) => void
  /** O que houve com o teste ou a publicação que acabou de ser pedida: aparece aqui, ao lado do botão. */
  aviso?: string
  /** Os botões da mudança ("Não ficou assim", "Tirar esta mudança") e as perguntas deles. */
  acoes: (h: PedidoAnterior) => ReactNode
  /** Publicação em andamento: 'corrigindo' = parada, esperando o Atlas corrigir o que a vistoria achou (Luiz, 28/12/2026). */
  publicacao?: 'rodando' | 'corrigindo' | null
}
/** Um cartão só: as mudanças prontas estão DENTRO dele, e o próximo passo é um botão. */
export function CartaoPublicar({ prontas, ocupado, onTestar, onOlhar, onPublicar, aviso, acoes, publicacao = null }: PropsProntas) {
  const [aberta, setAberta] = useState<string | null>(null)
  // Luiz (26/12/2026 11h24): "Seria importante poder publicar uma a uma." As que passaram no teste já vêm marcadas.
  const [escolha, setEscolha] = useState<Record<string, boolean>>({})
  const grupos = juntarRepetidas(prontas)
  const n = grupos.length
  if (!n) return null
  const marcada = (g: (typeof grupos)[number]) => n === 1 || (escolha[g.id] ?? jaMarcada(g.situacao))
  const marcadas = grupos.filter(marcada)
  const semTeste = marcadas.filter((g) => !jaMarcada(g.situacao)).length
  const testando = grupos.filter((g) => g.situacao === 'testando').length
  const falta = grupos.filter((g) => g.situacao === 'falta').length
  const comErro = grupos.filter((g) => g.situacao === 'erro').length
  const naoDeu = grupos.filter((g) => g.situacao === 'nao-deu').length
  const pendente = falta + naoDeu + comErro
  const rotulo = n === 1 ? (semTeste ? 'Publicar sem testar' : 'Publicar') : marcadas.length === 0 ? 'Marque o que publicar' : marcadas.length === n ? `Publicar as ${n}` : marcadas.length === 1 ? 'Publicar só a marcada' : `Publicar as ${marcadas.length} marcadas`
  // Um destaque só: publicar o que passou no teste; sem nada testado, testar.
  const publicarPrimeiro = marcadas.length > 0 && semTeste === 0
  const publicar = onPublicar && <button type="button" className={publicarPrimeiro ? 'at-qm__ok' : 'at-qm__sec'} disabled={ocupado !== null || marcadas.length === 0} onClick={() => onPublicar(marcadas.flatMap((g) => g.itens.map((x) => x.id)), marcadas.length === n)}>{ocupado === 'noar' ? 'Começando…' : rotulo}</button>
  const testar = (texto: string) => onTestar && <button type="button" className={publicarPrimeiro ? 'at-qm__sec' : 'at-qm__ok'} disabled={ocupado !== null} onClick={onTestar}>{texto}</button>
  const olhar = onOlhar && <button type="button" className="at-qm__sec" disabled={ocupado !== null} onClick={onOlhar}>{ocupado === 'teste' ? 'Montando…' : 'Olhar antes'}</button>
  return (
    <article className="at-qm__cartao at-qm__cartao--vez" aria-label={n === 1 ? 'Publicar 1 mudança' : `Publicar ${n} mudanças`}>
      <div>
        <h3>{n === 1 ? 'Publicar 1 mudança' : `Publicar ${n} mudanças`}</h3>
        <p>{n === 1 ? 'O sistema no ar só muda quando você publicar.' : 'Deixe marcadas as que vão para o ar agora. As outras continuam prontas, esperando você.'}</p>
      </div>
      <ul className="at-qm__lista" aria-label="Mudanças prontas">
        {grupos.map((g) => {
          const h = g.principal
          const boa = g.situacao === 'testada' || g.situacao === 'abriu'
          const nome = textoDaObra(h.titulo || h.nome, 80)
          const resultado = resultadoDoTeste(g.itens.find((x) => x.prova !== 'vista') ?? h)
          return (
            <li key={g.id} className={`at-qm__item at-qm__item--${g.situacao}`}>
              <div className="at-qm__linha">
                {n > 1 && <input type="checkbox" className="at-qm__marca" checked={marcada(g)} disabled={ocupado !== null || testando > 0 || publicacao !== null} aria-label={`Publicar: ${nome}`} onChange={(e) => { const v = e.target.checked; setEscolha((x) => ({ ...x, [g.id]: v })) }} />}
                {boa ? <Icone nome="check" tamanho={20} /> : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5" strokeWidth="2" /><path d="M12 7v6M12 16.8h.01" /></svg>}
                <span className="at-qm__nome">{nome}</span>
                <span className="at-qm__sit">{ROTULO_SITUACAO[g.situacao]}</span>
                <button type="button" className="at-qm__ver" aria-expanded={aberta === g.id} aria-label={`${aberta === g.id ? 'Fechar' : 'Ver'}: ${nome}`} onClick={() => setAberta((x) => (x === g.id ? null : g.id))}>{aberta === g.id ? 'Fechar' : 'Ver'}</button>
              </div>
              {resultado && <p className="at-qm__resultado">{textoDaObra(resultado, 700)}</p>}
              {aberta === g.id && (
                <div className="at-qm__det">
                  {g.itens.length > 1 && <p>Você pediu isto {g.itens.length === 2 ? 'duas vezes' : `${g.itens.length} vezes`}. O Atlas juntou os pedidos aqui.</p>}
                  {h.texto && <p>Você pediu: “{textoDaObra(h.texto, 600)}”</p>}
                  {h.combinado && h.combinado.length > 1 && <ul>{h.combinado.slice(1).map((c, i) => <li key={i}>{textoDaObra(c, 300)}</li>)}</ul>}
                  {g.itens.map((x) => <div key={x.id}>{g.itens.length > 1 && <small>Pedido de {x.data}</small>}{acoes(x)}</div>)}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {publicacao === 'corrigindo' ? (
        <div className="at-qm__passo" role="status" aria-label="Esperando uma correção"><p><b>Esperando uma correção.</b> O Atlas achou um ponto para corrigir antes de publicar e já está cuidando dele. Quando terminar, ele publica sozinho. Você não precisa tocar de novo.</p></div>
      ) : publicacao === 'rodando' ? (
        <div className="at-qm__passo" role="status" aria-label="Publicando agora"><p><b>Publicando agora.</b> Costuma levar uns 5 minutos. Você não precisa tocar de novo.</p></div>
      ) : testando > 0 || ocupado === 'testar' ? (
        <div className="at-qm__passo" role="status"><p><b>O Atlas está testando{testando > 1 ? ` ${testando} mudanças, uma por vez` : ''}.</b> Leva alguns minutos cada. Pode sair desta tela: o resultado aparece aqui, embaixo do nome da mudança.</p></div>
      ) : (
        <div className="at-qm__passo">
          <p>{falta > 0 ? <><b>Falta o Atlas testar {falta} {falta === 1 ? 'mudança' : 'mudanças'}.</b> {publicarPrimeiro ? 'Publique as que já passaram ou teste as que faltam.' : 'Toque no botão e espere: ele abre o sistema, testa e diz se pode publicar.'}</>
            : pendente > 0 ? <><b>{pendente === 1 ? '1 mudança precisa de atenção.' : `${pendente} mudanças precisam de atenção.`}</b> Está escrito acima o que fazer em cada uma.</>
              : <><b>{n === 1 ? 'Ela foi testada.' : `As ${n} foram testadas.`}</b> Pode publicar.{onOlhar ? ' Se quiser olhar antes, abra a versão de teste.' : ''}</>}</p>
          {semTeste > 0 && n > 1 && <p>{semTeste === 1 ? '1 das marcadas não passou no teste.' : `${semTeste} das marcadas não passaram no teste.`}</p>}
          <div>{publicarPrimeiro && publicar}{pendente > 0 && testar(falta === 0 ? 'Testar de novo' : falta === 1 ? 'Testar agora' : `Testar as ${falta} agora`)}{olhar}{!publicarPrimeiro && publicar}</div>
        </div>
      )}
      {aviso && <p className="at-qm__aviso" role="alert">{aviso}</p>}
      {ocupado === 'noar' && marcadas.length < n && <p role="status">Separando as mudanças marcadas e conferindo se o sistema funciona só com elas. Leva até uns 2 minutos.</p>}
      {ocupado === 'teste' && <p role="status">Montando a versão de teste com o banco do sistema. Leva até uns 2 minutos e abre sozinha no navegador.</p>}
    </article>
  )
}

/** O pedido que o Atlas está fazendo: %, etapa, último sinal, quanto falta. Parado: por que parou e o que acontece agora. */
export function CartaoFazendo({ h, publicaDepois = false, parada: paradaDaObra, sinal, agora, onVerObra, children }: { h: PedidoAnterior; publicaDepois?: boolean; parada: ParadaExplicada | null; sinal?: string | null; agora: number; onVerObra?: () => void; children?: ReactNode }) {
  // Publicando: a obra está parada de propósito e volta sozinha; não é uma parada para explicar.
  const publicando = h.andamento === 'publicando'
  const parada = publicando ? null : paradaDaObra
  const pct = Math.max(0, Math.min(100, Math.round(h.pct ?? 0)))
  const nome = textoDaObra(h.titulo || h.nome, 80)
  const passos = ['Entendeu o pedido', ...(h.desenhou ? ['Desenhou e você aprovou'] : []), 'Construindo', 'Testando', 'Pronto para publicar']
  const vez = passos.indexOf(h.etapa === 'testando' ? 'Testando' : 'Construindo')
  const ha = haQuanto(sinal, agora)
  const min = h.terminaEm ? Math.round((Date.parse(h.terminaEm) - agora) / 60_000) : NaN
  return (
    <article className={`at-qm__cartao${parada ? ' at-qm__cartao--parado' : ''}`} aria-label={nome}>
      <div className="at-qm__fazendo-topo"><h3>{nome}</h3><span className="at-qm__pct">{pct}%</span></div>
      {h.origem === 'vistoria' && <p><b>Achado pelo Atlas</b><br /><span>{publicaDepois ? 'O Atlas achou isto antes de publicar. Quando a correção terminar, ele publica sozinho.' : 'O Atlas achou isto antes de publicar.'}</span></p>}
      <div className="at-qm__barra" role="progressbar" aria-label={`Quanto já andou: ${nome}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></div>
      {parada ? <>
        <div className="at-qm__porque"><p><b>Por que parou:</b> {parada.porque}</p><p><b>O que acontece agora:</b> {parada.agora}</p></div>
        {parada.voce && onVerObra && <button type="button" className="at-qm__ok" onClick={onVerObra}>{parada.botao ?? 'Ver o que fazer'}</button>}
      </> : (
        <ol className="at-qm__passos">
          {passos.map((p, i) => <li key={p} className={i < vez ? 'feito' : i === vez ? 'agora' : ''} aria-current={i === vez ? 'step' : undefined}>{i < vez ? <Icone nome="check" tamanho={18} /> : <i aria-hidden="true" />}{p}{i === vez && !publicando ? ' agora' : ''}</li>)}
        </ol>
      )}
      {!parada && h.andamento && <p>{TEXTO_ANDAMENTO[h.andamento]}</p>}
      <div className="at-qm__pe">{!parada && !publicando && ha && <span>Último sinal {ha}</span>}{!parada && Number.isFinite(min) && min > 0 && <span>Falta cerca de {min} min</span>}{children}</div>
    </article>
  )
}
