// M96 — A nuvem da obra no celular (telas 3 a 6 do protótipo aprovado em 07/12/2026, docs/prototipos/nuvem-da-obra).
// O servidor diz, para cada obra com a nuvem ligada, quem está com ela agora (o computador do dono, a nuvem do GitHub dele ou
// ninguém), os minutos grátis do GitHub, o código aberto e o "só com o computador ligado". Só um lado trabalha por vez.
// As escolhas daqui (tela 4), abrir/fechar o código (tela 5) e o jeito de trabalhar vão direto ao servidor do Atlas, que atende
// mesmo com o computador desligado.
import { useState } from 'react'
import { Icone } from '../ui/Icone'
import { MINUTOS_ACABANDO, diasAte, horasDeObra, pctUsado, textoMinutos } from '../app/nuvem-textos'
import type { LugarDaObra } from './api'
import { Alca } from './Alca'

export type AcaoNuvem = (a: Record<string, unknown>) => Promise<void>

const hora = (iso: string | null) => {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
}

/** O texto do topo da obra: a nuvem trabalhando ganha o nome dela; o resto fica como estava. */
export function rotuloDoLugar(nuvem: LugarDaObra | null | undefined, padrao: string) {
  return nuvem?.com === 'nuvem' ? 'Trabalhando na nuvem' : padrao
}

const coluna = { flexDirection: 'column', alignItems: 'stretch', gap: 10 } as const

const ESCOLHAS = [
  { id: 'esperar-computador', nome: 'Esperar o computador ligar', sub: 'Assim que você ligar, a obra volta para ele. Não gasta nada.', recomendado: true },
  { id: 'esperar-renovar', nome: 'Esperar os minutos renovarem', sub: 'A obra retoma sozinha dia 1º.' },
  { id: 'comprar', nome: 'Comprar minutos no GitHub', sub: 'Pago direto ao GitHub, no seu cartão. O Atlas não recebe nada. Cerca de US$ 0,006 por minuto (uns US$ 0,40 por hora de obra).' },
  { id: 'abrir', nome: 'Deixar o código aberto por um tempo', sub: 'No GitHub, código aberto não gasta minutos. Mas qualquer pessoa pode ver e copiar.', risco: true },
] as const

const AVISO_VELOCIDADE = 'Pode desligar o computador. Depois que a construção começa, a obra anda na mesma velocidade com ele ligado ou desligado: quem constrói é o Claude da sua assinatura.'
const Veloz = () => <span className="cel-veloz" role="note" aria-label="Sobre a velocidade da obra"><Icone nome="raio" tamanho={16} /><span>{AVISO_VELOCIDADE}</span></span>

