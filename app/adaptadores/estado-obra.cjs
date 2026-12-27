// M96 — O estado da obra viaja pelo GitHub do próprio cliente (07/12/2026).
//
// POR QUE EXISTE: o código da obra já vive no GitHub do cliente (a versão oficial). Mas o Atlas guarda, fora do git, o ponto em
// que a construção está (.atlas/roteiro.json), o modo, o diário, a revisão geral e os pedidos de mudança (posobra/). Para a nuvem
// continuar do ponto exato em que o computador parou (e o contrário), esse estado precisa ir junto. Ele vai para um ramo à parte
// no repositório do cliente, `atlas-estado`, e NUNCA passa pelo servidor do Atlas.
//
// COMO
//  guardar(dir, lugar): monta uma versão com os arquivos da LISTA (e nada mais), sem tocar na main nem nos arquivos de trabalho
//    (git hash-object / mktree / commit-tree, direto no banco do git) e manda para origin/atlas-estado. Sem mudança: não cria versão.
//  trazer(dir): busca o ramo; se a última versão não é a que este lado já viu ou escreveu, copia os arquivos da LISTA para a pasta
//    e apaga daqui os da lista que não existem mais lá. Qualquer outro caminho no ramo (ex.: alguém pôs um package.json) é ignorado.
//  Só um lado trabalha por vez (vez.cjs): quem entrega guarda antes, quem pega traz antes. Por isso "o último que guardou vale".
'use strict'
const fs = require('node:fs')
const path = require('node:path')

const RAMO = 'atlas-estado'
const REF_LOCAL = 'refs/atlas/estado'
const MANIFESTO = 'estado.json'
const MARCA = path.join('.atlas', 'estado-visto.json')
const MAX_ARQUIVO = 1_000_000
const MAX_TOTAL = 8_000_000
const TRAVA_VELHA_MS = 10 * 60_000

const ATLAS = ['roteiro.json', 'modo.json', 'linha.json', 'fundacao.json', 'capacidades.json', 'cronograma.json', 'estado.json', 'no-ar.json', 'objetivo.json', 'publicar.json', 'seguir.json', 'pausa-publicar.json', 'desempenho.json', 'teste.json', 'diario.jsonl', 'consumo.jsonl']
const NOME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/

/** O caminho (com /) está na lista do estado? */
function permitido(rel) {
  if (typeof rel !== 'string' || rel.includes('..') || rel.includes('\\') || rel.startsWith('/')) return false
  const p = rel.split('/')
  if (!['.atlas', 'posobra'].includes(p[0]) || !p.slice(1).every((x) => NOME.test(x))) return false
  if (p[0] === '.atlas' && p.length === 2) return ATLAS.includes(p[1])
  if (p[0] === '.atlas' && p.length === 3 && p[1] === 'revisao-geral') return p[2].endsWith('.json')
  // Luiz, 11/12/2026 18h57: o Testar a ideia também roda na nuvem; os testes viajam com o estado.
  if (p[0] === '.atlas' && p.length === 4 && p[1] === 'testes') return /^\d{1,4}$/.test(p[2]) && p[3].endsWith('.json')
  if (p[0] === 'posobra' && p.length === 2) return ['historico.json', 'fila.json', 'previa.json'].includes(p[1])
  if (p[0] === 'posobra' && p.length === 3 && p[1] === 'pedidos') return p[2].endsWith('.md')
  return false
}

