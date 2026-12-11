#!/usr/bin/env node
// Papelada do GitHub da obra, por código, sem IA (Luiz, 06/12/2026, revisão do agente despachante).
// O GitHub é o cofre onde o código do cliente fica guardado. Este script deixa o cofre pronto antes de a obra começar:
// repositório local da própria obra (nunca o de uma pasta acima), a lista do que nunca sobe (.gitignore), a primeira versão
// guardada e o repositório PRIVADO criado na conta do cliente. Nunca apaga, nunca força envio, nunca torna público.
// Uso (a /construir roda uma vez, antes de tudo):  node .claude/hooks/papelada.cjs [--nome <nome do repositório>]
//   papelada: pronta. Repositório dono/nome (privado), base main.
//   papelada: nome repetido. …        → a pergunta ao dono vem pronta, com as opções; depois rode de novo com --nome
//   papelada: parou. AVISO AO DONO: … → só o dono resolve (ex.: GitHub desligado); a frase vem pronta
//   papelada: falhou em <passo>. …    → chame o despachante com o que veio aqui
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const cp = require('node:child_process')

/** O que nunca vai para o GitHub: peças baixadas, segredos, dados do cliente e as pastas de trabalho do Atlas. */
const NUNCA_SOBE = ['node_modules/', '.env', '.env.*', '!.env.example', '.atlas/', 'planilha/', 'arquivos-do-cliente/', '.canteiro/', '.claude/roteiro.json']
const PERIGOSOS = ['.env', 'planilha', 'arquivos-do-cliente']

function rodarDeVerdade(cmd, args, cwd) {
  const r = cp.spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 10_000_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GH_PROMPT_DISABLED: '1' } })
  return { ok: r.status === 0, saida: `${r.stdout || ''}${r.stderr || ''}${r.error ? r.error.message : ''}` }
}

function nomeDoRepo(nome) {
  const n = String(nome ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '')
  return n || 'obra'
}

/** Acrescenta ao .gitignore o que falta da lista, sem repetir e sem tirar nada. true se mudou. */
function garantirGitignore(cwd) {
  const arq = path.join(cwd, '.gitignore')
  let atual = ''
  try { if (fs.lstatSync(arq).isSymbolicLink()) return false; atual = fs.readFileSync(arq, 'utf8') } catch { atual = '' }
  const tem = new Set(atual.split(/\r?\n/).map((l) => l.trim()))
  const faltam = NUNCA_SOBE.filter((l) => !tem.has(l))
  if (!faltam.length) return false
  fs.writeFileSync(arq, `${atual}${atual && !atual.endsWith('\n') ? '\n' : ''}${faltam.join('\n')}\n`)
  return true
}

const mesmaPasta = (a, b) => {
  const real = (p) => { try { return fs.realpathSync(p) } catch { return path.resolve(p) } }
  const [x, y] = [real(String(a).trim()), real(b)]
  return process.platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y
}
const fim = (t, n = 600) => String(t || '').trim().slice(-n)

/** Deixa o GitHub da obra pronto. { estado: 'pronta' | 'nome-repetido' | 'parou' | 'falhou', … } */
// A escolha do dono para o nome do cofre fica gravada na obra (Luiz, 10/12/2026: a linha recomeçava, rodava a papelada sem
// --nome e perguntava de novo). O Atlas grava ao clicar na opção; o --nome também grava.
const ARQ_ESCOLHA = ['.atlas', 'nome-do-cofre.json']
function escolhaGravada(cwd) {
  try { const j = JSON.parse(fs.readFileSync(path.join(cwd, ...ARQ_ESCOLHA), 'utf8')); return typeof j.nome === 'string' && j.nome.trim() ? j.nome.slice(0, 100) : null } catch { return null }
}
function gravarEscolha(cwd, nome) {
  try { fs.mkdirSync(path.join(cwd, ARQ_ESCOLHA[0]), { recursive: true }); fs.writeFileSync(path.join(cwd, ...ARQ_ESCOLHA), JSON.stringify({ nome: String(nome).slice(0, 100) }) + '\n') } catch { /* melhor esforço */ }
}

