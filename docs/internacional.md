# Vender o Atlas fora do Brasil: as barreiras (M31)

Mapa feito em 30/11/2026, depois das partes 1 a 4 do inglês. Para cada barreira: como está, o que falta e de quem é a decisão.
**Decisão do Luiz** = só ele decide. Também está nas Notas do M31 no PLAN.

## 1. Idioma e tom

- **Já em inglês:** página de vendas, compra, cadastro, e-mails de boas-vindas, código e mensalidade atrasada, o app do
  computador inteiro, o app do celular, as mensagens do processo principal e os avisos (Windows/Mac e celular).
- **Ainda em português:** tudo o que o **Claude escreve** — a Ajuda do Atlas, o "o que eu entendi" da ideia e da
  planilha, os nomes sugeridos, os laudos, o teste da ideia (pessoas, falas, relatório) e o próprio sistema que a obra
  constrói (as telas do protótipo saem em português do Brasil). É a Task 7: mandar o idioma da licença junto com cada
  pedido ao Claude ("responda em inglês americano"), e o protótipo e a obra nascerem em inglês.
- **Tom:** "amigo na mesa de restaurante" virou "friend at the table": frases curtas, sem jargão. Glossário usado no
  dicionário: obra → *project*, canteiro → *construction site*, notebook → *laptop*, cota → *quota*, Ajuda do Atlas →
  *Atlas Help*. Um nativo deve ler o dicionário (src/i18n/en/app.json) antes de abrir as vendas lá fora.
  **Decisão do Luiz:** quem faz essa revisão.

## 2. Suporte

- Continua sendo só a Ajuda do Atlas, sem atendimento humano (regra do produto). Hoje a Ajuda **responde em português**
  (item 1, Task 7). Com a Task 7 pronta, não há barreira nova.

## 3. Fuso e formato de data

- Os e-mails em inglês mostram a hora de Nova York (America/New_York).
- **No app, datas e horas ainda saem no formato brasileiro** (dia/mês, cerca de 64 lugares com 'pt-BR') e, em 17
  lugares, no horário de Brasília. Um americano lê 03/12 como 12 de março.
  **O que falta:** uma função única de data e hora que use o formato do idioma e o fuso do próprio computador. Posso
  fazer sozinho, sem decisão do Luiz.

## 4. Impostos e nota

- No Brasil, a venda para fora é exportação de serviço. Em geral não tem ISS nem PIS/COFINS quando o resultado é
  usado fora do país, mas a nota fiscal continua sendo emitida. As regras mudam com a reforma tributária (IBS/CBS a
  partir de 2026). **Decisão do Luiz, com o contador:** como emitir a nota da venda em dólar e quem emite.
- Nos EUA, um software vendido por assinatura pode ter *sales tax* em alguns estados. O Stripe Tax calcula isso, mas é
  pago à parte e exige cadastro em cada estado onde houver obrigação. **Decisão do Luiz, com o contador:** ligar o
  Stripe Tax agora ou só depois de um volume mínimo de vendas.
- (Não sou contador: os dois pontos acima são para levar a ele.)

## 5. Termos, privacidade e jurisdição

- Os textos em inglês existem (/en/terms, /en/license, /en/privacy), marcados como "em revisão jurídica; o original em
  português prevalece".
- **Decisão do Luiz, com o advogado:** revisar a versão em inglês, escolher a lei e o foro para quem compra de fora e
  decidir se a privacidade cobre as leis americanas (como a da Califórnia).

## 6. Dinheiro

- O Stripe já cobra em dólar (US$ 1.700 + US$ 70/mês). Asaas e Pix não aparecem para quem compra em inglês.
- **O painel do admin soma dólar como se fosse real.** Os pagamentos não guardam a moeda, então US$ 70 entra como
  R$ 70 no MRR e no fluxo de caixa. **O que falta:** separar as duas moedas no painel. Posso fazer sozinho.
  **Decisão do Luiz:** se quer também um total convertido, e com qual câmbio.
- O teste da ideia pergunta "quanto pagaria por mês" em reais. Isso entra na Task 7 (o idioma decide a moeda).

## 7. O que a obra cria para o cliente

- Banco de dados criado sempre em São Paulo (sa-east-1). Para um cliente nos EUA, o sistema fica mais lento.
  **O que falta:** criar o banco na Virgínia (us-east-1) quando a licença for em inglês. Posso fazer sozinho.
- A orientação de domínio fala do Registro.br, e os pagamentos dos clientes do cliente oferecem Asaas e Pix. Para quem
  compra em inglês, o certo é a Vercel para o domínio e o Stripe para os pagamentos. Entra com a Task 7.
- A skill de privacidade das obras é a LGPD. Para obras fora do Brasil, também entra com a Task 7.

## Ordem que eu sugiro

1. Datas e horas no formato do idioma (item 3), o painel do admin com as moedas separadas (item 6) e o banco nos EUA
   (item 7). Faço sozinho.
2. Task 7: o Claude falando inglês com quem comprou em inglês. Faço sozinho. É a maior parte.
3. Com o Luiz: revisão de um nativo, contador (nota e *sales tax*) e advogado (termos e foro).
