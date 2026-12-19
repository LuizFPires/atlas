// Início do representante (Luiz, 13/12/2026, ideias 1 e 5 das referências de CRM): "Para fazer hoje" — reuniões, retornos,
// clientes atrasados ou parados e leads esquecidos numa lista só, com a ação ali mesmo — e a agenda de hoje ao lado.
// O que ele marca como feito fica guardado no aparelho naquele dia; num lead, "feito" também vai para o histórico dele.
import { useEffect, useMemo, useState } from 'react'
import { Icone, type NomeIcone } from '../ui/Icone'
import type { ConversaRep } from './representante-agenda'
import type { PainelDoRepresentante, RepresentanteApi } from './representante-api'
import { enriquecerLeads, tarefasDoDia, type Tarefa, type TipoTarefa } from './representante-carteira'
import { useCrm } from './RepresentanteCrm'
import { noIdioma } from './representante-modelos'

const primeiro = (nome: string) => nome.trim().split(/\s+/)[0]
const hojeBrasilia = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
const chave = (dia: string) => `atlas.representante.feitas.${dia}`
const lerFeitas = (dia: string): Set<string> => { try { const v = JSON.parse(localStorage.getItem(chave(dia)) ?? '[]'); return new Set(Array.isArray(v) ? v.map(String) : []) } catch { return new Set() } }
const guardarFeitas = (dia: string, s: Set<string>) => { try { localStorage.setItem(chave(dia), JSON.stringify([...s])) } catch { /* vale só agora */ } }
const zap = (tel: string | null | undefined, texto: string) => { const n = (tel ?? '').replace(/\D/g, ''); return n.length >= 10 ? `https://wa.me/${n.length <= 11 ? `55${n}` : n}?text=${encodeURIComponent(texto)}` : null }
const mail = (para: string | null | undefined, assunto: string, texto: string) => (para ? `mailto:${para}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}` : null)

const TIPO: Record<TipoTarefa, { icone: NomeIcone; classe: string; rotulo: string }> = {
  reuniao: { icone: 'calendario', classe: 'hj-t--az', rotulo: 'Reunião' },
  retorno: { icone: 'relogio', classe: 'hj-t--av', rotulo: 'Retorno' },
  atrasado: { icone: 'moeda', classe: 'hj-t--vm', rotulo: 'Pagamento' },
  parado: { icone: 'alerta', classe: 'hj-t--av', rotulo: 'Cliente parado' },
  esquecido: { icone: 'atendente', classe: 'hj-t--cz', rotulo: 'Sem contato' },
}

function acoes(t: Tarefa): Array<{ href: string; texto: string; icone: NomeIcone }> {
  const p = primeiro(t.nome)
  const lista: Array<{ href: string | null; texto: string; icone: NomeIcone }> =
    t.tipo === 'reuniao' ? [{ href: zap(t.telefone, noIdioma(`Oi, ${p}! Tudo certo para a nossa conversa de hoje?`, `Hi, ${p}! Are we all set for our call today?`)), texto: 'Confirmar', icone: 'whatsapp' }]
      : t.tipo === 'atrasado' ? [{ href: mail(t.email, noIdioma('Seu pagamento do Atlas', 'Your Atlas payment'), noIdioma(`Oi, ${p}! Tudo bem? Vi que o pagamento do Atlas deste mês ainda não entrou. Se precisar de ajuda para acertar, me chama.`, `Hi, ${p}! How are you? I saw this month's Atlas payment hasn't come through yet. If you need help sorting it out, just message me.`)), texto: 'Lembrar', icone: 'email' }]
        : t.tipo === 'parado' ? [{ href: mail(t.email, noIdioma('Posso te ajudar com o Atlas?', 'Can I help you with Atlas?'), noIdioma(`Oi, ${p}! Tudo bem? Faz uns dias que você não mexe no Atlas. Posso te ajudar em alguma coisa? Se quiser, marcamos 15 minutos.`, `Hi, ${p}! How are you? It's been a few days since you used Atlas. Can I help with anything? If you like, we can book 15 minutes.`)), texto: 'Oferecer ajuda', icone: 'atendente' }]
          : [{ href: zap(t.telefone, noIdioma(`Oi, ${p}! Tudo bem?`, `Hi, ${p}! How are you?`)), texto: 'WhatsApp', icone: 'whatsapp' }, { href: mail(t.email, 'Atlas', noIdioma(`Oi, ${p}! Tudo bem?`, `Hi, ${p}! How are you?`)), texto: 'E-mail', icone: 'email' }]
  return lista.filter((a): a is { href: string; texto: string; icone: NomeIcone } => !!a.href)
}

