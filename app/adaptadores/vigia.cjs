// Vigia da obra (bug de 24/11/2026, obra do Guilherme: a linha parou sem avançar, o painel dizia "a obra está pronta" com 0% e
// ninguém soube por quase uma hora). O Atlas tem que QUERER construir:
//  - linha que parou sem conseguir trabalhar ("sem-avanco") ou com erro: o vigia garante o kit e religa sozinho, em 2, 5 e 15 min;
//  - depois de 3 tentativas sem avanço, para de insistir e o painel mostra o alerta com o motivo (situacao 'precisa-voce');
//  - trabalhou de verdade (rodando há mais de 5 min) ou o cliente pediu "Tentar agora": zera.
// Não mexe em pausa do cliente, cota (cota.cjs cuida), app fechado (Retomar cuida) nem obra pronta.
// Estado no .atlas/vigia.json da obra (o painel lê). Sem segredo nenhum.
'use strict'
/** Tempo e consumo estimados de uma opção (Luiz, 01/12/2026): só texto curto; o resto é descartado. */
const estimativas = (o) => {
  const curto = (v) => (typeof v === 'string' && v.trim() && v.length <= 40 ? v.trim() : null)
  const tempo = curto(o.tempo); const consumo = curto(o.consumo)
  return { ...(tempo ? { tempo } : {}), ...(consumo ? { consumo } : {}) }
}
const path = require('node:path')
const { pastaDaObra, gravarAtomico, lerJson, lerTexto } = require('./obra-fs.cjs')
const { marcaDeAvanco } = require('./retrato-obra.cjs')

const BACKOFF_MIN = [2, 5, 15]
const MAX_TENTATIVAS = BACKOFF_MIN.length
const TRABALHOU_MS = 5 * 60_000
const RELIGA_ATE_MS = 24 * 60 * 60_000 // parada há mais de um dia: é a tela de Retomar que pergunta (obra antiga não gasta cota sem querer)
/** FIO (28/12/2026, 12h34): o Atlas fechou no meio do trabalho. O linha.json fica "rodando" sem ninguém rodando (ou "fechou", quando
 *  deu tempo de anotar), e a obra esperava um clique para sempre. Devolve o fim de verdade ({ desde, fimEm }); null = não é este caso. */
function caiuNoMeio(dir, rodando) {
  if (rodando) return null
  const l = lerJson(path.join(dir, '.atlas', 'linha.json'))
  if (!l || typeof l !== 'object' || !(l.estado === 'rodando' || (l.estado === 'parou' && l.motivo === 'fechou'))) return null
  const desde = Date.parse(l.desde) || 0
  let sinal = 0
  try { sinal = require('node:fs').statSync(path.join(dir, '.canteiro', 'eventos.jsonl')).mtimeMs } catch { sinal = 0 }
  const fim = l.estado === 'parou' ? Date.parse(l.fimEm) || desde : Math.max(desde, sinal)
  return { desde, fim }
}
/** Ela volta sozinha ao abrir o Atlas? Só a que trabalhava há menos de um dia, por terminar, com modo escolhido e sem pausa sua. */
function religaAoAbrir(dir, rodando, t) {
  const c = caiuNoMeio(dir, rodando)
  if (!c || t - c.fim > RELIGA_ATE_MS || pctDoPlan(dir) >= 100) return false
  if ((lerJson(path.join(dir, '.atlas', 'estado.json')) || {}).pausada === true) return false
  return ['automatico', 'passo-a-passo'].includes((lerJson(path.join(dir, '.atlas', 'modo.json')) || {}).modo)
}
const VIGIADOS = new Set(['sem-avanco', 'erro', 'precisa-voce'])
const MOTIVO = {
  'sem-avanco': 'A linha de produção ligou, mas não conseguiu trabalhar e parou em seguida.',
  erro: 'A linha de produção parou com um erro.',
  fechou: 'O Atlas foi fechado (ou o computador desligou) no meio do trabalho.',
  'kit-indisponivel': 'Não consegui baixar as instruções da obra (sem internet ou o servidor do Atlas não respondeu).',
  'kit-faltando': 'Não consegui baixar as instruções da obra (sem internet ou o servidor do Atlas não respondeu).',
  'claude-nao-logado': 'O Claude deste computador saiu da conta: é preciso entrar de novo.',
  'claude-nao-instalado': 'O Claude não está instalado neste computador.',
}
const textoDe = (cod) => MOTIVO[cod] || MOTIVO.erro
/** Luiz, 11/12/2026: o que o Claude diz quando saiu da conta (sessão vencida, precisa entrar de novo). Não é defeito da obra. */
const RE_SAIU_DA_CONTA = /OAuth (session|token) (has )?expired|could not be refreshed|Please run \/login|not logged in|Invalid API key|authentication_error|Failed to authenticate/i
const MAX_RELIGAR_LOGIN = 2
// Luiz, 18/12/2026 17h40: a internet do computador caiu (o Claude não alcança a API). Não é problema da obra: espera a internet
// voltar sem gastar tentativa e religa na hora. Caindo de novo logo depois, 3 vezes: volta ao ritmo normal (sem laço).
const RE_SEM_INTERNET = /Can't reach the API server|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|getaddrinfo|network (is )?unreachable|check your internet/i
const MAX_RELIGAR_REDE = 3
const MOTIVO_REDE = 'A internet deste computador caiu. Não é problema da obra: quando a conexão voltar, ela continua sozinha, sem gastar tentativa.'
// TALKIN (15/12/2026): a vez veio, mas a main daqui ficou para trás da do GitHub e o Atlas ainda não conseguiu trazer (vez.cjs).
const MOTIVO_TRAZER = {
  'trazer-sem-github': 'O GitHub saiu deste computador. O que a nuvem fez está guardado lá: ligue o GitHub de novo e a obra continua sozinha.',
  'trazer-sem-internet': 'Este computador está sem internet para buscar no GitHub o que a nuvem fez. Quando a conexão voltar, a obra continua sozinha.',
}
const MOTIVO_TRAZENDO = 'O Atlas está trazendo do GitHub o que a nuvem já fez nesta obra. A obra só continua neste computador depois que isso chegar, para não refazer nada. Ele tenta de novo a cada minuto. Se passar de 10 minutos, toque em Chamar o Claude.'
const MOTIVO_NUVEM = 'A nuvem do seu GitHub está terminando um passo desta obra. Assim que ela entregar (no máximo 10 minutos), a obra continua neste computador sozinha. Você não precisa fazer nada.'
const MOTIVO_LOGIN = 'O Claude deste computador saiu da conta. Entre de novo no Claude (à esquerda, em Plano Claude): assim que entrar, a obra volta sozinha, sem gastar tentativa.'
/** A conta que a fala da linha pede para ligar (o painel mostra o botão "Ligar as contas"). */
const contaDaFala = (f) => { const m = /\b(GitHub|Vercel|Supabase)\b/i.exec(String(f || '')); return m ? { github: 'GitHub', vercel: 'Vercel', supabase: 'Supabase' }[m[1].toLowerCase()] : null }
/** A fala da linha, sem o rótulo técnico "USUÁRIO:" e curta. */
/** A fala vai para o painel de um leigo: sem marcação, sem blocos de código e cortada no fim de uma frase (nunca no meio da palavra). */
const limparFala = (f, max = 300) => {
  const t = String(f || '').replace(/^[\s\S]*?USU[AÁ]RIO\s*:\s*/i, '')
    .replace(/(```|''')[\s\S]*?(?:\1|$)/g, ' ')
    .replace(/[*_#`]+/g, '')
    .replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const corte = t.slice(0, max)
  const fim = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('! '), corte.lastIndexOf('? '))
  return fim > 40 ? corte.slice(0, fim + 1) : corte.slice(0, corte.lastIndexOf(' ')) + '…'
}