export function CartaoNuvem({ nuvem, ligado, acao, agora = new Date(), pronta = false, obraParada = false, onContinuar }: { nuvem: LugarDaObra | null | undefined; ligado: boolean; acao?: AcaoNuvem; agora?: Date; /** Luiz, 11/12/2026 18h16: obra pronta sem o Onde a obra trabalha. */ pronta?: boolean; /** M156 item 4: a obra está parada (pausada pelo dono). */ obraParada?: boolean; onContinuar?: () => void }) {
  const [escolha, setEscolha] = useState<string>(nuvem?.escolha ?? 'esperar-computador')
  const [abrindo, setAbrindo] = useState(false)
  const [entendi, setEntendi] = useState(false)
  const [indo, setIndo] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [pausadaAqui, setPausadaAqui] = useState<boolean | null>(null)
  // M156 item 4 (Luiz, 12/12/2026): ligou a nuvem por aqui, a obra confirma uma vez, como no computador.
  const [confirmar, setConfirmar] = useState(false)
  if (!nuvem) return null
  const m = nuvem.minutos ?? null
  const aberto = nuvem.aberto ?? null
  const fazer = async (a: Record<string, unknown>, recado: string) => {
    if (!acao) return
    setIndo(true); setErro('')
    try { await acao(a); setAviso(recado) } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu agora. Tente de novo.') } finally { setIndo(false) }
  }
  const voltando = nuvem.com === 'nuvem' && (nuvem.devolvendo || ligado)
  const acabando = !!m && m.sobrando < MINUTOS_ACABANDO && !aberto?.ate && !nuvem.pausada && !voltando
  const h = hora(nuvem.desde)

  return (
    <>
      {confirmar && (
        <section className="cel-cartao cel-nuvem-conf" aria-label="A nuvem está ligada nesta obra">
          <span className="cel-rotulo">CONTINUAR COM O COMPUTADOR DESLIGADO</span>
          <span className="cel-nuvem-conf__tit"><span className="cel-bolinha cel-bolinha--lima"><Icone nome="check" /></span><b>Pronto: a nuvem está ligada nesta obra</b></span>
          <span className="cel-texto">Pode desligar o computador quando quiser. Em 1 a 2 minutos a obra continua numa máquina do seu GitHub, e volta para o computador sozinha quando ele ligar de novo.</span>
          {obraParada
            ? <>
                <p className="cel-aviso" role="alert"><b>Esta obra está parada.</b> Parada, ela não anda nem no computador nem na nuvem.</p>
                {onContinuar && <button type="button" className="cel-botao" onClick={() => { setConfirmar(false); onContinuar() }}>Continuar a obra</button>}
                <button type="button" className="cel-botao cel-botao--sec" onClick={() => setConfirmar(false)}>Deixar parada</button>
              </>
            : <>
                <span className="cel-linha"><span className="cel-forte">{nuvem.com === 'nuvem' ? 'Trabalhando agora: na nuvem do seu GitHub' : 'Trabalhando agora: no computador'}</span><span className="cel-sub">{nuvem.com === 'nuvem' ? 'Volta para o computador quando ele estiver ligado' : 'A nuvem só entra quando ele desligar'}</span></span>
                <button type="button" className="cel-botao" onClick={() => setConfirmar(false)}>Entendi</button>
              </>}
        </section>
      )}
      {voltando && (
        <section className="cel-cartao cel-nuvem" role="status" aria-label="Onde a obra está trabalhando">
          <span className="cel-rotulo">● Voltando para o computador</span>
          <span className="cel-linha" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 10 }}><span className="cel-bolinha"><Icone nome="nuvem" /></span>→<span className="cel-bolinha"><Icone nome="computador" /></span></span>
          <span className="cel-forte">Seu computador ligou. A nuvem termina a etapa que estava fazendo, guarda no GitHub e entrega a obra. Leva no máximo 10 minutos.</span>
          <span className="cel-sub">Os dois nunca trabalham ao mesmo tempo. Um entrega e só então o outro pega, sempre do ponto mais novo. Assim nenhum arquivo fica desatualizado.</span>
        </section>
      )}
      {!voltando && nuvem.com === 'nuvem' && (
        <section className="cel-cartao cel-nuvem" role="status" aria-label="Onde a obra está trabalhando">
          {/* Luiz, 11/12/2026 16h15: a ênfase é a obra seguir normalmente; título em verde-limão como o "Testar a ideia". */}
          <span className="cel-rotulo" style={{ color: 'var(--lime)' }}>Obra rodando na nuvem</span>
          <span className="cel-forte">A obra segue andando normalmente</span>
          <span className="cel-sub">{h ? `Mesmo com o computador desligado, a nuvem do seu GitHub assumiu às ${h}.` : 'Mesmo com o computador desligado, a nuvem do seu GitHub assumiu.'} Você acompanha tudo daqui.</span>
          {!pronta && <Veloz />}
        </section>
      )}
      {/* Luiz, 11/12/2026 06h32 (protótipo aprovado): a obra no computador mostra onde está e a chave da nuvem. */}
      {!voltando && !pronta && nuvem.com !== 'nuvem' && (() => {
        const ligadaNuvem = !(pausadaAqui ?? !!nuvem.pausada)
        const trocar = async () => {
          if (!acao) return
          setErro('')
          try { await acao({ acao: 'jeito', jeito: ligadaNuvem ? 'computador' : 'nuvem' }); setPausadaAqui(ligadaNuvem); setConfirmar(!ligadaNuvem) } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu agora. Tente de novo.') }
        }
        return (
          <section className="cel-cartao" aria-label="Onde a obra trabalha">
            <span className="cel-rotulo">Onde a obra trabalha</span>
            {nuvem.com === 'computador' && <span className="cel-interruptor__agora"><Icone nome="computador" tamanho={16} /> Agora: no computador</span>}
            <button type="button" role="switch" aria-checked={ligadaNuvem} aria-label="Nuvem quando desligar" className="cel-interruptor" disabled={!acao} onClick={() => void trocar()}>
              <span className="cel-interruptor__txt"><span className="cel-forte">Nuvem quando desligar</span><span className="cel-interruptor__sub">{ligadaNuvem ? 'Ligada. Desligou o computador, a nuvem do seu GitHub continua.' : 'Desligada. Desligou o computador, a obra espera.'}</span></span>
              <span className={`cel-interruptor__trilho${ligadaNuvem ? ' cel-interruptor__trilho--on' : ''}`} aria-hidden="true"><i /></span>
            </button>
            {ligadaNuvem && <Veloz />}
          </section>
        )
      })()}
      {aberto && (
        <section className="cel-cartao cel-cartao--aviso cel-linha" aria-label="Código aberto" style={coluna}>
          {aberto.ate && <>
            <span className="cel-forte">O código do seu sistema está aberto até dia 1º.</span>
            <span className="cel-sub">Enquanto estiver aberto, a nuvem não gasta minutos. Fecha sozinho quando os minutos renovarem ou quando o seu computador ligar.</span>
            {acao && <button type="button" className="cel-botao cel-botao--sec" disabled={indo} onClick={() => void fazer({ acao: 'fechar' }, 'Pronto: o código voltou a ser fechado.')}>Fechar agora</button>}
          </>}
          {aberto.conferindo && <span className="cel-sub">O Atlas está conferindo que não há nenhuma senha no código antes de abrir. Leva um ou dois minutos.</span>}
          {aberto.bloqueado && <span className="cel-sub">O Atlas achou senha ou dado de cliente no código e não abriu. Assim ninguém copia o que é seu. A obra espera o computador ou os minutos renovarem.</span>}
        </section>
      )}
      {acabando && m && (
        <section className="cel-cartao cel-cartao--aviso cel-linha" aria-label="Os minutos grátis do GitHub estão acabando" style={coluna}>
          <span className="cel-linha" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 10 }}><Icone nome="relogio" /><span className="cel-forte">Os minutos grátis do GitHub estão acabando</span></span>
          <span className="cel-texto">Sobram {m.sobrando} minutos, {horasDeObra(m.sobrando) < 1 ? 'menos de 1 hora de obra' : `cerca de ${horasDeObra(m.sobrando)} h de obra`}. Eles renovam dia 1º{diasAte(m.renova, agora) ? ` (${diasAte(m.renova, agora)})` : ''}. Quando acabarem, a obra pausa sem perder nada. Como você quer seguir?</span>
          <div role="radiogroup" aria-label="Como você quer seguir" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {ESCOLHAS.map((e) => (
              <label key={e.id} className={`cel-cartao cel-item${escolha === e.id ? ' cel-cartao--sel' : ''}`}>
                <input type="radio" name="nuvem-escolha" value={e.id} checked={escolha === e.id} onChange={() => setEscolha(e.id)} />
                <span className="cel-item__txt"><span className="cel-forte">{e.nome}{'recomendado' in e && e.recomendado ? ' · Recomendado' : ''}{'risco' in e && e.risco ? ' · Tem risco' : ''}</span><span className="cel-sub">{e.sub}</span></span>
              </label>
            ))}
          </div>
          <button type="button" className="cel-botao" disabled={indo || !acao} onClick={() => { if (escolha === 'abrir') { setEntendi(false); setAbrindo(true) } else void fazer({ acao: 'escolher', escolha }, escolha === 'comprar' ? 'Combinado. Compre os minutos no GitHub; a nuvem continua trabalhando.' : 'Combinado. A obra espera, sem gastar nada.') }}>Confirmar</button>
          {escolha === 'comprar' && <a className="cel-link cel-link--centro" href="https://github.com/settings/billing" target="_blank" rel="noopener noreferrer">Abrir a cobrança do GitHub</a>}
        </section>
      )}
      {aviso && <p role="status" className="cel-sub cel-momento__nota">{aviso}</p>}
      {erro && <p role="alert" className="cel-sub cel-erro cel-momento__nota">{erro}</p>}
      {m && !nuvem.pausada && (nuvem.com === 'nuvem' || acabando) && (
        <section className="cel-cartao cel-linha" aria-label="Minutos grátis do GitHub" style={coluna}>
          <span className="cel-linha" style={{ flexDirection: 'row', justifyContent: 'space-between' }}><span className="cel-rotulo">Minutos grátis do GitHub</span><span className="cel-forte">{pctUsado(m)}% usado</span></span>
          <span className="cel-barra" role="progressbar" aria-label="Minutos do GitHub usados" aria-valuenow={pctUsado(m)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pctUsado(m)}%` }} /></span>
          <span className="cel-sub">{voltando ? 'A nuvem para de gastar assim que entregar a obra.' : textoMinutos(m)}</span>
        </section>
      )}
      {abrindo && (
        <div className="cel-folha" role="dialog" aria-label="Deixar o código do seu sistema aberto?">
          <div className="cel-folha__fundo" onClick={() => setAbrindo(false)} />
          <div className="cel-folha__in">
            <Alca onFechar={() => setAbrindo(false)} />
            <h2 className="cel-forte" style={{ fontSize: 22, margin: 0 }}>Deixar o código do seu sistema aberto?</h2>
            <div className="cel-folha__chat">
              <section className="cel-cartao cel-cartao--erro cel-linha" style={coluna}>
                <span className="cel-forte">Entenda o risco antes de decidir</span>
                <span className="cel-texto"><Icone nome="cadeado" tamanho={14} /> Enquanto estiver aberto, <b>qualquer pessoa na internet pode ver e copiar o código</b> do seu sistema, inclusive concorrentes.</span>
                <span className="cel-texto"><Icone nome="alerta" tamanho={14} /> Quem copiar <b>fica com a cópia para sempre</b>. Fechar depois não apaga o que já foi copiado.</span>
                <span className="cel-texto"><Icone nome="cadeado" tamanho={14} /> <b>Ficam protegidos:</b> senhas, chaves e os dados dos seus clientes. Eles ficam no cofre do GitHub e no seu banco, não no código.</span>
                <span className="cel-texto"><Icone nome="check" tamanho={14} /> O Atlas confere antes de abrir que não há nenhuma senha no código. Se achar, ele não abre.</span>
              </section>
              <section className="cel-cartao cel-linha" style={coluna}>
                <span className="cel-rotulo">Quando volta a fechar</span>
                <span className="cel-texto">O Atlas fecha sozinho quando os minutos renovarem (dia 1º) ou quando o seu computador ligar, o que vier primeiro. Você também pode fechar a qualquer hora por aqui.</span>
              </section>
              <label className="cel-linha" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                <input type="checkbox" checked={entendi} onChange={(e) => setEntendi(e.target.checked)} />
                <span className="cel-texto">Entendi que qualquer pessoa pode copiar o meu código enquanto estiver aberto, e que a cópia não some.</span>
              </label>
              <button type="button" className="cel-botao" disabled={!entendi || indo} onClick={() => { setAbrindo(false); void fazer({ acao: 'abrir', entendi: true }, 'Combinado. O Atlas confere as senhas e abre o código; a obra continua em seguida.') }}>Abrir até dia 1º</button>
              <button type="button" className="cel-botao cel-botao--sec" onClick={() => setAbrindo(false)}>Prefiro esperar</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/** Conta → o jeito de trabalhar (parte 9). Vale para todas as obras, na hora, mesmo com o computador desligado. */
export function JeitoNaConta({ pausada, acao }: { pausada: boolean; acao: AcaoNuvem }) {
  const [p, setP] = useState(pausada)
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const trocar = async () => {
    setErro(''); setIndo(true)
    try { await acao({ acao: 'jeito', jeito: p ? 'nuvem' : 'computador' }); setP(!p) } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu agora. Tente de novo.') } finally { setIndo(false) }
  }
  return (
    <>
      {/* Luiz (28/12/2026 21h00, print): "Aqui não dá para saber qual modo está." O cartão trocava de nome a cada toque, e o nome era o
          do OUTRO modo. Agora o nome não muda, o estado está escrito e a chave é a mesma dos avisos. */}
      <div className="cel-cartao cel-linha" style={{ flexDirection: 'row', alignItems: 'center' }} role="region" aria-label="Nuvem quando desligar">
        <span className={`cel-bolinha${p ? ' cel-bolinha--neutra' : ''}`}><Icone nome="nuvem" /></span>
        <span className="cel-item__txt">
          <span className="cel-forte">Nuvem quando desligar</span>
          <span className={`cel-estado${p ? '' : ' cel-estado--on'}`}>{p ? 'Desligada' : 'Ligada'}</span>
          <span className="cel-sub">{p ? 'Desligou o computador, a obra espera ele ligar de novo.' : 'Desligou o computador, a obra continua na nuvem do seu GitHub.'}</span>
        </span>
        <button type="button" role="switch" aria-checked={!p} aria-label="Nuvem quando desligar" className={`cel-chave${p ? '' : ' cel-chave--on'}`} disabled={indo} onClick={() => void trocar()}><i /></button>
      </div>
      {erro && <p role="alert" className="cel-sub cel-erro">{erro}</p>}
    </>
  )
}
