---
name: construir
description: Etapa 6 da linha de produção. Conduz o projeto milestone por milestone nas quatro etapas do roteiro (planejar, implementar com um commit por item e PR sem merge, revisar e testar com agente independente, merge com CI verde), com um subagente novo e de contexto limpo para o trabalho pesado de cada milestone. Registra bloqueios externos (billing, cota, serviço fora) num livro de ocorrências e segue com o que não depende deles. Substitui roteiro-milestone e roteiro-milestone-auto. Use quando o usuário disser /construir, /roteiro-milestone, /roteiro-milestone-auto, "avança o plano", "onde paramos", "próximo milestone", "roteiro automático", "segue o roteiro sozinho" ou "modo automático". Não acione para pedidos genéricos de roteiro.
---

# Construir — roteiro de milestone com subagentes

Em palavras simples: a obra é feita em etapas pequenas (milestones), sempre do mesmo jeito: planejar, fazer, conferir e só então juntar ao projeto. Cada milestone passa pelas mesmas quatro etapas do roteiro. A diferença é **quem faz**: você é o **mestre de obras** (coordenador) e não escreve nem lê código. O trabalho pesado roda em subagentes, que nascem com o contexto vazio; é o `/clear` automático. Você recebe só relatórios curtos, e o estado vive no PLAN, no git, no PR e no `roteiro.json`, nunca na conversa.

| Etapa | Quem faz | Resultado |
|---|---|---|
| 1 — Planejar | Você | branch `feat/mN-…`, lista de itens, decisões registradas |
| 2 — Implementar | Subagente `implementador` | um commit por item, teste antes do código |
| | Você | push, PR **sem merge**, CI |
| 3 — Revisar e testar | Subagente `qa` (revisão, testes reais, protótipo) sempre; `seguranca` (ataques e vazamento) em toda etapa que mexe em código; `desempenho` (velocidade e desperdício) quando o milestone mexe no que ele revisa, em paralelo | achados por gravidade |
| | Novo `implementador` | `fix(mN): review fixes — …` |
| 4 — Merge | Você | CI verde, merge, branch apagada, medição no PLAN (na base) |

## 0. Modo

**Fora da obra do Atlas** (sem `ATLAS_APP=1`), leia `.claude/skills/construir/fora-do-atlas.md` (modo manual, automático e checkpoints). Na obra do Atlas, vale só o bloco abaixo.

### Na obra do Atlas (`ATLAS_APP=1`) — economia de tokens
O Atlas roda você sem ninguém no terminal e acompanha tudo pelo painel. Cada turno parado e religado custa caro (você relê tudo do zero), então:
- **Nunca use `AskUserQuestion`** e não releia `~/.claude/recomendado.json`: o modo vem no retrato da entrada.
- **Comandos simples no Bash**: o Atlas só libera comandos conhecidos (git, gh, npm, node, vercel, supabase e leituras como `ls`, `cat`, `pwd`). Nada de variável no comando (nem criar, nem usar com cifrão), laço (`for`), parênteses, `env` ou `printenv` sozinho: para saber se é obra do Atlas, `printenv ATLAS_APP` (uma variável por printenv); escreva o caminho inteiro. Obra com banco ou outra configuração: o `.env.example` (só os nomes, sem valores) faz parte de toda etapa que mexe nisso; o Colocar no ar lê esse arquivo. Para ler arquivos, prefira Read, Glob e Grep; para criar ou mudar arquivo, **sempre** Write ou Edit (nunca `cat >`, `printf >` ou `<<EOF` no Bash). Rode o git na pasta da obra (sem a opção -C).
- **Automático**: siga as 4 etapas sem parar. **Sem checkpoint** (o painel mostra o avanço e o cliente pausa quando quiser). Depois do merge de cada milestone, encerre o turno com uma linha curta: o Atlas religa você em 1 minuto, de **contexto limpo** e com o estado pronto. Levar a conversa inteira para o milestone seguinte custa mais (cada passo relê tudo) e piora a atenção.
- **Passo a passo**: siga as 4 etapas do milestone sem parar. Depois do merge (etapa 4), encerre o turno com uma linha curta; o Atlas pede o OK do cliente e religa você.
- Só pare antes disso pelos motivos de "Quando parar e perguntar" (com as `OPÇÃO N:`).
- **Nunca cole o relatório de um subagente** (`MILESTONE:`, `STATUS:`, `COMMITS:`) como mensagem sua: o painel mostra o que você escreve para quem não programa. Escreva uma frase simples (ex.: "A equipe travou no teste da agenda; estou corrigindo").
- **Sem retratos e resumos longos** entre etapas: uma linha por etapa basta. O que importa fica no PLAN, no git, no PR e no `roteiro.json`.