function pctDoPlan(dir) {
  const t = lerTexto(path.join(dir, 'PLAN.md'), 400_000)
  if (t === null) return 0
  let total = 0, feitas = 0
  for (const l of t.split(/\r?\n/)) { const m = l.match(/^\s*[-*]\s+\[( |x|X)\]/); if (m) { total++; if (m[1] !== ' ') feitas++ } }
  return total ? (feitas / total) * 100 : 0
}

/** Milestones do PLAN (só contagem), para saber se uma etapa inteira acabou e espera o OK no passo a passo. */
function etapasDoPlan(dir) {
  const t = lerTexto(path.join(dir, 'PLAN.md'), 400_000)
  const ms = []
  let atual = null
  for (const l of (t || '').split(/\r?\n/)) {
    const m = l.match(/^##\s+(?:Milestone\s+|M)(\d+)/i)
    if (m) { atual = { n: Number(m[1]), total: 0, feitas: 0 }; ms.push(atual); continue }
    if (/^##\s/.test(l)) { atual = null; continue }
    const x = atual && l.match(/^\s*[-*]\s+\[( |x|X)\]/)
    if (x) { atual.total++; if (x[1] !== ' ') atual.feitas++ }
  }
  return ms
}
// Eduardo (01/12/2026): 4 horas religando a obra em 98,7% quando só faltava uma coisa que só ele podia fazer. Cada religada gastava
// cota. Se TUDO o que falta está preso em ocorrência aberta (docs/ocorrencias.json, "bloqueia": ["M13:..."]), religar não adianta:
//  - ocorrência com "pessoa" (o passo a passo para o cliente): pede uma vez, com "Pronto, já fiz e funcionou" / "Fiz, mas deu erro";
//  - sem "pessoa" e com hora para liberar (cota, billing, limite do serviço): espera a hora, sem religar nem gastar tentativa.
const OPCOES_PESSOA = [
  { rotulo: 'Pronto, já fiz e funcionou', explica: 'O Atlas confere e continua a obra de onde parou.', recomendada: true },
  { rotulo: 'Fiz, mas deu erro', explica: 'O Atlas procura a causa e te diz o que fazer.', recomendada: false },
]
// A Vercel que não publica a main sozinha não segura a obra: a linha publica ela mesma (kit). Mesmo filtro do .claude/hooks/ocorrencias.cjs.
const VERCEL_SEM_ESPERA = (o) => /vercel/i.test(String(o.servico || '')) && !/limite/i.test(String(o.motivo || '')) && /team_?access|must have access|autor|author|bloquead|n[aã]o publica|sem reposit[oó]rio|reposit[oó]rio ligado/i.test(String(o.motivo || ''))
/** parcial (FIO do Luiz, 09/12/2026): o religar já mostrou que o resto não anda; basta UMA ocorrência aberta segurando alguma etapa
 *  que falta (o "bloqueia" nem sempre lista todas as que dependem dela). */
function presoEmOcorrencia(dir, t, { parcial = false } = {}) {
  const d = lerJson(path.join(dir, 'docs', 'ocorrencias.json'))
  const abertas = d && Array.isArray(d.ocorrencias) ? d.ocorrencias.filter((o) => o && o.status === 'aberta' && Array.isArray(o.bloqueia) && !VERCEL_SEM_ESPERA(o)) : []
  if (!abertas.length) return null
  const pendentes = etapasDoPlan(dir).filter((m) => m.total > m.feitas).map((m) => m.n)
  if (!pendentes.length) return null
  const ms = (o) => o.bloqueia.map((b) => /^\s*M(\d+)\b/i.exec(String(b))).filter(Boolean).map((x) => Number(x[1]))
  const travam = abertas.filter((o) => ms(o).some((n) => pendentes.includes(n)))
  const presos = new Set(travam.flatMap(ms))
  if (!travam.length || (!parcial && !pendentes.every((n) => presos.has(n)))) return null
  const pessoa = travam.filter((o) => typeof o.pessoa === 'string' && o.pessoa.trim())
  if (pessoa.length) return { tipo: 'pessoa', fala: limparFala(pessoa.map((o) => o.pessoa).join(' ')) }
  const horas = travam.map((o) => Date.parse(o.liberar_em)).filter((x) => Number.isFinite(x) && x > t)
  if (horas.length === travam.length) return { tipo: 'esperar', ate: Math.max(...horas), servico: String(travam[0].servico || 'o serviço').slice(0, 40) }
  return null
}
/** Luiz (FIO, 26/12/2026 14h46): uma etapa esperava uma ação dele e segurou o pedido novo, que não dependia dela. Devolve a 1ª etapa
 *  que falta e que nenhuma ocorrência aberta segura; só quando o que falta da pessoa está numa ocorrência. null = não há como seguir. */
function etapaLivre(dir) {
  const d = lerJson(path.join(dir, 'docs', 'ocorrencias.json'))
  const abertas = d && Array.isArray(d.ocorrencias) ? d.ocorrencias.filter((o) => o && o.status === 'aberta' && Array.isArray(o.bloqueia)) : []
  const presos = new Set(abertas.flatMap((o) => o.bloqueia.map((b) => /^\s*M(\d+)\b/i.exec(String(b))).filter(Boolean).map((x) => Number(x[1]))))
  const pendentes = etapasDoPlan(dir).filter((m) => m.total > m.feitas).map((m) => m.n)
  const esperaPessoa = abertas.some((o) => typeof o.pessoa === 'string' && o.pessoa.trim() && o.bloqueia.some((b) => pendentes.includes(Number((/^\s*M(\d+)\b/i.exec(String(b)) || [])[1]))))
  return esperaPessoa ? pendentes.find((n) => !presos.has(n)) ?? null : null
}
const SEGUIR_EM_MS = 10_000 // 02/12/2026: era 1 min; o main também chama o vigia logo depois do fim do turno (aoFim da construção)
// Economia de tokens (24/11/2026, obra do Guilherme: 65 religadas). Religar só com avanço ou motivo novo:
//  - turno religado sozinho que terminou sem tarefa, commit, etapa ou PR novo: espera 5 min e tenta UMA vez mais; no segundo
//    seguido, para e pede você (religar de novo só gastaria a cota).
//  - sem internet, sem Claude ou sem espaço (preCondicoes): não religa nem gasta tentativa; espera voltar.
const ESPERA_SEM_AVANCO_MS = 5 * 60_000
const MAX_SEM_AVANCO = 2
const MOTIVO_SEM_AVANCO = 'A obra terminou dois turnos seguidos sem avançar. Para não gastar sua cota à toa, o Atlas parou de religar sozinho.'

function criarVigia({ raiz, construcao, garantirKit, listar, agora = () => new Date(), aoPrecisar = () => {}, diario = null, diagnosticar = null, preCondicoes = null, fila = null, comecarDaFila = null, correcoes = null, conferencia = null, devolver = null }) {
  /** O que falta para valer a pena religar (internet, Claude, disco). null = pode. Nunca lança. */
  const falta = async (pasta) => {
    if (!preCondicoes) return null
    try { const r = await preCondicoes(pasta); return r && r.ok === false ? String(r.motivo || 'Esperando o computador ficar pronto.') : null } catch { return null }
  }
  // M41: o que o vigia faz sozinho vai para o diário da obra.
  const anotar = (pasta, tipo, texto) => { if (!diario) return; try { diario.registrar(pastaDaObra(raiz, pasta), { tipo, texto }) } catch { /* diário é extra */ } }
  const arq = (pasta) => path.join(pastaDaObra(raiz, pasta), '.atlas', 'vigia.json')
  const ler = (pasta) => { try { const v = lerJson(arq(pasta)); return v && typeof v === 'object' ? v : null } catch { return null } }
  const gravar = (pasta, v) => {
    try { gravarAtomico(arq(pasta), JSON.stringify(v) + '\n') } catch { /* sem registro: tenta na próxima */ }
    if (v.situacao === 'precisa-voce') { try { aoPrecisar(pasta, v.motivo, v.fala) } catch { /* aviso é extra */ } }
    if (v.situacao === 'precisa-voce' && Number(v.tentativa) > 0) {
      anotar(pasta, 'defeito', `O Atlas tentou ${v.tentativa} vezes e não conseguiu continuar sozinho. ${v.motivo || ''}`)
      // M41 (O4): as 10 conferências, uma vez, guardadas junto (sem avisar de novo).
      if (diagnosticar) {
        Promise.resolve().then(() => diagnosticar(pasta)).then((checagens) => {
          const atual = ler(pasta)
          if (Array.isArray(checagens) && atual && atual.situacao === 'precisa-voce' && atual.fimVisto === v.fimVisto) {
            try { gravarAtomico(arq(pasta), JSON.stringify({ ...atual, checagens: checagens.slice(0, 12) }) + '\n') } catch { /* sem lista: o alerta já está lá */ }
          }
        }, () => {})
      }
    }
  }
  const zerar = (pasta) => { try { const a = arq(pasta); if (require('node:fs').existsSync(a)) require('node:fs').unlinkSync(a) } catch { /* nada a apagar */ } }
  let ocupado = false
  // Quando o vigia olhou pela última vez: um buraco grande é o computador que dormiu (o silêncio desse tempo não conta).
  let olhou = 0
  let acordou = 0

  async function olhar(pasta) {
    const dir = pastaDaObra(raiz, pasta)
    let l = lerJson(path.join(dir, '.atlas', 'linha.json'))
    const v = ler(pasta)
    const t = agora().getTime()
    if (!l || typeof l !== 'object') return
    const caiu = caiuNoMeio(dir, construcao.linha.rodando(pasta))
    if (caiu) l = { ...l, estado: 'parou', motivo: 'fechou', fimEm: new Date(caiu.fim).toISOString() }
    // Publicou e a obra não voltou para onde estava (FIO, 26/12/2026 18h17): tenta a cada minuto, em vez de só ao abrir o Atlas.
    if (devolver && require('node:fs').existsSync(path.join(dir, '.atlas', 'pausa-publicar.json'))) {
      try {
        const r = await devolver(pasta)
        if (r && r.ok && !r.nada) anotar(pasta, 'retomada', 'Depois de publicar, a obra voltou para onde estava.')
        if (!r || !r.nada) return // publicando ou acabou de voltar: o resto fica para a próxima rodada
      } catch { /* tenta de novo no minuto seguinte; o vigia segue cuidando da obra */ }
    }
    // Escolha do cliente feita com um turno rodando (painel.decidir): assim que a linha para, religa com ela, na hora.
    const arqDecisao = path.join(dir, '.atlas', 'decisao-pendente.json')
    const pendente = lerJson(arqDecisao)
    if (pendente && typeof pendente.decisao === 'string' && pendente.decisao && l.estado !== 'rodando' && !construcao.linha.rodando(pasta)) {
      if ((lerJson(path.join(dir, '.atlas', 'estado.json')) || {}).pausada === true) return // pausada: o Continuar obra religa com ela
      try {
        await garantirKit(pasta)
        construcao.linha.religar(pasta, { decisao: String(pendente.decisao).slice(0, 120) })
        try { require('node:fs').unlinkSync(arqDecisao) } catch { /* já foi */ }
        zerar(pasta)
      } catch (e) {
        // Outra obra ou a nuvem com a vez: a escolha fica guardada e o vigia tenta no minuto seguinte. Outro erro: o cliente escolhe de novo.
        if (!(e && ['ja-rodando', 'obra-na-nuvem', 'main-atrasada'].includes(e.message))) { try { require('node:fs').unlinkSync(arqDecisao) } catch { /* já foi */ } }
        // Com a nuvem: segue para o trecho da vez, logo abaixo, que pede a obra de volta e religa COM a escolha.
        if (!(e && ['obra-na-nuvem', 'main-atrasada'].includes(e.message))) return
      }
      if (construcao.linha.rodando(pasta)) return
    }
    if (l.estado === 'rodando' || construcao.linha.rodando(pasta)) {
      if (v && Date.parse(l.desde) && t - Date.parse(l.desde) >= TRABALHOU_MS) zerar(pasta) // trabalhou de verdade
      const min = typeof construcao.linha.muda === 'function' ? construcao.linha.muda(pasta, acordou) : 0
      if (min > 0) {
        anotar(pasta, 'retomada', `O Claude ficou ${min} minutos sem responder. O Atlas encerrou essa tentativa e recomeça sozinho.`)
        construcao.linha.encerrarMuda(pasta, min)
      }
      return
    }
    // Luiz, 11/12/2026 08h45: pediram para continuar (pelo celular ou aqui) com a nuvem terminando um passo. Não é erro e não
    // gasta tentativa: a cada minuto pergunta a vez; quando a nuvem entrega, religa aqui sozinho. Pausada por você: não mexe.
    if (typeof construcao.linha.esperandoVez === 'function' && construcao.linha.esperandoVez(pasta)) {
      if ((lerJson(path.join(dir, '.atlas', 'estado.json')) || {}).pausada === true) return
      let r = null
      try { r = await construcao.linha.garantirVez(pasta) } catch { r = null }
      if (r && r.pega && !(await falta(pasta))) {
        try {
          await garantirKit(pasta)
          // FIO (29/12/2026 15h24 e 15h44): a obra voltava da nuvem SEM a escolha do cliente e perguntava tudo de novo.
          const escolha = lerJson(arqDecisao)
          construcao.linha.religar(pasta, escolha && typeof escolha.decisao === 'string' && escolha.decisao ? { decisao: escolha.decisao.slice(0, 120) } : undefined)
          try { require('node:fs').unlinkSync(arqDecisao) } catch { /* sem escolha guardada */ }
          zerar(pasta)
          anotar(pasta, 'retomada', 'A nuvem do seu GitHub entregou a obra: ela continuou neste computador.')
          return
        } catch (e) { if (e && e.message === 'ja-rodando') return /* o resto: tenta no minuto seguinte */ }
      }
      // Igor (25/12/2026): o git que falhou ao buscar do GitHub também é "trazendo do GitHub" (antes aparecia como a nuvem trabalhando),
      // e o erro exato vai uma vez para o diário, para a Ajuda ver a causa de verdade.
      const trazendo = !!(r && (r.motivo === 'main-atrasada' || r.motivo === 'trazer-falhou'))
      const codigo = trazendo ? (r.causa || 'main-atrasada') : 'obra-na-nuvem'
      const erro = r && r.motivo === 'trazer-falhou' && typeof r.erro === 'string' ? r.erro.slice(0, 300) : ''
      if (!v || v.codigo !== codigo || (erro && v.erro !== erro)) {
        gravar(pasta, { situacao: 'tentando', tentativa: 0, de: MAX_TENTATIVAS, motivo: trazendo ? (MOTIVO_TRAZER[codigo] || MOTIVO_TRAZENDO) : MOTIVO_NUVEM, codigo, fimVisto: 'nuvem', ...(erro ? { erro } : {}) })
        if (erro) anotar(pasta, 'parada', `Não consegui buscar no GitHub o que a nuvem fez. Erro do git: ${erro}`)
      }
      return
    }
    // Correção pedida na Ajuda (Luiz, 01/12/2026) esperando a linha parar: entra antes de tudo (até com a obra pronta, pausada
    // ou esperando você). A própria correção religa a linha.
    if (correcoes) {
      let tem = false
      try { tem = !!correcoes.pendente(pasta) } catch { tem = false }
      if (tem) {
        try {
          if (await correcoes.aplicar(pasta)) { zerar(pasta); anotar(pasta, 'retomada', 'Começou a correção que você pediu na Ajuda do Atlas.'); return }
        } catch (e) {
          if (e && e.message === 'correcao-nao-entrou') anotar(pasta, 'defeito', 'Não consegui começar a correção que você pediu na Ajuda do Atlas. Conte de novo na Ajuda o que aconteceu, que o Atlas tenta outra vez.')
          /* o resto é passageiro: tenta na próxima rodada */
        }
      }
    }
    // Conferência automática (Luiz, 04/12/2026): a obra deu uma mudança como pronta sem o fiscal abrir o sistema. O Atlas abre a
    // tela inicial sozinho e manda a linha conferir aquela mudança. Não vale para obra pausada pelo cliente.
    if (conferencia) {
      let falta = false
      try { falta = !(lerJson(path.join(dir, '.atlas', 'estado.json')) || {}).pausada && !!conferencia.pendente(pasta) } catch { falta = false }
      if (falta) {
        try { if (await conferencia.fazer(pasta)) { anotar(pasta, 'info', 'O Atlas está conferindo sozinho a mudança que ficou pronta, antes de você publicar.'); return } } catch { /* passageiro: a mudança segue marcada como não conferida */ }
      }
    }
    // O Atlas fechou no meio (FIO, 28/12/2026): volta sozinha, na hora. Se caiu logo depois de ligar, ou se não deu para religar agora,
    // segue o ritmo de sempre (2, 5 e 15 min), para não virar laço.
    if (caiu) {
      if (!religaAoAbrir(dir, false, t) || (fila && fila.naFila && fila.naFila(pasta))) return
      if (!v && caiu.fim - caiu.desde >= TRABALHOU_MS) {
        if (await falta(pasta)) return
        try {
          await garantirKit(pasta)
          construcao.linha.religar(pasta)
          anotar(pasta, 'retomada', 'O Atlas foi fechado no meio do trabalho. A obra continuou sozinha, de onde parou.')
          return
        } catch (e) { if (e && (e.message === 'ja-rodando' || e.message === 'obra-na-nuvem')) return /* o resto: ritmo normal abaixo */ }
      }
      l = { ...l, motivo: 'erro', fala: '' }
    }
    // A linha encerrou o turno ("concluiu") com a obra por terminar: no automático a obra segue sozinha (e no passo a passo também,
    // se a etapa ainda não acabou). Sem isto, a obra do Guilherme ficou "Ninguém trabalhando" depois de abrir a revisão da M1.
    if (l.estado === 'parou' && l.motivo === 'concluiu' && pctDoPlan(dir) < 100) {
      const local = lerJson(path.join(dir, '.atlas', 'estado.json')) || {}
      if (local.pausada === true) return
      const modo = (lerJson(path.join(dir, '.atlas', 'modo.json')) || {}).modo
      if (modo !== 'automatico' && modo !== 'passo-a-passo') return // sem modo escolhido: não adivinha
      const aprovadaAte = Number.isInteger(local.aprovadaAte) ? local.aprovadaAte : 0
      const completas = etapasDoPlan(dir).filter((m) => m.total && m.feitas === m.total).map((m) => m.n)
      const esperaOk = modo !== 'automatico' && completas.some((n) => n > aprovadaAte)
      if (esperaOk) return
      const fimC = String(l.fimEm || '')
      const arqSeguir = path.join(dir, '.atlas', 'seguir.json')
      const s = lerJson(arqSeguir) || {}
      if (s.fimVisto === fimC || t < (Date.parse(fimC) || 0) + SEGUIR_EM_MS) return
      if (v && v.situacao === 'precisa-voce') return
      const marca = marcaDeAvanco(dir)
      const semAvanco = s.marca && s.marca === marca ? (Number(s.semAvanco) || 0) + 1 : 0
      if (semAvanco >= MAX_SEM_AVANCO) {
        gravarAtomico(arqSeguir, JSON.stringify({ fimVisto: fimC, marca, semAvanco, em: new Date(t).toISOString() }) + '\n')
        gravar(pasta, { situacao: 'precisa-voce', tentativa: 0, de: MAX_TENTATIVAS, motivo: MOTIVO_SEM_AVANCO, fimVisto: fimC })
        anotar(pasta, 'parada', MOTIVO_SEM_AVANCO)
        return
      }
      if (semAvanco > 0 && t < (Date.parse(fimC) || 0) + ESPERA_SEM_AVANCO_MS) return
      const presoC = presoEmOcorrencia(dir, t)
      if (presoC && presoC.tipo === 'pessoa') {
        gravar(pasta, { situacao: 'precisa-voce', tentativa: 0, de: MAX_TENTATIVAS, motivo: 'Só falta uma coisa que só você pode fazer. Para não gastar sua cota à toa, o Atlas espera você.', fala: presoC.fala, opcoes: OPCOES_PESSOA, fimVisto: fimC })
        anotar(pasta, 'pedido', `Pediu a você: ${presoC.fala}`)
        return
      }
      if (presoC && presoC.tipo === 'esperar' && t < presoC.ate) return
      if (await falta(pasta)) return
      try {
        await garantirKit(pasta)
        construcao.linha.religar(pasta)
        anotar(pasta, 'retomada', semAvanco ? 'O último turno não avançou; o Atlas esperou um pouco e tentou mais uma vez' : 'Seguiu sozinho para a próxima parte da obra')
        gravarAtomico(arqSeguir, JSON.stringify({ fimVisto: fimC, marca, semAvanco, em: new Date(t).toISOString() }) + '\n')
      } catch (e) {
        if (e && e.message === 'ja-rodando') return
        const falhas = (s.falhas || 0) + 1
        gravarAtomico(arqSeguir, JSON.stringify({ falhas, em: new Date(t).toISOString() }) + '\n')
        if (falhas >= MAX_TENTATIVAS) gravar(pasta, { situacao: 'precisa-voce', tentativa: falhas, de: MAX_TENTATIVAS, motivo: textoDe((e && e.message) || 'erro'), fimVisto: fimC })
      }
      return
    }
    if (l.estado !== 'parou' || !VIGIADOS.has(l.motivo) || pctDoPlan(dir) >= 100) { if (v && l.motivo !== l.motivoVisto) zerar(pasta); return }
    const fim = String(l.fimEm || '')
    // Uma etapa espera a pessoa e outra não depende dela: segue com a outra, uma vez por avanço. O que ela precisa fazer continua no livro.
    if (l.motivo === 'precisa-voce' && !(Array.isArray(l.opcoes) && l.opcoes.length) && !/\?/.test(String(l.fala || ''))
      && (lerJson(path.join(dir, '.atlas', 'estado.json')) || {}).pausada !== true && (lerJson(path.join(dir, '.atlas', 'modo.json')) || {}).modo === 'automatico') {
      const livre = etapaLivre(dir)
      const arqLivre = path.join(dir, '.atlas', 'etapa-livre.json')
      const marca = livre === null ? '' : `${livre}|${JSON.stringify(etapasDoPlan(dir).map((m) => [m.n, m.feitas]))}`
      if (livre !== null && (lerJson(arqLivre) || {}).marca !== marca && !(await falta(pasta))) {
        try {
          await garantirKit(pasta)
          construcao.linha.religar(pasta, { seguir: livre })
          gravarAtomico(arqLivre, JSON.stringify({ marca, em: new Date(t).toISOString() }) + '\n')
          zerar(pasta)
          anotar(pasta, 'retomada', `Uma parte espera você. Enquanto isso, a obra seguiu com a etapa ${livre}, que não depende dela.`)
          return
        } catch (e) { if (e && e.message === 'ja-rodando') return /* outro erro: mostra o pedido, como antes */ }
      }
    }
    // FIO (29/12/2026 16h25): a obra já tinha feito outra pergunta e a tela seguia mostrando a de antes.
    const perguntaNova = l.motivo === 'precisa-voce' && v && Date.parse(fim) > Date.parse(v.fimVisto)
    if (v && v.situacao === 'precisa-voce' && !perguntaNova) return
    // Esperando a pessoa: pede na hora, com o que a linha disse (tentar de novo sozinho não resolve).
    if (l.motivo === 'precisa-voce') {
      // As linhas OPÇÃO já viram botões. O começo vai no cartão; o texto inteiro, no "Ler tudo" (Luiz, 26/12/2026: pergunta cortada).
      const semOpcoes = String(l.fala || '').split(/\r?\n/).filter((x) => !/^\s*OP[CÇ][AÃ]O\s*\d+\s*:/i.test(x)).join('\n')
      const fala = limparFala(semOpcoes)
      const inteira = limparFala(semOpcoes, 3000)
      const conta = contaDaFala(fala)
      const opcoes = Array.isArray(l.opcoes) ? l.opcoes.filter((o) => o && typeof o.rotulo === 'string' && o.rotulo).slice(0, 4).map((o) => ({ rotulo: String(o.rotulo).slice(0, 80), explica: String(o.explica || '').slice(0, 501), ...estimativas(o), recomendada: !!o.recomendada, ...(o.pausa === true ? { pausa: true } : {}) })) : []
      gravar(pasta, { situacao: 'precisa-voce', tentativa: 0, de: MAX_TENTATIVAS, motivo: opcoes.length ? 'A obra precisa que você escolha como seguir.' : fala ? 'A obra está esperando uma coisa que só você pode fazer.' : 'A obra está esperando você.', ...(fala ? { fala } : {}), ...(inteira !== fala ? { falaToda: inteira } : {}), ...(conta ? { conta } : {}), ...(opcoes.length ? { opcoes } : {}), fimVisto: fim })
      return
    }
    // Já religou uma vez e o turno de novo não avançou: com ocorrência aberta, o resto também depende dela (espera em vez de insistir).
    const naoAndou = l.motivo === 'sem-avanco' && v && v.fimVisto === 'religou' && Number(v.tentativa) >= 1
    const preso = presoEmOcorrencia(dir, t) || (naoAndou ? presoEmOcorrencia(dir, t, { parcial: true }) : null)
    if (preso && preso.tipo === 'pessoa') {
      gravar(pasta, { situacao: 'precisa-voce', tentativa: 0, de: MAX_TENTATIVAS, motivo: 'Só falta uma coisa que só você pode fazer. Para não gastar sua cota à toa, o Atlas espera você.', fala: preso.fala, opcoes: OPCOES_PESSOA, fimVisto: fim })
      anotar(pasta, 'pedido', `Pediu a você: ${preso.fala}`)
      return
    }
    if (preso && preso.tipo === 'esperar' && t < preso.ate) {
      if (!v || v.proximaEm !== new Date(preso.ate).toISOString()) gravar(pasta, { situacao: 'tentando', tentativa: v && v.fimVisto === fim ? Number(v.tentativa) || 0 : 0, de: MAX_TENTATIVAS, motivo: `Esperando ${preso.servico} liberar. O Atlas volta sozinho na hora marcada, sem gastar sua cota.`, codigo: l.motivo, fimVisto: fim, proximaEm: new Date(preso.ate).toISOString() })
      return
    }
    // Luiz, 11/12/2026: o Claude saiu da conta. Com ele conectado de novo, religa NA HORA (não espera o intervalo nem gasta
    // tentativa); ainda fora da conta, espera dizendo o que fazer. Saiu de novo logo depois, 2 vezes: volta ao ritmo normal.
    if (RE_SAIU_DA_CONTA.test(String(l.fala || ''))) {
      const vezes = v && v.codigo === 'claude-nao-logado' ? Number(v.religouLogin) || 0 : 0
      if (vezes < MAX_RELIGAR_LOGIN) {
        if (await falta(pasta)) {
          if (!v || v.codigo !== 'claude-nao-logado' || v.fimVisto !== fim) gravar(pasta, { situacao: 'tentando', tentativa: 0, de: MAX_TENTATIVAS, motivo: MOTIVO_LOGIN, codigo: 'claude-nao-logado', religouLogin: vezes, fimVisto: fim })
          return
        }
        try {
          await garantirKit(pasta)
          construcao.linha.religar(pasta)
          anotar(pasta, 'retomada', 'O Claude está conectado de novo: o Atlas religou a obra na hora.')
          gravar(pasta, { situacao: 'tentando', tentativa: 0, de: MAX_TENTATIVAS, motivo: MOTIVO_LOGIN, codigo: 'claude-nao-logado', religouLogin: vezes + 1, fimVisto: 'religou', religouEm: new Date(t).toISOString() })
          return
        } catch (e) { if (e && e.message === 'ja-rodando') return /* o resto segue o ritmo normal abaixo */ }
      }
    }
    if (RE_SEM_INTERNET.test(String(l.fala || ''))) {
      const vezes = v && v.codigo === 'sem-internet' ? Number(v.religouRede) || 0 : 0
      if (vezes < MAX_RELIGAR_REDE) {
        if (await falta(pasta)) {
          if (!v || v.codigo !== 'sem-internet' || v.fimVisto !== fim) gravar(pasta, { situacao: 'tentando', tentativa: v ? Number(v.tentativa) || 0 : 0, de: MAX_TENTATIVAS, motivo: MOTIVO_REDE, codigo: 'sem-internet', religouRede: vezes, fimVisto: fim })
          return
        }
        try {
          await garantirKit(pasta)
          construcao.linha.religar(pasta)
          anotar(pasta, 'retomada', 'A internet voltou: o Atlas religou a obra na hora.')
          gravar(pasta, { situacao: 'tentando', tentativa: v ? Number(v.tentativa) || 0 : 0, de: MAX_TENTATIVAS, motivo: MOTIVO_REDE, codigo: 'sem-internet', religouRede: vezes + 1, fimVisto: 'religou', religouEm: new Date(t).toISOString() })
          return
        } catch (e) { if (e && e.message === 'ja-rodando') return /* o resto segue o ritmo normal abaixo */ }
      }
    }
    // Luiz (03/12/2026): a causa vai sempre para a tela. O que a linha disse ao parar acompanha o "tentando" e a desistência.
    const falaLinha = limparFala(l.fala) || (v && typeof v.fala === 'string' ? v.fala : '')
    const comFala = falaLinha ? { fala: falaLinha } : {}
    let estado = v && v.fimVisto === fim ? v : null
    if (!estado) {
      const tentativa = v ? v.tentativa : 0
      if (tentativa >= MAX_TENTATIVAS) { gravar(pasta, { situacao: 'precisa-voce', tentativa, de: MAX_TENTATIVAS, motivo: textoDe(v && v.codigo ? v.codigo : l.motivo), ...comFala, fimVisto: fim }); return }
      const base = Number.isFinite(Date.parse(fim)) ? Date.parse(fim) : t // conta a espera a partir de quando parou
      const saiu = RE_SAIU_DA_CONTA.test(String(l.fala || ''))
      estado = { situacao: 'tentando', tentativa, de: MAX_TENTATIVAS, motivo: saiu ? MOTIVO_LOGIN : textoDe(caiu ? 'fechou' : l.motivo), codigo: saiu ? 'claude-nao-logado' : l.motivo, ...(saiu ? { religouLogin: MAX_RELIGAR_LOGIN } : {}), ...comFala, fimVisto: fim, proximaEm: new Date(base + BACKOFF_MIN[tentativa] * 60_000).toISOString() }
      gravar(pasta, estado)
    }
    if (t < Date.parse(estado.proximaEm)) return
    const motivoFalta = await falta(pasta)
    if (motivoFalta) { // sem condição de trabalhar: espera sem gastar tentativa (religar agora só queimaria cota)
      gravar(pasta, { ...estado, motivo: motivoFalta, proximaEm: new Date(t + 60_000).toISOString() })
      return
    }
    const tentativa = estado.tentativa + 1
    try {
      await garantirKit(pasta)
      construcao.linha.religar(pasta)
      anotar(pasta, 'retomada', `O Atlas religou a obra sozinho (tentativa ${tentativa} de ${MAX_TENTATIVAS})`)
      gravar(pasta, { situacao: 'tentando', tentativa, de: MAX_TENTATIVAS, motivo: estado.motivo, codigo: estado.codigo, ...comFala, fimVisto: 'religou', religouEm: new Date(t).toISOString() })
    } catch (e) {
      const cod = e && e.message === 'ja-rodando' ? null : (e && e.message) || 'erro'
      if (!cod) return // outra obra está construindo: espera a vez sem gastar tentativa
      if (cod === 'obra-na-nuvem') { gravar(pasta, { situacao: 'tentando', tentativa: estado.tentativa, de: MAX_TENTATIVAS, motivo: MOTIVO_NUVEM, codigo: 'obra-na-nuvem', fimVisto: 'nuvem' }); return } // a marca esperando-vez cuida
      const prox = tentativa < MAX_TENTATIVAS ? new Date(t + BACKOFF_MIN[tentativa] * 60_000).toISOString() : null
      gravar(pasta, prox
        ? { situacao: 'tentando', tentativa, de: MAX_TENTATIVAS, motivo: textoDe(cod), codigo: cod, ...comFala, fimVisto: fim, proximaEm: prox }
        : { situacao: 'precisa-voce', tentativa, de: MAX_TENTATIVAS, motivo: textoDe(cod), codigo: cod, ...comFala, fimVisto: fim })
    }
  }

  /** M51: a obra da frente ficou pronta (ou foi excluída)? Então começa sozinha a que esperava por ela. */
  async function andarFila() {
    if (!fila || typeof comecarDaFila !== 'function') return
    for (const x of fila.ler().fila) {
      try { if (!require('node:fs').existsSync(pastaDaObra(raiz, x.pasta))) { fila.sair(x.pasta); continue } } catch { fila.sair(x.pasta); continue } // obra excluída
      let pronta
      try { pronta = pctDoPlan(pastaDaObra(raiz, x.depoisDe)) >= 100 } catch { pronta = true } // a obra da frente não existe mais
      if (!pronta || construcao.linha.rodando(x.pasta)) continue
      if (await falta(x.pasta)) continue
      try {
        await comecarDaFila(x.pasta)
        fila.sair(x.pasta); fila.terminou(x.depoisDe)
        anotar(x.pasta, 'retomada', 'Chegou a vez desta obra na fila: o Atlas começou sozinho')
      } catch { /* outra obra ainda trabalhando ou sem condição: tenta na próxima passada */ }
    }
  }

  return {
    /** Uma passada em todas as obras (o main chama a cada minuto). Nunca lança. */
    /** A obra acabou de parar esperando a pessoa: a pergunta aparece em segundos, não na volta de 1 minuto. Luiz (29/12/2026 15h23, FIO):
     *  a tela dizia "nada espera você agora", ele mandou continuar e a obra gastou um turno só para perguntar de novo. */
    async parouAgora({ esperar = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
      for (let i = 0; ocupado && i < 60; i++) await esperar(1000)
      return this.rodada()
    },
    async rodada() {
      if (ocupado) return
      ocupado = true
      const tOlhar = agora().getTime()
      if (olhou && tOlhar - olhou > 5 * 60_000) acordou = tOlhar
      olhou = tOlhar
      try {
        for (const p of await listar()) { try { await olhar(p) } catch { /* uma obra com problema não para as outras */ } }
        await andarFila()
      } finally { ocupado = false }
    },
    /** O que o painel mostra: null (nada a dizer), 'tentando' (com tentativa e próxima hora) ou 'precisa-voce' (com o motivo). */
    estado(pasta) {
      const v = ler(pasta)
      if (!v) return null
      return { situacao: v.situacao === 'precisa-voce' ? 'precisa-voce' : 'tentando', tentativa: Number(v.tentativa) || 0, de: MAX_TENTATIVAS, motivo: String(v.motivo || ''), ...(v.codigo === 'claude-nao-logado' || v.codigo === 'obra-na-nuvem' || v.codigo === 'main-atrasada' || v.codigo === 'sem-internet' || /^trazer-(sem-github|sem-internet|falhou)$/.test(String(v.codigo)) ? { codigo: v.codigo } : {}), ...(v.proximaEm ? { proximaEm: v.proximaEm } : {}), ...(typeof v.fala === 'string' && v.fala ? { fala: v.fala } : {}), ...(typeof v.falaToda === 'string' && v.falaToda ? { falaToda: v.falaToda } : {}), ...(v.conta ? { conta: v.conta } : {}), ...(Array.isArray(v.opcoes) && v.opcoes.length ? { opcoes: v.opcoes.map((o) => ({ rotulo: String(o.rotulo), explica: String(o.explica || ''), ...estimativas(o), recomendada: !!o.recomendada })) } : {}), ...(Array.isArray(v.checagens) ? { checagens: v.checagens.filter((c) => c && typeof c.nome === 'string').map((c) => ({ nome: String(c.nome), ok: !!c.ok, ...(c.dica ? { dica: String(c.dica) } : {}) })) } : {}) }
    },
    /** "Tentar agora" do cliente: começa do zero (inclusive a conta de turnos sem avanço). */
    zerar(pasta) { zerar(pasta); try { require('node:fs').unlinkSync(path.join(pastaDaObra(raiz, pasta), '.atlas', 'seguir.json')) } catch { /* não havia */ } },
  }
}

module.exports = { criarVigia, religaAoAbrir, limparFala, BACKOFF_MIN, MAX_TENTATIVAS }
