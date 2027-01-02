// Ponte entre o front (React) e o app desktop (Electron). O front só conhece esta interface:
// a API do Electron fica atrás dela, então o CI (ubuntu) testa tudo sem empacotar nada.
import type { PonteObjetivo } from './ponte-objetivo'
import type { PonteMelhoria } from './ponte-melhoria'
import type { PonteNuvem } from './ponte-nuvem'
import type { PonteTestar } from './ponte-testar'
import type { PonteServidor } from './ponte-servidor'
import type { PonteArquivos } from './ponte-arquivos'
import type { PonteClaude } from './ponte-claude'
import type { PonteObras } from './ponte-obras'
import type { PonteConstrucao, PonteModoObra } from './ponte-construcao'
import type { PontePainel } from './ponte-painel'
import type { PonteEstilo } from './ponte-estilo'
import type { PontePrototipo } from './ponte-prototipo'
import type { PonteBatismo, PonteNomes } from './ponte-batismo'
import type { PonteConsulta } from './ponte-consulta'
import type { PonteTeste } from './ponte-teste'
import type { PontePosObra } from './ponte-posobra'
import type { PonteRevisao } from './ponte-revisao'
import type { PonteRetomar } from './ponte-retomar'
import type { PonteCota } from './ponte-cota'
import type { PonteOcorrencias } from './ponte-ocorrencia'
import type { PonteCelular } from './ponte-celular'
import type { PonteImportar } from './ponte-importar'
import type { PonteSistema } from './ponte-sistema'
import type { PonteAjuda } from './ponte-ajuda'
import type { PonteCasosAdmin } from './ponte-ajuda-casos'
import type { PontePublicar } from './ponte-publicar'
import type { PonteDominio } from './ponte-dominio'
import type { PonteLojas } from './ponte-lojas'
import type { PonteLancamento } from './ponte-lancamento'
import type { PonteVendas } from './ponte-vendas'
import type { PonteNoAr } from './ponte-no-ar'
import type { PontePolitica } from './ponte-politica'
import type { PonteKit } from '../kit/entrega-kit'
import type { PonteAtualizacao } from './NovaVersao'
import type { PonteIdeia } from './ponte-ideia'
import type { PonteNavegador } from './ponte-navegador'
import type { PonteContas } from './ponte-contas'
import type { PonteLigarContas } from './ponte-ligar-contas'
import type { PonteResend } from './ponte-resend'
import type { PonteTravas } from './ponte-travas'
import type { PontePlanilha } from './ponte-planilha'
import type { PonteTampa } from './Aprovar'

/** Cofre do sistema (Windows Credential Manager / DPAPI). NUNCA grava segredo em arquivo. */
export interface Cofre {
  guardar(chave: string, valor: string): Promise<void>
  ler(chave: string): Promise<string | null>
  apagar(chave: string): Promise<void>
}