// ───── Juntar os dois lados (Luiz, FIO, 26/12/2026 11h24: "voltou para essa tela e não apareceu nenhuma mensagem") ─────
// A cópia do GitHub era a de antes do teste e apagava o resultado. O que cada lado sabe de mais novo fica.
const ANDAR = ['em-andamento', 'para-conferir', 'no-ar', 'descartada', 'cancelada']
const hora = (x) => Date.parse(x || '') || 0
const horaDoTeste = (h) => Math.max(hora(h.testarEm), h.conferencia ? Math.max(hora(h.conferencia.em), hora(h.conferencia.ate)) : 0)
/** posobra/historico.json: pedido por pedido. A situação só anda para a frente; o teste (feito ou mandado fazer) que vale é o mais novo. */
function juntarHistorico(aqui, la) {
  const ler = (t) => { try { const j = JSON.parse(t); return j && Array.isArray(j.pedidos) ? j : null } catch { return null } }
  const a = ler(aqui); const b = ler(la)
  if (!a) return la
  if (!b) return aqui
  const daqui = new Map(a.pedidos.filter((h) => h && h.id).map((h) => [String(h.id), h]))
  const pedidos = b.pedidos.map((h) => {
    const x = h && daqui.get(String(h.id))
    if (!x) return h
    daqui.delete(String(h.id))
    const frente = ANDAR.indexOf(x.status) > ANDAR.indexOf(h.status) ? { ...h, ...x } : { ...x, ...h }
    const { conferencia: _c, testar: _t, testarEm: _e, ...resto } = frente
    const teste = horaDoTeste(x) > horaDoTeste(h) ? x : h
    for (const k of ['conferencia', 'testar', 'testarEm']) if (teste[k] !== undefined) resto[k] = teste[k]
    return resto
  })
  if (daqui.size) { pedidos.push(...daqui.values()); pedidos.sort((x, y) => String(x && x.id).localeCompare(String(y && y.id), 'en', { numeric: true })) }
  return JSON.stringify({ ...a, ...b, pedidos }) + '\n'
}
/** Diário e consumo (uma linha por acontecimento): as linhas dos dois lados, na ordem da hora, sem repetir. */
function juntarLinhas(aqui, la) {
  const quando = (l) => { try { const j = JSON.parse(l); return String(j.em || j.fim || j.inicio || '') } catch { return '' } }
  const todas = [...new Set([...String(la).split('\n'), ...String(aqui).split('\n')].filter((l) => l.trim()))]
  return todas.map((l, i) => ({ l, i, q: quando(l) })).sort((x, y) => (x.q && y.q && x.q !== y.q ? (x.q < y.q ? -1 : 1) : x.i - y.i)).map((x) => x.l).join('\n') + (todas.length ? '\n' : '')
}
/** .atlas/no-ar.json: vale a publicação mais nova. */
function juntarNoAr(aqui, la) {
  const quando = (t) => { try { return hora(JSON.parse(t).quando) } catch { return 0 } }
  return quando(aqui) > quando(la) ? aqui : la
}
const JUNTAR = { 'posobra/historico.json': juntarHistorico, '.atlas/diario.jsonl': juntarLinhas, '.atlas/consumo.jsonl': juntarLinhas, '.atlas/no-ar.json': juntarNoAr }
/** posobra/fila.json, quando os dois lados mexeram desde a última cópia em comum: sai o que um dos dois tirou, entra o que um dos dois pôs. */
function juntarFila(aqui, la, base) {
  const ler = (t) => { try { const j = JSON.parse(t); return Array.isArray(j) ? j : null } catch { return null } }
  const a = ler(aqui); const b = ler(la); const c = ler(base) || []
  if (!a) return la
  if (!b) return aqui
  const id = (x) => JSON.stringify([x && x.criadoEm, x && x.pedido && x.pedido.texto])
  const tem = (l) => new Set(l.map(id))
  const ta = tem(a); const tb = tem(b); const tc = tem(c)
  const fica = (k) => (tc.has(k) ? ta.has(k) && tb.has(k) : true)
  return JSON.stringify([...b.filter((x) => fica(id(x))), ...a.filter((x) => !tb.has(id(x)) && fica(id(x)))]) + '\n'
}
/** Estes nunca são apagados daqui por faltarem lá: cada lado pode ter o que o outro nunca viu. */
const nuncaApagar = (rel) => !!JUNTAR[rel] || rel.startsWith('.atlas/testes/') || rel.startsWith('posobra/pedidos/')

/** Os arquivos da lista que existem na pasta da obra (caminhos com /), sem links e sem os grandes demais. */
function arquivosDoEstado(dir) {
  const achados = []
  const olhar = (rel) => {
    let ents
    try { ents = fs.readdirSync(path.join(dir, ...rel.split('/').filter(Boolean)), { withFileTypes: true }) } catch { return }
    for (const e of ents) {
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isSymbolicLink()) continue
      if (e.isDirectory() && r.split('/').length < 4) olhar(r)
      else if (e.isFile() && permitido(r)) {
        try { if (fs.statSync(path.join(dir, ...r.split('/'))).size <= MAX_ARQUIVO) achados.push(r) } catch { /* sumiu */ }
      }
    }
  }
  olhar('.atlas'); olhar('posobra')
  return achados.map((r) => r.replace(/^\/+/, ''))
}

