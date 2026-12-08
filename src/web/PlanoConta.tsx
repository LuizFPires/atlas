// M81 (Luiz, 30/11/2026): trocar de plano por dentro do Atlas, no "Minha conta" (abre no computador e no celular).
// Subir vale na hora e cobra só a diferença. Descer vale no fim do período já pago, sem devolução; se o plano novo tiver
// menos computadores do que os ligados, o dono escolhe aqui quais desligam no dia.
import { useState } from 'react'
import { AVISO_EMAIL } from '../ui/aviso-email'
import { CampoFalado, Icone } from '../ui'
import type { Ciclo, ContaPortal, NomePlano, PortalApi, PreviaTroca } from './portal-api'
import { dinheiro as dinheiroSolto, MENSAL, oQueDeixaDeTer, PLANOS, valorAnual } from './planos'

export const NOME: Record<NomePlano, string> = { start: 'Start', team: 'Team', master: 'Master' }
const COMPUTADORES: Record<NomePlano, number> = { start: 1, team: 2, master: 4 }
const PARA: Record<NomePlano, string> = { start: 'usar na sua empresa', team: 'começar a vender', master: 'o Atlas completo' }
/** Valor sem quebrar "R$" do número no celular. */
const dinheiro = (v: number) => dinheiroSolto(v).replace(' ', '\u00a0')
const dia = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '')
const valor = (p: NomePlano, c: Ciclo) => (c === 'anual' ? valorAnual(p) : MENSAL[p])
const porCiclo = (c: Ciclo) => (c === 'anual' ? '/ano' : '/mês')
const pcs = (n: number) => `${n} ${n === 1 ? 'computador' : 'computadores'}`

/** Cartão "Seu plano": o plano de hoje, a troca marcada e o botão de trocar. */
export function PlanoConta({ api, conta, recarregar }: { api: PortalApi; conta: ContaPortal; recarregar: () => Promise<void> }) {
  const p = conta.plano
  const [abrir, setAbrir] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState('')
  if (!p) return null

  const manter = async () => {
    if (!api.desfazerTrocaPlano) return
    setErro(''); setOcupado(true)
    const r = await api.desfazerTrocaPlano()
    setOcupado(false)
    if (!r.ok) return setErro(r.mensagem)
    setFeito(`Pronto: você continua no ${NOME[p.plano]}.`)
    void recarregar()
  }

  return (
    <section className="p-card" aria-labelledby="p-pl">
      <span className="v-mono p-rotulo" id="p-pl">Seu plano</span>
      <div className="p-plano-hoje">
        <b>{NOME[p.plano]}</b>
        <span className="c-mute">{p.ciclo === 'anual' ? 'Anual' : 'Mensal'} · <b className="p-forte">{dinheiro(p.valor)}{porCiclo(p.ciclo)}</b> · até {pcs(p.computadores)}</span>
      </div>
      {p.pendente && (
        <div className="p-liberada" role="status">
          <span>No dia <strong>{dia(p.pendente.em)}</strong> o plano muda para o <b>{NOME[p.pendente.plano]} {p.pendente.ciclo}</b>. Até lá, tudo continua como está.</span>
          {p.pendente.desligar > 0 && <span className="c-mute">Nesse dia, {p.pendente.desligar === 1 ? '1 computador desliga' : `${p.pendente.desligar} computadores desligam`}, como você escolheu.</span>}
          <button type="button" className="p-link" disabled={ocupado} onClick={manter}>Manter o plano de hoje</button>
        </div>
      )}
      {feito && <p className="p-liberada" role="status">{feito}</p>}
      {p.pode_trocar && !abrir && api.trocarPlano && (
        <button type="button" className="p-botao p-botao--inicio" onClick={() => { setAbrir(true); setFeito(''); setErro('') }}>Trocar de plano</button>
      )}
      {!p.pode_trocar && conta.licenca.status !== 'ativa' && conta.licenca.status !== 'cancelada' && (
        <span className="c-mute">Coloque o pagamento em dia para poder trocar de plano.</span>
      )}
      {abrir && (
        <EscolherPlano
          api={api}
          conta={conta}
          onFechar={() => setAbrir(false)}
          onFeito={(msg) => { setAbrir(false); setFeito(msg); void recarregar() }}
        />
      )}
      {erro && <span role="alert" className="v-erro">{erro}</span>}
    </section>
  )
}

