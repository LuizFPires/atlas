// M96 — O arquivo do GitHub Actions que o Atlas põe no repositório do cliente (.github/workflows/atlas-nuvem.yml).
//
// Ele é só a PARTIDA: não traz nenhuma instrução dos agentes (o kit não fica no repositório do cliente). Quando roda:
//   1. instala o Claude Code oficial da Anthropic (npm @anthropic-ai/claude-code);
//   2. baixa o kit DESTA obra do servidor do Atlas com a chave da nuvem (segredo ATLAS_NUVEM_CHAVE), numa pasta temporária;
//   3. roda a máquina da nuvem do kit (nuvem-maquina.cjs), com o login do próprio cliente (segredo CLAUDE_CODE_OAUTH_TOKEN).
// Quem dá a partida: o servidor do Atlas (pelo app do Atlas no GitHub) quando o computador do dono está desligado; ou o próprio
// dono, no botão "Run workflow" do GitHub. `concurrency` garante uma máquina por vez nesta obra.
// Parte 8: o evento atlas-nuvem-abrir (o dono pediu para abrir o código) só confere as senhas, sem instalar o Claude, numa fila
// separada (não espera a obra terminar).
'use strict'

const CAMINHO = '.github/workflows/atlas-nuvem.yml'

/** O script que baixa o kit (vai dentro do YAML; sem dependência nenhuma). Caminhos conferidos: só .claude/<raiz>/... */
const BAIXAR_KIT = [
  "const fs=require('fs'),path=require('path');",
  "const dir=path.join(process.env.RUNNER_TEMP,'atlas-kit');",
  "(async()=>{",
  "const r=await fetch(process.env.ATLAS_API_URL.replace(/\\/+$/,'')+'/nuvem/maquina/kit',{method:'POST',headers:{'X-Atlas-Nuvem':process.env.ATLAS_NUVEM_CHAVE,'Content-Type':'application/json'},body:'{}'});",
  "if(!r.ok){console.log('[atlas] O kit não veio ('+r.status+'). A obra continua no computador.');process.exit(r.status===401||r.status===403?0:1)}",
  "const j=await r.json();",
  "for(const a of j.arquivos){const p=String(a.caminho);if(!/^\\.claude\\/(agents|skills|hooks|commands)\\/[A-Za-z0-9._\\/-]+$/.test(p)||p.includes('..'))continue;",
  "const alvo=path.join(dir,p);fs.mkdirSync(path.dirname(alvo),{recursive:true});fs.writeFileSync(alvo,a.conteudo)}",
  "fs.appendFileSync(process.env.GITHUB_ENV,'ATLAS_KIT_DIR='+dir+'\\n')",
  "})().catch((e)=>{console.log('[atlas] '+e.message);process.exit(1)})",
].join('')

function workflowDaNuvem(api) {
  if (typeof api !== 'string' || !/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(\/[A-Za-z0-9._\/-]*)?$/.test(api)) throw new Error('servidor-indisponivel')
  return `# Atlas na nuvem — gerado pelo Atlas. Não mexa: o Atlas regrava este arquivo quando precisa.
# Roda a obra numa máquina do SEU GitHub quando o seu computador está desligado. As instruções do Atlas não ficam aqui:
# vêm do servidor do Atlas a cada vez, com a sua licença.
name: Atlas na nuvem
on:
  workflow_dispatch:
  repository_dispatch:
    types: [atlas-nuvem, atlas-nuvem-abrir]
concurrency:
  group: atlas-nuvem-\${{ github.event.action == 'atlas-nuvem-abrir' && 'abrir' || 'obra' }}
  cancel-in-progress: false
permissions:
  contents: read
jobs:
  obra:
    runs-on: ubuntu-latest
    timeout-minutes: 340
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Claude Code oficial
        if: github.event.action != 'atlas-nuvem-abrir'
        run: npm install -g @anthropic-ai/claude-code
      - name: Kit desta obra
        env:
          ATLAS_API_URL: ${api}
          ATLAS_NUVEM_CHAVE: \${{ secrets.ATLAS_NUVEM_CHAVE }}
        run: node -e "${BAIXAR_KIT.replace(/"/g, '\\"')}"
      - name: Obra
        if: env.ATLAS_KIT_DIR != ''
        env:
          ATLAS_API_URL: ${api}
          ATLAS_NUVEM_CHAVE: \${{ secrets.ATLAS_NUVEM_CHAVE }}
          CLAUDE_CODE_OAUTH_TOKEN: \${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
          ATLAS_VERCEL_TOKEN: \${{ secrets.ATLAS_VERCEL_TOKEN }}
          ATLAS_SUPABASE_TOKEN: \${{ secrets.ATLAS_SUPABASE_TOKEN }}
          ATLAS_NUVEM_ACAO: \${{ github.event.action }}
        run: node "$ATLAS_KIT_DIR/.claude/hooks/nuvem-maquina.cjs"
`
}


