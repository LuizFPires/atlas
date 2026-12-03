---
name: lgpd-basico
description: Capacidade das obras do cliente - o básico da LGPD no app (consentimento claro, política de privacidade, dados mínimos, exclusão de conta). Use quando a obra tiver cadastro ou coletar qualquer dado de pessoa, antes da vistoria final, ou quando alguém falar em "LGPD", "privacidade", "termos" ou "apagar minha conta".
---

# LGPD básico

Em palavras simples: pedir só o que precisa, avisar para que serve, deixar a pessoa dizer sim ou não, e apagar quando ela pedir.

Não é parecer jurídico. A política e os termos são rascunhos para o cliente mostrar a um advogado dele.

## Passos
1. **Dados mínimos**: liste cada campo que o app pede e para que serve. Campo sem motivo sai.
2. **Consentimento**: no cadastro, caixa para marcar (nunca já marcada) com link para a política e os termos. Guarde quando e o que a pessoa aceitou (data, versão do texto).
3. **Política de privacidade e termos**: crie páginas no app a partir dos modelos de `docs/legal/` (se a obra não tiver, escreva do zero, curto e simples), com o nome do negócio do cliente e o contato dele.
   - **Na obra do Atlas** (`ATLAS_APP=1`): o contato do controlador e o canal para a pessoa pedir os dados ou a exclusão é o e-mail do dono, que vem no ambiente (`printenv ATLAS_EMAIL_DONO`). O nome é o nome do negócio (o da obra). Pequeno negócio não precisa indicar encarregado (Resolução CD/ANPD nº 2/2022), mas precisa de um canal: use o mesmo e-mail. Não peça nem invente CPF/CNPJ.
   - **Nunca** publique texto de preencher (`[e-mail]`, `[CPF/CNPJ]`, "preencher", "XXX"): a vistoria reprova e o cliente não tem como completar. Sem `ATLAS_EMAIL_DONO`, a página indica a Ajuda do sistema (ou a tela de contato do app) como o canal.
4. **Exclusão de conta**: botão dentro do app que apaga a conta e os dados da pessoa (a Apple exige quando há cadastro). Confirme antes de apagar.
5. **Pedir os próprios dados**: forma simples de baixar o que o app guarda sobre ela.
6. **Cookies/analytics**: aviso e escolha, só se o app usar.
7. **Lojas**: a mesma lista alimenta os formulários de privacidade das lojas (o `corretor` usa `store/privacidade.md`).
8. O `vistoriador` confere tudo isto antes do lançamento.

## Nunca
Coletar dado "para o caso de precisar". Compartilhar dado pessoal sem avisar. Prometer atendimento humano no texto: o suporte é a Ajuda do Atlas.
