// Adaptador real do PonteOcorrencias (src/app/ponte-ocorrencia.ts) — processo principal do Electron (só Windows).
//
// O QUE FAZ
//  O livro de ocorrências do kit (.claude/hooks/ocorrencias.cjs) mora em <obra>\docs\ocorrencias.json. O kit NÃO fica no
//  repositório do cliente, então este adaptador lê e grava o MESMO formato direto (o teste confere paridade com o script do kit).
//  ler(pasta): a primeira ocorrência ABERTA que exige o cliente (cota é F10 e cobrança é outra parada: ficam de fora). Traduz com
//    espelho de ocorrenciaDoKit: motivo/ação/passos/serviço viram DADO (comoDado: sem HTML/Markdown, uma linha, tamanho limitado),
//    nunca executados, sem link nem imagem vindos de dado (print é só legenda). Quem escreveu a entrada pode ser um serviço externo.
//  resolver(pasta, id, segredo?): a chave colada vai ao COFRE (DPAPI, cofre.cjs) e NUNCA a arquivo/log/livro; só depois fecha a
//    ocorrência (status 'resolvida', nota fixa). Cofre indisponível = nada é fechado ('cofre-indisponivel'): nem a chave se perde
//    nem a ocorrência some. Segredo só vale para ocorrência que tem `campo`. Chave do cofre: oc/<hash da obra>/<id>.
//  adiar(pasta, id): registra uma `tentativa` ("adiada pelo cliente") e MANTÉM aberta; o resto da linha segue.
//  avisar(pasta, id): UMA vez por ocorrência e por canal (<obra>\.atlas\avisos.json guarda só {id, canal, em}, nunca o conteúdo).
//    Canais ainda NÃO EXISTEM neste computador, por isso nada finge: sem canal ligado devolve {celular:false, email:false} e a tela
//    diz isso com calma e mantém o passo a passo nela. PENDÊNCIA (app/PENDENTE-ENTREGAR.md): (a) celular depende da conexão do
//    Remote Control (celular.cjs); (b) e-mail precisa de um endpoint do servidor (Resend, autenticado pelo token do dispositivo,
//    como o /verificar) que mande o e-mail da conta do cliente; o e-mail do cliente fica no servidor, não em arquivo daqui.
//    Os canais entram por `canais: { celular(msg), email(msg) }` (async, devolvem true/false); msg = só título e motivo já limpos.
//
// COMO TESTAR (Windows): `node --test app/adaptadores/*.teste.cjs`. Na máquina: abrir uma ocorrência na obra
// (`node .claude/hooks/ocorrencias.cjs abrir ...` com CLAUDE_PROJECT_DIR=<obra>) e abrir o painel: a tela F11 aparece.
'use strict'
const { receitaDe, passosDaReceita, fazerReceita } = require('./receita-ocorrencia.cjs')
const { chavePagamentoDe } = require('./pagamento-obra.cjs')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { caminhoSeguro } = require('../seguro.cjs')
const { pastaDaObra, pastaAtlas, gravarAtomico, lerJson } = require('./obra-fs.cjs')
const { comoDado } = require('./plan-md.cjs')
const { tipoDaTrava } = require('./travas.cjs')
const { pedeSegredoEmArquivo } = require('./segredo-em-arquivo.cjs')

// Palavra inteira para cota (não casa "cotação", "escota").
const RE_COTA = /(?<!\p{L})(?:cota|quota|limite de uso|usage limit|rate.?limit)(?!\p{L})/iu
const RE_COBRANCA = /billing|cobran|pagamento|fatura|cart[aã]o/i
const MAX_SEGREDO = 4000

const str = (v) => (typeof v === 'string' ? v : '')
/** Igual a textoDaObra (ponte-cota.ts): uma linha, sem marcação, tamanho limitado. */
const textoDaObra = (t, max = 120) => comoDado(str(t), max).join(' ').slice(0, max).trim()