/**
 * Luiz (14/12/2026, TALKIN): as versões que o Atlas JÁ gravou deste arquivo. A obra que ligou a nuvem antes de uma mudança fica
 * com o arquivo antigo; a política (camada 4) precisa reconhecê-lo como do Atlas, senão bloqueia a obra. Cada versão é guardada
 * em pedaços (o endereço da API entra entre eles). Ao mudar workflowDaNuvem, ACRESCENTE a versão que sai aqui.
 */
const VERSOES_ANTERIORES = [
  // 10e7c62 (M96, até 07/12/2026)
  ["# Atlas na nuvem — gerado pelo Atlas. Não mexa: o Atlas regrava este arquivo quando precisa.\n# Roda a obra numa máquina do SEU GitHub quando o seu computador está desligado. As instruções do Atlas não ficam aqui:\n# vêm do servidor do Atlas a cada vez, com a sua licença.\nname: Atlas na nuvem\non:\n  workflow_dispatch:\n  repository_dispatch:\n    types: [atlas-nuvem]\nconcurrency:\n  group: atlas-nuvem\n  cancel-in-progress: false\npermissions:\n  contents: read\njobs:\n  obra:\n    runs-on: ubuntu-latest\n    timeout-minutes: 340\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          fetch-depth: 0\n          persist-credentials: false\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n      - name: Claude Code oficial\n        run: npm install -g @anthropic-ai/claude-code\n      - name: Kit desta obra\n        env:\n          ATLAS_API_URL: ", "\n          ATLAS_NUVEM_CHAVE: ${{ secrets.ATLAS_NUVEM_CHAVE }}\n        run: node -e \"const fs=require('fs'),path=require('path');const dir=path.join(process.env.RUNNER_TEMP,'atlas-kit');(async()=>{const r=await fetch(process.env.ATLAS_API_URL.replace(/\\/+$/,'')+'/nuvem/maquina/kit',{method:'POST',headers:{'X-Atlas-Nuvem':process.env.ATLAS_NUVEM_CHAVE,'Content-Type':'application/json'},body:'{}'});if(!r.ok){console.log('[atlas] O kit não veio ('+r.status+'). A obra continua no computador.');process.exit(r.status===401||r.status===403?0:1)}const j=await r.json();for(const a of j.arquivos){const p=String(a.caminho);if(!/^\\.claude\\/(agents|skills|hooks|commands)\\/[A-Za-z0-9._\\/-]+$/.test(p)||p.includes('..'))continue;const alvo=path.join(dir,p);fs.mkdirSync(path.dirname(alvo),{recursive:true});fs.writeFileSync(alvo,a.conteudo)}fs.appendFileSync(process.env.GITHUB_ENV,'ATLAS_KIT_DIR='+dir+'\\n')})().catch((e)=>{console.log('[atlas] '+e.message);process.exit(1)})\"\n      - name: Obra\n        if: env.ATLAS_KIT_DIR != ''\n        env:\n          ATLAS_API_URL: ", "\n          ATLAS_NUVEM_CHAVE: ${{ secrets.ATLAS_NUVEM_CHAVE }}\n          CLAUDE_CODE_OAUTH_TOKEN: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}\n        run: node \"$ATLAS_KIT_DIR/.claude/hooks/nuvem-maquina.cjs\"\n"],
  // 97acd31 (M96 partes 6 a 9, de 08/12 a 11/12/2026)
  ["# Atlas na nuvem — gerado pelo Atlas. Não mexa: o Atlas regrava este arquivo quando precisa.\n# Roda a obra numa máquina do SEU GitHub quando o seu computador está desligado. As instruções do Atlas não ficam aqui:\n# vêm do servidor do Atlas a cada vez, com a sua licença.\nname: Atlas na nuvem\non:\n  workflow_dispatch:\n  repository_dispatch:\n    types: [atlas-nuvem, atlas-nuvem-abrir]\nconcurrency:\n  group: atlas-nuvem-${{ github.event.action == 'atlas-nuvem-abrir' && 'abrir' || 'obra' }}\n  cancel-in-progress: false\npermissions:\n  contents: read\njobs:\n  obra:\n    runs-on: ubuntu-latest\n    timeout-minutes: 340\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          fetch-depth: 0\n          persist-credentials: false\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n      - name: Claude Code oficial\n        if: github.event.action != 'atlas-nuvem-abrir'\n        run: npm install -g @anthropic-ai/claude-code\n      - name: Kit desta obra\n        env:\n          ATLAS_API_URL: ", "\n          ATLAS_NUVEM_CHAVE: ${{ secrets.ATLAS_NUVEM_CHAVE }}\n        run: node -e \"const fs=require('fs'),path=require('path');const dir=path.join(process.env.RUNNER_TEMP,'atlas-kit');(async()=>{const r=await fetch(process.env.ATLAS_API_URL.replace(/\\/+$/,'')+'/nuvem/maquina/kit',{method:'POST',headers:{'X-Atlas-Nuvem':process.env.ATLAS_NUVEM_CHAVE,'Content-Type':'application/json'},body:'{}'});if(!r.ok){console.log('[atlas] O kit não veio ('+r.status+'). A obra continua no computador.');process.exit(r.status===401||r.status===403?0:1)}const j=await r.json();for(const a of j.arquivos){const p=String(a.caminho);if(!/^\\.claude\\/(agents|skills|hooks|commands)\\/[A-Za-z0-9._\\/-]+$/.test(p)||p.includes('..'))continue;const alvo=path.join(dir,p);fs.mkdirSync(path.dirname(alvo),{recursive:true});fs.writeFileSync(alvo,a.conteudo)}fs.appendFileSync(process.env.GITHUB_ENV,'ATLAS_KIT_DIR='+dir+'\\n')})().catch((e)=>{console.log('[atlas] '+e.message);process.exit(1)})\"\n      - name: Obra\n        if: env.ATLAS_KIT_DIR != ''\n        env:\n          ATLAS_API_URL: ", "\n          ATLAS_NUVEM_CHAVE: ${{ secrets.ATLAS_NUVEM_CHAVE }}\n          CLAUDE_CODE_OAUTH_TOKEN: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}\n          ATLAS_NUVEM_ACAO: ${{ github.event.action }}\n        run: node \"$ATLAS_KIT_DIR/.claude/hooks/nuvem-maquina.cjs\"\n"],
]
function workflowsDaNuvem(api) {
  return [workflowDaNuvem(api), ...VERSOES_ANTERIORES.map((pedacos) => pedacos.join(api))]
}

module.exports = { workflowDaNuvem, workflowsDaNuvem, CAMINHO, BAIXAR_KIT }
