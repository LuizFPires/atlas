'use strict'
// Luiz, 11/12/2026 20h08: "Vamos fazer o colocar no ar na nuvem". Entrada do "Colocar no ar" na NUVEM do GitHub do cliente: o
// MESMO motor do notebook (no-ar.cjs), com o que a nuvem tem no lugar do que o computador tem:
//  - as chaves da Vercel e do Supabase vêm do cofre do GitHub (ATLAS_VERCEL_TOKEN e ATLAS_SUPABASE_TOKEN, liberadas pelo dono,
//    M148) e ficam só na memória desta máquina; a senha do banco novo também (o Atlas não precisa dela depois: mexe no banco
//    pela chave do Supabase);
//  - as ferramentas da Vercel e do Supabase rodam pelo npx, nas mesmas versões do computador;
//  - as conferências no navegador (o dono entra? a página é rápida?) usam o Chrome da máquina do GitHub.
// Obra com robô (Fly.io) ou com cobrança (Stripe/Asaas) espera o computador (DECISÃO MINHA, para o Luiz conferir: as chaves
// deles não vão para o GitHub nesta versão). O script scripts/gerar-kit-embutido.mjs empacota este arquivo em
// .claude/hooks/noar-nuvem.cjs (com o que ele usa); as instruções dos agentes nunca ficam no repositório do cliente.
const path = require('node:path')
const { criarNoAr, ondeRobo } = require('./no-ar.cjs')
const { obraTemPagamento } = require('./pagamento-obra.cjs')
const rede = require('./no-ar-rede.cjs')
const { noArParaCelular } = require('../../src/app/noar-celular.ts')

/** Sistema com robô (Fly.io) ou cobrança: só o computador publica. */
const soNoComputador = (dir) => Boolean(ondeRobo(dir)) || obraTemPagamento(dir)

const VERSOES = { vercel: '66', supabase: '3' }
const PUBLICAR_MS = 5_000
const BATER_MS = 60_000

/** O estado do colocar no ar, curto (o servidor guarda até 8 KB). */
function estadoCurto(est) {
  return {
    fase: est.fase, nome: est.nome || null, endereco: est.endereco || null,
    passos: (est.passos || []).map((q) => ({ id: q.id, estado: q.estado })),
    achados: (est.achados || []).slice(0, 8).map((a) => String(a).slice(0, 300)),
    erro: est.erro ? { passo: est.erro.passo, motivo: String(est.erro.motivo).slice(0, 60) } : null,
    ...(est.acesso && est.acesso.email ? { acesso: { email: String(est.acesso.email).slice(0, 200), novo: est.acesso.novo === true, ...(est.acesso.senha ? { senha: true } : {}) } } : {}),
  }
}

/** Cofre só na memória desta máquina (some quando ela desliga). */
function cofreDaMaquina(inicial) {
  const m = new Map(Object.entries(inicial).filter(([, v]) => typeof v === 'string' && v))
  return { async ler(k) { return m.get(k) ?? null }, async guardar(k, v) { m.set(k, String(v)) }, async apagar(k) { m.delete(k) } }
}

/**
 * dir: o repositório da obra; tarefa: { acao, nome, email_dono } (do servidor); env: o ambiente da máquina (com as chaves);
 * rodar(cmd, args, { cwd, env, entrada, timeoutMs }) -> { codigo, saida }; perguntar(pasta, pedido) (o Claude da vistoria);
 * publicar(noarCelular); bater(); avisar(titulo, texto); registrar() -> chave da obra (Regra B); apiAtlas.
 * Devolve { fase } quando termina (noar, erro, vistoria ou espera-computador).
 */
