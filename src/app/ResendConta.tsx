// Resend, o carteiro (Luiz, 28/11/2026, protótipo aprovado telas 2 e 3): a 4ª conta, opcional, na tela das contas. Liga a chave,
// escolhe o domínio e mostra os registros de DNS que o próprio Resend pede, conferindo sozinho de minuto em minuto. Verificado, o
// Atlas liga os e-mails dos sistemas publicados (no processo principal).
import { useEffect, useState } from 'react'
import { Botao, Icone } from '../ui'
import type { PonteResend, SituacaoResend } from './ponte-resend'
import { DominioDosEmails } from './DominioDosEmails'
import type { Retangulo } from './ponte-navegador'
import './resend.css'

interface Props {
  ponte: PonteResend
  /** Onde abrir o site do Resend ao lado (o mesmo painel das outras contas). */
  onde?: () => Retangulo
  /** De quanto em quanto tempo o Atlas confere o domínio (padrão: 1 minuto). */
  sondagemMs?: number
  /** De quanto em quanto tempo procura a compra na Vercel (testes). */
  sondagemCompraMs?: number
  /** 'passo': dentro da trilha das contas, no mesmo jeito dos outros passos (Luiz, 29/11/2026). 'linha': a linha da tela de religar. */
  modo?: 'linha' | 'passo'
  /** Avisa quando a ação passou para o site ao lado (a tela acende a borda dele). */
  onNoSite?: (sim: boolean) => void
}

const AVISO_CHAVE: Record<string, string> = {
  formato: 'Essa não parece a chave. A chave do Resend começa com re_. Copie de novo pelo botão de copiar do site.',
  recusada: 'O Resend não aceitou esta chave. Crie outra no site (Create API Key) e cole de novo.',
  'sem-permissao': 'Essa chave só manda e-mail. Crie outra com a permissão "Full access" (acesso completo) e cole de novo.',
  'sem-internet': 'Não consegui falar com o Resend agora para conferir a chave. Confira a internet e toque em Pronto de novo.',
}
const PROVEDORES: { id: string; nome: string; como: string }[] = [
  { id: 'registro', nome: 'Registro.br', como: 'Entre em registro.br, abra o seu domínio → Editar zona → Nova entrada, uma para cada linha abaixo.' },
  { id: 'godaddy', nome: 'GoDaddy', como: 'Entre na GoDaddy, abra Meus produtos → DNS do domínio → Adicionar registro, uma para cada linha abaixo.' },
  { id: 'hostinger', nome: 'Hostinger', como: 'Entre na Hostinger, abra Domínios → DNS / Nameservers → Adicionar registro, uma para cada linha abaixo.' },
  { id: 'cloudflare', nome: 'Cloudflare', como: 'Entre na Cloudflare, abra o domínio → DNS → Add record, uma para cada linha abaixo (deixe a nuvem cinza).' },
  { id: 'outro', nome: 'Outro', como: 'No site onde você comprou o domínio, procure "DNS" ou "Zona DNS" e adicione cada linha abaixo.' },
]
const copiar = (t: string) => { try { void navigator.clipboard?.writeText(t) } catch { /* sem área de transferência */ } }

