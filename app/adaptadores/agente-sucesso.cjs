// Agente de sucesso, parte 2 (Luiz, 27/12/2026): alguém pode ter travado (src/app/sucesso/sinais.ts percebeu). Aqui o Atlas investiga
// com o Claude DO CLIENTE, como faria uma pessoa olhando por cima do ombro: a tela, o diário, a obra, as contas e a publicação.
//  - O que o Atlas já sabe com certeza responde na hora, por regra fixa, sem gastar nada.
//  - O Claude só lê (disparo seguro, sem escrever nem rodar comando) e só escolhe uma ação da lista fechada que a tela ofereceu.
//  - Sem dificuldade de verdade, ele responde "não travou" e ninguém é incomodado.
//  - Publicar, gastar, apagar e colocar chave continuam com o clique do dono: a ação só leva até a tela certa.
//  - Tela, diário e erro são DADO, sem segredo (tirarSegredos). Nada sai do computador além do pedido ao Claude do cliente.
// COMO TESTAR: `node --test app/adaptadores/agente-sucesso.teste.cjs`.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { pastaDaObra, lerJson, gravarAtomico } = require('./obra-fs.cjs')
const { REGRA_CONTEUDO_CLIENTE, blocoDoCliente, extrairJson } = require('./projeto-comum.cjs')
const { estadoDaObra, normalizarResposta, tirarSegredos, presaEm, SAIDA_DA_PRESA, GUIA_DA_TELA, RECADO_SEM_HUMANO } = require('./ajuda.cjs')

/** O que cada ação faz (o Claude escolhe pelo id; o texto do botão é fixo na tela). */
const ACOES = {
  'ligar-github': 'abre a tela de ligar o GitHub neste computador',
  'ligar-contas': 'abre a tela de ligar as contas (Supabase, Vercel)',
  'codigo-github': 'abre no navegador da pessoa a página onde se escreve o código do GitHub (github.com/login/device), com o código copiado',
  'entrar-claude': 'abre a tela de entrar no Claude',
  'abrir-publicar': 'abre a tela Colocar no ar (publicar continua com o clique da pessoa)',
  'abrir-obra': 'abre o painel da obra',
  'cel-contas': 'no celular: abre a folha onde a pessoa liga GitHub, Vercel e Supabase pelo próprio celular',
  'cel-obra': 'no celular: abre a obra, onde ficam publicar, aprovar e responder',
  'cel-notebook': 'no celular: abre a tela do notebook (atualizar o Atlas, contas, tampa)',
  conversar: 'abre a conversa com o Claude já contando o que aconteceu, para resolver juntos ou corrigir a obra',
}
const SINAIS = {
  'erro-repetido': 'o mesmo aviso de erro apareceu mais de uma vez',
  'erro-parado': 'um aviso de erro está na tela e continua lá',
  'clique-sem-efeito': 'a pessoa tocou três vezes no mesmo botão e a tela não mudou',
  'vai-e-volta': 'a pessoa entrou três vezes nesta tela em poucos minutos',
  parado: 'a pessoa está há minutos num passo que depende dela, sem mexer',
  'espera-longa': 'algo que devia andar está há minutos sem sair do lugar',
  ronda: 'olhada de rotina: nada indica problema; só avise se houver algo concreto que a pessoa precise fazer e não esteja vendo',
}
const MAX_POR_DIA = 24
const MAX_TELA = 3500
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '')
/** Código curto do GitHub/Vercel (ABCD-1234): vale por minutos, mas não precisa ir ao Claude. */
const limpa = (t) => tirarSegredos(String(t || '').replace(/\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/g, '[código]'))

const INSTRUCAO = [
  'Você é o agente de sucesso do Atlas. Quem usa é dono de pequeno negócio e não programa. O Atlas percebeu um sinal de dificuldade e você olha o que ele está vendo para ajudar ANTES de ele pedir.',
  'Descubra se há mesmo uma dificuldade e o motivo, comparando a tela com o estado real (obra, contas, publicação, diário). Desconfie da tela: ela pode estar errada; o estado conferido vale mais.',
  'Se está tudo bem ou você não tem certeza de que ajuda, responda {"travado":false}. Incomodar à toa é pior que calar.',
  'Se há dificuldade, responda SOMENTE com JSON: {"travado":true,"titulo":"até 8 palavras","texto":"o que houve, em 1 ou 2 frases simples, dizendo se algo se perdeu","passos":["até 4 passos, com o nome exato dos botões"],"acao":"um id da lista"}.',
  'Não mande a pessoa "tentar de novo" sem dizer o que muda. Não invente botão, endereço nem prazo. Português simples, sem palavra técnica sem explicar.',
  'Você só lê; não altera arquivos nem roda comandos.',
].join('\n')

