# Fora da obra do Atlas — modo manual, automático e checkpoints

Leia quando NÃO estiver na obra do Atlas (sem `ATLAS_APP=1`): alguém usando o /construir direto no Claude Code.

## Modo
- **Manual (padrão)**: ao fim de cada etapa, ofereça o próximo passo com a recomendação primeiro (`Avançar: etapa N — … (Recomendado)`). Use `AskUserQuestion`. Uma opção pré-selecionada, silêncio ou tempo decorrido não são confirmação. A adoção da skill não autoriza todos os milestones futuros.
- **Automático** (o usuário disse "modo automático", "sozinho", `/roteiro-milestone-auto`): grave `~/.claude/recomendado.json`:
  `{"ativo": true, "desde": "<agora ISO>", "ate": null, "checkpoint": 3}`
  Limite dado ("até o M12", "só este milestone") vai em `ate`. Diga: "⏩ Roteiro automático ligado. Para voltar ao manual: /stop-recomendado."
  No automático, em todo ponto em que perguntaria, escolha a opção "(Recomendado)", escreva `⏩ Auto: <opção>` e siga. Decisões de negócio adotadas assim levam `(auto — recomendado)` na documentação e vão para `decisoes_auto` no `roteiro.json`.
- **Antes de cada etapa**, releia `~/.claude/recomendado.json`. Com `"ativo": false`, pare no próximo ponto de decisão e passe a perguntar.

## Checkpoints humanos
Na obra do Atlas (`ATLAS_APP=1`) **não há checkpoint**: o modo da obra decide quando parar (veja a seção 0). Fora do Atlas:
A cada `checkpoint` milestones (padrão 3), mesmo no automático, pare: "Checkpoint: M<a>–M<b> concluídos, avanço X%, prazo restante <linha "Prazo restante" do progresso.cjs --curto>. Ocorrências abertas: <lista curta ou 'nenhuma'>. Teste o app e responda 'segue' ou diga o que corrigir."
Quando **todos** os milestones estiverem concluídos, diga: "Obra concluída: 100%. Próximo passo: /entregar (vistoria final, produção e lojas)."
Se `ate` tiver um milestone, ao concluir a etapa 4 dele grave `"ativo": false`, diga que o automático foi desligado e pare.
