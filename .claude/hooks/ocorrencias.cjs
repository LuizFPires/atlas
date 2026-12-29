#!/usr/bin/env node
// Livro de ocorrências: bloqueios externos (billing, cota, serviço fora do ar, credencial de terceiro)
// que não podem parar a obra. Fica em docs/ocorrencias.json, versionado, para qualquer sessão enxergar.
//
// Uso:
//   node .claude/hooks/ocorrencias.cjs abrir --servico Vercel --motivo "cota de deploy estourada" \
//        --acao "deploy de produção da main" --teste "npx vercel whoami" --liberar-em 2026-11-02T12:00 --bloqueia "M4:5,M5:2"
//        [--pessoa "passo a passo para o cliente, quando só ele pode resolver"] [--opcional sim  (dado que o serviço não exige: não bloqueia e o cliente pode pular)] [--destino sistema|arquivo|atlas|site:<id>  (obrigatório com --pessoa)]
//   node .claude/hooks/ocorrencias.cjs listar            → todas as abertas
//   node .claude/hooks/ocorrencias.cjs vencidas          → abertas cujo horário de liberação já passou (ou sem horário)
//   node .claude/hooks/ocorrencias.cjs bloqueia M4       → diz se o milestone depende de alguma ocorrência aberta
//   node .claude/hooks/ocorrencias.cjs tentativa 3 --nota "ainda 402" [--liberar-em ...]
//   node .claude/hooks/ocorrencias.cjs resolver 3 --nota "deploy ok: https://..."
const fs = require('fs');
const path = require('path');

const RAIZ = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const ARQ = path.join(RAIZ, 'docs', 'ocorrencias.json');

function ler() {
  try { return JSON.parse(fs.readFileSync(ARQ, 'utf8')); } catch { return { proximo_id: 1, ocorrencias: [] }; }
}
function gravar(d) {
  fs.mkdirSync(path.dirname(ARQ), { recursive: true });
  fs.writeFileSync(ARQ, JSON.stringify(d, null, 2) + '\n');
}
function args(lista) {
  const o = { _: [] };
  for (let i = 0; i < lista.length; i++) {
    if (lista[i].startsWith('--')) { o[lista[i].slice(2)] = lista[i + 1]; i++; } else o._.push(lista[i]);
  }
  return o;
}
function dataISO(s) {
  if (!s) return null;
  const d = new Date(s);
  if (isNaN(d)) { console.error(`Data inválida: ${s}. Use AAAA-MM-DDTHH:MM.`); process.exit(1); }
  return d.toISOString();
}
// A Vercel que não publica a main sozinha (autor dos commits, TEAM_ACCESS_REQUIRED, projeto sem repositório) não se resolve esperando:
// a própria linha publica a main (veja .claude/skills/construir/ocorrencias.md). Por isso ela é sempre "vencida" (Guilherme, 03/12/2026).
// O mesmo filtro está em app/adaptadores/vigia.cjs (VERCEL_SEM_ESPERA).
const semEspera = o => /vercel/i.test(String(o.servico || '')) && !/limite/i.test(String(o.motivo || '')) && /team_?access|must have access|autor|author|bloquead|n[aã]o publica|sem reposit[oó]rio|reposit[oó]rio ligado/i.test(String(o.motivo || ''));
const hora = iso => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'sem horário';
const linha = o => `#${o.id} [${o.servico}] ${o.motivo} → quando liberar: ${o.acao} · libera: ${hora(o.liberar_em)} · bloqueia: ${o.bloqueia.join(', ') || 'nada'} · tentativas: ${o.tentativas.length}`;

