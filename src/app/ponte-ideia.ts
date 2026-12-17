import type { ResultadoPolitica } from './ponte-politica'
// Roteiro da ideia (caminho novo, pedido do Luiz em 23/11/2026). O adaptador real é app/adaptadores/ideia.cjs (Claude rápido, sem pasta).
export type IdTopico = 'problema' | 'quem' | 'primeiro' | 'essencial' | 'informacoes' | 'dinheiro' | 'hoje'

/** Os 7 tópicos do roteiro, na ordem (iguais a TOPICOS de ideia.cjs), com a dica que aparece no tópico da vez. */
export const TOPICOS: { id: IdTopico; pergunta: string; dica: string }[] = [
  { id: 'problema', pergunta: 'Qual problema você resolve?', dica: 'O que dá trabalho hoje? O que você quer que fique fácil?' },
  { id: 'quem', pergunta: 'Quem vai usar, e o que cada um pode ver?', dica: 'Você, a equipe, os clientes? Cada um entra com a sua senha? Quantas pessoas?' },
  { id: 'primeiro', pergunta: 'O que a pessoa faz primeiro?', dica: 'Conte o caminho. É pelo celular ou pelo computador?' },
  { id: 'essencial', pergunta: 'O que não pode faltar, e quais são as regras da casa?', dica: 'Prazos, limites, o que não pode acontecer.' },
  { id: 'informacoes', pergunta: 'Que informações aparecem?', dica: 'Telas, relatórios, fotos e arquivos.' },
  { id: 'dinheiro', pergunta: 'Tem dinheiro ou avisos?', dica: 'O sistema cobra alguém? Avisa por WhatsApp ou e-mail?' },
  { id: 'hoje', pergunta: 'Já usa alguma coisa hoje?', dica: 'Planilha, lista de clientes que você quer trazer.' },
]

/** Os assuntos que mudam a construção (iguais a ASSUNTOS de ideia.cjs) e o nome de cada um na tela (14/12/2026). */
export type IdAssunto = 'entra' | 'ver' | 'dinheiro' | 'regras' | 'avisos' | 'aparelho' | 'arquivos' | 'dados'
export const NOME_ASSUNTO: Record<IdAssunto, string> = { entra: 'Quem entra', ver: 'O que cada um vê', dinheiro: 'Dinheiro', regras: 'Regras do seu negócio', avisos: 'Avisos', aparelho: 'Celular ou computador', arquivos: 'Fotos e arquivos', dados: 'O que você já tem' }
/** Uma pergunta do que faltou decidir. Com opcoes: respostas prontas (recomendada = posição; varias = dá para marcar mais de uma). */
export type Faltou = { pergunta: string; porque: string; assunto?: string; opcoes?: { titulo: string; detalhe?: string }[]; recomendada?: number; varias?: boolean }

/** titulo: só no fim — 2 a 4 palavras do que o sistema faz (vira o nome da pasta; o nome de verdade vem no batismo). */
/** politica: só no fim — o porteiro do M65 (a ideia é um sistema que constrói sistemas?). */
/** frase e trecho (03/12/2026, "O que o Atlas entendeu"): só no fim — o sistema numa frase e o trecho ouvido de cada parte. */
export type Conferencia = { cobertos: { id: IdTopico; resumo: string; trecho?: string }[]; frase?: string; faltam: Faltou[]; titulo?: string; politica?: ResultadoPolitica; venda?: { paraVender: boolean; motivo: string } | null }

/** Sugestão do Atlas (17/12/2026): funcionalidade, boa prática, ideia do mercado, ou algo que a pessoa pediu na conversa. */
export interface SugestaoIdeia { tipo: 'funcionalidade' | 'boa-pratica' | 'mercado' | 'pedido'; titulo: string; porque: string; pedido: string }
export interface MensagemIdeia { quem: 'eu' | 'atlas'; texto: string }
export interface PonteIdeia {
  /** Quais tópicos o relato já respondeu. fim = true: também o que faltou decidir (no máximo 7 perguntas, só do que muda a construção). */
  conferir(relato: string, fim?: boolean): Promise<Conferencia>
  /** Depois das perguntas: o que enriquece o sistema e o cliente não falou (até 6). Nada entra sem ele incluir. */
  sugerir?(relato: string): Promise<{ sugestoes: SugestaoIdeia[] }>
  /** Conversa sobre a ideia: a resposta e, se fizer sentido, uma sugestão para incluir. */
  conversar?(relato: string, conversa: MensagemIdeia[], mensagem: string): Promise<{ resposta: string; sugestao?: SugestaoIdeia }>
}

/** Modo fixture: reconhece palavras simples de cada tópico, para a demonstração andar sem o Claude. */
const PISTAS: Record<IdTopico, RegExp> = {
  problema: /\b(problema|papel|trabalho|perco|demora|hoje [ée])\b/i,
  quem: /\b(quem vai usar|usar|funcion[aá]rios?|clientes?|equipe|pedreiros?)\b/i,
  primeiro: /\b(abre|primeiro|entra|come[çc]a)\b/i,
  essencial: /\b(n[aã]o pode faltar|essencial|principal|precisa ter)\b/i,
  informacoes: /\b(relat[oó]rio|ver as|n[uú]meros|horas|total)\b/i,
  hoje: /\b(planilha|caderno|uso hoje|outro aplicativo)\b/i,
  dinheiro: /\b(pix|cart[aã]o|cobra|paga|whatsapp|aviso|lembrete)\b/i,
}
export function criarIdeiaFixture(): PonteIdeia {
  return {
    async conferir(relato, fim) {
      const cobertos = TOPICOS.filter((t) => PISTAS[t.id].test(relato)).map((t) => ({ id: t.id, resumo: 'Você já contou isso.' }))
      const faltam: Faltou[] = fim && cobertos.length < TOPICOS.length ? [{ assunto: 'entra', pergunta: 'Como as pessoas entram no sistema?', porque: 'Muda as telas e a segurança: com login, cada um só vê o que é dele.', opcoes: [{ titulo: 'Cada um com o seu acesso', detalhe: 'Entra com e-mail e senha' }, { titulo: 'Só eu uso' }], recomendada: 0, varias: false }] : []
      return fim ? { cobertos: cobertos.map((c) => ({ ...c, trecho: relato.split(/\s+/).slice(0, 8).join(' ') })), faltam, titulo: 'Meu sistema', frase: 'O sistema que você contou, do jeito que você contou.' } : { cobertos, faltam }
    },
  }
}

/** Sem o Atlas instalado: o roteiro fica como guia, sem marcar sozinho. */
export const ideiaIndisponivel: PonteIdeia = { async conferir() { return { cobertos: [], faltam: [] } } }
