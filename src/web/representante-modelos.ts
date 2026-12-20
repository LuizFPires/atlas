// Luiz, 13/12/2026 (14h22): modelos de mensagem do representante (ideia 3 das referências de CRM).
// Textos que ele guarda e reusa no WhatsApp e no e-mail. Os campos entre chaves viram os dados da pessoa na hora de mandar.
export interface ModeloMensagem { id: string; titulo: string; texto: string }

export const CAMPOS_DO_MODELO: ReadonlyArray<{ campo: string; quer_dizer: string }> = [
  { campo: '{primeiro_nome}', quer_dizer: 'o primeiro nome da pessoa' },
  { campo: '{nome}', quer_dizer: 'o nome inteiro' },
  { campo: '{empresa}', quer_dizer: 'a empresa dela' },
  { campo: '{meu_nome}', quer_dizer: 'o seu primeiro nome' },
  { campo: '{meu_link}', quer_dizer: 'o seu link de venda' },
]

/** Os que já vêm prontos enquanto ele não salva os dele (ele pode mudar ou apagar). */
export const MODELOS_PRONTOS: readonly ModeloMensagem[] = [
  { id: 'pronto-boas-vindas', titulo: 'Boas-vindas', texto: 'Oi, {primeiro_nome}! Aqui é {meu_nome}, do Atlas. Que bom ter você com a gente. Qualquer dúvida para começar, é só me chamar por aqui.' },
  { id: 'pronto-pagamento', titulo: 'Lembrar o pagamento', texto: 'Oi, {primeiro_nome}! Tudo bem? Passando para lembrar que o pagamento do Atlas ficou em aberto. Se precisar do link de novo, é este: {meu_link}' },
  { id: 'pronto-como-vai', titulo: 'Como está indo?', texto: 'Oi, {primeiro_nome}! Como está indo com o Atlas? Se quiser, marcamos 15 minutos para eu te ajudar com o que estiver travando.' },
  { id: 'pronto-depois', titulo: 'Depois da conversa', texto: 'Oi, {primeiro_nome}! Obrigado pela conversa de hoje. Como combinamos, este é o meu link para assinar o Atlas: {meu_link}' },
]

/** Em inglês (Luiz, 19/12/2026): os mesmos modelos, com os mesmos campos, para o representante que usa o painel em inglês. */
export const MODELOS_PRONTOS_EN: readonly ModeloMensagem[] = [
  { id: 'pronto-boas-vindas', titulo: 'Welcome', texto: 'Hi, {primeiro_nome}! This is {meu_nome}, from Atlas. Great to have you with us. Any questions to get started, just message me here.' },
  { id: 'pronto-pagamento', titulo: 'Payment reminder', texto: 'Hi, {primeiro_nome}! How are you? Just a reminder that your Atlas payment is still open. If you need the link again, here it is: {meu_link}' },
  { id: 'pronto-como-vai', titulo: 'How is it going?', texto: 'Hi, {primeiro_nome}! How is it going with Atlas? If you like, we can book 15 minutes so I can help with whatever is holding you up.' },
  { id: 'pronto-depois', titulo: 'After the call', texto: 'Hi, {primeiro_nome}! Thanks for our call today. As we agreed, here is my link to subscribe to Atlas: {meu_link}' },
]

const emIngles = () => typeof document !== 'undefined' && document.documentElement.lang === 'en'
/** A mensagem pronta no idioma da tela do representante (vai para o cliente dele pelo WhatsApp ou e-mail). */
export const noIdioma = (pt: string, en: string): string => (emIngles() ? en : pt)
/** Os modelos prontos no idioma da tela. */
export const modelosProntos = (): readonly ModeloMensagem[] => (emIngles() ? MODELOS_PRONTOS_EN : MODELOS_PRONTOS)

const primeiro = (n: string) => n.trim().split(/\s+/)[0] ?? ''

export function preencherModelo(texto: string, d: { nome: string; empresa: string | null; meuNome: string; meuLink: string }): string {
  return texto
    .replace(/\s*\(\{empresa\}\)/g, d.empresa ? ` (${d.empresa})` : '')
    .replace(/\{primeiro_nome\}/g, primeiro(d.nome))
    .replace(/\{nome\}/g, d.nome.trim())
    .replace(/\{empresa\}/g, d.empresa ?? '')
    .replace(/\{meu_nome\}/g, primeiro(d.meuNome))
    .replace(/\{meu_link\}/g, d.meuLink)
    .replace(/ {2,}/g, ' ')
    .trim()
}