const ESPERAS_H = [1, 3, 12, 24];
// Luiz (25/12/2026): todo passo do cliente tem destino. sistema = o sistema da obra; arquivo = "Enviar arquivo"; atlas = uma tela do
// Atlas (campo de chave, "Ligar a conta"); site:<id> = um site da lista fixa da tela (src/app/links-do-passo.ts; teste confere).
const SITES_DESTINO = ['asaas-teste', 'asaas', 'vercel', 'supabase', 'github', 'stripe', 'zapi', 'resend'];
// Luiz (29/12/2026 14h35, FIO): pediu a chave num arquivo do Bloco de Notas. Chave nunca vai em arquivo (o mesmo em app/adaptadores/segredo-em-arquivo.cjs).
const RE_ARQUIVO_DE_CHAVE = /bloco de notas|arquivo de texto|(?:num|em um|no|nesse|esse|um) arquivo|enviar arquivo|\.txt\b|\.env\b/i
const RE_SEGREDO = /\bchaves?\b(?! (?:de acesso|pix|da nota|da nf|prim[aá]ria))|\btokens?\b|\bapi[ _-]?keys?\b|\bsegredos?\b/i
const RE_SENHA_EM_TEXTO = /\bsenhas?\b[^.]{0,120}(?:bloco de notas|arquivo de texto|\.txt\b)|(?:bloco de notas|arquivo de texto|\.txt\b)[^.]{0,120}\bsenhas?\b/i
const pedeSegredoEmArquivo = (t) => (RE_SEGREDO.test(String(t || '')) && RE_ARQUIVO_DE_CHAVE.test(String(t || ''))) || RE_SENHA_EM_TEXTO.test(String(t || ''))
const destinoValido = (v) => v === 'sistema' || v === 'arquivo' || v === 'atlas' || (typeof v === 'string' && v.startsWith('site:') && SITES_DESTINO.includes(v.slice(5)));
let avisoAoDono = null;
const [cmd, ...resto] = process.argv.slice(2);
const a = args(resto);
const d = ler();
const abertas = d.ocorrencias.filter(o => o.status === 'aberta');

