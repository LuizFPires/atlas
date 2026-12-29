// Luiz, 11/12/2026 06h15: "quando o usuário clicar aqui 'fiz, deu certo' o ATLAS já tinha que voltar construindo a obra".
// Regra fixa: obra parada (ninguém trabalhando, não pausada pela pessoa, não pronta) volta a trabalhar na hora.
import { textoDaTrava } from './explicar-trava'
import type { PontePainel } from './ponte-painel'

/** Devolve o recado para a conversa da Ajuda, ou null quando não havia nada a religar. Nunca lança. */
export async function voltarAObraDepoisDeResolver(painel: Pick<PontePainel, 'ler' | 'continuar'>, pasta: string): Promise<string | null> {
  let e
  try { e = await painel.ler(pasta) } catch { return null }
  if (!e || e.pausadaPorVoce || e.pct >= 100 || (Array.isArray(e.agora) && e.agora.length > 0)) return null
  // Com uma pergunta aberta, só a escolha faz a obra andar (FIO, 29/12/2026).
  if (e.vigia?.situacao === 'precisa-voce' && e.vigia.opcoes?.length) return 'A obra ainda espera a sua escolha. Feche a Ajuda, abra a obra e toque no aviso, embaixo à esquerda.'
  try {
    await painel.continuar(pasta)
    return 'Que bom que deu certo! A obra já voltou a trabalhar. Pode acompanhar no canteiro.'
  } catch (err) {
    return textoDaTrava(err, 'Ainda não consegui religar a obra.')
  }
}
