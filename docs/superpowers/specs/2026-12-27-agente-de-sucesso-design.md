# Agente de sucesso do cliente

Origem: Luiz, 27/12/2026 04h08 ("entender sozinho o que falta para o usuário concluir com sucesso seu projeto e passar esse passo a passo"). Protótipo aprovado às 04h20: https://claude.ai/artifact/XtcKbUP2v1kxsQZiM94jTC

## Por que
O FIO mostrava 100%, "no ar e funcionando", sem entender uma mensagem no WhatsApp. Vigia, momento da obra e Ajuda existem, mas nenhum olha para o objetivo.

## Regras
- "Funcionando" só depois de o dono testar no sistema no ar. No ar não é funcionando.
- Um botão em destaque. Parada com motivo próprio: o cartão dela manda; o topo só diz a frase.
- Trabalha escondido, resultado sempre à vista: cartão quando depende do dono, linha quando não.
- Publicar, gastar, apagar e colocar chave continuam com o clique do dono.
- O texto das mensagens dos clientes só é lido no teste que o dono mandar.
- Tudo também no celular e em inglês. A Ajuda continua respondendo quando perguntam.

## Jeitos considerados
- A. Claude olhando o tempo todo: mais atento, gasta mais do plano. **Escolhido pelo Luiz.**
- B. Regras fixas o tempo todo e Claude nos momentos-chave (vira a opção "Só quando algo acontece").
- C. Só melhorar a Ajuda: continua esperando a pergunta.

## Partes
1. Objetivo, prova e próximo passo por regra fixa (app/adaptadores/objetivo.cjs, src/app/caminho-obra.ts).
2. Claude: sugere o objetivo, confere, acha o motivo e monta o caminho. Medir o gasto no FIO antes de liberar para todos.
3. Avisos no celular e troca de caminho quando o teste falha.

## Parte 2, refeita com o caso do Igor (Luiz, 27/12/2026 19h51, aprovada às 20h14)
O Igor travou duas vezes fora da obra: na tela de ligar o GitHub e na de publicar. O agente passa a olhar todas as telas.
1. Percebe (src/app/sucesso/sinais.ts): regra fixa, de graça, o tempo todo.
2. Responde o que é certo sem Claude; o resto o Claude do cliente investiga (app/adaptadores/agente-sucesso.cjs), só lendo.
3. Fala primeiro (AgenteSucesso.tsx): o que houve, até 4 passos, um botão. "Não é isso" abre a conversa; "Agora não" cala a tela por 1 hora.
Limites: 24 olhadas do Claude por dia, uma por vez; 3 min entre avisos; o mesmo sinal na mesma tela só depois de 20 min.
Sem o Claude (fora da conta ou sem cota), valem só as certezas do Atlas.
