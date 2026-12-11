'use strict'
// O que a obra está fazendo, em palavras simples (Luiz, 24/11/2026) e a linha ao vivo do celular (Luiz, 11/12/2026 13h56).
// Fonte única: app/adaptadores/atividade-obra.cjs. O kit leva uma cópia (.claude/hooks/atividade-obra.cjs) para a máquina da
// nuvem; scripts/gerar-kit-embutido.mjs copia e o teste nuvem-maquina.teste.cjs reprova se ficar velha.

// O que aparece em "Agora na obra": frase simples para quem não programa, nunca o nome da ferramenta (Luiz, 24/11/2026).
const FRASE_FERRAMENTA = { Write: 'Escrevendo o código', Edit: 'Ajustando o código', MultiEdit: 'Ajustando o código', NotebookEdit: 'Ajustando o código', Read: 'Lendo os arquivos da obra', Glob: 'Procurando nos arquivos', Grep: 'Procurando nos arquivos', TodoWrite: 'Organizando as tarefas' }
const FRASE_AGENTE = { implementador: 'Chamando a equipe de execução', qa: 'Chamando o inspetor de qualidade', fiscal: 'Chamando o fiscal para testar o sistema de verdade', seguranca: 'Chamando o técnico de segurança', desempenho: 'Chamando o engenheiro de desempenho', despachante: 'Preparando o GitHub da obra', plantonista: 'Conferindo o que estava pendente', implantador: 'Preparando a publicação', vistoriador: 'Fazendo a vistoria final', corretor: 'Preparando o app para as lojas' }
const FRASE_COMANDO = [
  [/^git commit\b/, 'Guardando o que foi feito'], [/^git push\b/, 'Enviando para o GitHub'], [/^git (?:pull|fetch)\b/, 'Buscando o que está no GitHub'],
  [/^git (?:checkout|switch|branch)\b/, 'Separando a etapa num ramo próprio'], [/^git (?:merge)\b/, 'Juntando a etapa ao projeto'], [/^git (?:init|remote)\b/, 'Preparando o GitHub da obra'],
  [/^git\b/, 'Conferindo o histórico da obra'], [/^gh pr (?:create)\b/, 'Pedindo a revisão do que foi feito'], [/^gh pr (?:merge)\b/, 'Juntando a etapa ao projeto'],
  [/^gh (?:pr checks|run)\b/, 'Conferindo os testes no GitHub'], [/^gh\b/, 'Conferindo o GitHub'], [/^npm (?:install|ci)\b/, 'Instalando as peças do sistema'],
  [/^npm (?:test|run test)\b/, 'Testando o que foi feito'], [/^npm run build\b/, 'Montando o sistema'], [/^npm run (?:lint|typecheck)\b/, 'Conferindo o código'],
  [/^node\b.*ao-vivo\.cjs/, 'Testando o sistema de verdade, no navegador'], [/^node\b.*fundacao\.cjs/, 'Preparando a fundação: instalando, montando e testando'], [/^node\b.*papelada\.cjs/, 'Preparando o GitHub da obra'], [/^node\b.*qa-auto\.cjs/, 'Conferindo o acabamento'], [/^node\b.*desempenho-auto\.cjs/, 'Medindo o peso e a velocidade do sistema'], [/^node\b.*progresso\.cjs/, 'Conferindo o avanço da obra'], [/^node\b.*ocorrencias\.cjs/, 'Conferindo o que estava pendente'], [/^node\b.*etapa\.cjs/, 'Anotando a etapa da obra'],
  [/^vercel\b/, 'Publicando o sistema'], [/^supabase\b/, 'Preparando o banco de dados'],
]
function oQueEstaFazendo(nome, input) {
  if (FRASE_FERRAMENTA[nome]) return FRASE_FERRAMENTA[nome]
  if (nome === 'Task') return FRASE_AGENTE[input && input.subagent_type] || 'Chamando um ajudante'
  if (nome === 'Bash') {
    const cmd = String((input && input.command) || '').split(/&&|;|\|\|/).map((x) => x.trim()).filter((x) => x && !/^cd\b/.test(x)).pop() || ''
    for (const [re, frase] of FRASE_COMANDO) if (re.test(cmd)) return frase
  }
  return 'Trabalhando na obra'
}

// Luiz, 11/12/2026 13h56: a linha ao vivo do celular — ícone, a mesma frase simples e o arquivo da obra (caminho a partir da pasta
// da obra; nunca o comando, que pode ter segredo, nem o nome de arquivo de segredo).
const ICONE_FERRAMENTA = { Write: 'escrever', Edit: 'escrever', MultiEdit: 'escrever', NotebookEdit: 'escrever', Read: 'ler', Glob: 'procurar', Grep: 'procurar', TodoWrite: 'organizar', Task: 'equipe' }
const ICONE_FRASE = [[/^Testando|^Conferindo o código|^Conferindo o acabamento|^Medindo/, 'testar'], [/^Guardando/, 'guardar'], [/^Enviando|^Juntando|^Pedindo a revisão|^Buscando/, 'enviar'], [/^Publicando|^Preparando a publicação/, 'publicar'], [/^Chamando/, 'equipe']]
const RE_ARQ_SEGREDO = /(^|\/)(\.env[^/]*|[^/]*\.(pem|key|p12|pfx)|id_[a-z0-9]+|[^/]*segredo[^/]*|[^/]*secret[^/]*|[^/]*credentials?[^/]*)$/i
function arquivoDaObra(f) {
  const p = String(f || '').replace(/\\/g, '/')
  if (!p) return null
  const m = /\/Obras\/[^/]+\/(.+)$/.exec(p)
  const rel = (m ? m[1] : p.split('/').slice(-3).join('/')).replace(/^\/+/, '')
  if (!rel || rel.includes('..') || RE_ARQ_SEGREDO.test(rel) || /[<>]/.test(rel)) return null
  return rel.length > 120 ? '…' + rel.slice(-118) : rel
}
function atividadeDe(nome, input) {
  const txt = oQueEstaFazendo(nome, input)
  let ic = ICONE_FERRAMENTA[nome] || null
  if (!ic) { const hit = ICONE_FRASE.find(([re]) => re.test(txt)); ic = hit ? hit[1] : 'trabalhar' }
  const arq = ['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Read'].includes(nome) ? arquivoDaObra(input && (input.file_path || input.notebook_path)) : null
  return { ic, txt: txt.slice(0, 100), ...(arq ? { arq } : {}) }
}


module.exports = { oQueEstaFazendo, atividadeDe, FRASE_FERRAMENTA, FRASE_AGENTE }
