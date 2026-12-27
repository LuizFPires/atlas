// O que a tela diz depois de testar a chave de um serviço de fora (Luiz, 26/12/2026): cada falha com o motivo e o que fazer, sem jargão.
import type { RespostaChave, ResultadoChave } from './ponte-posobra'

export interface TextoChave { certo: boolean; titulo: string; fazer: string; /** Botão que resolve. */ botao?: 'saldo' | 'chaves' | 'testar' }

const RESULTADO: Record<ResultadoChave, TextoChave> = {
  ok: { certo: true, titulo: 'A chave funciona.', fazer: 'O sistema já pode usar o serviço.' },
  'sem-teste': { certo: true, titulo: 'A chave está guardada.', fazer: 'O teste de verdade acontece depois de publicar, usando o sistema.' },
  'sem-saldo': { certo: false, titulo: 'A chave está certa, mas a conta está sem saldo.', fazer: 'Ponha saldo no site do serviço e teste de novo. Não precisa colar a chave outra vez.', botao: 'saldo' },
  teto: { certo: false, titulo: 'A conta chegou no teto de gasto do mês.', fazer: 'Aumente o teto no site do serviço e teste de novo.', botao: 'saldo' },
  recusada: { certo: false, titulo: 'O serviço não reconhece esta chave.', fazer: 'Ela pode ter sido apagada. Crie outra no site e cole aqui. Nada foi guardado.', botao: 'chaves' },
  'sem-permissao': { certo: false, titulo: 'Esta chave não tem permissão para isso.', fazer: 'Crie outra chave no site, sem limitar o que ela pode fazer. Nada foi guardado.', botao: 'chaves' },
  'fora-do-ar': { certo: true, titulo: 'A chave está guardada, mas o serviço não respondeu ao teste.', fazer: 'Pode ser a internet ou o serviço fora do ar. Teste de novo daqui a pouco.', botao: 'testar' },
  'nao-sei': { certo: true, titulo: 'A chave está guardada, mas o teste não deu uma resposta clara.', fazer: 'Teste de novo daqui a pouco.', botao: 'testar' },
}
export function textoDaChave(r: RespostaChave): TextoChave {
  if ('erro' in r) {
    if (r.erro === 'chave-vazia') return { certo: false, titulo: 'Cole a chave no campo.', fazer: 'Ela ainda está vazia.' }
    if (r.erro === 'chave-de-outro') return { certo: false, titulo: `Esta chave é de outro serviço: ${r.outroNome ?? ''}.`, fazer: 'Copie a chave do serviço certo. Nada foi guardado.', botao: 'chaves' }
    return { certo: false, titulo: 'Faltou um pedaço da chave.', fazer: 'Copie pelo botão de copiar do site, sem selecionar com o mouse. Nada foi guardado.', botao: 'chaves' }
  }
  return textoDoResultado(r.resultado)
}
export const textoDoResultado = (r: string): TextoChave => RESULTADO[r as ResultadoChave] ?? RESULTADO['nao-sei']