async function rodarNoArNaNuvem({ dir, tarefa, env, rodar, perguntar, publicar, bater = async () => {}, avisar = async () => {}, registrar = async () => null, apiAtlas = null, esperar = (ms) => new Promise((r) => setTimeout(r, ms)), agora = () => new Date(), deps = {} }) {
  const raiz = path.dirname(dir)
  const pasta = path.basename(dir)
  const parar = async (motivo) => {
    await publicar({ fase: 'erro', nome: tarefa.nome || null, endereco: null, novidade: false, sugestao: tarefa.nome || null, aviso: null, passos: [], achados: [], erro: motivo })
    return { fase: 'espera-computador' }
  }
  if (soNoComputador(dir)) return parar('Este sistema tem um robô ou cobrança online: por enquanto ele vai para o ar com o computador ligado. Ligue o computador e toque em Colocar no ar de novo.')
  if (!env.ATLAS_VERCEL_TOKEN) return parar('Falta liberar o colocar no ar pela nuvem (as chaves da Vercel e do Supabase no cofre do seu GitHub). Ligue o computador uma vez e toque em Liberar.')
  if (tarefa.acao === 'corrigir') return parar('A correção do que a vistoria achou ainda é feita com o computador ligado. Ligue o computador e toque em Corrigir e continuar.')
  const cofre = cofreDaMaquina({ 'contas/supabase': env.ATLAS_SUPABASE_TOKEN, 'contas/vercel': env.ATLAS_VERCEL_TOKEN })
  const ferramenta = (nome, extra) => (args, o = {}) => rodar('npx', ['--yes', `${nome}@${VERSOES[nome]}`, ...args], { cwd: o.cwd, entrada: o.entrada ?? null, timeoutMs: o.timeoutMs ?? 600_000, env: { ...env, ...extra, ...(o.env || {}) } })
  const navegador = deps.navegador || {
    conferirDono: (a) => require('./conferir-dono.cjs').conferirDono({ ...a, capturar: (o) => require('./print-sistema.cjs').capturarTela(o) }),
    medirVelocidade: (url) => require('./print-sistema.cjs').medirAbertura({ url }),
  }
  const noAr = (deps.criarNoAr || criarNoAr)({
    raiz, cofre,
    vercel: ferramenta('vercel', { CI: '1', VERCEL_TOKEN: env.ATLAS_VERCEL_TOKEN }),
    supabase: ferramenta('supabase', { SUPABASE_ACCESS_TOKEN: env.ATLAS_SUPABASE_TOKEN || '' }),
    git: (args, { cwd, timeoutMs = 30_000 } = {}) => rodar('git', args, { cwd, timeoutMs, env }),
    apiSupabase: deps.apiSupabase || rede.pedirApiSupabase, authSupabase: deps.authSupabase || rede.pedirAuthSupabase,
    sondar: deps.sondar || rede.sondarSite, lerDeFora: deps.lerDeFora || rede.lerDeForaSupabase,
    vizinho: { entrar: rede.entrarSupabase, rest: rede.restDaObra },
    conferirDono: navegador.conferirDono, medirVelocidade: navegador.medirVelocidade,
    emailDoDono: async () => (typeof tarefa.email_dono === 'string' ? tarefa.email_dono : null),
    perguntar, corrigir: async () => { throw new Error('nuvem-precisa-computador') }, corrigirSozinho: false,
    registrarObra: async () => registrar(), apiAtlas,
    aoFicarNoAr: async () => avisar('O sistema está no ar', 'A nuvem do seu GitHub colocou o sistema no ar. Abra o Atlas para ver.'),
    aoParar: async () => avisar('Colocar no ar parou', 'O sistema ainda não está no ar. Abra o Atlas: ele explica o motivo e o que fazer.'),
    esperar, agora,
  })
  await noAr.iniciar(pasta, String(tarefa.nome || ''))
  let enviado = ''
  let ultimaBatida = 0
  for (;;) {
    const est = await noAr.estado(pasta)
    // Luiz, 19/12/2026: o colocar no ar vai para a nuvem por padrão e o computador acompanha: além do texto do celular, o estado
    // curto (com os ids dos passos e o motivo do erro), para a tela do computador ser a mesma de quando ele mesmo publica.
    const cel = { ...noArParaCelular(est), est: estadoCurto(est) }
    const k = JSON.stringify(cel)
    if (k !== enviado) { try { await publicar(cel); enviado = k } catch { /* tenta na próxima volta */ } }
    if (est.fase !== 'rodando') return { fase: est.fase }
    if (agora().getTime() - ultimaBatida >= BATER_MS) { ultimaBatida = agora().getTime(); try { await bater() } catch { /* a vez vence sozinha */ } }
    await esperar(PUBLICAR_MS)
  }
}

module.exports = { rodarNoArNaNuvem, soNoComputador, cofreDaMaquina }
