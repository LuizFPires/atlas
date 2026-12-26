// M41 — a obra nunca fica no escuro (protótipo O1–O4 aprovado pelo Luiz em 24/11/2026: "não pode ficar no escuro ... o usuário
// tem que ter a oportunidade de tomar uma ação"). Em qualquer situação: um selo (4 estados), uma frase do que está acontecendo e
// pelo menos uma ação. Trava do próprio Atlas nunca vira "precisa de você": depois das tentativas do vigia é "com defeito".
import type { Checagem, EstadoObra, OpcaoDecisao, Situacao } from './ponte-painel'
import { localDaTela } from '../i18n/formato'

export type NivelObra = 'trabalhando' | 'esperando' | 'precisa' | 'defeito' | 'pausada' | 'pronta'
/** tentar: religar já · continuar: tirar a pausa · planos: site de planos do Claude · esperar: fica como está · ajuda: Ajuda do
 *  Atlas · contas: ligar a conta pedida · diario: ver o diário completo · ok: liberar a próxima etapa · teste: versão de teste */
export type AcaoObra = 'resolver' | 'explicar' | 'tentar' | 'continuar' | 'planos' | 'esperar' | 'ajuda' | 'contas' | 'diario' | 'ok' | 'teste' | 'publicar' | 'pausar'

export interface MomentoObra {
  nivel: NivelObra
  selo: string
  rotulo: string
  titulo: string
  texto: string
  fala?: string
  /** O texto inteiro ("Ler tudo"), quando `fala` é só o começo. */
  falaToda?: string
  conta?: string
  sinal?: string
  /** Com defeito: as conferências que o Atlas fez (✓ / ✗ com a dica). */
  checagens?: Checagem[]
  /** A linha perguntou como seguir: as opções para o cliente escolher. */
  opcoes?: OpcaoDecisao[]
  acoes: AcaoObra[]
  /** Luiz, 09/12/2026 (opção C): parada vista pelo Claude. "Resolver agora" publica (quando é isso que falta) ou chama o Claude. */
  claude?: 'resolver' | 'publicar'
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString(localDaTela(), { hour: '2-digit', minute: '2-digit' })
function duracao(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60), m = min % 60
  return m ? `${h} h ${m} min` : `${h} h`
}
function sinalHa(iso: string | null | undefined, agora: Date): string | undefined {
  if (!iso) return undefined
  const s = Math.max(0, Math.round((agora.getTime() - Date.parse(iso)) / 1000))
  if (!Number.isFinite(s)) return undefined
  return s < 60 ? `Último sinal há ${s} s` : `Último sinal há ${duracao(s * 1000)}`
}

// A linha parou esperando o sistema ir ao ar (ex.: conserto que só se testa publicado — FIO do Luiz, 08/12/2026).
const RE_PRECISA_PUBLICAR = /public(ar|ação|adas?|ado)|no ar\b|colocar no ar|deploy/i
/** Luiz, 08/12/2026: parada nunca fica sem botão que faça andar. Com a obra esperando publicação, o 1º botão é publicar. */
const acoesDaParada = (fala?: string): AcaoObra[] => (fala && RE_PRECISA_PUBLICAR.test(fala) ? ['publicar', 'ajuda', 'diario'] : ['ajuda', 'diario'])

/** Luiz, 11/12/2026: o que o Claude diz quando saiu da conta (mesma regra do vigia.cjs). */
/** A internet do computador caiu (o Claude não alcança a API). Mesma regra do vigia. */
const RE_SEM_INTERNET = /Can't reach the API server|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|getaddrinfo|network (is )?unreachable|check your internet/i
const RE_SAIU_DA_CONTA = /OAuth (session|token) (has )?expired|could not be refreshed|Please run \/login|not logged in|Invalid API key|authentication_error|Failed to authenticate/i

const RE_VERCEL_TIME = /TEAM_ACCESS_REQUIRED|must have access to the team|n[aã]o [ée] membro do time|acesso ao time da Vercel/i

