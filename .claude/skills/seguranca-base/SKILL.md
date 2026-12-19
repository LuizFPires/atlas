---
name: seguranca-base
description: Capacidade obrigatória das obras do cliente - as proteções de base contra ataque e vazamento de dados (tranca em toda tabela, regras de quem vê o quê, o que é público declarado com motivo, validação e limite de tentativas no servidor, proteções do navegador, pastas de arquivos privadas, limite/unicidade garantidos pelo banco contra corrida, webhook à prova de repetição). Use em TODA obra que guarda dados ou tem servidor, em toda etapa que cria tabela, função de servidor, formulário público, envio de arquivo ou vercel.json, e sempre que alguém falar em "segurança", "ataque", "invasão" ou "vazamento".
---

# Segurança de base

Em palavras simples: toda porta com tranca, cada pessoa com a sua chave, e uma lista escrita das portas que ficam abertas de propósito. O dono da obra não programa: ele confia que ninguém vai entrar onde não deve nem levar os dados dos clientes dele.

Vale em toda obra, sem o cliente pedir. Não é promessa de sistema impossível de invadir: é o conjunto de proteções que o Atlas confere por máquina (`node .claude/hooks/seguranca-auto.cjs`) e que a vistoria final cobra antes de o sistema ir ao ar.

## Passos

1. **Tranca em toda tabela.** Toda tabela criada em `supabase/migrations` leva, na MESMA migration, `alter table <tabela> enable row level security;` e as regras (policies) de quem vê e muda cada linha. Tabela que só o servidor usa fica com a tranca ligada e sem regra nenhuma (só a `service_role` entra).
2. **A regra olha de quem é o dado.** Regra de leitura e de mudança compara com quem está logado (`auth.uid()`, a empresa dele ou o papel dele). `using (true)` e `with check (true)` só em tabela declarada no passo 3. Papel de dono e de equipe é conferido no banco ou no servidor, nunca só escondido na tela.
3. **O que é público fica escrito, com motivo.** Mantenha `docs/seguranca.json`. Tabela que todo mundo lê (vitrine, cardápio), formulário que gente de fora preenche e pasta de arquivos pública entram ali; o que não está ali é privado:
   ```json
   {"publico":[{"tabela":"produtos","quem":"todos","pode":["ler"],"motivo":"vitrine do site"},
               {"tabela":"contatos_site","quem":"todos","pode":["criar"],"motivo":"formulário de contato"},
               {"tabela":"avisos","quem":"logados","pode":["ler"],"motivo":"a equipe inteira lê o mural"}],
    "arquivos_publicos":[{"pasta":"fotos-produtos","motivo":"fotos da vitrine"}]}
   ```
   `quem`: `todos` (até quem não entrou) ou `logados`. `pode`: `ler`, `criar`, `mudar`, `apagar`. Sem `motivo` a linha não vale. **Nunca** declare público dado de pessoa (nome, e-mail, telefone, CPF, endereço, pagamento) nem `mudar`/`apagar` para `todos`. Não declare só para a conferência passar: a vistoria lê cada motivo.
