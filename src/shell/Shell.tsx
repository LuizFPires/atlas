import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Botao, Icone, type NomeIcone } from '../ui'
import { useTema } from '../tema/tema'
import { Monograma, NomeAtlas } from '../marca/Marca'
import './shell.css'

export type IdTela = 'obras' | 'canteiro' | 'concluidas' | 'lancamentos' | 'prontos' | 'prototipo' | 'obra' | 'cronograma' | 'desempenho' | 'posobra' | 'testar' | 'usar' | 'retomar' | 'ajuda'

/** Menu (Milestone 37, aprovado pelo Luiz em 23/11/2026): tudo de uma obra mora dentro dela. Protótipo, Obra, Pós-obra e Como
 *  retomar saíram do menu: são telas DENTRO da obra (o menu acende "Canteiro de obras" enquanto elas estão abertas). */
export const ITENS_MENU: { id: Exclude<IdTela, 'ajuda'>; nome: string; icone: NomeIcone }[] = [
  { id: 'obras', nome: 'Nova obra', icone: 'mais' },
  { id: 'canteiro', nome: 'Canteiro de obras', icone: 'obra' },
  { id: 'concluidas', nome: 'Obras concluídas', icone: 'check' },
  // M60 (Luiz, 25/11/2026): só as obras que o cliente decidiu vender (opcional).
  { id: 'lancamentos', nome: 'Lançamentos', icone: 'moeda' },
  // M82 (Luiz, 28/11/2026): apps prontos comprados ou inclusos no plano anual; o preço só aparece aqui dentro.
  { id: 'prontos', nome: 'Apps prontos', icone: 'brilho' },
]

/** Menu recolhido por padrão (Luiz, 24/11/2026). Luiz, 17/12/2026: a escolha vale só enquanto o Atlas está aberto; toda vez que
 *  ele abre, o menu vem recolhido (antes, aberto uma vez, ficava aberto para sempre). */
const CHAVE_MENU = 'atlas:menu:aberto'
const lerAberto = () => { try { return sessionStorage.getItem(CHAVE_MENU) === '1' } catch { return false } }
/** "Faltam 5 dias" → "5d" (o prazo continua à vista com o menu recolhido). */
const diasCurto = (titulo: string) => { const m = /(\d+)\s*dia/.exec(titulo); return m ? `${m[1]}d` : '!' }

/** Qual item do menu acende: as telas de dentro da obra acendem o Canteiro. */
export const itemDoMenu = (t: IdTela): IdTela => (t === 'prototipo' || t === 'obra' || t === 'cronograma' || t === 'desempenho' || t === 'posobra' || t === 'testar' || t === 'usar' || t === 'retomar' ? 'canteiro' : t)

/** Cartão da licença na lateral. 'ativa' = a linha de sempre; 'contando'/'vencida' = teste grátis ou cortesia com prazo. */
export type LicencaNoMenu =
  | { estado: 'ativa'; entrega?: string }
  | { estado: 'contando' | 'vencida'; rotulo: string; titulo: string; sub: string | null }

type Props = {
  ativo: IdTela
  onNavegar: (id: IdTela) => void
  onFalar: () => void
  /** Força total: abrir o Claude de verdade (o recurso máximo). */
  onForca?: () => void
  /** Sem este dado (ou com licença paga) a lateral mostra "Licença ativa". Nunca inventar prazo aqui. */
  licenca?: LicencaNoMenu
  /** O que o app leu do Claude do cliente (assinatura). Sem leitura, o cartão não aparece. */
  plano?: { valor: string; sub: string; conta?: string } | null
  /** Claude conectado: "Trocar de conta do Claude" (com confirmação) abre o login oficial do Claude para entrar em outra conta. */
  onTrocarClaude?: () => void
  /** Claude não conectado: o cartão do plano ganha o botão "Conectar o Claude". */
  onConectarClaude?: () => void
  /** Com teste/cortesia: abre a compra de dentro do Atlas. Sem ele o botão não aparece. */
  onComprar?: () => void
  /** Sair da conta do Atlas NESTE computador para entrar com outro e-mail (as obras continuam na pasta). */
  onTrocarConta?: () => void
  /** Faixa no topo do conteúdo (ex.: "Nova versão do Atlas pronta"). */
  topo?: ReactNode
  /** Versão instalada (ex.: "0.1.512"), no canto direito do rodapé (Luiz, 08/12/2026). Sem ela, nada aparece. */
  versao?: string | null
  children?: ReactNode
}