/** deps: { rodarGit(args, { cwd, entrada }) -> { codigo, saida, erro }, agora } */
// O que o próprio Atlas mexe na pasta da obra (a versão escolhida do protótipo): não trava o puxar.
const DO_ATLAS = [':(exclude)prototipo']

function criarEstadoDaObra({ rodarGit, agora = () => new Date() }) {
  const g = async (cwd, args, entrada) => {
    const r = await rodarGit(args, { cwd, entrada })
    if (r.codigo !== 0) { const e = new Error('estado-git'); e.detalhe = String(r.erro || '').slice(0, 300); throw e }
    return String(r.saida || '').trim()
  }
  const tenta = async (cwd, args) => { const r = await rodarGit(args, { cwd }); return r.codigo === 0 ? String(r.saida || '').trim() : null }
  const buscar = async (cwd) => tenta(cwd, ['fetch', '-q', 'origin', `+refs/heads/${RAMO}:${REF_LOCAL}`]) !== null ? tenta(cwd, ['rev-parse', '-q', '--verify', `${REF_LOCAL}^{commit}`]) : null
  const lerMarca = (dir) => { try { return JSON.parse(fs.readFileSync(path.join(dir, MARCA), 'utf8')).commit || null } catch { return null } }
  const gravarMarca = (dir, commit) => { try { fs.mkdirSync(path.join(dir, '.atlas'), { recursive: true }); fs.writeFileSync(path.join(dir, MARCA), JSON.stringify({ commit }) + '\n') } catch { /* só evita trazer de novo */ } }

  /** Monta as árvores do git de baixo para cima. `blobs`: { 'a/b/c.json': sha }. Devolve o sha da árvore de cima. */
  async function arvore(cwd, blobs) {
    const pastas = new Map([['', []]])
    for (const rel of Object.keys(blobs).sort()) {
      const p = rel.split('/')
      for (let i = 1; i < p.length; i++) { const k = p.slice(0, i).join('/'); if (!pastas.has(k)) { pastas.set(k, []); pastas.get(p.slice(0, i - 1).join('/')).push({ tipo: 'tree', nome: p[i - 1], k }) } }
      pastas.get(p.slice(0, -1).join('/')).push({ tipo: 'blob', nome: p.at(-1), sha: blobs[rel] })
    }
    const feitas = new Map()
    for (const k of [...pastas.keys()].sort((a, b) => b.split('/').length - a.split('/').length || (b > a ? 1 : -1))) {
      const linhas = pastas.get(k).map((x) => x.tipo === 'blob' ? `100644 blob ${x.sha}\t${x.nome}` : `040000 tree ${feitas.get(x.k)}\t${x.nome}`)
      feitas.set(k, await g(cwd, ['mktree'], linhas.join('\n') + (linhas.length ? '\n' : '')))
    }
    return feitas.get('')
  }

  const carimboDe = (d) => `${d.getFullYear()}${[d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join('')}`

  /** O computador desligou no meio de um comando do git: a trava fica e barra todos os outros. Só sai a que tem mais de 10 minutos
   *  (nenhum comando do Atlas dura isso; em uso no Windows, o próprio sistema não deixa apagar). */
  function tirarTravasVelhas(dir) {
    for (const nome of ['index.lock', 'HEAD.lock', 'config.lock', 'packed-refs.lock', 'shallow.lock', path.join('refs', 'heads', 'main.lock'), path.join('refs', 'remotes', 'origin', 'main.lock')]) {
      const arq = path.join(dir, '.git', nome)
      try { const st = fs.lstatSync(arq); if (st.isFile() && agora().getTime() - st.mtimeMs > TRAVA_VELHA_MS) fs.unlinkSync(arq) } catch { /* não há, ou está em uso */ }
    }
  }

  /**
   * Guarda TUDO o que é daqui (arquivos mexidos, commits que não subiram e arquivos soltos que a main do GitHub também tem) e deixa
   * a pasta na main do GitHub. Falhou ao guardar qualquer parte: não mexe em nada (null). Devolve os ramos guardados.
   */
  async function guardarEIrParaMain(dir) {
    const la = await tenta(dir, ['rev-parse', '-q', '--verify', 'refs/remotes/origin/main^{commit}'])
    if (!la) return null
    const quando = carimboDe(agora())
    const guardados = []
    const quem = ['-c', 'user.name=Atlas', '-c', 'user.email=obra@atlas-ia.app.br']
    const mexido = await tenta(dir, [...quem, 'stash', 'create', 'atlas: o que estava mexido neste computador'])
    if (mexido === null) return null
    if (mexido) {
      const nome = `atlas-guardado/mexido-${quando}`
      if ((await tenta(dir, ['branch', nome, mexido])) === null) return null
      guardados.push(nome)
    }
    for (const [ref, nome] of [['refs/heads/main', `atlas-guardado/main-${quando}`], ['HEAD', `atlas-guardado/parte-${quando}`]]) {
      const c = await tenta(dir, ['rev-parse', '-q', '--verify', `${ref}^{commit}`])
      if (!c || (await tenta(dir, ['merge-base', '--is-ancestor', c, la])) !== null) continue
      if (ref === 'HEAD' && (await tenta(dir, ['symbolic-ref', '-q', 'HEAD'])) !== null) continue // está num ramo: o ramo continua lá
      if ((await tenta(dir, ['branch', nome, c])) === null) return null
      guardados.push(nome)
    }
    // Arquivos soltos (fora do git) no lugar de um que a main do GitHub tem: a troca passaria por cima deles.
    const lista = async (args) => { const r = await rodarGit(args, { cwd: dir }); return r.codigo === 0 ? String(r.saida || '').split('\0').filter(Boolean) : null }
    const daqui = await lista(['ls-files', '-z'])
    const deLa = await lista(['ls-tree', '-r', '-z', '--name-only', la])
    if (!daqui || !deLa) return null
    const noGit = new Set(daqui)
    try {
      for (const rel of deLa) {
        if (noGit.has(rel) || rel.split('/').includes('..')) continue
        const de = path.join(dir, ...rel.split('/'))
        let st
        try { st = fs.lstatSync(de) } catch { continue }
        if (!st.isFile()) continue
        const para = path.join(dir, '.atlas', 'guardado', quando, ...rel.split('/'))
        fs.mkdirSync(path.dirname(para), { recursive: true })
        fs.copyFileSync(de, para)
      }
    } catch { return null }
    // prototipo/ mexido é a versão que o dono escolheu no Atlas: se a nuvem não mexeu nele, continua como está.
    const prototipoIgual = !!mexido && (await tenta(dir, ['diff', '--quiet', 'HEAD', la, '--', 'prototipo'])) !== null
    if ((await tenta(dir, ['checkout', '-q', '-f', '-B', 'main', la])) === null) return null
    if (prototipoIgual) await tenta(dir, ['restore', `--source=${mexido}`, '--worktree', '--', 'prototipo'])
    return guardados
  }

  return {
    async guardar(dir, lugar) {
      const rels = arquivosDoEstado(dir)
      let total = 0
      const blobs = {}
      for (const rel of rels) {
        const txt = fs.readFileSync(path.join(dir, ...rel.split('/')), 'utf8')
        total += Buffer.byteLength(txt)
        if (total > MAX_TOTAL) break
        blobs[rel] = await g(dir, ['hash-object', '-w', '--stdin'], txt)
      }
      const conteudo = await arvore(dir, blobs)
      for (let tentativa = 0; tentativa < 3; tentativa++) {
        const pai = await buscar(dir)
        if (pai) {
          let antes = null
          try { antes = JSON.parse(await g(dir, ['show', `${pai}:${MANIFESTO}`])).conteudo } catch { antes = null }
          if (antes === conteudo) { gravarMarca(dir, pai); return { ok: true, mudou: false, commit: pai } }
        }
        const manifesto = JSON.stringify({ versao: 1, de: lugar === 'nuvem' ? 'nuvem' : 'computador', em: agora().toISOString(), conteudo, arquivos: Object.keys(blobs) }) + '\n'
        const tudo = await arvore(dir, { ...blobs, [MANIFESTO]: await g(dir, ['hash-object', '-w', '--stdin'], manifesto) })
        const commit = await g(dir, ['commit-tree', tudo, ...(pai ? ['-p', pai] : []), '-m', `estado da obra (${lugar === 'nuvem' ? 'nuvem' : 'computador'})`])
        if ((await tenta(dir, ['push', '-q', 'origin', `${commit}:refs/heads/${RAMO}`])) !== null) { gravarMarca(dir, commit); return { ok: true, mudou: true, commit } }
      }
      return { ok: false, mudou: false }
    },

    /** Leva a main do computador até a do GitHub, quando dá sem risco: na main e sem arquivo do git mexido aqui; em outro ramo,
     *  só a main anda (sem trocar de ramo). `atrasada`: a main daqui continua atrás da do GitHub (quem chama não deve ligar a
     *  linha: ela refaria o que a nuvem já fez). Sem internet: lança (a vez não é liberada).
     *  TALKIN (15/12/2026): junta com origin/main, nunca com o FETCH_HEAD (a busca do estado da obra troca esse arquivo no meio). */
    async puxar(dir) {
      tirarTravasVelhas(dir)
      const r = await this.puxarComCuidado(dir)
      if (!r || r.atrasada !== true) return r
      // Luiz (26/12/2026 07h45): ficar atrasada para sempre obrigava o dono a mexer no git por fora. Último recurso: guarda o que é
      // daqui e deixa a pasta igual à do GitHub.
      const guardados = await guardarEIrParaMain(dir)
      return guardados ? { ok: true, andou: true, ...(guardados.length ? { guardou: guardados[0], guardados } : {}) } : r
    },

    async puxarComCuidado(dir) {
      await g(dir, ['fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main'])
      const la = await g(dir, ['rev-parse', '-q', '--verify', 'refs/remotes/origin/main^{commit}'])
      const aqui = async () => tenta(dir, ['rev-parse', '-q', '--verify', 'refs/heads/main^{commit}'])
      const atrasada = async () => { const m = await aqui(); return !!m && m !== la && (await tenta(dir, ['merge-base', '--is-ancestor', la, 'refs/heads/main'])) === null }
      const carimbo = () => { const d = agora(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}` }
      // ZOE CLINIC (18/12/2026): a main daqui tem commits que nunca subiram e a do GitHub seguiu por outro caminho (a nuvem fez os
      // andares). A main do GitHub é a verdade: a daqui fica guardada num ramo (nada se perde) e a main volta a ser a do GitHub.
      // Só com nada mexido (quem chama já conferiu) e só na main.
      const realinhar = async () => {
        const guardou = `atlas-guardado/main-${carimbo()}`
        if ((await tenta(dir, ['branch', guardou, 'refs/heads/main'])) === null) return null
        if ((await tenta(dir, ['reset', '-q', '--keep', la])) === null) { await tenta(dir, ['branch', '-D', guardou]); return null }
        return guardou
      }
      const ramo = await tenta(dir, ['rev-parse', '--abbrev-ref', 'HEAD'])
      if (ramo !== 'main') {
        // Fora da main: só avança a main daqui se for só andar para frente (nada daqui se perde).
        const m = await aqui()
        if (m && m !== la && (await tenta(dir, ['merge-base', '--is-ancestor', m, la])) !== null) await tenta(dir, ['update-ref', 'refs/heads/main', la, m])
        // Ramo em dia (tem tudo o que a main do GitHub tem): a linha continua o andar de onde parou.
        if ((await tenta(dir, ['merge-base', '--is-ancestor', la, 'HEAD'])) !== null) return { ok: false, andou: false, motivo: 'outro-ramo', atrasada: false }
        // Ramo VELHO (auditoria 15/12/2026, família do TALKIN): a nuvem andou na main enquanto este ramo ficou parado aqui. Seguir
        // nele refaria o que a nuvem já fez. Com nada mexido: guarda o ramo de lado (nada se perde) e volta para a main em dia.
        // CARTA VIVA (18/12/2026): com arquivo mexido aqui (o andar pela metade que a nuvem já terminou), o Atlas ficava preso em
        // "Religando a obra...". O mexido vai num commit para um ramo guardado (nada se perde) e a obra segue para a main em dia.
        // prototipo/ é do Atlas (a versão escolhida do protótipo): não conta como mexido e vai junto, como está.
        let guardou = null
        if ((await tenta(dir, ['status', '--porcelain', '--untracked-files=no', '--', '.', ...DO_ATLAS])) !== '') {
          if (!ramo || ramo === 'HEAD') return { ok: false, andou: false, motivo: 'mexido', atrasada: true }
          const nome = `atlas-guardado/${ramo}-${carimbo()}-mexido`
          if ((await tenta(dir, ['checkout', '-q', '-b', nome])) === null) return { ok: false, andou: false, motivo: 'mexido', atrasada: true }
          if ((await tenta(dir, ['add', '-u', '--', '.', ...DO_ATLAS])) === null
            || (await tenta(dir, ['-c', 'user.name=Atlas', '-c', 'user.email=obra@atlas-ia.app.br', 'commit', '-q', '--no-verify', '-m', 'atlas: o que estava mexido neste computador (guardado; a nuvem já tinha seguido)'])) === null) {
            await tenta(dir, ['reset', '-q']); await tenta(dir, ['checkout', '-q', ramo]); await tenta(dir, ['branch', '-D', nome])
            return { ok: false, andou: false, motivo: 'mexido', atrasada: true }
          }
          guardou = nome
        }
        const temProprio = !guardou && (await tenta(dir, ['merge-base', '--is-ancestor', 'HEAD', la])) === null
        if (guardou) { /* já guardado acima */ } else if (temProprio && ramo && ramo !== 'HEAD') {
          guardou = `atlas-guardado/${ramo}-${carimbo()}`
          if ((await tenta(dir, ['branch', '-m', ramo, guardou])) === null) return { ok: false, andou: false, motivo: 'outro-ramo', atrasada: true }
        } else if (temProprio) return { ok: false, andou: false, motivo: 'outro-ramo', atrasada: true } // HEAD solto com trabalho: não mexe
        if ((await tenta(dir, ['checkout', '-q', 'main'])) === null) {
          if (guardou && guardou.endsWith('-mexido')) { await tenta(dir, ['reset', '-q', '--soft', 'HEAD~1']); await tenta(dir, ['reset', '-q']); await tenta(dir, ['checkout', '-q', ramo]); await tenta(dir, ['branch', '-D', guardou]) } // volta como estava
          else if (guardou) await tenta(dir, ['branch', '-m', guardou, ramo])
          return { ok: false, andou: false, motivo: 'outro-ramo', atrasada: true }
        }
        if ((await aqui()) !== la && (await tenta(dir, ['merge', '-q', '--ff-only', la])) === null) {
          const main = await realinhar()
          if (!main) return { ok: false, andou: false, motivo: 'separou', atrasada: true }
          return { ok: true, andou: true, guardou: guardou ?? main, ...(guardou ? { guardouMain: main } : {}) }
        }
        return { ok: true, andou: true, ...(guardou ? { guardou } : {}) }
      }
      if ((await tenta(dir, ['status', '--porcelain', '--untracked-files=no', '--', '.', ...DO_ATLAS])) !== '') return { ok: false, andou: false, motivo: 'mexido', atrasada: await atrasada() }
      const antes = await aqui()
      if ((await tenta(dir, ['merge', '-q', '--ff-only', la])) === null) {
        // Só realinha quando a main do GitHub não está contida na daqui (separou de verdade, não "daqui à frente").
        if (!(await atrasada())) return { ok: false, andou: false, motivo: 'separou', atrasada: false }
        const guardou = await realinhar()
        if (!guardou) return { ok: false, andou: false, motivo: 'separou', atrasada: true }
        return { ok: true, andou: true, guardou }
      }
      return { ok: true, andou: (await aqui()) !== antes }
    },

    /** O PLAN.md da main do GitHub que o computador já buscou (sem buscar de novo). null se não houver. */
    async planoRemoto(dir) { return tenta(dir, ['show', 'refs/remotes/origin/main:PLAN.md']) },

    /** Luiz (26/12/2026 19h44, FIO): a cópia do GitHub era mais velha que a fila daqui e passou por cima dela (o pedido cancelado
     *  voltou e o novo sumiu). Compara com a última cópia que este lado viu: só vale o que mudou LÁ. Sem essa marca, no computador,
     *  arquivo escrito aqui depois da cópia que um computador guardou fica como está. */
    async trazer(dir, lugar) {
      const ref = await buscar(dir)
      if (!ref || ref === lerMarca(dir)) return { ok: true, trouxe: 0 }
      let man = {}
      try { man = JSON.parse(await g(dir, ['show', `${ref}:${MANIFESTO}`])) } catch { man = {} }
      const la = (await g(dir, ['ls-tree', '-r', '--name-only', ref])).split('\n').filter((r) => permitido(r))
      const marca = lerMarca(dir)
      const daMarca = marca && /^[0-9a-f]{7,64}$/.test(String(marca)) ? await tenta(dir, ['ls-tree', '-r', '--name-only', marca]) : null
      const naBase = daMarca === null ? null : new Set(daMarca.split('\n'))
      const ler = async (commit, rel) => { const r = await rodarGit(['cat-file', 'blob', `${commit}:${rel}`], { cwd: dir }); return r.codigo === 0 ? String(r.saida || '') : null }
      const noGit = new Set(((await tenta(dir, ['ls-files', '--', '.atlas', 'posobra'])) || '').split('\n').filter(Boolean)) // a troca de ramo muda a hora destes
      const guardadoEm = Date.parse(man.em || '') || 0
      const maisNovoAqui = (rel) => {
        if (lugar !== 'computador' || man.de !== 'computador' || !guardadoEm || noGit.has(rel)) return false
        try { return fs.statSync(path.join(dir, ...rel.split('/'))).mtimeMs > guardadoEm } catch { return false }
      }
      let trouxe = 0
      for (const rel of la) {
        const r = await rodarGit(['cat-file', 'blob', `${ref}:${rel}`], { cwd: dir })
        if (r.codigo !== 0) continue
        const base = naBase && naBase.has(rel) ? await ler(marca, rel) : null
        if (base !== null && base === String(r.saida || '')) continue // lá não mudou: vale o que está aqui (até se saiu daqui)
        if (!JUNTAR[rel] && maisNovoAqui(rel)) continue
        let txt = String(r.saida || '') // sem trim: o arquivo volta exatamente como foi guardado
        const alvo = path.join(dir, ...rel.split('/'))
        fs.mkdirSync(path.dirname(alvo), { recursive: true })
        let atual = null
        try { atual = fs.readFileSync(alvo, 'utf8') } catch { atual = null }
        if (rel === 'posobra/fila.json' && atual !== null && base !== null && atual !== base) txt = juntarFila(atual, txt, base)
        if (atual !== null && atual !== txt && JUNTAR[rel]) txt = JUNTAR[rel](atual, txt)
        if (atual !== txt) { const tmp = `${alvo}.${process.pid}.tmp`; fs.writeFileSync(tmp, txt); fs.renameSync(tmp, alvo) }
        trouxe++
      }
      // Os testes da ideia nunca são apagados daqui: cada lado pode ter testes que o outro nunca viu (Luiz, 11/12/2026).
      for (const rel of arquivosDoEstado(dir)) if (!la.includes(rel) && !nuncaApagar(rel) && !(naBase && !naBase.has(rel)) && !maisNovoAqui(rel)) { try { fs.rmSync(path.join(dir, ...rel.split('/'))) } catch { /* já foi */ } }
      gravarMarca(dir, ref)
      return { ok: true, trouxe, de: man.de === 'nuvem' ? 'nuvem' : 'computador', em: typeof man.em === 'string' ? man.em : null }
    },
  }
}

/** O git de verdade, com saída e erro separados (o conteúdo de um arquivo nunca se mistura com um aviso do git). */
function rodarGitCom(env, { comando = 'git', timeoutMs = 90_000 } = {}) {
  const { spawn } = require('node:child_process')
  return (args, { cwd, entrada } = {}) => new Promise((resolve) => {
    let saida = ''; let erro = ''; let p
    try { p = spawn(comando, args, { cwd, env, windowsHide: true, stdio: [entrada === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] }) } catch { resolve({ codigo: 1, saida: '', erro: 'spawn' }); return }
    if (entrada !== undefined) { try { p.stdin.end(String(entrada)) } catch { /* fechou */ } }
    p.stdout.on('data', (b) => { if (saida.length < 12_000_000) saida += String(b) })
    p.stderr.on('data', (b) => { if (erro.length < 20_000) erro += String(b) })
    const t = setTimeout(() => { try { p.kill() } catch { /* já saiu */ } }, timeoutMs)
    p.on('error', () => { clearTimeout(t); resolve({ codigo: 1, saida, erro }) })
    p.on('close', (c) => { clearTimeout(t); resolve({ codigo: c ?? 1, saida, erro }) })
  })
}

module.exports = { criarEstadoDaObra, juntarHistorico, juntarLinhas, juntarNoAr, arquivosDoEstado, permitido, rodarGitCom, RAMO }
