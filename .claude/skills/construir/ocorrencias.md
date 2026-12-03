# Livro de ocorrências — o passo a passo

Leia quando for registrar uma ocorrência, dar baixa nela ou quando tudo o que resta depender delas. O resumo está no SKILL.md do /construir (seção "Bloqueios externos").

**Quando aparecer** (no relatório do implementador, do qa, do despachante ou num comando seu):
1. **Registre** no livro:
   `node .claude/hooks/ocorrencias.cjs abrir --servico <nome> --motivo "<erro em uma linha>" --acao "<o que fazer quando liberar>" --teste "<comando barato que prova que liberou>" --liberar-em <AAAA-MM-DDTHH:MM> --bloqueia "MN:<tarefa>,..."`
   - `--liberar-em`: use o horário que a mensagem do serviço informar. Se não informar, use daqui a 1 hora; o plantonista reagenda.
   - `--acao` precisa ser executável por si só (ex.: "deploy de produção da main com `vercel --prod`"), porque quem vai executar é outro agente, sem esta conversa.
   - **Se só o cliente pode resolver** (entrar logado no site para testar, mandar um arquivo, aprovar algo na conta dele), acrescente `--pessoa "<o passo a passo para um leigo, em 1 a 3 frases, e como ele sabe que deu certo>"`. Ex.: `--pessoa "Entre no seu site com o seu e-mail e envie uma planta em PDF. Se aparecer 'Lendo a planta', funcionou."`. Com tudo o que falta preso numa ocorrência com `--pessoa`, o Atlas para de religar a obra (economiza a cota) e mostra esse passo ao cliente, com os botões "Pronto, já fiz e funcionou" e "Fiz, mas deu erro". Antes de pedir, tente fazer sozinho tudo o que dá (chaves e variáveis com as contas ligadas, por exemplo): peça ao cliente só o que é dele.
   - Quando a obra voltar com a decisão "Pronto, já fiz e funcionou": rode o `--teste` da ocorrência e, se passar, `resolver` com a nota "cliente confirmou". Com "Fiz, mas deu erro": investigue a causa você mesmo (site de verdade, console e rede) e só volte a pedir ao cliente o que for dele.
2. No `Notas:` do milestone afetado, escreva `⏸ aguardando ocorrência #<id> (<serviço>)`. A tarefa fica `- [ ]`.
3. Commit `chore: ocorrência #<id> — <serviço>` (só `docs/ocorrencias.json` e o PLAN).
4. **Siga a obra**: o resto do milestone continua normalmente (implementar, revisar, medir só o que o qa aprovou, merge). Depois, o próximo milestone que não dependa da ocorrência. No automático, escreva `⏩ Auto: ocorrência #<id> registrada, seguindo com <o que vem>`.
5. **Quando o plantonista der baixa**: as tarefas que dependiam só da ação pendente (ex.: "publicar em produção") podem ser marcadas `- [x]` com a prova que ele trouxe (URL, id do deploy), anotada em `Notas:`. Tarefas que envolvem código voltam ao roteiro normal num próximo ciclo, com implementador e qa.

**Travas conhecidas** (o Atlas mostra uma ficha explicada para o usuário; use estas palavras no `--servico` e no `--motivo`):
| Trava | `--servico` | `--motivo` | `--liberar-em` | O que fazer |
| --- | --- | --- | --- | --- |
| Minutos do GitHub Actions acabaram | `GitHub` | `minutos do GitHub Actions acabaram (billing)` | dia 1º do mês seguinte, 00:00 | conferir aqui e seguir (item 3 da etapa 4) |
| Vercel no limite de deploys do dia | `Vercel` | `limite diário de deploys do plano grátis` | a hora que a Vercel informar (senão +24 h) | seguir construindo; o plantonista publica |
| Projeto do Supabase pausado | `Supabase` | `projeto pausado por inatividade` | sem data | seguir com o que não usa o banco; o usuário acorda pela ficha |
| A Vercel não publica a `main` sozinha (`TEAM_ACCESS_REQUIRED`, "Git author … must have access to the team", "Bloqueado", ou o projeto da Vercel sem repositório ligado) | `Vercel` | `publicação pelo GitHub recusada pelo autor dos commits` | sem data | **não é bloqueio da obra nem pede o cliente**: com a obra já no ar, publique você mesmo a `main`, na `main`, com `vercel deploy --prod --yes` (o Atlas publica sem o histórico do GitHub quando a Vercel recusa o autor) e confira o endereço. "Bloqueado" antigo na lista da Vercel não prova nada: compare o commit da produção com o da `main`; diferentes, publique. Nunca proponha pôr o Atlas no time da Vercel (no plano grátis não existe), trocar o autor ou o e-mail do git. Só se o `vercel` responder `Atlas: a Vercel recusou de novo`, pare com `OPÇÃO 1: Publicar agora \| Toque em “Publicar agora” no Atlas: ele publica direto \| ~5 min \| ~0 tokens (recomendada)` |
| Login caiu neste computador | `GitHub`, `Vercel` ou `Supabase` | `conta desligada deste computador` | sem data | seguir com o resto; o usuário liga de novo pela tela das contas |
Na obra do Atlas (`ATLAS_APP=1`), **nunca** peça comando ao usuário para nenhuma delas: a ficha do Atlas explica e resolve.

**Prevenção (Vercel)**: publique só quando um milestone termina (merge na `main`), não a cada PR. Ao ligar o projeto na Vercel, o `vercel.json` precisa de `"git": { "deploymentEnabled": { "**": false, "main": true, "master": true } }` (só a main publica pelo GitHub; os outros ramos nem criam publicação). Na obra do Atlas (`ATLAS_APP=1`) o próprio Atlas garante isso e o comando `vercel` passa por um guarda: ele recusa publicar de ramo de trabalho, não publica de novo a mesma versão e para perto do limite de 100 por 24 h. Quando o `vercel` responder com uma linha que começa por `Atlas:`, faça o que ela diz (siga, ou registre a ocorrência da Vercel com o `--liberar-em` que ela trouxer).

**Se tudo o que resta depender de ocorrências abertas**: pare, mostre `node .claude/hooks/ocorrencias.cjs listar` e ofereça **"Agendar a retomada para <horário de liberação> (Recomendado)"**. Use a ferramenta de agendamento que a sessão oferecer (tarefa agendada), com o prompt: `Rode /construir no projeto <caminho>. Comece pelo plantonista: confira as ocorrências vencidas.` Se não houver ferramenta de agendamento, diga ao usuário o horário exato para digitar `/construir`. No automático, agende sem perguntar e registre `⏩ Auto: retomada agendada para <horário>`.

**Antes de encerrar a sessão** com ocorrência aberta, sempre diga quais estão abertas e quando liberam.
