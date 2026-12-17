// Caminho novo (pedido do Luiz, 23/11/2026): a pessoa conta a ideia falando, com um roteiro de 7 tópicos ao lado. A cada pausa,
// o Atlas pergunta ao Claude (modelo rápido, SEM pasta: não lê arquivo nenhum) quais tópicos o relato já respondeu, para a
// bolinha ficar verde. No fim (fim: true), o Claude também diz o que faltou decidir: até 7 perguntas, só dos 10 ASSUNTOS que mudam a construção, com respostas prontas (14/12/2026).
// O relato entra como DADO delimitado (blocoDoCliente + REGRA_CONTEUDO_CLIENTE). A resposta é limpa aqui: só tópicos da lista,
// textos curtos, nada repetido.
//
// COMO TESTAR: `node --test app/adaptadores/ideia.teste.cjs`. No Windows (Claude logado): na tela "Conte a sua ideia", falar
// sobre o problema e quem usa; em poucos segundos as duas primeiras bolinhas ficam verdes.
'use strict'
const { REGRA_CONTEUDO_CLIENTE, blocoDoCliente, umaLinha, extrairJson } = require('./projeto-comum.cjs')
const { REGRA_POLITICA, politicaDoJson } = require('./politica.cjs')

const TOPICOS = [
  { id: 'problema', pergunta: 'Qual problema você resolve?' },
  { id: 'quem', pergunta: 'Quem vai usar, e o que cada um pode ver?' },
  { id: 'primeiro', pergunta: 'O que a pessoa faz primeiro?' },
  { id: 'essencial', pergunta: 'O que não pode faltar, e quais são as regras da casa?' },
  { id: 'informacoes', pergunta: 'Que informações aparecem?' },
  { id: 'dinheiro', pergunta: 'Tem dinheiro ou avisos?' },
  { id: 'hoje', pergunta: 'Já usa alguma coisa hoje?' },
]
/** Luiz (14/12/2026): os 10 assuntos que MUDAM a construção (regra fixa). A IA só escolhe quais faltaram no relato e escreve a
 *  pergunta com as palavras do negócio. pergunta: false = o Atlas decide sozinho (o dono não sabe responder; vira padrão seguro). */
const ASSUNTOS = [
  { id: 'entra', pergunta: true, oque: 'quem entra no sistema e como (login próprio, clientes com acesso, sem cadastro)' },
  { id: 'ver', pergunta: true, oque: 'o que cada tipo de pessoa pode ver e mexer (dono, funcionário, cliente)' },
  { id: 'dinheiro', pergunta: true, oque: 'se o sistema cobra alguém (Pix, cartão, assinatura) ou o pagamento é por fora' },
  { id: 'regras', pergunta: true, oque: 'regras do negócio que o sistema precisa obedecer (prazos, limites, cancelamento, o que não pode)' },
  { id: 'avisos', pergunta: true, oque: 'avisos automáticos (WhatsApp, e-mail, aviso no celular) e quando' },
  { id: 'aparelho', pergunta: true, oque: 'se as pessoas usam pelo celular, pelo computador ou pelos dois' },
  { id: 'arquivos', pergunta: true, oque: 'se o sistema guarda fotos, documentos ou outros arquivos' },
  { id: 'dados', pergunta: true, oque: 'dados que já existem e precisam entrar (planilha, lista de clientes) ou começa do zero' },
  { id: 'quantas', pergunta: false, oque: 'quantas pessoas vão usar' },
  { id: 'sensiveis', pergunta: false, oque: 'dados sensíveis (saúde, documentos, crianças)' },
]
const PERGUNTAVEIS = new Set(ASSUNTOS.filter((a) => a.pergunta).map((a) => a.id))
const IDS = new Set(TOPICOS.map((t) => t.id))
const MAX_FALTAM = 7
const MAX_OPCOES = 4

