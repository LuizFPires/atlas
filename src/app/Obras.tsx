import { useState } from 'react'
import type { PonteObras } from './ponte-obras'
import type { EtapaObra } from './fase-obra'
import { ETAPAS_CASA } from './obras-dados'
import { TOPICOS } from './ponte-ideia'
import { PredioSubindo } from './PredioSubindo'
import { Icone, type NomeIcone } from '../ui'
import './ideia.css'
import './obras.css'

/** Obra começada, como o "Continuar" entrega ao app: a pasta, o nome para mostrar e a etapa em que parou. */
export type ObraParaContinuar = { pasta: string; nome: string; etapa: EtapaObra }

/** Como a pessoa quer contar a ideia: falando (o microfone já liga) ou escrevendo. 'roteiro' abre a ideia sem ligar nada
 *  (é o estado inicial do app; a tela de obra nova já mostra o roteiro e não oferece mais esse caminho). */
export type ModoComecar = 'falar' | 'escrever' | 'roteiro'

interface Props {
  obras: PonteObras
  /** Não usado aqui desde o Canteiro (Milestone 37); mantido para quem ainda passa. */
  painel?: { ler(pasta: string): Promise<{ pct: number }> }
  /** Leva ao Canteiro de obras (depois de receber uma obra de outra pessoa). */
  onVerCanteiro?: () => void
  /** Primeiro nome do dono, só para cumprimentar. */
  nome?: string
  /** A pessoa vai contar a ideia: abre a etapa da ideia já no modo escolhido. */
  onComecar: (modo: ModoComecar) => void
  /** "Um protótipo": encaminha ao F06c (milestone 15). */
  onTrazer: () => void
  /** "Um sistema" (29/11/2026): traz um sistema feito fora do Atlas. */
  onTrazerSistema?: () => void
  /** "Uma planilha": o Atlas transforma a planilha em sistema. */
  onPlanilha?: () => void
  /** Luiz (18/12/2026 09h25): a obra nova abre direto na ideia; daqui só os outros caminhos, e o Voltar volta para a ideia. */
  parteInicial?: 'tenho' | 'como'
  onVoltarIdeia?: () => void
}

/** O que dizer quando o arquivo recebido não serve (códigos de app/adaptadores/transferir-obra.cjs). */
const ERROS_RECEBER: Record<string, string> = {
  'tipo-nao-aceito': 'Esse arquivo não é uma obra do Atlas. Procure o arquivo que termina em .atlas.',
  'pacote-invalido': 'Esse arquivo não é uma obra do Atlas, ou chegou estragado. Peça para a pessoa mandar de novo.',
  'arquivo-nao-aceito': 'Essa obra tem um arquivo que o Atlas não aceita, por segurança. Peça para a pessoa salvar de novo e mandar outra vez.',
  'caminho-inseguro': 'Essa obra tem um arquivo fora do lugar, e o Atlas não abriu por segurança. Peça para a pessoa mandar de novo.',
  'grande-demais': 'Essa obra é grande demais para abrir. Peça para a pessoa tirar os arquivos muito pesados e mandar de novo.',
}

/** F05: obra nova. Luiz (12/12/2026): o primeiro contato tinha botões e etapas demais. Agora é uma pergunta só, com o microfone
 *  grande pulsando; quem já tem algo pronto e a comparação com a casa ficam atrás de links discretos (PLAN, Milestone 155).
 *  Diferente do protótipo F05Obras por essa decisão; o desenho aprovado está em docs/prototipos/obra-nova. */
