import { useState } from 'react'
import { Icone, type NomeIcone } from '../ui'
import { comDependencias, type CapacidadeId } from '../kit/capacidades'
import type { Etapa } from './ponte-construcao'
import './capacidades-obra.css'

/** Texto de cada capacidade no quadro CapAprovar (Luiz, 29/11/2026): o que é e quanto custa, em uma frase cada. */
export const TEXTO_CAP: Record<CapacidadeId, { nome: string; oque: string; custo: string; icone: NomeIcone; etapa?: { nome: string; desc: string } }> = {
  'login-usuarios': { nome: 'Entrada das pessoas', oque: 'Cada pessoa entra com o e-mail dela e só vê o que é dela.', custo: 'Grátis, no seu Supabase.', icone: 'cadeado' },
  notificacoes: { nome: 'Avisos no celular', oque: 'Lembrete no celular de quem aceitou receber.', custo: 'Grátis, sem conta nova.', icone: 'sino', etapa: { nome: 'Avisos no celular', desc: 'Lembrete no celular de quem aceitou receber' } },
  'pagamento-cliente': { nome: 'Pagamento online', oque: 'Pix ou cartão. O dinheiro cai direto na sua conta, nunca passa pelo Atlas.', custo: 'Sem mensalidade: o Stripe ou o Asaas cobram uma taxa só quando você recebe.', icone: 'moeda', etapa: { nome: 'Pagamento online', desc: 'Pix ou cartão, o dinheiro cai direto na sua conta' } },
  'lgpd-basico': { nome: 'Privacidade (LGPD)', oque: 'Pede só o necessário, explica para quê e apaga quando a pessoa pedir.', custo: 'Grátis. Vem junto sempre que o sistema guarda dados de pessoas.', icone: 'escudo' },
}
const ORDEM: CapacidadeId[] = ['login-usuarios', 'notificacoes', 'pagamento-cliente', 'lgpd-basico']

/** O que o dono escolheu + o que isso exige; a privacidade vem sempre. */
export const escolhaCompleta = (lista: readonly CapacidadeId[]) => comDependencias([...lista, 'lgpd-basico'])

/** As etapas da obra com a escolha do dono: sai a etapa só de uma capacidade desligada; entra uma etapa para a ligada que não tinha. */
export function etapasComCapacidades(etapas: Etapa[], tem: readonly CapacidadeId[]) {
  const sairam = etapas.filter((e) => e.cap && !tem.includes(e.cap)).map((e) => e.nome)
  const ficam = etapas.filter((e) => !e.cap || tem.includes(e.cap))
  const novas: Etapa[] = []
  for (const id of ORDEM) {
    const t = TEXTO_CAP[id].etapa
    if (t && tem.includes(id) && !ficam.some((e) => e.cap === id)) novas.push({ n: '', nome: t.nome, desc: t.desc, cap: id })
  }
  // A nova entra antes da última etapa quando a última é a publicação (ela continua por último).
  const ultima = ficam[ficam.length - 1]
  const publicaPorUltimo = !!ultima && /publica/i.test(ultima.nome)
  const juntas = publicaPorUltimo ? [...ficam.slice(0, -1), ...novas, ultima] : [...ficam, ...novas]
  return { etapas: juntas.map((e, i) => ({ ...e, n: `M${i + 1}` })), entraram: novas.map((e) => e.nome), sairam }
}

/**
 * Quadros CapAprovar e CapPagamento (aprovados pelo Luiz em 29/11/2026): "O que o seu sistema vai ter". O que o Atlas viu nas
 * telas vem ligado; o dono liga ou desliga antes de começar. O que uma escolha exige vem junto (e fica preso enquanto ela existir);
 * a privacidade vem sempre. Depois de começar, mudar é pelo Pedir mudança.
 */
