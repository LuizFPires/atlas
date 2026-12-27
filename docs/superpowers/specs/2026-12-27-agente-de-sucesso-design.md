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
