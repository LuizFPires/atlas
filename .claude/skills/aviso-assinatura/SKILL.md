---
name: aviso-assinatura
description: Capacidade obrigatória das obras do cliente - o aviso da assinatura do Atlas na área do dono (regra B). Use em toda obra que tem área do dono, painel do dono ou tela de administração, e sempre que aparecerem as variáveis VITE_ATLAS_OBRA e VITE_ATLAS_API.
---

# Aviso da assinatura do Atlas (regra B)

Em palavras simples: se o dono parar de pagar o Atlas, o sistema dele **continua funcionando para os clientes dele**. Só a área do dono ganha um aviso fixo e, depois de 30 dias, fica só para consulta. Ninguém de fora é prejudicado.

## Passos
1. No `.env.example`, acrescente as duas variáveis (só os nomes, sem valor): `VITE_ATLAS_OBRA=` e `VITE_ATLAS_API=`. O "Colocar no ar" do Atlas grava os valores na Vercel; não são segredo.
2. Crie um módulo `src/atlas/assinatura.ts` com uma função `lerAssinaturaAtlas()` que:
   - sem as duas variáveis, devolve `{ ativa: true, limitar: false }` (desenvolvimento e testes);
   - faz `POST {VITE_ATLAS_API}/obras/assinatura` com `{ "chave": VITE_ATLAS_OBRA }` e lê `{ ativa, limitar, parada_desde }`;
   - guarda a resposta por 15 minutos (memória da aba) para não perguntar a cada tela;
   - em qualquer erro de rede ou resposta estranha, devolve `{ ativa: true, limitar: false }`. **Nunca trava por engano.**
3. Na área do dono (só nela), mostre no topo, sempre visível, quando `ativa` for `false`:
   "A assinatura do Atlas deste sistema parou. Seus clientes continuam usando normalmente. Para voltar a receber melhorias e liberar tudo, renove em atlas-ia.app.br."
   Com `limitar: true`, acrescente: "Desde [data de parada_desde + 30 dias], a área do dono está só para consulta."
4. Com `limitar: true`, a área do dono fica **só para consulta**: o dono vê os dados e pode exportar, mas não muda configurações, preços, textos nem cadastros do negócio. Desabilite esses botões com a frase acima por perto.
5. **Nunca** mostre o aviso nem bloqueie nada nas telas dos clientes do dono (agenda, compra, pedido, login dos clientes). Eles não têm nada a ver com isso.
6. Teste: com as variáveis ausentes (nada muda); com uma resposta falsa `ativa: false` (aviso no topo da área do dono, telas dos clientes iguais); com `limitar: true` (área do dono só leitura); com a rede fora (nada muda).

## Nunca
Parar o sistema inteiro, mostrar o aviso para os clientes do dono, mandar dado pessoal na pergunta ao Atlas ou guardar a chave em outro lugar que não a variável.