4. **Visão (view) não fura a tranca.** Toda `create view` leva `with (security_invoker = true)`. Função `security definer` só quando precisa, com `set search_path = ''` e conferindo quem chamou.
5. **Validação no servidor.** Tudo o que vem de fora (formulário, endereço, corpo do pedido) é conferido na função do servidor ou no banco (tipo, tamanho, formato, `check` e `not null`), mesmo que a tela já confira. Valor, preço, desconto e situação de pagamento nunca vêm do navegador. SQL sempre com parâmetros, nunca montado com texto do usuário. Texto do usuário nunca entra na página como HTML (`dangerouslySetInnerHTML`, `innerHTML`).
6. **Limite de tentativas.** Formulário público, código de acesso, convite e qualquer função que gente de fora chama têm limite por pessoa e por tempo no servidor (ex.: 5 tentativas em 10 minutos por endereço de rede e por e-mail). Use uma tabela só do servidor (tranca ligada, sem regra) para contar. O login do Supabase Auth já tem limite próprio: não monte login caseiro (skill `login-usuarios`).
7. **Segredo só no servidor.** `service_role`, chave de pagamento e qualquer senha ficam em variável do servidor (segredos das funções do Supabase ou da Vercel). Nunca em arquivo, no repositório, em log, em mensagem de erro ou em variável que vai para o navegador (`VITE_*`, `NEXT_PUBLIC_*`, `EXPO_PUBLIC_*`). Mensagem de erro para o usuário não mostra detalhe técnico nem diz se um e-mail existe. Comparação de segredo (token, código de acesso, assinatura de webhook) feita em **tempo constante** — comparar os hashes ou uma função que percorre tudo sempre; nunca `===`/`==`, que vaza o tempo e deixa adivinhar caractere a caractere.
8. **Pasta de arquivos privada.** Bucket do Supabase Storage nasce privado, com regra por dono; o app mostra o arquivo por endereço assinado de vida curta (minutos). Pública só a pasta declarada no passo 3. Envio de arquivo confere tipo e tamanho no servidor.
9. **Proteções do navegador.** O `vercel.json` manda em todas as páginas (`"source": "/(.*)"`) os cabeçalhos:
   - `Content-Security-Policy`: comece por `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'` e acrescente só os endereços que o app usa de verdade (pagamento, mapas, fontes).
   - `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `Permissions-Policy` desligando o que o app não usa (câmera, microfone, localização).
   Depois de mexer, abra o sistema com `node .claude/hooks/ao-vivo.cjs`: se a proteção bloquear algo que o app precisa, o erro aparece ali. Ajuste a lista, não tire a proteção.
10. **Função do servidor confere quem chama.** Toda função em `supabase/functions` lê o usuário do token (`auth.getUser`) e confere se o dado pedido é dele antes de usar a `service_role`. Só fica sem login (`verify_jwt = false`) o que é mesmo de fora: aviso de pagamento (com assinatura conferida e à prova de repetição, passo 12) e formulário público (com o limite do passo 6). CORS só para o endereço do próprio app.
11. **Confira por máquina antes de entregar a etapa.** Rode `node .claude/hooks/seguranca-auto.cjs` e corrija tudo o que vier em `bloqueia`. Teste automatizado para cada regra de acesso nova: uma pessoa NÃO consegue ler nem mudar o dado de outra.
12. **Limite, unicidade e repetição garantidos pelo banco.** Onde existe um **limite** (cota de plano, estoque, saldo) ou algo que tem de ser **único** (um cadastro por e-mail, um voto por pessoa, um resgate por cupom, um processamento por aviso de pagamento), a garantia fica no banco — não na ordem "lê, decide, grava" do código. Duas chamadas no mesmo instante passam as duas por essa ordem e furam o limite. Construa com: índice único (`unique`), restrição (`check`), trava da transação (`pg_advisory_xact_lock`) ou uma função no banco que **confere e grava de uma vez** (atômica). Webhook à prova de repetição: guarde o id do evento com chave única e, se já existe, não processe de novo. Regra geral: se "contou, viu que cabe, inseriu" pode rodar duas vezes ao mesmo tempo, mova a garantia para o banco.

## Verificação em duas etapas (só quando pedirem)
Para o dono de sistema com dado delicado (saúde, dinheiro, documentos), ofereça a verificação em duas etapas do Supabase Auth (aplicativo de códigos). Não ligue sozinho: é escolha do cliente.

## Nunca
Desligar a tranca "só para testar". Abrir tabela com `using (true)` sem declarar. Declarar público dado de pessoa. Guardar segredo em arquivo. Tirar a proteção do navegador porque deu erro, em vez de ajustar a lista. Garantir limite ou unicidade só no código ("lê-decide-grava"), sem trava no banco. Comparar segredo com `===`.
