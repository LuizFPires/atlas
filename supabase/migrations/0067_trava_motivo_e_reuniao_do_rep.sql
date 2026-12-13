-- Agenda do representante (Luiz, 13/12/2026, 12h48): tocar num horário abre a gaveta para marcar reunião ou travar com um motivo.
-- O motivo é só dele (o site nunca mostra). A reunião que ele marca usa a mesma tabela conversas_marcadas (sem tabela nova).
alter table representante_travas add column if not exists motivo text check (motivo is null or char_length(motivo) <= 60);