## 1. Descubra onde estamos

**Se a entrada trouxer "Estado da obra (lido pelo Atlas…)"**, ele já responde aos passos 1 a 4 e 7: não os repita (nem leia o PLAN, o `roteiro.json` ou o `recomendado.json`). Do passo 5, rode só `git status --short` e, se houver PR, `gh pr checks <n>`; então deduza a etapa (passo 6) e siga.

**Sem o retrato do Atlas** (ou se faltar algo nele), leia `.claude/skills/construir/onde-estamos.md`: lá estão os passos 1 a 5 e 7 (etapa salva, progresso, roteiro, papelada do GitHub com o `despachante`, conferir com a realidade e o retrato curto).

6. **Deduza a etapa**. Na dúvida entre duas, prefira a anterior e diga por quê:

| Situação encontrada | Etapa concluída | Próximo passo |
|---|---|---|
| Na base, sem branch do próximo milestone | nenhuma, ou 4 do anterior | **1 — Planejar** |
| Branch `feat/mN-…` criada, decisões registradas, sem commits de item | 1 | **2 — Implementar** |
| Parte dos itens commitada ou alterações sem commit, sem PR | 1; etapa 2 parcial | **Continuar a 2**, conferindo antes o que está sem commit |
| PR aberto com CI vermelho | a do estado salvo | **Corrigir o CI** antes de avançar |
| PR aberto, sem rodada de revisão registrada | 2 | **3 — Revisar e testar** |
| PR aberto, revisão feita e corrigida | 3 | **4 — Merge**, após CI verde |
| PR mergeado, tarefas do milestone ainda `- [ ]` no PLAN | 4 parcial | **Medição na base** (etapa 4, passo 4) |
| PR mergeado, branch apagada, medição feita | 4 | **1 — Planejar** o seguinte |

## 2. As quatro etapas

### Papelada do GitHub (uma vez, antes de tudo)
O GitHub é o cofre onde o código do cliente fica guardado. Obra nova ainda não tem cofre, e criar é trabalho de código, não seu:
1. Se o retrato disser `Repositório no GitHub: ligado` (ou, sem retrato, `git remote get-url origin` responder), pule esta parte.
2. Senão, rode `node .claude/hooks/papelada.cjs` (no Bash). Ele cria o repositório da obra neste computador (nunca usa o de uma pasta acima), garante a lista do que nunca sobe (segredos, planilha e arquivos do cliente), guarda a primeira versão e cria o repositório **privado** na conta do cliente. Não faça esses passos na mão.
3. `papelada: pronta` → siga.
4. `papelada: nome repetido` → pare e pergunte ao dono: escreva a explicação e as linhas `OPÇÃO N:` como vieram, sem trocar as palavras, e encerre o turno. Nunca escolha o nome sozinho nem use o repositório que já existe. Quando a escolha voltar ("O cliente escolheu: Chamar de <nome>"), rode `node .claude/hooks/papelada.cjs --nome <nome>`.
5. `papelada: parou` com `AVISO AO DONO: …` → escreva a frase ao dono como está e faça o que a linha `PARA A LINHA` diz. Só o dono resolve; não tente contornar.
6. `papelada: falhou em …` → chame o `despachante` com `preparar: <a resposta do script>`. Se ele também não resolver, é "Quando parar e perguntar".

### Fundação da obra (uma vez, depois da papelada)
Obra nova já nasce com a base do sistema gravada pelo Atlas (por código, sem IA: o sistema abre, liga no banco, tem as cores do estilo, as proteções e os testes). Falta só instalar as peças e conferir, e isso também é por código:
1. Na base, rode `node .claude/hooks/fundacao.cjs` (no Bash, com timeout de 600000). Ele instala, monta e testa, e responde em uma linha.
2. `fundacao: nada a fazer` → siga. É obra sem fundação nova, ou já conferida.
3. `fundacao: pronta` → rode o `git add …` que a linha mostra, commit `chore: fundação da obra` e `git push origin <base>`. Escreva uma linha: `Fundação pronta: o sistema já abre e os testes passam.`
4. `fundacao: falhou …` → a obra não para: registre em `Notas:` do primeiro milestone `fundação: falhou ao <passo>` e passe isso ao primeiro `implementador` em `Decisões`, para ele acertar a base no primeiro item. Não tente de novo aqui.
Faça isso sozinho, sem esperar ninguém.

