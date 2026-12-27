// "Esta mudança precisa de um serviço de fora" (Luiz, 26/12/2026 20h21, caso do FIO; protótipo aprovado às 20h58): diz para que serve,
// quanto deve custar e o que falta, ANTES de construir. A chave é colada aqui, guardada no Supabase da própria obra e testada na hora.
// O mesmo cartão serve ao computador e ao celular (lá a chave vai trancada e o resultado chega pelo próximo recado do computador).
import { useId, useState } from 'react'
import type { ServicoFora } from './ponte-posobra'
import { textoDaObra } from './ponte-cota'
import { textoDoResultado, type TextoChave } from './servico-textos'
import './servico-fora.css'

export interface AcoesServico {
  /** Guarda e testa. Devolve o que dizer; null = ainda sem resposta (celular). */
  guardar(id: string, chave: string): Promise<TextoChave | null>
  retestar(id: string): Promise<TextoChave | null>
  abrir(id: string, destino: 'chaves' | 'saldo'): void
  ligarFly(): void
  depois?(): void
}

function Servico({ s, acoes, ocupado, principal }: { s: ServicoFora; acoes: AcoesServico; ocupado: boolean; principal: boolean }) {
  const id = useId()
  const [chave, setChave] = useState('')
  const [colando, setColando] = useState(false)
  const [indo, setIndo] = useState(false)
  const [resposta, setResposta] = useState<TextoChave | null>(null)
  const fazer = async (f: () => Promise<TextoChave | null>) => {
    setIndo(true)
    try { const r = await f(); setResposta(r); if (r?.certo) { setChave(''); setColando(false) } } finally { setIndo(false) }
  }
  const nome = textoDaObra(s.nome, 60)
  const res = resposta ?? (s.teste && s.teste.resultado !== 'ok' && s.teste.resultado !== 'sem-teste' ? textoDoResultado(s.teste.resultado) : null)
  const travado = ocupado || indo
  // Um botão em destaque só: sem saldo, é o do saldo.
  const noSaldo = res?.botao === 'saldo'
  const ok = principal && !noSaldo ? 'at-sf__ok' : undefined
  const guardar = <button type="button" className={ok} disabled={travado} onClick={() => void fazer(() => acoes.guardar(s.id, chave))}>{indo ? 'Guardando e testando…' : 'Guardar e testar'}</button>
  return (
    <div className="at-sf__um" role="group" aria-label={nome}>
      <span><b>{nome}</b>: {textoDaObra(s.para, 120)}.</span>
      {s.custo && <span><span className="at-sf__custo">{`R$ ${s.custo.reais} por mês`}</span><br /><span className="at-sf__menor">Estimativa: {textoDaObra(s.custo.premissa, 80)}. {textoDaObra(s.aParte, 160)}</span></span>}
      {res && (
        <div className={`at-sf__res${res.certo ? ' at-sf__res--certo' : ''}`} role={res.certo ? 'status' : 'alert'}>
          <b>{res.titulo}</b><span>{res.fazer}</span>
          <div className="at-sf__acoes">
            {noSaldo && <button type="button" className={principal ? 'at-sf__ok' : undefined} onClick={() => acoes.abrir(s.id, 'saldo')}>Abrir a página do saldo</button>}
            {res.botao === 'chaves' && <button type="button" onClick={() => acoes.abrir(s.id, 'chaves')}>Criar outra chave</button>}
            {(noSaldo || res.botao === 'testar') && <button type="button" disabled={travado} onClick={() => void fazer(() => acoes.retestar(s.id))}>{indo ? 'Testando…' : 'Testar de novo'}</button>}
          </div>
        </div>
      )}
      {s.id === 'fly'
        ? <div className="at-sf__acoes"><button type="button" className={ok} disabled={travado} onClick={acoes.ligarFly}>Ligar o Fly.io</button></div>
        : colando ? (
          <>
            <label className="at-sf__campo" htmlFor={id}>{`Chave: ${nome}`}
              <input id={id} type="password" autoComplete="off" spellCheck={false} value={chave} disabled={travado} onChange={(e) => { setChave(e.target.value); setResposta(null) }} />
            </label>
            <span className="at-sf__menor">{s.comeca && s.id !== 'zapi' ? `Ela começa com ${s.comeca}. ` : ''}Nunca mande a chave por WhatsApp, e-mail ou print: quem tem a chave gasta o seu saldo.</span>
            <div className="at-sf__acoes">{guardar}<button type="button" className="at-sf__link" onClick={() => acoes.abrir(s.id, 'chaves')}>Criar a chave no site</button></div>
          </>
        ) : <div className="at-sf__acoes"><button type="button" className={ok} disabled={travado} onClick={() => setColando(true)}>Já tenho a chave</button><button type="button" disabled={travado} onClick={() => { acoes.abrir(s.id, 'chaves'); setColando(true) }}>Criar a chave no site</button></div>}
    </div>
  )
}

export function CartaoServico({ servicos, acoes, ocupado = false, lembrete = false }: { servicos: readonly ServicoFora[]; acoes: AcoesServico; ocupado?: boolean; /** Ficou para depois: a mudança já foi para a obra. */ lembrete?: boolean }) {
  const falta = servicos.filter((s) => s.situacao === 'falta')
  return (
    <section className="at-sf" aria-label={lembrete ? 'Falta ligar um serviço de fora' : 'Esta mudança precisa de um serviço de fora'}>
      <h3>{lembrete ? 'Falta ligar um serviço de fora' : falta.length > 1 ? `Esta mudança precisa de ${falta.length} serviços de fora` : 'Esta mudança precisa de um serviço de fora'}</h3>
      {falta.map((s, i) => <Servico key={s.id} s={s} acoes={acoes} ocupado={ocupado} principal={i === 0} />)}
      <p className="at-sf__menor">{lembrete ? 'Você deixou para depois. Enquanto faltar, essa parte do sistema não funciona.' : 'Quando estiver tudo ligado, o Atlas começa a construir sozinho.'}</p>
      {acoes.depois && !lembrete && <div className="at-sf__acoes"><button type="button" className="at-sf__link" disabled={ocupado} onClick={acoes.depois}>Construir e configurar depois</button></div>}
    </section>
  )
}

/** Uma linha junto do desenho: o que vai ser preciso, antes de aprovar. */
export function linhaDosServicos(servicos: readonly ServicoFora[] | undefined): { nomes: string; reais: number } | null {
  const f = (servicos ?? []).filter((s) => s.situacao === 'falta')
  return f.length ? { nomes: f.map((s) => textoDaObra(s.nome, 60)).join(', '), reais: f.reduce((t, s) => t + (s.custo?.reais ?? 0), 0) } : null
}
