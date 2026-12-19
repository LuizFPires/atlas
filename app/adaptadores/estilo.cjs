// Adaptador real do PonteEstilo (src/app/ponte-estilo.ts) — processo principal do Electron (só Windows).
//
// O QUE FAZ
//  propor(entrada, pasta?): o Claude lê as referências e o sentimento (DADO delimitado, por stdin) e devolve 3 estilos em JSON.
//    O Claude é SÓ LEITOR (ver projeto-comum.cjs): com `pasta` ele pode olhar os prints em estilo/referencias da obra (Read/Glob/Grep);
//    sem `pasta` não tem ferramenta nenhuma. A resposta é VALIDADA antes de ir à tela: exatamente 3, cores #rrggbb, cantos Npx,
//    fonte só de uma LISTA FECHADA (o Claude escolhe o nome; o CSS é nosso), textos limpos por comoDado, nada de URL/HTML.
//    Links das referências são lidos como TEXTO (WebFetch/WebSearch negados: o Claude não sai pela rede por causa de um link do cliente).
//  materializar(pasta, origem): grava o design-system.md na RAIZ da obra com flag 'wx' num nome livre (design-system-2.md...);
//    NUNCA sobrescreve. Se o cliente trouxe o design-system.md pronto (identidade.prontoDS), ele PREVALECE: só confere que o arquivo
//    existe na obra e devolve o caminho (nenhum esqueleto é gerado). A origem vem da tela e é revalidada aqui (não confia no renderer).
//  Upload de referências/logo/manual é da PonteArquivos (arquivos.cjs), não deste adaptador.
//
// COMO TESTAR (Windows, Claude logado): criar uma obra, subir 1-2 prints de referência, escolher sentimentos e "Mostrar 3 estilos":
// aparecem 3 cartões; escolher um cria <obra>\design-system.md; repetir cria design-system-2.md (o primeiro não muda).
// Sem Claude: `node --test app/adaptadores/*.teste.cjs`.
'use strict'
const fs = require('node:fs')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaDaObra } = require('./obra-fs.cjs')
const designSystem = require('./design-system.cjs')
const { REGRA_CONTEUDO_CLIENTE, blocoDoCliente, umaLinha, extrairJson, gravarSemSobrescrever, garantirSubpasta } = require('./projeto-comum.cjs')
const crypto = require('node:crypto')
const path = require('node:path')
const { ARRUMACAO, REGRAS_DE_UI } = require('./jeitos-arrumacao.cjs')

/** Lista fechada de letras (o Claude escolhe o NOME; o valor CSS é nosso). Os valores batem com ESTILOS_EXEMPLO do front. */
const FONTES = Object.freeze({
  Geist: "'Geist', system-ui, sans-serif",
  Fraunces: "'Fraunces', Georgia, serif",
  Georgia: 'Georgia, serif',
  Arial: 'Arial, sans-serif',
  Verdana: 'Verdana, sans-serif',
  'Trebuchet MS': "'Trebuchet MS', sans-serif",
  'Times New Roman': "'Times New Roman', serif",
  Sistema: 'system-ui, sans-serif',
})
const COR = /^#[0-9a-fA-F]{6}$/
const RAIO = /^\d{1,2}px$/

/** Valida e limpa um estilo (do Claude ou da tela). null = recusa. */
function estiloValido(e, { aceitaNomeDeFonte = false } = {}) {
  if (!e || typeof e !== 'object') return null
  const cores = ['fundo', 'topo', 'topoTxt', 'destaque', 'destTxt', 'linha']
  if (!cores.every((k) => typeof e[k] === 'string' && COR.test(e[k]))) return null
  if (typeof e.raio !== 'string' || !RAIO.test(e.raio)) return null
  let fonte = null
  if (typeof e.fonte === 'string') {
    if (Object.values(FONTES).includes(e.fonte)) fonte = e.fonte
    else if (aceitaNomeDeFonte && Object.hasOwn(FONTES, e.fonte)) fonte = FONTES[e.fonte]
    else if (aceitaNomeDeFonte) fonte = FONTES.Geist // nome fora da lista: cai na letra do Atlas
  }
  if (!fonte) return null
  const nome = umaLinha(e.nome, 40)
  if (!nome) return null
  const id = typeof e.id === 'string' && /^[a-z0-9][a-z0-9-]{0,30}$/.test(e.id) ? e.id : (nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'estilo')
  return { id, nome, de: umaLinha(e.de, 160), fundo: e.fundo, topo: e.topo, topoTxt: e.topoTxt, destaque: e.destaque, destTxt: e.destTxt, linha: e.linha, raio: e.raio, fonte }
}