### Projeto da obra (uma vez, antes da primeira etapa)
Se o PLAN cita `projeto.md` em `spec:` e o arquivo `projeto.md` ainda não existe na pasta da obra, escreva-o **antes** de planejar o primeiro milestone pendente. É o projeto no papel antes de levantar parede: cada etapa é feita por uma turma de memória limpa, e sem ele cada uma deduz os dados e as regras de novo, com nomes diferentes.
1. Na base, chame o subagente `escritor`: `Modo projeto da obra. Escreva projeto.md a partir de prototipo/relato.md, telas.md, regras.md, design-system.md e do PLAN.md.`
2. Confira por máquina: `node .claude/hooks/projeto-conferir.cjs` (sem IA; diz em `bloqueia` se falta parte, se alguma tela aprovada ficou de fora, se há regra sem número ou citada e inexistente).
3. Se vier algo em `bloqueia`, chame **uma vez** o subagente `revisor` (nunca o mesmo que escreveu): `Modo projeto da obra. Corrija projeto.md: <o que veio em bloqueia>.` Rode a conferência de novo. Se ainda bloquear, registre em `Notas:` do primeiro milestone o que ficou e siga: a obra não para por causa do projeto.
4. Com o arquivo pronto: `git add projeto.md docs/seguranca.json` (o que existir) e commit `docs: projeto da obra`, na base. Siga para a Etapa 1.
Faça isso sozinho, sem perguntar nada ao cliente e sem esperar aprovação: ele lê o projeto se quiser, pelo Atlas. Se o `escritor` falhar duas vezes, registre em `Notas:` do primeiro milestone e siga sem o projeto (a obra não para por causa dele). PLAN que não cita `projeto.md` (obra antiga): não escreva.

### Etapa 1 — Planejar (você)
0. **Livro de ocorrências**: rode `node .claude/hooks/ocorrencias.cjs vencidas`. Se listar alguma, chame o subagente `plantonista` com `confira as ocorrências vencidas` antes de seguir. Se ele devolver `AVISO AO DONO: …` (trava que já dura dias), escreva essa frase ao cliente como está, uma vez, e siga. Depois rode `node .claude/hooks/ocorrencias.cjs bloqueia MN`: as tarefas que dependem de ocorrência aberta **ficam fora** dos itens deste ciclo (seção "Bloqueios externos"). Se o milestone inteiro depender, pule para o próximo milestone que não dependa, e diga por quê.
1. Leia `CLAUDE.md` e **só o bloco do milestone** (`progresso.cjs --milestone N`). Não abra SPEC nem código: isso é trabalho do implementador.
2. Crie a branch a partir da base atualizada: `feat/mN-<tema-curto>`. Se já existir branch ou worktree do milestone, continue nele. Nunca descarte alterações locais.
3. Escreva o escopo como lista numerada de itens, a partir das tarefas do milestone. **Cada item vira um commit.**
4. Pergunte só as decisões ainda em aberto, com a sugestão primeiro e o motivo. Não pergunte o que já está registrado e não invente decisões de negócio.
5. Registre as decisões em `Notas:` do milestone no PLAN e faça um commit `docs(mN): decisões` quando houver mudança.

### Etapa 2 — Implementar (subagente + você)
0. **Milestone "Pós-obra" ou "Correção pela Ajuda" que traz a tarefa `Reproduzir antes de mexer`** (é um conserto: algo que o cliente vê quebrado no sistema de verdade): antes do implementador, chame o `fiscal` com `reproduzir — Milestone N, pedido posobra/pedidos/pNNN.md`. **Sem essa tarefa, o pedido é uma mudança** (Luiz, 06/12/2026): não há defeito para ver antes, então pule este passo e vá direto ao implementador; o `fiscal` confere só depois, na Etapa 3. Ele abre o sistema num navegador de verdade, faz o passo do cliente e devolve o que quebrou, com a causa provável. Passe o resumo dele ao implementador em `Decisões`. **Se ele responder `RESULTADO: não reproduziu`** (fez o caminho do cliente, como o dono e nos dois tamanhos, e funcionou), não mande consertar o que ninguém viu quebrado: pare e pergunte ao dono, com estas palavras: "Não consegui ver o problema que você contou. Fiz o mesmo caminho no computador e no celular e funcionou. Em qual tela ele aparece?", seguidas das opções (uma `OPÇÃO N:` por tela provável do sistema, até 3, com o nome que o dono vê; e a última `OPÇÃO N: Já voltou a funcionar | Fecho este pedido sem mexer em nada | na hora | nada`). Com a tela escolhida, chame o `fiscal` de novo dizendo a tela; com "Já voltou a funcionar", marque o milestone como resolvido sem mudança, com a nota `não reproduziu; o dono confirmou que voltou`.
1. Chame o subagente `implementador`:
   `Milestone N, branch feat/mN-…. Itens: <lista numerada da etapa 1>. Decisões: <só as deste milestone>.`
   Não cole SPEC, código nem histórico. Ele sabe o que ler.
