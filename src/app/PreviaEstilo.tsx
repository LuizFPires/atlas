import type { CSSProperties } from 'react'
import { TELA_EXEMPLO, type EstiloProposto } from './ponte-estilo'

/** Claro ou escuro? (para a cor do texto em cima do fundo do estilo). */
function escuro(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140
}

/**
 * A tela inicial do próprio sistema pintada com o estilo (Luiz, 29/11/2026: "gerar a tela inicial do protótipo, para o usuário entender
 * de fato as cores"). Os textos vêm do Claude (lidos do relato), já limpos no adaptador; aqui viram só texto, nunca HTML.
 */
export function PreviaEstilo({ estilo: e }: { estilo: EstiloProposto }) {
  const t = e.tela ?? TELA_EXEMPLO
  const texto = escuro(e.fundo) ? '#F2F2F0' : '#1B1C1E'
  const suave = escuro(e.fundo) ? 'rgba(242,242,240,.62)' : 'rgba(27,28,30,.58)'
  const sup = escuro(e.fundo) ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.035)'
  const raio = e.raio
  const base: CSSProperties = { background: e.fundo, color: texto, fontFamily: e.fonte }
  return (
    <div className="at-pe" style={base} aria-label="Tela inicial do sistema neste estilo" role="img">
      <div className="at-pe__topo" style={{ background: e.topo, color: e.topoTxt }}>
        <span className="at-pe__hora">9:41</span>
        {t.saudacao && <span className="at-pe__oi">{t.saudacao}</span>}
        <b className="at-pe__tit">{t.titulo}</b>
      </div>
      <div className="at-pe__corpo">
        {(t.cartao.rotulo || t.cartao.valor) && (
          <div className="at-pe__cartao" style={{ background: e.destaque, color: e.destTxt, borderRadius: raio }}>
            <span>{t.cartao.rotulo}</span>
            <b>{t.cartao.valor}</b>
            {t.cartao.detalhe && <small>{t.cartao.detalhe}</small>}
          </div>
        )}
        <ul className="at-pe__lista">
          {t.itens.slice(0, 2).map((i) => (
            <li key={i.nome} style={{ background: sup, border: `1px solid ${e.linha}`, borderRadius: raio }}>
              <span><b>{i.nome}</b>{i.detalhe && <small style={{ color: suave }}>{i.detalhe}</small>}</span>
              {i.valor && <em style={{ color: e.destaque === e.fundo ? texto : e.destaque }}>{i.valor}</em>}
            </li>
          ))}
        </ul>
        <span className="at-pe__botao" style={{ background: e.destaque, color: e.destTxt, borderRadius: raio }}>{t.botao}</span>
      </div>
      <div className="at-pe__abas" style={{ borderTop: `1px solid ${e.linha}` }}>
        {t.abas.map((a, i) => <span key={a} style={{ color: i === 0 ? e.destaque : suave, fontWeight: i === 0 ? 700 : 500 }}><i style={{ background: i === 0 ? e.destaque : e.linha }} />{a}</span>)}
      </div>
    </div>
  )
}