/** Amostra da tela inicial do sistema (Luiz, 29/11/2026): só textos curtos, sem < > (vira texto na tela, nunca HTML). */
const txt = (t, max) => umaLinha(String(t ?? '').replace(/[<>]/g, ''), max)
function telaValida(t) {
  if (!t || typeof t !== 'object') return undefined
  const titulo = txt(t.titulo, 40)
  const itens = (Array.isArray(t.itens) ? t.itens : []).slice(0, 3).map((i) => ({ nome: txt(i && i.nome, 28), detalhe: txt(i && i.detalhe, 36), valor: txt(i && i.valor, 14) })).filter((i) => i.nome)
  if (!titulo || itens.length === 0) return undefined
  const c = t.cartao && typeof t.cartao === 'object' ? t.cartao : {}
  const abas = (Array.isArray(t.abas) ? t.abas : []).slice(0, 4).map((a) => txt(a, 12)).filter(Boolean)
  return { titulo, saudacao: txt(t.saudacao, 40), cartao: { rotulo: txt(c.rotulo, 28), valor: txt(c.valor, 16), detalhe: txt(c.detalhe, 40) }, itens, botao: txt(t.botao, 24) || 'Começar', abas: abas.length >= 2 ? abas : ['Início', 'Agenda', 'Mais'] }
}

/** Resposta do Claude -> exatamente 3 estilos válidos (ids únicos), senão lança 'estilos-invalidos'. */
function estilosDoTexto(texto) {
  const arr = extrairJson(texto, 'array')
  const vistos = new Set()
  const out = []
  for (const bruto of arr) {
    const lido = estiloValido(bruto, { aceitaNomeDeFonte: true })
    if (!lido) continue
    // Dá para ler? Texto ilegível em cima do topo ou do botão é trocado aqui, antes de o cliente ver (design-system.cjs).
    const e = designSystem.acertarEstilo(lido).estilo
    let id = e.id
    for (let i = 2; vistos.has(id); i++) id = `${e.id}-${i}`
    vistos.add(id)
    const tela = telaValida(bruto && bruto.tela)
    out.push({ ...e, id, ...(tela ? { tela } : {}) })
  }
  if (out.length < 3) throw new Error('estilos-invalidos')
  return out.slice(0, 3)
}

function montarPedidoPropor(entrada) {
  const refs = Array.isArray(entrada.referencias) ? entrada.referencias.slice(0, 30) : []
  const sent = Array.isArray(entrada.sentimentos) ? entrada.sentimentos.slice(0, 20).map(String) : []
  return [
    REGRA_CONTEUDO_CLIENTE,
    '',
    'Proponha 3 estilos visuais DIFERENTES para o sistema do cliente, a partir das referências e do sentimento abaixo.',
    'Se houver prints em estilo/referencias, você pode olhá-los. Links são só texto: não tente abrir.',
    'Referência "marca: Nome" é só o nome de uma marca (o cliente falou, sem link): use o que você já sabe do visual dela. Não tente buscar na internet.',
    'Leia prototipo/relato.md (o que o cliente contou do sistema) e, em cada estilo, mande em "tela" os textos da TELA INICIAL desse sistema, como ela vai ser de verdade (os mesmos textos nos 3): título, saudação, um cartão de destaque (rótulo, valor, detalhe), 3 itens de lista (nome, detalhe, valor), o botão principal e 4 abas do menu de baixo. Textos curtos, em português, do negócio dele. Sem relato, invente com base nas referências.',
    `Responda SOMENTE com um array JSON de 3 itens, sem texto antes nem depois, no formato: [{"id":"curto-sem-espaco","nome":"até 40 letras","de":"até 160 letras: de onde veio a inspiração, em português simples","fundo":"#rrggbb","topo":"#rrggbb","topoTxt":"#rrggbb","destaque":"#rrggbb","destTxt":"#rrggbb","linha":"#rrggbb","raio":"10px","fonte":"uma de: ${Object.keys(FONTES).join(' | ')}","tela":{"titulo":"...","saudacao":"...","cartao":{"rotulo":"...","valor":"...","detalhe":"..."},"itens":[{"nome":"...","detalhe":"...","valor":"..."}],"botao":"...","abas":["...","...","...","..."]}}]`,
    '',
    'Referências:',
    ...blocoDoCliente(refs.map((r) => `${String(r && r.tipo)}: ${String(r && r.valor)}`).join('\n'), '(nenhuma)'),
    '',
    'Sentimento desejado:',
    ...blocoDoCliente([...sent, String(entrada.extra ?? '')].join('\n'), '(não informado)'),
  ].join('\n')
}