/** Menu lateral sempre escuro, com um botão fixo só: "Chamar o Claude" (abre a Ajuda já ouvindo; decisão no PLAN, M13). */
export function Shell({ ativo, onNavegar, onFalar, onForca, licenca, plano, onComprar, onTrocarConta, onConectarClaude, onTrocarClaude, topo, versao, children }: Props) {
  const [trocando, setTrocando] = useState(false)
  const [trocandoClaude, setTrocandoClaude] = useState(false)
  // "Usar outro e-mail" vale para licença ativa, teste e cortesia (Luiz, 28/11/2026). A confirmação abre no meio da tela:
  // dentro do menu ela ficava espremida e cortada embaixo.
  useEffect(() => {
    if (!trocando && !trocandoClaude) return
    const sair = (e: KeyboardEvent) => { if (e.key === 'Escape') { setTrocando(false); setTrocandoClaude(false) } }
    window.addEventListener('keydown', sair)
    return () => window.removeEventListener('keydown', sair)
  }, [trocando, trocandoClaude])
  // Trocar a conta do Claude (Eduardo/Luiz, 03/12/2026): qualquer conta do Claude serve, o Atlas não confere de quem é.
  // O login é o oficial do Claude Code (abre o navegador); a conta nova vale a partir da próxima etapa das obras.
  const janelaTrocarClaude = onTrocarClaude && trocandoClaude ? createPortal(
    <div className="at-trocar__fundo" onClick={() => setTrocandoClaude(false)}>
      <div className="at-trocar" role="dialog" aria-modal="true" aria-labelledby="at-trocar-claude-tit" onClick={(e) => e.stopPropagation()}>
        <h2 id="at-trocar-claude-tit">Trocar de conta do Claude?</h2>
        <p>O navegador abre na página do Claude. Entre na conta que você quer usar e toque em Autorizar. Se a página abrir na conta de agora, saia dela ali mesmo e entre na outra.</p>
        <p>As obras continuam: as próximas etapas já usam a conta nova, e obra parada por cota volta sozinha se a conta nova tiver cota.</p>
        <div className="at-trocar__acoes">
          <Botao onClick={() => { setTrocandoClaude(false); onTrocarClaude() }} autoFocus>Abrir o Claude</Botao>
          <Botao variante="secundario" onClick={() => setTrocandoClaude(false)}>Não</Botao>
        </div>
      </div>
    </div>,
    document.body,
  ) : null
  const trocarConta = onTrocarConta ? <button type="button" className="at-licenca__trocar" onClick={() => setTrocando(true)}>Usar outro e-mail</button> : null
  const janelaTrocar = onTrocarConta && trocando ? createPortal(
    <div className="at-trocar__fundo" onClick={() => setTrocando(false)}>
      <div className="at-trocar" role="dialog" aria-modal="true" aria-labelledby="at-trocar-tit" onClick={(e) => e.stopPropagation()}>
        <h2 id="at-trocar-tit">Entrar com outro e-mail?</h2>
        <p>O Atlas sai desta conta neste computador e volta para a tela de entrada. Lá você coloca o outro e-mail e o código que chega nele.</p>
        <p>As suas obras continuam na pasta.</p>
        <div className="at-trocar__acoes">
          <Botao onClick={onTrocarConta} autoFocus>Sim, trocar</Botao>
          <Botao variante="secundario" onClick={() => setTrocando(false)}>Não</Botao>
        </div>
      </div>
    </div>,
    document.body,
  ) : null
  const { tema } = useTema()
  const [aberto, setAberto] = useState(lerAberto)
  const alternar = () => setAberto((a) => { try { sessionStorage.setItem(CHAVE_MENU, a ? '0' : '1') } catch { /* sem armazenamento */ } return !a })
  return (
    <div className={`at-shell${aberto ? '' : ' at-shell--recolhida'}`}>
      <aside className={`at-lateral${aberto ? '' : ' at-lateral--recolhida'}`}>
        <div className="at-lateral__marca">
          <Monograma fundo={tema === 'claro' ? 'claro' : 'escuro'} />
          <span className="at-lateral__texto"><NomeAtlas fundo="escuro" /></span>
        </div>
        <button type="button" className="at-lateral__alternar" onClick={alternar} aria-expanded={aberto} aria-label={aberto ? 'Recolher o menu' : 'Abrir o menu'} title={aberto ? 'Recolher o menu' : 'Abrir o menu'}>
          <Icone nome="chevron" tamanho={18} />
        </button>
        <nav className="at-lateral__nav" aria-label="Menu principal">
          {ITENS_MENU.map((i) => (
            <a key={i.id} href={`#/${i.id}`} className={`at-item ${itemDoMenu(ativo) === i.id ? 'at-item--ativo' : ''}`} aria-current={itemDoMenu(ativo) === i.id ? 'page' : undefined}
              title={i.nome} onClick={(e) => { e.preventDefault(); onNavegar(i.id) }}>
              <Icone nome={i.icone} tamanho={20} />
              <span className="at-lateral__texto">{i.nome}</span>
            </a>
          ))}
        </nav>
        <div className="at-lateral__fixo">
          <button type="button" className="at-falar" onClick={onFalar} title="Chamar o Claude">
            <Icone nome="brilho" />
            <span className="at-lateral__texto at-falar__txt">Chamar o Claude<small>vê a obra inteira e resolve</small></span>
          </button>
          {/* Luiz, 02/01/2027: o recurso máximo, sempre à vista, em qualquer momento. Discreto: o caminho normal é o botão de cima. */}
          {onForca && (
            <button type="button" className="at-forcamenu" onClick={onForca} title="Força total: abrir o Claude direto">
              <Icone nome="raio" tamanho={18} />
              <span className="at-lateral__texto at-falar__txt">Força total<small>não resolveu? abra o Claude direto</small></span>
            </button>
          )}
          {plano && (
            <div className="at-plano">
              <span className="rotulo at-plano__rotulo">Plano Claude</span>
              <span className="at-plano__valor">{plano.valor}</span>
              <span className="at-plano__sub">{plano.sub}</span>
              {plano.conta && <span className="at-plano__conta" title={plano.conta}>{plano.conta}</span>}
              {plano.valor !== 'Não conectado' && onTrocarClaude && <button type="button" className="at-plano__trocar" onClick={() => setTrocandoClaude(true)}>Trocar de conta do Claude</button>}
              {plano.valor === 'Não conectado' && onConectarClaude && <button type="button" className="at-plano__conectar" onClick={onConectarClaude}>Conectar o Claude</button>}
            </div>
          )}
          {licenca && licenca.estado !== 'ativa' ? (
            <div className={`at-teste ${licenca.estado === 'vencida' ? 'at-teste--vencido' : ''}`} role="status" aria-label="Seu acesso ao Atlas" title={`${licenca.rotulo}: ${licenca.titulo}`}>
              <span className="at-teste__curto" aria-hidden="true">{diasCurto(licenca.titulo)}</span>
              <span className="rotulo at-teste__rotulo">{licenca.rotulo}</span>
              <span className="at-teste__titulo">{licenca.titulo}</span>
              {licenca.sub && <span className="at-teste__sub">{licenca.sub}</span>}
              {onComprar && <button type="button" className="at-teste__comprar" onClick={onComprar}>Quero o Atlas</button>}
              {trocarConta}
            </div>
          ) : (
            <div className="at-licenca">
              <span className="at-licenca__linha"><span className="at-licenca__ponto" />Licença ativa · este computador</span>
              {licenca?.estado === 'ativa' && licenca.entrega && <span className="at-licenca__entrega">{licenca.entrega}</span>}
              {/* Luiz, 08/12/2026: subir e descer de plano, computadores e pagamentos (Minha conta, no navegador). */}
              <a className="at-licenca__plano" href="https://atlas-ia.app.br/conta" target="_blank" rel="noopener noreferrer">Plano e computadores</a>
              {trocarConta}
            </div>
          )}
        </div>
      </aside>
      {janelaTrocar}
      {janelaTrocarClaude}
      <main className="at-conteudo">{topo}{children}</main>
      {versao && <span className="at-versao">Atlas {versao}</span>}
    </div>
  )
}