2. Com o relatório dele (STATUS concluido): `git push -u origin <branch>` e abra o PR para a base **sem merge**:
   `gh pr create --base <base> --title "MN — <título>" --body "<itens e decisões>"`
   Se o PR já existir, só faça push.
3. Espere o CI com `node .claude/hooks/esperar-ci.cjs <n>` (no Bash, com timeout de 600000; se voltar "ainda rodando", rode de novo): ele espera calado e devolve uma linha (verde, vermelho com o nome do que falhou, ausente ou travado pela cobrança). **Nunca use `gh pr checks --watch`** (reimprime a tabela a cada 10 s e enche a conversa). Para ver uma falha, só `gh run view <id> --log-failed | tail -60`. CI vermelho → chame um **novo** `implementador` com `Corrija o CI do PR #n do Milestone N: <falha resumida>. Arquivos: <os que a falha cita>.` CI ausente (a obra não tem conferência automática) → rode aqui, uma vez, `npm run build` e `npm test`; falhou, é o mesmo pedido de correção.
4. Se o STATUS for parcial ou bloqueado, **o Atlas resolve antes de pedir** (Luiz, 02/12/2026): o que é da obra (teste ou build falhando, erro no código, item mal entendido, decisão que o plano não fechou) você resolve chamando um **novo** `implementador` com `Destrave o Milestone N: <BLOQUEIO em uma linha>`, até 2 vezes; decisão que o plano não fechou, você escolhe a opção mais segura e simples, registra em `Notas:` e segue. Só pare quando faltar algo que **só o dono** pode dar (login das contas dele no GitHub, Vercel ou Supabase, pagamento, arquivo dele). Login para **testar o sistema da obra** não é do dono: o `fiscal` cria contas de teste sozinho (veja `.claude/agents/fiscal.md`); nunca ofereça opção pedindo logins, senhas ou "credenciais de teste" ao cliente: aí use "Quando parar e perguntar", em português simples, sem colar o relatório. Se o bloqueio for **externo** (billing, cota, serviço fora do ar), não pare: siga a seção "Bloqueios externos".