/** Espelho de montarDesignSystemMd (src/app/ponte-estilo.ts), mas já com tudo que veio da tela revalidado/limpo. */
function montarDesignSystemMd(origem) {
  if (origem.tipo === 'identidade') {
    const arquivos = origem.arquivos
    return [
      '# Design system da obra', '', `> ${REGRA_CONTEUDO_CLIENTE}`, '',
      'Origem: identidade visual que o cliente já tem. O Claude lê os arquivos abaixo e completa este documento.', '',
      '## Arquivos do cliente',
      ...(arquivos.length ? arquivos.map((a) => `- estilo/identidade/${a}`) : ['- (nenhum arquivo)']), '',
      '## Cores e links informados',
      ...blocoDoCliente(origem.cores, '(o Claude tira das imagens enviadas)'), '',
    ].join('\n')
  }
  const e = origem.estilo
  // Completo e por regra fixa (05/12/2026): cores conferidas, letras, espaços, componentes, celular e as variáveis CSS.
  return designSystem.montarDesignSystem(e, { cabecalho: [`> ${REGRA_CONTEUDO_CLIENTE}`], sentimentos: blocoDoCliente(origem.sentimentos.join('\n'), 'não informado') })
}

// ---- Os 10 jeitos de usar (milestone 152) ----
const MAX_FRASES = 800
const MAX_FRASE = 240

/** As frases das telas dos jeitos que a tela manda: lista de textos curtos, senão 'frases-invalidas'. */
function frasesDeEntrada(frases) {
  if (!Array.isArray(frases) || frases.length === 0 || frases.length > MAX_FRASES) throw new Error('frases-invalidas')
  if (!frases.every((f) => typeof f === 'string' && f.length > 0 && f.length <= MAX_FRASE)) throw new Error('frases-invalidas')
  return frases
}

/** Resposta do Claude -> exatamente `n` frases, na ordem; marcação vira texto simples. A tela ainda limpa e escapa tudo. */
function frasesDoTexto(texto, n) {
  const arr = extrairJson(texto, 'array')
  if (arr.length !== n || !arr.every((f) => typeof f === 'string')) throw new Error('frases-invalidas')
  return arr.map((f) => txt(f, MAX_FRASE))
}

// Os temas das imagens das telas (Luiz, 16/12/2026). A mesma lista de src/app/jeitos/arte.ts (arte.test.ts confere).
const CORES_IDEIA = ['quentes', 'frias']
const TEMAS = ['barbearia', 'financas', 'comida', 'saude', 'loja', 'educacao', 'obra', 'fitness', 'geral']
/** A resposta do Claude: as n frases e, por último, o tema. Sem o tema (ou fora da lista), vale 'geral'. */
function frasesETema(texto, n) {
  const arr = extrairJson(texto, 'array')
  if ((arr.length < n || arr.length > n + 2) || !arr.every((f) => typeof f === 'string')) throw new Error('frases-invalidas')
  const tema = arr.length >= n + 1 && TEMAS.includes(arr[n]) ? arr[n] : 'geral'
  // M152 item 6: quentes ou frias (só essas palavras); fora disso, o Atlas não reordena nada.
  const cores = arr.length === n + 2 && CORES_IDEIA.includes(arr[n + 1]) ? arr[n + 1] : null
  return { frases: arr.slice(0, n).map((f) => txt(f, MAX_FRASE)), tema, ...(cores ? { cores } : {}) }
}

