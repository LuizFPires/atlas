import { useCallback, useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { Botao } from '../ui'
import { textoDaTrava } from './explicar-trava'
import type { EstadoTeste, PonteTeste, TelaDoTeste } from './ponte-teste'
import './teste-gratis.css'

/*
 * Teste grátis novo (Luiz, 19/12/2026; protótipo docs/prototipos/degustacao-local). SÓ para quem chegou pelo teste grátis do
 * site (src/app/teste-gratis.ts decide): no lugar de "Ligar as contas", as 10 telas de celular e as 5 de computador funcionam de
 * verdade no computador da pessoa, e o celular abre pelo QR code no mesmo Wi-Fi. Nada vai para a internet.
 */

interface Props {
  pasta: string
  ponte: PonteTeste
  /** As telas do protótipo (o mapa do teste). */
  telasDoMapa: TelaDoTeste[]
  diasRestantes: number | null
  onVoltar: () => void
  onComprar: () => void
}

type Fase = { tipo: 'lendo' } | { tipo: 'antes' } | { tipo: 'construindo'; feitas: number; total: number } | { tipo: 'aberto'; local: string; rede: string | null; qr: string | null } | { tipo: 'erro'; texto: string }

const rotuloDias = (d: number | null) => (d === null ? 'TESTE GRÁTIS' : d <= 0 ? 'TESTE GRÁTIS · ÚLTIMO DIA' : d === 1 ? 'TESTE GRÁTIS · 1 DIA RESTANTE' : `TESTE GRÁTIS · ${d} DIAS RESTANTES`)
const juntar = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`)

export function TesteGratis({ pasta, ponte, telasDoMapa, diasRestantes, onVoltar, onComprar }: Props) {
  const [fase, setFase] = useState<Fase>({ tipo: 'lendo' })
  const [comOPlano, setComOPlano] = useState<string[]>([])
  const ponteRef = useRef(ponte)
  const vivo = useRef(true)

  const abrir = useCallback(async () => {
    const e = await ponteRef.current.abrir(pasta)
    const qr = e.rede ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await QRCode.toString(e.rede, { type: 'svg', margin: 1, color: { dark: '#141619', light: '#FFFFFF' } }))}` : null
    if (vivo.current) setFase({ tipo: 'aberto', local: e.local, rede: e.rede, qr })
  }, [pasta])

  useEffect(() => {
    vivo.current = true
    const p = ponteRef.current
    void (async () => {
      try { const r = await p.comOPlano(pasta); if (vivo.current) setComOPlano(r.map((t) => t.nome).slice(0, 4)) } catch { /* sem a lista: só a frase */ }
      try {
        const e: EstadoTeste = await p.estado(pasta)
        if (!vivo.current) return
        if (e.fase === 'pronto') await abrir()
        else if (e.fase === 'construindo') setFase({ tipo: 'construindo', feitas: e.feitas, total: e.total })
        else setFase({ tipo: 'antes' })
      } catch { if (vivo.current) setFase({ tipo: 'antes' }) }
    })()
    return () => { vivo.current = false; void p.fechar().catch(() => {}) }
  }, [pasta, abrir])

  // Enquanto constrói: o andamento a cada 2 s.
  const construindo = fase.tipo === 'construindo'
  useEffect(() => {
    if (!construindo) return
    const t = setInterval(() => {
      void ponteRef.current.estado(pasta).then((e) => { if (vivo.current && e.fase === 'construindo') setFase({ tipo: 'construindo', feitas: e.feitas, total: e.total }) }, () => {})
    }, 2000)
    return () => clearInterval(t)
  }, [construindo, pasta])

  const fazer = async () => {
    setFase({ tipo: 'construindo', feitas: 0, total: telasDoMapa.length })
    try { await ponteRef.current.construir(pasta); await abrir() } catch (e) { if (vivo.current) setFase({ tipo: 'erro', texto: textoDaTrava(e, 'Não deu para fazer o seu sistema funcionar.') }) }
  }

  const celular = telasDoMapa.filter((t) => t.aparelho !== 'computador')
  const computador = telasDoMapa.filter((t) => t.aparelho === 'computador')
  const fraseDoPlano = `Com o plano: ${comOPlano.length ? `${juntar([...comOPlano, 'o que mais a sua ideia pedir'])}.` : 'as outras telas que a sua ideia pedir.'}`

  if (fase.tipo === 'aberto') {
    return (
      <section className="at-tgratis at-tgratis--aberto">
        <header className="at-tgratis__topo">
          <span className="at-tgratis__selo">TESTE GRÁTIS</span>
          <span className="at-tgratis__onde">Funcionando no seu computador</span>
          <span className="at-tgratis__espaco" />
          <button type="button" className="at-tgratis__link" onClick={onVoltar}>Voltar ao protótipo</button>
          <button type="button" className="at-tgratis__link at-tgratis__link--lime" onClick={onComprar}>Ficar com o Atlas</button>
        </header>
        <div className="at-tgratis__corpo">
          <iframe className="at-tgratis__app" title="O seu sistema funcionando" src={fase.local} sandbox="allow-scripts allow-forms allow-same-origin" />
          <aside className="at-tgratis__qr">
            <span className="at-tgratis__rot">NO SEU CELULAR</span>
            {fase.qr ? (
              <>
                <img className="at-tgratis__codigo" src={fase.qr} alt="QR code para abrir o sistema no celular" />
                <b>Aponte a câmera do celular</b>
                <p>O celular precisa estar no mesmo Wi-Fi deste computador. Funciona enquanto esta tela estiver aberta.</p>
                <details className="at-tgratis__ajuda"><summary>O celular não abriu?</summary><p>Confira se os dois estão no mesmo Wi-Fi. No Windows, se apareceu um aviso do firewall, toque em Permitir para o Atlas. Wi-Fi de visitante ou de hotel às vezes não deixa um aparelho ver o outro.</p></details>
              </>
            ) : <p>Ligue este computador ao Wi-Fi para abrir no celular. Aqui no computador, o sistema já funciona.</p>}
            <p className="at-tgratis__nota">O que você digitar aqui é só para experimentar: fica neste computador e não vai para o sistema de verdade.</p>
          </aside>
        </div>
      </section>
    )
  }

  return (
    <section className="at-tgratis">
      <div className="at-tgratis__card">
        <button type="button" className="at-tgratis__voltar" onClick={onVoltar}>← Voltar ao protótipo</button>
        <span className="at-tgratis__rot">{rotuloDias(diasRestantes)}</span>
        {fase.tipo === 'construindo' ? (
          <>
            <h1 className="at-tgratis__tit">Fazendo o seu sistema funcionar</h1>
            <p className="at-tgratis__txt">Leva uns 5 minutos. Pode continuar navegando no protótipo: quando voltar aqui, ele estará pronto.</p>
            <div className="at-tgratis__barra" role="progressbar" aria-valuemin={0} aria-valuemax={fase.total || 1} aria-valuenow={fase.feitas}><i style={{ width: `${fase.total ? Math.max(6, Math.round((fase.feitas / fase.total) * 100)) : 6}%` }} /></div>
            <p className="at-tgratis__nota" role="status">{fase.feitas} de {fase.total} telas prontas</p>
          </>
        ) : (
          <>
            <h1 className="at-tgratis__tit">Veja o seu sistema funcionando</h1>
            <p className="at-tgratis__txt">No teste, o seu sistema tem {celular.length} {celular.length === 1 ? 'tela' : 'telas'} de celular e {computador.length} de computador, as do dia a dia, no mesmo capricho do plano. Todas funcionam de verdade, aqui no seu computador.</p>
            {celular.length > 0 && <><span className="at-tgratis__rot">CELULAR · {celular.length}</span><ul className="at-tgratis__grade">{celular.map((t) => <li key={t.id}>{t.nome}</li>)}</ul></>}
            {computador.length > 0 && <><span className="at-tgratis__rot">COMPUTADOR · {computador.length}</span><ul className="at-tgratis__grade at-tgratis__grade--pc">{computador.map((t) => <li key={t.id}>{t.nome}</li>)}</ul></>}
            <p className="at-tgratis__nota">{fraseDoPlano}</p>
            {fase.tipo === 'erro' && <p className="at-tgratis__erro" role="alert">{fase.texto}</p>}
            <div className="at-tgratis__acoes">
              <Botao onClick={() => void fazer()} disabled={fase.tipo === 'lendo'}>{fase.tipo === 'erro' ? 'Tentar de novo' : 'Fazer funcionar agora →'}</Botao>
            </div>
            <p className="at-tgratis__nota">Leva uns 5 minutos. Nada vai para a internet.</p>
          </>
        )}
      </div>
    </section>
  )
}