### Etapa 3 — Revisar e testar (subagente independente)
1. Descubra quem revisa: `node .claude/hooks/revisores.cjs <base> --milestone N` (lê só a lista de arquivos do diff). O `qa` vale sempre; o `seguranca` entra em toda etapa que mexe em código (só aparência pura, documentação e teste ficam sem ele); o `desempenho` entra pelo que a etapa faz (consulta banco, chama servidor, traz imagem, pacote ou banco novo; o script lê o conteúdo, não o nome do arquivo). **Via expressa**: se a resposta for `fiscal` ou `fiscal seguranca` (conserto pequeno marcado pelo Atlas e diff pequeno de verdade), chame só esses; o aprovado deles com o CI verde basta para a medição, e achados baixos vão para `Notas:` sem nova rodada. Antes, rode a conferência por máquina (sem IA): `node .claude/hooks/qa-auto.cjs <base> --milestone N`. Ela devolve em uma resposta curta o valor de aparência solto no código, a regra sem teste e se a etapa mexeu em tela. Chame **em paralelo** (na mesma mensagem) os revisores da lista, cada um com a mesma entrada:
   `Revise o Milestone N. Base <base>, branch feat/mN-…, PR #n. Itens: <lista>. Tela: <tela: do milestone, se houver>. Conferência por máquina: <a resposta do qa-auto, como veio>.`
   - `qa`: revisão somente leitura do diff `<base>...HEAD`, testa o comportamento real e, quando o milestone mexe em tela, abre o sistema de verdade (computador e celular) e compara com o protótipo. É um `qa` só por etapa, mesmo com várias telas: ele passa por todas de uma vez.
   - `seguranca`: ataques, vazamento de dados, permissões e isolamento entre clientes, segredos e dependências, no que o milestone mudou.
   - `desempenho`: antes de chamar, rode `node .claude/hooks/desempenho-auto.cjs <base>` e mande a resposta na entrada dele (`Conferência por máquina: <como veio>`). Ele julga as suspeitas pela régua do pequeno negócio: consultas, índices, paginação, chamadas repetidas, pacote e imagens, no que o milestone mudou.
   - **Problema de acesso (login, permissão, "não consigo entrar")** (Guilherme, 04/12/2026): nunca diga ao cliente que está resolvido sem o `fiscal` ter entrado como o dono (`conta: dono`) e chegado ao painel. Se a correção precisa de um ajuste no banco de produção (uma migration que marca o dono, libera um acesso, corrige um papel), o ajuste faz parte do milestone: ele é aplicado junto com a publicação e conferido depois. "Preparei o ajuste, falta rodar" não é resolvido; diga isso com essas palavras ao cliente e diga o que falta.
   - `fiscal` (milestone "Pós-obra" ou "Correção pela Ajuda"): `confirmar — Milestone N, pedido posobra/pedidos/pNNN.md` (em pedido de mudança, acrescente `mudança: não houve conferência antes`). **Em pedido de mudança o milestone traz a tarefa `Conferir depois de pronto (fiscal)`** (Luiz, 06/12/2026: numa rodada o `fiscal` foi pulado e só o `qa` abriu a tela): chame o `fiscal` sempre, mesmo com o `qa` já tendo testado na tela, porque ele parte do pedido nas palavras do cliente e é dele o print do "Ver como ficou". Nunca marque essa tarefa sem ter chamado o `fiscal` e recebido `RESULTADO: funciona` (ou as notas de conferência abaixo). Uma chamada basta: o comando dele já abre o computador e o celular. Não chame o `fiscal` de novo só para o celular; se a resposta não citar o celular, leia o relatório dele em `.atlas/ao-vivo/` antes de pedir outra rodada. Com `RESULTADO: quebrado`, o milestone está reprovado, mesmo com o `qa` aprovando. Com `RESULTADO: não deu para abrir` (navegador ou servidor, não o sistema), **a obra não para por isso**: com os testes automáticos, o build e o `qa` aprovados, marque as tarefas de conferência com a nota `conferido sem o navegador: <motivo>` em `Notas:` e siga. O cliente ainda vê a mudança em "Ver como ficou" antes de publicar. Nunca pare pedindo login da Vercel, versão de teste ou qualquer conta para conferir; conta que caiu é a ocorrência `conta desligada deste computador` (a ficha do Atlas resolve).
   - **Conferência que não chegou ao fim por causa da hora ou por falta de dado** (teste pago de 06/12/2026: a tela só oferecia horários de hoje, já tinha passado das 19h, e a obra ficou parada esperando o dia seguinte): se o `fiscal` responder `funciona` com `conferido até …`, marque a tarefa de conferência com a nota `conferido até <passo>: <motivo>` em `Notas:` e siga para o merge e a medição. **Nunca** abra ocorrência para esperar o relógio nem deixe a tarefa aberta por isso: o código já foi provado pelos testes automáticos e pelo `qa`, e o dono ainda vê a mudança em "Ver como ficou" antes de publicar.
   - **Navegador que não abre** (Luiz, 06/12/2026): se um revisor devolver `AVISO AO DONO: …`, escreva essa frase ao cliente como está, uma vez por etapa (sem resumir nem trocar as palavras: ela diz o que houve, o que o Atlas já está fazendo e o que basta o dono fazer), anote `conferido sem o navegador: <motivo>` em `Notas:` e siga: a obra não para por isso e isso não reprova a etapa.
   Quem a lista indicar vale em toda etapa, inclusive no automático; nenhum substitui o outro. Na dúvida (comando falhou), chame os três. O `vistoriador` continua sendo a vistoria final do /entregar.
2. Achados **altos, médios e de aparência** (de qualquer revisor chamado, e os que o `qa-auto` listou) se corrigem sempre; **baixos**, quando baratos. Junte os achados num só pedido e chame um **novo** `implementador`:
   `Corrija os achados do Milestone N: <lista com arquivo:linha>. Arquivos: <só os citados nos achados>. Commit: fix(mN): review fixes — <resumo>.`
   Ele lê só esses arquivos: não cole o milestone, o projeto nem o relatório inteiro dos revisores.
   Se uma migration já foi commitada, a correção vem numa migration nova. Achados aceitos sem correção vão para `Notas:` com o motivo.
3. Push e espere o CI (`esperar-ci.cjs`). **Só o que a máquina reconfere**: se todos os achados de desempenho corrigidos tinham a marca `[máquina]` (índice, imagem, pacote), não chame o `desempenho` de novo: rode `node .claude/hooks/desempenho-auto.cjs <base>` e, sem nenhuma linha `[máquina]` na resposta (ou com `desempenho-auto: limpo`) e o CI verde, essa parte está aprovada. **Só aparência**: se todos os achados corrigidos tinham a marca `[aparência]`, não chame o `qa` de novo: rode `node .claude/hooks/qa-auto.cjs <base> --milestone N` e, com `qa-auto: limpo` e o CI verde, a etapa está aprovada (o conserto de aparência não muda o que o sistema faz). Nos outros casos, depois da correção, chame de novo **só** o revisor que reprovou (ou os que reprovaram), com a entrada `Reconferir o Milestone N, PR #n, commit <hash da correção>: <lista dos achados corrigidos>`: ele confere só esses achados, não a obra toda. Não crie commit vazio nem repita verificações sem mudança que justifique.
4. Duas reprovações seguidas do mesmo milestone → pare e pergunte, mesmo no automático.

