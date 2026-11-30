// Planos (Luiz, 28/11/2026): o que cada plano libera DENTRO do Atlas. Start = usar na sua empresa; Team = começar a vender;
// Master = o Atlas completo. Os computadores são conferidos no servidor (ativação); aqui ficam os recursos das telas.
import { createContext } from 'react'
import type { ResumoLicenca } from './licenca-resumo'
import type { Quantidade } from './ponte-testar'

export type PlanoAtlas = 'start' | 'team' | 'master'
export type RecursoPlano = 'vender' | 'venderMais' | 'lojas' | 'emails' | 'entrevistas'

export const NOME_PLANO: Record<PlanoAtlas, string> = { start: 'Start', team: 'Team', master: 'Master' }
export const LIMITES: Record<PlanoAtlas, { testar: Quantidade; vender: number; lojas: boolean; emails: boolean; entrevistas: boolean }> = {
  start: { testar: 100, vender: 0, lojas: false, emails: false, entrevistas: false },
  team: { testar: 500, vender: 1, lojas: false, emails: false, entrevistas: false },
  master: { testar: 1000, vender: Infinity, lojas: true, emails: true, entrevistas: true },
}

/**
 * Plano que vale neste computador. Teste grátis = Start. Cortesia do gestor = Master (é para testar tudo).
 * Sem resposta do servidor (sem internet, modo de demonstração): não trava nada; a conferência volta sozinha.
 */
export function planoDoResumo(r: ResumoLicenca | null): PlanoAtlas {
  if (!r) return 'master'
  if (r.tipo === 'cortesia') return r.origem === 'degustacao' ? 'start' : 'master'
  return r.plano ?? 'start'
}

/** O menor plano que libera o recurso (para o aviso "Disponível no ..."). */
export const planoQueLibera = (recurso: RecursoPlano): PlanoAtlas => (recurso === 'vender' ? 'team' : 'master')

/** O plano que vale aqui, para as telas que mudam com ele. Sem provedor (testes, demonstração) = Master: nada trava. */
export const ContextoPlanoAtlas = createContext<PlanoAtlas>('master')

/** Menor plano que roda o teste com essa quantidade de pessoas. */
export const planoParaTestar = (q: number): PlanoAtlas => (q <= LIMITES.start.testar ? 'start' : q <= LIMITES.team.testar ? 'team' : 'master')

export function libera(plano: PlanoAtlas, recurso: RecursoPlano): boolean {
  const l = LIMITES[plano]
  return recurso === 'vender' ? l.vender > 0 : recurso === 'venderMais' ? l.vender > 1 : l[recurso]
}

/** O que cada recurso é, em palavras simples, para o aviso de plano. */
export const TEXTO_RECURSO: Record<RecursoPlano, string> = {
  vender: 'Vender o sistema para outras empresas, com página de vendas, cobrança na sua conta e painel do dono.',
  venderMais: 'Vender mais de um sistema para outras empresas (no Team, é um sistema à venda).',
  lojas: 'Colocar o sistema na App Store e no Google Play.',
  emails: 'E-mails saindo do sistema com o seu domínio (contato@suaempresa.com.br).',
  entrevistas: 'Conversar com as pessoas do teste, uma a uma, para entender o porquê das respostas.',
}

export const PAGINA_PLANOS = 'https://atlas-ia.app.br/#preco'
/** M81: quem já assina troca de plano na própria conta (vale na hora e cobra só a diferença). */
export const CONTA_TROCAR_PLANO = 'https://atlas-ia.app.br/conta'
/** O app sabe se a licença é uma assinatura paga em dia (aí o aviso leva à conta, não à página de compra). */
export const ContextoAssinante = createContext(false)