function EscolherPlano({ api, conta, onFechar, onFeito }: { api: PortalApi; conta: ContaPortal; onFechar: () => void; onFeito: (msg: string) => void }) {
  const hoje = conta.plano!
  const [ciclo, setCiclo] = useState<Ciclo>(hoje.ciclo)
  const [plano, setPlano] = useState<NomePlano | null>(null)
  const [previa, setPrevia] = useState<PreviaTroca | null>(null)
  const [desligar, setDesligar] = useState<string[]>([])
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const lista = conta.computadores ?? []

  const escolher = async (pl: NomePlano, c: Ciclo) => {
    setPlano(pl); setCiclo(c); setPrevia(null); setDesligar([]); setErro('')
    if (pl === hoje.plano && c === hoje.ciclo) return
    if (!api.previaPlano) return
    setOcupado(true)
    const r = await api.previaPlano(pl, c)
    setOcupado(false)
    if (!r.ok) return setErro(r.mensagem)
    setPrevia(r as unknown as PreviaTroca)
  }
  const confirmar = async () => {
    if (!plano || !api.trocarPlano) return
    setErro(''); setOcupado(true)
    const r = await api.trocarPlano(plano, ciclo, desligar)
    setOcupado(false)
    if (!r.ok) return setErro(r.mensagem)
    onFeito(r.direcao === 'descer'
      ? `Combinado. No dia ${dia(r.muda_em)} o plano muda para o ${NOME[plano]} ${ciclo}. Até lá, tudo continua como está.`
      : `Pronto: você já está no ${NOME[plano]} ${ciclo}. Tudo o que você já fez continua igual.`)
  }

  const precisa = previa?.direcao === 'descer' ? previa.desligar_quantos : 0
  const falta = Math.max(0, precisa - desligar.length)
  const marcar = (id: string) => setDesligar((d) => (d.includes(id) ? d.filter((x) => x !== id) : d.length < precisa ? [...d, id] : d))

  return (
    <div className="p-trocar-plano">
      <div className="p-ciclos" role="radiogroup" aria-label="Como pagar">
        {(['mensal', 'anual'] as Ciclo[]).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={ciclo === c} className={`p-ciclo${ciclo === c ? ' p-ciclo--sel' : ''}`} onClick={() => (plano ? escolher(plano, c) : setCiclo(c))}>
            {c === 'mensal' ? 'Mensal' : <>Anual <span className="p-ciclo-selo">−20%</span></>}
          </button>
        ))}
      </div>
      <div className="p-planos" role="radiogroup" aria-label="Plano">
        {PLANOS.map((pl) => {
          const atual = pl === hoje.plano && ciclo === hoje.ciclo
          return (
            <button key={pl} type="button" role="radio" aria-checked={plano === pl} className={`p-opcao${plano === pl ? ' p-opcao--sel' : ''}`} onClick={() => escolher(pl, ciclo)}>
              <span className="p-opcao-nome">{NOME[pl]}{atual && <span className="p-opcao-hoje">seu plano</span>}</span>
              <b>{dinheiro(valor(pl, ciclo))}{porCiclo(ciclo)}</b>
              <span className="c-mute">{PARA[pl]} · até {pcs(COMPUTADORES[pl])}</span>
            </button>
          )
        })}
      </div>

      {plano && plano === hoje.plano && ciclo === hoje.ciclo && <span className="c-mute" role="status">Esse já é o seu plano.</span>}
      {ocupado && !previa && <span className="c-mute" role="status">Um instante…</span>}

      {previa?.direcao === 'subir' && plano && (
        <div className="p-confirma p-confirma--ok" role="alertdialog" aria-label="Confirmar a troca de plano">
          <b>Muda agora para o {NOME[plano]} {ciclo}.</b>
          <span className="c-mute">
            {previa.cobra_agora !== null
              ? <>Hoje cobramos só a diferença dos dias que faltam: <b className="p-forte">{dinheiro(previa.cobra_agora)}</b>, no mesmo cartão.</>
              : <>Hoje cobramos só a diferença dos dias que faltam, no mesmo cartão.</>}
            {' '}Depois, {dinheiro(previa.valor)}{porCiclo(ciclo)}.
          </span>
          <div className="p-linha">
            <button type="button" className="v-acao v-acao--pequeno" disabled={ocupado} onClick={confirmar}>{ocupado ? 'Um instante…' : 'Confirmar e pagar a diferença'}</button>
            <button type="button" className="p-link" onClick={onFechar}>Agora não</button>
          </div>
        </div>
      )}

      {previa?.direcao === 'descer' && plano && (
        <div className="p-confirma p-confirma--ok" role="alertdialog" aria-label="Confirmar a troca de plano">
          <b>Muda no dia {dia(previa.muda_em)} para o {NOME[plano]} {ciclo}.</b>
          <span className="c-mute">É o fim do período que você já pagou. Até lá você segue no {NOME[hoje.plano]}, sem devolução da diferença. Depois, {dinheiro(previa.valor)}{porCiclo(ciclo)}.</span>
          {oQueDeixaDeTer(hoje.plano, plano).length > 0 && (
            <ul className="p-perde" aria-label="O que deixa de ter">{oQueDeixaDeTer(hoje.plano, plano).map((x) => <li key={x}>{x}</li>)}</ul>
          )}
          <span className="c-mute">Nada é apagado: as obras continuam suas, no seu GitHub, e o que já está no ar segue no ar. Os apps prontos que você pegou continuam seus.</span>
          {precisa > 0 && (
            <fieldset className="p-desligar">
              <legend>O {NOME[plano]} usa até {pcs(COMPUTADORES[plano])}. Escolha {precisa === 1 ? 'qual desliga' : `quais ${precisa} desligam`} nesse dia:</legend>
              {lista.map((c, i) => (
                <label key={c.id} className="p-desligar-item">
                  <input type="checkbox" checked={desligar.includes(c.id)} onChange={() => marcar(c.id)} disabled={!desligar.includes(c.id) && desligar.length >= precisa} />
                  <span>Computador {i + 1} · ativado em {dia(c.ativado_em)}</span>
                </label>
              ))}
            </fieldset>
          )}
          <div className="p-linha">
            <button type="button" className="v-acao v-acao--pequeno" disabled={ocupado || falta > 0} onClick={confirmar}>{ocupado ? 'Um instante…' : `Confirmar a mudança em ${dia(previa.muda_em)}`}</button>
            <button type="button" className="p-link" onClick={onFechar}>Agora não</button>
          </div>
          {falta > 0 && <span className="c-mute">Falta escolher {falta === 1 ? '1 computador' : `${falta} computadores`}.</span>}
        </div>
      )}

      {!previa && <button type="button" className="p-link" onClick={onFechar}>Fechar</button>}
      {erro && <span role="alert" className="v-erro">{erro}</span>}
    </div>
  )
}

