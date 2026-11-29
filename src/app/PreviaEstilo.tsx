import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { TELA_EXEMPLO, type EstiloProposto } from './ponte-estilo'

/** Claro ou escuro? (para a cor do texto em cima do fundo do estilo). */
function escuro(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140
}

/** Tamanho de verdade do celular desenhado (pontos de um iPhone comum). A prévia é desenhada nesse tamanho e só depois reduzida. */
export const CELULAR = { largura: 375, altura: 720 }

const ICONES = [
  'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  'M5 6h14v14H5zM5 10h14M9 3v5M15 3v5',
  'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14c2 .8 3 2.8 3 6',
  'M3 7h18v12H3zM3 11h18M7 15h3',
]

/**
 * A tela inicial do próprio sistema pintada com o estilo (Luiz, 29/11/2026: "a prévia tem que ser como vai ficar de fato").
 * É desenhada no tamanho real de um celular (375 pontos de largura), com os mesmos tamanhos de letra, espaços e cantos que o
 * protótipo usa, e só então reduzida para caber no cartão. Antes era desenhada já pequena e o texto se espremia.
 * Os textos vêm do Claude (lidos do relato), já limpos no adaptador; aqui viram só texto, nunca HTML.
 */
export function PreviaEstilo({ estilo: e, tela = 'inicio' }: { estilo: EstiloProposto; tela?: 'inicio' | 'marcar' | 'caixa' }) {
  const caixa = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(0.6)
  useLayoutEffect(() => {
    const el = caixa.current
    if (!el) return
    const medir = () => {
      const w = el.clientWidth, h = el.clientHeight
      if (w > 0 && h > 0) setK(Math.min(1, w / (CELULAR.largura + 40), (h - 32) / CELULAR.altura))
    }
    medir()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const t = e.tela ?? TELA_EXEMPLO
  const dark = escuro(e.fundo)
  const texto = dark ? '#F2F2F0' : '#1B1C1E'
  const suave = dark ? 'rgba(242,242,240,.62)' : 'rgba(27,28,30,.58)'
  const sup = dark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.035)'
  const raio = e.raio
  const corValor = e.destaque === e.fundo ? texto : e.destaque
  const celular: CSSProperties = { width: CELULAR.largura, height: CELULAR.altura, background: e.fundo, color: texto, fontFamily: e.fonte, transform: `translateX(-50%) scale(${k})` }
  const aba = tela === 'inicio' ? 0 : tela === 'marcar' ? 1 : 3
  const inicial = (s: string) => s.trim().slice(0, 1).toUpperCase()
  return (
    <div className="at-pe-caixa" ref={caixa}>
      <div className="at-pe" style={celular} aria-label={tela === 'inicio' ? 'Tela inicial do sistema neste estilo' : tela === 'marcar' ? 'Tela de marcar horário neste estilo' : 'Tela do caixa neste estilo'} role="img">
        {tela === 'caixa' ? <>
        <div className="at-pe__topo at-pe__topo--fino" style={{ background: e.topo, color: e.topoTxt }}>
          <div className="at-pe__status"><span>9:41</span><span className="at-pe__sinais" aria-hidden="true"><i /><i /><i /><b /></span></div>
          <div className="at-pe__cab"><b className="at-pe__tit">{t.abas[3] ?? 'Caixa'}</b></div>
        </div>
        <div className="at-pe__corpo">
          <div className="at-pe__seg" style={{ background: sup, borderRadius: raio, border: `1px solid ${e.linha}` }}>
            {['Hoje', 'Semana', 'Mês'].map((x, n) => <span key={x} style={{ borderRadius: raio, background: n === 1 ? e.destaque : 'transparent', color: n === 1 ? e.destTxt : suave, fontWeight: n === 1 ? 700 : 500 }}>{x}</span>)}
          </div>
          <div className="at-pe__total" style={{ border: `1px solid ${e.linha}`, borderRadius: raio, background: sup }}>
            <span style={{ color: suave }}>Entrou na semana</span>
            <b>R$ 2.380,00</b>
            <small style={{ color: corValor }}>▲ 12% que a semana passada</small>
            <div className="at-pe__barras" aria-hidden="true">
              {[42, 58, 35, 70, 88, 100, 30].map((h, n) => <span key={n}><i style={{ height: `${h}%`, background: n === 5 ? e.destaque : e.linha, borderRadius: Math.min(6, parseInt(raio) || 4) }} /><small style={{ color: suave }}>{'STQQSSD'[n]}</small></span>)}
            </div>
          </div>
          <span className="at-pe__secao">Últimos pagamentos</span>
          <ul className="at-pe__lista">
            {t.itens.slice(0, 2).map((i) => (
              <li key={i.nome} style={{ background: sup, border: `1px solid ${e.linha}`, borderRadius: raio }}>
                <span className="at-pe__item"><b>{i.nome}</b><small style={{ color: suave }}>Pix · hoje</small></span>
                {i.valor && <em style={{ color: corValor }}>{i.valor}</em>}
              </li>
            ))}
          </ul>
        </div>
        </> : tela === 'inicio' ? <>
        <div className="at-pe__topo" style={{ background: e.topo, color: e.topoTxt }}>
          <div className="at-pe__status"><span>9:41</span><span className="at-pe__sinais" aria-hidden="true"><i /><i /><i /><b /></span></div>
          <div className="at-pe__cab">
            <span className="at-pe__cab-txt">
              {t.saudacao && <span className="at-pe__oi">{t.saudacao}</span>}
              <b className="at-pe__tit">{t.titulo}</b>
            </span>
            <span className="at-pe__avatar" style={{ borderColor: e.topoTxt }}>{inicial(t.saudacao.replace(/^(bom dia|boa tarde|boa noite|olá|oi),?\s*/i, '') || t.titulo)}</span>
          </div>
        </div>
        <div className="at-pe__corpo">
          {(t.cartao.rotulo || t.cartao.valor) && (
            <div className="at-pe__cartao" style={{ background: e.destaque, color: e.destTxt, borderRadius: raio }}>
              <span>{t.cartao.rotulo}</span>
              <b>{t.cartao.valor}</b>
              {t.cartao.detalhe && <small>{t.cartao.detalhe}</small>}
            </div>
          )}
          <span className="at-pe__secao">Hoje</span>
          <ul className="at-pe__lista">
            {t.itens.slice(0, 3).map((i) => (
              <li key={i.nome} style={{ background: sup, border: `1px solid ${e.linha}`, borderRadius: raio }}>
                <span className="at-pe__ini" style={{ background: dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.05)', color: corValor }}>{inicial(i.nome)}</span>
                <span className="at-pe__item"><b>{i.nome}</b>{i.detalhe && <small style={{ color: suave }}>{i.detalhe}</small>}</span>
                {i.valor && <em style={{ color: corValor }}>{i.valor}</em>}
              </li>
            ))}
          </ul>
          <span className="at-pe__botao" style={{ background: e.destaque, color: e.destTxt, borderRadius: raio }}>{t.botao}</span>
        </div>
        </> : <>
        <div className="at-pe__topo at-pe__topo--fino" style={{ background: e.topo, color: e.topoTxt }}>
          <div className="at-pe__status"><span>9:41</span><span className="at-pe__sinais" aria-hidden="true"><i /><i /><i /><b /></span></div>
          <div className="at-pe__cab"><span className="at-pe__voltar" aria-hidden="true">‹</span><b className="at-pe__tit at-pe__tit--m">{t.botao}</b><span /></div>
        </div>
        <div className="at-pe__corpo">
          <span className="at-pe__secao">Serviço</span>
          <ul className="at-pe__lista">
            {t.itens.slice(0, 2).map((i, n) => (
              <li key={i.nome} style={{ background: n === 0 ? `color-mix(in srgb, ${e.destaque} 12%, ${e.fundo})` : sup, border: `${n === 0 ? 2 : 1}px solid ${n === 0 ? e.destaque : e.linha}`, borderRadius: raio }}>
                <span className="at-pe__item"><b>{i.nome}</b>{i.detalhe && <small style={{ color: suave }}>{i.detalhe}</small>}</span>
                {i.valor && <em style={{ color: corValor }}>{i.valor}</em>}
              </li>
            ))}
          </ul>
          <span className="at-pe__secao">Dia</span>
          <div className="at-pe__dias">
            {['Seg 2', 'Ter 3', 'Qua 4', 'Qui 5'].map((d, n) => <span key={d} style={{ borderRadius: raio, background: n === 1 ? e.destaque : sup, color: n === 1 ? e.destTxt : texto, border: `1px solid ${n === 1 ? e.destaque : e.linha}` }}><small>{d.split(' ')[0]}</small><b>{d.split(' ')[1]}</b></span>)}
          </div>
          <span className="at-pe__secao">Horário</span>
          <div className="at-pe__horas">
            {['09:00', '10:30', '14:30', '16:00', '17:30', '19:00'].map((h, n) => <span key={h} style={{ borderRadius: raio, border: `1px solid ${n === 2 ? e.destaque : e.linha}`, color: n === 2 ? corValor : n === 4 ? suave : texto, fontWeight: n === 2 ? 700 : 500, textDecoration: n === 4 ? 'line-through' : undefined }}>{h}</span>)}
          </div>
          <span className="at-pe__botao" style={{ background: e.destaque, color: e.destTxt, borderRadius: raio }}>Confirmar</span>
        </div>
        </>}
        <div className="at-pe__abas" style={{ borderTop: `1px solid ${e.linha}`, background: e.fundo }}>
          {t.abas.slice(0, 4).map((a, i) => (
            <span key={a} style={{ color: i === aba ? corValor : suave, fontWeight: i === aba ? 700 : 500 }}>
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONES[i % ICONES.length]} /></svg>
              {a}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