function preparar(cwd, { rodar = rodarDeVerdade, nome = null } = {}) {
  if (nome) gravarEscolha(cwd, nome)
  else nome = escolhaGravada(cwd)
  const r = (cmd, ...args) => rodar(cmd, args, cwd)
  const falhou = (passo, x) => ({ estado: 'falhou', passo, saida: fim(x && x.saida) })
  if (!r('git', '--version').ok) return { estado: 'parou', motivo: 'falta-git' }
  if (!r('gh', '--version').ok) return { estado: 'parou', motivo: 'falta-gh' }
  if (!r('gh', 'auth', 'status').ok) return { estado: 'parou', motivo: 'github-desligado' }

  const feito = []
  const topo = r('git', 'rev-parse', '--show-toplevel')
  if (!topo.ok || !mesmaPasta(topo.saida, cwd)) { // sem repositório, ou o repositório é de uma pasta ACIMA (nunca usar esse)
    const x = r('git', 'init', '-b', 'main')
    if (!x.ok) return falhou('criar o repositório da obra neste computador', x)
    feito.push('repositório criado na pasta da obra')
  }
  try { if (garantirGitignore(cwd)) feito.push('lista do que nunca sobe atualizada') } catch (e) { return falhou('proteger os arquivos que nunca sobem', { saida: e && e.message }) }
  if (!r('git', 'rev-parse', '--verify', 'HEAD').ok) {
    const a = r('git', 'add', '-A'); if (!a.ok) return falhou('separar os arquivos da primeira versão', a)
    const c = r('git', 'commit', '-m', 'chore: estrutura inicial do projeto'); if (!c.ok) return falhou('guardar a primeira versão', c)
    feito.push('primeira versão guardada')
  }
  const ramo = (r('git', 'rev-parse', '--abbrev-ref', 'HEAD').saida || '').trim() || 'main'

  const origem = r('git', 'remote', 'get-url', 'origin')
  if (origem.ok) {
    let repo = (/github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\s*$/.exec(origem.saida) || [])[1] || origem.saida.trim()
    let privado = null
    const v = r('gh', 'repo', 'view', '--json', 'nameWithOwner,visibility')
    if (v.ok) { try { const j = JSON.parse(v.saida); if (j.nameWithOwner) repo = j.nameWithOwner; privado = String(j.visibility).toUpperCase() === 'PRIVATE' } catch { /* segue com o que leu do remoto */ } }
    if (!r('git', 'rev-parse', '--abbrev-ref', '@{u}').ok) { const p = r('git', 'push', '-u', 'origin', ramo); if (!p.ok) return falhou('enviar a base para o GitHub', p); feito.push('base enviada') }
    return { estado: 'pronta', repo, privado, base: ramo, feito }
  }

  // Sem cofre ainda. Antes de criar e enviar: nada de segredo ou dado do cliente já guardado no histórico.
  const rastreados = (r('git', 'ls-files', '--', ...PERIGOSOS).saida || '').split(/\r?\n/).filter(Boolean)
  if (rastreados.length) return { estado: 'falhou', passo: 'enviar: há arquivo com segredo ou dado do cliente já guardado no histórico', saida: rastreados.slice(0, 5).join(', ') }
  const quem = r('gh', 'api', 'user', '--jq', '.login')
  const login = (quem.saida || '').trim().split(/\s+/)[0]
  if (!quem.ok || !/^[\w-]{1,60}$/.test(login)) return falhou('descobrir de quem é a conta do GitHub', quem)
  const alvo = nomeDoRepo(String(nome || path.basename(cwd)).replace(/^\s*chamar de\s+/i, '')) // a escolha pode voltar com o botão inteiro
  const existe = (n) => r('gh', 'api', `repos/${login}/${n}`, '--silent').ok
  if (existe(alvo)) {
    const base = alvo.replace(/-\d+$/, '')
    let numerado = null
    for (let i = 2; i <= 30 && !numerado; i++) if (!existe(`${base}-${i}`)) numerado = `${base}-${i}`
    const outras = ['app', 'sistema', 'atlas'].map((s) => `${base}-${s}`).filter((n) => !existe(n))
    const sugestoes = [numerado, ...outras].filter(Boolean).slice(0, 2)
    if (!sugestoes.length) return { estado: 'falhou', passo: 'achar um nome livre para o repositório', saida: alvo }
    return { estado: 'nome-repetido', nome: alvo, login, sugestoes }
  }
  const cria = r('gh', 'repo', 'create', alvo, '--private', '--source', '.', '--remote', 'origin', '--push')
  if (!cria.ok) return falhou('criar o repositório privado no GitHub', cria)
  feito.push('repositório privado criado e primeira versão enviada')
  return { estado: 'pronta', repo: `${login}/${alvo}`, privado: true, base: ramo, feito }
}

