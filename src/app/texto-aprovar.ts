/** Texto do botão de aprovar as telas. Com telas faltando no celular e no computador, diz quantas de cada:
 *  a aba mostra um aparelho só e a numeração é a do protótipo inteiro (Luiz, 20/12/2026 15h19). */
export function textoAprovar(faltamCelular: number, faltamComputador: number, seguir: string): string {
  const faltam = faltamCelular + faltamComputador
  if (faltam === 0) return `Telas aprovadas: ${seguir} →`
  if (faltam === 1) return `Aprovar a 1 tela que falta e ${seguir} →`
  if (faltamCelular > 0 && faltamComputador > 0) return `Aprovar as ${faltam} telas que faltam (${faltamCelular} do celular e ${faltamComputador} do computador) e ${seguir} →`
  return `Aprovar as ${faltam} telas que faltam e ${seguir} →`
}
