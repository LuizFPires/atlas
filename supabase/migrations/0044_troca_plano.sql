-- M81 (Luiz, 30/11/2026): trocar de plano por dentro do Atlas.
-- Subir vale na hora (cobra só a diferença); descer vale no fim do ciclo pago. A troca agendada fica aqui até o dia:
-- {plano, ciclo, em, desligar: [ids de ativações que o dono escolheu desligar no dia], agenda_ref: id da agenda no gateway}.
alter table licencas add column if not exists troca_plano jsonb;
