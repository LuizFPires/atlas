import type { ReactNode } from 'react'
import { Bolinha, Icone } from '../ui'
import { ImagemAssinatura, Monograma, NomeAtlas } from '../marca/Marca'
import { useTema } from '../tema/tema'
import { VendasAgentes } from './VendasAgentes'
import { VendasEquipe } from './VendasEquipe'
import { VIDEO_URL, type SegmentoPronto } from './conteudo'
import { TEXTOS_VENDAS } from './textos-vendas'
import { BandeiraIdioma } from './BandeiraIdioma'
import { BandeiraBR, BandeiraUS } from './Bandeiras'
import type { Idioma } from '../i18n/idioma'
import { BlocoDegustacao } from './Degustacao'
import type { DegustacaoApi } from './degustacao-api'
import { LinksLegais } from './Legal'
import { AgendarConversa } from './AgendarConversa'
import { PlanosVendas } from './PlanosVendas'
import type { Ciclo, IdPlano } from './planos'
import './web.css'

function Comprar({ onComprar, className = '', children }: { onComprar: () => void; className?: string; children: ReactNode }) {
  return <button type="button" className={`v-acao ${className}`} onClick={onComprar}>{children}</button>
}

/** Página de vendas (F00 em português, F00VendasEN em inglês — M31). `onComprar` abre a compra no gateway do cliente. */
// Luiz (02/12/2026): quem rola a página quer ver movimento; o vídeo da praça roda mais rápido.
const VELOCIDADE_TESTAR = 1.75
const acelerar = (e: { currentTarget: HTMLVideoElement }) => { e.currentTarget.defaultPlaybackRate = VELOCIDADE_TESTAR; e.currentTarget.playbackRate = VELOCIDADE_TESTAR }

