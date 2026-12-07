// Diário dos agentes de um turno da linha, para o autoteste da construção: quem foi chamado, em que segundo do turno
// começou e quanto tempo levou. Lê as linhas do fluxo do Claude (stream-json), uma a uma.
//
// Por que não basta "chamada → resposta" (06/12/2026): quando o agente roda em segundo plano, a resposta da chamada chega
// na hora (é só o aviso de que ele foi ligado) e o fim de verdade aparece depois, em linhas que citam a chamada
// (parent_tool_use_id) ou o número do agente (o aviso de que terminou). O fim é o último desses sinais.
// Quando não há sinal nenhum, não inventa tempo: mostra o começo da resposta, para dar o que investigar.
const RESPOSTA_NA_HORA_MS = 3000

function criarDiarioDeAgentes({ agora = () => Date.now() } = {}) {
  let inicioDoTurno = null
  let agentes = []
  let comandos = [] // só os do coordenador (linha sem parent_tool_use_id): é onde o tempo some sem agente nenhum rodando
  const seg = (ms) => Math.round(ms / 1000)
  const textoDe = (conteudo) => (Array.isArray(conteudo) ? conteudo.map((x) => (x && x.text) || '').join(' ') : String(conteudo || '')).replace(/\s+/g, ' ').trim()

  function ver(linha) {
    let j = null
    try { j = JSON.parse(linha) } catch { return }
    if (!j || typeof j !== 'object') return
    const t = agora()
    if (inicioDoTurno === null) inicioDoTurno = t
    const partes = j.message && Array.isArray(j.message.content) ? j.message.content : []
    const destaLinha = new Set()
    for (const c of partes) {
      if (c && c.type === 'tool_use' && c.input && typeof c.input.subagent_type === 'string') {
        const nome = `${c.input.subagent_type}: ${String(c.input.description || c.input.prompt || '').replace(/\s+/g, ' ').slice(0, 80)}`
        agentes.push({ nome, inicio: t, resposta: null, texto: '', sinal: null, chaves: [String(c.id)] })
        destaLinha.add(String(c.id))
      } else if (c && c.type === 'tool_use' && c.input && typeof c.input.command === 'string' && !j.parent_tool_use_id) {
        comandos.push({ id: String(c.id), texto: c.input.command.replace(/\s+/g, ' ').trim().slice(0, 160), inicio: t, fim: null })
      } else if (c && c.type === 'tool_result') {
        const k = comandos.find((x) => x.id === String(c.tool_use_id))
        if (k) { k.fim = t; continue }
        const a = agentes.find((x) => x.chaves[0] === String(c.tool_use_id))
        if (!a) continue
        a.resposta = t
        a.texto = textoDe(c.content)
        // O aviso de "agente ligado" traz o número dele; o aviso de que terminou cita esse número, não a chamada.
        const re = /\b(?:agent|task)[ _-]?id\W{1,4}([\w-]{6,})/gi
        for (let m = re.exec(a.texto); m; m = re.exec(a.texto)) if (!a.chaves.includes(m[1])) a.chaves.push(m[1])
        destaLinha.add(a.chaves[0])
      }
    }
    for (const a of agentes) if (!destaLinha.has(a.chaves[0]) && a.chaves.some((k) => linha.includes(k))) a.sinal = t
  }

  function linhas() {
    return agentes.map((a) => {
      const comeco = `começou aos ${seg(a.inicio - inicioDoTurno)} s`
      const fim = Math.max(a.resposta || 0, a.sinal || 0)
      if (!fim) return `${a.nome} (${comeco}; sem resposta registrada)`
      const naHora = a.resposta !== null && a.resposta - a.inicio < RESPOSTA_NA_HORA_MS && !(a.sinal > a.resposta)
      if (naHora) return `${a.nome} (${comeco}; respondeu em ${seg(a.resposta - a.inicio)} s e o fim não ficou registrado; resposta: "${a.texto.slice(0, 120)}")`
      return `${a.nome} (${comeco}; levou ${seg(fim - a.inicio)} s)`
    })
  }

  /** Comandos do coordenador que levaram `minimo` segundos ou mais (ou que não tiveram resposta), na ordem em que rodaram. */
  function comandosLentos(minimo = 20) {
    return comandos
      .filter((k) => k.fim === null || k.fim - k.inicio >= minimo * 1000)
      .map((k) => `aos ${seg(k.inicio - inicioDoTurno)} s, ${k.fim === null ? 'sem resposta registrada' : `levou ${seg(k.fim - k.inicio)} s`}: ${k.texto}`)
  }

  /** O fim da resposta (é onde fica o RESULTADO) dos agentes cujo nome casa com `filtro`. Para entender por que alguém foi chamado de novo. */
  function respostas(filtro, tamanho = 400) {
    return agentes
      .filter((a) => a.resposta !== null && filtro.test(a.nome))
      .map((a) => `${a.nome} → ${a.texto.length > tamanho ? '…' : ''}${a.texto.slice(-tamanho)}`)
  }

  function limpar() { agentes = []; comandos = []; inicioDoTurno = null }

  return { ver, linhas, comandosLentos, respostas, limpar }
}

module.exports = { criarDiarioDeAgentes }