export function momentoDaObra(e: EstadoObra, sit: Situacao, agora: Date = new Date()): MomentoObra {
  if (sit === 'concluida') return { nivel: 'pronta', selo: 'Obra concluída', rotulo: 'OBRA PRONTA', titulo: 'A obra está pronta.', texto: 'Falta só escolher onde o seu sistema vai morar.', acoes: ['teste'] }
  if (sit === 'pausada') return { nivel: 'pausada', selo: 'Pausada por você', rotulo: 'PAUSADA', titulo: 'Você pausou a obra.', texto: 'Nada se perde. Quando quiser, ela continua exatamente de onde parou.', acoes: ['continuar'] }
  if (sit === 'cota') {
    const volta = e.voltaEm && Number.isFinite(Date.parse(e.voltaEm)) ? e.voltaEm : null
    const falta = volta ? Date.parse(volta) - agora.getTime() : null
    return {
      nivel: 'esperando', selo: 'Esperando', rotulo: 'PAROU · NÃO É ERRO',
      titulo: volta ? `A cota do seu plano do Claude acabou. A obra volta sozinha às ${hora(volta)}.` : 'A cota do seu plano do Claude acabou. A obra volta sozinha quando a cota renovar.',
      texto: `${falta !== null && falta > 0 ? `Faltam ${duracao(falta)}. ` : ''}Você não precisa fazer nada. Se quiser acelerar, um plano maior do Claude dá mais cota e a obra anda mais rápido. A troca é feita no site do Claude, na sua conta.`,
      acoes: ['planos', 'esperar'],
    }
  }
  if (sit === 'espera-ok') return { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'ESPERANDO O SEU OK', titulo: e.etapaPronta ? `Ficou pronta a etapa M${e.etapaPronta.n} · ${e.etapaPronta.nome}.` : 'Uma etapa ficou pronta.', texto: 'Dê uma olhada na versão de teste e diga quando posso seguir para a próxima.', acoes: ['teste', 'ok'] }
  if (sit === 'precisa-de-voce' || sit === 'billing') return { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'PRECISA DE VOCÊ', titulo: sit === 'billing' ? 'Uma cobrança ou um acesso de uma conta sua precisa de atenção.' : 'A obra precisa de uma coisa que só você pode fazer.', texto: 'O Atlas explica o passo a passo. Resolvendo, a obra continua sozinha.', acoes: ['ajuda'] }

  const quem = e.agora[0]
  // Guilherme (02/12/2026): com a equipe trabalhando de novo (ex.: a correção pela Ajuda começou), o aviso antigo do vigia
  // ("parou", "com defeito") não fica na tela parecendo que nada está sendo feito. Escolha pendente continua aparecendo.
  const v = quem && !e.vigia?.opcoes?.length ? null : e.vigia
  // A Vercel recusou publicar sozinha (pelo GitHub) porque o autor dos commits não é do time dela (Guilherme, 03/12/2026). No plano
  // grátis não dá para pôr ninguém no time: o caminho é o "Publicar agora", que publica direto, sem passar pelo GitHub.
  if (v && v.fala && RE_VERCEL_TIME.test(v.fala)) {
    return { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'PRECISA DE VOCÊ · 1 TOQUE', titulo: 'A Vercel não publicou sozinha a versão nova do seu sistema.', texto: 'A Vercel só publica sozinha o que vem de quem é do time dela, e o Atlas não é. Isso não é erro da obra e você não precisa mexer em nada na Vercel. Toque em “Publicar agora”: o Atlas publica direto, e a obra segue sozinha.', fala: v.fala, acoes: ['publicar', 'ajuda', 'diario'] }
  }
  // TALKIN (15/12/2026): a vez veio, mas a main deste computador ainda não chegou à do GitHub (vez.cjs). A obra espera para não refazer.
  // Igor (26/12/2026): não trouxe porque o GitHub saiu do computador, ou porque está sem internet. Diz a causa certa.
  if (v && v.codigo === 'trazer-sem-github') {
    return { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'PRECISA DE VOCÊ · 1 MINUTO', titulo: 'O GitHub saiu deste computador.', texto: 'O que a nuvem fez está guardado no seu GitHub. Ligue o GitHub de novo, com a mesma conta de antes, e a obra continua sozinha.', conta: 'GitHub', acoes: ['contas', 'ajuda'] }
  }
  if (v && v.codigo === 'trazer-sem-internet') {
    return { nivel: 'esperando', selo: 'Esperando', rotulo: 'SEM INTERNET · NÃO É ERRO DA OBRA', titulo: 'A internet deste computador caiu.', texto: 'Quando a conexão voltar, a obra continua sozinha, sem gastar tentativa. Você não precisa fazer nada. Confira o wi-fi ou o cabo se demorar.', acoes: ['tentar', 'diario'] }
  }
  if (v && (v.codigo === 'main-atrasada' || v.codigo === 'trazer-falhou')) {
    return { nivel: 'esperando', selo: 'Esperando', rotulo: 'TRAZENDO O QUE A NUVEM FEZ · NÃO É ERRO', titulo: 'O Atlas está trazendo do GitHub o que a nuvem já fez.', texto: 'A obra só continua neste computador depois que isso chegar, para não refazer nada. Ele tenta de novo a cada minuto. Se passar de 10 minutos, toque em Chamar o Claude.', acoes: ['diario'] }
  }
  // Luiz, 11/12/2026 08h45: a nuvem terminando um passo não é erro; a obra volta sozinha para o computador.
  if (v && v.codigo === 'obra-na-nuvem') {
    return { nivel: 'esperando', selo: 'Esperando', rotulo: 'A NUVEM ESTÁ ENTREGANDO · NÃO É ERRO', titulo: 'A nuvem do seu GitHub está terminando um passo desta obra.', texto: 'Assim que ela entregar (no máximo 10 minutos), a obra continua no computador sozinha. Você não precisa fazer nada.', acoes: ['diario'] }
  }
  // Luiz, 11/12/2026 06h14: o Claude saiu da conta. Não é problema da obra: diz o que fazer e que ela volta sozinha.
  if (v && (v.codigo === 'claude-nao-logado' || (v.fala && RE_SAIU_DA_CONTA.test(v.fala)))) {
    return { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'O CLAUDE SAIU DA CONTA · NÃO É ERRO DA OBRA', titulo: 'O Claude deste computador saiu da conta.', texto: 'Entre de novo no Claude (à esquerda, em Plano Claude). Assim que ele estiver conectado, a obra volta sozinha em até 1 minuto, sem gastar tentativa. Já entrou? Toque em Continuar obra.', acoes: ['continuar', 'diario'] }
  }
  // Luiz, 18/12/2026 17h40: a internet do computador caiu. Não é problema da obra nem algo que o Claude conserte: cartão calmo.
  if (v && v.situacao === 'tentando' && (v.codigo === 'sem-internet' || (v.fala && RE_SEM_INTERNET.test(v.fala)))) {
    return { nivel: 'esperando', selo: 'Esperando', rotulo: 'SEM INTERNET · NÃO É ERRO DA OBRA', titulo: 'A internet deste computador caiu.', texto: 'Quando a conexão voltar, a obra continua sozinha, sem gastar tentativa. Você não precisa fazer nada. Confira o wi-fi ou o cabo se demorar.', acoes: ['diario'] }
  }
  // Luiz (03/12/2026): a causa vai sempre para a tela. Com o que a linha disse, o cartão mostra o motivo e quando tenta de novo.
  if (v && v.situacao === 'tentando' && v.fala) {
    return { nivel: 'esperando', selo: 'Esperando', rotulo: 'O CLAUDE VIU UM PROBLEMA', titulo: 'O Claude viu um problema. O motivo está abaixo.', texto: `O Atlas tenta de novo sozinho${v.proximaEm ? ` às ${hora(v.proximaEm)}` : ''} (tentativa ${Math.min(v.tentativa + 1, v.de)} de ${v.de}). Se não quiser esperar, toque em Resolver agora: o Claude acha a causa e resolve com você.`, fala: v.fala, acoes: acoesDaParada(v.fala), claude: RE_PRECISA_PUBLICAR.test(v.fala) ? 'publicar' : 'resolver' }
  }
  if (v && v.situacao === 'tentando') {
    return { nivel: 'esperando', selo: 'Esperando', rotulo: 'PAROU SOZINHA', titulo: 'A obra parou sozinha. O Atlas já está cuidando disso.', texto: `${v.motivo} Vou religar sozinho${v.proximaEm ? ` às ${hora(v.proximaEm)}` : ''} (tentativa ${Math.min(v.tentativa + 1, v.de)} de ${v.de}).`, acoes: acoesDaParada(v.motivo) } // 02/12/2026: sem "Tentar agora" (já está tentando; cada toque gastava cota); 08/12/2026: com a Ajuda
  }
  if (v && v.situacao === 'precisa-voce' && v.tentativa > 0) {
    return { nivel: 'defeito', selo: 'Com defeito', rotulo: `O CLAUDE VIU UM PROBLEMA · O ATLAS TENTOU ${v.tentativa} ${v.tentativa === 1 ? 'VEZ' : 'VEZES'}`, titulo: 'O Claude viu um problema que a obra não resolveu sozinha.', texto: `${v.motivo} Toque em Resolver agora: o Claude já sabe o que aconteceu e resolve com você.`, claude: v.fala && RE_PRECISA_PUBLICAR.test(v.fala) ? 'publicar' : 'resolver', ...(v.fala ? { fala: v.fala } : {}), ...(v.falaToda ? { falaToda: v.falaToda } : {}), ...(v.checagens?.length ? { checagens: v.checagens } : {}), acoes: v.fala && RE_PRECISA_PUBLICAR.test(v.fala) ? ['publicar', 'ajuda', 'tentar'] : ['ajuda', 'tentar', 'diario'] }
  }
  if (v && v.situacao === 'precisa-voce' && v.opcoes?.length) {
    return { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'ESCOLHA COMO SEGUIR', titulo: 'A obra precisa que você escolha como seguir.', texto: 'Toque numa das opções abaixo. A obra continua sozinha com a sua escolha.', ...(v.fala ? { fala: v.fala } : {}), ...(v.falaToda ? { falaToda: v.falaToda } : {}), opcoes: v.opcoes, acoes: ['ajuda', 'diario'] }
  }
  if (v && v.situacao === 'precisa-voce') {
    return { nivel: 'precisa', selo: 'Precisa de você', rotulo: 'PRECISA DE VOCÊ', titulo: v.motivo || 'A obra está esperando você.', texto: 'Assim que resolver, a obra continua sozinha.', ...(v.fala ? { fala: v.fala } : {}), ...(v.falaToda ? { falaToda: v.falaToda } : {}), ...(v.conta ? { conta: v.conta } : {}), acoes: v.conta ? ['contas', 'ajuda'] : v.fala && RE_PRECISA_PUBLICAR.test(v.fala) ? ['publicar', 'ajuda', 'tentar'] : ['ajuda', 'tentar'] }
  }
  // M51: na fila, esperando outra obra ficar pronta. Não é erro e não pede nada.
  if (e.naFila && !e.agora[0]) return { nivel: 'esperando', selo: 'Na fila', rotulo: 'NA FILA', titulo: `Na fila: começa sozinha quando a obra ${e.naFila.nome} ficar pronta.`, texto: 'Você não precisa fazer nada. Para mudar a ordem, use o Canteiro de obras.', acoes: ['diario'] }
  if (quem) return { nivel: 'trabalhando', selo: 'Trabalhando', rotulo: 'AGORA NA OBRA', titulo: quem.oque, texto: 'Tudo certo. A equipe está trabalhando, e o Atlas confere sozinho, a cada minuto, se ela continua andando.', sinal: sinalHa(e.sinal, agora), acoes: ['diario'] }
  return { nivel: 'esperando', selo: 'Esperando', rotulo: 'NINGUÉM TRABALHANDO', titulo: 'Ninguém trabalhando agora.', texto: 'O Atlas confere a cada minuto e religa sozinho. Se preferir, religue agora.', acoes: ['tentar', 'diario'] }
}