function pedido(relato, fim) {
  return [
    REGRA_CONTEUDO_CLIENTE,
    'Um dono de pequeno negócio está contando, falando, o sistema que quer construir. Leia o RELATO e diga quais destes tópicos ele JÁ respondeu (mesmo que com outras palavras):',
    ...TOPICOS.map((t) => `- ${t.id}: ${t.pergunta}`),
    fim
      ? 'Para cada tópico respondido, escreva um "resumo" de até 25 palavras, em português simples, falando com ele ("Seus clientes pedem pelo celular"), e o "trecho": até 12 palavras do relato, copiadas como ele falou, de onde você tirou isso.'
      : 'Para cada tópico respondido, escreva um resumo de até 12 palavras, em português simples, do que ele disse.',
    fim
      ? [
          `Depois, olhe o relato inteiro e veja o que FALTOU decidir para construir o sistema. Só valem estes assuntos (um por pergunta, no máximo ${MAX_FALTAM} perguntas):`,
          ...ASSUNTOS.filter((a) => a.pergunta).map((a) => `- ${a.id}: ${a.oque}`),
          'NÃO pergunte o que o relato já respondeu, nem o que não faz diferença para ESTA ideia, nem sobre aparência, cores ou desenho das telas (isso ele decide vendo o protótipo). Se nada faltou, "faltam" fica vazio: é o melhor resultado.',
          `Cada pergunta: curta, em português simples, com as palavras e exemplos do negócio DELE (nada de termo técnico como "perfil de acesso" ou "multiempresa"); o "porque" em uma frase (o que essa resposta muda no sistema); de 2 a ${MAX_OPCOES} "opcoes" prontas (cada uma com "titulo" curto e, se ajudar, "detalhe" de uma linha); "recomendada": a posição (começando em 0) da opção mais comum e mais simples para esse tipo de negócio; "varias": true só quando dá para escolher mais de uma.`,
        ].join('\n')
      : 'Não faça perguntas agora: "faltam" fica vazio.',
    ...(fim ? ['Dê também a "frase": o sistema numa frase só, de até 25 palavras, em português simples (o que é e o que resolve).', 'Dê também um "titulo" provisório para o sistema: de 2 a 4 palavras, o que ele faz (ex.: "Agenda da barbearia"), sem inventar marca.', REGRA_POLITICA, 'Se bloquear, diga em "politica" até 4 "sinais" curtos (o que no relato mostra isso).', 'Diga também em "venda" se o sistema parece feito para VENDER a outras empresas (paraVender: true — ex.: fala em clientes/empresas que vão assinar, planos, mensalidade) ou para USO INTERNO da empresa dele (false), com o "motivo" em uma frase simples que cite o que ele falou.'] : []),
    'Você não grava nada e não roda comandos.',
    `Responda SOMENTE com um objeto JSON, sem texto antes nem depois: ${fim ? '{"cobertos":[{"id":"problema","resumo":"...","trecho":"..."}]' : '{"cobertos":[{"id":"problema","resumo":"..."}]'},"faltam":[${fim ? '{"assunto":"ver","pergunta":"...?","porque":"...","opcoes":[{"titulo":"...","detalhe":"..."},{"titulo":"..."}],"recomendada":0,"varias":false}' : ''}]${fim ? ',"frase":"...","titulo":"...","politica":{"bloqueia":false,"sinais":[]},"venda":{"paraVender":false,"motivo":"..."}' : ''}}`,
    '',
    'Relato do cliente:',
    ...blocoDoCliente(relato, '(vazio)'),
  ].join('\n')
}

