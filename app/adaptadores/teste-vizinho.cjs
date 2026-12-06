// Teste do vizinho (Luiz, 06/12/2026, revisão do agente seguranca: "Vamos fazer todos os itens, inclusive o 4").
//
// POR QUE EXISTE: o furo mais grave de um sistema com vários usuários é um cliente ver ou mudar o dado do outro. Ler as regras do
// banco ajuda, mas só TENTAR prova. Esta conferência é do próprio Atlas, por código, sem IA, no banco de verdade da obra.
//
// COMO FAZ (regra aprovada pelo Luiz: gravar dado de teste só enquanto ninguém usa o sistema; depois, só tentar ler)
//  - Banco SEM gente de verdade (nenhuma conta além das de teste do Atlas — é o caso da primeira publicação): cria as contas
//    de teste A e B, grava UMA linha de teste por tabela com a conta A e tenta, com a conta B, ler, mudar e apagar essa linha.
//    Conseguiu = achado. No fim apaga a linha (com a chave do servidor) e as duas contas, sempre.
//  - Banco COM gente de verdade: não grava nada. Cria só a conta B e tenta LER cada tabela. Se uma conta nova, que acabou de
//    nascer, enxerga linhas que não são dela, são dados de outras pessoas = achado. No fim apaga a conta.
//  - Tabela declarada em docs/seguranca.json (para todos, ou para todos os que entram) não é achado naquilo que foi declarado.
//  - Tabela que não dá para preencher sozinho (aponta para outra tabela, tipo que não conheço, sem chave "id") fica de fora do
//    teste de gravar e é dita em `naoGravou`: nunca invento dado que pode quebrar o banco do cliente.
//
// Este arquivo não fala com a rede: recebe `rede` pronta (no-ar-rede.cjs, com endereço e caminhos conferidos). O dado do cliente
// não sai do computador dele: daqui só seguem frases com o NOME da tabela.
'use strict'
const crypto = require('node:crypto')

const RE_TABELA = /^[a-z_][a-z0-9_]{0,62}$/i
const RE_EMAIL_TESTE = /^teste-atlas-[a-z0-9_-]{1,20}-[a-f0-9]{6}@example\.com$/i
const RE_COLUNA_DO_DONO = /^(user_?id|usuario(_id)?|dono(_id)?|owner(_id)?|criado_por|created_by|autor(_id)?|perfil_id|profile_id)$/i
const MAX_TABELAS = 40

/** As colunas de cada tabela do esquema public (só o desenho do banco; nenhum dado de ninguém). */
const CONSULTA_COLUNAS = "select c.relname as tabela, a.attname as coluna, format_type(a.atttypid, a.atttypmod) as tipo, a.attnotnull as obrigatoria, (d.adbin is not null or a.attidentity <> '' or a.attgenerated <> '') as tem_padrao, (select fn.nspname || '.' || fc.relname from pg_constraint k join pg_class fc on fc.oid = k.confrelid join pg_namespace fn on fn.oid = fc.relnamespace where k.conrelid = c.oid and k.contype = 'f' and a.attnum = any(k.conkey) limit 1) as aponta_para, exists(select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'p' and k.conkey = array[a.attnum]) as chave from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum where n.nspname = 'public' and c.relkind = 'r' order by 1, a.attnum"

/** A linha de teste de uma tabela: só o obrigatório sem valor padrão; a coluna que aponta para a conta leva a conta A.
 *  null = não dá para preencher sozinho com segurança. */
function linhaDeTeste(colunas, idA) {
  const linha = {}
  for (const c of colunas) {
    if (c.chave && !c.tem_padrao) return null // chave sem valor padrão: não invento
    const tipo = String(c.tipo || '').toLowerCase()
    if (c.aponta_para === 'auth.users' || (!c.aponta_para && tipo === 'uuid' && RE_COLUNA_DO_DONO.test(c.coluna))) { linha[c.coluna] = idA; continue }
    if (!c.obrigatoria || c.tem_padrao) continue
    if (c.aponta_para) return null // precisa de uma linha em outra tabela
    if (/^(text|character varying|character|citext)/.test(tipo)) linha[c.coluna] = 'teste-atlas'
    else if (/^(integer|bigint|smallint|numeric|real|double precision)/.test(tipo)) linha[c.coluna] = 1
    else if (tipo === 'boolean') linha[c.coluna] = false
    else if (/^(timestamp|date)/.test(tipo)) linha[c.coluna] = new Date().toISOString()
    else if (/^jsonb?$/.test(tipo)) linha[c.coluna] = {}
    else if (tipo === 'uuid') linha[c.coluna] = crypto.randomUUID()
    else return null
  }
  return linha
}