const AVISOS = {
  'github-desligado': 'O GitHub está desligado neste computador, e é nele que o código do seu sistema fica guardado. Basta ligar de novo na tela As contas, no botão Ligar do GitHub, para eu continuar. Assim que ligar, eu sigo sozinho.',
  'falta-git': process.platform === 'darwin'
    ? 'Não achei neste computador uma peça que o Atlas usa para guardar o código do seu sistema. Basta fechar o Atlas e abrir de novo: ele prepara o computador sozinho e a obra continua de onde parou.'
    : 'Não achei neste computador uma peça que o Atlas usa para guardar o código do seu sistema. Basta instalar o Atlas de novo pelo link do e-mail da compra: o instalador traz essa peça, e a sua obra continua de onde parou.',
}
AVISOS['falta-gh'] = AVISOS['falta-git']

function resposta(r) {
  if (r.estado === 'pronta') return `papelada: pronta. Repositório ${r.repo} (${r.privado === false ? 'público' : r.privado ? 'privado' : 'visibilidade não lida'}), base ${r.base}.${r.feito && r.feito.length ? ` Feito: ${r.feito.join('; ')}.` : ''}`
  if (r.estado === 'nome-repetido') {
    return [
      'papelada: nome repetido. Nada foi criado no GitHub. PARE E PERGUNTE AO DONO, com esta explicação e estas opções, como estão:',
      `Você já tem no seu GitHub um repositório (o cofre onde o código fica guardado) chamado "${r.nome}". Dois cofres não podem ter o mesmo nome, e eu não mexo no que já existe para não misturar com outro projeto seu. Qual nome eu dou ao cofre desta obra? Isso não muda o nome do seu sistema, só o nome do cofre.`,
      ...r.sugestoes.map((n, i) => `OPÇÃO ${i + 1}: Chamar de ${n} | Crio o cofre "${n}" na sua conta e a obra segue | menos de 1 min | quase nada${i === 0 ? ' (recomendada)' : ''}`),
      'Depois da resposta do dono: node .claude/hooks/papelada.cjs --nome <o nome escolhido>',
    ].join('\n')
  }
  if (r.estado === 'parou') return `papelada: parou.\nAVISO AO DONO: ${AVISOS[r.motivo]}\nPARA A LINHA: motivo ${r.motivo}. Escreva o aviso ao dono como está. Se for o GitHub desligado, registre a ocorrência "conta desligada deste computador" (ocorrencias.md) com --pessoa igual ao aviso.`
  return `papelada: falhou em "${r.passo}". Chame o despachante com esta resposta. Fim da saída:\n${r.saida || ''}`
}

if (require.main === module) {
  const args = process.argv.slice(2)
  const i = args.indexOf('--nome')
  process.stdout.write(resposta(preparar(process.env.CLAUDE_PROJECT_DIR || process.cwd(), { nome: i > -1 ? args[i + 1] : null })) + '\n')
}

module.exports = { preparar, resposta, garantirGitignore, nomeDoRepo, NUNCA_SOBE }