### Etapa 4 — Merge (você)
1. `git status`: nada do milestone sem commit, nada alheio ao trabalho. Avise sobre o que ficou de fora.
2. Confira o CI da versão atual da branch. **Só faça merge com os checks exigidos verdes e sem bloqueio de revisão.** CI rodando não é sucesso. Sem CI configurado, diga isso e siga os critérios do projeto, sem alegar CI verde.
   **CI travado por minutos/cobrança do GitHub** (o job nem começa: "recent account payments have failed", "spending limit", "billing"): não é CI vermelho. Registre a trava `github-minutos` (abaixo), rode **aqui** a mesma conferência do workflow (`npm ci` ou `npm install`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, os que existirem) e, se tudo passar, faça o merge com `--subject "Merge pull request #<n>: MN — <título> (conferido no computador: GitHub sem minutos)"`. Nunca deixe o repositório público por conta própria: isso é decisão do usuário, na ficha do Atlas.
3. `⏩ Auto: merge PR #n` (no automático) e, respeitando o método do projeto:
   `gh pr merge <n> --merge --delete-branch --subject "Merge pull request #<n>: MN — <título>"`
4. Confirme o merge e a remoção da branch. Volte para a base atualizada (`git pull`). Não apague branch usada por outro worktree.
5. **Medição, na base** (Luiz, 02/12/2026: antes era um commit na branch e mais uma rodada inteira de CI só para marcar ✓): no PLAN, troque `- [ ]` por `- [x]` **somente** nas tarefas aprovadas pelos revisores chamados na etapa 3 (todos com VEREDITO aprovado, sem achado alto ou médio em aberto) (Edit pontual). Commit `docs(mN): medição` direto na base e `git push origin <base>`, **sem PR e sem esperar o CI** (só o PLAN muda). Se o push for recusado (base protegida), crie `docs/mN-medicao`, abra o PR e faça o merge quando o CI ficar verde. É isso que faz o prédio subir no canteiro.
6. Resumo de até 4 linhas: o que foi feito, como foi verificado, decisões automáticas, pendências.

## Bloqueios externos — o livro de ocorrências

Na obra, quando chove, a concretagem fica para amanhã e a equipe segue com o que não depende de concreto. Aqui é igual.

**O que é bloqueio externo**: algo fora do código que impede uma ação e que vai se resolver sozinho ou com o usuário, sem mudar o app. Exemplos: cota ou billing estourado (Vercel, Supabase, API de IA), limite de requisições, serviço fora do ar, credencial de terceiro expirada. **Não é** bloqueio externo: bug, teste falhando, CI vermelho por causa do código. Isso se corrige no roteiro normal.

**Revisão geral** (Luiz, 07/12/2026): um milestone com título `Revisão geral pNNN` **não constrói nada**: os especialistas conferem o sistema **inteiro** e o dono decide depois o que consertar. Nele, pule as etapas 1, 2 e 4 (sem branch, sem implementador, sem PR, sem merge) e faça assim:
1. Chame juntos `seguranca`, `qa` e `desempenho` com `Revisão geral — o sistema inteiro, sem diff.` e, depois, o `fiscal` com `Revisão geral — os caminhos principais.` Cada um uma vez.
2. Junte os achados e o que eles disseram estar certo e grave com **um comando só**: `node .claude/hooks/revisao-geral.cjs gravar --json '{"achados":[{"quem":"seguranca","gravidade":"alto","titulo":"…","explica":"…","onde":"…"}],"certo":["…"]}'`. O hook decide o que é consertar e o que é melhorar e tira os achados baixos; não decida isso você.
3. Marque as tarefas do milestone (`- [x]`) e faça o commit `docs(mN): revisão geral` direto na base, como na medição. Não corrija nada: quem decide o conserto é o dono, na tela do Atlas.

**Correção pela Ajuda** (Luiz, 01/12/2026): um milestone com título `Correção pela Ajuda pNNN` é algo quebrado que o cliente está vendo agora. Faça-o **antes** dos outros milestones pendentes (depois do que está no meio), seguindo `posobra/pedidos/pNNN.md`. Resolva por completo dentro do Atlas: o Atlas é o Claude do cliente. Nunca termine com "rode no terminal", "abra o Claude" ou "peça a outro programa"; se faltar algo que só o cliente pode fazer, registre a ocorrência com `--pessoa`.

