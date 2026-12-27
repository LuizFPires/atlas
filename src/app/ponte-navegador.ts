// Navegador de verdade dentro do Atlas, na tela das contas (app/adaptadores/navegador.cjs). A tela só diz QUAL conta e ONDE
// desenhar; o endereço de cada site é fixo no processo principal. Só existe no Atlas instalado.
import type { IdConta } from './contas-passos'

export type Retangulo = { x: number; y: number; width: number; height: number }
export type IdGuiaSite = 'registro' | 'stripe' | 'asaas' | 'asaas-teste' | 'asaas-conta' | 'stripe-chaves-teste' | 'stripe-chaves'
  /** Ajuda do Atlas (21/12/2026): a página certa dentro do Atlas. */
  | 'github-apps' | 'github-inicio' | 'vercel-novo' | 'vercel-painel' | 'supabase-painel' | 'supabase-plano'
export type PaginaNavegador = { conta?: IdConta; guia?: IdGuiaSite; url: string; pronta: boolean; /** O site abriu e nada apareceu na tela (o Atlas confere sozinho). */ vazia?: boolean }

export interface PonteNavegador {
  /** `jaTem`: a pessoa já tem a conta; abre em entrar, nunca em criar conta. */
  abrir(conta: IdConta, onde: Retangulo, jaTem?: boolean): Promise<void>
  posicionar(onde: Retangulo): Promise<void>
  mostrar(sim: boolean): Promise<void>
  voltar(): Promise<void>
  recarregar(): Promise<void>
  /** Abre o site da conta no navegador do computador (plano B). */
  fora(conta: IdConta, jaTem?: boolean): Promise<void>
  fechar(): Promise<void>
  /** M58: o site de um guia (endereço fixo no processo principal) e o plano B no navegador do computador. */
  abrirGuia?(guia: IdGuiaSite, onde: Retangulo): Promise<void>
  foraGuia?(guia: IdGuiaSite): Promise<void>
  /** A cada página nova: o endereço e se a conta já ficou pronta. Devolve a função que para de ouvir. */
  aoMudarPagina(f: (p: PaginaNavegador) => void): () => void
}
