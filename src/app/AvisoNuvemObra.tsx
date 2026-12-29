// Luiz (18/12/2026 11h06, obra APV do João): a nuvem estava escolhida, mas a obra nunca foi ligada, e ninguém ficou sabendo.
// Aqui o painel da obra avisa, explica para que serve a nuvem e mostra o botão certo para o que falta. Regra em nuvem.cjs.
import { useCallback, useEffect, useState } from 'react'
import { Botao, Icone } from '../ui'
import type { LigacaoNuvem, PonteNuvem } from './ponte-nuvem'
import './nuvem.css'

const MOTIVO: Record<string, string> = {
  'nuvem-claude-nao-autorizou': 'Falta autorizar o Claude para trabalhar na nuvem.',
  'servidor-indisponivel': 'O Atlas não conseguiu falar com o servidor do Atlas. Confira a internet e tente de novo.',
  'nuvem-sem-github': 'O Atlas não conseguiu falar com o seu GitHub. Confira se o GitHub está ligado em Suas contas.',
  'nuvem-segredo': 'O GitHub não deixou o Atlas guardar a chave da nuvem nesta obra. Confira se o Atlas está liberado no seu GitHub.',
  'nuvem-workflow': 'O GitHub não deixou o Atlas preparar a nuvem nesta obra. Confira se o Atlas está liberado no seu GitHub.',
  'nuvem-repo-invalido': 'O endereço desta obra no GitHub não está certo.',
  'sem-internet': 'Sem internet agora. O Atlas tenta de novo sozinho.',
  desconhecido: 'Algo deu errado ao ligar. Tente de novo; se continuar, peça ajuda ao Claude.',
}

export function AvisoNuvemObra({ nuvem, pasta, nome, onMostra }: { nuvem: PonteNuvem; pasta: string; nome: string; /** Diz ao painel se há o que mostrar (o alerta do canteiro). */ onMostra?: (tem: boolean) => void }) {
  const [l, setL] = useState<LigacaoNuvem | null>(null)
  const [indo, setIndo] = useState(false)
  const ler = useCallback(() => { void nuvem.ligacao?.(pasta).then(setL, () => undefined) }, [nuvem, pasta])
  useEffect(() => { ler() }, [ler])
  const tem = !!l && l.situacao !== 'so-computador' && l.situacao !== 'ligada'
  useEffect(() => { onMostra?.(tem) }, [tem, onMostra])
  if (!l || !tem) return null
  const ligar = async (antes?: () => Promise<unknown>) => {
    setIndo(true)
    try { if (antes) await antes(); if (nuvem.ligarAgora) setL(await nuvem.ligarAgora(pasta)); else ler() } catch { ler() } finally { setIndo(false) }
  }
  const falta = l.situacao === 'sem-claude' ? MOTIVO['nuvem-claude-nao-autorizou']
    : l.situacao === 'sem-app' ? 'Falta liberar o Atlas no seu GitHub (um clique na página do GitHub).'
      : l.situacao === 'sem-github' ? 'A obra ainda não está no seu GitHub. O Atlas leva ela para lá no começo da construção e liga a nuvem em seguida, sozinho.'
        : l.situacao === 'falhou' ? MOTIVO[l.erro ?? 'desconhecido'] ?? MOTIVO.desconhecido
          : 'O Atlas está ligando agora. Leva só alguns minutos.'
  return (
    <section className="at-nv-obra at-nv-noar" aria-label="Esta obra ainda não está ligada à nuvem">
      <span className="at-pn__rotulo" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Icone nome="nuvem" tamanho={14} />NUVEM DO SEU GITHUB</span>
      <b className="at-nv-noar__tit">{`A ${nome} ainda não está ligada à nuvem`}</b>
      <span className="at-nv-obra__txt">Ligada, a construção do seu sistema continua mesmo com o computador desligado ou dormindo: os agentes seguem fazendo as etapas no seu GitHub e, quando você liga o computador, tudo o que foi feito volta para cá. Só um lugar trabalha por vez.</span>
      <b style={{ fontSize: 14 }}>{falta}</b>
      {l.situacao === 'sem-claude' && <Botao disabled={indo} onClick={() => { void ligar(() => nuvem.autorizarClaude()) }}>{indo ? 'Abrindo o Claude…' : 'Autorizar o Claude e ligar'}</Botao>}
      {l.situacao === 'sem-app' && (
        <span className="at-nv-noar__acoes">
          <Botao disabled={indo} onClick={() => { void nuvem.instalarApp() }}>Liberar o Atlas no GitHub</Botao>
          <Botao variante="secundario" disabled={indo} onClick={() => { void ligar() }}>Já liberei, ligar agora</Botao>
        </span>
      )}
      {(l.situacao === 'falhou' || l.situacao === 'ligando') && <Botao variante="secundario" disabled={indo} onClick={() => { void ligar() }}>{indo ? 'Ligando…' : 'Ligar agora'}</Botao>}
    </section>
  )
}
