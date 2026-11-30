// M31, Task 7: o Claude fala inglês com quem comprou em inglês. As instruções do Atlas continuam em português (são para o
// Claude, não para o cliente); esta instrução, na frente de cada pedido (ou no prompt de sistema da linha de produção),
// muda só o que o cliente lê e o que a obra entrega. As chaves e os valores fixos do JSON pedido não mudam: o Atlas lê.
'use strict'

const INSTRUCAO_EN = [
  'LANGUAGE (rule from Atlas, above everything else about language): the owner of this Atlas bought it in English and is in the United States.',
  'Write EVERYTHING the customer will read in simple American English, for someone who does not code: summaries, questions, explanations,',
  'names and slogans, screens and their sample data, test personas and what they say, reports, the Atlas Help answers, commit',
  'messages, and the system you design or build (its screens, texts, emails, privacy page and docs).',
  'Wherever the instructions below say "português do Brasil", "português simples" or "em português", use simple American English instead.',
  'Money in US dollars (US$), dates as month/day, US examples (cities, names, phone formats). For the customer\'s own customers,',
  'prefer Stripe for payments and Vercel for domains (Pix, Asaas and Registro.br are Brazil-only).',
  'Do NOT translate the JSON format you are asked to return: keep every key and every fixed value (like "usaria", "nao", "duvida",',
  '"ajustar", "aprovado") exactly as written; only the free text inside the values goes in English.',
].join(' ')

/** Pedido de uma vez (disparo): a instrução vai na frente do texto. Português: igual. */
const pedidoNoIdioma = (idioma, pedido) => (idioma === 'en' ? `${INSTRUCAO_EN}\n\n${pedido}` : pedido)

/** Linha de produção (o pedido é um comando /construir, que não pode ganhar texto na frente): vai no prompt de sistema,
 *  só se o Claude instalado conhece a opção (uma opção desconhecida faria o Claude recusar o pedido). */
const argsIdioma = (recursos, idioma) => (idioma === 'en' && recursos && typeof recursos.tem === 'function' && recursos.tem('--append-system-prompt') ? ['--append-system-prompt', INSTRUCAO_EN] : [])

module.exports = { INSTRUCAO_EN, pedidoNoIdioma, argsIdioma }
