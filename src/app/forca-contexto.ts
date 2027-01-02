import { createContext } from 'react'
import { emIngles } from '../i18n/formato'
/** Abre o Força total de qualquer tela (null: este Atlas ainda não sabe abrir). */
export const ContextoForca = createContext<(() => void) | null>(null)
/** O nome de cada tela com as palavras do dono: o Claude recebe isso para saber onde ele está. */
const TELAS: Record<string, string> = {
  ativar: 'entrar no Atlas pela primeira vez', 'entrar-no-claude': 'entrar na conta do Claude', contas: 'criar e ligar as contas (GitHub, Supabase, Vercel)', 'ligar-celular': 'ligar o celular', 'ligar-nuvem': 'escolher onde a obra trabalha', 'continuar-obra': 'continuar a obra',
  ideia: 'contar a ideia do sistema', visual: 'escolher o visual', estilo: 'escolher o estilo', batismo: 'dar nome ao sistema', telas: 'ver e ajustar as telas do protótipo', aprovar: 'aprovar o plano da obra', trazer: 'trazer um protótipo pronto',
  publicar: 'colocar o sistema no ar', publicando: 'colocar o sistema no ar', guia: 'um site, com o passo a passo do Atlas', obra: 'o painel da obra', obras: 'a lista de obras', posobra: 'pedir mudança no sistema', canteiro: 'o canteiro de obras', lancamentos: 'vender o sistema', cronograma: 'o cronograma da obra', desempenho: 'o desempenho da obra',
}
const TELAS_EN: Record<string, string> = {
  ativar: 'opening Atlas for the first time', 'entrar-no-claude': 'signing in to Claude', contas: 'creating and connecting the accounts (GitHub, Supabase, Vercel)', 'ligar-celular': 'connecting the phone', 'ligar-nuvem': 'choosing where the build runs', 'continuar-obra': 'resuming the build',
  ideia: 'describing the idea of the system', visual: 'choosing the look', estilo: 'choosing the style', batismo: 'naming the system', telas: 'reviewing and adjusting the prototype screens', aprovar: 'approving the build plan', trazer: 'bringing in a ready prototype',
  publicar: 'putting the system live', publicando: 'putting the system live', guia: 'a website, with the Atlas step-by-step guide', obra: 'the build dashboard', obras: 'the list of builds', posobra: 'asking for a change in the system', canteiro: 'the construction site view', lancamentos: 'selling the system', cronograma: 'the build schedule', desempenho: 'the build performance',
}
export const telaComPalavras = (id: string): string => (emIngles() ? TELAS_EN : TELAS)[id] ?? ''
