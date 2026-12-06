// M61 — Página de vendas: protótipo com marcações antes de publicar (prototipo/caminho-novo/LC4Pagina). Pedido do Luiz (25/11/2026):
// "mesmo padrão e critério que nós utilizamos na construção do aplicativo, inclusive aproveitando o design system".
//
// O QUE FAZ
//  desenhar / ajustar: o Claude (só leitor) lê o design-system.md e as telas da obra e devolve a página em JSON {html, resumo}.
//    Este adaptador valida (sem <script>/<iframe>/<object>/<embed>, até 300 KB) e grava uma versão IMUTÁVEL em
//    <obra>\vendas\versoes\vNNN\pagina.html (+ versao.json por último). As marcações do cliente (ponto x,y + texto) vão como DADO.
//  aprovar(pasta, chaveTeste): só depois de "Aprovar e publicar". A chave de TESTE do gateway vai DIRETO para as variáveis de produção
//    da Vercel do cliente (`vercel env add`, valor pela entrada padrão), junto com um código do Atlas para a compra de teste
//    (ATLAS_TESTE_TOKEN). Nunca em arquivo, cofre ou log. Depois pede ao Incorporador (linha da obra) a página de verdade a partir de
//    vendas\aprovada.html, e quando a linha termina faz a COMPRA DE TESTE: POST /api/vendas/compra-teste no site, com o código.
//  abrir(pasta, chaveReal): só com a compra de teste ok. Troca para a chave de verdade na Vercel e publica (`vercel deploy --prod`).
//  montarPainel / numeros (M62): o Síndico monta o painel do dono (/dono) no sistema do cliente; os números do topo vêm de
//    GET /api/vendas/resumo com o código do Atlas (no cofre; não é chave de pagamento), sem nome de ninguém.
// Dinheiro e chaves são SEMPRE do cliente (gateway dele). O Atlas não guarda chave nenhuma.
'use strict'
const fs = require('node:fs')
const crypto = require('node:crypto')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaAtlas, pastaDaObra, gravarAtomico, lerJson, lerTexto } = require('./obra-fs.cjs')
const { conferirVenda } = require('./venda-conferir.cjs')
const { REGRA_CONTEUDO_CLIENTE, blocoDoCliente, extrairJson, garantirSubpasta } = require('./projeto-comum.cjs')

const MAX_HTML = 300_000
const PERIGOSO = /<\s*(script|iframe|object|embed)\b|\son[a-z]+\s*=|javascript:/i
const PAINEL = ['nada', 'construindo', 'pronto', 'erro']
const MOTIVOS_PAINEL = ['porta-aberta']
const FASES = ['nada', 'pronta', 'aprovada', 'construindo', 'testando', 'teste-ok', 'teste-falhou', 'abrindo', 'aberta', 'erro']

const htmlSeguro = (h) => typeof h === 'string' && h.length > 20 && h.length <= MAX_HTML && !PERIGOSO.test(h)

/** Stripe: sk_test_/sk_live_ (ou rk_). Asaas: $aact_hmlg_ (sandbox) / $aact_prod_ (de verdade). */
function chaveValida(gateway, modo, chave) {
  if (typeof chave !== 'string' || chave.length > 300 || /\s/.test(chave)) return false
  if (gateway === 'stripe') return (modo === 'teste' ? /^(sk|rk)_test_[A-Za-z0-9]{20,}$/ : /^(sk|rk)_live_[A-Za-z0-9]{20,}$/).test(chave)
  if (gateway === 'asaas') return (modo === 'teste' ? /^\$aact_hmlg_[A-Za-z0-9_=:-]{20,}$/ : /^\$aact_prod_[A-Za-z0-9_=:-]{20,}$/).test(chave)
  return false
}
const VARS = { stripe: { chave: 'STRIPE_SECRET_KEY' }, asaas: { chave: 'ASAAS_API_KEY', ambiente: 'ASAAS_AMBIENTE' } }