export function Hoje({ api, p, podeMexer, onAgenda }: { api: RepresentanteApi; p: PainelDoRepresentante | null; podeMexer: boolean; onAgenda: () => void }) {
  const { crm } = useCrm(api)
  const [reunioes, setReunioes] = useState<ConversaRep[] | null>(null)
  const dia = hojeBrasilia()
  const [feitas, setFeitas] = useState<Set<string>>(() => lerFeitas(dia))
  useEffect(() => {
    let vivo = true
    api.agenda().then((r) => { if (vivo) setReunioes(r.ok ? r.proximas : []) })
    return () => { vivo = false }
  }, [api])
  const tarefas = useMemo(() => (crm && reunioes ? tarefasDoDia({ leads: enriquecerLeads(crm.contatos, crm.negocios, reunioes), clientes: p?.clientes ?? [], reunioes }) : null), [crm, reunioes, p])
  const marcar = (t: Tarefa) => {
    const n = new Set(feitas)
    if (n.has(t.id)) n.delete(t.id)
    else {
      n.add(t.id)
      // Num lead, "feito" também entra no histórico dele (e o "sem contato" zera em todos os aparelhos).
      if (podeMexer && t.contatoId) void api.criarAtividade({ contato_id: t.contatoId, tipo: 'nota', descricao: `Feito pela lista do dia: ${t.titulo}.` })
    }
    setFeitas(n); guardarFeitas(dia, n)
  }
  const ordem = tarefas ? [...tarefas.filter((t) => !feitas.has(t.id)), ...tarefas.filter((t) => feitas.has(t.id))] : []
  const prontas = tarefas ? tarefas.filter((t) => feitas.has(t.id)).length : 0
  const deHoje = (reunioes ?? []).filter((r) => r.dia === dia)
  const proximas = (reunioes ?? []).filter((r) => r.dia > dia).slice(0, 4)
  return (
    <div className="hj">
      <section className="ad-card hj-tarefas" aria-label="Para fazer hoje">
        <div className="rc-cab"><b className="hj-tit">Para fazer hoje</b>{tarefas && tarefas.length > 0 && <span className="ad-mute2">{`${prontas} de ${tarefas.length} feitas`}</span>}</div>
        {tarefas && tarefas.length > 0 && <div className="rc-trilho" aria-hidden="true"><i style={{ width: `${(prontas / tarefas.length) * 100}%` }} /></div>}
        {!tarefas && <p role="status" className="ad-mute">Montando a sua lista…</p>}
        {tarefas?.length === 0 && <p className="ad-mute">Nada pendente para hoje. Bom momento para chamar um lead novo ou mandar o seu link.</p>}
        <ul className="hj-lista">
          {ordem.map((t) => {
            const feita = feitas.has(t.id)
            const tipo = TIPO[t.tipo]
            return (
              <li key={t.id} className={`hj-item ${feita ? 'hj-item--feita' : ''}`}>
                <button type="button" role="checkbox" aria-checked={feita} className="hj-check" aria-label={`${feita ? 'Desmarcar' : 'Marcar como feito'}: ${t.titulo}`} onClick={() => marcar(t)}>{feita && <Icone nome="check" tamanho={14} />}</button>
                <span className={`hj-ico ${tipo.classe}`} aria-hidden="true"><Icone nome={tipo.icone} tamanho={16} /></span>
                <span className="hj-txt"><span className="hj-tipo">{tipo.rotulo}</span><b>{t.titulo}</b></span>
                {!feita && (
                  <span className="hj-acoes">
                    {t.tipo === 'reuniao' && <button type="button" className="cr-acao cr-acao--texto" onClick={onAgenda}><Icone nome="calendario" tamanho={14} /><span>Abrir</span></button>}
                    {acoes(t).map((a) => <a key={a.texto} className="cr-acao cr-acao--texto" href={a.href} target={a.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" aria-label={`${a.texto}: ${t.nome}`}><Icone nome={a.icone} tamanho={14} /><span>{a.texto}</span></a>)}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
        <p className="ad-mute2">A lista se monta sozinha com a sua agenda, o funil e a carteira. O que você marca fica guardado neste aparelho hoje; num lead, vai também para o histórico dele.</p>
      </section>
      <section className="ad-card hj-agenda" aria-label="Agenda de hoje">
        <div className="rc-cab"><b className="hj-tit">Agenda de hoje</b><button type="button" className="ad-link" onClick={onAgenda}>Ver a agenda</button></div>
        {!reunioes && <p role="status" className="ad-mute">Carregando…</p>}
        {reunioes && deHoje.length === 0 && <p className="ad-mute">Nenhuma reunião hoje.</p>}
        <ul className="hj-ag">{deHoje.map((r) => <li key={r.id}><span className="hj-hora ad-num">{r.hora}</span><span><b>{r.nome}</b><span className="ad-mute2">{[r.cidade, r.uf].filter(Boolean).join('/') || 'conversa por vídeo'}</span></span></li>)}</ul>
        {proximas.length > 0 && <><span className="ad-rotulo">PRÓXIMAS</span><ul className="hj-ag hj-ag--prox">{proximas.map((r) => <li key={r.id}><span className="hj-hora ad-num">{`${r.semana_dia} ${r.hora}`}</span><span><b>{r.nome}</b></span></li>)}</ul></>}
      </section>
    </div>
  )
}