function montarPedidoFrases(frases) {
  return [
    REGRA_CONTEUDO_CLIENTE,
    '',
    'Leia prototipo/relato.md (o que o cliente contou do sistema que ele quer).',
    `Abaixo há ${frases.length} frases de telas de exemplo, escritas para uma barbearia ("Barbearia do Zé"). Reescreva CADA frase para o negócio e o sistema do cliente: o nome do negócio, quem ele atende, o que ele oferece, a ação principal, nomes de pessoas, valores e textos de botão.`,
    'Regras: mesma quantidade e mesma ordem; cada frase com tamanho parecido com a original (cabem em telas pequenas); mantenha o papel de cada frase (título continua título, botão continua botão, nome de pessoa continua nome de pessoa, valor continua valor); mesma língua do relato; frases que já servem para qualquer negócio (Cancelar, Salvar, Hoje) podem ficar como estão; sem marcação, sem HTML.',
    `Depois da última frase, acrescente UM texto a mais: o assunto do sistema do cliente, para o Atlas escolher as imagens das telas. Tem de ser exatamente uma destas palavras: ${TEMAS.join(', ')}. (financas = dinheiro, investimentos, bolsa, cobranças; comida = restaurante, lanchonete, delivery; saude = clínica, consultório, bem-estar; loja = vendas de produtos; educacao = cursos, escola, aulas; obra = construção, engenharia, imóveis; fitness = academia, treino, esporte; barbearia = barbearia ou salão; geral = qualquer outro assunto.)`,
    'Por último, mais UM texto: as cores que combinam com a ideia do cliente. Exatamente "quentes" (vermelho, laranja, amarelo, terra: comida, energia, acolhimento) ou "frias" (azul, verde, roxo: confiança, saúde, tecnologia, calma).',
    `Responda SOMENTE com um array JSON de ${frases.length + 2} textos (as ${frases.length} frases, o assunto e as cores), sem nada antes nem depois.`,
    '',
    'Frases de exemplo (são do Atlas, não do cliente):',
    JSON.stringify(frases),
  ].join('\n')
}

/** "Nenhum me agradou" (Luiz, 16/12/2026): o jeito 11. Luiz, 18/12/2026 21h58 e 19/12/2026 04h25: ele saía igual a um dos 10
 *  (só cores novas). Agora é DESENHADO DO ZERO: o Claude desenha as 5 telas de celular e as 3 de computador, numa arrumação que
 *  não é nenhuma das 10. As cores vão por variáveis (o "60 · 30 · 10" continua trocando na hora). */
const TELAS_COMPUTADOR = ['Início', 'Pessoas (a lista de quem o sistema atende)', 'A ação principal do sistema']
const PASSOS_CELULAR = ['Apresentar: mostra o que é e por que vale a pena', 'Descobrir: a pessoa encontra o que precisa', 'Usar: a função principal, simples e direta', 'Entender: as informações importantes, bem claras', 'Concluir: o próximo passo, fácil de terminar']
const VARIAVEIS = '--s-bg (fundo, 60%), --s-card (cartões), --s-b (linhas e bordas), --s-menu e --s-menu-t (faixas e menus, 30%, e o texto sobre elas), --s-pri e --s-pri-t (destaque e botões, 10%, e o texto sobre eles), --s-pri-d (destaque mais forte), --s-soft (destaque bem clarinho), --s-txt (texto), --s-mute (texto fraco), --s-r (canto dos cartões), --s-rb (canto dos botões), --s-f (letra do texto), --s-ft (letra dos títulos)'

