# Serviços de fora: avisar, guiar, guardar a chave e testar

Origem: ATLAS-PROMPT-SERVICOS-EXTERNOS.md (Luiz, 26/12/2026 20h21) e o documento de 25/12 sobre travar em serviços de terceiros.
Protótipo: https://claude.ai/artifact/56bphfE7qyNwsocea1AfMM (esperando a aprovação do Luiz). Nada disto está construído.

## O que já existe e será reaproveitado
- Entendimento do pedido (posobra.cjs `perguntarPlano`): já devolve `contasNovas`, hoje só `fly`.
- Avisos "Com você" e ocorrências (ocorrencias.cjs), inclusive campo para colar chave, hoje guardada só no cofre do computador.
- Receita de pagamento (receita-ocorrencia.cjs): reconhece por regra fixa, confere o formato e faz o resto. Serve de modelo.
- Gravação de segredos no Supabase da obra (`POST /v1/projects/<ref>/secrets`, em avisos.cjs e pagamento-obra.cjs).
- Chave pelo celular trancada para o computador (fluxo das contas), Ajuda com print, "Colocar no ar".

## Regras
- A chave nunca passa pelo servidor do Atlas aberta, nem vai para arquivo, log, diário ou conversa. Depois de gravada, só os 4 últimos.
- O destino vem do registro da própria obra (ref). A tela não aceita escolher projeto; o projeto do Atlas é recusado no código.
- O catálogo é dado versionado (regra fixa). A IA só ajuda a reconhecer o serviço no pedido e a diagnosticar o print.
- Serviço já testado e funcionando nesta obra não incomoda o dono.
- Tudo também pelo celular, em português e inglês, campos vazios.

## Etapas
1. **Perceber e avisar.** Catálogo (Anthropic, OpenAI, Z-API clássica, Z-API Omni, Supabase, Vercel, Fly.io) com variantes, segredos, formato e preço. Detecção no pedido e, de novo, no código (nomes de segredo e endereços). Cartão com para quê, estimativa e 3 saídas. Teste: pedidos de exemplo → serviços; o caso do FIO mostra Anthropic antes de construir.
2. **Colar, guardar e testar a chave.** Campo no aviso (computador e celular), limpeza de espaços, formato, gravação no Supabase da obra e chamada mínima de teste. Mensagem própria para: sem saldo, incompleta, de outro serviço, apagada, teto, fora do ar. Teste: cada falha; recusa do projeto do Atlas; nenhum segredo em log.
3. **Guia passo a passo.** Um passo por vez com link, "Fiz" e "Não aparece isso para mim" (Ajuda pede o print antes de explicar, reconhece a variante e ajusta a obra). Documentação consultada antes; diferença registrada. Teste: conta Omni não recebe pedido de Client-Token; clássica recebe como opcional.
4. **Publicar com conferência.** Serviço sem teste ou falhando: aviso e confirmação explícita. Depois de publicar, prova real; só então "funcionando". Teste: saldo negativo pede confirmação.
5. **Serviços desta obra.** Situação, último teste, custo estimado, "testar de novo"; aviso no computador e no celular quando uma chamada real falha. Teste: 401, 403, saldo e limite viram aviso em português.

## Pontos a decidir na aprovação
- Ordem: a chave (2) vem antes do guia (3), porque sozinha ela já evita gravar no projeto errado. O pedido original sugeria o guia primeiro.
- Planos Max, Ultra e Team do Claude incluem crédito mensal de API: o guia oferece isso antes da compra de saldo.
- A estimativa em reais usa preço em dólar e câmbio: mostrar sempre como estimativa, com a premissa.
- Teste automático diário: a menor chamada possível, na conta do cliente.