/** Corta na palavra inteira, com reticências (Eduardo, 03/12/2026: a tela mostrou "preencher os se"). */
const cortar = (t, max) => {
  if (t.length <= max) return t
  const c = t.slice(0, max)
  const i = c.lastIndexOf(' ')
  return (i > max / 2 ? c.slice(0, i) : c).replace(/[\s,;:.]+$/, '') + '…'
}
/** O `--pessoa` do kit (passo a passo de leigo) vira um passo por frase. "1. … 2. …" também separa. */
const passosDaPessoa = (txt) => str(txt).replace(/(^|\s)\d{1,2}[.)]\s+/g, '\n').split(/\n|(?<=[.!?])\s+(?=[\p{Lu}"“])/u)
  .map((s) => cortar(textoDaObra(s, 400), 220)).filter(Boolean).slice(0, 8).map((titulo) => ({ titulo, desc: '' }))
const MOTIVO_COM_PASSOS = 'Falta uma coisa que só você consegue fazer. Siga os passos abaixo, um de cada vez.'
const MOTIVO_SEM_PASSOS = 'O Atlas tentou resolver isto sozinho e não conseguiu.'

/** Espelho de ocorrenciaDoKit (src/app/ponte-ocorrencia.ts). Manter em sincronia. */
function ocorrenciaDoKit(o) {
  if (!o || o.status !== 'aberta' || !Number.isInteger(o.id)) return null
  const passos = (Array.isArray(o.passos) ? o.passos : []).slice(0, 12)
    .map((p) => ({ titulo: textoDaObra(p && p.titulo, 100), desc: textoDaObra(p && p.desc, 220), print: str(p && p.print) ? textoDaObra(p.print, 100) : undefined }))
    .filter((p) => p.titulo)
  const acao = cortar(textoDaObra(o.acao, 400), 200)
  const daPessoa = passos.length ? [] : passosDaPessoa(o.pessoa)
  const min = typeof o.minutos === 'number' && o.minutos > 0 ? Math.min(Math.round(o.minutos), 240) : 5
  const campo = o.campo && str(o.campo.rotulo) ? { rotulo: textoDaObra(o.campo.rotulo, 80), dica: textoDaObra(o.campo.dica, 160) } : undefined
  const servico = textoDaObra(o.servico, 60)
  return {
    id: o.id,
    titulo: servico ? `${servico}: precisa de você` : 'Precisa de você',
    // Só a ocorrência com passos próprios (feita para a tela) mostra o motivo como veio. O motivo e a ação que a linha escreve são
    // técnicos ("definir SETOP_MG_URL"): nunca viram texto nem passo da tela; ficam em `tecnico`, recolhidos, para a Ajuda.
    motivo: passos.length ? (textoDaObra(o.motivo, 400) || 'Só você pode resolver isto, porque é a sua conta.') : daPessoa.length ? MOTIVO_COM_PASSOS : MOTIVO_SEM_PASSOS,
    minutos: min,
    passos: passos.length ? passos : daPessoa,
    campo,
    ...(passos.length || daPessoa.length ? {} : { semPasso: true }),
    // Eduardo, 04/12/2026: o detalhe aparecia cortado ("a carga segue manual por…") e não havia como ler o resto. A tela mostra
    // o começo (`tecnico`) e, quando ele foi cortado, "Ver o texto inteiro" abre tudo (`tecnicoInteiro`).
    ...(passos.length ? {} : (() => {
      const acaoInteira = textoDaObra(o.acao, 3000)
      const inteiro = [textoDaObra(o.motivo, 3000), acaoInteira && `O que falta: ${acaoInteira}`].filter(Boolean).join(' · ')
      const curto = cortar([textoDaObra(o.motivo, 400), acao && `O que falta: ${acao}`].filter(Boolean).join(' · '), 600)
      return { tecnico: curto, ...(inteiro && inteiro !== curto ? { tecnicoInteiro: inteiro } : {}) }
    })()),
  }
}

/** Esta entrada aberta é um caso do cliente (nem cota, que é F10, nem cobrança, nem trava conhecida, que tem ficha própria)? */
// A Vercel que "não publica a main sozinha" (autor do commit sem acesso ao time, sem repositório ligado): quem resolve é o próprio
// Atlas, publicando. Nunca chama o cliente e é fechada quando o Atlas publica. Mesmo filtro do kit (.claude/hooks/ocorrencias.cjs)
// e do vigia (vigia.cjs).
const RE_ENTREGA_TRAVADA = /entrega em produ[cç][aã]o travada/i
const VERCEL_DO_ATLAS = (o) => /vercel/i.test(str(o.servico)) && !/limite/i.test(str(o.motivo)) && /team_?access|must have access|autor|author|bloquead|n[aã]o publica|sem reposit[oó]rio|reposit[oó]rio ligado/i.test(str(o.motivo))
const exigeCliente = (o) => o && o.status === 'aberta' && !tipoDaTrava(o) && !VERCEL_DO_ATLAS(o) && Number.isInteger(o.id) && !RE_COTA.test(`${str(o.servico)} ${str(o.motivo)}`) && !RE_COBRANCA.test(`${str(o.servico)} ${str(o.motivo)}`)

/**
 * `deps`: { raiz, cofre ({guardar}), canais?: { celular?, email? }, agora? }
 */
/** A chave colada ou a de "Contas" serve para esta receita? (mesmo gateway e mesmo modo: teste com teste, de verdade com de verdade) */
function chaveDaReceita(r, bruta) {
  const ch = chavePagamentoDe(bruta)
  return ch && ch.gateway === r.gateway && ch.teste === (r.modo === 'teste') ? ch : null
}

/**
 * `receitas` (10/12/2026): parada de chave de pagamento que o Atlas resolve quase sozinho (receita-ocorrencia.cjs).
 * porNaVercel(pasta, nome, valor), site(pasta), apiPagamento(...) e chaveDeContas() (a chave que a pessoa já ligou em "Contas").
 */
function criarOcorrencias({ raiz, cofre, canais = {}, agora = () => new Date(), receitas = null }) {
  const receitaDaParada = (o) => (receitas ? receitaDe(o) : null)
  const chaveDeContas = async (r) => { try { const k = await receitas.chaveDeContas(); return k ? chaveDaReceita(r, k) : null } catch { return null } }
  const arquivoLivro = (pasta) => caminhoSeguro(raiz, pasta, 'docs', 'ocorrencias.json')
  const lerLivro = (pasta) => {
    pastaDaObra(raiz, pasta)
    const d = lerJson(arquivoLivro(pasta))
    if (!d || !Array.isArray(d.ocorrencias)) return null
    // Luiz (29/12/2026 14h35, FIO): pedido de chave em arquivo nunca chega à tela. Fecha com o motivo, e a obra acha outro caminho.
    const ruins = d.ocorrencias.filter((o) => o && o.status === 'aberta' && pedeSegredoEmArquivo(`${str(o.pessoa)} ${(Array.isArray(o.passos) ? o.passos : []).map((p) => `${str(p && p.titulo)} ${str(p && p.desc)}`).join(' ')}`))
    if (ruins.length) {
      for (const o of ruins) { o.status = 'resolvida'; o.resolvida_em = agora().toISOString(); o.nota_final = 'O Atlas recusou: chave nunca vai em arquivo. O cliente não enviou nada. Não peça a chave de novo se ela já está nos segredos do servidor: teste por lá, ou pare e ofereça "Concluir assim".' }
      try { gravarAtomico(arquivoLivro(pasta), JSON.stringify(d, null, 2) + '\n') } catch { /* só leitura: a tela já não mostra */ }
    }
    return d
  }
  /** Grava no formato do kit (JSON de 2 espaços). Relê logo antes: a linha de produção também escreve no livro. */
  const gravarLivro = (pasta, d) => gravarAtomico(arquivoLivro(pasta), JSON.stringify(d, null, 2) + '\n')
  const achar = (pasta, id) => {
    if (!Number.isInteger(id)) throw new Error('ocorrencia-inexistente')
    const d = lerLivro(pasta)
    // O aberto com este número (a linha às vezes repete um número já fechado: "ocorrencia-inexistente" na cara do cliente).
    const o = d && d.ocorrencias.find((x) => x && x.id === id && x.status === 'aberta')
    if (!o || o.status !== 'aberta' || !exigeCliente(o)) throw new Error('ocorrencia-inexistente')
    return { d, o }
  }
  /** Nomes dos arquivos que chegaram em arquivos-do-cliente/ depois de `desde` (os 10 mais novos). Só nomes; nunca o conteúdo. */
  const arquivosDesde = (pasta, desde) => {
    const t0 = Date.parse(desde)
    if (!Number.isFinite(t0)) return []
    try {
      const dir = caminhoSeguro(raiz, pasta, 'arquivos-do-cliente')
      return fs.readdirSync(dir, { withFileTypes: true })
        .filter((x) => x.isFile() && !x.name.startsWith('.'))
        .map((x) => ({ nome: x.name, em: fs.statSync(path.join(dir, x.name)).mtimeMs }))
        .filter((x) => x.em >= t0).sort((a, b) => b.em - a.em).slice(0, 10).map((x) => x.nome)
    } catch { return [] }
  }
  const arquivoAvisos = (pasta) => caminhoSeguro(raiz, pasta, '.atlas', 'avisos.json')
  const lerAvisos = (pasta) => { const a = lerJson(arquivoAvisos(pasta)); return a && Array.isArray(a.enviados) ? a.enviados : [] }

  return {
    async ler(pasta) {
      const d = lerLivro(pasta)
      if (!d) return null
      for (const o of d.ocorrencias) if (exigeCliente(o)) {
        let t = ocorrenciaDoKit(o)
        if (!t) continue
        const r = receitaDaParada(o)
        if (r) {
          const nome = r.gateway === 'asaas' ? `Asaas${r.modo === 'teste' ? ' (teste)' : ''}` : `Stripe${r.modo === 'teste' ? ' (teste)' : ''}`
          const { semPasso: _s, tecnico: _t, tecnicoInteiro: _i, ...resto } = t
          t = { ...resto, motivo: 'Só um pedaço é seu: pegar a chave no site. O resto o Atlas faz sozinho.', minutos: 3, passos: passosDaReceita(r),
            campo: { rotulo: `Chave de API do ${nome}`, dica: 'Vai direto para o servidor do seu sistema. O Atlas não guarda cópia.' },
            receita: { gateway: r.gateway, modo: r.modo, jaLigada: !!(await chaveDeContas(r)) } }
        }
        // A tela lembra do que o cliente já mandou por esta parada, mesmo depois de fechar o Atlas (04/12/2026).
        const enviados = arquivosDesde(pasta, o.criada_em)
        return enviados.length ? { ...t, arquivosEnviados: enviados } : t
      }
      return null
    },

    /** Tudo o que espera o dono (com o passo a passo de leigo), mesmo com a obra trabalhando em outra parte. A que se resolve publicando
     *  tem cartão próprio ("falta publicar", posobra.historico) e a técnica, sem passo de leigo, não vira pedido. */
    async paraVoce(pasta) {
      const d = lerLivro(pasta)
      if (!d) return []
      return d.ocorrencias.filter((o) => exigeCliente(o) && !(o.destino === 'atlas' && /public/i.test(`${str(o.motivo)} ${str(o.pessoa)}`)))
        .map((o) => ({ o, t: ocorrenciaDoKit(o) })).filter(({ t }) => t && !t.semPasso && t.passos.length).slice(0, 5)
        .map(({ o, t }) => ({ id: o.id, passos: t.passos.map((p) => p.titulo), comChave: !!(t.campo || receitaDaParada(o)) }))
    },

    async avisar(pasta, id) {
      const { o } = achar(pasta, id)
      const t = ocorrenciaDoKit(o)
      const msg = { id, titulo: t.titulo, motivo: t.motivo, minutos: t.minutos }
      const ja = lerAvisos(pasta)
      const res = { celular: false, email: false }
      let mudou = false
      for (const canal of ['celular', 'email']) {
        if (ja.some((e) => e.id === id && e.canal === canal)) { res[canal] = true; continue } // uma vez só: não manda de novo
        const envia = canais[canal]
        if (typeof envia !== 'function') continue // sem canal ligado: não finge
        let ok = false
        try { ok = (await envia(msg)) === true } catch { ok = false }
        if (ok) { res[canal] = true; ja.push({ id, canal, em: agora().toISOString() }); mudou = true }
      }
      if (mudou) {
        const dir = pastaAtlas(raiz, pasta)
        gravarAtomico(require('node:path').join(dir, 'avisos.json'), JSON.stringify({ versao: 1, enviados: ja }) + '\n')
      }
      return res
    },

    async resolver(pasta, id, segredo, arquivos) {
      const { o } = achar(pasta, id)
      const temSegredo = segredo !== undefined && segredo !== null && segredo !== ''
      // Receita (10/12/2026): a chave vai SÓ para a Vercel do cliente (não para o cofre) e o Atlas faz o resto. Falhou: nada fecha.
      const receita = receitaDaParada(o)
      let notaDaReceita = null
      if (receita) {
        const ch = temSegredo ? chaveDaReceita(receita, segredo) : await chaveDeContas(receita)
        if (!ch) throw new Error(temSegredo ? 'chave-invalida' : 'segredo-obrigatorio')
        notaDaReceita = await fazerReceita(receita, pasta, ch, receitas)
      }
      if (!receita) {
        // Ocorrência com `campo` pede uma chave: sem ela NÃO fecha (senão a linha seguiria sem a credencial).
        if (!temSegredo && o.campo && str(o.campo.rotulo)) throw new Error('segredo-obrigatorio')
        if (temSegredo) {
          // eslint-disable-next-line no-control-regex
          if (typeof segredo !== 'string' || segredo.length > MAX_SEGREDO || /[\u0000-\u001F\u007F]/.test(segredo)) throw new Error('segredo-invalido')
          if (!(o.campo && str(o.campo.rotulo))) throw new Error('campo-inexistente')
          const chave = `oc/${crypto.createHash('sha256').update(pasta).digest('hex').slice(0, 16)}/${id}`
          await cofre.guardar(chave, segredo) // falha (cofre-indisponivel) => nada é fechado
        }
      }
      // Relê logo antes de gravar (a linha pode ter escrito no livro enquanto o cliente resolvia).
      const d = lerLivro(pasta)
      const atual = d && d.ocorrencias.find((x) => x && x.id === id && x.status === 'aberta')
      if (!atual || atual.status !== 'aberta') throw new Error('ocorrencia-inexistente')
      atual.status = 'resolvida'
      atual.resolvida_em = agora().toISOString()
      // O cliente mandou arquivos por esta parada (Eduardo, 04/12/2026): a obra precisa saber o que chegou e onde está.
      // Só o nome do arquivo (sem pasta, sem quebra de linha), no máximo 10.
      const nomes = (Array.isArray(arquivos) ? arquivos : []).filter((n) => typeof n === 'string')
        // eslint-disable-next-line no-control-regex
        .map((n) => n.replace(/[\u0000-\u001F\u007F]/g, ' ').split(/[\\/]/).pop().trim()).filter((n) => n && n !== '.' && n !== '..' && n.length <= 160).slice(0, 10)
      atual.nota_final = notaDaReceita ? notaDaReceita : nomes.length ? `Resolvida pelo cliente no Atlas. O cliente enviou pelo Atlas (pasta arquivos-do-cliente/ da obra): ${nomes.join(', ')}.` : 'Resolvida pelo cliente no Atlas.'
      gravarLivro(pasta, d)
    },

    /** Conta religada (27/11/2026): fecha as travas "conta desligada" dos serviços que voltaram. Devolve os serviços fechados. */
    async fecharContas(pasta, ligados) {
      const quais = new Set((Array.isArray(ligados) ? ligados : []).map((x) => String(x).toLowerCase()))
      const d = lerLivro(pasta)
      if (!d) return []
      const fechados = new Set()
      for (const o of d.ocorrencias) {
        if (!o || o.status !== 'aberta' || tipoDaTrava(o) !== 'conta-desligada') continue
        const serv = String(o.servico || '').toLowerCase()
        const qual = ['github', 'vercel', 'supabase'].find((x) => serv.includes(x))
        if (!qual || !quais.has(qual)) continue
        o.status = 'resolvida'
        o.resolvida_em = agora().toISOString()
        o.nota_final = 'Conta ligada de novo pelo cliente no Atlas.'
        fechados.add({ github: 'GitHub', vercel: 'Vercel', supabase: 'Supabase' }[qual])
      }
      if (fechados.size) gravarLivro(pasta, d)
      return [...fechados]
    },

    /** O Atlas acabou de publicar: fecha as paradas que a própria publicação resolve (a Vercel que não publica sozinha). */
    async fecharDaPublicacao(pasta) {
      pasta = String(pasta)
      pastaDaObra(raiz, pasta)
      const d = lerLivro(pasta)
      // FIO do Luiz (09/12/2026): "entrega em produção travada" também se resolve quando o dono publica pelo Atlas. O sistema
      // está no ar: os consertos são testados nele, sem a obra publicar nada.
      const alvo = d && Array.isArray(d.ocorrencias) ? d.ocorrencias.filter((o) => o && o.status === 'aberta' && (VERCEL_DO_ATLAS(o) || RE_ENTREGA_TRAVADA.test(str(o.motivo)) || (o.destino === 'atlas' && /public/i.test(`${str(o.motivo)} ${str(o.pessoa)}`)))) : []
      for (const o of alvo) { o.status = 'resolvida'; o.resolvida_em = agora().toISOString(); o.nota_final = 'O Atlas publicou o sistema pelo "Colocar no ar": ele já está no ar. Teste no endereço no ar; não publique nada pela obra.' }
      if (alvo.length) gravarLivro(pasta, d)
      return { fechadas: alvo.length }
    },

    async adiar(pasta, id) {
      achar(pasta, id)
      const d = lerLivro(pasta)
      const atual = d && d.ocorrencias.find((x) => x && x.id === id && x.status === 'aberta')
      if (!atual || atual.status !== 'aberta') throw new Error('ocorrencia-inexistente')
      if (!Array.isArray(atual.tentativas)) atual.tentativas = []
      atual.tentativas.push({ em: agora().toISOString(), nota: 'Adiada pelo cliente no Atlas.' })
      gravarLivro(pasta, d)
    },
  }
}

module.exports = { criarOcorrencias, ocorrenciaDoKit, exigeCliente }