const juntar = (l) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`)
const ok2xx = (x) => x && x.status >= 200 && x.status < 300
const linhasDe = (x) => (x && Array.isArray(x.linhas) ? x.linhas : [])

/**
 * rede: { listarContas() -> e-mails, criarConta(email, senha) -> id, apagarConta(id), entrar(email, senha) -> jwt,
 *         rest(metodo, tabela, filtro | null, corpo | null, jwt | null) -> { status, linhas } }   (jwt null = chave do servidor)
 * Devolve { feito, modo: 'completo' | 'so-leitura' | 'sem-tabelas', pontos, gravou, naoGravou }.
 */
async function testeDoVizinho({ tabelas, colunas = [], declaracao, rede, gerarSenha = () => crypto.randomBytes(24).toString('base64url'), sufixo = () => crypto.randomBytes(3).toString('hex'), pular = [] }) {
  const r = { feito: false, modo: null, pontos: [], gravou: [], naoGravou: [] }
  const nomes = (tabelas || []).map((t) => t && t.nome).filter((n) => typeof n === 'string' && RE_TABELA.test(n) && !pular.includes(n)).slice(0, MAX_TABELAS)
  if (!nomes.length) return { ...r, feito: true, modo: 'sem-tabelas' }
  const declarada = (t, acao) => !!(declaracao && Array.isArray(declaracao.publico) && declaracao.publico.some((p) => p.tabela === t.toLowerCase() && p.pode.includes(acao)))
  const conserto = (t) => `Conserto: a regra de acesso de "${t}" passa a olhar de quem é o dado (cada conta só alcança o que é dela); se todos os que entram podem de propósito, declarar em docs/seguranca.json com o motivo.`
  const contas = []
  const criar = async (papel) => {
    const email = `teste-atlas-${papel}-${sufixo()}@example.com`
    const senha = gerarSenha()
    const id = await rede.criarConta(email, senha)
    contas.push(id)
    return { id, jwt: await rede.entrar(email, senha) }
  }
  try {
    const emails = await rede.listarContas()
    const temGente = (Array.isArray(emails) ? emails : []).some((e) => typeof e === 'string' && !RE_EMAIL_TESTE.test(e))
    r.modo = temGente ? 'so-leitura' : 'completo'
    const B = await criar('vizinho-b')
    if (temGente) {
      for (const t of nomes) {
        if (declarada(t, 'ler')) continue
        const x = await rede.rest('GET', t, null, null, B.jwt)
        const alheias = linhasDe(x).filter((l) => !JSON.stringify(l).includes(B.id)) // a linha da própria conta nova (gatilho) não conta
        if (ok2xx(x) && alheias.length) r.pontos.push(`No teste do vizinho, uma conta nova, criada agora, conseguiu ler dados de "${t}" que são de outras pessoas. ${conserto(t)}`)
      }
    } else {
      const A = await criar('vizinho-a')
      for (const t of nomes) {
        const cols = colunas.filter((c) => c && c.tabela === t)
        const linha = cols.some((c) => c.coluna === 'id' && c.chave) ? linhaDeTeste(cols, A.id) : null
        if (!linha) { r.naoGravou.push(t); continue }
        const ins = await rede.rest('POST', t, null, linha, A.jwt)
        if (!ok2xx(ins)) { r.naoGravou.push(t); continue } // a própria conta não pôde gravar (regra, gatilho, conferência do banco)
        let id = linhasDe(ins)[0] && linhasDe(ins)[0].id
        if (id === undefined || id === null) { // gravou mas a conta A não lê de volta: acho a linha com a chave do servidor
          const s = linhasDe(await rede.rest('GET', t, null, null, null)).find((l) => JSON.stringify(l).includes(A.id) || JSON.stringify(l).includes('teste-atlas'))
          id = s && s.id
        }
        if (id === undefined || id === null || !/^[\w-]{1,64}$/.test(String(id))) { r.naoGravou.push(t); continue }
        r.gravou.push(t)
        const filtro = `id=eq.${id}`
        const furos = []
        try {
          if (linhasDe(await rede.rest('GET', t, filtro, null, B.jwt)).length && !declarada(t, 'ler')) furos.push('ler')
          const campo = Object.keys(linha).find((k) => linha[k] === 'teste-atlas') || Object.keys(linha).find((k) => linha[k] === 1)
          if (campo && linhasDe(await rede.rest('PATCH', t, filtro, { [campo]: linha[campo] === 1 ? 2 : 'teste-atlas-b' }, B.jwt)).length && !declarada(t, 'mudar')) furos.push('mudar')
          if (linhasDe(await rede.rest('DELETE', t, filtro, null, B.jwt)).length && !declarada(t, 'apagar')) furos.push('apagar')
        } finally {
          try { await rede.rest('DELETE', t, filtro, null, null) } catch { /* a conta A some com as linhas ligadas a ela; o resto fica dito abaixo */ }
        }
        if (furos.length) r.pontos.push(`No teste do vizinho, em "${t}", uma conta conseguiu ${juntar(furos)} o que outra conta gravou: um cliente alcança o dado do outro. ${conserto(t)}`)
      }
    }
    r.feito = true
  } catch {
    r.feito = false // rede caiu no meio: o que já foi achado continua valendo; o resto fica como não conferido
  } finally {
    for (const id of contas) { try { await rede.apagarConta(id) } catch { /* a faxina das contas de teste apaga na próxima vez */ } }
  }
  return r
}

module.exports = { testeDoVizinho, linhaDeTeste, CONSULTA_COLUNAS, RE_EMAIL_TESTE }