export function Vendas({ onComprar, onAssinar, extra, degustacaoApi, idioma = 'pt' }: { onComprar: () => void; /** Planos (28/11/2026): assinar o plano escolhido. Sem isto, leva aos planos. */ onAssinar?: (plano: IdPlano, ciclo: Ciclo) => void; onComprarPronto?: (segmento: SegmentoPronto) => void; extra?: ReactNode; degustacaoApi?: DegustacaoApi; idioma?: Idioma }) {
  const { tema } = useTema()
  const T = TEXTOS_VENDAS[idioma]
  const en = idioma === 'en'
  return (
    <div className="v" lang={en ? 'en-US' : 'pt-BR'}>
      <header className="v-topo">
        <div className="v-logo"><Monograma fundo={tema} largura={46} altura={26} /><NomeAtlas fundo={tema} largura={112} altura={16} /></div>
        <nav aria-label={T.nav.secoes}>
          <a href="#como-funciona">{T.nav.como}</a>
          <a href="#testar">{T.nav.testar}</a>
          <a href="#preco">{T.nav.preco}</a>
          <a href="#duvidas">{T.nav.duvidas}</a>
        </nav>
        <BandeiraIdioma idioma={idioma} />
        {/* Luiz, 13/12/2026 (17h37): a mesma tela de login do rodapé (o login de senha é só em português; em inglês segue para a conta). */}
        <a className="v-entrar" href={en ? "/conta" : "/login"}>{T.entrar}</a>
        <Comprar onComprar={onComprar} className="v-acao--pequeno">{T.queroOMeu}</Comprar>
      </header>

      {/* Página enxuta (Luiz, 14/12/2026, protótipo docs/prototipos/vendas-enxuta aprovado): 8 blocos, o vídeo carrega o "como funciona". */}
      <section className="v-hero">
        <span className="v-selo">{T.selo}</span>
        <h1>{T.titulo}</h1>
        <p>{T.apoio}</p>
        <div className="v-video">
          {VIDEO_URL ? (
            <iframe src={VIDEO_URL} title={T.videoTitulo} allow="fullscreen; picture-in-picture" loading="lazy" />
          ) : (
            <>
              <ImagemAssinatura alt={en ? 'A building going up on the Atlas 3D job site' : undefined} />
              <div className="v-video-meio">
                <span className="v-play"><Icone nome="play" tamanho={40} fill="currentColor" stroke="none" /></span>
                <b>{T.assista}</b>
              </div>
              <span className="v-duracao">2:00</span>
            </>
          )}
        </div>
        <div className="v-botoes">
          <Comprar onComprar={onComprar}>{T.construir} <Icone nome="seta" /></Comprar>
        </div>
        <div className="v-plataformas" aria-label={`${T.plataformas.rotulo} Windows, Mac`}>
          <span className="v-plataforma"><Icone nome="computador" tamanho={18} />Windows</span>
          <span className="v-plataforma"><Icone nome="notebook" tamanho={18} />Mac</span>
          <span className="v-plataformas-idiomas" role="img" aria-label={T.plataformas.extra}><BandeiraBR largura={26} /><BandeiraUS largura={26} /></span>
          <span className="v-plataforma"><Icone nome="check" tamanho={18} />{T.selos[2]}</span>
        </div>
      </section>

      <section id="como-funciona" className="v-tres">
        <div className="v-tres-cab"><h2>{T.tres.titulo} <span style={{ color: 'var(--lime-txt)' }}>{T.tres.destaque}</span></h2></div>
        <div className="v-tres-grade">
          {T.tresPassos.map((p, i) => (
            <div key={p.nome} className="v-card v-passo">
              <span className="v-passo-disco"><Icone nome={p.icone} tamanho={22} /></span>
              <span className="v-passo-selo">{T.tres.passo(i + 1)}</span>
              <b>{p.nome}</b>
              <span className="v-passo-apoio">{p.apoio}</span>
            </div>
          ))}
          <div className="v-ia">
            <span className="v-ia-bola"><Icone nome="lua" tamanho={26} /></span>
            <div><b>{T.tres.iaTitulo}</b><span>{T.tres.iaApoio}</span><ol className="v-ia-etapas" aria-label={T.tres.ia}>{T.iaEtapas.map((e) => <li key={e}>{e}</li>)}</ol></div>
          </div>
        </div>
      </section>

      <section id="exemplos" className="v-sec v-band">
        <div className="v-cab"><span className="v-mono">{T.exemplosCab.mono}</span><h2>{T.exemplosCab.titulo}</h2></div>
        <div className="v-grade4">
          {T.exemplos.map((x) => (
            <div key={x.nome} className="v-card"><Bolinha icone={x.icone} tamanho={44} /><b>{x.nome}</b><span>{x.txt}</span></div>
          ))}
        </div>
        <div className="v-formas">
          {T.formas.map((f) => <span key={f.txt} className="v-forma"><Icone nome={f.icone} tamanho={18} />{f.txt}</span>)}
        </div>
      </section>

      {/* Testar a ideia (Luiz, 28/11/2026): explicar as pessoas simuladas que validam a ideia e o protótipo antes de construir. */}
      <section id="testar" className="v-duas v-testar">
        <div>
          <span className="v-mono">{T.testar.mono}</span>
          <h2>{T.testar.titulo}</h2>
          <p>{T.testar.texto}</p>
          <p className="v-testar-limites">{T.testar.limites}</p>
        </div>
        {/* Gravado da própria tela do Atlas (Testar a ideia): Praça, Rede e Mapa de calor por grupo. */}
        <video className="v-testar-video" onLoadedMetadata={acelerar} src="/vendas/testar-ideia.mp4" poster="/vendas/testar-ideia.jpg" autoPlay muted loop playsInline preload="metadata" aria-label={T.testar.video} />
      </section>

      {/* A equipe em três frases; o detalhe (agentes, conta de tokens e modelos) fica para quem abrir. */}
      <section id="equipe-resumo" className="v-sec v-band v-equipe-resumo">
        <div className="v-cab"><span className="v-mono">{T.equipe.mono}</span><h2>{T.equipe.titulo}</h2></div>
        <div className="v-recebe-lista">
          {T.equipe.pontos.map((t) => <div key={t} className="v-item"><span className="v-check"><Icone nome="check" tamanho={14} /></span><span>{t}</span></div>)}
        </div>
        <details className="v-por-dentro">
          <summary>{T.equipe.ver}</summary>
          {/* M31: os agentes ainda só existem em português; fora do inglês até a linha de produção falar inglês. */}
          {!en && <VendasAgentes />}
          <VendasEquipe en={en} />
        </details>
      </section>

      <PlanosVendas en={en} avisoClaude={T.avisoClaude} onAssinar={(p, c) => (onAssinar ? onAssinar(p, c) : onComprar())} />

      <section id="duvidas" className="v-sec">
        <div className="v-cab"><span className="v-mono">{T.duvidasCab.mono}</span><h2>{T.duvidasCab.titulo}</h2></div>
        <div className="v-faq v-faq--lista">
          {T.duvidas.map((q) => <details key={q.p} className="v-card v-duvida"><summary><b>{q.p}</b></summary><span>{q.r}</span></details>)}
        </div>
      </section>

      {/* M92 parte 3 (13/12/2026): conversar com um representante antes de assinar (português e inglês: o Atlas é internacional). */}
      <AgendarConversa en={en} />

      {!en && <BlocoDegustacao api={degustacaoApi} />}

      <section className="v-final">
        <div><h2>{T.final.titulo}</h2><span>{T.final.apoio}</span></div>
        <Comprar onComprar={onComprar} className="v-acao--escuro">{T.construir} <Icone nome="seta" /></Comprar>
      </section>

      <footer className="v-rodape">
        <Monograma fundo={tema} largura={34} altura={19} />
        <span>{T.rodape.empresa}</span>
        <span className="v-rodape-links"><LinksLegais idioma={idioma} /><a href="mailto:contato@atlas-ia.app.br">{T.rodape.contato}</a>{!en && <a href="/login">Login</a>}</span>
      </footer>
      {extra}
    </div>
  )
}