export function ResendConta({ ponte, onde, sondagemMs = 60_000, sondagemCompraMs, modo = 'linha', onNoSite }: Props) {
  const [s, setS] = useState<SituacaoResend | null>(null)
  const [aberto, setAberto] = useState(false)
  const [chave, setChave] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [prov, setProv] = useState('registro')

  useEffect(() => { let vivo = true; ponte.situacao().then((x) => { if (vivo) setS(x) }, () => {}); return () => { vivo = false } }, [ponte])
  // Domínio esperando: confere sozinho (o processo principal também confere, mesmo com esta tela fechada).
  useEffect(() => {
    if (!s || !s.ligado || s.estado !== 'esperando' || !sondagemMs) return
    const id = setInterval(() => { ponte.conferir().then(setS, () => {}) }, sondagemMs)
    return () => clearInterval(id)
  }, [s, ponte, sondagemMs])

  const noSite = aberto && !!s && !s.ligado
  useEffect(() => { onNoSite?.(noSite) }, [noSite, onNoSite])
  if (!s) return null
  const ligar = () => { setAberto(true); setAviso(''); if (ponte.abrirChaves && onde) void ponte.abrirChaves(onde()).catch(() => {}) }
  const enviarChave = async () => {
    setOcupado(true); setAviso('')
    try {
      const r = await ponte.guardarChave(chave)
      if (r.ok) { setChave(''); setS(await ponte.situacao()) } else setAviso(AVISO_CHAVE[r.motivo] ?? AVISO_CHAVE['sem-internet'])
    } catch { setAviso(AVISO_CHAVE['sem-internet']) } finally { setOcupado(false) }
  }
  const conferirAgora = async () => { setOcupado(true); try { setS(await ponte.conferir()) } catch { /* tenta no próximo minuto */ } finally { setOcupado(false) } }

  const verificado = s.ligado && s.estado === 'verificado'
  const sub = verificado ? `E-mails saindo de ${s.remetente}` : s.ligado ? (s.dominio ? `Esperando o domínio ${s.dominio} confirmar` : 'Ligado · falta o seu domínio') : 'Opcional · recomendada'
  return (
    <div className={modo === 'passo' ? 'at-rs at-rs--passo' : `at-ligar__linha at-rs${aberto || (s.ligado && !verificado) ? ' at-ligar__linha--ativa' : ''}`} aria-label="Resend, o carteiro" role="group">
      {modo === 'passo' ? (
        <div className="at-claude__prog"><span className="at-claude__prog-n">{verificado ? 'PRONTO' : !s.ligado ? 'PASSO 1 DE 2 · CRIAR E LIGAR' : 'PASSO 2 DE 2 · O SEU DOMÍNIO'}</span><span className="at-contas__selo at-contas__selo--voce">VOCÊ</span></div>
      ) : (
      <div className="at-ligar__topo">
        <span className={`at-ligar__bola at-ligar__bola--${verificado ? 'ligado' : s.ligado ? 'esperando' : 'pendente'}`} aria-hidden="true">{verificado ? <Icone nome="check" tamanho={16} /> : s.ligado ? '…' : '○'}</span>
        <div className="at-ligar__nome">
          <b>Resend <span>· o carteiro</span></b>
          <span className={verificado ? 'at-ligar__ok' : s.ligado ? 'at-ligar__sub' : 'at-rs__opc'}>{sub}</span>
        </div>
        {!s.ligado && !aberto && <Botao variante="secundario" className="at-contas__chama" onClick={ligar} aria-label="Ligar o Resend">Ligar →</Botao>}
      </div>
      )}

      {modo === 'passo' && !s.ligado && !aberto && <>
        <span className="at-claude__faca">O Resend é o carteiro: manda os e-mails do seu sistema (senha, convites e avisos) para qualquer pessoa.</span>
        <span className="at-ativ__txt">Opcional e recomendado. Grátis até 100 e-mails por dia.</span>
        <Botao className="at-contas__chama" onClick={ligar} aria-label="Ligar o Resend">Criar e ligar o Resend →</Botao>
      </>}
      {modo === 'linha' && !s.ligado && !aberto && <span className="at-rs__por">Manda os e-mails do seu sistema para qualquer pessoa: senha, convites e avisos. Grátis até 100 e-mails por dia. Sem ele, o sistema só manda e-mail para quem é da sua equipe no Supabase.</span>}

      {!s.ligado && aberto && (
        <div className="at-ligar__caixa">
          <span className="at-rs__passo">LIGAR O RESEND · 1 DE 2</span>
          <span>No site ao lado, entre (ou crie uma conta grátis), abra <b>API Keys</b>, clique em <b>Create API Key</b>, escreva <b>Atlas</b> no nome, escolha <b>Full access</b> e copie a chave. Depois cole aqui.</span>
          <span className="at-ligar__trad"><b>Full access</b> quer dizer <b>"acesso completo"</b>: o Atlas precisa dele para cadastrar o seu domínio.</span>
          <div className="at-ligar__campo">
            <label htmlFor="chave-resend" className="at-ligar__oculto">Chave do Resend</label>
            <input id="chave-resend" type="password" autoComplete="off" spellCheck={false} placeholder="re_…" value={chave} onChange={(e) => setChave(e.target.value)} />
            <Botao onClick={() => void enviarChave()} disabled={!chave.trim() || ocupado}>{ocupado ? 'Conferindo…' : 'Pronto'}</Botao>
          </div>
          {aviso && <p className="at-ativ__erro" role="alert">{aviso}</p>}
          <span className="at-ativ__txt">A chave fica guardada no cofre deste computador, nunca num arquivo. O Atlas nunca vê a sua senha do Resend.</span>
        </div>
      )}

      {s.ligado && !s.dominio && <DominioDosEmails ponte={ponte} onde={onde} onSituacao={setS} sondagemCompraMs={sondagemCompraMs} />}

      {s.ligado && s.dominio && !verificado && s.pelaVercel && (
        <div className="at-ligar__caixa">
          <span className="at-rs__passo">VERIFICAR {s.dominio.toUpperCase()}</span>
          <span>✓ O Atlas criou os registros do e-mail na sua Vercel. Você não precisa copiar nada.</span>
          <div className="at-rs__espera" role="status"><span className="at-rs__pulso" aria-hidden="true" /><span><b>Esperando o Resend confirmar.</b> O Atlas confere sozinho a cada minuto. Costuma levar alguns minutos. Pode fechar o Atlas: ele continua de onde parou.</span></div>
          <div className="at-rs__acoes"><button type="button" className="at-ativ__link" onClick={() => void conferirAgora()} disabled={ocupado}>Conferir agora</button></div>
        </div>
      )}

      {s.ligado && s.dominio && !verificado && !s.pelaVercel && (
        <div className="at-ligar__caixa">
          <span className="at-rs__passo">VERIFICAR {s.dominio.toUpperCase()}</span>
          <b>Copie estes registros para o seu domínio</b>
          <div className="at-rs__prov" role="group" aria-label="Onde está o seu domínio">
            {PROVEDORES.map((p) => <button key={p.id} type="button" aria-pressed={prov === p.id} onClick={() => setProv(p.id)}>{p.nome}</button>)}
          </div>
          <span>{PROVEDORES.find((p) => p.id === prov)?.como}</span>
          <table className="at-rs__dns">
            <thead><tr><th>TIPO</th><th>NOME</th><th>VALOR</th><th /><th>SITUAÇÃO</th></tr></thead>
            <tbody>
              {s.registros.map((r, i) => (
                <tr key={`${r.tipo}-${r.nome}-${i}`}>
                  <td>{r.tipo}</td>
                  <td><code>{r.nome}</code></td>
                  <td><code>{r.valor}</code>{r.prioridade !== undefined && <small> prioridade {r.prioridade}</small>}</td>
                  <td><button type="button" className="at-rs__copiar" onClick={() => copiar(r.valor)} aria-label={`Copiar o valor ${r.tipo} ${r.nome}`}>Copiar</button></td>
                  <td><span className={`at-rs__st at-rs__st--${r.estado}`}>{r.estado === 'ok' ? 'OK' : r.estado === 'falhou' ? 'CONFERIR' : 'ESPERANDO'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="at-rs__espera" role="status"><span className="at-rs__pulso" aria-hidden="true" /><span><b>{s.estado === 'falhou' ? 'O Resend ainda não achou os registros.' : 'Esperando o domínio confirmar.'}</b> O Atlas confere sozinho a cada minuto. Costuma levar de 5 minutos a algumas horas. Pode fechar o Atlas: ele continua de onde parou.</span></div>
          <div className="at-rs__acoes">
            {ponte.abrirSite && onde && prov === 'registro' && <button type="button" className="at-ativ__link" onClick={() => void ponte.abrirSite!('registro', onde()).catch(() => {})}>Abrir o Registro.br ao lado</button>}
            <button type="button" className="at-ativ__link" onClick={() => void conferirAgora()} disabled={ocupado}>Conferir agora</button>
          </div>
        </div>
      )}

      {verificado && <span className="at-rs__por">Pronto: os e-mails dos seus sistemas saem de <b>{s.remetente}</b>. “Esqueci minha senha”, convites e avisos chegam para qualquer pessoa, até 100 por dia no plano grátis.</span>}
    </div>
  )
}
