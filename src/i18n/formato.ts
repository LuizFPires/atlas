// M31: o formato de data, hora e número segue o idioma da tela (o <html lang> que usarIdiomaNaTela grava).
// Em inglês: formato americano (mês/dia, 2:30 PM, 1,234) e o fuso do próprio computador. Em português: como sempre.

export const emIngles = () => typeof document !== 'undefined' && document.documentElement.lang === 'en'

/** 'en-US' para quem comprou em inglês; 'pt-BR' para o resto. */
export const localDaTela = (): string => (emIngles() ? 'en-US' : 'pt-BR')

/** Horário de Brasília em português; em inglês, undefined = o fuso do computador de quem usa. */
export const fusoDaTela = (): string | undefined => (emIngles() ? undefined : 'America/Sao_Paulo')
