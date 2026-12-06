#!/usr/bin/env node
// Quais revisores a etapa 3 precisa chamar, pelo que o milestone mudou (economia de tokens, decisão do Luiz em 24/11/2026:
// "seguranca e desempenho só quando forem relevantes"; em 05/12/2026 o seguranca passou a valer em toda etapa com código). O qa vale sempre. Sem gastar tokens: lê só a lista de arquivos do git.
// Uso: node .claude/hooks/revisores.cjs <base> [--milestone N]  (ex.: main)  → imprime "qa", "qa seguranca", "qa seguranca desempenho"…
// VIA EXPRESSA (Luiz, 02/12/2026: conserto de uma linha levando 30 minutos): com --milestone N, se o milestone é Pós-obra ou Correção
// pela Ajuda, tem "VIA EXPRESSA" nas Notas (o Atlas marca quando o conserto é pequeno) e o diff é pequeno de verdade (até 3 arquivos
// de código e 60 linhas, sem banco nem dependência), imprime "fiscal" ou "fiscal seguranca". Senão, a revisão de sempre.
'use strict';
const path = require('path');

// Segurança: entrada de gente de fora, dados de clientes, segredos, permissões, dependências, dinheiro.
const RE_SEGURANCA = [
  /(^|\/)supabase\//i, /(^|\/)migrations?\//i, /\.sql$/i, /(^|\/)(api|functions|server|backend|edge)\//i,
  /auth|login|logout|senha|password|token|sess(ao|ion)|permiss|role|rls|polic(y|ies)|admin|convite|invite/i,
  /(^|\/)\.env|secret|segredo|credenc|chave|key\b/i, /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i,
  /(^|\/)(vercel\.json|netlify\.toml|middleware\.[jt]s|app\.json|eas\.json)$/i,
  /upload|storage|arquivo|file|cookie|cors|crypto|webhook|pagamento|payment|checkout|cobran|pix|stripe|mercado-?pago/i,
];
// Desempenho: banco, consultas, listas que crescem, carregamento, imagens e o tamanho do pacote.
const RE_DESEMPENHO = [
  /(^|\/)supabase\//i, /(^|\/)migrations?\//i, /\.sql$/i, /(^|\/)(api|functions|server|backend|services?|store|queries|hooks)\//i,
  /lista|list|tabela|table|feed|busca|search|filtro|filter|relat[oó]rio|report|dashboard|painel|grafico|chart|pagina[cç][aã]o|pagination|infinite|virtual/i,
  /(^|\/)(package\.json|vite\.config\.[jt]s|next\.config\.[jt]s|webpack\.config\.[jt]s)$/i, /\.(png|jpe?g|webp|gif|mp4|webm|woff2?)$/i,
];
// Só isto mudou? Então nem a regra acima vale (documentação e testes não abrem brecha nem pesam no app).
const RE_INOFENSIVO = [/\.(md|txt)$/i, /(^|\/)(docs|prototipo)\//i, /\.(test|spec|teste)\.[cm]?[jt]sx?$/i, /(^|\/)(tests?|__tests__|e2e)\//i, /(^|\/)\.atlas\//i];

// Aparência pura: estilo, imagem, fonte, vídeo. Não busca dado nem fala com servidor.
const RE_SO_APARENCIA = /\.(css|scss|sass|less|svg|png|jpe?g|webp|gif|ico|avif|woff2?|ttf|otf|mp4|webm)$/i;

/** `mexe` (06/12/2026): o que a conferência de desempenho por máquina leu do CONTEÚDO da etapa (consulta banco, chama servidor,
 *  traz imagem ou pacote). Com ele em mãos, é ele que decide o desempenho; sem ele (não deu para ler), vale o nome do arquivo. */
function revisoresPara(arquivos, { mexe } = {}) {
  const lista = (arquivos || []).map((a) => String(a).trim().split(path.sep).join('/')).filter(Boolean);
  const relevantes = lista.filter((a) => !RE_INOFENSIVO.some((r) => r.test(a)));
  const out = ['qa'];
  // Luiz, 05/12/2026 ("máximo de segurança contra ataques e vazamentos", sabendo do gasto maior): o seguranca entra em toda
  // etapa que mexe em código (uma tela também busca e mostra dados). Só aparência pura fica sem ele.
  if (relevantes.some((a) => !RE_SO_APARENCIA.test(a))) out.push('seguranca');
  if (typeof mexe === 'boolean' ? mexe : relevantes.some((a) => RE_DESEMPENHO.some((r) => r.test(a)))) out.push('desempenho');
  return out;
}

// Banco e dependências nunca são conserto pequeno.
const RE_NUNCA_EXPRESSA = [/(^|\/)supabase\//i, /(^|\/)migrations?\//i, /\.sql$/i, /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i, /(^|\/)\.env/i]
const RE_POS_OBRA = /^##\s+(?:Milestone\s+|M)\d+\s*[—–:-]\s*(?:Pós-obra|Correção pela Ajuda)\b/im
/** `bloco`: texto do milestone no PLAN; `mudou`: [{ arquivo, linhas }] (linhas somadas e tiradas). null = revisão de sempre. */
function revisoresExpressa(bloco, mudou) {
  const b = String(bloco || '')
  if (!RE_POS_OBRA.test(b) || !/^Notas:.*\bVIA EXPRESSA\b/m.test(b)) return null
  const lista = (mudou || []).filter((x) => x && x.arquivo).map((x) => ({ arquivo: String(x.arquivo).split(path.sep).join('/'), linhas: Number(x.linhas) || 0 }))
  const codigo = lista.filter((x) => !RE_INOFENSIVO.some((r) => r.test(x.arquivo)))
  if (!codigo.length || codigo.length > 3 || codigo.reduce((n, x) => n + x.linhas, 0) > 60) return null
  if (codigo.some((x) => RE_NUNCA_EXPRESSA.some((r) => r.test(x.arquivo)))) return null
  return codigo.some((x) => RE_SEGURANCA.some((r) => r.test(x.arquivo))) ? ['fiscal', 'seguranca'] : ['fiscal']
}

if (require.main === module) {
  const base = process.argv[2] || 'main';
  if (!/^[\w./-]{1,100}$/.test(base) || base.includes('..')) { console.log('qa seguranca desempenho'); process.exit(0); }
  let arquivos = [];
  try {
    arquivos = require('child_process').execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd(), encoding: 'utf8', timeout: 20000 }).split(/\r?\n/);
  } catch { console.log('qa seguranca desempenho'); process.exit(0); } // sem o diff, na dúvida chama os três
  const iM = process.argv.indexOf('--milestone');
  if (iM > 0 && /^\d{1,4}$/.test(process.argv[iM + 1] || '')) {
    try {
      const cwd = process.env.CLAUDE_PROJECT_DIR || process.cwd();
      const bloco = require('./plano.cjs').blocoMilestone(cwd, process.argv[iM + 1]);
      const mudou = require('child_process').execFileSync('git', ['diff', '--numstat', `${base}...HEAD`], { cwd, encoding: 'utf8', timeout: 20000 })
        .split(/\r?\n/).filter(Boolean).map((l) => { const [a, r, arq] = l.split('\t'); return { arquivo: arq, linhas: (Number(a) || 0) + (Number(r) || 0) }; });
      const ex = revisoresExpressa(bloco, mudou);
      if (ex) { console.log(ex.join(' ')); process.exit(0); }
    } catch { /* na dúvida, a revisão de sempre */ }
  }
  let mexe;
  try {
    const diff = require('child_process').execFileSync('git', ['diff', '-U0', `${base}...HEAD`], { cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd(), encoding: 'utf8', timeout: 20000, maxBuffer: 30000000 });
    mexe = require('./desempenho-auto.cjs').mexeEmDados(diff, arquivos);
  } catch { mexe = undefined; } // sem o conteúdo, decide pelo nome do arquivo
  console.log(revisoresPara(arquivos, { mexe }).join(' '));
}

module.exports = { revisoresPara, revisoresExpressa };
