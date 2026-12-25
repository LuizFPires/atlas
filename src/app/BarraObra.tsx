// Luiz, 18/12/2026 12h13–12h24 (protótipo aprovado no canvas, "Painel da obra: o canteiro ocupa a tela"): as ações da obra saem
// da coluna da direita e viram ícones no canto de cima, com o nome e uma frase no hover. Automático × passo a passo (robô × mão) e
// computador × nuvem viram chaves; a explicação de cada uma aparece só passando o mouse (sem o ícone i).
import { useId, type ReactNode } from 'react'
import { Icone, type NomeIcone } from '../ui'
import type { ModoObra } from './ponte-construcao'
import './barra-obra.css'

function Dica({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return <span id={id} role="tooltip" className="at-bo__dica"><b>{titulo}</b><span>{children}</span></span>
}

export function Acao({ icone, nome, frase, onClick, destaque = false, conta = 0 }: { icone: NomeIcone; nome: string; frase: string; onClick: () => void; destaque?: boolean; /** Um número em cima do ícone (ex.: pedidos andando). */ conta?: number }) {
  const id = useId()
  return (
    <span className="at-bo__item">
      <button type="button" className={`at-bo__btn${destaque ? ' at-bo__btn--on' : ''}`} aria-label={nome} aria-describedby={id} onClick={onClick}><Icone nome={icone} tamanho={17} />{conta > 0 && <span className="at-bo__conta" aria-hidden="true">{conta > 9 ? '9+' : conta}</span>}</button>
      <Dica id={id} titulo={nome}>{frase}</Dica>
    </span>
  )
}

export function Chave({ nome, esquerda, direita, ligada, neutra = false, onClick, children }: { nome: string; esquerda: NomeIcone; direita: NomeIcone; ligada: boolean; neutra?: boolean; onClick: () => void; children: ReactNode }) {
  const id = useId()
  const lado = neutra ? '' : ligada ? ' at-bo__chave--dir' : ' at-bo__chave--esq'
  return (
    <span className="at-bo__item">
      <button type="button" role="switch" aria-checked={ligada} aria-label={nome} aria-describedby={id} className={`at-bo__chave${lado}`} onClick={onClick}>
        <span className="at-bo__lado at-bo__lado--esq" aria-hidden="true"><Icone nome={esquerda} tamanho={15} /></span>
        <span className="at-bo__trilho" aria-hidden="true"><i /></span>
        <span className="at-bo__lado at-bo__lado--dir" aria-hidden="true"><Icone nome={direita} tamanho={15} /></span>
      </button>
      <Dica id={id} titulo={nome}>{children}</Dica>
    </span>
  )
}

const FRASE_PEDIDOS = 'Tudo o que você pediu: o que está andando, o que espera você e o que já está no ar. Pedir uma mudança também é por aqui.'

export interface PropsBarraObra {
  pausa: 'pausar' | 'continuar' | null
  onPausa: () => void
  onDiario: () => void
  /** Luiz, 19/12/2026 07h07: cronograma e gasto da cota sobem do diário para o topo. */
  onCronograma?: () => void
  onGasto?: () => void
  teste?: { nome: string; on: () => void } | null
  onPedirMudanca?: () => void
  /** Quantos pedidos estão andando (o número em cima do ícone Pedidos). */
  pedidosAndando?: number
  revisao?: { resumo: string; on: () => void } | null
  onPublicarAgora?: () => void
  onContas?: () => void
  modo: { valor: ModoObra | null; lido: boolean; on: (m: ModoObra) => void }
  nuvem?: { ligada: boolean; agora: string; minutos?: string; on: () => void } | null
}

export function BarraObra({ pausa, onPausa, onDiario, onCronograma, onGasto, teste, onPedirMudanca, pedidosAndando = 0, revisao, onPublicarAgora, onContas, modo, nuvem }: PropsBarraObra) {
  const passo = modo.valor === 'passo-a-passo'
  return (
    <div className="at-bo" role="toolbar" aria-label="Ações da obra">
      <span className="at-bo__grupo">
        <Acao icone="livro" nome="Diário completo" frase="Tudo o que aconteceu na obra, do começo até agora, com as paradas." onClick={onDiario} />
        {onCronograma && <Acao icone="calendario" nome="Cronograma" frase="As etapas da obra no tempo: o que já foi feito, o que está andando e quando deve terminar." onClick={onCronograma} />}
        {onGasto && <Acao icone="grafico" nome="Gasto da cota" frase="Quanto da sua assinatura do Claude a obra já usou e quanto ainda tem." onClick={onGasto} />}
      </span>
      <i className="at-bo__sep" aria-hidden="true" />
      <span className="at-bo__grupo">
        {teste && <Acao icone="olho" nome={teste.nome} frase="Abre a versão de teste do seu sistema no navegador, do jeito que está agora." onClick={teste.on} />}
        {/* Luiz (25/12/2026 16h55): os pedidos ficam acumulados aqui ("Pedidos", como no celular), não em destaque no topo da obra. */}
        {onPedirMudanca && <Acao icone="lista" nome="Pedidos" conta={pedidosAndando} frase={pedidosAndando ? `${pedidosAndando === 1 ? '1 pedido andando.' : `${pedidosAndando} pedidos andando.`} ${FRASE_PEDIDOS}` : FRASE_PEDIDOS} onClick={onPedirMudanca} />}
        {revisao && <Acao icone="lupa" nome="Revisão geral" frase={revisao.resumo} onClick={revisao.on} />}
        {onPublicarAgora && <Acao icone="enviar" nome="Publicar agora" frase="Leva ao ar o que já está pronto, sem esperar o fim da obra." onClick={onPublicarAgora} />}
        {onContas && <Acao icone="link" nome="Contas ligadas" frase="As contas que a obra usa (GitHub, Vercel, Supabase e as outras). Religue ou troque uma conta aqui." onClick={onContas} />}
      </span>
      <i className="at-bo__sep" aria-hidden="true" />
      <Chave nome="Automático ou passo a passo" esquerda="robo" direita="mao" ligada={passo} neutra={!modo.lido || modo.valor === null} onClick={() => modo.on(passo ? 'automatico' : 'passo-a-passo')}>
        <b>Automático (robô):</b> segue etapa após etapa, sem pedir seu OK.<br /><b>Passo a passo (mão):</b> para no fim de cada etapa e espera você olhar e aprovar.
        {modo.lido && modo.valor === null && <><br /><b>Você ainda não escolheu.</b> Até escolher, a obra espera o seu OK a cada etapa.</>}
      </Chave>
      {nuvem && (
        <Chave nome="Computador ou nuvem" esquerda="computador" direita="nuvem" ligada={nuvem.ligada} onClick={nuvem.on}>
          <b>Computador:</b> a obra anda só com ele ligado, mais rápido e sem gastar minutos.<br /><b>Nuvem:</b> quando o computador desliga ou fica parado, a construção continua no seu GitHub e volta para cá quando ele liga. Só um lugar trabalha por vez.
          <br /><b>{nuvem.agora}</b>{nuvem.minutos && <><br />{nuvem.minutos}</>}
        </Chave>
      )}
      {pausa && <i className="at-bo__sep" aria-hidden="true" />}
      {/* Luiz, 19/12/2026 07h07: pausar não é o mais importante: fica por último, depois das chaves. */}
      {pausa === 'pausar' && <Acao icone="pausa" nome="Pausar obra" frase="A equipe para no fim do passo que está fazendo. Nada se perde: quando você toca de novo, ela segue de onde parou." onClick={onPausa} />}
      {pausa === 'continuar' && <Acao icone="play" nome="Continuar obra" frase="A equipe volta a trabalhar de onde parou." onClick={onPausa} destaque />}
    </div>
  )
}
