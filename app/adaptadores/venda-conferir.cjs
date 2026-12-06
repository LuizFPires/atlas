// CONFERÊNCIA ANTES DE ABRIR AS VENDAS (06/12/2026, revisão do agente incorporador; Luiz: "Aprovo os 4"). Regra fixa, sem IA:
// depois que a linha constrói a página de vendas e ANTES da compra de teste, o Atlas confere o que não pode faltar para vender um
// sistema a outras empresas. É leitura dos arquivos da obra: nada sai do computador do cliente.
//  - o sistema separa os dados por empresa (alguma tabela tem a coluna da empresa); sem isso, vender misturaria os clientes;
//  - termos de uso, política de privacidade e a página /vendas existem;
//  - todo preço da página aprovada existe no sistema (a página não promete um valor e o sistema cobra outro);
//  - o aviso de pagamento confere a assinatura do gateway escolhido, e a compra de teste existe.
// Devolve frases prontas: `bloqueia` (a linha corrige) e `ressalvas` (só aviso).
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { lerDeclaracao } = require('./seguranca-auto.cjs')

const RE_EMPRESA = /^(empresa|organizacao|organization|org|tenant|workspace|company|negocio|estabelecimento|loja|clinica|unidade|conta|account|time|team)_id$/i
// Colunas que apontam para uma PESSOA (quem criou, de quem é): nunca são a coluna da empresa.
const RE_PESSOA = /^(user|usuario|users|dono|owner|autor|author|perfil|profile|responsavel|membro|member|pessoa)_id$|^(criado|atualizado|created|updated)_(por|by)(_id)?$/i
const NOME_TABELA = '(?:(?:"?([a-z_][a-z0-9_]*)"?)\\.)?"?([a-z_][a-z0-9_]*)"?'
const NOME_GATEWAY = { stripe: 'Stripe', asaas: 'Asaas' }
const ASSINATURA = { stripe: /stripe-signature/i, asaas: /asaas-access-token/i }

/** Arquivos de texto de uma pasta da obra: [{ rel, texto }]. Não segue link simbólico; com teto de quantidade e de tamanho. */
function arquivosDe(raizObra, pasta, re) {
  const saida = []
  const inicio = path.join(raizObra, pasta)
  const andar = (dir, nivel) => {
    if (nivel > 8 || saida.length >= 2000) return
    let itens = []
    try { if (fs.lstatSync(dir).isSymbolicLink()) return; itens = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const d of itens.sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(dir, d.name)
      if (d.isSymbolicLink()) continue
      if (d.isDirectory()) { if (d.name !== 'node_modules' && !d.name.startsWith('.')) andar(p, nivel + 1); continue }
      if (!re.test(d.name)) continue
      try { if (fs.statSync(p).size <= 400_000) saida.push({ rel: path.relative(raizObra, p).split(path.sep).join('/'), texto: fs.readFileSync(p, 'utf8') }) } catch { /* ilegível: pula */ }
    }
  }
  andar(inicio, 0)
  return saida
}

const semComentarios = (sql) => String(sql || '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')

/**
 * O sistema separa os dados por empresa? { tabelas, coluna, com, sem }. coluna = null: não achei a coluna da empresa.
 * Como acha (nesta ordem): 1) a que a linha declarou em docs/venda.json ({"coluna_da_empresa": "..."}), se existir em alguma tabela;
 * 2) um nome conhecido (empresa_id, organizacao_id, tenant_id...); 3) o nome do próprio negócio (barbearia_id, academia_id): uma
 * coluna *_id que não é de pessoa, está em pelo menos 2 tabelas e em 60% delas, e tem a tabela de mesmo nome (barbearias).
 * É uma leitura dos arquivos, não uma prova: a prova de que um cliente não vê o dado do outro é o teste do vizinho, no "Colocar no ar".
 */
