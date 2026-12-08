---
name: login-usuarios
description: Capacidade das obras do cliente - entrada (login) para os usuários finais do app, com Supabase Auth, cada pessoa vendo só o que é dela. Use quando a obra precisar de cadastro, entrada com e-mail ou Google, "área do cliente", perfis (dono, funcionário, cliente) ou "esqueci a senha".
---

# Login dos usuários do app

Em palavras simples: é a portaria do prédio. Cada pessoa entra com a sua chave e só abre a porta do próprio apartamento.

Esta capacidade vale para o app que o Atlas constrói **para o cliente**. Usa o Supabase do próprio cliente (Supabase Auth). O Atlas não guarda senha de ninguém.

## Passos
1. Leia a SPEC da obra: quem entra (dono, equipe, cliente final) e o que cada um pode ver.
2. Entrada por senha ou por **código de 6 números no e-mail**; Google só se o cliente pedir. Mensagens de erro em português, sem termo técnico ("E-mail ou senha não conferem", nunca "401").
   **Nunca link no e-mail (Guilherme, 07/12/2026: "o link que chega por e-mail já nasce expirado").** Link de entrada ou de senha nova morre antes do clique: o antivírus do e-mail da empresa "clica" primeiro e gasta o link, e ele não abre em outro aparelho (pediu no computador, abriu no celular). Por isso, todo e-mail de entrada leva só um código:
   - Entrar sem senha: `supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: <só se o público se cadastra sozinho> } })` e, na tela seguinte, `supabase.auth.verifyOtp({ email, token, type: 'email' })`. Nunca passe `emailRedirectTo`.
   - Esqueci a senha: `supabase.auth.resetPasswordForEmail(email)` (sem `redirectTo`), depois `verifyOtp({ email, token, type: 'recovery' })`, e aí a tela "Crie uma senha nova" com `updateUser({ password })`.
   - Cadastro com confirmação de e-mail: `verifyOtp({ email, token, type: 'signup' })`.
   - Tela do código (protótipo aprovado pelo Luiz em 07/12/2026): "Digite o código", para quem foi ("Mandamos um código de 6 números para <e-mail>. Chega em até 1 minuto. Olhe também a caixa de spam."), 6 caixas (`inputMode="numeric"`, `autoComplete="one-time-code"`, aceita colar o código inteiro), "Mandar outro código" liberado depois de 60 segundos com o contador à vista, e "← Trocar e-mail". Código errado ou vencido: "Esse código não confere ou já venceu. Cada código vale 10 minutos e só o mais novo funciona." com o botão "Mandar outro código".
   - O texto do e-mail fica no Supabase do cliente: o Atlas troca sozinho, ao colocar no ar, para levar só o código (`{{ .Token }}`, 10 minutos). O app não precisa (e não deve) mexer nisso.
   - Teste automatizado: pedir o código chama `signInWithOtp`/`resetPasswordForEmail` sem endereço de volta; digitar (ou colar) os 6 números chama `verifyOtp` com o `type` certo; código errado mostra a mensagem e o botão de mandar outro.
