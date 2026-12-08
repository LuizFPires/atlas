---
name: pagamento-cliente
description: Capacidade das obras do cliente - cobrança online (Pix e cartão) sempre na conta do próprio cliente, no gateway dele, nunca passando pelo Atlas nem pelo Luiz. Use quando a obra precisar vender, cobrar sinal, assinatura ou "pagamento online".
---

# Pagamento na conta do cliente

Em palavras simples: o dinheiro da venda cai direto na conta do dono do negócio, como numa maquininha dele. O Atlas nunca toca nesse dinheiro.

**Regra que não muda:** pagamento e assinatura são sempre do cliente (gateway dele). Nada passa pelo Luiz nem pelo Atlas.

## Passos
1. Pergunte ao cliente qual gateway ele já usa ou quer usar (Stripe, Mercado Pago, Asaas...). Sugira um só; a conta é aberta por ele, no nome dele (CPF/CNPJ dele).
2. Ensine a criar a conta em passos curtos (skill `entregar` e Ajuda do Atlas ajudam). O Atlas não abre conta nem digita dado do cliente.
3. As chaves do gateway são do cliente: ficam em variável de ambiente do servidor dele (Supabase/Vercel do cliente), nunca em arquivo, repositório, log ou código de front. No front vai só a chave pública.
4. A cobrança é criada por função no servidor; o app só recebe o link ou o QR do Pix.
5. A confirmação do pagamento vem pelo webhook do gateway, com assinatura conferida. Sem assinatura válida, ignora.
6. Guarde só o necessário: id da cobrança, valor, situação. Nunca número de cartão.
7. Teste no ambiente de testes (sandbox) do gateway; só depois liga o modo de verdade, com o ok do cliente.
8. Reembolso e cancelamento: tela simples, regra escrita na política do negócio.

## Contrato com o Atlas (não mude os nomes)
O Atlas liga a conta do cliente e põe no ar; a obra segue estes nomes para tudo se encaixar:
- **A chave não é sua para pedir.** O cliente liga a conta (Asaas ou Stripe) em "Contas" do Atlas; no "Colocar no ar" o Atlas grava nos segredos das funções do Supabase do cliente: `PAGAMENTO_GATEWAY` (`asaas` ou `stripe`), `PAGAMENTO_MODO` (`teste` ou `real`), `PAGAMENTO_CHAVE` (a chave secreta) e `PAGAMENTO_WEBHOOK_SEGREDO`. Leia só com `Deno.env.get(...)`, só no servidor.
- **Asaas:** API em `https://api.asaas.com/v3` (modo real) ou `https://api-sandbox.asaas.com/v3` (modo teste), cabeçalho `access_token`. **Stripe:** `https://api.stripe.com/v1`, `Authorization: Bearer`. Escolha pelo `PAGAMENTO_GATEWAY`; a obra funciona com os dois.
- **Cobrar:** função `supabase/functions/pagamento-cobrar` (com login de quem compra) cria a cobrança e devolve só o link ou o QR do Pix.
- **Confirmar:** função `supabase/functions/pagamento-webhook`, com `verify_jwt = false` em `supabase/config.toml` (`[functions.pagamento-webhook]`): o Atlas cadastra o endereço dela no gateway. Confira SEMPRE: Stripe pela assinatura (`stripe-signature`, com `PAGAMENTO_WEBHOOK_SEGREDO`); Asaas pelo cabeçalho `asaas-access-token` igual a `PAGAMENTO_WEBHOOK_SEGREDO`. Sem conferir, responda 401 e não mude nada. Repetição do mesmo evento não pode cobrar nem liberar duas vezes.
- **Tabela `pagamentos`:** id da cobrança no gateway, valor em centavos, situação (`pendente`, `pago`, `vencido`, `devolvido`), quem pagou e quando. Nunca número de cartão.
- Em `PAGAMENTO_MODO = teste` mostre "Pagamento de teste" na tela de pagar.
- **Começa sem cobrança (Luiz, 08/12/2026).** Todo sistema vai ao ar primeiro grátis, para o dono testar com a equipe; a cobrança se liga depois. Sem `PAGAMENTO_GATEWAY` nos segredos, a obra funciona LIBERADA para todos: nada de tela de pagar, de bloqueio por falta de pagamento nem de aviso de vencido (no máximo um selo discreto "Sem cobrança por enquanto" na área do dono). Quando os segredos aparecerem (o dono ligou a cobrança e colocou no ar de novo), a regra de pagar passa a valer, para quem entrar dali em diante e para os de antes, com a tolerância do plano. Escreva isso como regra fixa no código (uma função só, ex.: `cobrancaLigada()`), com teste dos dois casos.

## Nunca
Usar uma conta do Atlas ou do Luiz para receber. Guardar chave secreta em arquivo. Ligar cobrança real sem o cliente ter visto o teste.