export function Obras({ obras, nome = 'Zé', onComecar, onTrazer, onTrazerSistema, onPlanilha, onVerCanteiro, parteInicial, onVoltarIdeia }: Props) {
  const [parteEstado, setParteEstado] = useState<'pergunta' | 'tenho' | 'como'>(parteInicial ?? 'pergunta')
  const parte = parteInicial ?? parteEstado
  const setParte = (p: 'pergunta' | 'tenho' | 'como') => { if (p === 'pergunta' && onVoltarIdeia) onVoltarIdeia(); else setParteEstado(p) }
  const [aviso, setAviso] = useState('')
  const [recebida, setRecebida] = useState<string | null>(null)
  const [erroReceber, setErroReceber] = useState('')

  const abrir = () => {
    setAviso('')
    obras.abrirPasta().catch(() => setAviso(`Ainda não consigo abrir a pasta por aqui. Ela fica em ${obras.raiz()}.`))
  }

  const receber = async () => {
    setRecebida(null); setErroReceber('')
    try {
      const r = await obras.receber?.()
      if (r) setRecebida(r.nome)
    } catch (e) {
      const cod = e instanceof Error ? e.message : ''
      setErroReceber(Object.entries(ERROS_RECEBER).find(([k]) => cod.includes(k))?.[1] ?? 'Não deu para abrir esse arquivo. Peça para a pessoa salvar de novo e mandar outra vez.')
    }
  }

  if (parte === 'tenho') {
    const opcoes: { icone: NomeIcone; nome: string; de: string; ir: () => void }[] = [
      { icone: 'celular', nome: 'Um protótipo', de: 'Telas feitas no Claude, ChatGPT, Lovable ou outra IA', ir: onTrazer },
      ...(onTrazerSistema ? [{ icone: 'pasta' as NomeIcone, nome: 'Um sistema', de: 'Já existe e você quer continuar ou melhorar', ir: onTrazerSistema }] : []),
      ...(onPlanilha ? [{ icone: 'lista' as NomeIcone, nome: 'Uma planilha', de: 'O Atlas transforma a planilha em sistema', ir: onPlanilha }] : []),
      ...(obras.receber ? [{ icone: 'caixa' as NomeIcone, nome: 'Uma obra que me mandaram', de: 'O arquivo .atlas que outra pessoa salvou para você', ir: () => { void receber() } }] : []),
    ]
    return (
      <div className="at-obras at-obras--centro">
        <button type="button" className="at-obras__voltar" onClick={() => { setParte('pergunta'); setErroReceber(''); setRecebida(null) }}>← Voltar</button>
        <span className="at-obras__rotulo">NOVA OBRA</span>
        <h1>O que você já tem?</h1>
        <p className="at-obras__sub">O Atlas continua de onde você parou.</p>
        <div className="at-obras__opcoes">
          {opcoes.map((o) => (
            <button key={o.nome} type="button" className="at-obras__opcao" onClick={o.ir}>
              <span className="at-obras__opcao-ic"><Icone nome={o.icone} tamanho={22} /></span>
              <span className="at-obras__opcao-txt"><b>{o.nome}</b><span>{o.de}</span></span>
              <Icone nome="seta" tamanho={18} />
            </button>
          ))}
        </div>
        {recebida && (
          <p className="at-obras__aviso" role="status" aria-label="Obra recebida">
            <b>{recebida} chegou.</b> Ela já está no Canteiro, do jeito que a pessoa deixou. É só continuar de onde ela parou.{' '}
            {onVerCanteiro && <button type="button" className="at-obras__link" onClick={onVerCanteiro}>Abrir no Canteiro</button>}
          </p>
        )}
        {erroReceber && <p className="at-obras__aviso" role="alert">{erroReceber}</p>}
      </div>
    )
  }

  if (parte === 'como') {
    return (
      <div className="at-obras">
        <button type="button" className="at-obras__voltar" onClick={() => setParte('pergunta')}>← Contar a minha ideia</button>
        <header className="at-obras__cab">
          <span className="at-obras__rotulo">COMO FUNCIONA</span>
          <h1>Fazer um sistema é igual construir uma casa.</h1>
          <span className="at-obras__sub">Por isso aqui a gente chama de <b>obra</b>. Veja como é parecido:</span>
        </header>
        <section className="at-obras__casa" aria-label="Fazer um sistema é igual construir uma casa">
          <ol className="at-obras__etapas">
            {ETAPAS_CASA.map((e) => (
              <li key={e.n} className="at-obras__etapa">
                <div className="at-obras__etapa-cab"><span className="at-obras__bola">{e.n}</span><b>{e.nome}</b></div>
                <div><span className="at-obras__mini">NUMA CASA</span><span className="at-obras__etapa-txt at-obras__etapa-txt--mute">{e.casa}</span></div>
                <hr />
                <div><span className="at-obras__mini at-obras__mini--lime">NO ATLAS</span><span className="at-obras__etapa-txt">{e.atlas}</span></div>
              </li>
            ))}
          </ol>
          <span className="at-obras__nota">Quem trabalha na obra é o <b>Claude</b>: um constrói, outro confere, outro fiscaliza. Você só decide e acompanha.</span>
        </section>
        <div className="at-obras__topo">
          <figure className="at-obras__predio">
            <PredioSubindo />
            <figcaption><b>Este prédio é o seu sistema.</b> Cada andar é uma etapa pronta e conferida. Durante a obra, você vê o seu prédio subir aqui no Atlas.</figcaption>
          </figure>
          <section className="at-obras__primeira" aria-label="Onde as obras ficam">
            <span className="at-obras__pasta">
              Cada obra vira um sistema separado, com o seu próprio endereço. Todas ficam guardadas na pasta <b>Atlas\Obras</b>, no seu computador.{' '}
              <button type="button" className="at-obras__link" onClick={abrir}>Abrir a pasta</button>
            </span>
            {aviso && <p className="at-obras__aviso" role="status">{aviso}</p>}
          </section>
        </div>
      </div>
    )
  }

  // Luiz (12/12/2026, 11h53): o roteiro já fica do lado esquerdo antes do toque. A pessoa lê, pensa no que vai falar e só
  // então toca no microfone; ao tocar, a etapa da ideia abre com o mesmo roteiro no mesmo lugar, marcando o que já foi contado.
  return (
    <div className="at-obras at-obras--pergunta">
      <aside className="at-ideia__roteiro at-obras__roteiro">
        <span className="at-obras__rotulo">ROTEIRO · {TOPICOS.length} PERGUNTAS</span>
        <ol aria-label="Roteiro da conversa">
          {TOPICOS.map((t) => (
            <li key={t.id} className="at-ideia__topico" data-estado="depois">
              <span className="at-ideia__bola" aria-hidden="true" />
              <div><b>{t.pergunta}</b><span className="at-ideia__dica">{t.dica}</span></div>
            </li>
          ))}
        </ol>
      </aside>
      <section className="at-obras__falar" aria-label="Conte a sua ideia">
        <span className="at-obras__rotulo">NOVA OBRA</span>
        <h1>O que você quer construir, {nome}?</h1>
        {/* Luiz (17/12/2026, grupo C): falar e escrever lado a lado, do mesmo tamanho. Escrever deixa de ser um link escondido. */}
        <div className="at-obras__jeitos">
          <div className="at-obras__jeito" role="group" aria-label="Conte falando">
            <b>Conte falando</b>
            <button type="button" className="at-obras__mic at-obras__mic--pulsa" aria-label="Começar a falar" onClick={() => onComecar('falar')}>
              <Icone nome="microfone" tamanho={48} />
            </button>
            <span>Toque no microfone e conte a sua ideia</span>
          </div>
          <div className="at-obras__jeito" role="group" aria-label="Conte escrevendo">
            <b>Conte escrevendo</b>
            <button type="button" className="at-obras__escrever" aria-label="Começar a escrever" onClick={() => onComecar('escrever')}>
              <Icone nome="lapis" tamanho={40} />
            </button>
            <span>Escreva ou cole um texto pronto</span>
          </div>
        </div>
        <p className="at-obras__sub"><b className="at-obras__lima">O roteiro <span className="at-obras__so-largo">aqui do lado esquerdo</span><span className="at-obras__so-estreito">aqui embaixo</span></b> mostra o que contar. Leia antes, pense no que vai contar e tente responder todas as perguntas. Pode misturar os dois jeitos.</p>
        <p className="at-obras__sub at-obras__sub--fina">Pode contar o tempo que quiser, na ordem que quiser. O Atlas desenha as telas com você e nada é construído antes de você aprovar.</p>
        <nav className="at-obras__rodape" aria-label="Outros caminhos">
          <button type="button" className="at-obras__sublink" onClick={() => setParte('tenho')}>Já tem algo pronto? <b>Trazer protótipo, sistema ou planilha</b></button>
          <button type="button" className="at-obras__sublink" onClick={() => setParte('como')}>Como funciona? (1 minuto)</button>
        </nav>
      </section>
    </div>
  )
}