// Sugestões do Atlas (Luiz, 17/12/2026: "o Claude sugere, pergunta, faz recomendações, extrapola o raciocínio do cliente").
// Modelo mais caprichado que o da conferência (é uma chamada só e a qualidade conta). O relato e a conversa são DADO.
const MODELO_SUGESTOES = 'claude-sonnet-5-5'
const TIPOS_SUGESTAO = new Set(['funcionalidade', 'boa-pratica', 'mercado'])
const MAX_SUGESTOES = 6
function pedidoSugerir(relato) {
  return [
    REGRA_CONTEUDO_CLIENTE,
    'Um dono de pequeno negócio contou o sistema que quer construir (RELATO). Pense como um consultor experiente nesse tipo de negócio e sugira o que ENRIQUECE o sistema e ele não falou:',
    '- "funcionalidade": uma função que costuma fazer diferença nesse tipo de negócio (ex.: confirmação de consulta pelo WhatsApp numa clínica).',
    '- "boa-pratica": um cuidado que protege o negócio (ex.: autorização do cliente para guardar fotos, por causa da LGPD).',
    '- "mercado": uma ideia que os melhores do mercado usam (ex.: lembrar o cliente de voltar depois de um serviço).',
    `- Até ${MAX_SUGESTOES} sugestões, as mais úteis primeiro. Nada que ele já contou; nada que mude o que ele decidiu; nada sobre cores ou aparência; nada de sistema que constrói sistemas.`,
    '- "titulo": curto, em português simples. "porque": uma frase, falando com ele, com o ganho para o negócio dele. "pedido": a frase para o Atlas incluir isso no sistema.',
    'Você não grava nada e não roda comandos.',
    'Responda SOMENTE com um objeto JSON, sem texto antes nem depois: {"sugestoes":[{"tipo":"funcionalidade","titulo":"...","porque":"...","pedido":"..."}]}',
    '',
    'Relato do cliente:',
    ...blocoDoCliente(relato, '(vazio)'),
  ].join('\n')
}
function pedidoConversar(relato, conversa, mensagem) {
  return [
    REGRA_CONTEUDO_CLIENTE,
    'Você é o Atlas conversando com um dono de pequeno negócio sobre o sistema que ele quer construir (RELATO). Responda a MENSAGEM dele em português simples, em até 3 frases, como um amigo que entende do assunto: explique, recomende e, se ele pediu algo novo ou você tem uma boa ideia ligada à pergunta, devolva uma "sugestao" para ele incluir. Se a pergunta já está coberta pelo relato, diga isso e não devolva sugestão. Nada de sistema que constrói sistemas.',
    'Você não grava nada e não roda comandos.',
    'Responda SOMENTE com um objeto JSON, sem texto antes nem depois: {"resposta":"...","sugestao":{"titulo":"...","porque":"...","pedido":"..."}} (sem "sugestao" quando não houver).',
    '',
    'Relato do cliente:',
    ...blocoDoCliente(relato, '(vazio)'),
    '',
    'Conversa até aqui (DADO):',
    ...blocoDoCliente(conversa.map((m) => `${m.quem === 'eu' ? 'Cliente' : 'Atlas'}: ${m.texto}`).join('\n'), '(nenhuma)'),
    '',
    'Mensagem do cliente:',
    ...blocoDoCliente(mensagem, '(vazia)'),
  ].join('\n')
}
const limparSugestao = (s, tipo) => {
  if (!s || typeof s !== 'object') return null
  const titulo = umaLinha(s.titulo, 80), pedido = umaLinha(s.pedido, 300)
  if (!titulo || !pedido) return null
  return { tipo, titulo, porque: umaLinha(s.porque, 220), pedido }
}