switch (cmd) {
  case 'abrir': {
    for (const c of ['servico', 'motivo', 'acao']) if (!a[c]) { console.error(`Falta --${c}`); process.exit(1); }
    // Eduardo (03/12/2026): o cliente caiu numa tela com o seu texto técnico e não soube o que fazer. Toda ocorrência ou se resolve
    // esperando (--liberar-em) ou é o cliente que resolve, e aí ele precisa do passo a passo em palavras de leigo (--pessoa).
    if (!a['liberar-em'] && !a.pessoa && !/pol[ií]tica do Atlas/i.test(String(a.motivo))) {
      console.error('Falta --liberar-em ou --pessoa. Se o serviço volta sozinho, informe --liberar-em <AAAA-MM-DDTHH:MM>. Se só o cliente resolve, escreva --pessoa "<passo a passo para quem nunca programou, 1 a 3 frases curtas, cada uma com UMA ação (onde clicar, o que baixar, onde colocar), sem nome de variável, comando ou sigla técnica, e como ele sabe que deu certo>". Permissão negada neste computador NÃO é ocorrência: use outro caminho ou siga sem isso.');
      process.exit(1);
    }
    if (a.pessoa && !destinoValido(a.destino)) {
      console.error('Falta --destino: onde o cliente faz o passo. Use --destino sistema (no sistema da obra), --destino arquivo (pelo "Enviar arquivo"), --destino atlas (numa tela do Atlas) ou --destino site:<' + SITES_DESTINO.join('|') + '>. Sem destino a tela não tem o botão que leva o cliente ao lugar certo.');
      process.exit(1);
    }
    if (a.pessoa && pedeSegredoEmArquivo(a.pessoa)) {
      console.error('Não registrei: chave, token e senha NUNCA vão em arquivo. O cliente cola a chave só no campo de chave do Atlas (--destino atlas), que manda direto para os segredos do servidor. Se a chave já está nos segredos do servidor, não peça de novo: faça o teste por lá (uma função do servidor), nunca por uma chave neste computador. Se não der, pare e ofereça "Concluir assim".');
      process.exit(1);
    }
    // Luiz (25/12/2026 17h04, FIO): pediu ao dono "Colocar no ar" com o sistema JÁ no ar na versão de agora. Regra fixa: confere antes.
    if (a.pessoa && /coloc\w* no ar|publicar a vers[aã]o nova/i.test(String(a.pessoa))) {
      const { spawnSync } = require('node:child_process');
      const r = spawnSync(process.execPath, [path.join(__dirname, 'no-ar.cjs')], { cwd: process.cwd(), env: process.env, encoding: 'utf8' });
      if (r.status === 0) { console.error(`Não registrei: ${String(r.stdout).trim()}`); process.exit(1); }
    }
    const o = {
      id: d.proximo_id++, status: 'aberta', servico: a.servico, motivo: a.motivo, acao: a.acao,
      teste: a.teste || null, liberar_em: dataISO(a['liberar-em']),
      // MELHORIAS-AJUDA-ATLAS.md (25/12/2026): dado opcional do serviço nunca bloqueia; o cliente pode pular.
      bloqueia: a.opcional ? [] : (a.bloqueia || '').split(',').map(s => s.trim()).filter(Boolean),
      ...(a.opcional ? { opcional: true } : {}),
      ...(a.pessoa ? { pessoa: String(a.pessoa).slice(0, 600), destino: a.destino } : {}),
      criada_em: new Date().toISOString(), tentativas: [], resolvida_em: null, nota_final: null,
    };
    d.ocorrencias.push(o); gravar(d);
    console.log('Ocorrência aberta: ' + linha(o));
    break;
  }
  case 'listar':
    console.log(abertas.length ? abertas.map(linha).join('\n') : 'Nenhuma ocorrência aberta.');
    break;
  case 'vencidas': {
    const agora = Date.now();
    // Plantonista (06/12/2026): o que espera um passo do dono (--pessoa, sem data) não é do plantonista; fica no livro até o dono responder.
    const doDono = o => typeof o.pessoa === 'string' && o.pessoa.trim() && !o.liberar_em;
    const v = abertas.filter(o => semEspera(o) || (!doDono(o) && (!o.liberar_em || new Date(o.liberar_em).getTime() <= agora)));
    console.log(v.length ? v.map(linha).join('\n') : 'Nenhuma ocorrência vencida.');
    break;
  }
  case 'bloqueia': {
    const m = (a._[0] || '').toUpperCase();
    const b = abertas.filter(o => o.bloqueia.some(x => x.toUpperCase() === m || x.toUpperCase().startsWith(m + ':')));
    console.log(b.length ? `${m} depende de: ` + b.map(o => `#${o.id} ${o.servico} (${o.bloqueia.filter(x => x.toUpperCase().startsWith(m)).join(', ')})`).join('; ') : `${m} não depende de nenhuma ocorrência aberta.`);
    break;
  }
  case 'tentativa':
  case 'resolver': {
    const o = d.ocorrencias.find(x => x.id === Number(a._[0]));
    if (!o) { console.error('Ocorrência não encontrada.'); process.exit(1); }
    if (cmd === 'tentativa') {
      o.tentativas.push({ em: new Date().toISOString(), nota: a.nota || '' });
      // Plantonista (06/12/2026): sem a data do serviço, a espera cresce sozinha (1 h, 3 h, 12 h, depois 1 vez por dia).
      // Antes, a ocorrência que não liberava continuava "vencida" e era reconferida em toda etapa (caso do Guilherme).
      if (a['liberar-em']) o.liberar_em = dataISO(a['liberar-em']);
      else o.liberar_em = new Date(Date.now() + ESPERAS_H[Math.min(o.tentativas.length, ESPERAS_H.length) - 1] * 3600000).toISOString();
      // Trava longa não fica muda: na 5ª tentativa, um aviso pronto para o dono, uma vez só. O motivo técnico nunca vai para ele.
      if (o.tentativas.length >= 5 && !o.avisado_em) {
        o.avisado_em = new Date().toISOString();
        const dias = Math.max(1, Math.round((Date.now() - new Date(o.criada_em || Date.now()).getTime()) / 86400000));
        const nome = String(o.servico || '').replace(/[^\p{L}\p{N} ._-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'um serviço de fora';
        avisoAoDono = `AVISO AO DONO: Um serviço que o seu sistema usa (${nome}) continua travado há ${dias} ${dias === 1 ? 'dia' : 'dias'}. A obra seguiu com o resto e eu confiro de novo uma vez por dia, sozinho. Você não precisa fazer nada agora; se precisar, eu aviso aqui com o passo a passo.`;
      }
    } else {
      o.status = 'resolvida'; o.resolvida_em = new Date().toISOString(); o.nota_final = a.nota || '';
    }
    gravar(d);
    console.log((cmd === 'resolver' ? 'Resolvida: ' : 'Tentativa registrada: ') + linha(o));
    if (avisoAoDono) console.log(avisoAoDono);
    break;
  }
  default:
    console.log('Comandos: abrir, listar, vencidas, bloqueia <Mn>, tentativa <id>, resolver <id>');
}