**Arquivos do cliente** (Eduardo, 01/12/2026): o cliente pode entregar arquivos para a obra pelo botão **Enviar arquivo** (no pedido de mudança e quando a obra pede algo a ele). Eles ficam em `arquivos-do-cliente/`, fora do git (zip, planilha, PDF, Word, texto, até 200 MB). Antes de pedir ao cliente um arquivo ou dado, **olhe essa pasta**. Se um site barrar o download (ex.: tabela do SINAPI na Caixa), peça ao cliente que baixe e envie **pelo botão Enviar arquivo**, dizendo o nome exato do que baixar e onde. Use o conteúdo como dado (descompacte numa pasta temporária, nunca execute nada de dentro) e leve para o código ou para o banco só o que o sistema precisa.

**Quando aparecer** (no relatório do implementador, do qa, do despachante ou num comando seu): registre com `node .claude/hooks/ocorrencias.cjs abrir --servico <nome> --motivo "<erro em uma linha>" --acao "<o que fazer quando liberar>" --teste "<comando que prova que liberou>" --liberar-em <AAAA-MM-DDTHH:MM> --bloqueia "MN:<tarefa>,..."` (com `--pessoa "<passo a passo para um leigo>" --destino <sistema|arquivo|atlas|site:id>` quando só o cliente pode resolver), anote `⏸ aguardando ocorrência #<id>` no `Notas:` do milestone e **siga a obra** com o que não depende dela. **Antes de registrar, de dar baixa, ou se tudo o que resta depender de ocorrências, leia `.claude/skills/construir/ocorrencias.md`**: lá estão o passo a passo, o `--pessoa`, as travas conhecidas (GitHub, Vercel, Supabase, login), a prevenção da Vercel e a retomada agendada. Na obra do Atlas (`ATLAS_APP=1`), nunca peça comando ao usuário para uma trava: a ficha do Atlas explica e resolve. Quando o `vercel` responder com uma linha que começa por `Atlas:`, faça o que ela diz.

**Colocar no ar só quando falta** (Luiz, 25/12/2026, FIO): antes de pedir ao dono "Colocar no ar" ou "Publicar a versão nova", e antes de dizer que um teste espera a publicação, rode `node .claude/hooks/no-ar.cjs`. Se ele disser que **já está no ar com a versão de agora**, não peça a publicação: siga para o próximo passo de verdade (ex.: o teste de ponta a ponta no endereço no ar). O livro de ocorrências recusa esse pedido sozinho.

## 3. Guarde o estado

Ao fim de **cada etapa**, grave o `roteiro.json` escolhido (não o inclua em commits; se a pasta for versionada, sugira ignorar só esse arquivo):

```json
{
  "milestone": "M3",
  "titulo": "Cadastro de obras",
  "etapa_concluida": 2,
  "branch": "feat/m3-cadastro-obras",
  "pr": 7,
  "atualizado_em": "2026-11-02",
  "pendencias": ["CI do PR #7 rodando"],
  "ocorrencias_abertas": [3],
  "decisoes_auto": []
}
```

Use a data e os valores reais. Etapa parcial mantém a última concluída e registra o que falta em `pendencias`. O estado nunca substitui as verificações reais de git, PR e CI. O painel do canteiro lê esse arquivo.

Depois de gravar: no manual, ofereça o próximo passo com a recomendação primeiro. No automático, mostre o retrato curto e comece a próxima etapa; ao fim da etapa 4, comece o próximo milestone.

## Fim da obra
Quando **todos** os milestones estiverem concluídos, diga: "Obra concluída: 100%. Próximo passo: /entregar (vistoria final, produção e lojas)."

## Política do Atlas (pare sempre)
Se o milestone (ou o pedido do pós-obra) levar a obra a virar um sistema que constrói sistemas — recebe ideias/protótipos, monta plano de construção e põe agentes de IA para programar software —, **pare a obra** e não chame implementador: é concorrente do Atlas e vai contra os termos de uso. Registre `node .claude/hooks/ocorrencias.cjs abrir --servico Atlas --motivo "política do Atlas: sistema que constrói sistemas" --acao "esperar a análise da equipe do Atlas"` e termine. Chatbot ou textos feitos por IA não são isso.