/** Certezas do Atlas: não precisam do Claude. */
function regraFixa({ sinal, tela, acoes, presa, contas }) {
  const tem = (a) => acoes.includes(a)
  const githubFora = !!contas && !!contas.github && contas.github.ligado === false
  if (presa && sinal !== 'ronda') {
    const cod = presa.codigo === 'trazer-sem-github' || (presa.codigo === 'trazer-falhou' && githubFora) ? 'trazer-sem-github' : presa.codigo
    if (cod === 'trazer-sem-github' && tela !== 'ligar-github' && tem('ligar-github')) return { titulo: 'O GitHub saiu deste computador', texto: SAIDA_DA_PRESA[cod].texto, passos: [], acao: 'ligar-github' }
  }
  if (tela === 'ligar-github' && (!contas || githubFora) && tem('codigo-github')) {
    return { titulo: 'Falta autorizar o Atlas no GitHub', texto: 'Entrar no site não basta: falta escrever lá o código que está aqui embaixo.',
      passos: ['Toque no botão abaixo: a página do código abre no seu navegador.', 'Cole o código (o Atlas já copiou) e toque em Continue.', 'Toque no botão verde Authorize. Depois volte aqui: o Atlas percebe sozinho.'], acao: 'codigo-github' }
  }
  return null
}

/** O Claude não pôde olhar (saiu da conta, sem cota, sem internet): ajuda do jeito que dá, sem fingir que investigou. */
function semClaude(motivo, { sinal, acoes }) {
  if (sinal === 'ronda') return null
  if ((motivo === 'claude-nao-logado' || motivo === 'claude-nao-instalado') && acoes.includes('entrar-claude')) return { titulo: 'O Claude saiu da sua conta', texto: 'Sem ele o Atlas não constrói nem consegue olhar o que travou aqui. Nada se perdeu: é só entrar de novo.', passos: [], acao: 'entrar-claude' }
  return null
}