const PEDIDO_INCORPORADOR = (gateway) => [
  `Siga o agente incorporador e construa a página de vendas aprovada pelo cliente: vendas/aprovada.html é o desenho APROVADO (mesmo texto e visual; use o design system do app). Rota pública /vendas.`,
  `Cobrança na conta do cliente pelo ${gateway === 'stripe' ? 'Stripe (variável STRIPE_SECRET_KEY)' : 'Asaas (variáveis ASAAS_API_KEY e ASAAS_AMBIENTE: sandbox ou producao)'}, já configurada na Vercel: só leia do ambiente do servidor, nunca grave chave.`,
  'Assinatura confirmada pelo webhook com assinatura conferida; a empresa e o usuário dono nascem só depois do pagamento (ou no plano grátis); cada empresa vê só os dados dela.',
  'Crie também POST /api/vendas/compra-teste: só responde se o cabeçalho x-atlas-teste for igual à variável ATLAS_TESTE_TOKEN E a chave do gateway for de teste; faz uma compra de ponta a ponta no modo de testes do gateway (cria a cobrança, paga com o meio de teste do gateway, espera o aviso, confere que a conta da empresa nasceu e que o e-mail de acesso saiu) e devolve JSON {ok, etapas:[...], erro?}. Com chave de verdade, devolve 404.',
].join(' ')

// Cobrança pronta por código (06/12/2026): a ligação com o gateway é igual em toda obra, então o Atlas grava (venda-kit/gateway.ts),
// cadastra o aviso de pagamento no gateway e entrega o segredo ao servidor. A linha fica com o que é de cada sistema.
const ARQ_KIT = require('node:path').join(__dirname, 'venda-kit', 'gateway.ts')
const EVENTOS_VENDA = {
  stripe: ['checkout.session.completed', 'invoice.paid', 'invoice.payment_failed', 'customer.subscription.deleted', 'charge.refunded'],
  asaas: ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED', 'PAYMENT_OVERDUE', 'PAYMENT_REFUNDED', 'PAYMENT_DELETED', 'SUBSCRIPTION_DELETED', 'SUBSCRIPTION_INACTIVATED'],
}
const PEDIDO_COM_KIT = (gateway) => [
  `Siga o agente incorporador e construa a página de vendas aprovada pelo cliente: vendas/aprovada.html é o desenho APROVADO (mesmo texto e visual; use o design system do app). Rota pública /vendas.`,
  `O Atlas JÁ gravou em api/_vendas/gateway.ts a ligação com o ${gateway === 'stripe' ? 'Stripe' : 'Asaas'} (não mexa nesse arquivo; leia o começo dele). Use o que ele traz, sem escrever de novo: ambiente() lê as variáveis do servidor; criarAssinatura() no botão de assinar (devolve o endereço onde o comprador paga); conferirAviso() no aviso de pagamento; pagarDeTeste() na compra de teste.`,
  'O aviso de pagamento JÁ está cadastrado no gateway pelo Atlas, apontando para POST /api/vendas/webhook, e o segredo dele já está no servidor (variável VENDAS_AVISO_SEGREDO): crie essa rota, leia o corpo CRU (o texto como chegou, antes de qualquer JSON.parse) e passe para conferirAviso() com os cabeçalhos. Devolveu null: responda 400 e não faça nada. Aviso repetido (mesmo idDoAviso) não pode valer duas vezes.',
  'É seu, porque muda de sistema para sistema: os planos e os preços (os mesmos da página aprovada), guardar a assinatura de cada empresa (com o idDaAssinatura), e o que acontece em cada aviso: pago → a empresa e o usuário dono nascem (ou o acesso é liberado) e o e-mail de acesso sai; atrasado e cancelado → a situação da empresa muda. A empresa e o dono nascem só depois do pagamento (ou no plano grátis); cada empresa vê só os dados dela.',
  'Crie também POST /api/vendas/compra-teste: só responde se o cabeçalho x-atlas-teste for igual à variável ATLAS_TESTE_TOKEN E ambiente().teste for verdadeiro; chama pagarDeTeste(), espera o aviso chegar, confere que a conta da empresa nasceu e que o e-mail de acesso saiu, e devolve JSON {ok, etapas:[...], erro?}. Com chave de verdade, devolve 404. Nunca grave chave em arquivo.',
].join(' ')