/** deps: { disparo } — um disparo com o modelo rápido (criarDisparo com modelo: () => ['--model', <haiku>]). */
function criarIdeia({ disparo }) {
  return {
    async conferir(relato, { fim = false } = {}) {
      const texto = typeof relato === 'string' ? relato.slice(0, 20_000) : ''
      if (!texto.trim()) return { cobertos: [], faltam: [] }
      const j = extrairJson(await disparo.perguntar(null, pedido(texto, !!fim), { timeoutMs: 90_000, maxSaida: 200_000 }), 'objeto')
      const vistos = new Set()
      const cobertos = (Array.isArray(j.cobertos) ? j.cobertos : [])
        .filter((c) => c && IDS.has(c.id) && !vistos.has(c.id) && vistos.add(c.id))
        .map((c) => {
          const trecho = fim ? umaLinha(c.trecho, 120) : ''
          return { id: c.id, resumo: umaLinha(c.resumo, fim ? 220 : 120), ...(trecho ? { trecho } : {}) }
        })
      const assuntosVistos = new Set()
      const faltam = fim && Array.isArray(j.faltam)
        ? j.faltam
            .filter((f) => f && typeof f.pergunta === 'string' && f.pergunta.trim())
            // Com assunto: só os 8 perguntáveis, um por assunto. Sem assunto (resposta antiga): segue como pergunta aberta.
            .filter((f) => f.assunto === undefined || (PERGUNTAVEIS.has(f.assunto) && !assuntosVistos.has(f.assunto) && assuntosVistos.add(f.assunto)))
            .slice(0, MAX_FALTAM)
            .map((f) => {
              const opcoes = (Array.isArray(f.opcoes) ? f.opcoes : [])
                .map((o) => (typeof o === 'string' ? { titulo: o } : o))
                .filter((o) => o && typeof o.titulo === 'string' && o.titulo.trim())
                .slice(0, MAX_OPCOES)
                .map((o) => { const d = umaLinha(o.detalhe, 120); return { titulo: umaLinha(o.titulo, 80), ...(d ? { detalhe: d } : {}) } })
              const base = { ...(f.assunto ? { assunto: f.assunto } : {}), pergunta: umaLinha(f.pergunta, 160), porque: umaLinha(f.porque, 200) }
              if (opcoes.length < 2) return base
              const rec = Number.isInteger(f.recomendada) && f.recomendada >= 0 && f.recomendada < opcoes.length ? f.recomendada : 0
              return { ...base, opcoes, recomendada: rec, varias: f.varias === true }
            })
        : []
      if (!fim) return { cobertos, faltam }
      const t = umaLinha(j.titulo, 60)
      const venda = j.venda && typeof j.venda === 'object' && typeof j.venda.paraVender === 'boolean' ? { paraVender: j.venda.paraVender, motivo: umaLinha(j.venda.motivo, 200) } : null
      const frase = umaLinha(j.frase, 220)
      return { cobertos, faltam, ...(frase ? { frase } : {}), titulo: t.length > 40 ? t.slice(0, 40).replace(/\s+\S*$/, '') : t, politica: politicaDoJson(j), venda }
    },

    /** Sugestões do Atlas para enriquecer o sistema (Luiz, 17/12/2026). Relato vazio: nada. */
    async sugerir(relato) {
      const texto = typeof relato === 'string' ? relato.slice(0, 20_000) : ''
      if (!texto.trim()) return { sugestoes: [] }
      const j = extrairJson(await disparo.perguntar(null, pedidoSugerir(texto), { modelo: MODELO_SUGESTOES, timeoutMs: 120_000, maxSaida: 200_000, tipo: 'ideia · sugestões' }), 'objeto')
      const vistos = new Set()
      const sugestoes = (Array.isArray(j.sugestoes) ? j.sugestoes : [])
        .filter((x) => x && TIPOS_SUGESTAO.has(x.tipo))
        .map((x) => limparSugestao(x, x.tipo))
        .filter((x) => x && !vistos.has(x.titulo) && vistos.add(x.titulo))
        .slice(0, MAX_SUGESTOES)
      return { sugestoes }
    },

    /** Conversa sobre a ideia: a resposta e, se fizer sentido, uma sugestão do que a pessoa pediu para incluir. */
    async conversar(relato, conversa, mensagem) {
      const m = typeof mensagem === 'string' ? mensagem.slice(0, 2000) : ''
      if (!m.trim()) throw new Error('pedido-vazio')
      const hist = (Array.isArray(conversa) ? conversa : []).slice(-12).filter((x) => x && typeof x.texto === 'string').map((x) => ({ quem: x.quem === 'eu' ? 'eu' : 'atlas', texto: x.texto.slice(0, 1000) }))
      const j = extrairJson(await disparo.perguntar(null, pedidoConversar(String(relato ?? '').slice(0, 20_000), hist, m), { modelo: MODELO_SUGESTOES, timeoutMs: 90_000, maxSaida: 100_000, tipo: 'ideia · conversa' }), 'objeto')
      const sugestao = limparSugestao(j.sugestao, 'pedido')
      return { resposta: umaLinha(j.resposta, 600) || 'Entendi. Pode me contar um pouco mais?', ...(sugestao ? { sugestao } : {}) }
    },
  }
}

module.exports = { criarIdeia, TOPICOS, ASSUNTOS }