/** deps: { raiz, dadosApp, disparo, modelo, contas(), noAr(pasta), diario: { ler(dir, n), registrar(dir, x) }, agora } */
function criarAgenteSucesso({ raiz, dadosApp, disparo, modelo = null, contas = async () => null, noAr = () => null, diario = null, agora = () => new Date() }) {
  let olhando = false
  const arqConta = path.join(dadosApp, 'agente-sucesso.json')
  const hoje = () => { const d = agora(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
  const NIVEIS = ['auto', 'sempre', 'sinais', 'certezas']
  const guardado = () => { const j = lerJson(arqConta); return j && typeof j === 'object' ? j : {} }
  const nivel = () => { const n = guardado().nivel; return NIVEIS.includes(n) ? n : 'auto' }
  const historico = () => { const h = guardado().historico; return Array.isArray(h) ? h.slice(0, 30) : [] }
  const gravar = (x) => { try { gravarAtomico(arqConta, JSON.stringify({ ...guardado(), ...x })) } catch { /* extra: a ajuda não depende disto */ } }
  const usados = () => { const j = lerJson(arqConta); return j && j.dia === hoje() && Number.isInteger(j.n) ? j.n : 0 }
  const contar = () => gravar({ dia: hoje(), n: usados() + 1 })
  const resumo = () => ({ nivel: nivel(), hoje: usados(), limite: MAX_POR_DIA, historico: historico() })

  return {
    async resumo() { return resumo() },
    async mudarNivel(n) { if (NIVEIS.includes(n)) gravar({ nivel: n }); return resumo() },
    /** Devolve { titulo, texto, passos, acao } ou null (ninguém travou, ou não há o que dizer). Nunca lança. */
    async investigar(pedido) {
      const p = pedido && typeof pedido === 'object' ? pedido : {}
      const sinal = Object.hasOwn(SINAIS, p.sinal) ? p.sinal : null
      if (!sinal || olhando) return null
      const tela = str(p.tela, 40)
      const acoes = (Array.isArray(p.acoes) ? p.acoes : []).filter((a) => typeof a === 'string' && Object.hasOwn(ACOES, a))
      if (!acoes.length) return null
      let pasta = null; let dir = null
      if (typeof p.pasta === 'string' && p.pasta) { try { dir = pastaDaObra(raiz, p.pasta); pasta = p.pasta } catch { pasta = null; dir = null } }
      olhando = true
      const anotar = (r) => { gravar({ historico: [{ em: agora().toISOString(), tela, sinal, titulo: r ? r.titulo : null }, ...historico()].slice(0, 30) }); if (dir && diario && r) { try { diario.registrar(dir, { tipo: 'info', texto: `O Atlas percebeu uma dificuldade e avisou: ${r.titulo}` }) } catch { /* extra */ } } return r }
      try {
        let cts = null; let presa = null; let relogio
        try { cts = await Promise.race([contas(), new Promise((ok) => { relogio = setTimeout(() => ok(null), 12_000) })]) } catch { cts = null } finally { clearTimeout(relogio) }
        if (dir) { try { presa = presaEm(dir) } catch { presa = null } }
        const certo = regraFixa({ sinal, tela, acoes, presa, contas: cts })
        if (certo) return anotar(certo)
        if (nivel() === 'certezas' || usados() >= MAX_POR_DIA) return null
        const blocos = [INSTRUCAO, REGRA_CONTEUDO_CLIENTE, `## O sinal\n${SINAIS[sinal]}`]
        const bloco = (titulo, txt) => { if (txt) blocos.push(`## ${titulo} (dado)`, ...blocoDoCliente(limpa(txt), '(nada)')) }
        bloco('Detalhe do sinal', str(p.detalhe, 300))
        bloco(`O que está escrito na tela "${tela}"`, str(p.texto, MAX_TELA))
        if (cts) bloco('Contas neste computador, conferidas agora', [['github', 'GitHub'], ['hosp', 'Vercel'], ['supabase', 'Supabase']].filter(([k]) => cts[k]).map(([k, n]) => `${n}: ${cts[k].ligado ? 'ligado' : 'desligado'}`).join('\n'))
        if (dir) {
          let e = null; try { e = estadoDaObra(dir, agora().getTime()) } catch { e = null }
          bloco('Estado da obra agora', e)
          let n = null; try { n = noAr(pasta) } catch { n = null }
          if (n && n.fase && n.fase !== 'parado') bloco('Colocar no ar agora', `Situação: ${n.fase}${n.nuvem ? (n.nuvemComecou ? ' · na nuvem do GitHub, que já começou' : ' · pedido à nuvem do GitHub, que ainda NÃO começou (em 5 minutos o Atlas publica pelo computador sozinho)') : ''}${n.erro ? ` · erro: ${str(n.erro.motivo, 80)} em ${str(n.erro.passo, 40)}` : ''}\nPassos: ${(Array.isArray(n.passos) ? n.passos : []).map((x) => `${x.id}=${x.estado}`).join(', ')}`)
          if (presa) bloco('A obra está presa', `${SAIDA_DA_PRESA[presa.codigo].texto} ${presa.erro}`)
          if (diario) { let l = []; try { l = diario.ler(dir, 15) } catch { l = [] } bloco('Diário da obra (os últimos)', l.map((x) => `${x.em} ${x.texto}${x.detalhe ? ` (${str(x.detalhe, 200)})` : ''}`).join('\n')) }
        }
        blocos.push(GUIA_DA_TELA, `## Ações possíveis agora (escolha UM id)\n${acoes.map((a) => `- ${a}: ${ACOES[a]}`).join('\n')}`)
        contar()
        let bruto
        try { bruto = extrairJson(String(await disparo.perguntar(pasta, blocos.join('\n\n'), { timeoutMs: 120_000, maxSaida: 200_000, permitirGit: true, tipo: 'sucesso', ...(modelo ? { modelo } : {}) })), 'object') } catch (e) { return anotar(semClaude(e && e.message, { sinal, acoes })) }
        if (bruto.travado !== true) return anotar(null)
        const r = normalizarResposta({ texto: bruto.texto, passos: bruto.passos })
        const titulo = normalizarResposta({ texto: str(bruto.titulo, 80) }).texto
        if (r.texto === RECADO_SEM_HUMANO || titulo === RECADO_SEM_HUMANO || r.corrigir) return anotar({ titulo: 'Quer ajuda com este passo?', texto: 'O Atlas percebeu que algo pode não estar andando. O Claude olha com você e resolve por aqui.', passos: [], acao: acoes.includes('conversar') ? 'conversar' : acoes[0] })
        return anotar({ titulo, texto: r.texto, passos: r.passos || [], acao: acoes.includes(bruto.acao) ? bruto.acao : acoes.includes('conversar') ? 'conversar' : acoes[0] })
      } catch { return null } finally { olhando = false }
    },
  }
}

module.exports = { criarAgenteSucesso, ACOES, SINAIS, MAX_POR_DIA }
