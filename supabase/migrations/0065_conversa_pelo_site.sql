-- M92 parte 3 — Conversa marcada pelo site (Luiz, 13/12/2026).
-- Até 3 pessoas no mesmo horário, juntas na sala de vídeo do representante: sai a trava de uma conversa por horário.
drop index if exists conversas_marcadas_sem_choque;
alter table representantes add column if not exists sala_video text check (sala_video is null or char_length(sala_video) <= 300);
alter table conversas_marcadas
  add column if not exists token_hash text,
  add column if not exists lembrete_1d_em timestamptz,
  add column if not exists lembrete_1h_em timestamptz,
  -- Luiz, 13/12/2026: o Atlas é internacional. Idioma e fuso de quem marcou (e-mails no idioma e no horário dele).
  add column if not exists idioma text not null default 'pt' check (idioma in ('pt', 'en')),
  add column if not exists fuso text check (fuso is null or char_length(fuso) <= 64);
create unique index if not exists conversas_marcadas_token on conversas_marcadas (token_hash) where token_hash is not null;

-- Lembretes (1 dia e 1 hora antes): a cada 10 minutos o banco chama a rota aberta /agenda/lembrar,
-- que só manda o que está na hora, uma vez por conversa, e se limita a uma vez por minuto no total. Sem segredo.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.unschedule('atlas-agenda-lembrar') where exists (select 1 from cron.job where jobname = 'atlas-agenda-lembrar');
select cron.schedule('atlas-agenda-lembrar', '*/10 * * * *',
  $$ select net.http_post(
       url := 'https://jwnrzcyudurdrxhjfdua.supabase.co/functions/v1/api/agenda/lembrar',
       body := '{}'::jsonb,
       headers := '{"Content-Type": "application/json"}'::jsonb,
       timeout_milliseconds := 30000
     ) $$);
