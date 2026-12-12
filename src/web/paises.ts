// Luiz, 11/12/2026 22h11: a lista de países (ISO 3166-1, 2 letras) para a cidade do cliente fora do Brasil e o mapa do mundo.
// O nome de cada país vem do próprio navegador (Intl.DisplayNames), no idioma da tela.
export const SIGLAS_PAISES: readonly string[] = 'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ')

export function nomePais(sigla: string, idioma = 'pt-BR'): string {
  try { return new Intl.DisplayNames([idioma], { type: 'region' }).of(sigla) ?? sigla } catch { return sigla }
}

/** Os países em ordem alfabética do nome, com o Brasil primeiro. */
export function paisesOrdenados(idioma = 'pt-BR'): { sigla: string; nome: string }[] {
  const lista = SIGLAS_PAISES.filter((s) => s !== 'BR').map((sigla) => ({ sigla, nome: nomePais(sigla, idioma) })).sort((a, b) => a.nome.localeCompare(b.nome, idioma))
  return [{ sigla: 'BR', nome: nomePais('BR', idioma) }, ...lista]
}

/** O país provável pelo idioma do navegador (ex.: en-US → US); sem país no idioma, null. */
export function paisDoNavegador(): string | null {
  try { const r = (navigator.language || '').split('-')[1]?.toUpperCase(); return r && SIGLAS_PAISES.includes(r) ? r : null } catch { return null }
}