3. Tela de "esqueci a senha" e de sair da conta, sempre visíveis.
4. Perfis numa tabela `perfis` ligada ao usuário (`auth.users`), com o papel (`dono`, `equipe`, `cliente`).
   **Primeiro acesso do dono:** ao colocar no ar, o Atlas cria no Supabase Auth a conta do dono (e-mail confirmado, sem senha) com `app_metadata.papel = 'dono'`. O app precisa reconhecer isso sozinho: um gatilho em `auth.users` (insert e update) cria ou ajusta a linha em `perfis` com o papel vindo de `raw_app_meta_data->>'papel'` (só o servidor muda o `app_metadata`; **nunca** use `user_metadata`/`raw_user_meta_data` para dar papel, que o próprio usuário altera). Quem não tem papel no `app_metadata` entra como o papel mais restrito.
   **O dono sempre entra (Guilherme, 04/12/2026: o dono do sistema caiu em "Falta ativar o seu cadastro... peça ao dono" e ficou trancado para fora do próprio sistema).** Quatro regras, sem exceção:
   - O papel de quem manda em tudo tem `id` **`dono`**. Sempre com esse `id`, porque é ele que o Atlas grava na conta ao publicar. Se o negócio usa outros nomes (administrador, gestor, master), o `dono` é o nível mais alto e enxerga tudo o que eles enxergam; não crie um nível acima dele nem um segundo "dono" com outro `id`.
   - O dono nunca depende de outra pessoa nem de cadastro extra para entrar. Com `app_metadata.papel = 'dono'` e sem linha em nenhuma outra tabela (nem `perfis`, nem `funcionarios`, nem "acessos liberados"), ele chega ao painel dele no primeiro acesso: o gatilho cria o que faltar. Toda regra de "só entra quem foi liberado/ativado" começa por "exceto o dono".
   - Se o app já tem gente cadastrada e nenhuma conta com papel `dono` no banco no ar, isso é defeito do app, não do cliente: a migration que corrige marca o dono (o e-mail da conta que o Atlas criou) e vai junto com a correção.
   - A primeira tela que o dono vê depois de entrar (o painel dele) tem `data-atlas="painel-dono"` no elemento de fora da tela. É por essa marca que o Atlas confere, depois de publicar, que o dono entrou: ele entra no sistema no ar com uma conta de teste de dono e procura a marca. Sem ela, ou com um aviso de acesso no lugar, a publicação volta para correção.
   - Proibido tela sem saída. Uma tela de "aguardando liberação" (para os outros papéis) diga QUEM libera, em palavras simples ("Quem libera o seu acesso é o dono do sistema: <nome>"), e tenha pelo menos um botão que resolve: "Avisar quem libera" e "Sair e entrar com outra conta". Só um botão de voltar não serve. E essa tela nunca aparece para o dono.
   **Lista de papéis (obrigatória):** grave `docs/papeis.json` na obra com os papéis que o app tem, no formato `{"papeis":[{"id":"dono","nome":"Dono","descricao":"vê e muda tudo","interno":true},{"id":"equipe","nome":"Funcionário","descricao":"usa o dia a dia","interno":true},{"id":"cliente","nome":"Cliente","descricao":"marca horário","interno":false}]}`. O `id` é exatamente o valor de `app_metadata.papel` e da coluna `papel` em `perfis`. `nome` e `descricao` em português simples, uma linha. `interno: true` = gente da equipe, que o dono cadastra pela aba "Pessoas da equipe" do Atlas; `interno: false` = público que se cadastra sozinho. Sempre que mudar um papel no app, atualize este arquivo.
   **Pessoas da equipe pelo Atlas:** o Atlas cria cada pessoa da equipe direto no Supabase Auth (e-mail confirmado, `app_metadata.papel` da lista e uma senha inicial que o dono manda pelo WhatsApp), sem depender de e-mail chegar. Por isso o app **não** precisa de tela de convite por e-mail para a equipe.
   O dono cria a primeira senha no próprio Atlas (o Atlas grava direto na conta). "Esqueci minha senha" (por código, como no passo 2) continua obrigatório para a equipe e precisa funcionar também para quem nunca teve senha.
5. **Troca de senha no primeiro acesso (obrigatória).** Quando o Atlas cria uma pessoa com senha inicial (ou gera uma "Nova senha"), ele marca `app_metadata.trocar_senha = true`. O app precisa:
   - logo depois de entrar (e a cada vez que a sessão carregar), olhar `session.user.app_metadata.trocar_senha`; se for `true`, mostrar só a tela "Crie a sua senha" (senha nova duas vezes, 8 letras ou mais, botão de mostrar) e bloquear o resto do app até terminar;
   - salvar com `supabase.auth.updateUser({ password })` e depois chamar a função `concluir_troca_senha()` (abaixo) e `supabase.auth.refreshSession()` para a marca sumir;
   - ter esta função numa migration (o usuário não consegue mudar o próprio `app_metadata`, por isso ela é `security definer` e só mexe na marca de quem está logado):
     ```sql
     create or replace function public.concluir_troca_senha() returns void
     language sql security definer set search_path = '' as $$
       update auth.users set raw_app_meta_data = raw_app_meta_data - 'trocar_senha' where id = auth.uid();
     $$;
     revoke all on function public.concluir_troca_senha() from public, anon;
     grant execute on function public.concluir_troca_senha() to authenticated;
     ```
   - teste automatizado: com `trocar_senha = true` a tela de troca aparece e nada mais abre; depois de trocar, o app abre normal.
   Quem o Atlas tira o acesso fica bloqueado no Supabase Auth (o app não precisa fazer nada além de tratar "conta bloqueada" com uma mensagem em português: "Seu acesso foi encerrado. Fale com o dono do sistema.").
6. Em **toda** tabela com dados de pessoas, ligue `enable row level security` e crie as regras: cada pessoa lê e muda só o que é dela; o dono vê o do negócio dele.
7. Chave `service_role` nunca vai para o código do app (pastas de front, `VITE_*`, `EXPO_PUBLIC_*`). Só a chave pública (`anon`).
8. Teste: pessoa A não consegue ler o dado da pessoa B (teste automatizado, com dados de teste).
9. Entrar com a conta tem de ter ligação com a skill `lgpd-basico` (consentimento no cadastro e exclusão da conta).

## Nunca
Guardar senha ou token em arquivo, em log ou no repositório. Montar login "caseiro" sem o Supabase Auth. Mandar link de entrada ou de senha nova por e-mail (`emailRedirectTo`, `redirectTo` em `resetPasswordForEmail`, tela que lê `#access_token` ou `?code=` do endereço): é sempre código.
