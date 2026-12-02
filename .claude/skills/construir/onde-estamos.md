# Descubra onde estamos — sem o retrato do Atlas

Leia quando a entrada do /construir NÃO trouxer "Estado da obra (lido pelo Atlas…)". Depois volte ao SKILL.md (passo 6, deduzir a etapa).

1. `node .claude/hooks/etapa.cjs construcao`
2. `node .claude/hooks/progresso.cjs --curto` → avanço, próximo milestone e etapa salva. **Não leia o PLAN inteiro.** Para ver um milestone: `node .claude/hooks/progresso.cjs --milestone N`.
3. **Estado salvo**: `.codex/roteiro.json` se existir; senão `.claude/roteiro.json`; se nenhum existir, crie `.claude/roteiro.json`. Nunca mantenha duas cópias divergentes.
4. **Papelada do GitHub**: rode `gh auth status` e `git remote get-url origin`. Se qualquer um falhar (ou for a primeira construção do projeto), chame o subagente `despachante`:
   - primeiro com `verificar`;
   - se ele devolver `DECISÃO` de criar repositório, ofereça "Criar repositório privado `<nome da pasta>` (Recomendado)". No automático, `⏩ Auto:` e siga. Com o sim, chame de novo com `preparar, criar repositório privado <nome>`;
   - se ele devolver `USUÁRIO`, mostre o passo exato ao usuário e **pare até ele dizer que fez** (vale também no automático: só ele pode instalar ou fazer login). Depois, chame o `despachante` de novo com `preparar`;
   - com `CI: ausente`, avise uma vez que o merge vai seguir os critérios de verificação do projeto, sem CI, e ofereça pedir ao implementador do primeiro milestone um workflow básico de testes. O workflow roda em `push` só na `main` e em `pull_request` (não nos dois para o mesmo ramo), com `concurrency: { group: ${{ github.workflow }}-${{ github.ref }}, cancel-in-progress: true }`: economiza os minutos grátis do GitHub. Na obra do Atlas, o Atlas acerta isso sozinho nas formas simples.
   Só avance com `STATUS: pronto`.
5. **Confira com a realidade**, porque o estado pode estar velho. Descubra a branch base pelas regras e pelo remoto (não assuma `main`):
   - `git branch --show-current`, `git status --short`, `git log --oneline <base>..HEAD`
   - `gh pr list --head <branch> --state all --json number,state,url` e, com PR aberto, `gh pr checks <n>`

7. Escreva um retrato de 3 a 6 linhas: milestone, etapa concluída, branch/PR, CI, pendências. Se o usuário pediu só o estado, pare aqui.