/** Team e Master: cada computador ligado, com "Desligar" (código do e-mail, sem espera, quantas vezes precisar). */
export function Computadores({ api, conta, recarregar }: { api: PortalApi; conta: ContaPortal; recarregar: () => Promise<void> }) {
  const lista = conta.computadores ?? []
  const limite = conta.plano?.computadores ?? 1
  const [alvo, setAlvo] = useState<string | null>(null)
  const [codigo, setCodigo] = useState('')
  const [email, setEmail] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState('')

  const pedir = async (id: string) => {
    setErro(''); setFeito(''); setOcupado(true)
    const r = await api.pedirCodigoTroca()
    setOcupado(false)
    if (!r.ok) return setErro(r.mensagem)
    setEmail(r.enviado_para); setAlvo(id); setCodigo('')
  }
  const desligar = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!alvo) return
    setErro(''); setOcupado(true)
    const r = await api.desativarComputador(codigo, alvo)
    setOcupado(false)
    if (!r.ok) return setErro(r.mensagem)
    setAlvo(null); setCodigo(''); setFeito('Computador desligado. Ele não consegue mais começar nem retomar obras. Se havia uma obra rodando nele agora, ela pode seguir até a próxima parada. Para ligar outro, use o link de instalação do seu e-mail.')
    void recarregar()
  }
  const reenviar = async () => {
    setErro(''); setOcupado(true)
    const r = await api.reenviarAcesso()
    setOcupado(false)
    if (r.ok) setFeito(`Mandamos o link de instalação para ${r.enviado_para}. Abra no computador que você quer ligar.`)
    else setErro(r.mensagem)
  }

  return (
    <>
      <span className="c-mute p-p">O seu plano usa até {pcs(limite)} ao mesmo tempo. Ligados agora: {lista.length}.</span>
      {lista.length === 0 && <p className="c-mute p-p">Nenhum computador está com a licença agora.</p>}
      {lista.map((c, i) => (
        <div className="p-pc" key={c.id}>
          <span className="p-pc-icone"><Icone nome="computador" tamanho={26} /></span>
          <div className="p-pc-txt"><b>Computador {i + 1}</b><span className="c-mute">Ativado em {dia(c.ativado_em)}</span></div>
          {alvo !== c.id && <button type="button" className="p-botao p-pc-acao" disabled={ocupado} onClick={() => pedir(c.id)}>Desligar</button>}
          {alvo === c.id && (
            <form className="p-troca p-troca--larga" onSubmit={desligar} noValidate>
              <p className="p-p">Mandamos um código para <b>{email}</b>. Digite aqui para confirmar que é você.</p>
              <p className="aviso-email">{AVISO_EMAIL}</p>
              <CampoFalado rotulo="Código que chegou no e-mail" valor={codigo} onChange={(v) => setCodigo(v.replace(/[^\d\s]/g, ''))} placeholder="Os números do e-mail" autoComplete="one-time-code" />
              <div className="p-linha">
                <button type="submit" className="v-acao v-acao--pequeno" disabled={ocupado}>{ocupado ? 'Um instante…' : 'Desligar este computador'}</button>
                <button type="button" className="p-link" onClick={() => { setAlvo(null); setCodigo(''); setErro('') }}>Agora não</button>
              </div>
            </form>
          )}
        </div>
      ))}
      <span className="c-mute p-p">Trocou de computador, ele foi roubado ou estragou? Desligue aqui. Não precisa dele, e não há espera entre uma troca e outra.</span>
      {lista.length < limite && conta.licenca.status !== 'cancelada' && <button type="button" className="p-link" disabled={ocupado} onClick={reenviar}>Ligar outro computador: enviar o link de instalação</button>}
      {feito && <p className="p-liberada" role="status">{feito}</p>}
      {erro && <span role="alert" className="v-erro">{erro}</span>}
    </>
  )
}