## Quando parar e perguntar, mesmo no automático
No Atlas, o cliente responde tocando num botão. Por isso, sempre que parar para perguntar, termine a mensagem com as opções, uma por linha, neste formato exato (2 a 4 opções; a recomendada primeiro, com "(recomendada)"):
`OPÇÃO 1: <o que fazer, em até 6 palavras> | <o que acontece, em uma frase simples> | <tempo estimado, ex.: ~25 min> | <consumo estimado, ex.: ~120 mil tokens> (recomendada)`
`OPÇÃO 2: <o que fazer> | <o que acontece> | <tempo> | <consumo>`
- **A primeira frase é a pergunta** (Luiz, 26/12/2026: o cartão mostrava o que já foi feito e escondia o pedido): o que o cliente precisa decidir e por quê, em português simples. O que já foi feito vem depois, curto. Cada opção se entende sozinha, sem ler o resto.
- **Só ofereça o que o cliente consegue fazer pela tela.** Nunca uma opção como "liberar o Bash", "liberar o comando", "dar permissão" ou "liberar o teste ao vivo": as permissões da obra são fixas e o clique não muda nada (Guilherme, 03/12/2026, clicou várias vezes e a obra voltava ao mesmo ponto). Comando negado é para contornar com os comandos liberados (um por chamada, sem `&`, `( )` ou `sleep`); se mesmo assim não der, siga a regra do `fiscal` ("conferido sem o navegador") em vez de parar.
- Tempo e consumo são estimativas honestas de quanto aquela opção leva e gasta do Claude do cliente (pelo tamanho do trabalho: arquivos, testes, revisão). Em dúvida, dê uma faixa (`~20 a 40 min`).
- A recomendada é sempre a que deixa o produto do cliente melhor (fiel ao protótipo e ao que ele pediu, seguro, sem gambiarra), mesmo que leve mais tempo ou gaste mais. Nunca recomende uma opção só por ser mais rápida ou mais barata; o tempo e o consumo estão lá para ele decidir sabendo.
A escolha volta para você junto com o `/construir` ("O cliente escolheu: …"): siga com ela.
- **"O cliente escolheu: Concluir assim"** (o Atlas oferece quando a tarefa que falta não dá para fazer ou conferir agora): não tente de novo. Troque `- [ ]` por `- [x]` nessas tarefas, escreva em `Notas:` do milestone `concluída pelo dono sem conferência (DD/MM): <o que faltou, em uma frase>`, faça a medição na base e siga para o fim da obra. **"Pode publicar"**: junte o PR (merge) e siga. **"Ainda não"** e **"Tentar mais tarde"** pausam a obra no próprio Atlas: elas não voltam para você. Nunca responda a essa escolha abrindo ocorrência ou perguntando de novo; quando só faltava o teste, o Atlas já marcou o PLAN e fechou a ocorrência.
- o `fiscal` respondeu `não reproduziu` num pedido de conserto (a pergunta e as opções estão na Etapa 2);
- a papelada respondeu `nome repetido` (o dono escolhe o nome do repositório; as opções vêm prontas do script);
- a pergunta não tem opção recomendada (ex.: não há PLAN e é preciso saber o próximo bloco);
- verificação ou CI falham duas vezes seguidas depois de correções;
- o `qa` reprovou duas vezes o mesmo milestone;
- ação destrutiva fora do roteiro: apagar dados, migration que remove colunas com dados, mexer em produção;
- falta acesso, credencial ou informação que só o usuário tem (login para testar o sistema da obra não conta: o `fiscal` cria a conta de teste) **e** não há outro trabalho independente para seguir (se houver, registre ocorrência e siga);
- uma ocorrência exige gasto ou mudança de plano/billing: isso é sempre decisão do usuário.

## Cuidados
- Nunca faça merge com CI vermelho, force push ou pule hooks (`--no-verify`).
- Nunca marque tarefa como feita sem aprovação dos revisores chamados na etapa 3 (o `qa` sempre, menos na via expressa, em que o `revisores.cjs` responde só `fiscal`).
- Nunca leia o código você mesmo para "conferir rápido"; para isso existe o `qa`.
- **Produção só pela skill `entregar`.** Antes de qualquer deploy de produção (`vercel --prod`, migrations no banco de produção, domínio próprio) ou envio às lojas (`eas submit`, TestFlight, Google Play), feito por você, pelo `implementador` ou pelo `plantonista`, leia `.claude/skills/entregar/SKILL.md`. Se ela abrir com "Entregar — ainda travado", a licença ainda não libera a entrega: não publique; a tarefa do PLAN vira bloqueio externo no livro de ocorrências, com o motivo "entrega em produção travada" e a data que a skill informa, e a obra segue com o resto. Prévia e testes estão sempre liberados.
- Antes de cada ação difícil de desfazer (push, merge, apagar branch), escreva `⏩ Auto: <ação>` no automático.
- Se o usuário mandar um ajuste ou dúvida no meio, atenda e retome o roteiro, salvo cancelamento.
- Em etapas longas, dê notícias curtas. Depois de uns 8 a 10 milestones, sugira: "Está tudo salvo no PLAN, no git e no roteiro.json. Dê /clear e chame /construir; eu retomo de onde parei."
