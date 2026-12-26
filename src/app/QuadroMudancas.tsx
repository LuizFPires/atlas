// "Com você" e "Com o Atlas" (protótipo aprovado pelo Luiz em 26/12/2026 09h16). Dois lados, nada solto:
//  - Com você: publicar (um cartão só, com as mudanças DENTRO), aprovar desenho, e a obra parada que depende dele.
//  - Com o Atlas: o que está sendo feito, o %, a etapa, o último sinal e, se parou, por que parou e o que acontece agora.
import { type ReactNode, useState } from 'react'
import { Icone } from '../ui'
import { juntarRepetidas, motivoDoTeste, ROTULO_SITUACAO } from './mudancas-prontas'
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
  onPublicar?: () => void
  /** Os botões da mudança ("Não ficou assim", "Tirar esta mudança") e as perguntas deles. */
  acoes: (h: PedidoAnterior) => ReactNode
}
/** Um cartão só: as mudanças prontas estão DENTRO dele, e o próximo passo é um botão. */
export function CartaoPublicar({ prontas, ocupado, onTestar, onOlhar, onPublicar, acoes }: PropsProntas) {
  const [aberta, setAberta] = useState<string | null>(null)
  const grupos = juntarRepetidas(prontas)
  const n = grupos.length
  if (!n) return null
  const testando = grupos.filter((g) => g.situacao === 'testando').length
  const falta = grupos.filter((g) => g.situacao === 'falta').length
  const comErro = grupos.filter((g) => g.situacao === 'erro').length
  const naoDeu = grupos.filter((g) => g.situacao === 'nao-deu').length
  const pendente = falta + naoDeu + comErro
  const publicar = (principal: boolean, rotulo: string) => onPublicar && <button type="button" className={principal ? 'at-qm__ok' : 'at-qm__sec'} disabled={ocupado !== null} onClick={onPublicar}>{ocupado === 'noar' ? 'Começando…' : rotulo}</button>
  const olhar = onOlhar && <button type="button" className="at-qm__sec" disabled={ocupado !== null} onClick={onOlhar}>{ocupado === 'teste' ? 'Montando…' : 'Olhar antes'}</button>
  return (
    <article className="at-qm__cartao at-qm__cartao--vez" aria-label={n === 1 ? 'Publicar 1 mudança' : `Publicar ${n} mudanças`}>
      <div>
        <h3>{n === 1 ? 'Publicar 1 mudança' : `Publicar ${n} mudanças`}</h3>
        <p>{n === 1 ? 'O sistema no ar só muda quando você publicar.' : `Elas vão juntas para o ar. As ${n} estão nesta lista:`}</p>
      </div>
      <ul className="at-qm__lista" aria-label="Mudanças prontas">
        {grupos.map((g) => {
          const h = g.principal
          const boa = g.situacao === 'testada' || g.situacao === 'abriu'
          const nome = textoDaObra(h.titulo || h.nome, 80)
          return (
            <li key={g.id} className={`at-qm__item at-qm__item--${g.situacao}`}>
              <div className="at-qm__linha">
                {boa ? <Icone nome="check" tamanho={20} /> : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5" strokeWidth="2" /><path d="M12 7v6M12 16.8h.01" /></svg>}
                <span className="at-qm__nome">{nome}</span>
                <span className="at-qm__sit">{ROTULO_SITUACAO[g.situacao]}</span>
                <button type="button" className="at-qm__ver" aria-expanded={aberta === g.id} aria-label={`${aberta === g.id ? 'Fechar' : 'Ver'}: ${nome}`} onClick={() => setAberta((x) => (x === g.id ? null : g.id))}>{aberta === g.id ? 'Fechar' : 'Ver'}</button>
              </div>
              {g.situacao === 'nao-deu' && <p>{motivoDoTeste(g.itens.find((x) => x.prova !== 'vista') ?? h)}</p>}
              {g.situacao === 'erro' && <p>O Atlas abriu o sistema e a tela mostrou erro. Toque em “Ver” e depois em “Não ficou assim”: o Atlas conserta.</p>}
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
      {testando > 0 || ocupado === 'testar' ? (
        <div className="at-qm__passo" role="status"><p><b>O Atlas está testando{testando > 1 ? ` ${testando} mudanças, uma por vez` : ''}.</b> Leva alguns minutos cada. Pode sair desta tela: ele avisa aqui o resultado.</p></div>
      ) : falta > 0 && onTestar ? (
        <div className="at-qm__passo">
          <p><b>Falta o Atlas testar {falta} {falta === 1 ? 'mudança' : 'mudanças'}.</b> Toque no botão e espere: ele abre o sistema, testa e diz se pode publicar.</p>
          <div><button type="button" className="at-qm__ok" disabled={ocupado !== null} onClick={onTestar}>{falta === 1 ? 'Testar agora' : `Testar as ${falta} agora`}</button>{olhar}{publicar(false, 'Publicar sem testar')}</div>
        </div>
      ) : pendente > 0 ? (
        <div className="at-qm__passo">
          <p><b>{pendente === 1 ? '1 mudança precisa de atenção.' : `${pendente} mudanças precisam de atenção.`}</b> Está escrito acima o que fazer em cada uma.</p>
          <div>{onTestar && <button type="button" className="at-qm__ok" disabled={ocupado !== null} onClick={onTestar}>Testar de novo</button>}{olhar}{publicar(false, 'Publicar assim mesmo')}</div>
        </div>
      ) : (
        <div className="at-qm__passo">
          <p><b>{n === 1 ? 'Ela foi testada.' : `As ${n} foram testadas.`}</b> Pode publicar.{onOlhar ? ' Se quiser olhar antes, abra a versão de teste.' : ''}</p>
          <div>{publicar(true, n === 1 ? 'Publicar' : `Publicar as ${n}`)}{olhar}</div>
        </div>
      )}
      {ocupado === 'teste' && <p role="status">Montando a versão de teste com o banco do sistema. Leva até uns 2 minutos e abre sozinha no navegador.</p>}
    </article>
  )
}

/** O pedido que o Atlas está fazendo: %, etapa, último sinal, quanto falta. Parado: por que parou e o que acontece agora. */
export function CartaoFazendo({ h, parada, sinal, agora, onVerObra, children }: { h: PedidoAnterior; parada: ParadaExplicada | null; sinal?: string | null; agora: number; onVerObra?: () => void; children?: ReactNode }) {
  const pct = Math.max(0, Math.min(100, Math.round(h.pct ?? 0)))
  const nome = textoDaObra(h.titulo || h.nome, 80)
  const passos = ['Entendeu o pedido', ...(h.desenhou ? ['Desenhou e você aprovou'] : []), 'Construindo', 'Testando', 'Pronto para publicar']
  const vez = passos.indexOf(h.etapa === 'testando' ? 'Testando' : 'Construindo')
  const ha = haQuanto(sinal, agora)
  const min = h.terminaEm ? Math.round((Date.parse(h.terminaEm) - agora) / 60_000) : NaN
  return (
    <article className={`at-qm__cartao${parada ? ' at-qm__cartao--parado' : ''}`} aria-label={nome}>
      <div className="at-qm__fazendo-topo"><h3>{nome}</h3><span className="at-qm__pct">{pct}%</span></div>
      <div className="at-qm__barra" role="progressbar" aria-label={`Quanto já andou: ${nome}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></div>
      {parada ? <>
        <div className="at-qm__porque"><p><b>Por que parou:</b> {parada.porque}</p><p><b>O que acontece agora:</b> {parada.agora}</p></div>
        {parada.voce && onVerObra && <button type="button" className="at-qm__ok" onClick={onVerObra}>{parada.botao ?? 'Ver o que fazer'}</button>}
      </> : (
        <ol className="at-qm__passos">
          {passos.map((p, i) => <li key={p} className={i < vez ? 'feito' : i === vez ? 'agora' : ''} aria-current={i === vez ? 'step' : undefined}>{i < vez ? <Icone nome="check" tamanho={18} /> : <i aria-hidden="true" />}{p}{i === vez ? ' agora' : ''}</li>)}
        </ol>
      )}
      {!parada && h.andamento && <p>{TEXTO_ANDAMENTO[h.andamento]}</p>}
      <div className="at-qm__pe">{!parada && ha && <span>Último sinal {ha}</span>}{!parada && Number.isFinite(min) && min > 0 && <span>Falta cerca de {min} min</span>}{children}</div>
    </article>
  )
}