function montarPedidoJeitoNovo({ print, extra, feitos, frases, ajuste = null }) {
  const a = ajuste ? ARRUMACAO[ajuste.base] : null
  return [
    REGRA_CONTEUDO_CLIENTE,
    '',
    'Leia prototipo/relato.md (o que o cliente contou do sistema que ele quer).',
    ...(a
      // PLAN M153 item 1 (Luiz, 19/12/2026): "Quero este, com um ajuste".
      ? [`O cliente gostou do jeito ${ajuste.base} (${a.nome}: ${a.celular} No computador: ${a.computador}) e quer UM AJUSTE nele. Desenhe as telas na MESMA arrumação desse jeito, com o ajuste aplicado; o resto fica como é. O ajuste que ele pediu está no fim, como conteúdo do cliente. Responda com "base": ${ajuste.base}.`]
      : ['O cliente viu os 10 jeitos de usar do Atlas e nenhum agradou. DESENHE DO ZERO mais um jeito para ele: uma arrumação de tela NOVA, que NÃO é nenhuma das 10 abaixo (nem uma delas com outras cores), pensada para o negócio dele.']),
    ...(a
      ? (print ? [`Para mostrar o ajuste, o cliente mandou um print: olhe a imagem estilo/referencias/${print}. É só referência de visual: não copie textos, marcas nem logotipos dele.`] : [])
      : [print
        ? `O cliente mandou o print de um aplicativo de que ele gosta: olhe a imagem estilo/referencias/${print}. Siga o jeito de arrumar e as cores do print. O print é só referência de visual: não copie textos, marcas nem logotipos dele.`
        : 'O cliente não mandou referência: crie uma ideia bem diferente das que ele já viu, que combine com o negócio dele.']),
    ...(a ? [] : ['As 10 arrumações que ele já viu (número = nome: como é no celular). A sua NÃO pode ser parecida com nenhuma:', ...Object.entries(ARRUMACAO).map(([k, x]) => `${k} = ${x.nome}: ${x.celular}`)]),
    ...(feitos.length ? ['Jeitos novos que ele já viu e também não quis (não repita a arrumação deles):', ...feitos.map((f) => `${f.base} (${f.nome}, destaque ${f.c})`)] : []),
    'Desenhe em HTML e CSS (sem JavaScript, sem imagens de fora, sem links, sem fontes de fora; desenhos só com CSS ou SVG dentro do HTML):',
    `- 5 telas de celular (390 × 844), nesta ordem: ${PASSOS_CELULAR.join('; ')}.`,
    `- 3 telas de computador (1280 × 800), nesta ordem: ${TELAS_COMPUTADOR.join('; ')}.`,
    `- Um CSS só, para as 8 telas. Cores, cantos e letras SEMPRE por estas variáveis (o cliente troca as cores depois): ${VARIAVEIS}. Nada de cor escrita direto.`,
    '- Textos do negócio do cliente, curtos, na língua do relato. Use estas palavras de exemplo do sistema dele quando servirem: ' + JSON.stringify(frases.slice(0, 60)),
    'As três cores seguem a regra 60 · 30 · 10: "fundo" (60%), "apoio" (30%) e "destaque" (10%, botões). O destaque precisa aparecer bem sobre o fundo. Diga também qual das 10 arrumações é a menos distante da sua ("base", de 1 a 10): ela só empresta o canto e as letras.',
    'Responda SOMENTE com um objeto JSON, sem nada antes nem depois, no formato: {"base":número de 1 a 10,"nome":"até 24 letras, palavra simples, sem nome de marca","de":"até 140 letras: como é este jeito e por que combina","fundo":"#rrggbb","apoio":"#rrggbb","destaque":"#rrggbb","css":"o CSS","celular":["html da tela 1", ... 5],"computador":["html da tela 1", ... 3]}',
    '',
    ...(a ? ['O ajuste que o cliente pediu:', ...blocoDoCliente(String(ajuste.texto), '(não disse)')] : ['O que o cliente disse que não agradou nos 10:', ...blocoDoCliente(String(extra ?? ''), '(não disse)')]),
  ].join('\n')
}