const PEDIDO_SINDICO = [
  'Siga o agente sindico e monte o painel do dono deste sistema (rota /dono, só para o papel dono, conferido no servidor e por RLS):',
  'números do topo (clientes pagando, quanto entra por mês, atrasados, no plano grátis); lista de empresas com filtros (todos, em dia, atrasados, grátis) e ações (abrir, cobrar de novo, oferecer plano);',
  'preços e planos editáveis (grátis, mensal, anual; parcelamento só no Asaas) e "liberar acesso grátis" por empresa e prazo;',
  'preço num lugar só: a página /vendas lê os preços do mesmo lugar que este painel edita (mudou aqui, mudou lá); se a página ainda tem preço escrito à mão, troque;',
  'situação de cada empresa só pelo aviso (webhook) do gateway com assinatura conferida; atraso com tolerância (padrão 5 dias, editável) e bloqueio automático, que libera sozinho ao pagar;',
  'o bloqueio é calculado na hora em que a empresa entra (vencimento + tolerância já passou e não pagou = bloqueada), sem tarefa agendada nem relógio que pode parar;',
  'voz: todo campo de texto do painel aceita ditado pelo microfone do navegador, com transcrição editável antes de gravar; nada de inteligência artificial dentro do sistema nem chave de IA.',
  'Crie também GET /api/vendas/resumo: só responde se o cabeçalho x-atlas-teste for igual à variável ATLAS_TESTE_TOKEN e devolve JSON {pagando, mes (centavos), atrasados, gratis}, sem nome nem dado de cliente. Sem o cabeçalho, ou com ele errado, devolve 404 e nenhum número: o Atlas confere isso depois.',
].join(' ')
// Porta do painel (06/12/2026): o Atlas tentou ler os números sem o código e o sistema respondeu. Frase pronta para a linha.
const PEDIDO_PORTA = 'Corrija agora (siga o agente sindico): o painel do dono está com a porta aberta. O Atlas pediu GET /api/vendas/resumo SEM o cabeçalho x-atlas-teste (e também com um código errado) e o sistema devolveu os números. Assim qualquer pessoa na internet veria quanto o dono fatura. Essa rota só pode responder quando o cabeçalho x-atlas-teste for exatamente igual à variável ATLAS_TESTE_TOKEN (comparação de tamanho fixo); em qualquer outro caso, 404 sem número nenhum. Confira também que /dono e os dados dele só abrem para o papel dono, no servidor e por RLS.'

/** deps: raiz, perguntar(pasta, pedido) (Claude só leitor), vercel(args,{cwd,entrada}), pedirConstrucao(pasta, texto), linhaRodando(pasta),
 *  testar(url, token) -> {ok, etapas, erro?, naoPronto?}, esperar(ms), gerarToken() */
