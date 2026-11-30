import { useCallback, useEffect, useState } from 'react'
import { Icone } from '../ui'
import { explicarTrava } from './explicar-trava'
import type { PonteAvisos, ResumoAvisos } from './ponte-avisos'
import './colocar-no-ar.css'
import './usar-sistema.css'

const erroDe = (e: unknown) => { const x = explicarTrava(e instanceof Error ? e.message : String(e)); return `${x.houve} ${x.fazer}` }

/** Resumo curto para o cartão de "Usando agora" (só quando a obra tem avisos). */
export function useResumoAvisos(avisos: PonteAvisos | undefined, pasta: string) {
  const [resumo, setResumo] = useState<ResumoAvisos | null>(null)
  const [erro, setErro] = useState('')
  const ler = useCallback(() => {
    if (!avisos) return
    avisos.resumo(pasta).then((r) => { setResumo(r); setErro('') }, (e) => setErro(erroDe(e)))
  }, [avisos, pasta])
  useEffect(() => { ler() }, [ler])
  return { resumo, erro, ler, setResumo }
}

/**
 * Avisos aos clientes do cliente (quadro AvisosUsar, aprovado pelo Luiz em 29/11/2026): cada aviso com liga/desliga, o horário
 * calmo, como está indo e "Mandar um teste para o meu celular". Grátis: o aviso chega como mensagem de app no celular de quem
 * usa o sistema e aceitou receber.
 */
export function AvisosDaObra({ obra, avisos, onVoltar }: { obra: { nome: string; pasta: string }; avisos: PonteAvisos; onVoltar: () => void }) {
  const { resumo, erro, setResumo } = useResumoAvisos(avisos, obra.pasta)
  const [aviso, setAviso] = useState('')
  const [testando, setTestando] = useState(false)
  const [mudando, setMudando] = useState<string | null>(null)

  const trocar = async (id: string, sim: boolean) => {
    if (!resumo?.ativo || mudando) return
    setMudando(id); setAviso('')
    try {
      await avisos.ligar(obra.pasta, id, sim)
      setResumo({ ...resumo, tipos: resumo.tipos.map((t) => (t.id === id ? { ...t, ligado: sim } : t)) })
    } catch (e) { setAviso(erroDe(e)) } finally { setMudando(null) }
  }
  const testar = async () => {
    setTestando(true); setAviso('')
    try {
      const r = await avisos.teste(obra.pasta)
      setAviso(r.enviados > 0
        ? 'Mandei um aviso de teste para o seu celular. Ele chega em alguns segundos.'
        : 'O seu celular ainda não recebe os avisos. Abra o sistema no seu celular, entre como dono e toque em Quero receber. Depois mande o teste de novo.')
    } catch (e) { setAviso(erroDe(e)) } finally { setTestando(false) }
  }

  return (
    <div className="at-avisos">
      <div className="at-avisos__cab">
        <button type="button" className="at-usar__lk" onClick={onVoltar}>← Voltar</button>
        <span className="at-noar__rot at-noar__rot--lime">USAR O SISTEMA · {obra.nome.toUpperCase()}</span>
        <h1 className="at-avisos__tit">Avisos</h1>
      </div>
      {erro && <p className="at-usar__txt" role="alert">{erro}</p>}
      {resumo === null && !erro && <p className="at-usar__txt">Lendo os avisos do sistema…</p>}
      {resumo && !resumo.ativo && (
        <div className="at-noar__card">
          <span className="at-noar__rot">AVISOS AOS SEUS CLIENTES · R$ 0 POR MÊS</span>
          <b className="at-usar__tit">{resumo.motivo === 'nao-publicada' ? 'Os avisos ligam quando o sistema for para o ar.' : 'Este sistema ainda não manda avisos.'}</b>
          <span className="at-usar__txt">{resumo.motivo === 'nao-publicada'
            ? 'Toque em Colocar no ar: o Atlas prepara os avisos no seu Supabase, sem conta nova.'
            : 'Peça em Pedir mudança, com as suas palavras (por exemplo: “mandar um lembrete um dia antes do horário”). É grátis e não precisa de conta nova.'}</span>
        </div>
      )}
      {resumo?.ativo && (
        <div className="at-avisos__grade">
          <section className="at-noar__card at-avisos__lista" aria-label="Avisos aos seus clientes">
            <div className="at-avisos__topo">
              <span className="at-avisos__bola" aria-hidden="true"><Icone nome="sino" tamanho={20} /></span>
              <span><span className="at-noar__rot at-noar__rot--lime">AVISOS AOS SEUS CLIENTES · R$ 0 POR MÊS</span><b className="at-usar__tit">Mensagens no celular de quem usa o sistema</b></span>
            </div>
            {resumo.tipos.length === 0 && <span className="at-usar__txt">O sistema ainda não tem nenhum aviso cadastrado.</span>}
            {resumo.tipos.map((t) => (
              <div key={t.id} className="at-avisos__item">
                <span><b>{t.nome}</b><span>{t.quando}</span></span>
                <button type="button" role="switch" aria-checked={t.ligado} aria-label={t.nome} className={`at-avisos__chave${t.ligado ? ' at-avisos__chave--on' : ''}`} disabled={mudando === t.id} onClick={() => void trocar(t.id, !t.ligado)}><i /></button>
              </div>
            ))}
            <span className="at-avisos__calmo"><Icone nome="lua" tamanho={16} /> Horário calmo: nenhum aviso entre 21h e 8h.</span>
            <div className="at-avisos__pe">
              <button type="button" className="at-acd__prim at-avisos__teste" onClick={() => void testar()} disabled={testando}>{testando ? 'Mandando…' : 'Mandar um teste para o meu celular'}</button>
            </div>
            {aviso && <p className="at-usar__txt" role="status">{aviso}</p>}
          </section>
          <section className="at-noar__card at-avisos__numeros" aria-label="Como está indo">
            <span className="at-noar__rot">COMO ESTÁ INDO</span>
            <div className="at-avisos__nums">
              <span><span className="at-noar__rot">ACEITARAM</span><b>{resumo.aceitaram}</b><small>de {resumo.aceitaram + resumo.pararam} que responderam</small></span>
              <span><span className="at-noar__rot">NÃO QUEREM</span><b>{resumo.pararam}</b><small>pararam de receber</small></span>
              <span><span className="at-noar__rot">HOJE</span><b>{resumo.hoje}</b><small>enviados</small></span>
              <span><span className="at-noar__rot">FALHAS HOJE</span><b>{resumo.falhas}</b><small>{resumo.falhas ? 'o Atlas tenta de novo' : 'nenhuma'}</small></span>
            </div>
            {resumo.iphone > 0 && (
              <div className="at-avisos__iphone"><span className="at-noar__rot at-noar__rot--lime">NO IPHONE</span><span>{resumo.iphone === 1 ? '1 cliente de iPhone ainda não instalou' : `${resumo.iphone} clientes de iPhone ainda não instalaram`} o sistema na tela de início, então não recebe{resumo.iphone === 1 ? '' : 'm'}. O sistema mostra como instalar.</span></div>
            )}
            <div className="at-avisos__wa"><span className="at-noar__rot">QUER PELO WHATSAPP TAMBÉM?</span><span>Peça em Pedir mudança. O Atlas abre a conta do WhatsApp oficial quando precisar.</span></div>
          </section>
        </div>
      )}
    </div>
  )
}