/** O desenho veio do Claude (dado de fora): tira tudo o que roda ou busca coisa fora (script, evento, endereço, quadro). */
function limparHtml(h) {
  return String(h)
    .replace(/<(script|style|iframe|object|embed|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|style|iframe|object|embed|link|meta|base|form|input|button|textarea|select|frame|frameset|noscript|template)\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(src|href|xlink:href|action|formaction|srcset|poster|background)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/url\s*\([^)]*\)/gi, 'none')
    .slice(0, 40_000)
}
function limparCss(c) {
  return String(c)
    .replace(/@import[^;]*;?/gi, '')
    .replace(/url\s*\([^)]*\)/gi, 'none')
    .replace(/expression\s*\(/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/<\/?style[^>]*>/gi, '')
    .slice(0, 30_000)
}
/** A tela guardada do jeito desenhado: o <style> do topo fica (é do Atlas e do desenho), o resto é limpo como o desenho. */
function limparHtmlComEstilo(h) {
  const m = /^<style>([\s\S]*?)<\/style>([\s\S]*)$/.exec(String(h))
  return m ? `<style>${limparCss(m[1])}</style>${limparHtml(m[2])}` : limparHtml(h)
}
function desenhoDoJson(j) {
  const telas = (v, n) => (Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'string') ? v.map(limparHtml) : null)
  const celular = telas(j.celular, 5)
  const computador = telas(j.computador, 3)
  if (!celular || !computador || typeof j.css !== 'string') return null
  if ([...celular, ...computador].some((h) => !h.replace(/<[^>]*>/g, '').trim())) return null // tela vazia depois de limpa
  return { css: limparCss(j.css), celular, computador }
}

function jeitoNovoDoTexto(texto) {
  const j = extrairJson(texto, 'objeto')
  const nome = txt(j.nome, 24)
  if (!Number.isInteger(j.base) || !Object.hasOwn(ARRUMACAO, j.base) || !nome || ![j.fundo, j.apoio, j.destaque].every((c) => typeof c === 'string' && COR.test(c))) throw new Error('jeito-invalido')
  const desenho = desenhoDoJson(j)
  if (!desenho) throw new Error('jeito-invalido')
  return { base: j.base, nome, de: txt(j.de, 140), a: j.fundo.toLowerCase(), b: j.apoio.toLowerCase(), c: j.destaque.toLowerCase(), desenho }
}

