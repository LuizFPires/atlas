// Conferência da versão de app ANTES de montar na nuvem (Luiz, 06/12/2026, revisão do agente corretor).
// Por regra fixa, sem IA: o que as lojas recusam ou o que faz a montagem falhar depois de 15 a 20 minutos de espera.
// Só lê arquivos de dentro da obra. Cada ponto sai em português simples, com o conserto, para a linha corrigir.
'use strict'
const fs = require('node:fs')
const path = require('node:path')

/** Lê só o cabeçalho de um PNG. null = não é PNG. Transparente = tem canal alfa (tipos 4 e 6). */
function lerPng(b) {
  if (!Buffer.isBuffer(b) || b.length < 26 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a || b.toString('ascii', 12, 16) !== 'IHDR') return null
  return { largura: b.readUInt32BE(16), altura: b.readUInt32BE(20), transparente: b[25] === 4 || b[25] === 6 }
}

function lerJsonDe(arq) { try { return JSON.parse(fs.readFileSync(arq, 'utf8')) } catch { return null } }
const dentro = (base, alvo) => { const r = path.resolve(base, alvo); return r === base || r.startsWith(base + path.sep) ? r : null }

/** Há uma página /privacidade no sistema? Procura a palavra nos arquivos de tela e de rota (até 400 arquivos). */
function temPaginaDePrivacidade(raizObra) {
  const pilha = ['src', 'app', 'pages', 'public'].map((d) => path.join(raizObra, d))
  let vistos = 0
  while (pilha.length && vistos < 400) {
    const p = pilha.pop()
    let s
    try { s = fs.lstatSync(p) } catch { continue }
    if (s.isSymbolicLink()) continue
    if (s.isDirectory()) { if (!/node_modules|dist/.test(path.basename(p))) { try { for (const f of fs.readdirSync(p)) pilha.push(path.join(p, f)) } catch { /* sem leitura */ } } continue }
    if (!/\.([jt]sx?|html|vue|svelte|md)$/i.test(p) || s.size > 500_000) continue
    vistos++
    if (/privacidade/i.test(path.basename(p))) return true
    try { if (/['"`/]privacidade\b/i.test(fs.readFileSync(p, 'utf8'))) return true } catch { /* próximo */ }
  }
  return false
}

/** { bloqueia: [...], ressalvas: [...] }. dirApp = <obra>/apps/mobile; pacote = o identificador que o Atlas reservou. */
function conferirApp(dirApp, { pacote, raizObra }) {
  const bloqueia = []; const ressalvas = []
  const cfg = lerJsonDe(path.join(dirApp, 'app.json'))
  const expo = cfg && typeof cfg === 'object' ? (cfg.expo && typeof cfg.expo === 'object' ? cfg.expo : cfg) : null
  if (!expo) bloqueia.push('O arquivo app.json da versão de app não existe ou está quebrado. Conserto: recriar o app.json com nome, versão, ícone e os identificadores do iPhone e do Android.')
  else {
    const nome = typeof expo.name === 'string' ? expo.name.trim() : ''
    if (!nome || nome.length > 30) bloqueia.push(`O nome do app na loja ${nome ? `tem ${nome.length} letras ("${nome.slice(0, 40)}")` : 'está vazio'}: as lojas aceitam até 30. Conserto: um nome de até 30 letras em "name" no app.json.`)
    if (!/^\d+\.\d+\.\d+$/.test(String(expo.version || ''))) bloqueia.push('A versão do app está fora do padrão das lojas. Conserto: "version" no app.json no formato 1.0.0.')
    const ios = expo.ios && expo.ios.bundleIdentifier; const android = expo.android && expo.android.package
    if (ios !== pacote || android !== pacote) bloqueia.push(`O identificador do app está diferente do que o Atlas reservou (${pacote}); ele não pode mudar depois de publicado. Conserto: "ios.bundleIdentifier" e "android.package" iguais a ${pacote} no app.json.`)
    const arqIcone = typeof expo.icon === 'string' ? dentro(path.resolve(dirApp), expo.icon) : null
    let png = null
    try { png = arqIcone ? lerPng(fs.readFileSync(arqIcone)) : null } catch { png = null }
    if (!png) bloqueia.push('O ícone do app não existe ou não é uma imagem PNG. Conserto: um ícone PNG de 1024 x 1024, sem transparência, apontado em "icon" no app.json.')
    else if (png.largura !== 1024 || png.altura !== 1024) bloqueia.push(`O ícone do app tem ${png.largura} x ${png.altura}; as lojas pedem 1024 x 1024. Conserto: refazer o ícone em 1024 x 1024, sem transparência.`)
    else if (png.transparente) bloqueia.push('O ícone do app tem fundo transparente e a Apple recusa. Conserto: o mesmo ícone com fundo de cor sólida (PNG sem transparência).')
    if (!(expo.ios && expo.ios.config && expo.ios.config.usesNonExemptEncryption === false)) ressalvas.push('Falta responder à pergunta de criptografia da Apple no app.json ("ios.config.usesNonExemptEncryption": false). Sem isso, a Apple pergunta a cada envio.')
  }
  const eas = lerJsonDe(path.join(dirApp, 'eas.json'))
  if (!eas || typeof eas !== 'object') bloqueia.push('O arquivo eas.json (a receita da montagem na nuvem) não existe ou está quebrado. Conserto: recriar o eas.json com os perfis preview e production.')
  else if (!eas.build || !eas.build.production) bloqueia.push('Falta o perfil de produção no eas.json: sem ele a montagem para as lojas não começa. Conserto: acrescentar "build.production" no eas.json.')
  else if (!(eas.cli && eas.cli.appVersionSource === 'remote') || eas.build.production.autoIncrement !== true) bloqueia.push('O eas.json não faz o número da versão subir sozinho, e as lojas recusam versão repetida. Conserto: "cli.appVersionSource": "remote" e "build.production.autoIncrement": true no eas.json.')
  if (!fs.existsSync(path.join(dirApp, 'store', 'textos.md'))) bloqueia.push('Faltam os textos da loja (nome, descrição, palavras-chave). Conserto: escrever apps/mobile/store/textos.md com os textos e os limites de cada loja.')
  if (!temPaginaDePrivacidade(path.resolve(raizObra))) bloqueia.push('Não achei a página da política de privacidade no sistema, e as duas lojas exigem o endereço dela. Conserto: publicar a página em /privacidade, com o que o app coleta de verdade.')
  return { bloqueia: bloqueia.slice(0, 8), ressalvas }
}

module.exports = { conferirApp, lerPng }
