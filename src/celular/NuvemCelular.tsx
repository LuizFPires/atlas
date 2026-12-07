// M96 — Onde a obra está trabalhando, no celular (telas 3 e 6 do protótipo aprovado em 07/12/2026, docs/prototipos/nuvem-da-obra).
// O servidor diz, para cada obra com a nuvem ligada, quem está com ela agora: o computador do dono, a nuvem do GitHub dele, ou
// ninguém. Só um lado trabalha por vez; aqui o dono vê qual, em português simples.
import type { LugarDaObra } from './api'

const hora = (iso: string | null) => {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
}

/** O texto do topo da obra: a nuvem trabalhando ganha o nome dela; o resto fica como estava. */
export function rotuloDoLugar(nuvem: LugarDaObra | null | undefined, padrao: string) {
  return nuvem?.com === 'nuvem' ? 'Trabalhando na nuvem' : padrao
}

export function CartaoNuvem({ nuvem, ligado }: { nuvem: LugarDaObra | null | undefined; ligado: boolean }) {
  if (!nuvem || nuvem.com !== 'nuvem') return null
  const h = hora(nuvem.desde)
  if (ligado) {
    return (
      <section className="cel-cartao cel-nuvem" role="status" aria-label="Onde a obra está trabalhando">
        <span className="cel-rotulo">● Voltando para o computador</span>
        <span className="cel-forte">Seu computador ligou. A nuvem termina o passo que estava fazendo, guarda no GitHub e entrega a obra.</span>
        <span className="cel-sub">Os dois nunca trabalham ao mesmo tempo. Um entrega e só então o outro pega, sempre do ponto mais novo. Assim nenhum arquivo fica desatualizado.</span>
      </section>
    )
  }
  return (
    <section className="cel-cartao cel-nuvem" role="status" aria-label="Onde a obra está trabalhando">
      <span className="cel-forte">Seu computador está desligado</span>
      <span className="cel-sub">{h ? `A obra seguiu na nuvem do seu GitHub às ${h}.` : 'A obra seguiu na nuvem do seu GitHub.'} Você acompanha tudo daqui e a obra segue sozinha.</span>
    </section>
  )
}