function variasEmpresas(raizObra) {
  const colunas = new Map() // tabela → Set de colunas "de empresa"
  for (const a of arquivosDe(raizObra, path.join('supabase', 'migrations'), /\.sql$/i)) {
    for (const comando of semComentarios(a.texto).split(';')) {
      const c = comando.trim()
      let m = new RegExp(`^create\\s+(?:unlogged\\s+)?table\\s+(?:if\\s+not\\s+exists\\s+)?${NOME_TABELA}\\s*\\(([\\s\\S]*)$`, 'i').exec(c)
      let tabela = null
      let corpo = ''
      if (m) { tabela = m[2]; corpo = m[3]; if (m[1] && m[1].toLowerCase() !== 'public') continue }
      else if ((m = new RegExp(`^alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?${NOME_TABELA}\\s+([\\s\\S]*)$`, 'i').exec(c))) { tabela = m[2]; corpo = m[3]; if ((m[1] && m[1].toLowerCase() !== 'public') || !colunas.has(tabela.toLowerCase())) continue }
      else if ((m = new RegExp(`^drop\\s+table\\s+(?:if\\s+exists\\s+)?${NOME_TABELA}`, 'i').exec(c))) { colunas.delete(m[2].toLowerCase()); continue }
      else continue
      tabela = tabela.toLowerCase()
      if (!colunas.has(tabela)) colunas.set(tabela, new Set())
      // Só o começo de cada definição de coluna (o nome), nunca o que vem depois (references outra_tabela(empresa_id) não conta).
      for (const parte of corpo.split(',')) {
        const n = /^\s*(?:add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?)?"?([a-z_][a-z0-9_]*)"?\s+[a-z]/i.exec(parte)
        if (n && /_(id|por|by)$/i.test(n[1])) colunas.get(tabela).add(n[1].toLowerCase())
      }
    }
  }
  const todas = [...colunas.keys()].sort()
  const conta = new Map()
  for (const cols of colunas.values()) for (const c of cols) conta.set(c, (conta.get(c) || 0) + 1)
  const formas = (raizNome) => [raizNome, `${raizNome}s`, raizNome.replace(/ao$/, 'oes'), raizNome.replace(/y$/, 'ies'), `${raizNome}es`]
  const maisComum = (lista) => lista.sort((a, b) => conta.get(b) - conta.get(a) || a.localeCompare(b))[0] || null
  let declarada = null
  try { const j = JSON.parse(fs.readFileSync(path.join(raizObra, 'docs', 'venda.json'), 'utf8')); if (j && typeof j.coluna_da_empresa === 'string' && /^[a-z_][a-z0-9_]{0,62}$/i.test(j.coluna_da_empresa)) declarada = j.coluna_da_empresa.toLowerCase() } catch { declarada = null }
  const doNegocio = () => maisComum([...conta.keys()].filter((c) => {
    if (!/_id$/.test(c) || RE_PESSOA.test(c)) return false
    const nomes = formas(c.replace(/_id$/, ''))
    const outras = todas.filter((t) => !nomes.includes(t))
    return todas.some((t) => nomes.includes(t)) && conta.get(c) >= 2 && conta.get(c) >= Math.ceil(outras.length * 0.6)
  }))
  const coluna = (declarada && conta.has(declarada) ? declarada : null) || maisComum([...conta.keys()].filter((c) => RE_EMPRESA.test(c))) || doNegocio()
  let publicas = []
  try { publicas = lerDeclaracao(fs.readFileSync(path.join(raizObra, 'docs', 'seguranca.json'), 'utf8')).publico.map((p) => p.tabela) } catch { publicas = [] }
  const ehADaEmpresa = (t) => !!coluna && formas(coluna.replace(/_id$/, '')).includes(t)
  const com = todas.filter((t) => coluna && colunas.get(t).has(coluna))
  const sem = todas.filter((t) => !com.includes(t) && !ehADaEmpresa(t) && !publicas.includes(t))
  return { tabelas: todas.length, coluna, com, sem }
}

/** Os preços (em centavos, sem repetir, em ordem) escritos na página aprovada. R$ 0 (plano grátis) não é preço a conferir. */
function precosDaPagina(html) {
  const texto = String(html || '').replace(/&nbsp;| /g, ' ')
  const achados = new Set()
  for (const m of texto.matchAll(/R\$\s{0,3}(\d{1,3}(?:\.\d{3})+|\d{1,7})(?:,(\d{2}))?(?!\d)/g)) {
    const centavos = Number(m[1].replace(/\./g, '')) * 100 + Number(m[2] || 0)
    if (centavos > 0 && centavos < 1e10) achados.add(centavos)
  }
  return [...achados].sort((a, b) => a - b)
}

const emReais = (centavos) => `R$ ${Math.floor(centavos / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${String(centavos % 100).padStart(2, '0')}`

