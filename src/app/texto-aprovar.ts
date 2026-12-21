/** Texto do botão de aprovar as telas. Faltando telas: só "Aprovar as telas" (Luiz, 21/12/2026 06h10: a conta
 *  "44 telas (25 do celular e 19 do computador)" ficou grosseira). Tudo aprovado: diz o próximo passo. */
export function textoAprovar(faltamCelular: number, faltamComputador: number, seguir = 'abrir as contas'): string {
  if (faltamCelular + faltamComputador === 0) return `Telas aprovadas: ${seguir} →`
  return 'Aprovar as telas →'
}