export function CapacidadesObra({ detectadas, tem, onMudar }: { detectadas: readonly CapacidadeId[]; tem: readonly CapacidadeId[]; onMudar: (novas: CapacidadeId[]) => void }) {
  const [escolhidas, setEscolhidas] = useState<CapacidadeId[]>(() => tem.filter((id) => id !== 'lgpd-basico'))
  const [ultima, setUltima] = useState<CapacidadeId | null>(null)
  // O que fica preso: exigido por outra capacidade ligada (sem contar ela mesma).
  const presa = (id: CapacidadeId) => escolhidas.some((o) => o !== id && comDependencias([o]).includes(id))
  const alternar = (id: CapacidadeId) => {
    const nova = escolhidas.includes(id) ? escolhidas.filter((x) => x !== id) : [...escolhidas, id]
    setEscolhidas(nova)
    setUltima(id)
    onMudar(escolhaCompleta(nova))
  }
  const viu = (id: CapacidadeId) => detectadas.includes(id)
  return (
    <section className="at-apr__card at-caps" aria-label="O que o seu sistema vai ter">
      <div className="at-caps__cab"><span className="at-apr__rotulo at-caps__rot">O QUE O SEU SISTEMA VAI TER</span><span className="at-caps__dica">o Atlas viu nas suas telas</span></div>
      {ORDEM.map((id) => {
        const t = TEXTO_CAP[id]
        const ligada = tem.includes(id)
        const sempre = id === 'lgpd-basico'
        const precisa = !sempre && ligada && presa(id)
        const selo = sempre ? null : precisa && !viu(id) && !escolhidas.includes(id) ? 'VEIO JUNTO' : ligada && escolhidas.includes(id) && !viu(id) ? 'VOCÊ LIGOU' : ligada && viu(id) ? 'VIU NAS TELAS' : precisa ? 'VEIO JUNTO' : null
        return (
          <div key={id} role="group" aria-label={t.nome} className={`at-caps__item${ligada ? '' : ' at-caps__item--off'}${ultima === id && ligada && !sempre ? ' at-caps__item--aceso' : ''}`}>
            <span className="at-caps__ic" aria-hidden="true"><Icone nome={t.icone} tamanho={20} /></span>
            <span className="at-caps__txt">
              <span className="at-caps__nome"><b>{t.nome}</b>{selo && <span className={`at-caps__selo${selo === 'VIU NAS TELAS' ? '' : ' at-caps__selo--forte'}`}>{selo}</span>}</span>
              <span className="at-caps__oque">{t.oque}</span>
              <span className="at-caps__custo">{t.custo}</span>
            </span>
            {sempre ? <span className="at-caps__trava">SEMPRE JUNTO</span>
              : precisa ? <span className="at-caps__trava">PRECISA</span>
                : <button type="button" role="switch" aria-checked={ligada} aria-label={`${t.nome}: ${ligada ? 'ligado' : 'desligado'}`} className={`at-caps__chave${ligada ? ' at-caps__chave--on' : ''}`} onClick={() => alternar(id)}><i /></button>}
          </div>
        )
      }).flatMap((el, i) => (ORDEM[i] === 'pagamento-cliente' && tem.includes('pagamento-cliente') ? [el, (
        <div key="cobrar" role="note" aria-label="Para cobrar, vem junto" className="at-caps__junto">
          <span className="at-caps__ic" aria-hidden="true"><Icone nome="moeda" tamanho={20} /></span>
          <span className="at-caps__txt">
            <span className="at-apr__rotulo at-caps__rot">PARA COBRAR, VEM JUNTO</span>
            <span>Para saber quem pagou, cada pessoa entra com o e-mail dela: a <b>Entrada das pessoas</b> fica ligada junto.</span>
            <span className="at-caps__oque">A conta do <b>Stripe ou do Asaas</b> é sua. Ela só aparece na hora de colocar no ar; a obra é construída e testada antes, sem ela.</span>
          </span>
        </div>
      )] : [el]))}
      <span className="at-caps__dica">Pode ligar ou desligar agora. Depois de começar, é só pedir em Pedir mudança.</span>
    </section>
  )
}

/** O pedido já escrito do "Quero isso" (quadro CapUsar): o dono confere e ajusta no Pedir mudança. */
export const PEDIDO_CAP: Record<Exclude<CapacidadeId, 'lgpd-basico'>, string> = {
  'login-usuarios': 'Quero que cada pessoa entre no sistema com o e-mail dela e veja só o que é dela.',
  notificacoes: 'Quero mandar avisos no celular para os meus clientes, como o lembrete do horário um dia antes.',
  'pagamento-cliente': 'Quero cobrar pelo sistema, com Pix ou cartão, e o dinheiro caindo direto na minha conta.',
}

/** Quadro CapUsar (29/11/2026): o que o sistema tem; o que falta vai ao Pedir mudança já escrito. */
export function CapacidadesDoSistema({ tem, onPedir }: { tem: readonly CapacidadeId[]; onPedir?: (texto: string) => void }) {
  return (
    <section className="at-noar__card at-caps" aria-label="O que o seu sistema tem">
      <span className="at-noar__rot">O QUE O SEU SISTEMA TEM</span>
      {ORDEM.map((id) => {
        const t = TEXTO_CAP[id]
        const ja = tem.includes(id)
        return (
          <div key={id} role="group" aria-label={t.nome} className={`at-caps__item at-caps__item--linha${ja ? '' : ' at-caps__item--off'}`}>
            <span className="at-caps__ic" aria-hidden="true"><Icone nome={t.icone} tamanho={18} /></span>
            <span className="at-caps__txt"><b>{t.nome}</b><span className="at-caps__custo">{t.oque}</span></span>
            {ja ? <span className="at-caps__tem"><Icone nome="check" tamanho={14} /> TEM</span>
              : id !== 'lgpd-basico' && onPedir && <button type="button" className="at-acd__sec at-usar__mini" onClick={() => onPedir(PEDIDO_CAP[id])}>Quero isso →</button>}
          </div>
        )
      })}
    </section>
  )
}