/** O sistema conhece esse preço? Em centavos (4900), com vírgula ou ponto (49,00), ou inteiro ao lado de "R$" ou de um nome de preço. */
function sistemaTemPreco(corpo, centavos) {
  const reais = Math.floor(centavos / 100)
  const cent = String(centavos % 100).padStart(2, '0')
  const milhar = reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\\.?')
  const formas = [`(?<![\\d.,])${centavos}(?![\\d.,])`, `(?<!\\d)${milhar}[.,]${cent}(?!\\d)`]
  if (centavos % 100 === 0) formas.push(`R\\$\\s{0,3}${milhar}(?![\\d,.])`, `(?:preco|price|valor|amount|mensal|anual|monthly|yearly)[a-z_]*["']?\\s*[:=]\\s*${reais}(?![\\d.,])`)
  return new RegExp(formas.join('|'), 'i').test(corpo)
}

/** { bloqueia: [frases para a linha corrigir], dono: [as mesmas, em palavras simples], ressalvas: [só aviso] } */
function conferirVenda(raizObra, { html = '', gateway = null } = {}) {
  const bloqueia = []
  const dono = [] // a mesma lista, em palavras simples, para a tela do dono
  const ressalvas = []
  const telas = arquivosDe(raizObra, 'src', /\.(tsx?|jsx?)$/)
  const servidor = [...arquivosDe(raizObra, 'api', /\.(ts|js|mjs|cjs)$/), ...arquivosDe(raizObra, path.join('supabase', 'functions'), /\.(ts|js)$/)]
  const textoTelas = telas.map((a) => a.texto).join('\n')

  const falta = (paraODono, paraALinha) => { dono.push(paraODono); bloqueia.push(paraALinha) }

  const e = variasEmpresas(raizObra)
  if (!e.coluna) falta('ele ainda guarda tudo junto, sem separar os dados de cada empresa cliente', 'O sistema ainda não separa os dados por empresa: nenhuma tabela do banco tem a coluna da empresa (por exemplo, empresa_id). Vender assim misturaria os dados de um cliente com os de outro. Faça primeiro a separação por empresa (coluna da empresa em toda tabela de dados, com as regras de acesso do banco), sem perder os dados de hoje. Se o sistema JÁ separa e a coluna tem outro nome, declare em docs/venda.json: {"coluna_da_empresa": "nome_da_coluna"}.')
  else if (e.sem.length) ressalvas.push(`Estas tabelas não têm a coluna da empresa (${e.coluna}): ${e.sem.slice(0, 12).join(', ')}. Se guardam dado de cliente, precisam dela; se são iguais para todos, declare em docs/seguranca.json.`)

  if (!/['"`/]termos\b/i.test(textoTelas)) falta('falta a página dos termos de uso', 'Falta a página de termos de uso (/termos), com link na página de vendas.')
  if (!/['"`/]privacidade\b/i.test(textoTelas)) falta('falta a página da política de privacidade', 'Falta a página da política de privacidade (/privacidade), com link na página de vendas.')
  if (!/['"`]\/vendas\b/.test(textoTelas)) falta('a página de vendas ainda não está no endereço certo', 'Falta a página de vendas na rota pública /vendas.')

  const corpo = [...telas, ...servidor, ...arquivosDe(raizObra, path.join('supabase', 'migrations'), /\.sql$/i)].map((a) => a.texto).join('\n')
  for (const p of precosDaPagina(html)) {
    if (!sistemaTemPreco(corpo, p)) falta(`a página mostra ${emReais(p)}, mas o sistema não cobra esse valor`, `A página aprovada mostra ${emReais(p)}, mas esse preço não existe no sistema (planos e cobrança). O preço da página e o que o sistema cobra têm de ser o mesmo: use o da página aprovada.`)
  }

  if (!servidor.some((a) => /compra-teste/.test(a.rel))) falta('faltou a peça que o Atlas usa para fazer a compra de teste', 'Falta a compra de teste (POST /api/vendas/compra-teste), que o Atlas usa para conferir a venda de ponta a ponta antes de abrir.')
  const re = ASSINATURA[gateway]
  if (re && !servidor.some((a) => re.test(a.texto))) falta('o aviso de pagamento ainda aceitaria um aviso falso', `O aviso de pagamento (webhook) não confere a assinatura do ${NOME_GATEWAY[gateway]}. Sem isso, qualquer pessoa poderia avisar "pagou" sem pagar: confira a assinatura e ignore o aviso sem ela.`)
  return { bloqueia, dono, ressalvas }
}

module.exports = { variasEmpresas, precosDaPagina, conferirVenda }