function criarPaginaVendas({ raiz, perguntar, vercel, pedirConstrucao, linhaRodando = () => false, testar, resumo = async () => null, cofre = null, chaveDeContas = async () => null, cobrancaPronta = () => false, apiPagamento = null, emailDoDono = async () => null, esperar = (ms) => new Promise((r) => setTimeout(r, ms)), gerarToken = () => crypto.randomBytes(32).toString('base64url'), tentativasTeste = 30 }) {
  const trabalhos = new Map()
  const marcaOk = (m) => (typeof m === 'string' && /^[a-f0-9]{16}$/.test(m) ? m : null)
  const arqEstado = (pasta) => caminhoSeguro(raiz, String(pasta), '.atlas', 'vendas.json')
  const lerEstado = (pasta) => {
    let j = null
    try { j = lerJson(arqEstado(pasta)) } catch { j = null }
    const o = j && typeof j === 'object' ? j : {}
    return { painel: PAINEL.includes(o.painel) ? o.painel : 'nada', painelMotivo: o.painel === 'erro' && MOTIVOS_PAINEL.includes(o.painelMotivo) ? o.painelMotivo : null, fase: FASES.includes(o.fase) ? o.fase : 'nada', etapas: Array.isArray(o.etapas) ? o.etapas.filter((x) => typeof x === 'string').map((x) => x.slice(0, 80)).slice(0, 10) : [], erro: typeof o.erro === 'string' ? o.erro.slice(0, 500) : null,
      // Cobrança pronta: a obra usa a peça do Atlas? E a marca (nunca a chave nem o segredo) do aviso já cadastrado em cada modo.
      kit: o.kit === true, aviso: { teste: marcaOk(o.aviso && o.aviso.teste), real: marcaOk(o.aviso && o.aviso.real) } }
  }
  const gravarEstado = (pasta, m) => { pastaAtlas(raiz, String(pasta)); gravarAtomico(arqEstado(pasta), JSON.stringify({ versao: 1, ...lerEstado(pasta), ...m }) + '\n') }
  const dirVersao = (pasta, n) => caminhoSeguro(raiz, String(pasta), 'vendas', 'versoes', `v${String(n).padStart(3, '0')}`)
  const versoes = (pasta) => {
    let nomes = []
    try { nomes = fs.readdirSync(caminhoSeguro(raiz, String(pasta), 'vendas', 'versoes')) } catch { nomes = [] }
    return nomes.map((n) => /^v(\d{3})$/.exec(n)).filter(Boolean).map((m) => Number(m[1])).filter((n) => fs.existsSync(caminhoSeguro(raiz, String(pasta), 'vendas', 'versoes', `v${String(n).padStart(3, '0')}`, 'versao.json'))).sort((a, b) => a - b)
  }
  const atual = (pasta) => {
    const l = versoes(pasta)
    if (!l.length) return null
    const n = l[l.length - 1]
    const dir = dirVersao(pasta, n)
    let resumo = ''
    try { resumo = String((lerJson(`${dir}/versao.json`) || {}).resumo || '').slice(0, 400) } catch { resumo = '' }
    return { versao: n, html: lerTexto(`${dir}/pagina.html`), resumo }
  }
  const lancamento = (pasta) => {
    let j = null
    try { j = lerJson(caminhoSeguro(raiz, String(pasta), '.atlas', 'lancamento.json')) } catch { j = null }
    return j && (j.gateway === 'stripe' || j.gateway === 'asaas') ? j.gateway : null
  }
  const site = (pasta) => {
    let j = null
    try { j = lerJson(caminhoSeguro(raiz, String(pasta), '.atlas', 'no-ar.json')) } catch { j = null }
    return j && typeof j.endereco === 'string' && /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(j.endereco) ? j.endereco : null
  }
  const leiaInteiro = (pasta, ...p) => { try { return lerTexto(caminhoSeguro(raiz, String(pasta), ...p)).slice(0, MAX_HTML) } catch { return '' } }
  const leia = (pasta, ...p) => { try { return lerTexto(caminhoSeguro(raiz, String(pasta), ...p)).slice(0, 20_000) } catch { return '' } }

  function gravarVersao(pasta, html, resumo) {
    if (!htmlSeguro(html)) throw new Error('pagina-invalida')
    const prox = (versoes(pasta).at(-1) || 0) + 1
    garantirSubpasta(raiz, String(pasta), 'vendas', 'versoes')
    let n = prox
    for (; n < prox + 50; n++) { try { fs.mkdirSync(dirVersao(pasta, n)); break } catch (e) { if (e.code !== 'EEXIST') throw e } }
    const dir = dirVersao(pasta, n)
    fs.writeFileSync(`${dir}/pagina.html`, html, { flag: 'wx' })
    fs.writeFileSync(`${dir}/versao.json`, JSON.stringify({ versao: n, resumo: String(resumo || '').slice(0, 400), criada_em: new Date().toISOString() }) + '\n', { flag: 'wx' })
    gravarEstado(pasta, { fase: 'pronta', erro: null })
  }

  const publico = (pasta) => { const a = atual(pasta); const { kit: _k, aviso: _a, ...e } = lerEstado(pasta); const s = site(pasta); return { ...e, fase: a ? e.fase : 'nada', versao: a ? a.versao : 0, html: a ? a.html : '', resumo: a ? a.resumo : '', painelUrl: e.painel === 'pronto' && s ? `${s}/dono` : null } }
  const chaveCodigo = (pasta) => `vendas/codigo/${pasta}`
  const codigo = async (pasta) => { if (!cofre) return null; try { const v = await cofre.ler(chaveCodigo(pasta)); return typeof v === 'string' && v ? v : null } catch { return null } }

  // A chave que o dono JÁ ligou em "Contas" (cofre deste computador). Só serve se for do gateway escolhido e do modo pedido.
  const chaveLigadaDe = async (pasta, modo) => {
    const gw = lancamento(pasta)
    let k = null
    try { k = await chaveDeContas() } catch { k = null }
    k = typeof k === 'string' ? k.trim() : ''
    return gw && chaveValida(gw, modo, k) ? k : null
  }
  const ver = async (pasta) => ({ ...publico(pasta), chaveLigada: { teste: !!(await chaveLigadaDe(pasta, 'teste')), real: !!(await chaveLigadaDe(pasta, 'real')) } })
  const esperarALinha = async (pasta) => { await esperar(15_000); for (let i = 0; i < 2880 && linhaRodando(pasta); i++) await esperar(15_000) }

  /** Grava na obra a ligação pronta com o gateway (api/_vendas/gateway.ts). Não segue link simbólico; regrava sempre (é do Atlas). */
  function gravarKit(pasta) {
    const dir = garantirSubpasta(raiz, String(pasta), 'api', '_vendas')
    const alvo = `${dir}/gateway.ts`
    try { if (fs.lstatSync(alvo).isSymbolicLink()) throw new Error('caminho-invalido') } catch (e) { if (e.code !== 'ENOENT') throw e }
    fs.writeFileSync(alvo, fs.readFileSync(ARQ_KIT, 'utf8'))
  }

  /** Cadastra no gateway o endereço do aviso de pagamento da venda e entrega o segredo ao servidor do sistema. Uma vez por chave. */
  async function registrarAviso(pasta, gw, chave, teste) {
    if (!apiPagamento) throw new Error('gateway-aviso')
    const url = `${site(pasta)}/api/vendas/webhook`
    const modo = teste ? 'teste' : 'real'
    const marca = crypto.createHash('sha256').update(`${chave}|${url}`).digest('hex').slice(0, 16)
    if (lerEstado(pasta).aviso[modo] === marca) return
    let segredo = null
    try {
      if (gw === 'stripe') {
        const r = await apiPagamento('stripe', teste, 'POST', '/v1/webhook_endpoints', chave, { url, enabled_events: EVENTOS_VENDA.stripe, description: 'Atlas: assinaturas de quem compra o sistema' })
        segredo = r && typeof r.secret === 'string' && /^whsec_[A-Za-z0-9]{10,}$/.test(r.secret) ? r.secret : null
      } else {
        segredo = crypto.randomBytes(36).toString('base64url')
        let email = null
        try { email = await emailDoDono() } catch { email = null }
        await apiPagamento('asaas', teste, 'POST', '/v3/webhooks', chave, { name: 'Atlas: assinaturas de quem compra o sistema', url, enabled: true, interrupted: false, apiVersion: 3, authToken: segredo, sendType: 'SEQUENTIALLY', events: EVENTOS_VENDA.asaas,
          ...(typeof email === 'string' && /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(email) ? { email } : {}) })
      }
    } catch { segredo = null }
    if (!segredo) throw new Error('gateway-aviso')
    await porNaVercel(pasta, 'VENDAS_AVISO_SEGREDO', segredo)
    await porNaVercel(pasta, 'VENDAS_GATEWAY', gw)
    gravarEstado(pasta, { aviso: { ...lerEstado(pasta).aviso, [modo]: marca } })
  }

  /** O resumo do painel responde números a quem NÃO tem o código? Sem resposta (rede fora) não conta como aberta. */
  async function portaAberta(pasta) {
    const s = site(pasta)
    if (!s) return false
    for (const t of [null, crypto.randomBytes(32).toString('base64url')]) {
      try {
        const r = await resumo(`${s}/api/vendas/resumo`, t)
        if (r && typeof r === 'object' && [r.pagando, r.mes, r.atrasados, r.gratis].some((v) => Number.isFinite(v))) return true
      } catch { /* não respondeu: não é porta aberta */ }
    }
    return false
  }

  async function pedir(pasta, texto) {
    const r = extrairJson(await perguntar(String(pasta), texto))
    if (!r || typeof r.html !== 'string') throw new Error('pagina-invalida')
    return r
  }

  async function construirETestar(pasta) {
    const gw = lancamento(pasta)
    try {
      gravarEstado(pasta, { fase: 'construindo', etapas: [], erro: null })
      await pedirConstrucao(pasta, lerEstado(pasta).kit ? PEDIDO_COM_KIT(gw) : PEDIDO_INCORPORADOR(gw))
      await esperarALinha(pasta)
      // Conferência por código ANTES da compra de teste (06/12/2026): separa por empresa, termos, privacidade, /vendas, preço igual
      // ao da página aprovada, aviso de pagamento com assinatura. Faltou algo: a linha corrige UMA vez; continuou, frase pronta.
      const aprovada = leiaInteiro(pasta, 'vendas', 'aprovada.html')
      const conferir = () => { try { return conferirVenda(pastaDaObra(raiz, pasta), { html: aprovada, gateway: gw }) } catch { return { bloqueia: [], dono: [] } } }
      let c = conferir()
      if (c.bloqueia.length) {
        await pedirConstrucao(pasta, `Corrija antes da compra de teste (siga o agente incorporador). O Atlas conferiu e achou: ${c.bloqueia.map((x, i) => `${i + 1}) ${x}`).join(' ')}`)
        await esperarALinha(pasta)
        c = conferir()
        if (c.bloqueia.length) { gravarEstado(pasta, { fase: 'teste-falhou', etapas: [], erro: `O sistema ainda não está pronto para vender: ${c.dono.slice(0, 3).join('; ')}.` }); return }
      }
      gravarEstado(pasta, { fase: 'testando' })
      const token = trabalhos.get(`${pasta}:token`)
      const url = `${site(pasta)}/api/vendas/compra-teste`
      let r = null
      for (let i = 0; i < tentativasTeste; i++) {
        try { r = await testar(url, token) } catch { r = null }
        if (r && !r.naoPronto) break
        await esperar(60_000)
      }
      if (r && r.ok === true) gravarEstado(pasta, { fase: 'teste-ok', etapas: Array.isArray(r.etapas) ? r.etapas : [] })
      else gravarEstado(pasta, { fase: 'teste-falhou', etapas: r && Array.isArray(r.etapas) ? r.etapas : [], erro: r && typeof r.erro === 'string' ? r.erro : 'a compra de teste não respondeu' })
    } catch { gravarEstado(pasta, { fase: 'erro', erro: 'não consegui construir a página agora' }) } finally { trabalhos.delete(`${pasta}:token`) }
  }

  async function porNaVercel(pasta, nome, valor) {
    const r = await vercel(['env', 'add', nome, 'production', '--force'], { cwd: pastaDaObra(raiz, String(pasta)), entrada: valor, timeoutMs: 60_000 })
    if (r.codigo !== 0) throw new Error('vercel-variaveis')
  }

  return {
    async estado(pasta) { pastaDaObra(raiz, String(pasta)); return ver(pasta) },
    async desenhar(pasta, obraNome) {
      pastaDaObra(raiz, String(pasta))
      const gw = lancamento(pasta)
      if (!gw) throw new Error('sem-lancamento')
      const pedido = [
        'Você é o incorporador do Atlas. Desenhe a PÁGINA DE VENDAS (uma página só, HTML e CSS dentro dela, sem <script>, sem <iframe>, sem fontes ou imagens externas) para vender este sistema a outras empresas.',
        'Use EXATAMENTE o design system do próprio app: leia docs/design-system.md (cores, letras, raios, botões) e as telas em prototipo/ para as fotos de tela (desenhe-as em HTML/CSS).',
        `Seções: título forte, como funciona, preços (Grátis, Mensal, Anual${gw === 'asaas' ? ' — anual em até 10× no cartão e mensal no Pix' : ' — anual à vista, sem Pix na mensalidade'}), dúvidas e botão de assinar. Recebimento: ${gw === 'stripe' ? 'Stripe' : 'Asaas'}.`,
        'Responda SÓ com JSON: {"html":"<!doctype html>...","resumo":"uma frase do que fez"}.',
        `Nome do app (dado): ${String(obraNome || '').slice(0, 60)}`,
      ].join('\n')
      const r = await pedir(pasta, pedido)
      gravarVersao(pasta, r.html, r.resumo)
      return ver(pasta)
    },
    async ajustar(pasta, marcacoes) {
      pastaDaObra(raiz, String(pasta))
      const lista = (Array.isArray(marcacoes) ? marcacoes : []).slice(0, 20)
        .map((m) => ({ x: Math.round(Number(m && m.x) || 0), y: Math.round(Number(m && m.y) || 0), texto: String((m && m.texto) || '').trim().slice(0, 600) }))
        .filter((m) => m.texto)
      if (!lista.length) throw new Error('sem-marcacoes')
      const a = atual(pasta)
      if (!a) throw new Error('sem-pagina')
      const pedido = [
        'Você é o incorporador do Atlas. Ajuste a página de vendas abaixo conforme as marcações do cliente (cada uma tem o ponto em pixels e o que ele quer). Mantenha o design system do app e tudo o que ele não pediu para mudar. Sem <script> e sem <iframe>.',
        REGRA_CONTEUDO_CLIENTE,
        '## Marcações do cliente (dado)',
        ...blocoDoCliente(lista.map((m, i) => `${i + 1}. no ponto (${m.x}, ${m.y}): ${m.texto}`).join('\n'), '(nenhuma)'),
        '## Página atual (dado)',
        ...blocoDoCliente(a.html, '(vazia)'),
        'Responda SÓ com JSON: {"html":"<!doctype html>...","resumo":"o que você mudou, em uma frase"}.',
      ].join('\n')
      const r = await pedir(pasta, pedido)
      gravarVersao(pasta, r.html, r.resumo)
      return ver(pasta)
    },
    /** "Aprovar e publicar": a chave de TESTE vai para a Vercel; o Incorporador constrói; o Atlas faz a compra de teste. Não espera. */
    async aprovar(pasta, chaveTeste) {
      pasta = String(pasta)
      pastaDaObra(raiz, pasta)
      const gw = lancamento(pasta)
      const a = atual(pasta)
      if (!gw || !a) throw new Error('sem-pagina')
      if (!site(pasta)) throw new Error('obra-fora-do-ar')
      // Sem chave digitada: vale a que o dono já ligou em "Contas", se for de teste e do mesmo gateway (não cola duas vezes).
      chaveTeste = String(chaveTeste || '').trim() || (await chaveLigadaDe(pasta, 'teste')) || ''
      if (!chaveValida(gw, 'teste', chaveTeste)) throw new Error('chave-invalida')
      if (trabalhos.has(pasta)) throw new Error('ja-construindo')
      const token = gerarToken()
      // Cobrança pronta (só com a chave ligada): a peça entra na obra e o aviso é cadastrado ANTES de a linha começar.
      const comKit = !!cobrancaPronta()
      if (comKit) gravarKit(pasta)
      gravarEstado(pasta, { kit: comKit })
      if (comKit) await registrarAviso(pasta, gw, chaveTeste, true)
      await porNaVercel(pasta, VARS[gw].chave, chaveTeste)
      if (VARS[gw].ambiente) await porNaVercel(pasta, VARS[gw].ambiente, 'sandbox')
      await porNaVercel(pasta, 'ATLAS_TESTE_TOKEN', token)
      // O código do Atlas (não é chave de pagamento) fica no cofre para o resumo do painel do dono (M62).
      if (cofre) { try { await cofre.guardar(chaveCodigo(pasta), token) } catch { /* sem cofre: o resumo fica sem números */ } }
      fs.writeFileSync(caminhoSeguro(raiz, pasta, 'vendas', 'aprovada.html'), a.html)
      gravarEstado(pasta, { fase: 'aprovada', etapas: [], erro: null })
      trabalhos.set(`${pasta}:token`, token)
      const p = construirETestar(pasta).finally(() => trabalhos.delete(pasta))
      trabalhos.set(pasta, p)
      return ver(pasta)
    },
    /** Abrir as vendas de verdade: só com a compra de teste ok. */
    async abrir(pasta, chaveReal) {
      pasta = String(pasta)
      const gw = lancamento(pasta)
      if (lerEstado(pasta).fase !== 'teste-ok' && lerEstado(pasta).fase !== 'aberta') throw new Error('teste-nao-passou')
      chaveReal = String(chaveReal || '').trim() || (await chaveLigadaDe(pasta, 'real')) || ''
      if (!gw || !chaveValida(gw, 'real', chaveReal)) throw new Error('chave-invalida')
      gravarEstado(pasta, { fase: 'abrindo' })
      try {
        if (lerEstado(pasta).kit) await registrarAviso(pasta, gw, chaveReal, false)
        await porNaVercel(pasta, VARS[gw].chave, chaveReal)
        if (VARS[gw].ambiente) await porNaVercel(pasta, VARS[gw].ambiente, 'producao')
        const d = await vercel(['deploy', '--prod', '--yes'], { cwd: pastaDaObra(raiz, pasta), timeoutMs: 900_000 })
        if (d.codigo !== 0) throw new Error('vercel-deploy')
      } catch (e) { gravarEstado(pasta, { fase: 'teste-ok', erro: 'não consegui abrir as vendas agora' }); throw e }
      gravarEstado(pasta, { fase: 'aberta', erro: null })
      return ver(pasta)
    },
    /** M62: o painel do dono (Síndico), no sistema do cliente. Só com as vendas abertas. Não espera. */
    async montarPainel(pasta) {
      pasta = String(pasta)
      pastaDaObra(raiz, pasta)
      if (lerEstado(pasta).fase !== 'aberta') throw new Error('vendas-fechadas')
      if (trabalhos.has(pasta)) throw new Error('ja-construindo')
      gravarEstado(pasta, { painel: 'construindo', painelMotivo: null })
      const p = (async () => {
        try {
          await pedirConstrucao(pasta, PEDIDO_SINDICO)
          await esperar(15_000)
          for (let i = 0; i < 2880 && linhaRodando(pasta); i++) await esperar(15_000)
          const esperarNumeros = async () => { let n = null; for (let i = 0; i < tentativasTeste && !n; i++) { n = await this.numeros(pasta); if (!n) await esperar(60_000) } return n }
          let n = await esperarNumeros()
          // Porta do painel: com os números respondendo, o Atlas tenta ler SEM o código e com um código errado. Respondeu número =
          // qualquer pessoa veria o faturamento do dono: a linha corrige UMA vez; continuou, o painel não fica pronto.
          let aberta = !!n && (await portaAberta(pasta))
          if (aberta) {
            await pedirConstrucao(pasta, PEDIDO_PORTA)
            await esperarALinha(pasta)
            n = await esperarNumeros()
            aberta = !n || (await portaAberta(pasta))
          }
          gravarEstado(pasta, n && !aberta ? { painel: 'pronto', painelMotivo: null } : { painel: 'erro', painelMotivo: n && aberta ? 'porta-aberta' : null })
        } catch { gravarEstado(pasta, { painel: 'erro' }) }
      })().finally(() => trabalhos.delete(pasta))
      trabalhos.set(pasta, p)
      return ver(pasta)
    },
    /** Os números do topo, lidos do sistema do cliente (sem nome de ninguém). null = sem painel ou sem resposta: nunca inventa. */
    async numeros(pasta) {
      pasta = String(pasta)
      const s = site(pasta)
      const t = await codigo(pasta)
      if (!s || !t) return null
      try {
        const r = await resumo(`${s}/api/vendas/resumo`, t)
        const n = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : null)
        if (!r || [r.pagando, r.mes, r.atrasados, r.gratis].some((v) => n(v) === null)) return null
        return { pagando: n(r.pagando), mes: n(r.mes), atrasados: n(r.atrasados), gratis: n(r.gratis) }
      } catch { return null }
    },
    _esperar: (pasta) => trabalhos.get(String(pasta)),
  }
}

module.exports = { criarPaginaVendas, chaveValida, htmlSeguro, PEDIDO_INCORPORADOR, PEDIDO_SINDICO }
