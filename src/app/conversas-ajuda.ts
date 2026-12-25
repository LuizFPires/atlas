// Luiz (25/12/2026 07h22): a conversa com o Claude de cada obra volta quando a Ajuda reabre (nesta sessão do Atlas, só na memória).
import type { Mensagem } from './Ajuda'

const conversas = new Map<string, Mensagem[]>()
export const conversaDaAjuda = (pasta: string | undefined): Mensagem[] | undefined => conversas.get(pasta ?? '')
export const guardarConversaDaAjuda = (pasta: string | undefined, m: Mensagem[]) => { conversas.set(pasta ?? '', m.slice(-40)) }