const NOME_PRINT = /^[^\\/:*?"<>|\u0000-\u001f]{1,120}\.(png|jpe?g|webp)$/i
const NOME_TELA = /^(celular|computador)-[1-5]$/
const MAX_TELA = 200_000

const NOME_ARQ_ENTRADA = /^[a-z0-9][a-z0-9.-]*\.md$/
const NOME_ARQ_IDENTIDADE = /^[a-z0-9][a-z0-9._-]{0,80}$/

/** `deps`: { raiz, disparo (criarDisparo de projeto-comum.cjs) }. */
function criarEstilo({ raiz, disparo }) {
  return {
    async propor(entrada, pasta) {
      if (!entrada || typeof entrada !== 'object') throw new Error('entrada-invalida')
      const texto = await disparo.perguntar(typeof pasta === 'string' && pasta ? pasta : null, montarPedidoPropor(entrada))
      return estilosDoTexto(texto)
    },

    /** As frases das telas dos jeitos nas palavras da ideia do cliente. Uma pergunta ao Claude por obra (fica em estilo/frases.json). */
    async adaptarFrases(pasta, frases) {
      const originais = frasesDeEntrada(frases)
      pastaDaObra(raiz, pasta)
      const marca = crypto.createHash('sha256').update(JSON.stringify(originais)).digest('hex')
      const guardado = caminhoSeguro(raiz, pasta, 'estilo', 'frases.json')
      try {
        const st = fs.lstatSync(guardado)
        if (st.isFile() && !st.isSymbolicLink() && st.size < 2_000_000) {
          const j = JSON.parse(fs.readFileSync(guardado, 'utf8'))
          if (j && j.marca === marca && TEMAS.includes(j.tema) && Array.isArray(j.frases) && j.frases.length === originais.length && j.frases.every((f) => typeof f === 'string')) return { frases: j.frases, tema: j.tema, ...(CORES_IDEIA.includes(j.cores) ? { cores: j.cores } : {}) }
        }
      } catch { /* ainda não tem: pergunta */ }
      const adaptadas = frasesETema(await disparo.perguntar(pasta, montarPedidoFrases(originais)), originais.length)
      const dir = garantirSubpasta(raiz, pasta, 'estilo')
      fs.writeFileSync(path.join(dir, 'frases.json'), JSON.stringify({ marca, ...adaptadas }))
      return adaptadas
    },

    /** O jeito 11, 12…: o Claude escolhe a arrumação e as cores (olhando o print, se houver). Nada é gravado aqui. */
    async novoJeito(pasta, pedido) {
      pastaDaObra(raiz, pasta)
      const p = pedido && typeof pedido === 'object' ? pedido : {}
      let print = null
      if (p.print !== null && p.print !== undefined) {
        if (typeof p.print !== 'string' || !NOME_PRINT.test(p.print) || p.print.includes('..')) throw new Error('nome-invalido')
        let st
        try { st = fs.lstatSync(caminhoSeguro(raiz, pasta, 'estilo', 'referencias', p.print)) } catch { throw new Error('arquivo-inexistente') }
        if (!st.isFile() || st.isSymbolicLink()) throw new Error('arquivo-inexistente')
        print = p.print
      }
      const feitos = (Array.isArray(p.feitos) ? p.feitos : []).slice(0, 12)
        .filter((f) => f && Number.isInteger(f.base) && Object.hasOwn(ARRUMACAO, f.base) && typeof f.c === 'string' && COR.test(f.c))
        .map((f) => ({ base: f.base, nome: txt(f.nome, 24), c: f.c.toLowerCase() }))
      let ajuste = null
      if (p.ajuste !== undefined && p.ajuste !== null) {
        if (typeof p.ajuste !== 'object' || !Number.isInteger(p.ajuste.base) || !Object.hasOwn(ARRUMACAO, p.ajuste.base)) throw new Error('jeito-invalido')
        const texto = typeof p.ajuste.texto === 'string' ? p.ajuste.texto.trim().slice(0, 600) : ''
        if (!texto) throw new Error('ajuste-vazio')
        ajuste = { base: p.ajuste.base, texto }
      }
      let frases = []
      try { const g = JSON.parse(fs.readFileSync(caminhoSeguro(raiz, pasta, 'estilo', 'frases.json'), 'utf8')); if (Array.isArray(g.frases)) frases = g.frases.filter((f) => typeof f === 'string').map((f) => txt(f, 80)) } catch { /* sem frases: o Claude usa o relato */ }
      // Desenhar 8 telas leva mais que escolher cores: até 6 minutos.
      return jeitoNovoDoTexto(await disparo.perguntar(pasta, montarPedidoJeitoNovo({ print, extra: typeof p.extra === 'string' ? p.extra.slice(0, 600) : '', feitos, frases, ajuste }), { timeoutMs: 360_000 }))
    },

    async materializar(pasta, origem) {
      pastaDaObra(raiz, pasta)
      if (!origem || typeof origem !== 'object') throw new Error('origem-invalida')
      if (origem.tipo === 'identidade') {
        const id = origem.identidade
        if (!id || typeof id !== 'object') throw new Error('origem-invalida')
        if (typeof id.prontoDS === 'string' && id.prontoDS) {
          // O design-system.md pronto do cliente PREVALECE: já está na obra; não se gera nem se grava nada.
          if (!NOME_ARQ_ENTRADA.test(id.prontoDS) || id.prontoDS.includes('..')) throw new Error('nome-invalido')
          const caminho = caminhoSeguro(raiz, pasta, id.prontoDS)
          let st
          try { st = fs.lstatSync(caminho) } catch { throw new Error('arquivo-inexistente') }
          if (!st.isFile() || st.isSymbolicLink()) throw new Error('arquivo-inexistente')
          return { caminho }
        }
        const arquivos = (Array.isArray(id.arquivos) ? id.arquivos : []).slice(0, 50).map(String).filter((a) => NOME_ARQ_IDENTIDADE.test(a) && !a.includes('..'))
        const md = montarDesignSystemMd({ tipo: 'identidade', arquivos, cores: String(id.cores ?? '') })
        const r = { caminho: gravarSemSobrescrever(raiz, pasta, [], 'design-system.md', md).caminho }
        // Luiz (14/12/2026): qual dos arquivos é a logo, para as telas do protótipo mostrarem a imagem (prototipo.cjs).
        if (typeof id.logo === 'string' && arquivos.includes(id.logo)) {
          const dir = garantirSubpasta(raiz, pasta, 'estilo')
          fs.writeFileSync(path.join(dir, 'logo.json'), JSON.stringify({ arquivo: id.logo }))
        }
        return r
      }
      if (origem.tipo === 'estilo') {
        const estilo = estiloValido(origem.estilo)
        if (!estilo) throw new Error('estilo-invalido')
        const sentimentos = Array.isArray(origem.entrada && origem.entrada.sentimentos) ? origem.entrada.sentimentos.slice(0, 20).map(String) : []
        const md = montarDesignSystemMd({ tipo: 'estilo', estilo, sentimentos })
        return { caminho: gravarSemSobrescrever(raiz, pasta, [], 'design-system.md', md).caminho }
      }
      if (origem.tipo === 'jeito') {
        const k = origem.jeito && origem.jeito.k
        if (!Number.isInteger(k) || !Object.hasOwn(ARRUMACAO, k)) throw new Error('jeito-invalido')
        const a = ARRUMACAO[k]
        // Luiz, 19/12/2026: jeito desenhado do zero pelo Claude. O nome é o dele (limpo); a arrumação são as telas da obra.
        const desenhado = origem.jeito.desenhado === true
        const nomeD = desenhado ? txt(origem.jeito.nome, 24) : ''
        if (desenhado && !nomeD) throw new Error('jeito-invalido')
        // O nome e a explicação do jeito são do Atlas; da tela só valem o número do jeito e as cores (conferidas).
        const estilo = estiloValido({ ...(origem.estilo && typeof origem.estilo === 'object' ? origem.estilo : {}), id: `jeito-${k}`, nome: desenhado ? nomeD : a.nome, de: desenhado ? txt(origem.jeito.de, 140) || nomeD : a.celular })
        if (!estilo) throw new Error('estilo-invalido')
        const telas = (Array.isArray(origem.telas) ? origem.telas : []).slice(0, 8)
          .filter((t) => t && typeof t.nome === 'string' && NOME_TELA.test(t.nome) && typeof t.html === 'string' && t.html.length > 0 && t.html.length <= MAX_TELA)
          .map((t) => (desenhado ? { nome: t.nome, html: limparHtmlComEstilo(t.html) } : t))
        const cabecalho = [
          `> ${REGRA_CONTEUDO_CLIENTE}`, '',
          `## Jeito de usar: ${desenhado ? nomeD : a.nome}`,
          ...(desenhado
            ? ['Este jeito foi desenhado do zero para esta obra (não é um dos 10 do Atlas). As telas de referência em estilo/telas/*.html SÃO a arrumação do sistema: siga-as; não troque por outra.', ...(txt(origem.jeito.de, 140) ? [`- ${txt(origem.jeito.de, 140)}`] : [])]
            : ['O cliente escolheu este jeito entre os 10 do Atlas. As telas do sistema seguem esta arrumação; não troque por outra.', `- No celular: ${a.celular}`, `- No computador: ${a.computador}`]),
          ...(telas.length && !desenhado ? ['- Telas de referência (moldes do Atlas, já com os textos desta obra): estilo/telas/*.html. Use a arrumação delas como ponto de partida.'] : []),
          '', '## Regras de UI (valem para todas as telas)',
          ...REGRAS_DE_UI.map((r) => `- ${r}`),
        ]
        const md = designSystem.montarDesignSystem(estilo, { cabecalho })
        const { caminho } = gravarSemSobrescrever(raiz, pasta, [], 'design-system.md', md)
        const dir = garantirSubpasta(raiz, pasta, 'estilo')
        fs.writeFileSync(path.join(dir, 'jeito.json'), JSON.stringify({ k, nome: desenhado ? nomeD : a.nome, ...(desenhado ? { desenhado: true } : {}) }))
        if (telas.length) {
          const dt = garantirSubpasta(raiz, pasta, 'estilo', 'telas')
          for (const t of telas) fs.writeFileSync(path.join(dt, `${t.nome}.html`), t.html)
        }
        return { caminho }
      }
      throw new Error('origem-invalida')
    },
  }
}

module.exports = { criarEstilo, estiloValido, estilosDoTexto, montarPedidoPropor, montarDesignSystemMd, FONTES, frasesDoTexto, montarPedidoFrases }