export interface PonteDesktop {
  /** Argumentos de linha de comando do app (ex.: --tela=F02). */
  argv: string[]
  /** M46: 'mac' no Mac; sem o campo (versões antigas), Windows. */
  plataforma?: 'mac' | 'windows'
  /** M47: primeiro uso no Mac (o Atlas prepara o computador). Só existe no Mac. */
  prepararMac?: { estado(): Promise<EstadoPreparo | null>; iniciar(): Promise<EstadoPreparo | null> }
  cofre: Cofre
  /** Impressão digital do computador (SHA-256 hex, 64 caracteres). O id da máquina nunca sai em claro. */
  hashComputador(): Promise<string>
  /** Nome amigável do computador, só para mostrar na tela. */
  descricaoComputador(): Promise<string>
  /** Liga/desliga o bloqueio de suspensão (o computador é o canteiro). */
  impedirSono(ligado: boolean): Promise<void>
  /** Adaptadores reais injetados pelo preload (app/preload.cjs). Opcionais: o que faltar cai no *Indisponivel. */
  /** Avisa quando o código do link de instalação chega com o app já aberto (clique em "Liberar o Atlas" na página do e-mail). */
  /** Clicaram no aviso do computador: abre esta obra, no que ela precisa (Luiz, 26/12/2026). */
  aoAbrirObra?: (aviso: (obra: { pasta: string; nome: string }) => void) => () => void
  aoReceberLink?: (aviso: (token: string) => void) => void
  /** Compra de dentro do app: abre no navegador do cliente a página de pagamento (o processo principal só aceita a da Stripe). */
  pagamento?: { abrir(url: string): Promise<void> }
  /** M82: monta o app pronto (que é do cliente) como obra nova; devolve a pasta criada. */
  appsProntos?: { montar(segmento: string, nome: string): Promise<{ pasta: string; nome: string }>; enviar?(pasta: string, segmento: string): Promise<{ segmento: string; arquivos: number }> }
  /** Chamadas ao servidor de licenças pelo processo principal (a tela, em file://, é barrada pelo CORS do servidor). */
  servidor?: PonteServidor
  arquivos?: PonteArquivos
  obras?: PonteObras
  claude?: PonteClaude
  modos?: PonteModoObra
  construcao?: PonteConstrucao
  painel?: PontePainel
  retomar?: PonteRetomar
  estilo?: PonteEstilo
  prototipo?: PontePrototipo
  batismo?: PonteBatismo
  /** Teste grátis novo (19/12/2026): avisa o processo principal se este computador está no teste grátis do site (src/app/teste-gratis.ts). */
  testeGratis?: (v: boolean) => Promise<void>
  /** Teste grátis novo: o sisteminha funcionando no computador (degustacao/). */
  teste?: PonteTeste
  /** Conferir uma etapa já feita (18/12/2026): só lê o que foi decidido. */
  consulta?: PonteConsulta
  nomes?: PonteNomes
  posobra?: PontePosObra
  /** Revisão geral (07/12/2026): os especialistas conferem o sistema inteiro. */
  revisao?: PonteRevisao
  /** Melhoria no login (07/12/2026): trocar o link do e-mail por código. */
  melhoria?: PonteMelhoria
  /** M96: obra na nuvem do GitHub (computador ou nuvem). */
  nuvem?: PonteNuvem
  cota?: PonteCota
  ocorrencias?: PonteOcorrencias
  /** Agente de sucesso (27/12/2026): o objetivo da obra e a prova de que ele foi cumprido. */
  objetivo?: PonteObjetivo
  celular?: PonteCelular
  importar?: PonteImportar
  /** "Já tenho um sistema" (29/11/2026): traz um sistema feito fora do Atlas (sistema-existente.cjs). */
  sistema?: PonteSistema
  /** Avisos no celular para os clientes do cliente (29/11/2026). */
  avisos?: import('./ponte-avisos').PonteAvisos
  /** Agente de sucesso, parte 2 (27/12/2026): percebe quem travou e investiga com o Claude. */
  sucesso?: import('./sucesso/ponte-sucesso').PonteSucesso
  ajuda?: PonteAjuda
  /** Força total: abre o Claude de verdade, em qualquer momento. */
  forca?: import('./ponte-forca').PonteForca
  casos?: PonteCasosAdmin
  publicar?: PontePublicar
  /** Colocar no ar com um clique (M56, no-ar.cjs). */
  noAr?: PonteNoAr
  /** Domínio próprio (M57). */
  dominio?: PonteDominio
  /** Lojas (M59). */
  lojas?: PonteLojas
  /** Lançamento (M60). */
  lancamento?: PonteLancamento
  /** Página de vendas (M61). */
  vendas?: PonteVendas
  /** M65: o Atlas não constrói outro Atlas (politica.cjs). */
  politica?: PontePolitica
  /** Kit por obra (entrega-kit.ts): o processo principal guarda numa pasta temporária do app, fora da obra. */
  kit?: PonteKit
  /** Atualizador (atualizador.cjs): versão nova já baixada e "Atualizar agora". Só no Atlas instalado no Windows. */
  atualizacao?: PonteAtualizacao
  /** Roteiro da ideia (caminho novo): quais tópicos o relato já respondeu. */
  ideia?: PonteIdeia
  /** Navegador de verdade dentro do Atlas (tela das contas) e as contas vistas por ele. */
  navegador?: PonteNavegador
  contas?: PonteContas
  /** Ligar as contas a este computador (C1Contas): gh, Vercel e chave do Supabase. */
  ligarContas?: PonteLigarContas
  /** Resend, o carteiro (28/11/2026): 4ª conta, opcional. */
  resend?: PonteResend
  /** Testar a ideia (TI1TestarIdeia): agentes de IA olham o protótipo. */
  testar?: PonteTestar
  /** Fichas de trava na obra (T1Travas): site da trava e "deixar público até o GitHub voltar". */
  travas?: PonteTravas
  /** Começar por uma planilha (X1–X3): raio-X, o que entendi, voz. */
  planilha?: PontePlanilha
  /** O notebook é o canteiro (TP1Tampa). */
  tampa?: PonteTampa
}

declare global {
  interface Window { atlasDesktop?: PonteDesktop }
}

/** Cofre em memória: usado nos testes e no modo fixture. Some quando o app fecha (de propósito: não vai a disco). */
export function criarCofreMemoria(inicial: Record<string, string> = {}): Cofre {
  const m = new Map(Object.entries(inicial))
  return {
    async guardar(c, v) { m.set(c, v) },
    async ler(c) { return m.get(c) ?? null },
    async apagar(c) { m.delete(c) },
  }
}

/** Ponte de mentirinha (modo fixture / navegador de desenvolvimento). */
export function criarPonteFixture(argv: string[] = [], cofre: Cofre = criarCofreMemoria()): PonteDesktop {
  return {
    argv,
    cofre,
    hashComputador: async () => 'f'.repeat(64),
    descricaoComputador: async () => 'DESKTOP-FIXTURE · Windows 11',
    impedirSono: async () => {},
  }
}

export const ponteDoAmbiente = (): PonteDesktop | null => (typeof window !== 'undefined' ? (window.atlasDesktop ?? null) : null)

/** M47: um passo do primeiro uso no Mac (app/adaptadores/preparar-mac.cjs). */
export interface PassoPreparo { id: string; nome: string; txt: string; estado: 'fila' | 'agora' | 'esperando-voce' | 'pronto' | 'erro'; dica?: string }
export interface EstadoPreparo { passos: PassoPreparo[]; percentual: number; pronto: boolean }
